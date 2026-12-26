import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Sheet } from '@/app/_hall/Sheet';
import { loadModePanel } from '@/app/_mode/loadPanel';
import { ModePanelBody } from '@/app/_mode/ModePanelBody';
import { ModeStage } from '@/app/_mode/ModeStage';
import { RatedChip } from '@/app/_mode/RatedChip';
import { LobbyLabelText } from '@/app/_tonight/LobbyLabelText';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { MODE_NAMES, PANEL_CRUMB_TONIGHT } from '@/lib/mode/copy';
import { modeCardHref } from '@/lib/mode/hrefs';
import { loadGroupMode } from '@/lib/mode/load';
import { modeName } from '@/lib/mode/ruleCopy';
import { loadModeState } from '@/lib/mode/tonightRead';
import { groupHome } from '@/lib/nav';
import { groupPageTitle } from '@/lib/og/titles';
import { createPublicClient } from '@/lib/publicClient';
import { hasMoved } from '@/lib/skin/moved';
import { type KeptQuery, PLACES } from '@/lib/skin/places';
import { viewerIsAdmin } from '@/lib/tonight/viewer';
import { currentViewerState } from '@/lib/viewer';

/**
 * The mode panel as a full page (M14.30; 05-design.md 8.5.3, and 16 since M24): what `/g/<slug>/mode`
 * renders on a hard load (a Discord link, a reload, a pasted link, no JS). The first screen is the
 * hall's stage with the champion wall (`ModeStage`: who is open for one lane, and the page's h1). The
 * sheet under it is the same body as the overlay, headed by the mode's name, with the way back to
 * Tonight. Never a 404 for a group that exists. The overlay is `../@panel/(.)mode`. In the original group
 * the page is the host's: everybody else goes to Picks on the front page (`lib/skin/places.ts`).
 */
export const dynamic = 'force-dynamic';

interface ModePageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<KeptQuery & { lane?: string | string[]; lobby?: string | string[] }>;
}

export async function generateMetadata({ params }: ModePageProps): Promise<Metadata> {
  const group = await requirePageGroup((await params).slug);
  const client = createPublicClient();
  const [mode, state] = await Promise.all([loadGroupMode(client, group.id), loadModeState(client, group.id)]);
  // M15.5: a pending rule names the page (`Class wars`), else the standing mode.
  const name = state?.pending ? modeName(state.pending) : MODE_NAMES[mode];
  return { title: { absolute: groupPageTitle(group, name) } };
}

export default async function ModePage({ params, searchParams }: ModePageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { lane, lobby } = query;
  // The original group's open champions are Picks on its front page; the mode itself is the host's.
  const group = await requirePageGroup(slug);
  if ((await hasMoved(group, query)) && !viewerIsAdmin(await currentViewerState(group.id))) {
    redirect(PLACES.picks as Route);
  }
  const data = await loadModePanel(slug, lane, lobby);

  return (
    <>
      <ModeStage
        group={data.group}
        fearless={data.fearless}
        view={data.view}
        lane={lane}
        viewerLane={data.viewerLane}
        viewerSide={data.viewerSide}
        poolSince={data.poolSince}
        lobbyId={data.lobby?.id ?? null}
      />
      <Sheet
        peek={
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="mode-panel-title">{modeName(data.view.shown)}</h2>
            {/* The chip is set in the text face, not the sheet line's display face. */}
            <span className="font-sans">
              <RatedChip rated={data.view.rated} />
            </span>
          </div>
        }
      >
        <nav aria-label="Breadcrumb" className="mb-3 text-xs text-muted-foreground">
          <span className="[overflow-wrap:anywhere]">{data.group.name}</span>
          <span aria-hidden="true">{' · '}</span>
          <Link
            href={
              data.lobby === null
                ? groupHome(data.group)
                : (`${groupHome(data.group)}?lobby=${data.lobby.id}` as Route)
            }
            className="inline-flex min-h-11 items-center underline underline-offset-3"
          >
            {PANEL_CRUMB_TONIGHT}
          </Link>
          {data.lobby === null ? null : (
            <>
              {', '}
              <span className="min-w-0 [overflow-wrap:break-word]">
                <LobbyLabelText label={data.lobby.label} />
              </span>
            </>
          )}
        </nav>
        <ModePanelBody
          mode={data.mode}
          fearless={data.fearless}
          view={data.view}
          viewerSide={data.viewerSide}
          lane={data.lane}
          viewerLane={data.viewerLane}
          isAdmin={data.isAdmin}
          poolSince={data.poolSince}
          liveTables={data.liveTables}
          cardHref={modeCardHref(data.group)}
          // The stage has the h1; the sheet's first line is the mode's name, the h2 the lanes sit under.
          heading="h2"
          headingId="mode-panel-title"
          head={false}
        />
      </Sheet>
    </>
  );
}
