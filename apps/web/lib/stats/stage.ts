import type { RoleValue } from '@customs/db';
import type { Route } from 'next';
import type { PanelRow, Scene } from '@/app/_hall/types';
import { textWidth } from '@/app/_hall/width';
import { LANE_ORDER } from '../laneOrder';
import { renderWebName } from '../tonight/copy';
import { LANE_WORD, laneSaid } from '../tonight/words';
import { LANES_EMPTY, LANES_HEADING } from '../versus/copy';
import type { HeadToHead, LaneMatchup, VersusView } from '../versus/types';
import { laneAgainstLine, NO_DRAFT_BANS, oppositeSidesLine, scoreSaid, stepCount } from './copy';
import {
  fearBanNamedLine,
  fearBanPlain,
  fearBanTheirs,
  fearBanTheirsLine,
  fearBanYours,
  fearBanYoursLine,
  mostPlayedYours,
  mostPlayedYoursLine,
  PLAQUE_UNITS,
  topPickLine,
  WINGS_PICKED_BANNED,
  WINGS_PICKED_ONLY,
} from './funCopy';
import type { FunChampRow, FunFactsView, FunRecord, PlayerRef } from './types';

/**
 * What the Stats tab puts on the hall's stage (docs/05-design.md 16.3, M24): the plaque beside the cup
 * on Records, the three screens on Champions and 1v1. Pure: the segment's view in, words and panels out.
 * No number is made here; every one is the view's own.
 */

/** The two links the stage prints, from the page's `StatsLinks`. */
export interface StageLinks {
  player: (puuid: string) => string | null;
  game: (gameId: string) => string;
}

/* ------------------------------------------------ Records: the plaque */

/** One record as the plaque shows it. Plain strings, so the whole list can cross to the client step. */
export interface PlaqueRecord {
  id: string;
  /** `Most kills`: the page's h1 while this record is up. */
  title: string;
  /** `34/9/12`, `54,321`, `7`: set huge. */
  value: string;
  /** `damage`, `kills in a row`: set small beside it, or nothing. */
  unit: string | null;
  /** Who holds it. */
  by: string;
  byHref: string | null;
  /** The viewer's own record: read out as `(you)`. */
  you: boolean;
  /** `22 Aug, 23 min`, or `null` for a habit with no one game behind it. */
  when: string | null;
  gameHref: string | null;
  /** `3 of 14`. */
  at: string;
}

/**
 * A record's value label, cut into the number and its unit. The labels are `funCopy.ts`'s (`7 kill
 * streak`, `12.00 KDA · 11/1/13`, `0/12/3 · still a win`); what follows the dot is detail the plaque has
 * no room for (it stays on the record's row in the sheet), unless it is the unit itself.
 */
export function plaqueValue(label: string): { value: string; unit: string | null } {
  const [head = '', tail] = label.split(' · ');
  const space = head.indexOf(' ');
  if (space === -1) return { value: head, unit: tail === undefined ? null : (PLAQUE_UNITS[tail] ?? null) };
  const value = head.slice(0, space);
  const unit = head.slice(space + 1);
  return { value: unit === 'KDA' ? value.replace(/\.00$/, '') : value, unit: PLAQUE_UNITS[unit] ?? unit };
}

/**
 * The records with a holder, in the page's order, the viewer's own first: the plaque opens on the first
 * one and steps through the rest.
 */
export function plaqueRecords(
  records: readonly FunRecord[],
  links: StageLinks,
  viewerPuuid: string | null = null,
): PlaqueRecord[] {
  const held = records.flatMap((record) => {
    const holder = record.holders[0];
    return holder === undefined ? [] : [{ record, holder }];
  });
  const ordered = [
    ...held.filter((one) => one.holder.puuid === viewerPuuid),
    ...held.filter((one) => one.holder.puuid !== viewerPuuid),
  ];
  return ordered.map(({ record, holder }, index) => ({
    id: record.id,
    title: record.title,
    ...plaqueValue(holder.valueLabel),
    by: renderWebName(holder.name),
    byHref: links.player(holder.puuid),
    you: holder.puuid === viewerPuuid,
    // `22 Aug · 23 min` on the row; a comma on the plaque, where the line stands alone.
    when: holder.detail === null ? null : holder.detail.split(' · ').join(', '),
    gameHref: holder.game === null ? null : links.game(holder.game.id),
    at: stepCount(index + 1, ordered.length),
  }));
}

/** The hall while the camera is at the cup; the plaque's step turns the cup (`cupTurn`). */
export function recordsScene(): Scene {
  return { place: 'records', power: 0.3, mine: -1, cup: 1, cupTurn: 0 };
}

/* ------------------------------------------------ shared by the two pages on the three screens */

/** The `Say` sizes that hold a sentence, biggest first: the type in `cqw`, and how long a sentence may be. */
const SAY_SIZES = [
  ['xl', 23.5, 17],
  ['l', 17.5, 34],
  ['m', 12, Number.POSITIVE_INFINITY],
] as const;

/** What a middle screen has for one word, in `cqw`, with a margin for the heavier weight of an h1. */
const SAY_ROOM = 84;

/**
 * The `Say` size for a sentence: `saySize`'s lengths, and one size down for as long as its widest word
 * would not fit the screen (`width.ts`). A word cannot wrap, and a Riot name can be sixteen capitals.
 * `s` means not even `m` holds it.
 */
export function fitSay(text: string): 'xl' | 'l' | 'm' | 's' {
  const widest = Math.max(...text.split(/\s+/).map(textWidth));
  for (const [size, cqw, letters] of SAY_SIZES) {
    if (text.length <= letters && widest * cqw <= SAY_ROOM) return size;
  }
  return 's';
}

const BLANK: PanelRow = { name: '', fill: 'dark' };

/** Five dark panels with nothing on them. */
export function blankWing(): PanelRow[] {
  return Array.from({ length: 5 }, () => BLANK);
}

/** The hall behind a page that has nobody to light: every desk off, a little light on the cup. */
export function quietScene(): Scene {
  return {
    place: 'games',
    seats: Array.from({ length: 10 }, () => 'off' as const),
    left: 'white',
    right: 'white',
    power: 0.25,
    mine: -1,
    cup: 0.6,
  };
}

/* ------------------------------------------------ Champions */

export interface ChampionsStage {
  /** The h1: about the viewer when the view holds something about them. */
  say: string;
  line: string | null;
  /** What the two wings are, small; `null` when both are empty. */
  small: string | null;
  /** Five panels: the most picked, top first. */
  left: PanelRow[];
  /** Five panels: the most banned. */
  right: PanelRow[];
  scene: Scene;
}

type ChampionsFacts = Pick<FunFactsView, 'games' | 'fearBans' | 'mostBanned' | 'mostPicked' | 'pools'>;

function champPanels(rows: readonly FunChampRow[]): PanelRow[] {
  const shown: PanelRow[] = rows
    .slice(0, 5)
    .map((row) => ({ name: row.champion, num: row.valueLabel, fill: 'dark' }));
  return [...shown, ...blankWing()].slice(0, 5);
}

/**
 * The one sentence on the middle screen, first that applies: the viewer's own Fear Ban row; the champion
 * the viewer plays most (from `Who they lock`, only when one champion leads); the window's top Fear Ban
 * row; the most picked champion. Each is a row the sheet under it prints too.
 */
export function championsSaying(
  fun: ChampionsFacts,
  viewerPuuid: string | null,
): Pick<ChampionsStage, 'say' | 'line'> {
  const myBan =
    viewerPuuid === null ? undefined : fun.fearBans.rows.find((row) => row.player.puuid === viewerPuuid);
  if (myBan !== undefined) {
    return { say: fearBanYours(myBan.champion), line: fearBanYoursLine(myBan.banned, myBan.available) };
  }
  const myPool =
    viewerPuuid === null
      ? undefined
      : fun.pools.flatMap((pool) => pool.rows).find((row) => row.puuid === viewerPuuid);
  const [first, second] = myPool?.champs ?? [];
  if (myPool !== undefined && first !== undefined && first.count > (second?.count ?? 0)) {
    const games = myPool.champs.reduce((sum, champ) => sum + champ.count, 0);
    return { say: mostPlayedYours(first.champion), line: mostPlayedYoursLine(first.count, games) };
  }
  const ban = fun.fearBans.rows[0];
  if (ban !== undefined) {
    const name = renderWebName(ban.player.name);
    const named = fearBanTheirs(name, ban.champion);
    // A name too long for the big type moves down into the line, where it can be small.
    return fitSay(named) === 's'
      ? {
          say: fearBanPlain(ban.champion),
          line: fearBanNamedLine(name, ban.champion, ban.banned, ban.available),
        }
      : { say: named, line: fearBanTheirsLine(ban.banned, ban.available) };
  }
  const pick = fun.mostPicked.rows[0];
  if (pick !== undefined) return { say: topPickLine(pick.champion, pick.count, fun.games), line: null };
  return { say: fun.mostPicked.empty, line: null };
}

export function championsStage(fun: ChampionsFacts, viewerPuuid: string | null): ChampionsStage {
  const picked = fun.mostPicked.rows.length > 0;
  const banned = fun.mostBanned.rows.length > 0;
  return {
    ...championsSaying(fun, viewerPuuid),
    small: banned ? WINGS_PICKED_BANNED : picked ? `${WINGS_PICKED_ONLY} ${NO_DRAFT_BANS}` : null,
    left: champPanels(fun.mostPicked.rows),
    right: champPanels(fun.mostBanned.rows),
    scene: quietScene(),
  };
}

/* ------------------------------------------------ 1v1 */

/** The page's lane series, one per pair of people: what the stage steps through. */
export function rivalPairs(
  versus: Pick<VersusView, 'lanes' | 'tyrants' | 'heats'>,
  viewerPuuid: string | null,
): LaneMatchup[] {
  const byPair = new Map<string, LaneMatchup>();
  const all = [...versus.lanes.flatMap((board) => board.entries), ...versus.tyrants, ...versus.heats];
  for (const row of all) {
    const key = pairKey(row.a, row.b);
    const known = byPair.get(key);
    // Two people who met in two lanes are one pair: the lane they met in most.
    if (known === undefined || row.games > known.games) byPair.set(key, row);
  }
  const mine = (row: LaneMatchup): boolean => row.a.puuid === viewerPuuid || row.b.puuid === viewerPuuid;
  // The viewer's own series first, then the longest; a stable sort keeps lane order between equals.
  return [...byPair.values()].sort(
    (left, right) => Number(mine(right)) - Number(mine(left)) || right.games - left.games,
  );
}

function pairKey(a: PlayerRef, b: PlayerRef): string {
  return a.puuid < b.puuid ? `${a.puuid}|${b.puuid}` : `${b.puuid}|${a.puuid}`;
}

export interface VersusStep {
  /** The two puuids of the pair one step back, and one step on. */
  before: readonly [string, string];
  next: readonly [string, string];
  /** `3 of 12`, or the list's name when the pair on the screens is not in it. */
  label: string;
}

export interface VersusStage {
  /** Ten panels: the two rivals white at their lane's row, the rest dark and empty. */
  rows: PanelRow[];
  scene: Scene;
  /** The two on the screens, or `null` when the window has no pair to show. */
  pair: { a: string; b: string } | null;
  /** `7 : 4`, or `null` when the h1 is a sentence instead (`words`). */
  score: string | null;
  words: string | null;
  line: string | null;
  step: VersusStep | null;
}

interface Shown {
  a: PlayerRef;
  b: PlayerRef;
  /** The lane whose row the two panels are on, or `null`: they never met in one. */
  role: RoleValue | null;
  score: string | null;
  words: string | null;
  line: string | null;
}

function laneLine(role: RoleValue, games: number): string {
  return laneAgainstLine(LANE_WORD[role], laneSaid(role), games);
}

function shownMatchup(row: LaneMatchup): Shown {
  return {
    a: row.a,
    b: row.b,
    role: row.role,
    score: scoreSaid(row.aWins, row.bWins),
    words: null,
    line: laneLine(row.role, row.games),
  };
}

/**
 * The picked pair: the series' own score, the one the sheet prints under it. Their panels are on the
 * lane they met in most; the line names that lane only when every meeting was in it.
 */
function shownSeries(series: HeadToHead): Shown {
  const lane = series.lanes.reduce<LaneMatchup | null>(
    (best, row) => (best === null || row.games > best.games ? row : best),
    null,
  );
  if (series.enemies === 0) {
    return { a: series.a, b: series.b, role: null, score: null, words: series.verdict, line: null };
  }
  return {
    a: series.a,
    b: series.b,
    role: lane?.role ?? null,
    score: scoreSaid(series.aWins, series.bWins),
    words: null,
    line:
      lane !== null && lane.games === series.enemies
        ? laneLine(lane.role, lane.games)
        : oppositeSidesLine(series.enemies),
  };
}

/**
 * 1v1 on the three screens. The pair in the URL (`?a=&b=`, Pick two) is the pair on the stage; with none
 * picked it is the first of the page's lane series. Stepping is a link to the next pair's URL, so the
 * stage and the series in the sheet always name the same two.
 */
export function versusStage(
  versus: VersusView,
  viewerPuuid: string | null,
  links: Pick<StageLinks, 'player'>,
): VersusStage {
  const pairs = rivalPairs(versus, viewerPuuid);
  const first = pairs[0];
  const shown =
    versus.pick.kind === 'ready'
      ? shownSeries(versus.pick.series)
      : first === undefined
        ? null
        : shownMatchup(first);

  const rows: PanelRow[] = [...blankWing(), ...blankWing()];
  if (shown === null) {
    return { rows, scene: quietScene(), pair: null, score: null, words: LANES_EMPTY, line: null, step: null };
  }

  // No lane in common: the middle row, with no lane on the panel.
  const row = shown.role === null ? 2 : LANE_ORDER.indexOf(shown.role);
  const panel = (player: PlayerRef): PanelRow => ({
    name: renderWebName(player.name),
    sub: shown.role === null ? null : LANE_WORD[shown.role],
    fill: 'white',
    you: player.puuid === viewerPuuid,
    href: links.player(player.puuid) as Route | null,
  });
  rows[row] = panel(shown.a);
  rows[5 + row] = panel(shown.b);

  const at = pairs.findIndex((one) => pairKey(one.a, one.b) === pairKey(shown.a, shown.b));
  const total = pairs.length;
  const pairAt = (index: number): readonly [string, string] | null => {
    const one = pairs[((index % total) + total) % total];
    return one === undefined ? null : [one.a.puuid, one.b.puuid];
  };
  // From a pair that is not in the list, one step on is the first of it and one back the last.
  const before = total === 0 ? null : pairAt(at === -1 ? -1 : at - 1);
  const next = total === 0 ? null : pairAt(at === -1 ? 0 : at + 1);
  const alone = total === 1 && at === 0;

  return {
    rows,
    scene: {
      place: 'games',
      seats: rows.map((one) => (one.fill === 'white' ? 'white' : 'off')),
      left: 'white',
      right: 'white',
      power: 0.4,
      mine: rows.findIndex((one) => one.you === true),
      cup: 0.3,
      names: rows.map((one) => one.name),
      here: rows.map((one) => one.name !== ''),
    },
    pair: { a: renderWebName(shown.a.name), b: renderWebName(shown.b.name) },
    score: shown.score,
    words: shown.words,
    line: shown.line,
    step:
      before === null || next === null || alone
        ? null
        : { before, next, label: at === -1 ? LANES_HEADING : stepCount(at + 1, total) },
  };
}
