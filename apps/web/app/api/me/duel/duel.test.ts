import { DUEL_NO } from '@customs/core';
import { duelResponseSchema, type GroupRole } from '@customs/db/schemas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDetached } from '@/lib/afterResponse';
import { memoryDuelStore } from '@/lib/duel/memoryStore';
import type { DuelStore } from '@/lib/duel/store';
import { DUEL_NOT_LINKED, NOT_IN_THIS_GROUP } from '@/lib/me/copy';
import type { MeAuthResult } from '@/lib/me/identity';
import type { ServiceClient } from '@/lib/supabase';
import { DUEL_GROUP, DUELLISTS, keptIn } from '@/lib/testing/duelKit';
import { recordingClient } from '@/lib/testing/recordingClient';
import { duelRoute } from './handler';

/**
 * `POST /api/me/duel`, end to end through the real schemas and the real rules, with the session, the membership and
 * the tables faked. What a press does is `lib/duel/service.test.ts`; here it is who may press at all, and what the
 * open pages hear about it.
 */

const CALL = { do: 'callout', b: 'bob', card: 'classic', crown: false };
const HOOK = 'https://discord.test/api/webhooks/1/secret-token';
const BOBS_ID = '200000000000000002';

const noDiscord = async (): Promise<Response> => {
  throw new Error('no test reaches the real Discord');
};

/** The route as somebody is signed in to it. `null`: signed in, and nobody of the list yet. */
function as(
  who: string | null,
  {
    store = memoryDuelStore(),
    role = 'member',
    auth,
    discord,
  }: { store?: DuelStore; role?: GroupRole | null; auth?: MeAuthResult; discord?: typeof fetch } = {},
) {
  const bumps: string[] = [];
  const client = {
    // The group has a channel only when a test brings a Discord along.
    ...(recordingClient({
      groups: [{ id: DUEL_GROUP, slug: 'customs', name: 'Customs' }],
      players: [{ puuid: 'bob', discord_id: BOBS_ID, display_name: 'bob', game_name: null }],
      discord_config: discord === undefined ? [] : [{ group_id: DUEL_GROUP, webhook_url: HOOK }],
    }).client as object),
    rpc: async (name: string, { p_group, p_kind }: { p_group: string; p_kind: string }) => {
      bumps.push(`${name}(${p_group},${p_kind})`);
      return { data: 1, error: null };
    },
  } as unknown as ServiceClient;
  const player = who === null ? null : { playerId: `player-${who}`, puuid: who };
  const route = duelRoute({
    getClient: () => client,
    authorize: async () => auth ?? { ok: true, me: { userId: 'user-1', discordId: 'discord-1', player } },
    groupRole: () => async () => role,
    store: () => store,
    group: async () => DUELLISTS,
    tell: { fetchImpl: discord ?? noDiscord, sleep: async () => {} },
  });
  const press = async (body: object) => {
    const response = await route(
      new Request('http://localhost/api/me/duel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ groupId: DUEL_GROUP, ...body }),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { press, bumps, store };
}
const DUEL_MOVED = `bump_group_live(${DUEL_GROUP},duel)`;

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(async () => {
  await settleDetached();
  vi.restoreAllMocks();
});

describe('POST /api/me/duel', () => {
  it('answers with the duel and the board, and tells the open pages once', async () => {
    const { press, bumps, store } = as('ann');
    const { status, body } = await press(CALL);
    expect(status).toBe(200);
    const { id, board } = duelResponseSchema.parse(body);
    expect(board).toMatchObject({ me: 'ann', host: false, open: [id] });
    expect(bumps).toEqual([DUEL_MOVED]);
    expect((await keptIn(store)).map((duel) => duel.id)).toEqual([id]);
  });

  it('is pressed by the session, whoever the body says it is', async () => {
    const { store } = as('ann');
    const { press } = as('ann', { store });
    await press({ ...CALL, a: 'cat', me: 'cat', who: 'cat', puuid: 'cat', host: true });
    const [duel] = await keptIn(store);
    expect([duel?.a, duel?.b]).toEqual(['ann', 'bob']);
    // Cat cannot say yes for Bob either.
    const cat = as('cat', { store });
    const taken = await cat.press({ do: 'accept', id: duel?.id, me: 'bob', puuid: 'bob' });
    expect(taken).toEqual({ status: 409, body: { ok: false, error: DUEL_NO.notNow } });
    expect(cat.bumps).toEqual([]);
    expect((await as('bob', { store }).press({ do: 'accept', id: duel?.id })).status).toBe(200);
  });

  it('knows a host by their role in this group', async () => {
    const k = { do: 'k', k: 48, host: true };
    const store = memoryDuelStore();
    expect(await as('cat', { store }).press(k)).toEqual({
      status: 403,
      body: { ok: false, error: DUEL_NO.notHost },
    });
    for (const role of ['admin', 'owner'] as const) {
      const { press, bumps } = as('hana', { store, role });
      expect(await press(k)).toMatchObject({ status: 200, body: { id: null, board: { host: true, k: 48 } } });
      expect(bumps).toEqual([DUEL_MOVED]);
    }
  });

  it('does not even look for somebody who is not signed in, not on the list, or not in the group', async () => {
    const read = vi.fn(async () => null);
    const store = { ...memoryDuelStore(), read };
    const auth: MeAuthResult = { ok: false, status: 401, error: 'sign in required' };
    const nobody = [as('ann', { store, auth }), as(null, { store }), as('ann', { store, role: null })];
    const got = await Promise.all(nobody.map(({ press }) => press(CALL)));
    expect(got.map(({ status, body }) => [status, body.error])).toEqual([
      [401, 'sign in required'],
      [403, DUEL_NOT_LINKED],
      [403, NOT_IN_THIS_GROUP],
    ]);
    expect(read).not.toHaveBeenCalled();
    expect(nobody.flatMap(({ bumps }) => bumps)).toEqual([]);
  });

  it('takes nothing that is not one of the presses', async () => {
    const { press, store } = as('hana', { role: 'owner' });
    for (const body of [
      {},
      { ...CALL, groupId: undefined },
      { ...CALL, card: 'poker' },
      { do: 'k', k: 100 },
      { do: 'accept' },
      { do: 'accept', id: 'duel-1' },
    ]) {
      expect((await press(body)).status).toBe(400);
    }
    expect(await store.read()).toEqual({ duels: [], cups: [], k: 32 });
  });

  it('never sends the champion the other one locked', async () => {
    const store = memoryDuelStore();
    const ann = as('ann', { store });
    const bob = as('bob', { store });
    const { id } = (await ann.press(CALL)).body;
    await bob.press({ do: 'accept', id });
    await ann.press({ do: 'lock', id, champ: 'C17' });
    const { status, body } = await bob.press({ do: 'lock', id, champ: 'nobody' });
    expect(status).toBe(409);
    expect(JSON.stringify(body)).not.toContain('C17');
    const cat = await as('cat', { store }).press({ do: 'call', id, won: 'a' });
    expect(cat.body.board.duels[id].locked).toEqual({ a: true, b: false });
    expect(JSON.stringify(cat.body)).not.toContain('C17');
  });

  it('a write that lands and then fails is still told', async () => {
    const real = memoryDuelStore();
    const add: DuelStore['add'] = async (duel) => {
      await real.add(duel);
      throw new Error('socket closed after the insert');
    };
    const { press, bumps } = as('ann', { store: { ...real, add } });
    expect((await press(CALL)).status).toBe(500);
    expect(await keptIn(real)).toHaveLength(1);
    expect(bumps).toEqual([DUEL_MOVED]);
  });
});

/** What the message says, and when there is none, is `lib/duel/tell.test.ts`. */
describe('a call-out in the Discord channel of the group', () => {
  it('goes out after the answer and the live signal, and who pressed never sees whom it pings', async () => {
    let arrive = (_: Response): void => {};
    const discord = vi.fn<typeof fetch>(() => new Promise((resolve) => (arrive = resolve)));
    const { press, bumps } = as('ann', { discord });
    // Discord takes its time. The answer is here all the same, and the open pages know.
    const { status, body } = await press(CALL);
    expect(status).toBe(200);
    expect(bumps).toEqual([DUEL_MOVED]);
    await vi.waitFor(() => expect(discord).toHaveBeenCalledTimes(1));
    arrive(new Response(null, { status: 204 }));
    await settleDetached();

    const [url, init] = discord.mock.calls[0] ?? [];
    expect(url).toBe(HOOK);
    expect(JSON.parse(String(init?.body))).toMatchObject({
      content: `<@${BOBS_ID}>, you have been called out.`,
      allowed_mentions: { parse: [], users: [BOBS_ID] },
      embeds: [{ title: 'ann calls out bob' }],
    });
    // The request came from this computer, and a link to it would lead nobody anywhere.
    expect(String(init?.body)).not.toContain('localhost');
    for (const secret of [BOBS_ID, 'secret-token']) expect(JSON.stringify(body)).not.toContain(secret);
    // It writes nothing, so nobody has to read anything again.
    expect(bumps).toEqual([DUEL_MOVED]);
  });

  it('changes nothing about the answer when Discord is down', async () => {
    const discord = vi.fn<typeof fetch>(noDiscord);
    const { press, bumps, store } = as('ann', { discord });
    const { status, body } = await press(CALL);
    await settleDetached();
    expect(discord).toHaveBeenCalledTimes(2);
    expect(status).toBe(200);
    expect(duelResponseSchema.parse(body).id).toBe((await keptIn(store))[0]?.id);
    expect(bumps).toEqual([DUEL_MOVED]);
    expect(JSON.stringify(errors.mock.calls)).not.toMatch(new RegExp(`${BOBS_ID}|secret-token`));
  });

  it('says nothing about a press that did not count, or that is no call-out', async () => {
    const discord = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    const store = memoryDuelStore();
    const [ann, bob] = [as('ann', { store, discord }), as('bob', { store, discord })];
    expect((await ann.press({ ...CALL, b: 'ann' })).status).toBe(409);
    const { id } = (await ann.press(CALL)).body;
    expect((await ann.press(CALL)).status).toBe(409);
    expect((await bob.press({ do: 'accept', id })).status).toBe(200);
    expect((await ann.press({ do: 'lock', id, champ: 'C1' })).status).toBe(200);
    await settleDetached();
    expect(discord).toHaveBeenCalledTimes(1);
  });
});

/** What the messages say, and that each comes once, is `lib/duel/tellCup.test.ts`. */
describe('a tournament in the Discord channel of the group', () => {
  const RULES = { lives: 1, card: 'classic', games: 'short', order: 'hand', minutes: 30 };
  const opening = () => ({ do: 'cup', ...RULES, until: Date.now() + 3_600_000 });
  const posted = (discord: ReturnType<typeof vi.fn<typeof fetch>>) =>
    discord.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

  it('hears that it is open and that it has started, after the answer, and who pressed sees no ids', async () => {
    let arrive = (_: Response): void => {};
    const discord = vi.fn<typeof fetch>(() => new Promise((resolve) => (arrive = resolve)));
    const store = memoryDuelStore();
    const [ann, bob, cat] = ['ann', 'bob', 'cat'].map((who) => as(who, { store, discord }));
    // Discord takes its time. The answer is here all the same, and the open pages know.
    const { status, body } = (await ann?.press(opening())) ?? {};
    expect(status).toBe(200);
    const { id } = duelResponseSchema.parse(body);
    expect(ann?.bumps).toEqual([DUEL_MOVED]);
    await vi.waitFor(() => expect(discord).toHaveBeenCalledTimes(1));
    arrive(new Response(null, { status: 204 }));

    for (const one of [bob, cat]) expect((await one?.press({ do: 'join', id }))?.status).toBe(200);
    await settleDetached();
    expect(discord).toHaveBeenCalledTimes(1);
    const started = await ann?.press({ do: 'start', id });
    await vi.waitFor(() => expect(discord).toHaveBeenCalledTimes(2));
    arrive(new Response(null, { status: 204 }));
    await settleDetached();

    expect(posted(discord).map(({ embeds: [embed] }) => embed.title)).toEqual([
      'ann opens Rift Cup 1',
      'Rift Cup 1 has started. 3 players.',
    ]);
    expect(posted(discord)[0].allowed_mentions).toEqual({ parse: [] });
    expect(posted(discord)[1].allowed_mentions).toEqual({ parse: [], users: [BOBS_ID] });
    for (const secret of [BOBS_ID, 'secret-token'])
      expect(JSON.stringify(started?.body)).not.toContain(secret);
    // What it writes is no news for a page.
    expect(ann?.bumps).toEqual([DUEL_MOVED, DUEL_MOVED]);
  });

  it('hears nothing about a press that did not count, and nobody reads the duels again for one that says nothing', async () => {
    const discord = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    const real = memoryDuelStore();
    const read = vi.fn(real.read);
    const store = { ...real, read };
    const [ann, bob] = [as('ann', { store, discord }), as('bob', { store, discord })];
    const { id } = (await ann.press(opening())).body;
    await settleDetached();
    expect((await bob.press(opening())).status).toBe(409);
    expect((await ann.press({ do: 'join', id })).status).toBe(409);
    read.mockClear();
    expect((await bob.press({ do: 'join', id })).status).toBe(200);
    await settleDetached();
    expect(read).toHaveBeenCalledTimes(1);
    expect(discord).toHaveBeenCalledTimes(1);
  });

  it('changes nothing about the answer when Discord is down', async () => {
    const discord = vi.fn<typeof fetch>(noDiscord);
    const { press, store } = as('ann', { discord });
    const { status, body } = await press(opening());
    await settleDetached();
    expect(status).toBe(200);
    expect(discord).toHaveBeenCalledTimes(2);
    expect((await store.read())?.cups.map(({ cup }) => [cup.id, cup.told])).toEqual([[body.id, ['open']]]);
    expect(JSON.stringify(errors.mock.calls)).not.toContain('secret-token');
  });
});
