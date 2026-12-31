import {
  actDuel,
  type CaughtGame,
  callOut,
  catchDuel,
  type DuelAction,
  type DuelActor,
  type DuelNo,
  giveUp,
  settleDuel,
} from './act';
import {
  CUP_FIX_MS,
  CUP_LEAST,
  CUP_MOST,
  CUP_NEEDS,
  CUP_QUIET_MS,
  CUP_SIGN_UP_MS,
  type Cup,
  type CupEntry,
  type CupFrom,
  type CupHow,
  type CupRules,
  type CupSpot,
  type CupTell,
  type DuelInCup,
} from './cup-model';
import { cupAfter, cupPlan } from './cup-plan';
import { DUEL_START, type Duel, type DuelSide, duelOver, duelSideOf } from './model';
import { duelSeason } from './season';

/**
 * What can happen to a tournament. {@link actCup} is what somebody presses on the tournament itself, {@link actCupDuel}
 * what they press on a match of it, and {@link settleCup} what the clock and the results do on their own: it starts, whoever
 * won goes to the next match, whoever did not come is out. Like `settleDuel` it writes nothing.
 *
 * No clock on the server wakes up by itself, so nobody hears of a match before somebody looks. One that has opened unseen
 * begins when it is noticed and not earlier, or people would be out before they could know that they were up. Whoever
 * notices it keeps the answer, because there is something new to tell ({@link cupTells}), and from then on it is fixed.
 */

/** Every no, as the person reads it. */
export const CUP_NO = {
  cupOn: 'There is a tournament already. The next one can start when it is over.',
  cupTime: 'It has to start between ten minutes and two weeks from now.',
  cupShut: 'Sign-ups are over. This tournament has started.',
  cupIn: 'You are in already.',
  cupNotIn: 'You are not in this tournament.',
  cupFull: `It is full. ${CUP_MOST} people are in.`,
  cupFew: `It takes at least ${CUP_LEAST} people.`,
  cupRuns: 'Only whoever opened it or a host can do that.',
  cupHost: 'Only a host can do that now.',
  cupOver: 'This tournament is over.',
  cupNobody: 'They are not in this tournament.',
  cupOut: 'You are out already.',
  cupGone: 'They are out already.',
  cupOrder: 'The site draws who meets whom in this one.',
  cupNoMatch: 'Nobody can go through there yet.',
  cupOwn: 'You are in this match, so another host has to decide.',
  cupLate: 'Too late. A match after this one has been played.',
  cupNext: 'Too late. The next tournament is open already.',
  cupThere: 'It is decided like that already.',
} as const;
export type CupNo = keyof typeof CUP_NO;
export type CupAnswer = { ok: true; cup: Cup } | { ok: false; why: CupNo };

/** Everybody's points on the ladder of duels at a moment. Whoever is not in it has {@link DUEL_START}. */
export type PointsAt = (at: number) => Readonly<Record<string, number>>;

export type CupAction =
  /** Until it starts: my name off the list. After that: I give up all of it. */
  | { do: 'join' | 'quit' }
  /** Whoever opened it, or a host. `stop` calls it off; once it has started only a host can. */
  | { do: 'start' | 'stop' }
  /** Whoever opened it, or a host, until it starts: another start, other rules. Whoever is in stays in. */
  | { do: 'edit'; until: number; rules: CupRules }
  | { do: 'kick'; who: string }
  /** `to`: the place on the list, from 0. Only where the list is set by hand. */
  | { do: 'move'; who: string; to: number }
  /** A host puts one of the two of a match through, or nobody. */
  | { do: 'put'; no: number; won: string | null };

export interface CupActor {
  who: string;
  /** Admin or owner of the group. */
  host: boolean;
  now: number;
  /** The champions `who` has played here. */
  owns: readonly string[];
  points: PointsAt;
  /** Another one of the group takes sign-ups or is on, so one that is over cannot go on again. */
  busy?: boolean;
}

export interface CupOpening {
  id: string;
  no: number;
  by: string;
  now: number;
  until: number;
  rules: CupRules;
  /** Any whole number from 0 up to 2^32. */
  dice: number;
  champs: readonly string[];
  k: number;
  owns: readonly string[];
}

const no = (why: CupNo): CupAnswer => ({ ok: false, why });
const yes = (cup: Cup): CupAnswer => ({ ok: true, cup });

/* ------------------------------------------------------------------------------------------------- dice and names */

function hash(text: string): number {
  let n = 2_166_136_261;
  for (let i = 0; i < text.length; i += 1) n = Math.imul(n ^ text.charCodeAt(i), 16_777_619);
  n = Math.imul(n ^ (n >>> 15), 2_246_822_507);
  n = Math.imul(n ^ (n >>> 13), 3_266_489_909);
  return (n ^ (n >>> 16)) >>> 0;
}
const hex = (n: number, digits: number): string => n.toString(16).padStart(digits, '0');

/** Dice that fall the same way for everybody who asks about the same thing, today and after the next write. */
function diceFor({ dice }: Pick<Cup, 'dice'>, what: string): () => number {
  let n = hash(`${dice}|${what}`);
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * The id of the third tournament a group opens is the same whoever opens it. So of two people who press at the same
 * moment one finds the place taken, and the table needs no rule of its own for that.
 */
export function cupId(groupId: string, nth: number): string {
  const part = (salt: string): string => hex(hash(`${salt}|${groupId}|cup|${nth}`), 8);
  const [b, c] = [part('b'), part('c')];
  return `${part('a')}-${b.slice(0, 4)}-8${b.slice(5)}-8${c.slice(1, 4)}-${c.slice(4)}${part('d')}`;
}

/** The number the next one gets. One that never started has not used its own. */
export const cupNumber = (cups: readonly Cup[]): number =>
  1 + cups.filter(({ step, started }) => step.name !== 'off' || started !== null).length;

/** Other people in the same match, after a host has corrected the one before it, are another duel. */
const matchId = (cup: Cup, no: number, a: string, b: string): string =>
  `${cup.id.slice(0, 24)}${hex(no, 4)}${hex(hash(`${a}|${b}`), 8)}`;

/* ------------------------------------------------------------------------------------------- where everybody stands */

/** Somebody, nobody for good, or not known yet. */
type Side = string | null | undefined;

/** One match as far as it has come. */
export interface CupStand {
  spot: CupSpot;
  who: Record<DuelSide, Side>;
  duel?: Duel;
  won: Side;
  lost: Side;
  how: CupHow | null;
  /** When both of its people were known, and when it was decided. */
  since: number;
  over: number | null;
}

export const cupOver = ({ step }: Cup): boolean => step.name === 'done' || step.name === 'off';
/** The matches that have both their people, in the order of the bracket. */
export const cupDuels = ({ duels }: Cup): Duel[] =>
  Object.keys(duels)
    .sort((x, y) => Number(x) - Number(y))
    .flatMap((key) => duels[key] ?? []);

const entryOf = (cup: Cup, who: string): CupEntry | undefined => cup.in.find((entry) => entry.who === who);
/** What the draws of a match need: the champions of the day it opened, and what the two had played here by then. */
const worldOf = (cup: Cup, two: readonly string[]) => ({
  champs: cup.champs,
  played: Object.fromEntries(two.map((who) => [who, entryOf(cup, who)?.owns ?? []])),
});

/** A match is a duel both have said yes to by signing up: it begins with the pick, or on the poster of a Mirror. */
function matchOf(cup: Cup, { no: nr, part }: CupSpot, a: string, b: string, now: number): Duel | undefined {
  const { rules, k } = cup;
  const needs = CUP_NEEDS[rules.games][part === 'final' ? 'final' : 'match'];
  const inCup: DuelInCup = {
    id: cup.id,
    no: nr,
    // One game up in a single game would be the whole match.
    needs: part === 'final' ? Math.max(needs, rules.lives) : needs,
    ms: rules.minutes * 60_000,
    k,
    ...(part === 'final' && rules.lives === 2 ? { lead: 'a' as const } : {}),
  };
  const called = callOut({
    id: matchId(cup, nr, a, b),
    a,
    b,
    card: rules.card,
    crown: false,
    king: null,
    now,
  });
  if (!called.ok) return undefined;
  const actor: DuelActor = {
    who: b,
    host: false,
    now,
    rng: diceFor(cup, `${nr}|${a}|${b}`),
    k,
    ...worldOf(cup, [a, b]),
  };
  const taken = actDuel({ ...called.duel, cup: inCup }, { do: 'accept' }, actor);
  return taken.ok ? taken.duel : undefined;
}

/** Who has left the tournament first of these two, and when it counts for a match that is there since `since`. */
function leftFirst(
  cup: Cup,
  a: string,
  b: string,
  since: number,
): { at: number; by: DuelSide | null } | null {
  const [x, y] = [a, b].map((who) => {
    const gone = cup.gone[who];
    return gone === undefined ? Number.POSITIVE_INFINITY : Math.max(gone, since);
  }) as [number, number];
  const at = Math.min(x, y);
  return at === Number.POSITIVE_INFINITY ? null : { at, by: x === y ? null : x < y ? 'a' : 'b' };
}

/** The whole bracket at `now`: match by match, each from the ones before it. */
export function cupStands(cup: Cup, now: number): CupStand[] {
  const { started, step } = cup;
  if (started === null) return [];
  const stands = new Map<number, CupStand>();
  /** What was running when it was called off is not decided, and nothing new begins. */
  const stopped = step.name === 'off' ? step.since : null;

  const sideOf = (from: CupFrom): { who: Side; at: number } => {
    if ('seed' in from) return { who: cup.in[from.seed - 1]?.who ?? null, at: started };
    const before = stands.get('won' in from ? from.won : from.lost);
    return { who: 'won' in from ? before?.won : before?.lost, at: before?.over ?? started };
  };

  for (const spot of cupPlan(cup.in.length, cup.rules.lives)) {
    const [a, b] = [sideOf(spot.a), sideOf(spot.b)];
    const since = Math.max(a.at, b.at);
    const stand: CupStand = {
      spot,
      who: { a: a.who, b: b.who },
      won: undefined,
      lost: undefined,
      how: null,
      since,
      over: null,
    };
    stands.set(spot.no, stand);
    if (a.who === undefined || b.who === undefined) continue;
    if (a.who === null || b.who === null) {
      const alone = a.who ?? b.who;
      const left = alone === null || (cup.gone[alone] ?? Number.POSITIVE_INFINITY) <= since;
      Object.assign(stand, {
        won: left ? null : alone,
        lost: null,
        how: left ? 'nobody' : 'free',
        over: since,
      });
      continue;
    }

    const kept = cup.duels[spot.no];
    const same = kept !== undefined && kept.a === a.who && kept.b === b.who;
    const left = stopped === null ? leftFirst(cup, a.who, b.who, since) : null;
    const begins = left === null && now >= since + CUP_QUIET_MS ? now : since;
    let duel = same ? kept : stopped === null ? matchOf(cup, spot, a.who, b.who, begins) : undefined;
    if (duel === undefined) continue;
    if (stopped === null) {
      duel = settleDuel(duel, left ? Math.min(now, left.at) : now);
      if (left && !duelOver(duel)) duel = giveUp(duel, left.by, { now: left.at, k: cup.k });
    }
    stand.duel = duel;
    Object.assign(stand, resultOf(cup, spot, duel, stopped));
  }
  return [...stands.values()];
}

/** What a match says about its two, as soon as it is over. */
function resultOf(
  cup: Cup,
  { no: nr }: CupSpot,
  duel: Duel,
  stopped: number | null,
): Pick<CupStand, 'won' | 'lost' | 'how' | 'over'> | null {
  const { a, b, step } = duel;
  const through = (won: string | null, how: CupHow, over: number) => {
    const lost = won === null ? null : won === a ? b : a;
    return { won, lost, how, over };
  };
  const put = cup.puts[nr];
  if (put && (put.who === null || duelSideOf(duel, put.who))) return through(put.who, 'host', put.at);
  if (step.name === 'done') return through(step.won === 'a' ? a : b, 'played', step.since);
  if (step.name !== 'off' || (stopped !== null && step.since === stopped)) return null;
  if (step.why === 'host') return through(null, 'host', step.since);
  const how = step.why === 'left' ? 'left' : 'late';
  return step.by === null
    ? through(null, 'nobody', step.since)
    : through(step.by === 'a' ? b : a, how, step.since);
}

/* ------------------------------------------------------------------------------------------- what happens by itself */

/** The list becomes the bracket. */
function drawn(cup: Cup, at: number, points: PointsAt): Cup {
  const { order } = cup.rules;
  const list = [...cup.in];
  if (order === 'ladder') {
    const has = points(at);
    const of = ({ who }: CupEntry) => has[who] ?? DUEL_START;
    // Whoever has the same points keeps the order they came in.
    list.sort((x, y) => of(y) - of(x));
  }
  if (order === 'draw') {
    const rng = diceFor(cup, 'draw');
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const [x, y] = [list[i], list[j]];
      if (x && y) [list[i], list[j]] = [y, x];
    }
  }
  return { ...cup, in: list, started: at, step: { name: 'on', since: at } };
}

const nobodyHas: PointsAt = () => ({});

/**
 * The tournament as it stands at `now`: started when its time had come, every match that is known drawn and settled, and
 * over when the final is. Asking twice gives the same answer once the first one is kept.
 */
export function settleCup(cup: Cup, now: number, points: PointsAt = nobodyHas): Cup {
  if (cup.step.name === 'off') return cup;
  let at = cup;
  if (cup.started === null) {
    if (now < cup.until) return cup;
    if (cup.in.length < CUP_LEAST) {
      return { ...cup, step: { name: 'off', since: cup.until, why: 'few', by: null } };
    }
    at = drawn(cup, cup.until, points);
  }
  const stands = cupStands(at, now);
  const final = stands.at(-1);
  const duels = Object.fromEntries(
    stands.flatMap(({ spot, duel }): [string, Duel][] => (duel ? [[String(spot.no), duel]] : [])),
  );
  return {
    ...at,
    duels,
    step:
      final && final.over !== null
        ? { name: 'done', since: final.over, won: final.won ?? null }
        : { name: 'on', since: at.started ?? now },
  };
}

/** Everybody's points when it was that late, out of the duels that were over by then. */
export function pointsAt(duels: readonly Duel[], dayOf: (at: number) => string): PointsAt {
  return (at) => {
    const over = duels.filter(({ step }) => step.name === 'done' && step.since <= at);
    return Object.fromEntries(duelSeason(over, at, dayOf).ladder.map(({ who, points }) => [who, points]));
  };
}

/**
 * All of a group's, the oldest first. One that starts by the ladder needs the points of that moment, and the matches of
 * the ones before it count for them.
 * @param duels The group's plain duels, settled.
 */
export function settleCups(
  cups: readonly Cup[],
  duels: readonly Duel[],
  now: number,
  dayOf: (at: number) => string,
): Cup[] {
  const settled: Cup[] = [];
  for (const cup of [...cups].sort((x, y) => x.no - y.no || x.at - y.at)) {
    const points = pointsAt([...duels, ...settled.flatMap(cupDuels)], dayOf);
    settled.push(settleCup(cup, now, points));
  }
  return settled;
}

/* ---------------------------------------------------------------------------------------------- what people press */

/** A new one, with whoever opens it in it. That there is no other one going on is for the caller to check first. */
export function openCup(opening: CupOpening): CupAnswer {
  const { now, until, by, owns, champs } = opening;
  if (!canStartAt(until, now)) return no('cupTime');
  return yes({
    kind: 'cup',
    id: opening.id,
    no: opening.no,
    by,
    at: now,
    until,
    rules: opening.rules,
    in: [{ who: by, at: now, owns: [...owns] }],
    dice: opening.dice,
    champs: [...champs],
    k: opening.k,
    duels: {},
    puts: {},
    gone: {},
    started: null,
    told: [],
    step: { name: 'open' },
  });
}

/** Whether one that takes sign-ups at `now` may start then. */
function canStartAt(until: number, now: number): boolean {
  const wait = until - now;
  return wait >= CUP_SIGN_UP_MS[0] && wait <= CUP_SIGN_UP_MS[1];
}

export const cupRuns = (cup: Cup, who: string | null, host: boolean): boolean =>
  host || (who !== null && cup.by === who);

/** Who has no match to come any more, and the match that put them out (`null`: they gave up between two). */
export function cupOuts(cup: Cup, stands: readonly CupStand[]): Map<string, number | null> {
  const out = new Map<string, number | null>();
  for (const { spot, who, won, how, over } of stands) {
    if (over === null || how === 'free') continue;
    for (const one of [who.a, who.b]) {
      if (!one || one === won || out.has(one)) continue;
      // With two lives whoever loses in the upper bracket goes on below. Where neither goes through, both are out.
      if (cup.rules.lives === 2 && spot.part === 'up' && won) continue;
      out.set(one, spot.no);
    }
  }
  for (const who of Object.keys(cup.gone)) if (!out.has(who)) out.set(who, null);
  return out;
}

/** One press on the tournament itself. `before` may be hours old: what the clock did since then comes first. */
export function actCup(before: Cup, action: CupAction, actor: CupActor): CupAnswer {
  const { who, host, now, points } = actor;
  const cup = settleCup(before, now, points);
  const open = cup.step.name === 'open';
  if (cup.step.name === 'off' || (cup.step.name === 'done' && action.do !== 'put')) return no('cupOver');
  const runs = cupRuns(cup, who, host);

  switch (action.do) {
    case 'join':
      if (!open) return no('cupShut');
      if (entryOf(cup, who)) return no('cupIn');
      if (cup.in.length >= CUP_MOST) return no('cupFull');
      return yes({ ...cup, in: [...cup.in, { who, at: now, owns: [...actor.owns] }] });
    case 'quit':
      if (!entryOf(cup, who)) return no('cupNotIn');
      return open ? yes(without(cup, who)) : gone(cup, who, now, 'cupOut');
    case 'start':
      if (!runs) return no('cupRuns');
      if (!open) return no('cupShut');
      if (cup.in.length < CUP_LEAST) return no('cupFew');
      return yes(settleCup(drawn(cup, now, points), now));
    case 'edit':
      if (!runs) return no('cupRuns');
      if (!open) return no('cupShut');
      return edited(cup, action, who, now);
    case 'stop':
      if (!runs) return no('cupRuns');
      if (!open && !host) return no('cupHost');
      return yes(stopped(cup, who, now));
    case 'kick':
      if (!runs) return no('cupRuns');
      if (!open && !host) return no('cupHost');
      if (!entryOf(cup, action.who)) return no('cupNobody');
      return open ? yes(without(cup, action.who)) : gone(cup, action.who, now, 'cupGone');
    case 'move': {
      if (!runs) return no('cupRuns');
      if (!open) return no('cupShut');
      if (cup.rules.order !== 'hand') return no('cupOrder');
      const entry = entryOf(cup, action.who);
      if (!entry) return no('cupNobody');
      const rest = cup.in.filter((one) => one !== entry);
      return yes({ ...cup, in: [...rest.slice(0, action.to), entry, ...rest.slice(action.to)] });
    }
    case 'put':
      return putThrough(cup, action, actor);
  }
}

/** Another start, other rules. The group hears of it when it has heard how it was before. */
function edited(
  cup: Cup,
  { until, rules }: Extract<CupAction, { do: 'edit' }>,
  by: string,
  now: number,
): CupAnswer {
  const moved = until !== cup.until;
  // Somebody who only changes the rules in the last ten minutes leaves the start as it is.
  if (moved && !canStartAt(until, now)) return no('cupTime');
  const same = (Object.keys(rules) as (keyof CupRules)[]).every((key) => rules[key] === cup.rules[key]);
  if (!moved && same) return yes(cup);
  const { n = 0 } = cup.edit ?? {};
  const heard = cup.told.includes(n === 0 ? 'open' : `e${n}`);
  return yes({
    ...cup,
    until,
    rules: { ...cup.rules, ...rules },
    edit: { n: heard ? n + 1 : n, by, at: now },
  });
}

const without = (cup: Cup, who: string): Cup => ({ ...cup, in: cup.in.filter((entry) => entry.who !== who) });

function gone(cup: Cup, who: string, now: number, already: CupNo): CupAnswer {
  if (cupOuts(cup, cupStands(cup, now)).has(who)) return no(already);
  return yes(settleCup({ ...cup, gone: { ...cup.gone, [who]: now } }, now));
}

/** Called off. A duel that was going on is over with it, and what was won so far still counts for the ladder. */
function stopped(cup: Cup, by: string, now: number): Cup {
  const duels = Object.entries(cup.duels).map(([key, duel]): [string, Duel] => [
    key,
    duelOver(duel) ? duel : { ...duel, step: { name: 'off', since: now, why: 'host', by: null } },
  ]);
  return {
    ...cup,
    duels: Object.fromEntries(duels),
    step: { name: 'off', since: now, why: 'called', by },
  };
}

/** Somebody has won a game of it, or says so. What only the clock or a host has decided can still be taken back. */
const fought = ({ rounds, step }: Duel): boolean =>
  step.name === 'done' ||
  step.name === 'said' ||
  step.name === 'split' ||
  (step.name === 'host' && step.said !== undefined) ||
  rounds.some((round) => round.result !== undefined);

/** The matches that hang on this one, all the way to the final. */
function allAfter(plan: readonly CupSpot[], nr: number): Set<number> {
  const after = new Set<number>();
  const todo = [nr];
  for (let from = todo.pop(); from !== undefined; from = todo.pop()) {
    for (const { no: next } of cupAfter(plan, from)) {
      if (after.has(next)) continue;
      after.add(next);
      todo.push(next);
    }
  }
  return after;
}

/** Whether a host can still say something else about a match: nothing that hangs on it has been played. */
export function cupCanPut(
  cup: Cup,
  stands: readonly CupStand[],
  nr: number,
  now: number,
  busy = false,
): CupNo | null {
  const stand = stands.find(({ spot }) => spot.no === nr);
  if (!stand?.duel || !stand.who.a || !stand.who.b) return 'cupNoMatch';
  const over = cup.step.name === 'done' ? cup.step.since : null;
  if (over !== null && now >= over + CUP_FIX_MS) return 'cupOver';
  const after = allAfter(
    stands.map(({ spot }) => spot),
    nr,
  );
  if (stands.some(({ spot, duel }) => after.has(spot.no) && duel !== undefined && fought(duel)))
    return 'cupLate';
  // Any match but the final would set it going again.
  return over !== null && busy && stand.spot.part !== 'final' ? 'cupNext' : null;
}

function putThrough(
  cup: Cup,
  { no: nr, won }: Extract<CupAction, { do: 'put' }>,
  { who, host, now, busy }: CupActor,
): CupAnswer {
  if (!host) return no('cupHost');
  if (cup.step.name === 'open') return no('cupNoMatch');
  const stands = cupStands(cup, now);
  const stand = stands.find(({ spot }) => spot.no === nr);
  const why = cupCanPut(cup, stands, nr, now, busy);
  if (why) return no(why);
  const duel = stand?.duel;
  if (!duel) return no('cupNoMatch');
  if (duelSideOf(duel, who)) return no('cupOwn');
  if (won !== null && !duelSideOf(duel, won)) return no('cupNobody');
  const same = stand.over !== null && (stand.won ?? null) === won;
  // Whoever has won it and gave up afterwards can be let back in. Everything else that is decided like that stays.
  const back = won !== null && cup.gone[won] !== undefined ? won : null;
  if (same && back === null) return no('cupThere');
  const after = allAfter(
    stands.map(({ spot }) => spot),
    nr,
  );
  const lostByLeaving = (key: string, duel: Duel): boolean =>
    back !== null && after.has(Number(key)) && duelOver(duel) && duelSideOf(duel, back) !== null;
  const next: Cup = {
    ...cup,
    // The matches they are back in begin anew. One that other people are playing goes on.
    duels: Object.fromEntries(Object.entries(cup.duels).filter(([key, one]) => !lostByLeaving(key, one))),
    // What a host has said about a later match was about other people.
    puts: Object.fromEntries(Object.entries(cup.puts).filter(([key]) => !after.has(Number(key)))),
    gone: Object.fromEntries(Object.entries(cup.gone).filter(([one]) => one !== back)),
  };
  if (!same) {
    // The match is over by a host's word and not by a game, so nothing of it is left on the ladder.
    next.duels[nr] = { ...duel, step: { name: 'off', since: now, why: 'host', by: null } };
    next.puts[nr] = { who: won, by: who, at: now };
  }
  return yes(toldAnew(cup, settleCup(next, now)));
}

/** What a host has changed is news again: a match is up that was not, or somebody else has the cup, or nobody yet. */
function toldAnew(before: Cup, after: Cup): Cup {
  const [was, is] = [before.step, after.step];
  const stands = was.name === 'done' && is.name === 'done' && was.won === is.won;
  const isUpAnew = (key: string): boolean => {
    const [old, now] = [before.duels[key], after.duels[key]];
    return old?.id !== now?.id || (old !== undefined && duelOver(old) && now !== undefined && !duelOver(now));
  };
  return {
    ...after,
    told: after.told.filter((tell) =>
      tell === 'done' ? stands : !tell.startsWith('m') || !isUpAnew(tell.slice(1)),
    ),
  };
}

/* ------------------------------------------------------------------------------------------- a press on a match */

export type CupDuelAnswer = { ok: true; cup: Cup; duel: Duel } | { ok: false; why: DuelNo };

const matchIn = (cup: Cup, id: string): [string, Duel] | undefined =>
  Object.entries(cup.duels).find(([, duel]) => duel.id === id);

/** The match written back, and what it opens in the bracket. */
const withMatch = (cup: Cup, key: string, duel: Duel, now: number): Cup =>
  settleCup({ ...cup, duels: { ...cup.duels, [key]: duel } }, now);

/** What somebody presses on a match is what they press on any duel. */
export function actCupDuel(
  before: Cup,
  id: string,
  action: DuelAction,
  { who, host, now, k }: Pick<DuelActor, 'who' | 'host' | 'now' | 'k'>,
): CupDuelAnswer {
  const cup = settleCup(before, now);
  const [key, duel] = matchIn(cup, id) ?? [];
  if (key === undefined || duel === undefined) return { ok: false, why: 'over' };
  const answer = actDuel(duel, action, { who, host, now, k, ...drawsOf(cup, key, duel) });
  if (!answer.ok) return answer;
  return { ok: true, cup: withMatch(cup, key, answer.duel, now), duel: answer.duel };
}

/** The game the group's PC app caught, as the result of a match. `null`: it was not this one. */
export function catchCupDuel(
  before: Cup,
  id: string,
  game: CaughtGame,
  { now, k }: Pick<DuelActor, 'now' | 'k'>,
): Cup | null {
  const cup = settleCup(before, now);
  const [key, duel] = matchIn(cup, id) ?? [];
  if (key === undefined || duel === undefined) return null;
  const caught = catchDuel(duel, game, { now, k, ...drawsOf(cup, key, duel) });
  return caught === null ? null : withMatch(cup, key, caught, now);
}

/** What the next game of a match is drawn from. */
const drawsOf = (cup: Cup, key: string, { a, b, rounds }: Duel) => ({
  rng: diceFor(cup, `${key}|${a}|${b}|${rounds.length}`),
  ...worldOf(cup, b === null ? [a] : [a, b]),
});

/* ------------------------------------------------------------------------------------- what the group's Discord hears */

/** So many changes of one tournament are news. After that somebody is only trying things out. */
const CUP_EDITS_TOLD = 5;

/** What it has not heard yet, in the order it happened. A match that was over before anybody could say so is no news. */
export function cupTells(cup: Cup): CupTell[] {
  const due: CupTell[] = [];
  if (cup.step.name === 'open') due.push('open');
  // What is told says how things stand, so two changes in one breath are one piece of news.
  const { n = 0 } = cup.edit ?? {};
  if (cup.step.name === 'open' && n > 0 && n <= CUP_EDITS_TOLD) due.push(`e${n}`);
  if (cup.step.name === 'on') due.push('on');
  if (cup.step.name === 'on') {
    for (const [key, duel] of Object.entries(cup.duels)) if (!duelOver(duel)) due.push(`m${Number(key)}`);
  }
  if (cup.step.name === 'done') due.push('done');
  // Whoever heard that it is open wants to know that it is off.
  if (cup.step.name === 'off' && cup.told.includes('open')) due.push('off');
  return due.filter((tell) => !cup.told.includes(tell));
}

export const toldCup = (cup: Cup, tells: readonly CupTell[]): Cup => ({
  ...cup,
  told: [...new Set([...cup.told, ...tells])],
});
