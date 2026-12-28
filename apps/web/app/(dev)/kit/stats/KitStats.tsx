import type { ReactNode } from 'react';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { ChampionsSegment } from '@/app/_stats/ChampionsSegment';
import type { StatsLinks } from '@/app/_stats/parts';
import { RecordsSegment } from '@/app/_stats/RecordsSegment';
import { RecordsStage } from '@/app/_stats/RecordsStage';
import { StatsFrame } from '@/app/_stats/StatsFrame';
import { ChampionsStage, PlainStage, SegmentChoice, VersusStage } from '@/app/_stats/StatsStage';
import { VersusSegment } from '@/app/_stats/VersusSegment';
import { Shell } from '@/components/shell/Shell';
import type { QueueKind } from '@/lib/games/queue';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import type { WindowKind } from '@/lib/night';
import type { StatsSegment } from '@/lib/stats/copy';
import { NO_RECORDS_YET, RECORD_BEFORE, RECORD_NEXT } from '@/lib/stats/funCopy';
import { parseStatsParams, type StatsSearchParams, type StatsUrlState } from '@/lib/stats/segment';
import { plaqueRecords, recordsScene } from '@/lib/stats/stage';
import { kitPuuid, kitStats } from './sample';

/**
 * The Stats tab as `app/_stats/render.tsx` draws it, over the kit's sample games instead of a group's
 * (`sample.ts`): the same frame, stages and segments, the same URL state. Records and Champions live on
 * `/kit/stats`, 1v1 on `/kit/versus`, and every link on the page stays inside the kit.
 */

/** Where a kit state lives. `viewer` is the kit's own: a sample friend's key (`hana`), kept on every link. */
function kitHref(state: StatsUrlState, viewer: string | undefined): string {
  const params = new URLSearchParams();
  if (state.segment === 'champions') params.set('view', 'champions');
  params.set('window', state.window);
  if (state.segment !== 'versus' && state.mode === 'aram') params.set('mode', 'aram');
  if (state.segment === 'versus') {
    if (state.a !== undefined) params.set('a', state.a);
    if (state.b !== undefined) params.set('b', state.b);
  }
  if (state.all !== null) params.set('all', state.all);
  if (viewer !== undefined) params.set('viewer', viewer);
  return `${state.segment === 'versus' ? '/kit/versus' : '/kit/stats'}?${params.toString()}`;
}

export function KitStats({ segment, search }: { segment: StatsSegment; search: StatsSearchParams }) {
  const group = ORIGINAL_GROUP;
  const state = parseStatsParams(segment, search);
  const viewerKey = typeof search.viewer === 'string' ? search.viewer : undefined;
  const viewer = kitPuuid(viewerKey);
  const href = (extra: Partial<StatsUrlState>): string => kitHref({ ...state, ...extra }, viewerKey);
  const links: StatsLinks = {
    player: (puuid) => `/g/customs/p/${puuid}`,
    game: (gameId) => `/g/customs/games/${gameId}`,
    playerGames: (puuid) => `/g/customs/games?window=all-time&player=${puuid}`,
    showAll: (listId) => `${href({ all: listId })}#${listId}`,
    showFewer: (listId) => `${href({ all: null })}#${listId}`,
    expanded: state.all,
    lanes: null,
    roasts: true,
  };
  const frame = {
    segment,
    // As on the real tab: a segment link keeps the window, and the map between Records and Champions.
    segmentHref: (target: StatsSegment) =>
      href({ segment: target, all: null, mode: target === 'versus' ? 'sr' : state.mode }),
    window: state.window,
    windowHref: (window: WindowKind) => href({ window, all: null }),
  };
  const mode = { selected: state.mode, href: (next: QueueKind) => href({ mode: next, all: null }) };
  const seg = <SegmentChoice segment={segment} href={frame.segmentHref} />;
  const data = kitStats(state.window, state.mode);

  let page: ReactNode;
  if (segment === 'records') {
    const records = plaqueRecords(data.fun.records, links, viewer);
    page = (
      <StatsFrame
        {...frame}
        mode={mode}
        range={data.fun.range ?? (state.mode === 'sr' ? data.stats.range : null)}
        games={data.fun.games}
        capped={false}
        cap={2_000}
        hint={state.mode === 'sr' && data.stats.awards?.kind === 'running' ? data.stats.awards.line : null}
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
        <RecordsSegment stats={data.stats} fun={data.fun} links={links} />
      </StatsFrame>
    );
  } else if (segment === 'champions') {
    page = (
      <StatsFrame
        {...frame}
        mode={mode}
        range={data.fun.range}
        games={data.fun.games}
        capped={false}
        cap={2_000}
        stage={<ChampionsStage fun={data.fun} viewerPuuid={viewer} seg={seg} />}
      >
        <ChampionsSegment fun={data.fun} links={links} />
      </StatsFrame>
    );
  } else {
    const versus = data.versus(state.a ?? null, state.b ?? null);
    page = (
      <StatsFrame
        {...frame}
        range={versus.range}
        games={versus.games}
        capped={false}
        cap={2_000}
        stage={
          <VersusStage
            versus={versus}
            viewerPuuid={viewer}
            links={links}
            pairHref={(a, b) => href({ a, b, all: null })}
            seg={seg}
          />
        }
      >
        <VersusSegment versus={versus} stats={data.stats} fun={data.fun} links={links} action="/kit/versus" />
      </StatsFrame>
    );
  }

  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={false} account="signed-in">
        {page}
      </Shell>
    </PageGroupProvider>
  );
}
