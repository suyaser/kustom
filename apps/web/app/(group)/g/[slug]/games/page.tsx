import type { Metadata, Route } from 'next';
import { permanentRedirect, redirect } from 'next/navigation';
import { cachedGroupCalibration } from '@/lib/games/calibrationCache';
import { GAMES_LABEL, GAMES_MODE_LABELS, GAMES_WINDOW_LABELS } from '@/lib/games/copy';
import { type GamesSearchParams, gamesListHref, parseGamesFilters } from '@/lib/games/filters';
import { loadGamesList } from '@/lib/games/list';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { groupHref } from '@/lib/nav';
import { groupPageTitle } from '@/lib/og/titles';
import { createPublicClient } from '@/lib/publicClient';
import { hasMoved } from '@/lib/skin/moved';
import { roundsPlace } from '@/lib/skin/places';
import { nightTimeZone } from '@/lib/tonight/night';
import { currentViewer } from '@/lib/viewer';
import { GamesList } from '../../../../_games/GamesList';

/**
 * `/g/<slug>/games` (M14.16, folding in M13.11's list): the group's games only, 25 a page, newest
 * first, filtered by date, mode and player in the URL, each row a link to its game page. Anon key
 * through RLS; the viewer's session only adds their own line to the rows they played.
 *
 * The 1.0 `/games` 308s here for the original group (next.config), its `?p=` / `?queue=` 308 once
 * more to this page's own spelling.
 */
export const dynamic = 'force-dynamic';

interface GamesPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<GamesSearchParams & { host?: string | string[] }>;
}

export async function generateMetadata({ params, searchParams }: GamesPageProps): Promise<Metadata> {
  const group = await requirePageGroup((await params).slug);
  const { filters } = parseGamesFilters(await searchParams);
  const parts = [GAMES_WINDOW_LABELS[filters.window]];
  if (filters.mode === 'aram') parts.push(GAMES_MODE_LABELS.aram);
  return { title: groupPageTitle(group, ...parts, GAMES_LABEL) };
}

export default async function GamesPage({ params, searchParams }: GamesPageProps) {
  const group = await requirePageGroup((await params).slug);
  const query = await searchParams;
  const { filters, legacy } = parseGamesFilters(query);
  // The original group's rounds are the nights on its front page, and one person's are on their page.
  if (await hasMoved(group, query)) redirect(roundsPlace(filters.player) as Route);
  const base = groupHref(group, { page: 'games' }) ?? `/g/${encodeURIComponent(group.slug)}/games`;
  if (legacy) permanentRedirect(gamesListHref(base, filters) as Route);

  const view = await loadGamesList(createPublicClient(), {
    groupId: group.id,
    filters,
    // A promise: the list's reads start without waiting for the session (app-perf).
    viewerPuuid: currentViewer(group.id).then((viewer) => viewer?.puuid ?? null),
    timeZone: nightTimeZone(),
    calibration: cachedGroupCalibration,
  });
  return <GamesList view={view} base={base} />;
}
