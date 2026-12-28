import type { Metadata } from 'next';
import { WINDOW_LABELS } from '@/lib/board/copy';
import { windowHref as boardWindowHref } from '@/lib/board/window';
import { GAMES_MODE_LABELS } from '@/lib/games/copy';
import { gamesListHref } from '@/lib/games/filters';
import { isOriginalGroup, type PageGroup } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { groupBase, groupHref } from '@/lib/nav';
import { groupPageTitle } from '@/lib/og/titles';
import { CLASSIC_PARAM, PLACES } from '@/lib/skin/places';
import { cachedStatsSegment, statsCacheKey } from '@/lib/stats/cached';
import { SEGMENT_LABELS, STATS_LABEL, type StatsSegment } from '@/lib/stats/copy';
import { NO_RECORDS_YET, RECORD_BEFORE, RECORD_NEXT } from '@/lib/stats/funCopy';
import { groupHasRoasts } from '@/lib/stats/roasts';
import {
  modeHref,
  parseStatsParams,
  type StatsSearchParams,
  type StatsUrlState,
  segmentHref,
  segmentPath,
  showAllHref,
  showFewerHref,
  stateHref,
  windowHref,
} from '@/lib/stats/segment';
import { plaqueRecords, recordsScene } from '@/lib/stats/stage';
import { nightTimeZone } from '@/lib/tonight/night';
import { currentViewer } from '@/lib/viewer';
import { ChampionsSegment } from './ChampionsSegment';
import type { StatsLinks } from './parts';
import { RecordsSegment } from './RecordsSegment';
import { RecordsStage } from './RecordsStage';
import { StatsFrame } from './StatsFrame';
import { ChampionsStage, PlainStage, SegmentChoice, VersusStage } from './StatsStage';
import { VersusSegment } from './VersusSegment';

/**
 * The three Stats routes (M14.17) share this: resolve the group, parse the URL, read **only this
 * segment's data, only this group's games**, and draw it in the frame. Records reads `/stats`' fold
 * and `/fun`'s records in one read; Champions only `/fun`'s; 1v1 `/1v1`'s plus the duos block.
 *
 * The data comes through the group's Stats cache (`lib/stats/cached.ts`): the same for every
 * viewer, expired when a game lands or ratings move. Links are built here, outside it, and so is the
 * stage (M24, docs/05-design.md 16.3): it reads the same view and who is looking (the layout's own
 * session lookup, React-cached, so no read is added), and says the viewer's line when the view has one.
 */

export interface StatsRouteProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<StatsSearchParams>;
}

export async function statsMetadata(segment: StatsSegment, props: StatsRouteProps): Promise<Metadata> {
  const group = await requirePageGroup((await props.params).slug);
  const state = parseStatsParams(segment, await props.searchParams);
  const parts = [WINDOW_LABELS[state.window]];
  if (state.mode === 'aram') parts.push(GAMES_MODE_LABELS.aram);
  return { title: groupPageTitle(group, ...parts, SEGMENT_LABELS[segment], STATS_LABEL) };
}

function statsLinks(group: PageGroup, base: string, state: StatsUrlState, classic: boolean): StatsLinks {
  const gamesBase = groupHref(group, { page: 'games' }) ?? `${groupBase(group)}/games`;
  return {
    // The window follows you onto the player page (M14.42, scene-walk gap 13).
    player: (puuid) => {
      const href = groupHref(group, { page: 'player', puuid });
      return href === null ? null : boardWindowHref(href, state.window);
    },
    game: (gameId) =>
      groupHref(group, { page: 'game', gameId }) ?? `${gamesBase}/${encodeURIComponent(gameId)}`,
    playerGames: (puuid) =>
      gamesListHref(gamesBase, {
        window: 'all-time',
        mode: state.segment === 'versus' ? 'sr' : state.mode,
        player: puuid,
        page: 1,
      }),
    showAll: (listId) => showAllHref(base, state, listId),
    showFewer: (listId) => showFewerHref(base, state, listId),
    expanded: state.all,
    lanes: isOriginalGroup(group) && !classic ? PLACES.lanes : null,
    roasts: groupHasRoasts(group),
  };
}

export async function renderStatsSegment(segment: StatsSegment, props: StatsRouteProps) {
  const group = await requirePageGroup((await props.params).slug);
  const base = groupHref(group, { page: 'stats' }) ?? `${groupBase(group)}/stats`;
  const query = await props.searchParams;
  const state = parseStatsParams(segment, query);
  const links = statsLinks(group, base, state, query[CLASSIC_PARAM] === '1');
  const key = { groupId: group.id, window: state.window, timeZone: nightTimeZone() };
  const frame = {
    segment,
    segmentHref: (target: StatsSegment) => segmentHref(base, state, target),
    window: state.window,
    windowHref: (window: Parameters<typeof windowHref>[2]) => windowHref(base, state, window),
  };
  const mode = { selected: state.mode, href: (next: typeof state.mode) => modeHref(base, state, next) };
  const seg = <SegmentChoice segment={segment} href={frame.segmentHref} />;

  if (segment === 'records') {
    const [{ stats, fun }, viewer] = await Promise.all([
      cachedStatsSegment(statsCacheKey({ ...key, segment: 'records', mode: state.mode })),
      currentViewer(group.id),
    ]);
    const records = plaqueRecords(fun.records, links, viewer?.puuid ?? null);
    return (
      <StatsFrame
        {...frame}
        mode={mode}
        range={fun.range ?? (state.mode === 'sr' ? stats.range : null)}
        games={fun.games}
        capped={fun.capped}
        cap={fun.cap}
        hint={state.mode === 'sr' && stats.awards?.kind === 'running' ? stats.awards.line : null}
        stage={
          records.length === 0 ? (
            <PlainStage segment="records" seg={seg} say={NO_RECORDS_YET} />
          ) : (
            <RecordsStage
              scene={recordsScene()}
              records={records}
              seg={seg}
              words={{ before: RECORD_BEFORE, next: RECORD_NEXT }}
            />
          )
        }
      >
        <RecordsSegment stats={stats} fun={fun} links={links} />
      </StatsFrame>
    );
  }

  if (segment === 'champions') {
    const [fun, viewer] = await Promise.all([
      cachedStatsSegment(statsCacheKey({ ...key, segment: 'champions', mode: state.mode })),
      currentViewer(group.id),
    ]);
    return (
      <StatsFrame
        {...frame}
        mode={mode}
        range={fun.range}
        games={fun.games}
        capped={fun.capped}
        cap={fun.cap}
        stage={<ChampionsStage fun={fun} viewerPuuid={viewer?.puuid ?? null} seg={seg} />}
      >
        <ChampionsSegment fun={fun} links={links} />
      </StatsFrame>
    );
  }

  const [{ versus, stats, fun }, viewer] = await Promise.all([
    cachedStatsSegment(statsCacheKey({ ...key, segment: 'versus', a: state.a, b: state.b })),
    currentViewer(group.id),
  ]);
  return (
    <StatsFrame
      {...frame}
      range={versus.range}
      games={versus.games}
      capped={versus.capped}
      cap={versus.cap}
      stage={
        <VersusStage
          versus={versus}
          viewerPuuid={viewer?.puuid ?? null}
          links={links}
          // The step is the same URL Pick two writes: the pair is the page's state.
          pairHref={(a, b) => stateHref(base, state, { a, b, all: null })}
          seg={seg}
        />
      }
    >
      <VersusSegment
        versus={versus}
        stats={stats}
        fun={fun}
        links={links}
        action={segmentPath(base, 'versus')}
      />
    </StatsFrame>
  );
}
