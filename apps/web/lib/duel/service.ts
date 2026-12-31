import {
  actCup,
  actCupDuel,
  actDuel,
  type CaughtGame,
  type CaughtSide,
  CUP_MOST,
  CUP_NO,
  type Cup,
  type CupAction,
  type CupNo,
  callOut,
  catchCupDuel,
  catchDuel,
  crownAgainFrom,
  cupDuels,
  cupId,
  cupNumber,
  cupOver,
  cupTells,
  DUEL_NO,
  type Duel,
  type DuelAnswer,
  type DuelBoard,
  type DuelBoardInput,
  type DuelNo,
  type DuelWorld,
  duelBoard,
  duelOver,
  duelSeason,
  openCup,
  pointsAt,
  revengeOf,
  settleCups,
  settleDuel,
} from '@customs/core';
import type { DuelRequest } from '@customs/db/schemas';
import type { Packed } from '../fight/facts';
import { CUP_GONE, DUEL_BUSY, DUEL_GONE, DUEL_NOT_A_MEMBER, DUEL_NOT_HERE } from '../me/copy';
import { serverRng } from '../mode/rng';
import { civilDayKey, nightStart } from '../night';
import { personKey } from '../people/samePerson';
import { nightTimeZone } from '../tonight/night';
import type { DuelStore, StoredCup, StoredDuel } from './store';

/**
 * The Rift Duel between the routes and the engine (`packages/core/src/duel`): what somebody gets to see, what a press
 * does to the list, and what a game the PC app caught does. The same for its tournaments, whose matches are duels that
 * are kept in the tournament and not in the list.
 *
 * Every write follows the same path: read the list, let the engine decide on it, write where nobody was faster, and
 * otherwise start again. The engine decides anew each time on what is true by then, so a result can only count once.
 *
 * No Next and no Supabase in here. Those are in `load.ts` and `supabaseStore.ts`, so the tests and a server that only
 * pretends run this file as it is, over `memoryStore.ts`.
 */

/** What has to be known about a group before anything can be said about its duels. */
export interface DuelGroup extends Pick<DuelBoardInput, 'members' | 'dayOf' | 'champs' | 'played'> {
  /** Somebody's old account, and the main one everything of theirs is under (`Packed.same`). */
  same?: Readonly<Record<string, string>>;
}
export type DuelViewer = DuelBoardInput['viewer'];

/** The clock and the dice, for whoever wants to say what they show. */
export interface DuelClock {
  now?: () => number;
  rng?: () => number;
  /**
   * Called when a tournament has news nobody has written down yet (`tellCup.ts`): the group's Discord has not heard of
   * it, and a match the clock has opened begins with the first look at it, so that moment has to be kept.
   */
  due?: () => void;
}

/** Every time zone is whole quarters of an hour off, so no night begins inside of one. */
const QUARTER = 900_000;
const MOST_NIGHTS = 20_000;
/** Working out a night is slow, a board asks for the one of every duel there is, and an old duel never changes its own. */
const nights = new Map<string, string>();

/** `2026-12-29`: the night a moment belongs to. */
function nightOf(at: number, timeZone: string): string {
  const quarter = `${timeZone} ${Math.floor(at / QUARTER)}`;
  const known = nights.get(quarter);
  if (known !== undefined) return known;
  if (nights.size >= MOST_NIGHTS) nights.clear();
  const night = civilDayKey(nightStart(new Date(at), timeZone), timeZone);
  nights.set(quarter, night);
  return night;
}
const nightsIn =
  (timeZone: string): DuelGroup['dayOf'] =>
  (at) =>
    nightOf(at, timeZone);

/**
 * What the page has already: every champion under the key it uses, and what each person has played here. Somebody whose
 * rounds moved to another account is in it once, under that one.
 */
export function duelGroupOf(
  facts: Pick<Packed, 'champs' | 'people' | 'rounds' | 'same'>,
  members: DuelGroup['members'],
  timeZone: string = nightTimeZone(),
): DuelGroup {
  const champs = facts.champs.map((champ) => (typeof champ === 'string' ? champ : champ[0]));
  const rows = facts.rounds.flatMap((round) => round[6]);
  const played = facts.people.map(([puuid], person) => {
    const keys = rows.flatMap((row) => (row[0] === person ? (champs[row[3]] ?? []) : []));
    return [puuid, [...new Set(keys)]];
  });
  const same = Object.fromEntries(facts.same ?? []);
  const everybody = Object.entries(members);
  const signedIn = new Set(everybody.flatMap(([who, member]) => (member.signedIn ? [same[who] ?? who] : [])));
  const once = everybody.filter(([who]) => same[who] === undefined);
  return {
    champs,
    played: Object.fromEntries(played),
    members: Object.fromEntries(once.map(([who, { name }]) => [who, { name, signedIn: signedIn.has(who) }])),
    same,
    dayOf: nightsIn(timeZone),
  };
}

type Main = (who: string) => string;
const mainIn =
  ({ same = {} }: Pick<DuelGroup, 'same'>): Main =>
  (who) =>
    same[who] ?? who;

/** Everybody under their main account, as their rounds are: whoever gives one up keeps their duels and their crown. */
function underMain(duel: Duel, main: Main, side: Main = main): Duel {
  const calls = Object.entries(duel.calls).map(([who, won]) => [main(who), won]);
  const b = duel.b === null ? null : side(duel.b);
  return { ...duel, a: side(duel.a), b, calls: Object.fromEntries(calls) };
}

/**
 * A whole tournament the same way. Whoever signed up with both of their accounts is on the list once. After the start
 * nobody comes off it any more: then the place of the old one stays its own, and runs out of time.
 */
function cupUnderMain(cup: Cup, main: Main): Cup {
  const names = new Set(cup.in.map(({ who }) => who));
  const side: Main = (who) => (names.has(main(who)) ? who : main(who));
  const { step } = cup;
  const once = cup.started === null ? cup.in.filter(({ who }) => side(who) === main(who)) : cup.in;
  const each = <T>(all: Record<string, T>, to: (one: T) => T): Record<string, T> =>
    Object.fromEntries(Object.entries(all).map(([key, one]) => [key, to(one)]));
  return {
    ...cup,
    by: main(cup.by),
    in: once.map((entry) => ({ ...entry, who: side(entry.who) })),
    duels: each(cup.duels, (duel) => underMain(duel, main, side)),
    puts: each(cup.puts, (put) => ({
      ...put,
      who: put.who === null ? null : side(put.who),
      by: main(put.by),
    })),
    gone: Object.fromEntries(Object.entries(cup.gone).map(([who, at]) => [side(who), at])),
    ...(cup.edit ? { edit: { ...cup.edit, by: main(cup.edit.by) } } : {}),
    step:
      step.name === 'done' && step.won !== null
        ? { ...step, won: side(step.won) }
        : step.name === 'off' && step.by !== null
          ? { ...step, by: main(step.by) }
          : step,
  };
}

/** What a group has at one moment. */
interface Standing {
  at: number;
  k: number;
  /** The duels, each with the row it was read from. */
  rows: (StoredDuel & { today: Duel })[];
  /** The tournaments, each with the version of its row. */
  cups: StoredCup[];
  /** Every duel there is, the matches of the tournaments among them. */
  duels: Duel[];
}

/**
 * Everything as the clock has left it, whether that is written down or not. Whoever decides anything starts from here:
 * a tournament that has begun by itself draws its matches from the names in it, so with other names it would be another
 * bracket than the one on the page.
 */
function standing(kept: Kept, group: Pick<DuelGroup, 'same' | 'dayOf'>, at: number): Standing {
  const main = mainIn(group);
  const rows = kept.duels.map((row) => ({ ...row, today: settleDuel(underMain(row.duel, main), at) }));
  const plain = rows.map(({ today }) => today);
  const revs = new Map(kept.cups.map(({ cup, rev }) => [cup.id, rev]));
  const named = kept.cups.map(({ cup }) => cupUnderMain(cup, main));
  const cups = settleCups(named, plain, at, group.dayOf).map((cup) => ({ cup, rev: revs.get(cup.id) ?? 0 }));
  return { at, k: kept.k, rows, cups, duels: [...plain, ...cups.flatMap(({ cup }) => cupDuels(cup))] };
}

type Kept = NonNullable<Awaited<ReturnType<DuelStore['read']>>>;

/** The tournaments of {@link standing}, for whoever writes them back. */
export const cupsToday = (kept: Kept, group: Pick<DuelGroup, 'same' | 'dayOf'>, at: number): StoredCup[] =>
  standing(kept, group, at).cups;

/** Somebody signs up or plays. Only then the clock can have done something nobody has written down. */
const isRunning = ({ cup }: StoredCup): boolean => !cupOver(cup);

/**
 * Everything `viewer` gets to see, or `null` while there are no duels here at all. The group and the viewer can still
 * be on their way: then all of it is read side by side.
 */
export async function duelBoardFor(
  store: DuelStore,
  group: DuelGroup | Promise<DuelGroup>,
  viewer: DuelViewer | Promise<DuelViewer>,
  { now = Date.now, due }: DuelClock = {},
): Promise<DuelBoard | null> {
  const [kept, known, seen] = await Promise.all([store.read(), group, viewer]);
  if (kept === null) return null;
  const { at, k, rows, ...there } = standing(kept, known, now());
  const cups = there.cups.map(({ cup }) => cup);
  if (hasNews(cups)) due?.();
  return boardOf(known, seen, { duels: rows.map(({ today }) => today), cups, k, now: at });
}
const hasNews = (cups: readonly Cup[]): boolean => cups.some((cup) => cupTells(cup).length > 0);

function boardOf(
  group: DuelGroup,
  { me: account, host }: DuelViewer,
  list: Pick<DuelBoardInput, 'duels' | 'cups' | 'k' | 'now'>,
): DuelBoard {
  const me = account === null ? null : mainIn(group)(account);
  // Whoever is not in the group can look. A button would only tell them no.
  const known = me !== null && Object.hasOwn(group.members, me);
  return duelBoard({ ...group, ...list, viewer: { me: known ? me : null, host } });
}

/**
 * Every duel of the group as it stands now, the matches of its tournaments among them. `null`: there are none here.
 * Who is who in the group is only asked for while a tournament is running.
 */
export async function everyDuel(
  store: DuelStore,
  loadGroup: () => Promise<Pick<DuelGroup, 'same' | 'dayOf'>>,
  { now = Date.now }: Pick<DuelClock, 'now'> = {},
): Promise<Duel[] | null> {
  const kept = await store.read();
  if (kept === null) return null;
  const group = kept.cups.some(isRunning) ? await loadGroup() : { dayOf: nightsIn(nightTimeZone()) };
  return standing(kept, group, now()).duels;
}

export type DuelPressed =
  /** `id`: the duel or the tournament it made or changed, `null` when it was about the group's rules. */
  { ok: true; id: string | null; board: DuelBoard } | Refusal;
interface Refusal {
  ok: false;
  status: 403 | 404 | 409;
  error: string;
}

/** So many people pressing on one duel in the same moment is not going to happen. */
const TRIES = 5;
/**
 * A tournament is one row, and when it starts everybody in it locks a champion. A write is only ever lost to one that
 * counted, so with a try for each of them nobody is told to press again, even when all of them do it at once.
 */
const CUP_TRIES = CUP_MOST + TRIES;

const refuse = (status: Refusal['status'], error: string): Refusal => ({ ok: false, status, error });
const no = (why: DuelNo): Refusal =>
  refuse(why === 'notHost' || why === 'notYours' ? 403 : 409, DUEL_NO[why]);
const noCup = (why: CupNo): Refusal =>
  refuse(why === 'cupRuns' || why === 'cupHost' ? 403 : 409, CUP_NO[why]);

/** Whoever presses, and what the answer needs of them. */
interface Presser {
  me: string;
  host: boolean;
  group: DuelGroup;
  rng: () => number;
}
/** A tournament as a press leaves it. */
interface CupChange {
  ok: true;
  id: string;
  cup: Cup;
  /** The version it takes the place of. `null`: it is a new one. */
  rev: number | null;
  /** Of a new one: how many have been opened here with it, which is what its id is made of. */
  nth?: number;
}

type OfCup = Extract<
  DuelRequest,
  { do: 'cup' | 'join' | 'quit' | 'start' | 'stop' | 'edit' | 'kick' | 'move' | 'put' }
>;
type OfDuel = Exclude<DuelRequest, OfCup | { do: 'k' }>;
const CUP_PRESSES: readonly DuelRequest['do'][] = [
  'cup',
  'join',
  'quit',
  'start',
  'stop',
  'edit',
  'kick',
  'move',
  'put',
] satisfies OfCup['do'][];
const isOfCup = (press: DuelRequest): press is OfCup => CUP_PRESSES.includes(press.do);

/** One press of somebody the caller has checked: signed in, and a member of the group. */
export async function pressDuel(
  store: DuelStore,
  group: DuelGroup,
  viewer: DuelViewer & { me: string },
  press: DuelRequest,
  { now = Date.now, rng = serverRng, due }: DuelClock = {},
): Promise<DuelPressed> {
  const { host } = viewer;
  const me = mainIn(group)(viewer.me);
  const { champs, played = {} } = group;
  const presser: Presser = { me, host, group, rng };
  /** So many tournaments have been opened here for sure, whether this build can read them or not. */
  let taken = 0;
  let tries = TRIES;
  for (let go = 0; go < tries; go += 1) {
    const kept = await store.read();
    if (kept === null) return refuse(404, DUEL_NOT_HERE);
    const there = standing(kept, group, now());
    const { at, k, rows, duels } = there;
    const plain = rows.map(({ today }) => today);
    const cups = there.cups.map(({ cup }) => cup);
    /** What whoever pressed gets to see, with what they have changed. */
    const board = (changed: { duels?: Duel[]; cups?: Cup[]; k?: number }): DuelBoard => {
      if (hasNews(changed.cups ?? cups)) due?.();
      return boardOf(group, viewer, { duels: plain, cups, k, now: at, ...changed });
    };

    if (press.do === 'k') {
      if (!host) return no('notHost');
      await store.setK(press.k);
      return { ok: true, id: null, board: board({ k: press.k }) };
    }

    /** Writes a tournament and answers. `null`: somebody was faster, and all of it is decided again. */
    const written = async (change: CupChange | Refusal): Promise<DuelPressed | null> => {
      if (!change.ok) return change;
      const { id, cup, rev, nth = taken } = change;
      const wrote = await (rev === null ? store.addCup(cup) : store.saveCup(cup, rev));
      if (wrote === 'written') {
        return { ok: true, id, board: board({ cups: [...cups.filter((one) => one.id !== cup.id), cup] }) };
      }
      tries = CUP_TRIES;
      taken = nth;
      return null;
    };
    if (isOfCup(press)) {
      const answer = await written(pressCup(press, there, presser, taken));
      if (answer !== null) return answer;
      continue;
    }
    const match = 'id' in press ? pressMatch(press, there, presser) : null;
    if (match !== null) {
      const answer = await written(match);
      if (answer !== null) return answer;
      continue;
    }

    const king = duelSeason(duels, at, group.dayOf).king?.who ?? null;
    let answer: DuelAnswer;
    /** The version this one takes the place of. `null`: it is a new duel. */
    let rev: number | null = null;
    if (press.do === 'callout') {
      const { b, card, crown } = press;
      // For the crown the king can be called out even after they have left. Two calls nobody answers, and it is free.
      const isHere = b === null || Object.hasOwn(group.members, b) || (crown && b === king);
      if (!isHere) return refuse(404, DUEL_NOT_A_MEMBER);
      if (crown && crownAgainFrom(duels, me, at) !== null) return no('crownWait');
      answer = callOut({ id: crypto.randomUUID(), a: me, b, card, crown, king, now: at });
    } else {
      const row = rows.find(({ duel }) => duel.id === press.id);
      if (row === undefined) return refuse(404, DUEL_GONE);
      if (press.do === 'revenge') answer = revengeFor(row.today, me, { duels, king, now: at });
      else {
        rev = row.rev;
        answer = actDuel(row.today, press, { who: me, host, now: at, rng, k, champs, played });
      }
    }
    if (!answer.ok) return no(answer.why);
    const { duel } = answer;

    // What the clock has ended is still open in the table, where it would be in the way of this one.
    for (const old of rows) {
      if (duelOver(old.today) && !duelOver(old.duel)) await store.save(old.today, old.rev);
    }
    const wrote = await (rev === null ? store.add(duel) : store.save(duel, rev));
    if (wrote === 'written') {
      const after = [...plain.filter(({ id }) => id !== duel.id), duel];
      return { ok: true, id: duel.id, board: board({ duels: after }) };
    }
    if (wrote !== 'lost') return no(wrote);
  }
  return refuse(409, DUEL_BUSY);
}

/** A press on a tournament itself: open one, or do something with one that is there. */
function pressCup(
  press: OfCup,
  { at, k, cups, duels }: Standing,
  { me, host, group, rng }: Presser,
  taken: number,
): CupChange | Refusal {
  const owns = group.played?.[me] ?? [];
  if (press.do === 'cup') {
    if (cups.some(isRunning)) return noCup('cupOn');
    const { lives, card, games, order, minutes, until } = press;
    const nth = Math.max(taken, cups.length) + 1;
    const opened = openCup({
      id: cupId(press.groupId, nth),
      no: cupNumber(cups.map(({ cup }) => cup)),
      by: me,
      now: at,
      until,
      rules: { lives, card, games, order, minutes },
      dice: Math.floor(rng() * 2 ** 32),
      champs: group.champs,
      k,
      owns,
    });
    return opened.ok ? { ...opened, id: opened.cup.id, rev: null, nth } : noCup(opened.why);
  }
  const row = cups.find(({ cup }) => cup.id === press.id);
  if (row === undefined) return refuse(404, CUP_GONE);
  const acted = actCup(row.cup, actionOf(row.cup, press, mainIn(group)), {
    who: me,
    host,
    now: at,
    owns,
    points: pointsAt(duels, group.dayOf),
    busy: cups.some((other) => other !== row && isRunning(other)),
  });
  return acted.ok ? { ...acted, id: press.id, rev: row.rev } : noCup(acted.why);
}

/** What it is to the engine, with the names of the list: a page from before two accounts became one still has the old one. */
function actionOf(cup: Cup, press: Exclude<OfCup, { do: 'cup' }>, main: Main): CupAction {
  const named = (who: string): string => (cup.in.some((entry) => entry.who === who) ? who : main(who));
  switch (press.do) {
    case 'kick':
    case 'move':
      return { ...press, who: named(press.who) };
    case 'put':
      return { ...press, won: press.won === null ? null : named(press.won) };
    case 'edit': {
      const { lives, card, games, order, minutes, until } = press;
      return { do: 'edit', until, rules: { lives, card, games, order, minutes } };
    }
    default:
      return press;
  }
}

/** A press on a duel that is a match of a tournament (`null`: it is none). The result and what it leads to are one write. */
function pressMatch(
  press: Extract<OfDuel, { id: string }>,
  { at, k, cups }: Standing,
  { me, host }: Presser,
): CupChange | Refusal | null {
  const row = cups.find(({ cup }) => cupDuels(cup).some(({ id }) => id === press.id));
  if (row === undefined) return null;
  // The bracket says who plays whom next.
  if (press.do === 'revenge') return no('noRevenge');
  const acted = actCupDuel(row.cup, press.id, press, { who: me, host, now: at, k });
  return acted.ok ? { ok: true, id: press.id, cup: acted.cup, rev: row.rev } : no(acted.why);
}

/** The same card once more. For the crown again when it was, whoever won still has it, and nobody else is at it. */
function revengeFor(
  lost: Duel,
  me: string,
  { duels, king, now }: { duels: readonly Duel[]; king: string | null; now: number },
): DuelAnswer {
  const b = lost.a === me ? lost.b : lost.a;
  const open = duels.filter((duel) => !duelOver(duel) && !duel.cup);
  if (revengeOf(lost, me, now, duels) === null) {
    const twice = b !== null && open.some((duel) => isBetween(duel, me, b));
    return { ok: false, why: twice ? 'twice' : 'noRevenge' };
  }
  const crown = lost.crown && king === b && !open.some((duel) => duel.crown);
  const { id: revenge, card } = lost;
  return callOut({ id: crypto.randomUUID(), a: me, b, card, crown, king, now, revenge });
}

/** Whether a duel is between these two. Somebody with two accounts is one person, whichever they are on. */
export function isBetween(duel: Duel, x: string, y: string): boolean {
  if (duel.b === null) return false;
  const [a, b, p, q] = [duel.a, duel.b, x, y].map(personKey);
  return (a === p && b === q) || (a === q && b === p);
}

/**
 * Two people of a group just finished a game against each other: when they have a duel open and this was it, the game
 * decides it. They can have a match of a tournament open beside it, and that one is asked first, because others wait
 * for it. Says whether something was written. The same game can come again, and from both of them: it counts once.
 */
export async function catchDuelGame(
  store: DuelStore,
  loadGroup: () => Promise<Pick<DuelGroup, 'champs' | 'played' | 'same' | 'dayOf'>>,
  game: CaughtGame,
  { now = Date.now, rng = serverRng, due }: DuelClock = {},
): Promise<boolean> {
  const [x, y] = game.sides;
  const isTheirs = (duel: Duel): boolean => !duelOver(duel) && isBetween(duel, x.who, y.who);
  const isCounted = ({ rounds }: Duel): boolean => rounds.some(({ result }) => result?.game === game.id);
  for (let go = 0; go < CUP_TRIES; go += 1) {
    const kept = await store.read();
    if (kept === null) return false;
    const at = now();
    if (kept.cups.some(({ cup }) => cupDuels(cup).some(isCounted))) return false;
    if (kept.duels.some(({ duel }) => isCounted(duel))) return false;

    const running = kept.cups.some(isRunning) ? standing(kept, await loadGroup(), at).cups : [];
    const [change] = running.flatMap(({ cup, rev }) =>
      cupDuels(cup)
        .filter(isTheirs)
        .flatMap(
          (match) => catchCupDuel(cup, match.id, inTheirNames(game, match), { now: at, k: kept.k }) ?? [],
        )
        .map((after) => ({ after, rev })),
    );
    if (change && (await store.saveCup(change.after, change.rev)) !== 'written') continue;
    // This is a look as well: the match after this one is up, or one the clock has opened since anybody was here.
    if (hasNews(change ? [change.after] : running.map(({ cup }) => cup))) due?.();
    if (change) return true;

    const row = kept.duels.find(({ duel }) => isTheirs(duel));
    if (row === undefined) return false;
    // Only a duel for the crown can go on after a game, so only then there is something to draw.
    const { champs, played = {} }: DuelWorld = row.duel.crown ? await loadGroup() : { champs: [] };
    const actor = { now: at, rng, k: kept.k, champs, played };
    const duel = catchDuel(row.duel, inTheirNames(game, row.duel), actor);
    if (duel === null) return false;
    if ((await store.save(duel, row.rev)) === 'written') return true;
  }
  return false;
}

/** The game with the duel's own names for the two: somebody may have played on their other account. */
function inTheirNames(game: CaughtGame, { a, b }: Duel): CaughtGame {
  const named = (side: CaughtSide): CaughtSide => ({
    ...side,
    who: personKey(side.who) === personKey(a) ? a : (b ?? side.who),
  });
  const [x, y] = game.sides;
  return { ...game, sides: [named(x), named(y)] };
}
