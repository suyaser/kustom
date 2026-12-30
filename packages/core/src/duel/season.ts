import { type DuelStory, duelHeadline, freeHeadline } from './headline';
import {
  DUEL_DODGES,
  DUEL_START,
  DUEL_TITLES,
  type Duel,
  type DuelSide,
  type DuelTitleId,
  duelChamps,
  duelOther,
  duelRank,
  duelWins,
} from './model';

/**
 * Everything duels are fought over, worked out from the list of them: the crown, the ladder of each month, the eight
 * titles, the score of every pair, whose calls were right, and what each result changed. Nothing of it is stored, so
 * taking a duel away or changing one can never leave a wrong number behind.
 */

export interface DuelReign {
  who: string;
  /** The duel that made them king. */
  duel: string;
  from: number;
  /** `null` while they are the king. */
  to: number | null;
  defenses: number;
  dodges: number;
  /** Who took it. `null`: still the king, or they dodged and it was free. */
  by: string | null;
}

export interface DuelTitle {
  who: string;
  value: number;
  at: number;
  duel: string;
  /** The champion of a One Trick God. */
  champ?: string;
}

/** Something changed hands. `to: null`: nobody has it now. */
export type DuelMove =
  | { what: 'crown'; from: string | null; to: string | null }
  | { what: 'first'; from: string | null; to: string; points: number }
  /** A tournament is won. `from`: who had the cup before. `cup` is its id and `no` its number. */
  | { what: 'cup'; from: string | null; to: string; cup: string; no: number }
  | {
      what: 'title';
      title: DuelTitleId;
      from: string | null;
      to: string | null;
      value: number;
      champ?: string;
    };

/** What one finished duel did. */
export interface DuelOutcome {
  /** With `{W}` `{L}` `{WC}` `{LC}` for the two names and their champions. */
  headline: string;
  /** Points the winner took from the loser. A second win over the same person that day is worth half, a third nothing. */
  change: number;
  part: 1 | 0.5 | 0;
  /** What both have after it, and their ranks (0 to 5). */
  points: Record<DuelSide, number>;
  ranks: Record<DuelSide, number>;
  /** The winner reached a rank they had not had this month. */
  up: boolean;
  moved: DuelMove[];
}

export interface DuelLadderRow {
  who: string;
  points: number;
  won: number;
  lost: number;
  /** Wins in a row, or losses in a row as a negative number. This month's. */
  run: number;
}
export interface DuelMonth {
  /** `2026-12` */
  month: string;
  who: string;
  points: number;
  won: number;
  lost: number;
}

export interface DuelRecord {
  won: number;
  lost: number;
}
export interface DuelPerson extends DuelRecord {
  /** Wins in a row right now, or losses as a negative number, and the longest row of wins. */
  run: number;
  best: number;
  champs: Record<string, DuelRecord>;
  /** Their finished duels, the newest first. */
  duels: string[];
}
export interface DuelPair {
  /** `x` comes before `y` in the alphabet. */
  x: string;
  y: string;
  won: { x: number; y: number };
  last: number;
}
export interface DuelCaller {
  right: number;
  all: number;
  run: number;
  best: number;
}

export interface DuelSeason {
  month: string;
  /** This month's, best first. Only who has played in it. */
  ladder: DuelLadderRow[];
  /** Number one of every month before, newest first. */
  months: DuelMonth[];
  king: DuelReign | null;
  /** Every reign that is over, newest first. */
  kings: DuelReign[];
  titles: Record<DuelTitleId, DuelTitle | null>;
  people: Record<string, DuelPerson>;
  /** By {@link pairKey}. */
  pairs: Record<string, DuelPair>;
  callers: Record<string, DuelCaller>;
  /** By the duel's id: every finished one, and the one that left the crown free. */
  outcomes: Record<string, DuelOutcome>;
  /** Ids of the same ones, the newest first. */
  news: string[];
}

export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

interface Row extends DuelRecord {
  points: number;
  run: number;
  /** The best rank they have had this month. */
  top: number;
}
interface Month {
  rows: Map<string, Row>;
  first: string | null;
}

const DAY = 86_400_000;
const least = Object.fromEntries(DUEL_TITLES.map((title) => [title.id, title.least])) as Record<
  DuelTitleId,
  number
>;

/** What is there under a key, made the first time somebody asks. */
function of<T>(map: Map<string, T>, key: string, make: () => T): T {
  const old = map.get(key);
  if (old !== undefined) return old;
  const made = make();
  map.set(key, made);
  return made;
}
/** One more in a row, or the end of it. */
function row(map: Map<string, number>, key: string, goesOn: boolean): number {
  const n = goesOn ? (map.get(key) ?? 0) + 1 : 0;
  map.set(key, n);
  return n;
}
const runOf = (run: number, won: boolean): number => (won ? Math.max(0, run) + 1 : Math.min(0, run) - 1);

/** What the winner takes. `part`: 1, half, or nothing. */
export function duelChange(winner: number, loser: number, k: number, part: number): number {
  if (part === 0) return 0;
  const expected = 1 / (1 + 10 ** ((loser - winner) / 400));
  return Math.max(1, Math.round(k * part * (1 - expected)));
}

/** A king who turned a crown duel down, let the time run out, or left after saying yes. */
export const isDodge = (duel: Duel): boolean =>
  duel.crown &&
  duel.king !== undefined &&
  duel.step.name === 'off' &&
  duel.step.by === duel.king &&
  (duel.step.why === 'refused' || duel.step.why === 'late' || duel.step.why === 'left');

/**
 * @param duels Settled at `now` ({@link settleDuel}). In any order.
 * @param dayOf The group's night a moment belongs to, `2026-12-29`.
 */
export function duelSeason(duels: readonly Duel[], now: number, dayOf: (at: number) => string): DuelSeason {
  const months = new Map<string, Month>();
  const people = new Map<string, DuelPerson>();
  const pairs = new Map<string, DuelPair>();
  const callers = new Map<string, DuelCaller>();
  const outcomes: Record<string, DuelOutcome> = {};
  const news: string[] = [];
  const kings: DuelReign[] = [];
  let king = null as DuelReign | null;
  const titles = Object.fromEntries(DUEL_TITLES.map((title) => [title.id, null])) as DuelSeason['titles'];
  /** Rows without a break, by puuid: first bloods, duels without dying, Enemy's Choice wins, and wins on one champion. */
  const bloods = new Map<string, number>();
  const alive = new Map<string, number>();
  const choices = new Map<string, number>();
  const tricks = new Map<string, number>();
  const wonToday = new Map<string, number>();

  const person = (who: string) =>
    of(people, who, () => ({ won: 0, lost: 0, run: 0, best: 0, champs: {}, duels: [] }));
  const champion = (who: string, champ: string): DuelRecord => {
    const { champs } = person(who);
    const record = champs[champ] ?? { won: 0, lost: 0 };
    champs[champ] = record;
    return record;
  };

  const over = duels.filter((duel) => duel.step.name === 'done' || isDodge(duel));
  over.sort((x, y) => x.step.since - y.step.since || (x.id < y.id ? -1 : 1));
  for (const duel of over) {
    const { a, b, step } = duel;
    const at = step.since;
    const moved: DuelMove[] = [];
    if (b === null) continue;

    if (step.name !== 'done') {
      // The king did not want to. Once is noted, twice and the crown is free.
      if (king === null || king.who !== (duel.king === 'a' ? a : b)) continue;
      king.dodges += 1;
      if (king.dodges < DUEL_DODGES) continue;
      moved.push({ what: 'crown', from: king.who, to: null });
      kings.unshift({ ...king, to: at });
      king = null;
      news.unshift(duel.id);
      outcomes[duel.id] = {
        headline: freeHeadline(duel.id),
        change: 0,
        part: 0,
        points: { a: 0, b: 0 },
        ranks: { a: 0, b: 0 },
        up: false,
        moved,
      };
      continue;
    }

    const side = step.won;
    const [won, lost] = side === 'a' ? [a, b] : [b, a];

    /* the ladder of the month */
    const day = dayOf(at);
    const month = of(months, day.slice(0, 7), () => ({ rows: new Map(), first: null }));
    const fresh = (): Row => ({ points: DUEL_START, won: 0, lost: 0, run: 0, top: duelRank(DUEL_START) });
    const [up, down] = [of(month.rows, won, fresh), of(month.rows, lost, fresh)];
    const gap = down.points - up.points;
    const nth = row(wonToday, `${day}|${won}|${lost}`, true);
    const part = nth === 1 ? 1 : nth === 2 ? 0.5 : 0;
    const change = duelChange(up.points, down.points, step.k, part);
    up.points += change;
    up.won += 1;
    up.run = runOf(up.run, true);
    down.points -= change;
    down.lost += 1;
    down.run = runOf(down.run, false);
    const newRank = duelRank(up.points) > up.top;
    up.top = Math.max(up.top, duelRank(up.points));

    /* the two, the score between them, and who called it */
    const [w, l] = [person(won), person(lost)];
    const before = { first: news.length === 0, run: l.run, slump: -w.run };
    w.won += 1;
    w.run = runOf(w.run, true);
    w.best = Math.max(w.best, w.run);
    w.duels.unshift(duel.id);
    l.lost += 1;
    l.run = runOf(l.run, false);
    l.duels.unshift(duel.id);
    const [x, y] = a < b ? [a, b] : [b, a];
    const pair = of(pairs, pairKey(a, b), () => ({ x, y, won: { x: 0, y: 0 }, last: at }));
    pair.won[won === x ? 'x' : 'y'] += 1;
    pair.last = at;
    for (const [who, called] of Object.entries(duel.calls)) {
      const caller = of(callers, who, () => ({ right: 0, all: 0, run: 0, best: 0 }));
      caller.all += 1;
      caller.right += called === side ? 1 : 0;
      caller.run = called === side ? caller.run + 1 : 0;
      caller.best = Math.max(caller.best, caller.run);
    }

    /* the titles: whoever beats the record has it */
    const claim = (title: DuelTitleId, who: string, value: number, champ?: string) => {
      const held = titles[title];
      const beats = held && (title === 'farmer' ? value < held.value : value > held.value);
      if (held ? !beats : value < least[title]) return;
      const named = champ === undefined ? {} : { champ };
      titles[title] = { who, value, at, duel: duel.id, ...named };
      if (held?.who !== who)
        moved.push({ what: 'title', title, from: held?.who ?? null, to: who, value, ...named });
    };
    const died = new Set<string>();
    let quit = false;
    for (const round of duel.rounds) {
      const { result } = round;
      if (!result) continue;
      const [winner, loser] = result.won === 'a' ? [a, b] : [b, a];
      const played = duelChamps(duel, round);
      const champ = { won: played[result.won], lost: played[duelOther(result.won)] };
      quit ||= result.way === 'gaveup';
      if (result.way === 'blood') died.add(loser);
      row(bloods, loser, false);
      claim('blood', winner, row(bloods, winner, result.way === 'blood'));
      if (champ.won !== undefined && champ.lost !== undefined) {
        champion(winner, champ.won).won += 1;
        champion(loser, champ.lost).lost += 1;
        row(tricks, `${loser}|${champ.lost}`, false);
        claim('trick', winner, row(tricks, `${winner}|${champ.won}`, true), champ.won);
      }
      if (result.way === 'cs' && result.by === 'app' && result.seconds)
        claim('farmer', winner, result.seconds);
    }
    for (const who of [won, lost]) {
      // Whoever left before anything happened has neither died nor lived through it.
      if (who === lost && quit && !died.has(who)) continue;
      claim('alive', who, row(alive, who, !died.has(who)));
    }
    claim('giant', won, gap);
    if (duel.plays === 'choice') {
      row(choices, lost, false);
      claim('counter', won, row(choices, won, true));
    }
    const inter = titles.inter;
    titles.inter = longestSlump(people, inter, at, duel.id);
    if (titles.inter?.who !== inter?.who) {
      const { who = null, value = 0 } = titles.inter ?? {};
      moved.push({ what: 'title', title: 'inter', from: inter?.who ?? null, to: who, value });
    }

    /* number one of the month: only who is really past them takes their place */
    let best = { who: won, points: up.points };
    for (const [who, { points }] of month.rows) if (points > best.points) best = { who, points };
    const had = month.first;
    if (had === null || (had !== best.who && best.points > of(month.rows, had, fresh).points)) {
      month.first = best.who;
      moved.unshift({ what: 'first', from: had, to: best.who, points: best.points });
    }

    /* the crown */
    let crown: DuelStory['crown'] = null;
    let days = 0;
    if (duel.crown && king?.who === won) {
      crown = 'kept';
      king.defenses += 1;
      claim('boss', won, king.defenses);
    } else if (duel.crown) {
      crown = king === null ? 'found' : 'taken';
      moved.unshift({ what: 'crown', from: king?.who ?? null, to: won });
      if (king !== null) {
        days = Math.floor((at - king.from) / DAY);
        kings.unshift({ ...king, to: at, by: won });
      }
      king = { who: won, duel: duel.id, from: at, to: null, defenses: 0, dodges: 0, by: null };
    }

    const games = duelWins(duel);
    const end = duel.rounds.at(-1)?.result;
    const mine = pair.won[won === x ? 'x' : 'y'];
    const points = side === 'a' ? { a: up.points, b: down.points } : { a: down.points, b: up.points };
    outcomes[duel.id] = {
      headline: duelHeadline({
        id: duel.id,
        way: end?.way ?? 'gaveup',
        plays: duel.plays ?? 'classic',
        crown,
        defenses: king?.defenses ?? 0,
        days,
        games: [games[side], games[duelOther(side)]],
        gap,
        run: w.run,
        ended: before.run,
        slump: before.slump,
        revenge: duel.revenge ? (won === a ? 'won' : 'lost') : null,
        between: [mine, pair.won.x + pair.won.y - mine],
        first: before.first,
        seconds: end?.by === 'app' ? (end.seconds ?? null) : null,
      }),
      change,
      part,
      points,
      ranks: { a: duelRank(points.a), b: duelRank(points.b) },
      up: newRank,
      moved,
    };
    news.unshift(duel.id);
  }

  const month = dayOf(now).slice(0, 7);
  return {
    month,
    ladder: ladderOf(months.get(month)),
    months: [...months]
      .filter(([name]) => name < month)
      .flatMap(([name, table]) =>
        ladderOf(table)
          .slice(0, 1)
          .map(({ who, points, won, lost }) => ({ month: name, who, points, won, lost })),
      )
      .sort((x, y) => (x.month < y.month ? 1 : -1)),
    king,
    kings,
    titles,
    people: Object.fromEntries(people),
    pairs: Object.fromEntries(pairs),
    callers: Object.fromEntries(callers),
    outcomes,
    news,
  };
}

/** Number one is whoever holds the place, also when somebody else has the same points. After that points, then wins. */
function ladderOf(month: Month | undefined): DuelLadderRow[] {
  if (!month) return [];
  const { rows, first } = month;
  return [...rows]
    .map(([who, { points, won, lost, run }]) => ({ who, points, won, lost, run }))
    .sort(
      (x, y) =>
        y.points - x.points ||
        Number(y.who === first) - Number(x.who === first) ||
        y.won - x.won ||
        x.lost - y.lost ||
        (x.who < y.who ? -1 : 1),
    );
}

/**
 * Certified Inter, the one title with a way out: the longest row of losses there is right now. Whoever has it keeps it
 * until somebody has lost more in a row, or until they win one.
 */
function longestSlump(
  people: ReadonlyMap<string, DuelPerson>,
  held: DuelTitle | null,
  at: number,
  duel: string,
): DuelTitle | null {
  const slump = (who: string) => -Math.min(0, people.get(who)?.run ?? 0);
  let worst: DuelTitle | null = null;
  if (held && slump(held.who) >= least.inter) {
    worst = slump(held.who) === held.value ? held : { who: held.who, value: slump(held.who), at, duel };
  }
  for (const who of people.keys()) {
    if (slump(who) >= least.inter && slump(who) > (worst?.value ?? 0)) {
      worst = { who, value: slump(who), at, duel };
    }
  }
  return worst;
}

export const DUEL_BONDS = [
  'Evenly Matched',
  'Heated Rivalry',
  'Dominating',
  'Arch Nemesis',
  'Personal Minion',
  'Revenge Pending',
] as const;
export type DuelBond = (typeof DUEL_BONDS)[number];

/** One label per pair. `revenge`: a revenge duel between the two is open. */
export function duelBond(won: { x: number; y: number }, revenge: boolean): DuelBond {
  const [high, low] = [Math.max(won.x, won.y), Math.min(won.x, won.y)];
  const all = high + low;
  if (revenge) return 'Revenge Pending';
  if (low === 0 && high >= 3) return 'Personal Minion';
  if (high - low >= 2 && high / all >= 0.7) return 'Dominating';
  if (all >= 8) return 'Arch Nemesis';
  return all >= 4 ? 'Heated Rivalry' : 'Evenly Matched';
}
