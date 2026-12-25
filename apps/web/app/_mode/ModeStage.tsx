import { classPool } from '@customs/core';
import type { RoleValue } from '@customs/db';
import type { Route } from 'next';
import Link from 'next/link';
import { ddragonChampionId } from '@/lib/champs/ddragon';
import { championLane } from '@/lib/champs/lanes';
import { listChampions } from '@/lib/champs/names';
import { FEARLESS_RESET_BUTTON, FEARLESS_RESET_CANCEL, FEARLESS_RESET_TITLE } from '@/lib/fearless/copy';
import type { FearlessView } from '@/lib/fearless/types';
import type { PageGroup } from '@/lib/groups/pageGroup';
import type { ModeCardView } from '@/lib/mode/card';
import { championTable } from '@/lib/mode/champions';
import { modePanelHref } from '@/lib/mode/hrefs';
import { modeStage, type StageChoice, type StageTables } from '@/lib/mode/stage';
import { withLobby } from '@/lib/tonight/switcher';
import { LANE_SHORT, laneSaid } from '@/lib/tonight/words';
import { Mid, Say } from '../_hall/parts';
import { Stage } from '../_hall/Stage';
import { ChampWall } from './ChampWall';

/**
 * The champion facts the stage reads (`lib/mode/stage.ts` takes them as an argument, so its client
 * leaf ships no table): the roster and its usual lanes, as the pool under it files them, the class
 * and region pools the rules check (`championTable`), and each champion's picture name at the pin.
 */
export function stageTables(): StageTables {
  const table = championTable();
  return {
    roster: listChampions(),
    laneOf: championLane,
    faceOf: ddragonChampionId,
    classIds: (tag) => classPool(tag, table),
    regionIds: (region) => [...table].filter(([, facts]) => facts.region?.includes(region)).map(([id]) => id),
    laneShort: LANE_SHORT,
    laneSaid,
  };
}

export interface ModeStageProps {
  group: Pick<PageGroup, 'slug'>;
  fearless: FearlessView;
  view: ModeCardView;
  /** `?lane=`, as it came: a lane, or `banned`. */
  lane: string | string[] | null | undefined;
  viewerLane: RoleValue | null;
  viewerSide: 'blue' | 'red' | null;
  poolSince: string | null;
  /** M22.6: with two or more lobbies live, the one the page is about; every link keeps it. */
  lobbyId: string | null;
  /** The dev kit's own addresses. Absent: the page's (`modePanelHref`). */
  hrefOf?: ((choice: StageChoice) => Route) | undefined;
}

/**
 * `/g/<slug>/mode` on the hall's stage (docs/05-design.md 16, M24): what is open to pick, as a wall.
 * A server component: it reads nothing new (the panel's own data, `loadModePanel`), folds it into the
 * stage's one list, and hands that to the client leaf. The lanes keep today's addresses
 * (`modePanelHref`), plus `?lane=banned` for the bans the panel folds under each lane.
 */
export function ModeStage(props: ModeStageProps) {
  const href = (choice: StageChoice): Route => {
    const lane =
      choice === 'banned'
        ? (`${modePanelHref(props.group)}?lane=banned` as Route)
        : modePanelHref(props.group, choice);
    return props.lobbyId === null ? lane : withLobby(lane, props.lobbyId);
  };
  const stage = modeStage(
    {
      view: props.view,
      pool: props.fearless.champions,
      poolSince: props.poolSince,
      games: props.fearless.games ?? 0,
      lane: props.lane,
      viewerLane: props.viewerLane,
      viewerSide: props.viewerSide,
      href: props.hrefOf ?? href,
    },
    stageTables(),
  );
  // Keyed by the lane the address asked for: a new address is a new wall, not the last one's state.
  return <ChampWall key={stage.choice} stage={stage} />;
}

const DARK = ['off', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off'] as const;

/**
 * `Reset fearless` with no JavaScript, on the hall's middle screen (M14.30; M24): the question, what it
 * clears, the one press and the way back. Tonight's place in the hall, because both answers lead
 * there. The page owns the route it posts to (`action`), so this file never names it.
 */
export function ResetStage({
  body,
  action,
  groupId,
  tonight,
}: {
  /** `All 34 bans are cleared and every champion is open again. Discord gets told.` */
  body: string;
  action: string;
  groupId: string;
  /** `/g/<slug>`: where the post comes back to, and where `Cancel` goes. */
  tonight: Route;
}) {
  return (
    <Stage
      // Every light down: no side has anything to do with the question.
      scene={{ place: 'tonight', seats: DARK, left: 'off', right: 'off', power: 0.1, cup: 0 }}
      center={
        <Mid>
          <Say size="m">{FEARLESS_RESET_TITLE}</Say>
          <p className="st-line">{body}</p>
          <div className="st-acts">
            <form method="post" action={action}>
              <input type="hidden" name="groupId" value={groupId} />
              <input type="hidden" name="redirectTo" value={tonight} />
              <button type="submit" className="st-big">
                {FEARLESS_RESET_BUTTON}
              </button>
            </form>
            <Link prefetch="auto" href={tonight} className="st-link">
              {FEARLESS_RESET_CANCEL}
            </Link>
          </div>
        </Mid>
      }
    />
  );
}
