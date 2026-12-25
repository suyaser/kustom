import type { ClassTag } from '@customs/core';
import type { RoleValue } from '@customs/db';
import type { Route } from 'next';
import { DDRAGON_ORIGIN, DDRAGON_VERSION } from '../champs/ddragonPin';
import { REGION_NAMES, type RegionId } from '../champs/regions';
import {
  FEARLESS_BANNED_LABEL,
  FEARLESS_BANNED_WORD,
  FEARLESS_NOT_RATED_IN_GAME,
  FEARLESS_NOT_RATED_NEXT,
  FEARLESS_OPEN_WORD,
  fearlessBannedCount,
  fearlessPoolSince,
} from '../fearless/copy';
import { LANE_ORDER } from '../laneOrder';
import type { ModeCardView } from './cardView';
import { MODE_NAMES, NORMAL_STATUS } from './copy';
import { CLASS_SINGULAR, classEmptyLane, MIRROR_STATUS, regionEmptyLane } from './ruleCopy';
import { ruleChosenNotice } from './ruleNotices';

/**
 * The mode page on the hall's stage (docs/05-design.md 16, M24): who is open tonight, as a wall of
 * champion squares under one sentence. Pure, and with no champion table of its own: the server hands
 * the tables in ({@link StageTables}), so the client leaf that reads this file ships none of them.
 *
 * One list answers everything on the stage (the wall, the counts on the wings, the find box), so they
 * cannot disagree, and they are the numbers the sheet under it prints (`fearlessCounts`).
 */

/** What the wall shows: one lane, or everything banned. */
export type StageChoice = RoleValue | 'banned';

/** `out`: outside the rule's pool (not a tank, not from the region). */
export type StageState = 'open' | 'banned' | 'out';

export interface StageChamp {
  id: number;
  name: string;
  /** The lane it is filed under (`championLane`); null for an id the roster does not have. */
  lane: RoleValue | null;
  state: StageState;
  /** Region wars before anyone has a side: who may pick it. */
  pick?: 'blue' | 'red' | 'both';
  /** Data Dragon's file name for its square at the pin. Null: no picture, the name stands in. */
  face: string | null;
}

export interface StageOption {
  id: StageChoice;
  /** On the button: `Top`, `Jgl`, `Banned`. */
  label: string;
  /** The address today's lane choice has (`modePanelHref`), so it works with no JavaScript. */
  href: Route;
  /** The middle screen: on a wide stage the wings carry the count, on a phone the sentence does. */
  say: { wide: string; tall: string };
  /** The left wing. */
  open: { big: string; small: string };
  /** A lane nobody in the pool usually plays: the page's own sentence for it. */
  note: string | null;
}

export interface ModeStage {
  choice: StageChoice;
  options: readonly StageOption[];
  /** Everyone the find box can answer, A to Z. */
  champions: readonly StageChamp[];
  /** The right wing: bans in force, inside the rule's pool. */
  banned: { big: string; small: string };
  /** After the name of a champion outside the rule: `Not a tank.` */
  outSay: string | null;
  /** Why a banned one is banned, in the pool's own sentence. */
  bannedWhy: string | null;
  /** The mode in force, in one line. */
  line: string;
}

/** The champion facts, handed in by the server (`stageTables` in `app/_mode/ModeStage.tsx`). */
export interface StageTables {
  roster: readonly { id: number; name: string }[];
  laneOf: (id: number) => RoleValue | null;
  faceOf: (id: number) => string | null;
  classIds: (tag: ClassTag) => readonly number[];
  regionIds: (region: string) => readonly number[];
  /** `Top`, `Jgl`: on a button. */
  laneShort: Readonly<Record<RoleValue, string>>;
  /** `top`, `ADC`: in a sentence. */
  laneSaid: (role: RoleValue) => string;
}

export interface StageInput {
  view: Pick<ModeCardView, 'shown' | 'rated' | 'standing' | 'locked'>;
  /** The Fearless pool as loaded. It counts only while the standing mode is Fearless (D7). */
  pool: readonly { id: number; name: string }[];
  poolSince: string | null;
  games: number;
  /** `?lane=`, as it came. */
  lane: string | string[] | null | undefined;
  viewerLane: RoleValue | null;
  viewerSide: 'blue' | 'red' | null;
  href: (choice: StageChoice) => Route;
}

/* ---------------------------------------------------------------------------
 * [NEW COPY] The stage's own words (M24). Everything else is the panel's copy.
 * ------------------------------------------------------------------------- */

/** [NEW COPY] The find box: its name for a screen reader, and its hint. */
export const STAGE_FIND_LABEL = 'Is your champion open?';
export const STAGE_FIND_PLACEHOLDER = 'Type your champion';
/** [NEW COPY] The button that empties the find box. */
export const STAGE_FIND_CLEAR = 'Clear';
/** [NEW COPY] What the wall is called when it is read out. */
export const STAGE_WALL_LABEL = 'Champions';
/** [NEW COPY] The middle screen with `Banned` chosen. */
export const STAGE_BANNED_SAY = 'Banned so far.';
/** [NEW COPY] After a champion's name. */
export const STAGE_OPEN = 'Open.';
export const STAGE_BANNED = 'Banned.';
const OPEN_FOR = { blue: 'Open for Blue.', red: 'Open for Red.', both: 'Open for both.' } as const;

/** [NEW COPY] `Who’s open for support?` */
function whoIsOpen(lane: string): string {
  return `Who’s open for ${lane}?`;
}

/** [NEW COPY] `31 open for mid.`, the phone's sentence: there are no wings to carry the count. */
function openFor(count: number, lane: string): string {
  return `${count === 0 ? 'None' : count} open for ${lane}.`;
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const regionSaid = (region: string): string => REGION_NAMES[region as RegionId] ?? region;

/** The stage's first lane when the address names none and the viewer has no seat. */
const FIRST_LANE: RoleValue = LANE_ORDER[0] ?? 'top';

/** `?lane=` as the stage reads it: a lane, `banned` when there is a ban to list, else the viewer's lane. */
export function stageChoice(
  value: string | string[] | null | undefined,
  viewerLane: RoleValue | null,
  hasBanned: boolean,
): StageChoice {
  const raw = Array.isArray(value) ? value[0] : value;
  const lane = LANE_ORDER.find((role) => role === raw);
  if (lane !== undefined) return lane;
  if (raw === 'banned' && hasBanned) return 'banned';
  return viewerLane ?? FIRST_LANE;
}

/**
 * The mode in force, in one line, in the page's words: a rule is the notice the card answers with
 * (`Next game: Class wars, tanks only. Rated.`). [NEW COPY] for the two standing modes. A Fearless
 * game that is not rated bans nothing, so that line promises nothing (M15.15).
 */
export function stageLine(view: StageInput['view']): string {
  const { shown, rated, locked } = view;
  if (shown.id === 'fearless') {
    return rated
      ? `${MODE_NAMES.fearless}, rated. Played champions are banned next game.`
      : `${MODE_NAMES.fearless}. ${locked ? FEARLESS_NOT_RATED_IN_GAME : FEARLESS_NOT_RATED_NEXT}`;
  }
  if (shown.id === 'normal') return `${MODE_NAMES.normal}, ${rated ? 'rated' : 'not rated'}.`;
  return ruleChosenNotice(shown, rated, locked ? 'this' : 'next');
}

export function modeStage(input: StageInput, tables: StageTables): ModeStage {
  const { view, viewerSide } = input;
  const { shown } = view;
  const bans = view.standing === 'fearless' ? input.pool : [];
  const banned = new Set(bans.map((champion) => champion.id));

  // The rule's pool, or null when every champion is in it. Region wars: your side's region once you
  // have a side, both until then (and each square then says whose it is).
  let within: ReadonlySet<number> | null = null;
  let pickOf: (id: number) => StageChamp['pick'] = () => undefined;
  let outSay: string | null = null;
  if (shown.id === 'class') {
    const one = CLASS_SINGULAR[shown.tag];
    within = new Set(tables.classIds(shown.tag));
    outSay = `Not ${article(one)} ${one}.`;
  } else if (shown.id === 'region') {
    const blue = new Set(tables.regionIds(shown.blue));
    const red = new Set(tables.regionIds(shown.red));
    if (viewerSide === null) {
      within = new Set([...blue, ...red]);
      pickOf = (id) => (blue.has(id) ? (red.has(id) ? 'both' : 'blue') : 'red');
      outSay = `Not from ${regionSaid(shown.blue)} or ${regionSaid(shown.red)}.`;
    } else {
      within = viewerSide === 'blue' ? blue : red;
      outSay = `Not from ${regionSaid(shown[viewerSide])}.`;
    }
  }

  const known = new Set(tables.roster.map((champion) => champion.id));
  const champions: StageChamp[] = tables.roster.map((champion) => {
    const state: StageState =
      within !== null && !within.has(champion.id) ? 'out' : banned.has(champion.id) ? 'banned' : 'open';
    const pick = state === 'out' ? undefined : pickOf(champion.id);
    return {
      id: champion.id,
      name: champion.name,
      lane: tables.laneOf(champion.id),
      state,
      ...(pick === undefined ? {} : { pick }),
      face: tables.faceOf(champion.id),
    };
  });
  // An id the roster does not have counts as banned, never open (8.7.5). A rule cannot check it, so
  // under a rule it is left out, as the panel leaves it out.
  if (within === null) {
    for (const champion of bans) {
      if (known.has(champion.id)) continue;
      known.add(champion.id);
      champions.push({
        id: champion.id,
        name: champion.name,
        lane: null,
        state: 'banned',
        face: tables.faceOf(champion.id),
      });
    }
  }
  champions.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

  const count = (state: StageState, lane?: RoleValue) =>
    champions.filter((champion) => champion.state === state && (lane === undefined || champion.lane === lane))
      .length;
  const bannedCount = count('banned');
  const closed = bannedCount > 0 || within !== null;

  const options: StageOption[] = LANE_ORDER.map((lane) => {
    const said = tables.laneSaid(lane);
    const open = count('open', lane);
    const empty = within !== null && open === 0 && count('banned', lane) === 0;
    let say: StageOption['say'];
    let note: string | null = null;
    if (empty && shown.id === 'class') {
      // [NEW COPY] The lane has no wall: the sentence says why, and the page's own line says what to do.
      const line = `No ${CLASS_SINGULAR[shown.tag]} usually plays ${said}.`;
      say = { wide: line, tall: line };
      note = classEmptyLane(shown.tag, lane);
    } else if (empty && shown.id === 'region') {
      const from =
        viewerSide === null
          ? `${regionSaid(shown.blue)} or ${regionSaid(shown.red)}`
          : regionSaid(shown[viewerSide]);
      const line = `Nobody from ${from} usually plays ${said}.`;
      say = { wide: line, tall: line };
      note = (viewerSide === null ? (['blue', 'red'] as const) : [viewerSide])
        .map((side) => regionEmptyLane(shown[side] as RegionId))
        .join(' ');
    } else if (!closed) {
      const line = shown.id === 'mirror' ? `${MIRROR_STATUS}.` : NORMAL_STATUS;
      say = { wide: line, tall: line };
    } else {
      say = { wide: whoIsOpen(said), tall: openFor(open, said) };
    }
    return {
      id: lane,
      label: tables.laneShort[lane],
      href: input.href(lane),
      say,
      open: { big: String(open), small: `${FEARLESS_OPEN_WORD} for ${said}` },
      note,
    };
  });
  if (bannedCount > 0) {
    options.push({
      id: 'banned',
      label: FEARLESS_BANNED_LABEL,
      href: input.href('banned'),
      say: { wide: STAGE_BANNED_SAY, tall: fearlessBannedCount(bannedCount) },
      open: { big: String(count('open')), small: FEARLESS_OPEN_WORD },
      note: null,
    });
  }

  return {
    choice: stageChoice(input.lane, input.viewerLane, bannedCount > 0),
    options,
    champions,
    banned: { big: String(bannedCount), small: FEARLESS_BANNED_WORD },
    outSay,
    bannedWhy: bannedCount > 0 ? fearlessPoolSince(input.poolSince, input.games) : null,
    line: stageLine(view),
  };
}

/** The wall for a choice: a lane's open champions, then its banned ones; or everything banned. */
export function stageWall(champions: readonly StageChamp[], choice: StageChoice): StageChamp[] {
  if (choice === 'banned') return champions.filter((champion) => champion.state === 'banned');
  const lane = champions.filter((champion) => champion.lane === choice);
  return [
    ...lane.filter((champion) => champion.state === 'open'),
    ...lane.filter((champion) => champion.state === 'banned'),
  ];
}

/** A name or a query with only its letters and digits: `Kai'Sa`, `kai sa` and `kaisa` are one (8.7.4). */
export function flatName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Who the find box means, best first: the exact name, then names that start with what was typed,
 * then a later word or the initials (`sol`, `mf`). Only when none of those hit, a match inside a
 * name, which is all the panel's box asks for.
 */
export function stageFind(champions: readonly StageChamp[], query: string): StageChamp[] {
  const needle = flatName(query);
  if (needle === '') return [];
  const ranked: { champion: StageChamp; rank: number }[] = [];
  for (const champion of champions) {
    const name = flatName(champion.name);
    const words = champion.name.split(/[\s'.&-]+/).filter((word) => word !== '');
    const initials = champion.name
      .split(/\s+/)
      .map((word) => word.charAt(0))
      .join('');
    const rank =
      name === needle
        ? 0
        : name.startsWith(needle)
          ? 1
          : words.slice(1).some((word) => flatName(word).startsWith(needle)) ||
              (words.length > 1 && flatName(initials) === needle)
            ? 2
            : name.includes(needle)
              ? 3
              : -1;
    if (rank !== -1) ranked.push({ champion, rank });
  }
  const best = ranked.some((one) => one.rank < 3) ? ranked.filter((one) => one.rank < 3) : ranked;
  // `champions` is A to Z already, and the sort is stable.
  return best.sort((a, b) => a.rank - b.rank).map((one) => one.champion);
}

/** `Open.`, `Banned.`, `Not a tank.`, `Open for Blue.` */
export function champVerdict(champion: StageChamp, outSay: string | null): string {
  if (champion.state === 'banned') return STAGE_BANNED;
  if (champion.state === 'out') return outSay ?? STAGE_BANNED;
  return champion.pick === undefined ? STAGE_OPEN : OPEN_FOR[champion.pick];
}

/** The middle screen with one champion on it: `Thresh. Banned.` */
export function champSay(champion: StageChamp, outSay: string | null): string {
  return `${champion.name}. ${champVerdict(champion, outSay)}`;
}

/** A square's name when it is read out: `Thresh, open`. */
export function champLabel(champion: StageChamp, outSay: string | null): string {
  const verdict = champVerdict(champion, outSay).replace(/\.$/, '');
  return `${champion.name}, ${verdict.charAt(0).toLowerCase()}${verdict.slice(1)}`;
}

/**
 * The picture on a square: the champion's own Data Dragon square at the pin, through the image
 * optimizer, as the Mode card's chips are (M14.45, `lib/champs/square.ts`). The sprite sheets' 48px
 * cells are for a 24px icon; a square on the wall is 60 to 110px. The source is 128px and the
 * optimizer never enlarges, so one address serves every screen. The width must be one of Next's
 * `imageSizes` (`stage.test.ts` holds that).
 */
export const FACE_WIDTH = 128;

export function faceUrl(face: string): string {
  const source = `${DDRAGON_ORIGIN}/cdn/${DDRAGON_VERSION}/img/champion/${face}.png`;
  return `/_next/image?url=${encodeURIComponent(source)}&w=${FACE_WIDTH}&q=75`;
}
