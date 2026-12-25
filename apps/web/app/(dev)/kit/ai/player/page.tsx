import type { Route } from 'next';
import { notFound } from 'next/navigation';
import { PlayerStats } from '@/app/_board/PlayerStats';
import { PlayerPage, PlayerView } from '@/app/_board/PlayerView';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { AiRecap } from '@/components/ai/AiRecap';
import { Shell } from '@/components/shell/Shell';
import { YouPage } from '@/components/shell/YouPage';
import { AI_SCOUTING_LABEL, AI_SCOUTING_TAP } from '@/lib/ai/recapCopy';
import { playerStage } from '@/lib/board/playerStage';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import {
  emptyPlayerStats,
  workedPlayer,
  workedPlayerStats,
  workedRecentGame,
} from '@/lib/testing/boardFixtures';

/**
 * Dev-only (M16.6; the monitor since M24): a player page with the AI scouting report, for the
 * screenshots the local data cannot reach without a model key. `?viewer=lead` draws the admin's `Hide`
 * (the real page decides it from the session); `?report=none` is the page with no report; `?lens=self`
 * is `/you` with the report (no Hide there). For the monitor: `?window=this-week|last-week`, `?own=1`
 * (the viewer's own public page), `?records=none` (a page whose records could not be read),
 * `?name=long`, `?state=new` (no game yet). A 404 in production.
 */

const KIT_REPORT = {
  kind: 'line' as const,
  lineId: '10000000-0000-4000-8000-000000000003',
  text: 'Hana lives in the mid lane: 24 games there at 58 percent, with Ahri the go-to pick on 11 games. Over the week Hana went 4 wins in 6 games, and the form held.',
};

/** Six games, so the monitor's list is as long as it gets. */
const KIT_RECENT = [
  workedRecentGame({ gameId: 'g6', won: true, side: 200, rBefore: 1392, rAfter: 1434, award: 'mvp' }),
  workedRecentGame({ gameId: 'g5' }),
  workedRecentGame({ gameId: 'g4', won: true, side: 200, rBefore: 1356, rAfter: 1392, pickRank: 2 }),
  workedRecentGame({ gameId: 'g3', role: 'mid', rBefore: 1365, rAfter: 1356 }),
  workedRecentGame({ gameId: 'g2', role: 'mid', won: true, winningSide: 100, rBefore: 1357, rAfter: 1365 }),
  workedRecentGame({
    gameId: 'g1',
    role: null,
    durationS: 240,
    rBefore: null,
    rAfter: null,
    blueWinProb: null,
  }),
];

export default async function KitAiPlayerPage({
  searchParams,
}: {
  searchParams: Promise<{
    viewer?: string;
    report?: string;
    lens?: string;
    window?: string;
    own?: string;
    records?: string;
    name?: string;
    state?: string;
  }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { viewer, report, lens, window, own, records, name, state } = await searchParams;
  const self = lens === 'self';
  const admin = viewer === 'lead';
  const group = ORIGINAL_GROUP;
  const week = window === 'this-week' || window === 'last-week' ? window : null;
  const player = workedPlayer('Hana', {
    recent: KIT_RECENT,
    ...(name === 'long' ? { name: 'Jinxed Lad Who Wanders' } : {}),
    ...(week === null
      ? {}
      : {
          window: week,
          track: 'week' as const,
          points: 86,
          games: 7,
          wins: 5,
          losses: 2,
          settling: false,
          rank: null,
          range: 'Sunday 6 Sep to Saturday 12 Sep',
          reference: 0,
          history: [0, 19, 3, 31, 52, 44, 60, 86],
        }),
    ...(state === 'new'
      ? { games: 0, wins: 0, losses: 0, ratedGames: 0, settling: true, rank: null, history: [], recent: [] }
      : {}),
  });
  const stats = records === 'none' || state === 'new' ? emptyPlayerStats(player.window) : workedPlayerStats();
  const path = `/g/customs/p/${player.puuid}`;
  const gameHref = (gameId: string) => `/g/customs/games/${gameId}` as Route;
  const allGamesHref = `/g/customs/games?player=${player.puuid}` as Route;
  const scouting =
    report === 'none' ? undefined : (
      <AiRecap
        recap={KIT_REPORT}
        groupId={group.id}
        label={AI_SCOUTING_LABEL}
        tap={AI_SCOUTING_TAP}
        footnote="Written Sunday 4 Oct"
        canHide={admin && !self}
        hideRedirect="/kit/ai/player"
      />
    );
  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={admin} account={admin || self ? 'signed-in' : 'anonymous'}>
        {self ? (
          <YouPage
            kind="linked"
            group={group}
            here="/g/customs/you"
            daily={null}
            admin={null}
            playerPage={path as Route}
            stage={playerStage({ player, you: true, gameHref, timeZone: 'Africa/Cairo' })}
            self={
              <PlayerView
                lens="self"
                player={player}
                group={group}
                viewerPuuid={player.puuid}
                path={path}
                gameHref={gameHref}
                allGamesHref={allGamesHref}
                timeZone="Africa/Cairo"
                scouting={scouting}
              />
            }
          />
        ) : (
          <PlayerPage
            player={player}
            group={group}
            viewerPuuid={own === '1' ? player.puuid : null}
            records={stats}
            board={'/g/customs/leaderboard' as Route}
            stats={<PlayerStats stats={stats} playerHref={(puuid) => `/g/customs/p/${puuid}` as Route} />}
            path={path}
            gameHref={gameHref}
            allGamesHref={allGamesHref}
            timeZone="Africa/Cairo"
            scouting={scouting}
          />
        )}
      </Shell>
    </PageGroupProvider>
  );
}
