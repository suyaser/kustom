import type { DuelBoard } from '@customs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDetached } from '@/lib/afterResponse';
import type { DuelStore } from '@/lib/duel/store';
import { duelTable, HOUR, MINUTE, T0 } from '@/lib/testing/duelKit';
import { recordingClient } from '@/lib/testing/recordingClient';
import type { ViewerState } from '@/lib/tonight/viewer';

/**
 * The Rift Duel where the page gets it: `GET /fight/duel`, and `window.__FIGHT.duel` in the page itself. The duels
 * are in memory; who is in the group comes through the real loader.
 */

const GROUP = 'the-group';
const stub = vi.hoisted(() => ({
  store: null as unknown,
  client: null as unknown,
  viewer: null as unknown,
  live: {},
}));

vi.mock('@/lib/duel/supabaseStore', () => ({ supabaseDuelStore: () => stub.store }));
vi.mock('@/lib/supabase', () => ({ getServiceClient: () => stub.client }));
vi.mock('@/lib/viewer', () => ({ currentViewerState: async () => stub.viewer }));
vi.mock('@/lib/groups/requirePageGroup', () => ({
  requirePageGroup: async () => ({ id: GROUP, slug: 'customs', name: 'Customs' }),
}));
vi.mock('@/lib/people/moveWaiting', () => ({ moveWaitingRounds: () => {} }));
vi.mock('@/lib/fight/facts', () => ({
  loadFightFacts: async () => ({ champs: ['Ahri', ['MonkeyKing', 'Wukong']], people: [], rounds: [] }),
}));
vi.mock('@/lib/fight/live', () => ({ loadFightLive: async () => stub.live }));

const state = await import('./route');
const page = await import('../route');

const DISCORD = '123456789012345678';
const member = (puuid: string, name: string | null, more: object = {}) => ({
  group_id: GROUP,
  players: { puuid, display_name: name, game_name: `${puuid} in game`, discord_id: null, ...more },
});
const linked = (puuid: string, isAdmin = false): ViewerState => ({ kind: 'linked', puuid, isAdmin });
const down: DuelStore = { ...duelTable().store, read: () => Promise.reject(new Error('database down')) };

async function asked() {
  const response = await state.GET(new Request('http://localhost/fight/duel'));
  return {
    status: response.status,
    kept: response.headers.get('Cache-Control'),
    body: (await response.json()) as { board: DuelBoard | null },
  };
}

/** The page itself, and the duels in it. */
async function opened() {
  const response = await page.GET(new Request('http://localhost/fight'));
  const [, json = 'null'] = /window\.__FIGHT=(.*)<\/script>/.exec(await response.text()) ?? [];
  return { status: response.status, duel: (JSON.parse(json) as { duel: DuelBoard | null }).duel };
}

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://kustom.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'a-key');
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  stub.viewer = { kind: 'anonymous' };
  stub.live = { me: 'ann', admin: true };
  stub.client = recordingClient({
    group_memberships: [
      member('ann', 'Ann', { discord_id: DISCORD }),
      member('bob', null),
      { ...member('stranger', 'Stranger'), group_id: 'another-group' },
    ],
  }).client;
});
afterEach(() => {
  errors.mockRestore();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('GET /fight/duel', () => {
  it('has everybody in the group by the name the page prints, and only whether they have signed in', async () => {
    const { store, does } = duelTable();
    stub.store = store;
    stub.viewer = linked('ann');
    const id = await does('ann', { do: 'callout', b: 'bob', card: 'classic', crown: false });
    const { status, kept, body } = await asked();
    expect([status, kept]).toEqual([200, 'private, no-store']);
    expect(Object.keys(body.board?.duels ?? {})).toEqual([id]);
    expect(body.board?.people).toMatchObject({
      ann: { name: 'Ann', signedIn: true },
      bob: { name: 'bob in game', signedIn: false },
    });
    expect(Object.keys(body.board?.people ?? {})).toHaveLength(2);
    expect(JSON.stringify(body)).not.toContain(DISCORD);
  });

  it('tells only the members who has signed in: to anybody else everybody has', async () => {
    stub.store = duelTable().store;
    const everybody = { ann: { signedIn: true }, bob: { signedIn: true } };
    for (const viewer of [{ kind: 'anonymous' }, { kind: 'unlinked', claimable: [] }, linked('stranger')]) {
      stub.viewer = viewer;
      expect((await asked()).body.board?.people).toMatchObject(everybody);
    }
    stub.live = { me: null, admin: false };
    expect((await opened()).duel?.people).toMatchObject(everybody);
    stub.live = { me: 'bob', admin: false };
    expect((await opened()).duel?.people).toMatchObject({ ...everybody, bob: { signedIn: false } });
  });

  it('is the board of whoever is signed in, and a host is an admin of the group', async () => {
    stub.store = duelTable().store;
    for (const [viewer, me, host] of [
      [{ kind: 'anonymous' }, null, false],
      [{ kind: 'unlinked', claimable: [] }, null, false],
      [linked('bob'), 'bob', false],
      [linked('ann', true), 'ann', true],
    ] as const) {
      stub.viewer = viewer;
      expect((await asked()).body.board).toMatchObject({ me, host });
    }
  });

  it('is null where there are no duels, and a 503 when they cannot be read', async () => {
    stub.store = { ...duelTable().store, read: async () => null };
    expect(await asked()).toMatchObject({ status: 200, body: { board: null } });
    expect(errors).not.toHaveBeenCalled();
    stub.store = down;
    expect(await asked()).toEqual({
      status: 503,
      kept: 'private, no-store',
      body: { ok: false, error: 'not ready' },
    });
  });
});

/** What is said, and when there is nothing to say, is `lib/duel/tellCup.test.ts`. */
describe('a tournament the clock has moved', () => {
  const PINGED = '100000000000000001';
  const discord = vi.fn<typeof fetch>();
  const titles = () =>
    discord.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).embeds[0].title as string);

  /** Three have signed up, and it starts by itself in an hour. */
  async function signedUp(more: Partial<DuelStore> = {}) {
    const table = duelTable();
    await table.cupOf(['ann', 'bob', 'cat']);
    stub.store = { ...table.store, ...more };
    return table.store;
  }
  /** Somebody looks who is not even signed in, and Discord has what it gets. */
  async function looked() {
    const got = await asked();
    await settleDetached();
    return got;
  }

  beforeEach(() => {
    stub.client = recordingClient({
      group_memberships: [member('ann', 'Ann'), member('bob', 'Bob'), member('cat', 'Cat')],
      groups: [{ id: GROUP, slug: 'customs', name: 'Customs' }],
      players: [{ puuid: 'bob', discord_id: PINGED, display_name: 'Bob', game_name: null }],
      discord_config: [{ group_id: GROUP, webhook_url: 'https://discord.test/api/webhooks/1/secret-token' }],
    }).client;
    discord.mockReset();
    discord.mockImplementation(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', discord);
  });
  afterEach(async () => {
    await settleDetached();
    vi.unstubAllGlobals();
  });

  it('is told by the first page that asks, once, and no page waits for Discord', async () => {
    await signedUp();
    await looked();
    expect(titles()).toEqual(['Ann opens Rift Cup 1']);

    vi.setSystemTime(T0 + HOUR);
    let arrive = (_: Response): void => {};
    discord.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));
    const pages = await Promise.all([asked(), asked(), asked()]);
    for (const { status, body } of pages) {
      expect(status).toBe(200);
      expect(Object.values(body.board?.cups ?? {})).toMatchObject([{ step: 'on' }]);
      expect(JSON.stringify(body)).not.toContain(PINGED);
    }
    await vi.waitFor(() => expect(discord).toHaveBeenCalledTimes(2));
    arrive(new Response(null, { status: 204 }));
    await looked();
    expect(titles()).toEqual(['Ann opens Rift Cup 1', 'Rift Cup 1 has started. 3 players.']);
    expect(JSON.parse(String(discord.mock.calls[1]?.[1]?.body)).allowed_mentions).toEqual({
      parse: [],
      users: [PINGED],
    });
  });

  it('is told by the page itself too, when somebody opens it', async () => {
    await signedUp();
    expect((await opened()).status).toBe(200);
    await settleDetached();
    expect(titles()).toEqual(['Ann opens Rift Cup 1']);
  });

  it('is read once and never written while there is nothing to say', async () => {
    const store = await signedUp();
    await looked();
    const [read, saveCup] = [vi.fn(store.read), vi.fn(store.saveCup)];
    stub.store = { ...store, read, saveCup };
    vi.setSystemTime(T0 + 30 * MINUTE);
    await looked();
    expect(read).toHaveBeenCalledTimes(1);
    expect(saveCup).not.toHaveBeenCalled();
    expect(discord).toHaveBeenCalledTimes(1);
  });

  it('changes nothing about the answer when it cannot be told, and is not told without the mark', async () => {
    await signedUp({ saveCup: () => Promise.reject(new Error('database down')) });
    expect((await looked()).status).toBe(200);
    expect(discord).not.toHaveBeenCalled();
    expect(errors).toHaveBeenCalledWith('after-response task failed', 'database down');

    await signedUp();
    discord.mockImplementation(() => Promise.reject(new TypeError('fetch failed')));
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'], now: T0 });
    expect((await looked()).status).toBe(200);
    expect((await looked()).status).toBe(200);
    // Once, and once more by the webhook itself (`lib/discord/webhook.ts`).
    expect(discord).toHaveBeenCalledTimes(2);
  });
});

describe('GET /fight', () => {
  it('has the same board in it, for the same person', async () => {
    stub.store = duelTable().store;
    stub.viewer = linked('ann', true);
    const { status, duel } = await opened();
    expect(status).toBe(200);
    expect(duel).toEqual((await asked()).body.board);
    expect(duel).toMatchObject({ me: 'ann', host: true });
  });

  it('is still the page when the duels cannot be read', async () => {
    stub.store = down;
    expect(await opened()).toEqual({ status: 200, duel: null });
    expect(errors).toHaveBeenCalledWith('fight: reading the duels failed', expect.any(Error));
    // Not the members either.
    stub.store = duelTable().store;
    stub.client = null;
    expect(await opened()).toEqual({ status: 200, duel: null });
  });
});
