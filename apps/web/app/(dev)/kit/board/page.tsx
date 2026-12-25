import { isSettling } from '@customs/core';
import type { Route } from 'next';
import { notFound } from 'next/navigation';
import { BoardView } from '@/app/_board/BoardView';
import { PlayerView } from '@/app/_board/PlayerView';
import { RatingChart } from '@/app/_board/RatingChart';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { Shell } from '@/components/shell/Shell';
import { Card } from '@/components/ui/card';
import { parseBoardPage, parseBoardSort, sortBoardRows } from '@/lib/board/order';
import type { BoardView as BoardModel, BoardRow } from '@/lib/board/types';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { distinctNames } from '@/lib/names/distinct';
import { withLabel } from '@/lib/names/roster';
import { BEST_OFF_ROLE, CURSED_DUO } from '@/lib/stats/copy';
import {
  emptyWindowBoard,
  workedBoard,
  workedBoardRows,
  workedPlayer,
  workedWindowBoard,
} from '@/lib/testing/boardFixtures';

/**
 * Dev-only preview of the board after a `Reset ratings` (M14.18, STRATEGY 3.6), with the worked
 * example's rows: `?state=all-time` (default; the chip reads `Since 5 Nov`), `?state=player` (a
 * player page on All time after the reset). The `?state=month` preview went with the month windows
 * (M14.48); it now shows the default. `?state=same-names` (M14.69): two `Ali`s on one tag, numbered by
 * first game, and two `Sara`s on different tags. `?state=chart` (M18.7 re-check): the Rating chart's
 * reference label in each placement (under, over, the gutter). Like `/kit`, a 404 in production builds.
 *
 * The hall's stage (M24, docs/05-design.md 16.2), one state each: `week` and `last-week` (23 rows, so
 * both wings are full and five rows are under them), `crowd` (All time: 20 placed, 3 settling), `reset`
 * (nobody has a place yet), `few` (three rows: the right wing is free), `ties` (everyone level),
 * `empty` (a week nobody played), `new` (no rated game at all), `long` (150 rows, two pages).
 * `?viewer=<name>` signs that row in; `?sort=` and `?page=` are the page's own.
 */
const RESET_DAY = '5 Nov';

/** Name, week points, wins and losses in the week, Rating, rated games. Made up, like the worked ten. */
const CROWD: readonly (readonly [string, number, number, number, number, number])[] = [
  ['Lena', 55, 5, 1, 1492, 41],
  ['Bilal', 50, 5, 1, 1471, 44],
  ['Wolfgang Amadeus', 32, 3, 1, 1440, 39],
  ['Iris', 18, 1, 0, 1402, 38],
  ['Karim', 15, 1, 0, 1377, 40],
  ['Okapi the Third', 15, 1, 0, 1350, 42],
  ['Mango', 7, 2, 2, 1333, 37],
  ['Theo', 3, 1, 1, 1310, 38],
  ['Nadia', -5, 3, 3, 1288, 28],
  ['Yuki', -5, 1, 1, 1263, 24],
  ['Sixten', -6, 1, 2, 1249, 31],
  ['Rami', -8, 1, 1, 1236, 39],
  ['Hana', -12, 2, 3, 1220, 37],
  ['Bao', -15, 0, 1, 1204, 19],
  ['Fennec', -16, 0, 1, 1190, 22],
  ['Juniper', -27, 1, 3, 1175, 26],
  ['Tariq', -37, 1, 4, 1161, 33],
  ['Quiet Storm', -62, 1, 5, 1140, 35],
  ['Pim', -64, 0, 3, 1215, 6],
  ['Zed Main 2009', -70, 1, 5, 1127, 30],
  ['Halcyon', -75, 0, 4, 1198, 4],
  ['Mireille', -81, 0, 5, 1103, 29],
  ['Omar', -90, 0, 6, 1180, 8],
];

/** The crowd as one week's rows, or as All time's (`rated` overrides everyone's rated games: a reset). */
function crowdRows(track: 'week' | 'all-time', rated?: (index: number) => number): BoardRow[] {
  return sortBoardRows(
    CROWD.map(([name, points, wins, losses, rating, games], index) => {
      const ratedGames = rated?.(index) ?? games;
      const allTimeWins = Math.round(ratedGames * (0.3 + (rating - 1100) / 1000));
      return {
        puuid: `kit-${index}`,
        name,
        track,
        points: track === 'week' ? points : null,
        sortKey: rating,
        rating,
        games: track === 'week' ? wins + losses : ratedGames,
        wins: track === 'week' ? wins : allTimeWins,
        losses: track === 'week' ? losses : ratedGames - allTimeWins,
        ratedGames,
        climb: track === 'week' ? null : { rBefore: 1200, rAfter: rating },
        settling: track === 'all-time' && isSettling(ratedGames),
        settlingChip: isSettling(ratedGames),
        awards: [],
      };
    }),
  );
}

/** One board per `?state=`; null for the states that are not a board. */
function stageBoard(state: string): BoardModel | null {
  const week = 'Sunday 20 Dec to Saturday 26 Dec';
  switch (state) {
    case 'week':
      return {
        ...workedWindowBoard('this-week'),
        rows: crowdRows('week'),
        range: week,
        games: 9,
        notPlayed: 3,
      };
    case 'last-week':
      return {
        ...workedWindowBoard('last-week'),
        rows: crowdRows('week').map((row) =>
          row.name === 'Nadia'
            ? { ...row, awards: [BEST_OFF_ROLE, CURSED_DUO] }
            : row.name === 'Yuki'
              ? { ...row, awards: [CURSED_DUO] }
              : row,
        ),
        range: 'Sunday 13 Dec to Saturday 19 Dec',
        games: 9,
        notPlayed: 2,
      };
    case 'crowd':
      return workedBoard({ rows: crowdRows('all-time'), range: 'first game 8 Sep 2025', notPlayed: 4 });
    case 'reset':
      return workedBoard({
        rows: crowdRows('all-time', (index) => 1 + (index % 9)),
        range: null,
        games: 14,
        resetDay: RESET_DAY,
      });
    case 'few':
      return workedBoard({
        rows: crowdRows('all-time').filter((_, index) => index % 9 === 0),
        notPlayed: 10,
      });
    case 'ties':
      return workedWindowBoard('last-week');
    case 'empty':
      return { ...emptyWindowBoard('this-week'), range: week, fallback: 'last-week' };
    case 'new':
      return workedBoard({ rows: [], range: null, games: 0, everRated: false, notPlayed: 4 });
    case 'long': {
      const template = workedBoardRows()[0] as BoardRow;
      return workedBoard({
        rows: Array.from({ length: 150 }, (_, index) => ({
          ...template,
          puuid: `kit-long-${index}`,
          name: `Player Number ${index + 1}`,
          rating: 2_000 - index * 3,
          sortKey: 2_000 - index * 3,
          climb: { rBefore: 1200, rAfter: 2_000 - index * 3 },
        })),
      });
    }
    default:
      return null;
  }
}

/** `?state=chart`: one card per label case, so a collision shows at a glance in both themes and widths. */
const CHART_CASES: readonly {
  title: string;
  history: number[];
  reference: number;
  window: 'all-time' | 'this-week';
}[] = [
  {
    title: 'Monotone up (under)',
    history: [1200, 1214, 1231, 1240, 1262, 1280],
    reference: 1200,
    window: 'all-time',
  },
  {
    title: 'Monotone down (over)',
    history: [1200, 1188, 1171, 1160, 1142, 1130],
    reference: 1200,
    window: 'all-time',
  },
  { title: 'Flat (under)', history: [1200, 1200, 1200], reference: 1200, window: 'all-time' },
  {
    title: 'Dip to the line (over)',
    history: [1300, 1300, 1300, 1100, 1200],
    reference: 1200,
    window: 'all-time',
  },
  {
    title: 'Dip and recover (gutter)',
    history: [1250, 1260, 1270, 1280, 1190, 1230],
    reference: 1200,
    window: 'all-time',
  },
  {
    title: 'Week crossing 0 (gutter)',
    history: [0, 12, 30, 41, 18, -9, 6],
    reference: 0,
    window: 'this-week',
  },
];

/** M14.69's preview: four of the worked rows renamed into two clashes, then told apart. */
function sameNameRows() {
  const renamed = [
    { name: 'Ali', tag: 'EUW', firstGameAt: '2025-09-08T19:00:00Z' },
    { name: 'Ali', tag: 'EUW', firstGameAt: '2025-10-01T19:00:00Z' },
    { name: 'Sara', tag: 'EUW', firstGameAt: null },
    { name: 'Sara', tag: 'TR1', firstGameAt: null },
  ];
  const rows = workedBoardRows().map((row, index) => ({ ...row, name: renamed[index]?.name ?? row.name }));
  const names = distinctNames(
    rows.map((row, index) => ({
      puuid: row.puuid,
      name: row.name,
      tag: renamed[index]?.tag ?? null,
      firstGameAt: renamed[index]?.firstGameAt ?? null,
    })),
  );
  return rows.map((row) => withLabel(row, names));
}

export default async function KitBoardPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; viewer?: string; sort?: string; page?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const query = await searchParams;
  const state = query.state ?? 'all-time';
  const group = ORIGINAL_GROUP;
  const path = '/g/customs/leaderboard';
  const playerHref = (puuid: string) => `/g/customs/p/${puuid}` as Route;
  const board =
    stageBoard(state) ??
    (state === 'same-names'
      ? workedBoard({ rows: sameNameRows() })
      : workedBoard({ range: null, games: 14, resetDay: RESET_DAY }));

  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={false} account="signed-in">
        {state === 'chart' ? (
          <div className="flex-1">
            <div className="mx-auto grid w-full max-w-7xl gap-4 px-(--gutter) py-6 sm:grid-cols-2 lg:grid-cols-3 lg:py-8">
              {CHART_CASES.map((chart) => (
                <Card key={chart.title}>
                  <div className="flex flex-col gap-3 p-(--card-pad)">
                    <p className="text-sm font-bold">{chart.title}</p>
                    <RatingChart history={chart.history} reference={chart.reference} window={chart.window} />
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : state === 'player' ? (
          <div className="flex-1">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-(--gutter) py-6 *:max-w-3xl lg:py-8">
              <PlayerView
                lens="public"
                player={workedPlayer('Hana', { resetDay: RESET_DAY, range: null, window: 'all-time' })}
                group={group}
                viewerPuuid={null}
                path="/g/customs/p/hana"
                gameHref={(gameId) => `/g/customs/games/${gameId}` as Route}
                allGamesHref={'/g/customs/games?player=hana' as Route}
                timeZone="Africa/Cairo"
              />
            </div>
          </div>
        ) : (
          <BoardView
            board={board}
            viewerPuuid={board.rows.find((row) => row.name === query.viewer)?.puuid ?? null}
            sort={parseBoardSort(query.sort)}
            page={parseBoardPage(query.page)}
            path={path}
            playerHref={playerHref}
          />
        )}
      </Shell>
    </PageGroupProvider>
  );
}
