import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RECORD_BEFORE, RECORD_NEXT } from '@/lib/stats/funCopy';
import { assembleFunFacts } from '@/lib/stats/funView';
import { parseStatsParams, segmentHref, stateHref } from '@/lib/stats/segment';
import { plaqueRecords, recordsScene } from '@/lib/stats/stage';
import type { StatsGame } from '@/lib/stats/types';
import { puuidOf, rosterFor, type Seat, statsGame } from '@/lib/testing/statsFixtures';
import { versusView } from '@/lib/versus/view';
import { RecordsStage } from './RecordsStage';
import { ChampionsStage, SegmentChoice, VersusStage } from './StatsStage';

/**
 * The Stats tab's first screen (M24, docs/05-design.md 16.3): the plaque beside the cup on Records, the
 * three screens on Champions and 1v1. What they say is `lib/stats/stage.test.ts`'s; this is the markup a
 * reader and a screen reader meet.
 */

const ROLES = ['top', 'jungle', 'mid', 'adc', 'support'] as const;
const BLUE = ['hana', 'iris', 'omar', 'lena', 'theo'];
const RED = ['yuki', 'mira', 'rami', 'sara', 'noor'];

/** Twelve Rift games of the same ten in the same lanes, a different champion in every seat. */
function month(): StatsGame[] {
  return Array.from({ length: 12 }, (_, g) => {
    const seat = (key: string, i: number, side: 0 | 1): Seat => ({
      key,
      role: ROLES[i],
      championId: 1 + ((g * 10 + i + side * 5) % 60),
      kills: (g + i) % 9,
      deaths: 1 + ((g + i + side) % 7),
      assists: (g * 3 + i) % 15,
      gold: 9_000 + i * 500,
      damageToChamps: 10_000 + ((g * 977 + i * 331) % 20_000),
      cs: 100 + i * 20,
    });
    return statsGame({
      id: `game-${g}`,
      at: `2026-09-${String(g + 2).padStart(2, '0')}T20:00:00Z`,
      winner: g % 3 === 0 ? 200 : 100,
      blue: BLUE.map((key, i) => seat(key, i, 0)),
      red: RED.map((key, i) => seat(key, i, 1)),
    });
  });
}

function input() {
  const games = month();
  return {
    window: 'all-time' as const,
    games,
    players: rosterFor(games),
    range: { start: null, end: null },
    capped: false,
    cap: 2_000,
  };
}

const links = {
  player: (puuid: string) => `/g/x/p/${puuid}`,
  game: (id: string) => `/g/x/games/${id}`,
};

function seg(segment: 'records' | 'champions' | 'versus') {
  const state = parseStatsParams(segment, {});
  return <SegmentChoice segment={segment} href={(target) => segmentHref('/g/x/stats', state, target)} />;
}

const h1 = () => screen.getAllByRole('heading', { level: 1 });

/** A fixture row the test is about: missing it is the fixture's fault, said at once. */
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('the fixture has no such row');
  return value;
}

describe('Records on the plaque', () => {
  const fun = assembleFunFacts(input(), 'sr');
  const records = plaqueRecords(fun.records, links);
  const words = { before: RECORD_BEFORE, next: RECORD_NEXT };
  const stage = () =>
    render(<RecordsStage scene={recordsScene()} records={records} seg={seg('records')} words={words} />);

  it('renders the first record whole: its name as the h1, the value, the holder and the game as links', () => {
    const { container } = stage();
    const first = must(records[0]);
    expect(container.querySelector('[data-slot="stage"]')).toHaveAttribute('data-place', 'records');
    expect(h1().map((heading) => heading.textContent)).toEqual([first.title]);
    const plaque = container.querySelector('.st-plaque') as HTMLElement;
    expect(plaque.closest('[data-screen="plaque"]')).not.toBeNull();
    expect(plaque.querySelector('.st-huge')).toHaveTextContent(first.value);
    expect(within(plaque).getByRole('link', { name: first.by })).toHaveAttribute(
      'href',
      must(first.byHref ?? undefined),
    );
    expect(within(plaque).getByRole('link', { name: must(first.when ?? undefined) })).toHaveAttribute(
      'href',
      must(first.gameHref ?? undefined),
    );
    // The segment choice is on the plaque, the one that is on marked.
    const choice = within(plaque).getByRole('navigation', { name: 'Section' });
    expect(within(choice).getByRole('link', { name: 'Records' })).toHaveAttribute('aria-current', 'page');
    expect(within(choice).getByRole('link', { name: 'Champions' })).toHaveAttribute(
      'href',
      '/g/x/stats/champions?window=all-time',
    );
    expect(screen.getByText(`1 of ${records.length}`)).toBeInTheDocument();
  });

  it('steps to the next record and the one before, round the list, with one h1 all the way', () => {
    stage();
    const next = screen.getByRole('button', { name: 'The next record' });
    const before = screen.getByRole('button', { name: 'The record before' });
    fireEvent.click(next);
    expect(h1().map((heading) => heading.textContent)).toEqual([records[1]?.title]);
    expect(screen.getByText(`2 of ${records.length}`)).toBeInTheDocument();
    fireEvent.click(before);
    fireEvent.click(before);
    const last = records[records.length - 1];
    expect(h1().map((heading) => heading.textContent)).toEqual([last?.title]);
    expect(screen.getByText(`${records.length} of ${records.length}`)).toBeInTheDocument();
    fireEvent.click(next);
    expect(h1().map((heading) => heading.textContent)).toEqual([records[0]?.title]);
  });

  it('says the new record politely, as one block', () => {
    const { container } = stage();
    const engrave = container.querySelector('.st-engrave') as HTMLElement;
    expect(engrave).toHaveAttribute('aria-live', 'polite');
    expect(engrave).toHaveAttribute('aria-atomic', 'true');
    expect(engrave).toContainElement(h1()[0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'The next record' }));
    expect(engrave).toHaveTextContent(records[1]?.title ?? '');
  });

  it('draws a unit small beside the number, and no step for a single record', () => {
    const damage = records.filter((record) => record.id === 'damage');
    const { container } = render(
      <RecordsStage scene={recordsScene()} records={damage} seg={seg('records')} words={words} />,
    );
    expect(container.querySelector('.st-huge small')).toHaveTextContent('damage');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Champions on the three screens', () => {
  it('has the most picked on the left wing, the most banned on the right, and one h1 between them', () => {
    const fun = assembleFunFacts(input(), 'sr');
    const { container } = render(<ChampionsStage fun={fun} viewerPuuid={null} seg={seg('champions')} />);
    expect(container.querySelector('[data-slot="stage"]')).toHaveAttribute('data-place', 'games');
    const picked = screen.getByRole('list', { name: 'Most picked' });
    const top = fun.mostPicked.rows.slice(0, 5);
    expect(within(picked).getAllByRole('listitem')).toHaveLength(5);
    expect(picked.textContent).toBe(top.map((row) => `${row.champion}${row.valueLabel}`).join(''));
    // No draft in the fixture: five dark, empty panels, and the screen says why.
    const banned = screen.getByRole('list', { name: 'Most banned' });
    expect(within(banned).getAllByRole('listitem')).toHaveLength(5);
    expect(banned).toHaveTextContent('');
    for (const panel of [
      ...within(picked).getAllByRole('listitem'),
      ...within(banned).getAllByRole('listitem'),
    ]) {
      expect(panel).toHaveAttribute('data-fill', 'dark');
    }
    const first = top[0];
    expect(h1().map((heading) => heading.textContent)).toEqual([
      `${first?.champion}, picked ${first?.count} times in 12 games.`,
    ]);
    expect(screen.getByText('Most picked on the left. No draft bans in this window.')).toBeInTheDocument();
    const choice = screen.getByRole('navigation', { name: 'Section' });
    expect(choice.closest('[data-screen="C"]')).not.toBeNull();
    expect(within(choice).getByRole('link', { name: 'Champions' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('1v1 on the three screens', () => {
  const base = '/g/x/stats';
  const stage = (search: Record<string, string>, viewer: string | null = null) => {
    const state = parseStatsParams('versus', search);
    const versus = versusView({
      ...input(),
      ...(state.a === undefined ? {} : { leftPuuid: state.a }),
      ...(state.b === undefined ? {} : { rightPuuid: state.b }),
    });
    return render(
      <VersusStage
        versus={versus}
        viewerPuuid={viewer}
        links={links}
        pairHref={(a, b) => stateHref(base, state, { a, b, all: null })}
        seg={seg('versus')}
      />,
    );
  };

  it('shows a pair with nobody picked: two lit panels, the score as the h1 with both names read out', () => {
    const { container } = stage({});
    expect(container.querySelector('[data-slot="stage"]')).toHaveAttribute('data-place', 'games');
    const lit = [...container.querySelectorAll('.st-row[data-fill="white"]')];
    expect(lit).toHaveLength(2);
    // Both on the same row of their wing: the lane's.
    expect(new Set(lit.map((panel) => panel.getAttribute('data-row'))).size).toBe(1);
    expect(lit.map((panel) => panel.closest('.st-wing')?.getAttribute('data-side'))).toEqual(['L', 'R']);
    expect(container.querySelectorAll('.st-row[data-fill="dark"]')).toHaveLength(8);
    const [left, right] = lit.map((panel) => within(panel as HTMLElement).getByRole('link'));
    expect(h1()).toHaveLength(1);
    expect(h1()[0]).toHaveAttribute('data-size', 'score');
    expect(h1()[0]?.textContent).toMatch(
      new RegExp(`^${left?.textContent} \\d+ : \\d+ ${right?.textContent}$`),
    );
    expect(screen.getByText('Top against top, 12 games.')).toBeInTheDocument();
  });

  it('steps by links that pick the pair before and the next one', () => {
    stage({ window: 'last-week' });
    expect(screen.getByText('1 of 5')).toBeInTheDocument();
    const next = screen.getByRole('link', { name: 'The next pair' });
    const before = screen.getByRole('link', { name: 'The pair before' });
    // Lane order between equals: the jungle pair is next, the support pair is one back.
    expect(next.getAttribute('href')).toMatch(/^\/g\/x\/stats\/1v1\?window=last-week&a=u-\w+&b=u-\w+$/);
    expect(next.getAttribute('href')).toContain(puuidOf('iris'));
    expect(next.getAttribute('href')).toContain(puuidOf('mira'));
    expect(before.getAttribute('href')).toContain(puuidOf('theo'));
    expect(before.getAttribute('href')).toContain(puuidOf('noor'));
  });

  it('shows the pair in the URL, in pick order, and where it stands in the list', () => {
    const { container } = stage({ a: puuidOf('mira'), b: puuidOf('iris') });
    const lit = [...container.querySelectorAll('.st-row[data-fill="white"]')];
    expect(lit.map((panel) => panel.querySelector('.st-nm')?.textContent)).toEqual(['Mira', 'Iris']);
    expect(lit.map((panel) => panel.getAttribute('data-row'))).toEqual(['1', '1']);
    expect(h1()[0]?.textContent).toMatch(/^Mira \d+ : \d+ Iris$/);
    expect(screen.getByText('Jungle against jungle, 12 games.')).toBeInTheDocument();
    expect(screen.getByText('2 of 5')).toBeInTheDocument();
  });

  it('reads the viewer’s own panel out as theirs', () => {
    const { container } = stage({}, puuidOf('noor'));
    // Their series comes first.
    const mine = [...container.querySelectorAll('.st-row[data-fill="white"]')].find((panel) =>
      panel.textContent?.includes('Noor'),
    );
    expect(mine).toHaveTextContent('Noor (you)');
    expect(screen.getByText('Support against support, 12 games.')).toBeInTheDocument();
  });

  it('says a sentence, and points at Pick two, when no pair has met often enough', () => {
    const one = month().slice(0, 1);
    const versus = versusView({ ...input(), games: one, players: rosterFor(one) });
    const { container } = render(
      <VersusStage
        versus={versus}
        viewerPuuid={null}
        links={links}
        pairHref={() => '/g/x/stats/1v1'}
        seg={seg('versus')}
      />,
    );
    expect(h1().map((heading) => heading.textContent)).toEqual([
      'Nobody has faced the same role often enough yet.',
    ]);
    expect(container.querySelectorAll('.st-row[data-fill="white"]')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Pick two' })).toHaveAttribute('href', '#pick');
    expect(screen.queryByRole('link', { name: 'The next pair' })).not.toBeInTheDocument();
  });
});
