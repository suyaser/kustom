import {
  actDuel,
  type CaughtGame,
  type CaughtSide,
  callOut,
  catchDuel,
  crownAgainFrom,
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
  revengeOf,
  settleDuel,
} from '@customs/core';
import type { DuelRequest } from '@customs/db/schemas';
import type { Packed } from '../fight/facts';
import { DUEL_BUSY, DUEL_GONE, DUEL_NOT_A_MEMBER, DUEL_NOT_HERE } from '../me/copy';
import { serverRng } from '../mode/rng';
import { civilDayKey, nightStart } from '../night';
import { personKey } from '../people/samePerson';
import { nightTimeZone } from '../tonight/night';
import type { DuelStore } from './store';

/**
 * The Rift Duel between the routes and the engine (`packages/core/src/duel`): what somebody gets to see, what a press
 * does to the list, and what a game the PC app caught does.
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
    dayOf: (at) => nightOf(at, timeZone),
  };
}

/**
 * Everything `viewer` gets to see, or `null` while there are no duels here at all. The group and the viewer can still
 * be on their way: then all of it is read side by side.
 */
export async function duelBoardFor(
  store: DuelStore,
  group: DuelGroup | Promise<DuelGroup>,
  viewer: DuelViewer | Promise<DuelViewer>,
  { now = Date.now }: DuelClock = {},
): Promise<DuelBoard | null> {
  const [kept, known, seen] = await Promise.all([store.read(), group, viewer]);
  if (kept === null) return null;
  const duels = kept.duels.map(({ duel }) => underMain(duel, known));
  return boardOf(known, seen, { duels, k: kept.k, now: now() });
}

function boardOf(
  group: DuelGroup,
  { me: account, host }: DuelViewer,
  list: Pick<DuelBoardInput, 'duels' | 'k' | 'now'>,
): DuelBoard {
  const me = account === null ? null : mainOf(group, account);
  // Whoever is not in the group can look. A button would only tell them no.
  const known = me !== null && Object.hasOwn(group.members, me);
  return duelBoard({ ...group, ...list, viewer: { me: known ? me : null, host } });
}

const mainOf = (group: DuelGroup, who: string): string => group.same?.[who] ?? who;

/** Everybody under their main account, as their rounds are: whoever gives one up keeps their duels and their crown. */
function underMain(duel: Duel, group: DuelGroup): Duel {
  const calls = Object.entries(duel.calls).map(([who, won]) => [mainOf(group, who), won]);
  const b = duel.b === null ? null : mainOf(group, duel.b);
  return { ...duel, a: mainOf(group, duel.a), b, calls: Object.fromEntries(calls) };
}

export type DuelPressed =
  /** `id`: the duel it made or changed, `null` when it was about the group's rules. */
  { ok: true; id: string | null; board: DuelBoard } | { ok: false; status: 403 | 404 | 409; error: string };

/** So many people pressing on one duel in the same moment is not going to happen. */
const TRIES = 5;

const refuse = (status: 403 | 404 | 409, error: string): DuelPressed => ({ ok: false, status, error });
const no = (why: DuelNo): DuelPressed =>
  refuse(why === 'notHost' || why === 'notYours' ? 403 : 409, DUEL_NO[why]);

/** One press of somebody the caller has checked: signed in, and a member of the group. */
export async function pressDuel(
  store: DuelStore,
  group: DuelGroup,
  viewer: DuelViewer & { me: string },
  press: DuelRequest,
  { now = Date.now, rng = serverRng }: DuelClock = {},
): Promise<DuelPressed> {
  const { host } = viewer;
  const me = mainOf(group, viewer.me);
  const { champs, played = {} } = group;
  for (let go = 0; go < TRIES; go += 1) {
    const kept = await store.read();
    if (kept === null) return refuse(404, DUEL_NOT_HERE);
    const at = now();
    const rows = kept.duels.map((row) => ({
      ...row,
      today: settleDuel(underMain(row.duel, group), at),
    }));
    const duels = rows.map(({ today }) => today);

    if (press.do === 'k') {
      if (!host) return no('notHost');
      await store.setK(press.k);
      return { ok: true, id: null, board: boardOf(group, viewer, { duels, k: press.k, now: at }) };
    }

    const king = duelSeason(duels, at, group.dayOf).king?.who ?? null;
    let answer: DuelAnswer;
    /** The version this one takes the place of. `null`: it is a new duel. */
    let rev: number | null = null;
    if (press.do === 'callout') {
      const { b, card, crown } = press;
      // For the crown the king can be called out even after they have left. Two calls nobody answers, and it is free.
      const there = b === null || Object.hasOwn(group.members, b) || (crown && b === king);
      if (!there) return refuse(404, DUEL_NOT_A_MEMBER);
      if (crown && crownAgainFrom(duels, me, at) !== null) return no('crownWait');
      answer = callOut({ id: crypto.randomUUID(), a: me, b, card, crown, king, now: at });
    } else {
      const row = rows.find(({ duel }) => duel.id === press.id);
      if (row === undefined) return refuse(404, DUEL_GONE);
      if (press.do === 'revenge') answer = revengeFor(row.today, me, { duels, king, now: at });
      else {
        rev = row.rev;
        answer = actDuel(row.today, press, { who: me, host, now: at, rng, k: kept.k, champs, played });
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
      const after = [...duels.filter(({ id }) => id !== duel.id), duel];
      return { ok: true, id: duel.id, board: boardOf(group, viewer, { duels: after, k: kept.k, now: at }) };
    }
    if (wrote !== 'lost') return no(wrote);
  }
  return refuse(409, DUEL_BUSY);
}

/** The same card once more. For the crown again when it was, whoever won still has it, and nobody else is at it. */
function revengeFor(
  lost: Duel,
  me: string,
  { duels, king, now }: { duels: readonly Duel[]; king: string | null; now: number },
): DuelAnswer {
  const b = lost.a === me ? lost.b : lost.a;
  const open = duels.filter((duel) => !duelOver(duel));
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
 * decides it. Says whether something was written. The same game can come again, and from both of them: it counts once.
 */
export async function catchDuelGame(
  store: DuelStore,
  loadWorld: () => Promise<DuelWorld>,
  game: CaughtGame,
  { now = Date.now, rng = serverRng }: DuelClock = {},
): Promise<boolean> {
  const [x, y] = game.sides;
  for (let go = 0; go < TRIES; go += 1) {
    const kept = await store.read();
    const row = kept?.duels.find(({ duel }) => !duelOver(duel) && isBetween(duel, x.who, y.who));
    if (!kept || !row?.duel.b) return false;
    // The duel's own names for the two: somebody may have played on their other account.
    const [a, b] = [row.duel.a, row.duel.b];
    const named = (side: CaughtSide) => ({ ...side, who: personKey(side.who) === personKey(a) ? a : b });
    // Only a duel for the crown can go on after a game, so only then there is something to draw.
    const { champs, played = {} }: DuelWorld = row.duel.crown ? await loadWorld() : { champs: [] };
    const actor = { now: now(), rng, k: kept.k, champs, played };
    const duel = catchDuel(row.duel, { ...game, sides: [named(x), named(y)] }, actor);
    if (duel === null) return false;
    if ((await store.save(duel, row.rev)) === 'written') return true;
  }
  return false;
}
