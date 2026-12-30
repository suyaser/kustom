import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuelStore } from '@/lib/duel/store';
import { DUEL_GROUP, duelTable, MINUTE, T0 } from '@/lib/testing/duelKit';
import { eogBody } from '@/lib/testing/fixtures';
import { recordingClient } from '@/lib/testing/recordingClient';

/**
 * The Rift Duel's part of the eog route: the game of two people with a duel open decides it, once, and nothing about
 * duels can fail the post or cost a round of ten anything. Everything else around the route is stubbed, as in
 * `route.cache.test.ts`.
 */

const stub = vi.hoisted(() => ({
  ingest: {},
  store: null as unknown,
  client: null as unknown,
  bumps: [] as string[],
  told: [] as string[],
}));

vi.mock('@/lib/cache/tags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache/tags')>()),
  invalidateGroup: () => {},
}));
vi.mock('@/lib/duel/supabaseStore', () => ({ supabaseDuelStore: () => stub.store }));
// What the channel gets to read is `lib/duel/tellCup.test.ts`. Here it is whether it is asked for at all.
vi.mock('@/lib/duel/tellCup', () => ({ tellCupsOf: (groupId: string) => stub.told.push(groupId) }));
// Who is in the group. Only a tournament needs to know, for whoever the clock has put into the next match.
vi.mock('@/lib/supabase', () => ({ getServiceClient: () => stub.client }));
vi.mock('@/lib/fight/facts', () => ({
  loadFightFacts: async () => ({ champs: ['Ahri', 'Zed'], people: [], rounds: [] }),
}));
vi.mock('@/lib/companionRoute', () => ({
  withCompanionAuth:
    (
      schema: { parse: (value: unknown) => unknown },
      handle: (input: unknown, context: unknown) => Promise<Response>,
    ) =>
    async (request: Request) =>
      handle(schema.parse(await request.json()), {
        client: {
          rpc: async (_: string, { p_kind }: { p_kind: string }) => {
            stub.bumps.push(p_kind);
            return { data: 1, error: null };
          },
        },
        identity: { puuid: 'ann', playerId: 'player-ann', groupId: DUEL_GROUP },
        request,
      }),
}));
vi.mock('@/lib/ingest/game', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ingest/game')>()),
  ingestEogGame: async () => stub.ingest,
}));
vi.mock('@/lib/ingest/rating', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ingest/rating')>()),
  rateStoredGame: async () => ({ rated: false, reason: 'participant-count', claimed: 0 }),
}));
vi.mock('@/lib/ingest/discord', () => ({}));
vi.mock('@/lib/ingest/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ingest/hooks')>()),
  emitGameFinished: async () => {},
}));
vi.mock('@/lib/lobbyState', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/lobbyState')>()),
  moveLobbyLogged: async () => false,
  sweepIdleLobbies: async () => {},
}));
vi.mock('@/lib/mode/record', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mode/record')>()),
  applyModeRecord: async () => false,
}));
vi.mock('@/lib/ai/afterIngest', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/afterIngest')>()),
  scheduleGameLine: () => {},
}));

const { POST } = await import('./route');

const GAME = '00000000-0000-4000-8000-0000000000c1';
/** What the ingest says about the game. `created: false`: it was there already, and nothing new came with this post. */
const stored = ({ created = true, foreignDuplicate = false } = {}) => ({
  outcome: 'stored',
  gameId: GAME,
  lobbyId: null,
  groupId: DUEL_GROUP,
  created,
  wrote: created,
  foreignDuplicate,
  participants: 2,
  staleLobby: null,
  modeRecord: {},
});

/** The block of these people. Of two, the first one had first blood. */
async function post(puuids: readonly string[] = ['ann', 'bob']) {
  const two = puuids.length === 2;
  const startedAt = new Date(T0 + MINUTE).toISOString();
  const body = eogBody({ gameId: 7_000_001, puuids, startedAt, durationS: 400 });
  const participants = (body.participants as object[]).map((one, n) =>
    two ? { ...one, side: n === 0 ? 100 : 200, championId: null, win: n === 0, cs: 40 } : one,
  );
  const teams = puuids.map((puuid, n) => ({
    players: [{ puuid, stats: { firstBloodKill: n === 0 ? 1 : 0, firstTowerKill: 0, turretsLost: 0 } }],
  }));
  const response = await POST(
    new Request('http://localhost/api/companion/game', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, participants, raw: { gameId: 7_000_001, teams } }),
    }),
  );
  return { status: response.status, body: await response.json() };
}
/** What the open pages heard since the last time somebody asked. */
const heard = () => stub.bumps.splice(0);

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 + 10 * MINUTE });
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  stub.ingest = stored();
  stub.client = recordingClient({ group_memberships: [] }).client;
  heard();
  stub.told.length = 0;
});
afterEach(() => {
  errors.mockRestore();
  vi.useRealTimers();
});

describe('POST /api/companion/game: a game of two', () => {
  it('decides the duel the two have open, once, however often it is posted', async () => {
    const { store, onPoster, view, board } = duelTable();
    stub.store = store;
    const id = await onPoster('ann', 'bob');
    expect(await post()).toMatchObject({ status: 200, body: { ok: true, created: true, gameId: GAME } });
    expect(await view(id)).toMatchObject({ step: 'done', won: 'a' });
    expect((await view(id)).games).toMatchObject([{ way: 'blood', by: 'app', seconds: 400 }]);
    // One word for the whole post, and the page reads the duels again on that one too.
    expect(heard()).toEqual(['game']);

    stub.ingest = stored({ created: false });
    expect((await post()).status).toBe(200);
    expect(heard()).toEqual([]);
    expect((await board(null)).news).toEqual([id]);
    expect(stub.told).toEqual([]);
  });

  it('decides the match of a tournament just like that, and Discord hears who is up next', async () => {
    const { store, cupOn, lockMatch, playMatch, match, view, wait } = duelTable();
    stub.store = store;
    // Ann meets Dan, and Bob meets Cat.
    const cup = await cupOn(['ann', 'bob', 'cat', 'dan']);
    await playMatch(cup, 2, 'bob');
    const id = await lockMatch(cup, 1);
    wait(MINUTE);
    vi.setSystemTime(T0 + 20 * MINUTE);
    expect(await post(['dan', 'ann'])).toMatchObject({ status: 200, body: { ok: true, gameId: GAME } });
    expect(await view(id)).toMatchObject({ step: 'done', won: 'b', games: [{ way: 'blood', by: 'app' }] });
    expect((await match(cup, 3)).who).toEqual({ a: 'dan', b: 'bob' });
    expect([heard(), stub.told]).toEqual([['game'], [DUEL_GROUP]]);

    // The PC app of the other one posts the same game.
    stub.ingest = stored({ created: false });
    expect((await post(['dan', 'ann'])).status).toBe(200);
    expect([heard(), stub.told]).toEqual([[], [DUEL_GROUP]]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('never fails because of a tournament', async () => {
    const { store, cupOn, lockMatch, view } = duelTable();
    const cup = await cupOn(['ann', 'bob', 'cat', 'dan']);
    const id = await lockMatch(cup, 1);
    stub.store = { ...store, saveCup: () => Promise.reject(new Error('database down')) } satisfies DuelStore;
    expect(await post(['dan', 'ann'])).toMatchObject({ status: 200, body: { ok: true, created: true } });
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(GAME), expect.any(Error));
    expect(heard()).toEqual(['game']);
    // The next post of the same game finds it as it was.
    stub.store = store;
    stub.ingest = stored({ created: false });
    await post(['dan', 'ann']);
    expect(heard()).toEqual(['duel']);
    expect((await view(id)).won).toBe('b');
  });

  it('decides it with a later post when the first one could not read the duels', async () => {
    const { store, onPoster, view } = duelTable();
    const id = await onPoster('ann', 'bob');
    const down: DuelStore = { ...store, read: () => Promise.reject(new Error('database down')) };
    stub.store = down;
    const without = await post();
    expect(without.status).toBe(200);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(GAME), expect.any(Error));
    heard();

    stub.store = store;
    stub.ingest = stored({ created: false });
    expect(await post()).toEqual({ status: 200, body: { ...without.body, created: false } });
    expect(heard()).toEqual(['duel']);
    expect((await view(id)).won).toBe('a');
  });

  it('is like any other game when the two have no duel open', async () => {
    stub.store = duelTable().store;
    expect((await post()).status).toBe(200);
    expect(heard()).toEqual(['game']);
    expect(errors).not.toHaveBeenCalled();
  });

  it('is not asked about for a round of ten, nor for another group’s game', async () => {
    const read = vi.fn(async () => null);
    stub.store = { ...duelTable().store, read };
    const ten = ['ann', ...Array.from({ length: 9 }, (_, n) => `p${n}`)];
    expect((await post(ten)).status).toBe(200);
    stub.ingest = stored({ created: false, foreignDuplicate: true });
    expect((await post()).status).toBe(200);
    expect(read).not.toHaveBeenCalled();
    // And a game of two is.
    stub.ingest = stored();
    await post();
    expect(read).toHaveBeenCalledTimes(1);
  });
});
