import type { CaughtGame, CaughtSide, Duel, DuelView } from '@customs/core';
import { duelRequestSchema } from '@customs/db/schemas';
import { memoryDuelStore } from '../duel/memoryStore';
import { type DuelGroup, duelBoardFor, pressDuel } from '../duel/service';
import type { DuelStore } from '../duel/store';

/** Rift Duels for the tests: a small group, and a clock that only moves when a test moves it. */

export const DUEL_GROUP = '00000000-0000-4000-8000-00000000000a';
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const T0 = Date.parse('2026-12-10T18:00:00Z');

/** Ann, Bob and Cat fight, Dan has never signed in here, and Hana is a host. */
export const DUELLISTS: DuelGroup = {
  champs: Array.from({ length: 40 }, (_, n) => `C${n}`),
  played: {},
  members: Object.fromEntries(
    ['ann', 'bob', 'cat', 'dan', 'hana'].map((who) => [who, { name: who, signedIn: who !== 'dan' }]),
  ),
  dayOf: (at) => new Date(at - 4 * HOUR).toISOString().slice(0, 10),
};

/** A body as the page sends it, through the schema of the route. */
export const press = (body: object) => duelRequestSchema.parse({ groupId: DUEL_GROUP, ...body });

export function duelTable({
  store = memoryDuelStore(),
  group = DUELLISTS,
}: {
  store?: DuelStore;
  group?: DuelGroup;
} = {}) {
  let now = T0;
  const clock = { now: () => now, rng: () => 0 };
  const as = (me: string) => ({ me, host: me === 'hana' });

  const presses = (me: string, body: object) => pressDuel(store, group, as(me), press(body), clock);
  /** What somebody who was told no gets to read, and the status it comes with. */
  const refused = async (me: string, body: object) => {
    const got = await presses(me, body);
    return got.ok ? 'fine' : { status: got.status, error: got.error };
  };
  /** A press that has to count. Answers the duel's id. */
  const does = async (me: string, body: object): Promise<string> => {
    const got = await presses(me, body);
    if (!got.ok) throw new Error(`${me}: ${got.error}`);
    return got.id ?? '';
  };
  const board = async (me: string | null) => {
    const seen = await duelBoardFor(store, group, me === null ? { me, host: false } : as(me), clock);
    if (seen === null) throw new Error('there are no duels here');
    return seen;
  };
  const view = async (id: string, me: string | null = null): Promise<DuelView> => {
    const seen = (await board(me)).duels[id];
    if (seen === undefined) throw new Error(`${me} does not see ${id}`);
    return seen;
  };
  const wait = (ms: number) => {
    now += ms;
  };
  /** Called and accepted, and both on the poster: `a` plays C1 and `b` plays C2, or the next two that are left. */
  const onPoster = async (a: string, b: string, more: object = {}): Promise<string> => {
    const id = await does(a, { do: 'callout', b, card: 'classic', crown: false, ...more });
    await does(b, { do: 'accept', id });
    await does(a, { do: 'lock', id, champ: 'C1' });
    await does(b, { do: 'lock', id, champ: 'C2' });
    return id;
  };
  /** A whole duel: `loser` calls, loses and says so. */
  const fight = async (loser: string, winner: string, more: object = {}): Promise<string> => {
    const id = await onPoster(loser, winner, more);
    await does(loser, { do: 'say', id, won: 'b', way: 'blood' });
    wait(MINUTE);
    return id;
  };
  return { store, clock, now: () => now, wait, presses, refused, does, board, view, onPoster, fight };
}

/** Every duel as it is kept, for what no page shows. */
export const keptIn = async (store: DuelStore): Promise<Duel[]> =>
  ((await store.read())?.duels ?? []).map(({ duel }) => duel);

/** The game of two people as the PC app caught it: the first one had first blood and stayed. */
export function caught(
  [x, y]: readonly [string, string],
  startedAt: number,
  more: Partial<Omit<CaughtGame, 'sides'>> & { sides?: [Partial<CaughtSide>, Partial<CaughtSide>] } = {},
): CaughtGame {
  const { sides = [{}, {}], ...rest } = more;
  const nothing = { champ: null, firstBlood: false, tower: false, cs: 40 };
  return {
    id: 'game-1',
    startedAt,
    endedAt: startedAt + 400_000,
    seconds: 400,
    ...rest,
    sides: [
      { who: x, ...nothing, won: true, firstBlood: true, ...sides[0] },
      { who: y, ...nothing, won: false, ...sides[1] },
    ],
  };
}
