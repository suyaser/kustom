import type { Metadata, Route } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AiRecap } from '@/components/ai/AiRecap';
import { MovedPage } from '@/components/shell/MovedPage';
import { AI_SCOUTING_LABEL, AI_SCOUTING_TAP } from '@/lib/ai/recapCopy';
import { loadPlayerScoutingOrNone } from '@/lib/ai/scoutingRead';
import { allGamesHref, gameHrefFor, leaderboardPath, playerHrefFor, playerPath } from '@/lib/board/hrefs';
import { loadPlayerBoard } from '@/lib/board/load';
import { PLAYER_WINDOW, windowHref, windowOrDefault } from '@/lib/board/window';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import type { WindowKind } from '@/lib/night';
import { loadPlayerHead } from '@/lib/og/heads';
import { playerImagePath, shareMetadata } from '@/lib/og/meta';
import { groupPageTitle } from '@/lib/og/titles';
import { createPublicClient } from '@/lib/publicClient';
import { hasMoved } from '@/lib/skin/moved';
import { asKept, fighterPlace, type KeptQuery } from '@/lib/skin/places';
import { loadPlayerStats } from '@/lib/stats/load';
import { getServiceClient } from '@/lib/supabase';
import { renderWebName } from '@/lib/tonight/copy';
import { nightTimeZone } from '@/lib/tonight/night';
import { loadYouVersus, type YouVersusRow, youVsOne } from '@/lib/versus/you';
import { currentViewer } from '@/lib/viewer';
import { PlayerStats } from '../../../../../_board/PlayerStats';
import { PlayerPage as PlayerPageView } from '../../../../../_board/PlayerView';
import { YouVsThemCard } from '../../../../../_board/YouVersus';

/**
 * `/g/<slug>/p/<puuid>`, one player in one group (M14.15; M13.10's move; the hall since M24). The
 * public lens, for everyone, your own page included (the Board tab is current; `/g/<slug>/you` is the
 * self lens): their monitor on the stage, the window choices and everything else in the sheet.
 *
 * **Keyed by PUUID**, read with the anon key, the group's games and ratings only: a person's page in
 * group A says nothing about group B, and a PUUID with nothing in this group is this group's 404
 * even if they play in another. Default window `All time`; an unknown `?window=` falls back to it.
 *
 * `/p/<puuid>` 308s here for the original group (`next.config.ts`).
 */
export const dynamic = 'force-dynamic';

/** What an id of a player can look like: anything else is a 404 without a read. */
const PUUID = /^[\w-]{8,100}$/;

interface PlayerPageProps {
  params: Promise<{ slug: string; puuid: string }>;
  searchParams: Promise<KeptQuery & { window?: string | string[] }>;
}

const loadPlayer = cache(async (puuid: string, groupId: string, window: WindowKind) =>
  loadPlayerBoard(createPublicClient(), puuid, { window, groupId, timeZone: nightTimeZone() }),
);

/** The records, `lib/stats`' own fold over the same window and group (M5.20). */
const loadSections = cache(async (puuid: string, groupId: string, window: WindowKind) =>
  loadPlayerStats(createPublicClient(), puuid, { window, groupId, timeZone: nightTimeZone() }),
);

export async function generateMetadata({ params }: PlayerPageProps): Promise<Metadata> {
  const { slug, puuid } = await params;
  const group = await requirePageGroup(slug);
  // One small read (performance plan, phase 1): every prefetch of this page runs this, never the
  // page's loader.
  const player = await loadPlayerHead(decode(puuid), group.id);
  if (player === null) return { title: groupPageTitle(group) };
  const title = groupPageTitle(group, renderWebName(player.name));
  // The card is always the all-time numbers (M11.4), whatever window this page was opened on.
  return { title, ...shareMetadata(playerImagePath(group.slug, player.puuid), title) };
}

export default async function PlayerPage({ params, searchParams }: PlayerPageProps) {
  const [{ slug, puuid: raw }, query] = await Promise.all([params, searchParams]);
  const group = await requirePageGroup(slug);
  const puuid = decode(raw);
  // The original group's people have their page on its front page; the card of this link stays here.
  if (await hasMoved(group, query)) {
    if (!PUUID.test(puuid)) notFound();
    // No name is somebody nobody knows, or a read that failed: the front page finds out which.
    const head = await loadPlayerHead(puuid, group.id);
    return (
      <MovedPage title={head === null ? group.name : renderWebName(head.name)} to={fighterPlace(puuid)} />
    );
  }
  const window = windowOrDefault(query.window, PLAYER_WINDOW);

  const [player, stats, viewer, scouting] = await Promise.all([
    loadPlayer(puuid, group.id, window),
    loadSections(puuid, group.id, window),
    currentViewer(group.id),
    // M16.6: the stored scouting report, read only (a page view never writes one); nothing for a
    // group without Premium.
    loadPlayerScoutingOrNone(getServiceClient, { groupId: group.id, puuid, timeZone: nightTimeZone() }),
  ]);
  if (player === null) notFound();
  // You vs them (M14.35): a linked viewer on somebody else's page. A failed read is no card.
  const mine =
    viewer !== null && viewer.puuid !== player.puuid ? await youVersusOrNull(viewer.puuid, group.id) : null;

  return (
    <PlayerPageView
      player={player}
      group={group}
      viewerPuuid={viewer?.puuid ?? null}
      // The monitor's two sides and partners: the same view the records under it draw, no second read.
      records={stats}
      // Back to the board they came from: the same window.
      board={windowHref(leaderboardPath(group), window) as Route}
      scouting={
        scouting === null ? undefined : (
          <AiRecap
            recap={{ kind: 'line', lineId: scouting.lineId, text: scouting.text }}
            groupId={group.id}
            label={AI_SCOUTING_LABEL}
            tap={AI_SCOUTING_TAP}
            footnote={scouting.written}
            // Admins and the owner only; `POST /api/admin/ai/hide` checks again.
            canHide={viewer?.isAdmin === true}
            hideRedirect={asKept(playerPath(group, player.puuid), query)}
          />
        )
      }
      versus={
        mine === null ? null : (
          <YouVsThemCard name={renderWebName(player.name)} row={youVsOne(mine, player.puuid)} />
        )
      }
      stats={<PlayerStats stats={stats} playerHref={playerHrefFor(group, window)} />}
      path={playerPath(group, player.puuid)}
      gameHref={gameHrefFor(group)}
      allGamesHref={allGamesHref(group, player.puuid)}
      timeZone={nightTimeZone()}
    />
  );
}

/** The viewer's You-vs-them rows in this group, or `null` (logged) when the read fails. */
async function youVersusOrNull(viewerPuuid: string, groupId: string): Promise<YouVersusRow[] | null> {
  try {
    return await loadYouVersus(createPublicClient(), { groupId, viewerPuuid, timeZone: nightTimeZone() });
  } catch (error) {
    console.error('player: reading you vs them failed', error);
    return null;
  }
}

/** The route segment arrives percent-encoded; a malformed one is nobody (the 404). */
function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return '';
  }
}
