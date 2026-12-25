import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Route } from 'next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fearlessPoolSince } from '@/lib/fearless/copy';
import type { FearlessView } from '@/lib/fearless/types';
import { modeCardView } from '@/lib/mode/card';
import { championTable } from '@/lib/mode/champions';
import { faceUrl, type ModeStage, modeStage, type StageChoice, stageWall } from '@/lib/mode/stage';
import { fearlessCounts } from '@/lib/mode/view';
import { demoPool } from '../_tonight/fixtures';
import { ChampWall } from './ChampWall';
import { stageTables } from './ModeStage';

/**
 * The mode page's stage (M24): the sentence, the find box, the lanes and the wall of squares, by role
 * and text. The numbers and the words themselves are `lib/mode/stage.test.ts`'s.
 */

const POOL: FearlessView = {
  ...demoPool(false),
  champions: [...demoPool(false).champions, { id: 99_999, name: 'Champion 99999', role: null }],
};

function stageOf(lane: string | undefined, pool: FearlessView = POOL): ModeStage {
  return modeStage(
    {
      view: modeCardView({
        row: { standing: 'fearless', pending: null, rated: null },
        lobbyStatus: null,
        lock: null,
        bans: pool.champions.map((champion) => champion.id),
        table: championTable(),
      }),
      pool: pool.champions,
      poolSince: 'Thu 1 Oct',
      games: pool.games ?? 0,
      lane,
      viewerLane: null,
      viewerSide: null,
      href: (choice: StageChoice) => `/g/customs/mode?lane=${choice}` as Route,
    },
    stageTables(),
  );
}

const tiles = () => within(screen.getByRole('toolbar', { name: 'Champions' })).queryAllByRole('button');
const said = () => screen.getByRole('heading', { level: 1 }).textContent;
const open = (stage: ModeStage, lane: StageChoice) =>
  stageWall(stage.champions, lane).filter((champion) => champion.state === 'open');
const banned = (stage: ModeStage, lane: StageChoice) =>
  stageWall(stage.champions, lane).filter((champion) => champion.state === 'banned');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the wall', () => {
  it('is one button per champion of the lane, named with its verdict, banned ones marked', () => {
    const stage = stageOf('mid');
    render(<ChampWall stage={stage} />);
    const wall = stageWall(stage.champions, 'mid');
    expect(tiles().map((tile) => tile.getAttribute('aria-label'))).toEqual(
      wall.map((champion) => `${champion.name}, ${champion.state}`),
    );
    const marked = tiles().filter((tile) => tile.hasAttribute('data-no'));
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.map((tile) => tile.getAttribute('aria-label'))).toEqual(
      banned(stage, 'mid').map((champion) => `${champion.name}, banned`),
    );
  });

  it('stands where the hall puts it: the wide place and the phone place of every square', () => {
    render(<ChampWall stage={stageOf('top')} />);
    for (const tile of tiles()) {
      expect(tile).toHaveClass('st-tile');
      expect(tile).toHaveAttribute('type', 'button');
      for (const name of ['--s', '--tx', '--ty', '--tz', '--ps', '--px', '--py']) {
        expect(Number.isFinite(Number(tile.style.getPropertyValue(name))), name).toBe(true);
      }
      expect(tile.style.getPropertyValue('--tr')).toMatch(/^-?[\d.]+(e-?\d+)?rad$/);
    }
  });

  it('draws each champion’s own square, never lazy, and a name where there is no picture', () => {
    const stage = stageOf('banned');
    render(<ChampWall stage={stage} />);
    const annie = screen.getByRole('button', { name: /^Annie, / });
    const img = annie.querySelector('img');
    expect(img).toHaveAttribute('src', faceUrl('Annie'));
    expect(img).toHaveAttribute('alt', '');
    expect(img).not.toHaveAttribute('loading');
    const unknown = screen.getByRole('button', { name: 'Champion 99999, banned' });
    expect(unknown.querySelector('img')).toBeNull();
    expect(unknown).toHaveTextContent('Champion 99999');
    // Every square carries its name under the picture, for when the picture does not come.
    expect(annie).toHaveTextContent('Annie');
  });
});

describe('the wall with a keyboard', () => {
  it('is one Tab stop, and the arrows walk it', () => {
    const stage = stageOf('top');
    render(<ChampWall stage={stage} />);
    const wall = stageWall(stage.champions, 'top');
    expect(tiles().filter((tile) => tile.tabIndex === 0)).toEqual([tiles()[0]]);
    const first = tiles()[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(tiles()[1]).toHaveFocus();
    expect(said()).toBe(`${wall[1]?.name}. Open.`);
    // The Tab stop goes with the square in hand.
    expect(tiles().filter((tile) => tile.tabIndex === 0)).toEqual([tiles()[1]]);
    fireEvent.keyDown(tiles()[1] as HTMLElement, { key: 'End' });
    expect(tiles()[wall.length - 1]).toHaveFocus();
    fireEvent.keyDown(tiles()[wall.length - 1] as HTMLElement, { key: 'ArrowRight' });
    expect(tiles()[wall.length - 1]).toHaveFocus();
    fireEvent.keyDown(tiles()[wall.length - 1] as HTMLElement, { key: 'Home' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(tiles().indexOf(document.activeElement as HTMLElement)).toBeGreaterThan(1);
  });
});

describe('the middle screen', () => {
  it('has the page’s one h1: the question on a wide stage, the count on a phone', () => {
    const stage = stageOf('support');
    render(<ChampWall stage={stage} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.querySelector('.pk-wide')).toHaveTextContent('Who’s open for support?');
    expect(h1.querySelector('.pk-tall')).toHaveTextContent(
      `${fearlessCounts(POOL).laneOpen.support} open for support.`,
    );
    expect(screen.getByText('Fearless, rated. Played champions are banned next game.')).toBeInTheDocument();
  });

  it('says the counts on the wings: open for the lane, and banned', () => {
    render(<ChampWall stage={stageOf('support')} />);
    const counts = fearlessCounts(POOL);
    expect(screen.getByText(String(counts.laneOpen.support))).toBeInTheDocument();
    expect(screen.getByText('open for support')).toBeInTheDocument();
    expect(screen.getByText(String(counts.banned))).toBeInTheDocument();
    expect(screen.getByText('banned')).toBeInTheDocument();
  });

  it('a square under the pointer, the keyboard or a finger puts its name and verdict there', () => {
    const stage = stageOf('jungle');
    render(<ChampWall stage={stage} />);
    const one = open(stage, 'jungle')[2];
    const shut = banned(stage, 'jungle')[0];
    if (one === undefined || shut === undefined) throw new Error('the fixture has no such squares');
    const tile = screen.getByRole('button', { name: `${one.name}, open` });
    fireEvent.pointerEnter(tile, { pointerType: 'mouse' });
    expect(said()).toBe(`${one.name}. Open.`);
    expect(tile).toHaveAttribute('data-hot');
    fireEvent.pointerLeave(tile, { pointerType: 'mouse' });
    expect(said()).toContain('Who’s open for jungle?');
    expect(tile).not.toHaveAttribute('data-hot');

    const other = screen.getByRole('button', { name: `${shut.name}, banned` });
    fireEvent.focus(other);
    expect(said()).toBe(`${shut.name}. Banned.`);
    // The reason is the pool's own sentence, in the small line.
    expect(screen.getByText(fearlessPoolSince('Thu 1 Oct', 4))).toBeInTheDocument();
    fireEvent.blur(other);

    // A finger has no hover to end: the tapped square stays.
    fireEvent.pointerEnter(tile, { pointerType: 'touch' });
    fireEvent.click(tile);
    fireEvent.pointerLeave(tile, { pointerType: 'touch' });
    expect(said()).toBe(`${one.name}. Open.`);
  });
});

describe('the find box', () => {
  it('answers while typing, ignoring spaces and apostrophes, and says it once for a screen reader', () => {
    const stage = stageOf('top');
    render(<ChampWall stage={stage} />);
    const box = screen.getByLabelText('Is your champion open?');
    expect(box).toHaveAttribute('placeholder', 'Type your champion');
    const kaisa = stage.champions.find((champion) => champion.name === "Kai'Sa");
    const verdict = kaisa?.state === 'banned' ? 'Banned.' : 'Open.';
    fireEvent.change(box, { target: { value: 'kai sa' } });
    expect(said()).toBe(`Kai'Sa. ${verdict}`);
    expect(screen.getByRole('status')).toHaveTextContent(`Kai'Sa. ${verdict}`);
    expect(tiles().map((tile) => tile.getAttribute('aria-label'))).toEqual([
      `Kai'Sa, ${verdict.slice(0, -1).toLowerCase()}`,
    ]);
    expect(tiles()[0]).toHaveAttribute('data-hot');
  });

  it('shows every match across the lanes, the best first', () => {
    render(<ChampWall stage={stageOf('top')} />);
    fireEvent.change(screen.getByLabelText('Is your champion open?'), { target: { value: 'vi' } });
    expect(tiles().map((tile) => tile.getAttribute('aria-label')?.split(',')[0])).toEqual([
      'Vi',
      'Viego',
      'Viktor',
    ]);
    expect(said()).toMatch(/^Vi\. /);
  });

  it('says so when nothing matches, and Clear brings the lane back', () => {
    const stage = stageOf('top');
    render(<ChampWall stage={stage} />);
    const box = screen.getByLabelText('Is your champion open?');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    fireEvent.change(box, { target: { value: 'zzzz' } });
    expect(said()).toBe('No champion matches.');
    expect(screen.getByRole('status')).toHaveTextContent('No champion matches.');
    expect(tiles()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(tiles()).toHaveLength(stageWall(stage.champions, 'top').length);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('the lanes', () => {
  it('are links at today’s addresses, the one that is on marked, plus Banned', () => {
    render(<ChampWall stage={stageOf('adc')} />);
    const links = within(screen.getByRole('navigation', { name: 'Lane' })).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Top', 'Jgl', 'Mid', 'ADC', 'Sup', 'Banned']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      ['top', 'jungle', 'mid', 'adc', 'support', 'banned'].map((lane) => `/g/customs/mode?lane=${lane}`),
    );
    expect(links.filter((link) => link.hasAttribute('aria-current')).map((link) => link.textContent)).toEqual(
      ['ADC'],
    );
  });

  it('a tap swaps the wall at once and moves the address without a new history entry', () => {
    const stage = stageOf('top');
    const replace = vi.spyOn(window.history, 'replaceState');
    const push = vi.spyOn(window.history, 'pushState');
    render(<ChampWall stage={stage} />);
    fireEvent.change(screen.getByLabelText('Is your champion open?'), { target: { value: 'vi' } });
    fireEvent.click(screen.getByRole('link', { name: 'Banned' }));
    expect(replace).toHaveBeenCalledWith(null, '', '/g/customs/mode?lane=banned');
    expect(push).not.toHaveBeenCalled();
    expect(said()).toContain('Banned so far.');
    expect(screen.getByLabelText('Is your champion open?')).toHaveValue('');
    expect(tiles()).toHaveLength(fearlessCounts(POOL).banned);
    expect(screen.getByRole('link', { name: 'Banned' })).toHaveAttribute('aria-current', 'page');
    expect(tiles().every((tile) => tile.hasAttribute('data-no'))).toBe(true);
  });

  it('leaves a new-tab click to the browser', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    render(<ChampWall stage={stageOf('top')} />);
    const mid = screen.getByRole('link', { name: 'Mid' });
    // jsdom would try to navigate: the test only needs to know the leaf did not take the click.
    mid.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(mid, { ctrlKey: true });
    expect(replace).not.toHaveBeenCalled();
    expect(said()).toContain('Who’s open for top?');
  });

  it('with nothing banned there is no Banned, and the sentence says every champion is open', () => {
    render(<ChampWall stage={stageOf('banned', { champions: [], resetAt: null, games: 0 })} />);
    expect(screen.queryByRole('link', { name: 'Banned' })).toBeNull();
    expect(said()).toBe('Every champion is open.');
    expect(tiles().every((tile) => !tile.hasAttribute('data-no'))).toBe(true);
    expect(tiles().length).toBeGreaterThan(10);
  });
});
