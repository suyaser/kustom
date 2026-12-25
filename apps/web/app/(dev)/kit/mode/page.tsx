import type { ModeRow, PendingRule } from '@customs/core';
import type { Route } from 'next';
import { notFound } from 'next/navigation';
import { Sheet } from '@/app/_hall/Sheet';
import { ModeOverlay } from '@/app/_mode/ModeOverlay';
import { ModePanelBody } from '@/app/_mode/ModePanelBody';
import { ModeStage, ResetStage } from '@/app/_mode/ModeStage';
import { RatedChip } from '@/app/_mode/RatedChip';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { demoPool } from '@/app/_tonight/fixtures';
import { Shell } from '@/components/shell/Shell';
import { fearlessResetBody } from '@/lib/fearless/copy';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { modeCardView } from '@/lib/mode/card';
import { championTable } from '@/lib/mode/champions';
import { modeTitle } from '@/lib/mode/copy';
import { modeCardHref } from '@/lib/mode/hrefs';
import { modeName } from '@/lib/mode/ruleCopy';
import { ruleFromKey } from '@/lib/mode/spinEvents';
import { parseLane } from '@/lib/mode/view';
import { groupHome } from '@/lib/nav';

/**
 * Dev-only: the mode page as a hard load renders it (M14.30, M15.5; the stage and its sheet since
 * M24), from fixtures, for the states the local data cannot reach without writing to the shared
 * stack: `?mode=normal`, `?pool=empty`, `?lane=<role>|banned`, `?admin=1`; M15.5
 * `?rule=class:Tank|region|mirror`, `?drawn=1` (after Roll: the rule locked on a balanced lobby),
 * region wars always on Ionia vs Noxus (M20 D9; M20.5 `?pair=piltover:zaun` for another pair),
 * `?side=red` (seated on red), `?rated=0|1`, `?seat=<role>` (a seat with no `?lane=`: the wall
 * opens on it). `?reset=1`: the no-JavaScript `Reset fearless` question (its form posts nowhere here).
 * `?overlay=1`: the same body as the panel over Tonight draws it (`ModeOverlay`), `&lobby=1` with a
 * lobby's name in its bar.
 * A 404 in production.
 */
export default async function KitModePage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string;
    pool?: string;
    lane?: string;
    admin?: string;
    rule?: string;
    drawn?: string;
    pair?: string;
    side?: string;
    rated?: string;
    seat?: string;
    reset?: string;
    overlay?: string;
    lobby?: string;
  }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { mode, pool, lane, admin, rule, drawn, pair, side, rated, seat, reset, overlay, lobby } =
    await searchParams;
  const [blue = 'ionia', red = 'noxus'] = (pair ?? '').split(':').filter((one) => one.length > 0);
  const group = ORIGINAL_GROUP;
  const standing = mode === 'normal' ? 'normal' : 'fearless';
  const fearless = pool === 'empty' ? { champions: [], resetAt: null, games: 0 } : demoPool(false);
  const option = ruleFromKey(rule);
  const pending: PendingRule | null =
    option === null ? null : option.id === 'region' ? { id: 'region', blue, red } : option;
  const override = rated === '1' ? true : rated === '0' ? false : null;
  const locked = drawn === '1' && pending !== null;
  // After Roll the row is empty: its rule and Rated moved onto the lock (M20.7).
  const row: ModeRow = locked
    ? { standing, pending: null, rated: null }
    : { standing, pending, rated: override };
  const view = modeCardView({
    row,
    lobbyStatus: locked ? 'balanced' : null,
    lock: locked ? { standing, mode: pending, rated: override } : null,
    bans: fearless.champions.map((champion) => champion.id),
    table: championTable(),
  });
  if (reset === '1') {
    return (
      <PageGroupProvider group={group}>
        <Shell group={group} isAdmin account="signed-in">
          <ResetStage
            body={fearlessResetBody(fearless.champions.length)}
            action="/kit/mode"
            groupId={group.id}
            tonight={groupHome(group)}
          />
        </Shell>
      </PageGroupProvider>
    );
  }
  const chosen = parseLane(lane);
  const seated = parseLane(seat);
  const viewerLane = seated !== 'all' ? seated : chosen === 'all' ? null : chosen;
  const viewerSide = side === 'red' ? 'red' : side === 'blue' ? 'blue' : null;
  if (overlay === '1') {
    return (
      <PageGroupProvider group={group}>
        <Shell group={group} isAdmin={admin === '1'} account="anonymous">
          <ModeOverlay
            headingId="mode-panel-title"
            title={modeTitle(modeName(view.shown))}
            lobbyLabel={lobby === '1' ? "Ana's lobby" : null}
          >
            <ModePanelBody
              mode={standing}
              fearless={fearless}
              view={view}
              lane={chosen}
              viewerLane={viewerLane}
              viewerSide={viewerSide}
              isAdmin={admin === '1'}
              poolSince="Thu 1 Oct"
              cardHref={modeCardHref(group)}
              heading="h2"
              headingId="mode-panel-title"
            />
          </ModeOverlay>
        </Shell>
      </PageGroupProvider>
    );
  }
  // The lanes stay on this page, with the state it was opened in.
  const kept = Object.entries({ mode, pool, admin, rule, drawn, pair, side, rated, seat }).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  );
  const hrefOf = (choice: string) =>
    `/kit/mode?${new URLSearchParams([...kept, ['lane', choice]]).toString()}` as Route;
  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={admin === '1'} account="anonymous">
        <ModeStage
          group={group}
          fearless={fearless}
          view={view}
          lane={lane}
          viewerLane={viewerLane}
          viewerSide={viewerSide}
          poolSince="Thu 1 Oct"
          lobbyId={null}
          hrefOf={hrefOf}
        />
        <Sheet
          peek={
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h2 id="mode-panel-title">{modeName(view.shown)}</h2>
              <span className="font-sans">
                <RatedChip rated={view.rated} />
              </span>
            </div>
          }
        >
          <ModePanelBody
            mode={standing}
            fearless={fearless}
            view={view}
            lane={chosen}
            viewerLane={viewerLane}
            viewerSide={viewerSide}
            isAdmin={admin === '1'}
            poolSince="Thu 1 Oct"
            cardHref={modeCardHref(group)}
            heading="h2"
            headingId="mode-panel-title"
            head={false}
          />
        </Sheet>
      </Shell>
    </PageGroupProvider>
  );
}
