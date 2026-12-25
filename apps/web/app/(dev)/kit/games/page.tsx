import { notFound } from 'next/navigation';
import { GamesList } from '@/app/_games/GamesList';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { CALIBRATION_EARLY, CALIBRATION_READY, FIXTURE_NAMES } from '@/components/receipt/fixtures';
import { Shell } from '@/components/shell/Shell';
import type { GamesFilters } from '@/lib/games/filters';
import type { GameListItem, GameRowLine, GamesListView } from '@/lib/games/list';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { ruleRowNote } from '@/lib/mode/rowNote';

/**
 * Dev-only: the `/games` list on the stage (M24), for the screenshots the shared local stack cannot
 * reach. The default is a full first page of 25 with the viewer in most of them. `?state=` is one of:
 * `rules` (a night of rule games, M15.19: `Tanks only · not rated`, `Ionia vs Noxus · not rated`,
 * `Mirror match`, beside a plain game and an ARAM), `tonight` (three games and a remake), `page`
 * (page 2 of 5), `player` (filtered to one friend), `anon` (nobody signed in), `empty` (the filters
 * match nothing) and `none` (a group with no game yet). A 404 in production.
 */
const row = (id: string, over: Partial<GameListItem>): GameListItem => ({
  id,
  dateLabel: '4 Oct',
  durationLabel: '28 min',
  winningSide: 100,
  remake: false,
  aram: false,
  odds: { kind: 'rolled', blueWinProb: 0.54, rank: 1 },
  ruleNote: null,
  lines: [],
  ...over,
});

const RULES: GameListItem[] = [
  row('g5', { ruleNote: ruleRowNote({ id: 'mirror' }, true), winningSide: 200 }),
  row('g4', { ruleNote: ruleRowNote({ id: 'region', blue: 'ionia', red: 'noxus' }, false) }),
  row('g3', {
    ruleNote: ruleRowNote({ id: 'class', tag: 'Tank' }, false),
    odds: { kind: 'rolled', blueWinProb: 0.46, rank: 2 },
    winningSide: 100,
  }),
  row('g2', {}),
  row('g1', { aram: true, odds: null, durationLabel: '19 min' }),
];

const DATES = ['22 Dec', '20 Dec', '18 Dec', '15 Dec', '13 Dec', '11 Dec', '8 Dec'] as const;
const CHAMPIONS = ['Thresh', 'Nautilus', 'Leona', 'Rakan', 'Braum'] as const;

const you = (index: number, won: boolean): GameRowLine => ({
  who: 'you',
  name: 'Syndrome Axes',
  champion: CHAMPIONS[index % CHAMPIONS.length] ?? null,
  role: 'support',
  kda: `${2 + (index % 4)}/${3 + (index % 5)}/${9 + ((index * 3) % 11)}`,
  won,
  delta: won ? 8 + (index % 3) : -(8 + (index % 2)),
});

const focus = (index: number, won: boolean): GameRowLine => ({
  who: 'focus',
  name: 'TheSHADOWREAPER',
  champion: index % 2 === 0 ? 'Jhin' : "Kai'Sa",
  role: 'adc',
  kda: `${6 + (index % 7)}/${2 + (index % 4)}/${5 + (index % 6)}`,
  won,
  delta: won ? 9 : -8,
});

/** 25 games, newest first: Blue takes 14, Red 11; the viewer sat out every fourth one. */
function fullPage(options: { viewer: boolean; focused: boolean }): GameListItem[] {
  return Array.from({ length: 25 }, (_, index) => {
    const winningSide = [1, 4, 6, 9, 11, 13, 16, 18, 20, 22, 24].includes(index) ? 200 : 100;
    const blueWinProb = 0.42 + ((index * 7) % 17) / 100;
    const lines: GameRowLine[] = [];
    if (options.focused) lines.push(focus(index, (index % 3 === 0) === (winningSide === 100)));
    if (options.viewer && index % 4 !== 3)
      lines.push(you(index, (index % 2 === 0) === (winningSide === 100)));
    return row(`game-${25 - index}`, {
      dateLabel: DATES[Math.floor(index / 4)] ?? '8 Dec',
      durationLabel: `${24 + ((index * 5) % 19)} min`,
      winningSide,
      odds: { kind: 'rolled', blueWinProb, rank: index % 9 === 5 ? 2 : 1 },
      lines,
    });
  });
}

const MEMBERS = Object.entries(FIXTURE_NAMES)
  .map(([puuid, name]) => ({ puuid, name }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

const ALL: GamesFilters = { window: 'all-time', mode: 'sr', player: null, page: 1 };

function kitView(state: string | undefined): GamesListView {
  const base = { members: MEMBERS, focusName: null, calibration: CALIBRATION_READY, groupHasGames: true };
  switch (state) {
    case 'rules':
      return { ...base, filters: ALL, total: RULES.length, pages: 1, items: RULES };
    case 'tonight':
      return {
        ...base,
        filters: { ...ALL, window: 'tonight' },
        total: 4,
        pages: 1,
        items: [
          row('t4', {
            dateLabel: '22 Dec',
            durationLabel: '31 min',
            winningSide: 200,
            lines: [you(1, true)],
          }),
          row('t3', { dateLabel: '22 Dec', durationLabel: '4 min', remake: true, odds: null }),
          row('t2', { dateLabel: '22 Dec', durationLabel: '36 min', lines: [you(2, false)] }),
          row('t1', {
            dateLabel: '22 Dec',
            durationLabel: '27 min',
            winningSide: 200,
            lines: [you(3, true)],
          }),
        ],
      };
    case 'page':
      return {
        ...base,
        filters: { ...ALL, page: 2 },
        total: 112,
        pages: 5,
        items: fullPage({ viewer: true, focused: false }),
      };
    case 'player':
      return {
        ...base,
        filters: { ...ALL, window: 'this-week', player: 'p-shadow' },
        focusName: 'TheSHADOWREAPER',
        total: 9,
        pages: 1,
        items: fullPage({ viewer: true, focused: true }).slice(0, 9),
      };
    case 'anon':
      return {
        ...base,
        filters: ALL,
        total: 112,
        pages: 5,
        items: fullPage({ viewer: false, focused: false }),
      };
    case 'empty':
      return { ...base, filters: { ...ALL, window: 'tonight' }, total: 0, pages: 1, items: [] };
    case 'none':
      return {
        ...base,
        members: [],
        calibration: CALIBRATION_EARLY,
        groupHasGames: false,
        filters: ALL,
        total: 0,
        pages: 1,
        items: [],
      };
    default:
      return {
        ...base,
        filters: ALL,
        total: 112,
        pages: 5,
        items: fullPage({ viewer: true, focused: false }),
      };
  }
}

export default async function KitGamesPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { state } = await searchParams;
  const group = ORIGINAL_GROUP;
  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={false} account={state === 'anon' ? 'anonymous' : 'signed-in'}>
        <GamesList base="/g/customs/games" view={kitView(state)} />
      </Shell>
    </PageGroupProvider>
  );
}
