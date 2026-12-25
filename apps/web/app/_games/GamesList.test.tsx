import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CALIBRATION_EARLY, CALIBRATION_READY, RATINGS_KNOWN } from '@/components/receipt/fixtures';
import type { GameListItem, GamesListView } from '@/lib/games/list';
import { CalibrationLine, GamesList } from './GamesList';

const BASE = '/g/customs/games';
const LENA = '11111111-1111-4111-8111-111111111111';

function item(overrides: Partial<GameListItem> = {}): GameListItem {
  return {
    id: 'game-1',
    dateLabel: '22 Sep',
    durationLabel: '21 min',
    winningSide: 100,
    remake: false,
    aram: false,
    odds: { kind: 'rolled', blueWinProb: 0.54, rank: 1 },
    ruleNote: null,
    lines: [],
    ...overrides,
  };
}

function view(overrides: Partial<GamesListView> = {}): GamesListView {
  return {
    filters: { window: 'all-time', mode: 'sr', player: null, page: 1 },
    total: 1,
    pages: 1,
    members: [
      { puuid: LENA, name: 'Lena' },
      { puuid: '22222222-2222-4222-8222-222222222222', name: 'TheSHADOWREAPER' },
    ],
    focusName: null,
    items: [item()],
    calibration: CALIBRATION_READY,
    groupHasGames: true,
    ...overrides,
  };
}

describe('GamesList rows name the rule (M15.19)', () => {
  it.each(['Tanks only · not rated', 'Ionia vs Noxus · not rated', 'Mirror match'])('%s', (note) => {
    render(<GamesList view={view({ items: [item({ ruleNote: note })] })} base={BASE} />);
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it('a game with no rule prints no note', () => {
    render(<GamesList view={view()} base={BASE} />);
    expect(screen.queryByText(/only ·|Mirror match/)).toBeNull();
  });
});

describe('GamesList', () => {
  it('has one h1 and links every row, whole, to its game page', () => {
    render(
      <GamesList
        view={view({ items: [item(), item({ id: 'game-2', winningSide: 200 })], total: 2 })}
        base={BASE}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Blue won/ })).toHaveAttribute('href', `${BASE}/game-1`);
    expect(screen.getByRole('link', { name: /Red won/ })).toHaveAttribute('href', `${BASE}/game-2`);
  });

  it('prints the date and the duration as minutes, never a clock time', () => {
    render(<GamesList view={view()} base={BASE} />);
    const row = screen.getByRole('link', { name: /Blue won/ });
    expect(row).toHaveTextContent('22 Sep, 21 min');
    expect(row.textContent).not.toMatch(/\d+:\d\d/);
  });

  it("says the winner as a word in its side's colour, and a remake in neither", () => {
    render(
      <GamesList
        view={view({
          items: [
            item(),
            item({ id: 'game-2', winningSide: 200 }),
            item({ id: 'game-3', remake: true, odds: null }),
          ],
          total: 3,
        })}
        base={BASE}
      />,
    );
    expect(screen.getByText('Blue won')).toHaveClass('text-team-blue-ink');
    expect(screen.getByText('Red won')).toHaveClass('text-team-red-ink');
    expect(screen.getByText('Remake').className).not.toMatch(/team-/);
  });

  it('puts the compact receipt on a rolled row and on a backfilled one (pre-game odds)', () => {
    render(
      <GamesList
        view={view({
          items: [
            item({ odds: { kind: 'rolled', blueWinProb: 0.46, rank: 2 }, winningSide: 100 }),
            item({
              id: 'game-2',
              odds: { kind: 'pre-game', ratingsBefore: RATINGS_KNOWN, kickoffBlueWinProb: null },
              winningSide: 200,
            }),
          ],
          total: 2,
        })}
        base={BASE}
      />,
    );
    const rolled = screen.getByRole('link', { name: /Blue won/ });
    expect(within(rolled).getByText('Blue was 46%.')).toBeInTheDocument();
    expect(within(rolled).getByText('Upset')).toBeInTheDocument();
    expect(within(rolled).getByText('pick #2')).toBeInTheDocument();
    const backfilled = screen.getByRole('link', { name: /Red won/ });
    expect(within(backfilled).getByText(/^(?:(?:Blue|Red) was \d+%\.|50–50\.)$/)).toBeInTheDocument();
  });

  it('says who won once per row: the title, never again in the odds line (M14.42)', () => {
    render(
      <GamesList
        view={view({
          items: [
            item({ odds: { kind: 'rolled', blueWinProb: 0.54, rank: 1 }, winningSide: 100 }),
            item({ id: 'game-2', odds: { kind: 'rolled', blueWinProb: 0.5, rank: 1 }, winningSide: 200 }),
          ],
          total: 2,
        })}
        base={BASE}
      />,
    );
    for (const [name, odds] of [
      [/Blue won/, 'Blue was 54%.'],
      [/Red won/, '50–50.'],
    ] as const) {
      const row = screen.getByRole('link', { name });
      expect(row.textContent?.match(/(?:Blue|Red) won/g)).toHaveLength(1);
      expect(within(row).getByText(odds)).toBeInTheDocument();
    }
  });

  it('a remake reads Remake: no side, no odds, no note, still a link (05-design.md 15.4)', () => {
    const { container } = render(
      <GamesList
        view={view({
          items: [
            item({
              remake: true,
              durationLabel: '4 min',
              lines: [
                {
                  who: 'you',
                  name: 'Lena',
                  champion: 'Ahri',
                  role: 'mid',
                  kda: '0/0/0',
                  won: true,
                  delta: null,
                },
              ],
            }),
          ],
        })}
        base={BASE}
      />,
    );
    const row = screen.getByRole('link', { name: /Remake/ });
    expect(row).toHaveAttribute('href', `${BASE}/game-1`);
    expect(row.textContent).not.toMatch(/won|lost|was \d+%|50–50/i);
    expect(within(row).getByText('You')).toBeInTheDocument();
    expect(within(row).getByText('0/0/0')).toBeInTheDocument();
    expect(container.querySelector('li svg')).toBeNull();
    // On the stage it counts for nobody: no panel, no point, and the line says so.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Blue 0, Red 0');
    expect(container.querySelectorAll('[data-slot="stage"] a.st-nm')).toHaveLength(0);
    expect(screen.getByText('The only game. One remake counts for nobody.')).toBeInTheDocument();
  });

  it("adds the viewer's own line on a game they played, and the filtered player's", () => {
    render(
      <GamesList
        view={view({
          focusName: 'Lena',
          filters: { window: 'all-time', mode: 'sr', player: LENA, page: 1 },
          items: [
            item({
              lines: [
                {
                  who: 'focus',
                  name: 'Lena',
                  champion: 'Ahri',
                  role: 'mid',
                  kda: '15/5/6',
                  won: true,
                  delta: 12,
                },
                {
                  who: 'you',
                  name: 'Omar',
                  champion: 'Leona',
                  role: 'support',
                  kda: '1/7/20',
                  won: false,
                  delta: -9,
                },
              ],
            }),
          ],
        })}
        base={BASE}
      />,
    );
    const row = screen.getByRole('link', { name: /Blue won/ });
    expect(within(row).getByText('Lena won')).toBeInTheDocument();
    expect(row).toHaveTextContent('Ahri, Mid');
    expect(row).toHaveTextContent('15/5/6');
    expect(row).toHaveTextContent('gained 12');
    expect(within(row).getByText('You lost')).toBeInTheDocument();
    expect(row).toHaveTextContent('Leona, Support');
    expect(row).toHaveTextContent('lost 9');
    expect(screen.getByText(/Showing Lena's games\./)).toBeInTheDocument();
  });

  it('keeps every filter in the URL: chips are links with aria-current, the player is a GET form', () => {
    render(
      <GamesList
        view={view({ filters: { window: 'this-week', mode: 'aram', player: LENA, page: 3 } })}
        base={BASE}
      />,
    );
    const date = screen.getByRole('navigation', { name: 'Date' });
    // The one control on the middle screen; the map and the player are the sheet's first line.
    expect(date).toHaveClass('st-seg');
    expect(date.closest('[data-screen="C"]')).not.toBeNull();
    expect(within(date).getByRole('link', { name: 'This week' })).toHaveAttribute('aria-current', 'page');
    expect(within(date).getByRole('link', { name: 'Tonight' })).toHaveAttribute(
      'href',
      `${BASE}?window=tonight&mode=aram&player=${LENA}`,
    );
    const mode = screen.getByRole('navigation', { name: 'Map' });
    expect(mode.closest('.sheet-peek')).not.toBeNull();
    expect(within(mode).getByRole('link', { name: 'ARAM' })).toHaveAttribute('aria-current', 'page');
    expect(within(mode).getByRole('link', { name: 'Rift' })).toHaveAttribute(
      'href',
      `${BASE}?window=this-week&player=${LENA}`,
    );
    const select = screen.getByRole('combobox', { name: 'Player' });
    expect(select.closest('.sheet-peek')).not.toBeNull();
    expect(select).toHaveValue(LENA);
    expect(select.closest('form')).toHaveAttribute('method', 'get');
    expect(select.closest('form')).toHaveAttribute('action', BASE);
    expect(screen.getByRole('option', { name: 'Everyone' })).toHaveValue('');
  });

  it('paginates with links, 25 a page', () => {
    render(
      <GamesList
        view={view({
          total: 60,
          pages: 3,
          filters: { window: 'all-time', mode: 'sr', player: null, page: 2 },
        })}
        base={BASE}
      />,
    );
    const pages = screen.getByRole('navigation', { name: 'Pages' });
    expect(pages).toHaveTextContent('Page 2 of 3');
    expect(within(pages).getByRole('link', { name: 'Newer' })).toHaveAttribute(
      'href',
      `${BASE}?window=all-time`,
    );
    expect(within(pages).getByRole('link', { name: 'Older' })).toHaveAttribute(
      'href',
      `${BASE}?window=all-time&page=3`,
    );
  });

  it('says no games match, with a way to every date, when the filters empty the list', () => {
    render(
      <GamesList
        view={view({
          items: [],
          total: 0,
          filters: { window: 'tonight', mode: 'sr', player: null, page: 1 },
        })}
        base={BASE}
      />,
    );
    expect(screen.getByText('No games match. Try a wider date range.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all dates' })).toHaveAttribute(
      'href',
      `${BASE}?window=all-time`,
    );
    // The stage says it in one plain sentence, with the nights still one tap away.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No games match.');
    expect(within(screen.getByRole('navigation', { name: 'Date' })).getAllByRole('link')).toHaveLength(3);
  });

  it('tells an empty group apart from an empty filter', () => {
    render(<GamesList view={view({ items: [], total: 0, groupHasGames: false })} base={BASE} />);
    expect(screen.getByText('No games yet. They show up here when a custom ends.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See all dates' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No games yet.');
  });
});

describe('GamesList on the stage (M24)', () => {
  const stage = () => document.querySelector('[data-slot="stage"]') as HTMLElement;
  const wing = (name: string) =>
    [...within(stage()).getByRole('list', { name }).querySelectorAll('.st-row')].map((row) => [
      row.getAttribute('data-fill'),
      row.textContent,
      row.querySelector('a')?.getAttribute('href') ?? null,
    ]);
  const mine = (won: boolean, delta: number | null): GameListItem['lines'] => [
    { who: 'you', name: 'Omar', champion: 'Leona', role: 'support', kda: '1/7/20', won, delta },
  ];

  it('the h1 is the score of the games on this page, read out with the sides named', () => {
    render(
      <GamesList
        view={view({
          items: [
            item({ id: 'g4', winningSide: 200 }),
            item({ id: 'g3' }),
            item({ id: 'g2', remake: true, odds: null }),
            item({ id: 'g1' }),
          ],
          total: 4,
        })}
        base={BASE}
      />,
    );
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveAttribute('data-size', 'score');
    expect(h1.querySelector('[aria-hidden="true"]')).toHaveTextContent('2 : 1');
    expect(h1.querySelector('.sr-only')).toHaveTextContent('Blue 2, Red 1');
    expect(screen.getByText('All 4 games. One remake counts for nobody.')).toBeInTheDocument();
  });

  it('the wings are games: the last five each side won, newest on top, each a link to its game', () => {
    const items = [
      item({ id: 'g8', dateLabel: '24 Sep', durationLabel: '31 min', lines: mine(true, 12) }),
      item({ id: 'g7', dateLabel: '24 Sep', winningSide: 200, lines: mine(true, -0) }),
      item({ id: 'g6', dateLabel: '23 Sep', lines: mine(false, null) }),
      item({ id: 'g5', dateLabel: '23 Sep' }),
      item({ id: 'g4', dateLabel: '22 Sep', aram: true, lines: mine(true, null) }),
      item({ id: 'g3', dateLabel: '22 Sep' }),
      item({ id: 'g2', dateLabel: '21 Sep' }),
    ];
    render(<GamesList view={view({ items, total: 7 })} base={BASE} />);
    expect(wing('The last games Blue won')).toEqual([
      ['blue', '24 Sep31 min+12', `${BASE}/g8`],
      ['blue', '23 Sep21 min', `${BASE}/g6`],
      ['blue', '23 Sep21 min', `${BASE}/g5`],
      ['blue', '22 Sep21 min', `${BASE}/g4`],
      ['blue', '22 Sep21 min', `${BASE}/g3`],
    ]);
    // A wing short of five keeps its side's colour with the light down, and no link.
    expect(wing('The last games Red won')).toEqual([
      ['red', '24 Sep21 min−0', `${BASE}/g7`],
      ['redoff', '', null],
      ['redoff', '', null],
      ['redoff', '', null],
      ['redoff', '', null],
    ]);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Blue 6, Red 1');
  });

  it("says exactly what is counted, and the viewer's share when they played", () => {
    const items = Array.from({ length: 25 }, (_, i) =>
      item({ id: `g${i}`, winningSide: i % 2 === 0 ? 100 : 200, lines: i < 12 ? mine(i < 7, 9) : [] }),
    );
    const { unmount } = render(<GamesList view={view({ items, total: 112, pages: 5 })} base={BASE} />);
    expect(screen.getByText('The last 25 games.')).toBeInTheDocument();
    expect(screen.getByText('You won 7 of your 12.')).toBeInTheDocument();
    unmount();
    render(
      <GamesList
        view={view({
          items,
          total: 112,
          pages: 5,
          focusName: 'Lena',
          filters: { window: 'this-week', mode: 'aram', player: LENA, page: 2 },
        })}
        base={BASE}
      />,
    );
    expect(screen.getByText('Page 2 of 5: 25 ARAM games Lena played this week.')).toBeInTheDocument();
  });

  it('with no game the screens are off and nothing is counted', () => {
    render(<GamesList view={view({ items: [], total: 0 })} base={BASE} />);
    expect([...stage().querySelectorAll('.st-row')].map((row) => row.getAttribute('data-fill'))).toEqual(
      Array.from({ length: 10 }, () => 'dark'),
    );
    expect(stage().textContent).not.toMatch(/\d/);
  });

  it("keeps the whole list in the sheet, with the count and the bot's record", () => {
    render(<GamesList view={view({ total: 112, pages: 5 })} base={BASE} />);
    const sheet = document.querySelector('[data-slot="sheet"]') as HTMLElement;
    expect(within(sheet).getByRole('heading', { level: 2 })).toHaveTextContent('112 games');
    expect(within(sheet).getByText(/The side the bot favored won/)).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: /Blue won/ })).toHaveAttribute('href', `${BASE}/game-1`);
    expect(within(sheet).getByRole('navigation', { name: 'Pages' })).toHaveTextContent('Page 1 of 5');
  });
});

describe('CalibrationLine', () => {
  it('shows the line and its follow-up from 20 qualifying games', () => {
    render(<CalibrationLine calibration={CALIBRATION_READY} />);
    expect(screen.getByText(/The side the bot favored won/)).toHaveTextContent(
      'The side the bot favored won 58 of 103 games (56%). It expected about 55%.',
    );
    expect(screen.getByText('The odds are honest when those two numbers are close.')).toBeInTheDocument();
  });

  it('hides the percentages under 20 and says how far along it is', () => {
    render(<CalibrationLine calibration={CALIBRATION_EARLY} />);
    expect(screen.getByText(/Not enough games yet/)).toHaveTextContent(
      "Not enough games yet to check the bot's odds (7 of 20).",
    );
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });
});
