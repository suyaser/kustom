import { readFileSync } from 'node:fs';
import type { Duel, DuelBoard } from '@customs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDetached } from '../afterResponse';
import { ACCENT_COLOR } from '../discord/embeds';
import { resetWebhookWarning } from '../discord/webhook';
import { DUEL_GROUP, DUELLISTS, duelTable, HOUR, MINUTE, press, T0 } from '../testing/duelKit';
import { recordingClient } from '../testing/recordingClient';
import type { DuelGroup } from './service';
import {
  AGAIN_MS,
  CARD_WORDS,
  type CallOut,
  type CallOutWords,
  callOutPost,
  isTold,
  MOST_AN_HOUR,
  tellCallOut,
} from './tell';

const SITE = 'https://kustom.example';
const HOOK = 'https://discord.test/api/webhooks/1/secret-token';
const BOBS_ID = '200000000000000002';

const WORDS: CallOutWords = {
  group: { slug: 'customs', name: 'Customs' },
  origin: SITE,
  caller: 'Ann',
  called: 'Bob',
  discordId: BOBS_ID,
};
const CALL: CallOut = { id: 'duel-1', a: 'ann', b: 'bob', card: 'classic', crown: false, revenge: null };
const postOf = (call: Partial<CallOut> = {}, words: Partial<CallOutWords> = {}) =>
  callOutPost({ ...CALL, ...call }, { ...WORDS, ...words });

describe('the message', () => {
  it('says who calls whom, what is played and for how long, and leads to the duel', () => {
    expect(postOf()).toEqual({
      username: 'Kustom',
      avatar_url: `${SITE}/og/kustom/avatar?v=2`,
      content: `<@${BOBS_ID}>, you have been called out.`,
      allowed_mentions: { parse: [], users: [BOBS_ID] },
      embeds: [
        {
          color: ACCENT_COLOR,
          author: { name: 'Customs', url: `${SITE}/g/customs` },
          title: 'Ann calls out Bob',
          url: `${SITE}/g/customs#duel/duel-1`,
          description: 'Classic. Play what you want. 48 hours to answer.',
        },
      ],
    });
  });

  it('for the crown', () => {
    const [embed] = postOf({ crown: true, card: 'mirror' }).embeds;
    expect(embed?.title).toBe('Ann calls out Bob');
    expect(embed?.description).toBe(
      'Mirror. Both play the same champion. The site draws it. For the crown, best of three. 48 hours to answer.',
    );
  });

  it('as a revenge', () => {
    const post = postOf({ revenge: 'duel-0' });
    expect(post.embeds[0]?.title).toBe('Ann wants revenge on Bob');
    expect(post.content).toBe(`<@${BOBS_ID}>, you have been called out.`);
  });

  it('to anybody, and then nobody is pinged', () => {
    const post = postOf({ b: null }, { called: null, discordId: null });
    expect(post.embeds[0]).toMatchObject({
      title: 'Ann calls out anybody',
      description: 'Classic. Play what you want. The first one who takes it plays.',
    });
    expect(post).not.toHaveProperty('content');
    expect(post.allowed_mentions).toEqual({ parse: [] });
  });

  it('has the cards in the words of the page', () => {
    const page = readFileSync(new URL('../../../fight/duel/words.ts', import.meta.url), 'utf8');
    const cards = page.matchAll(/^ {2}(\w+): \{ name: (['"])(.+)\2, rule: (['"])(.+)\4 \},$/gm);
    expect(Object.fromEntries([...cards].map(([, id, , name, , rule]) => [id, `${name}. ${rule}`]))).toEqual(
      CARD_WORDS,
    );
  });

  it('calls somebody without a Discord id by name, and nobody hears it', () => {
    const post = postOf({}, { discordId: null });
    expect(post.content).toBe('Bob, you have been called out.');
    expect(post.allowed_mentions).toEqual({ parse: [] });
  });

  it('takes no name for a ping, a link or bold letters', () => {
    const called = '@everyone <@&123> *B*';
    const post = postOf({}, { caller: '[Ann](https://x.example)', called, discordId: null });
    expect(post.content).toBe('@\u200beveryone \\<@\u200b&123\\> \\*B\\*, you have been called out.');
    expect(post.allowed_mentions).toEqual({ parse: [] });
    expect(post.embeds[0]?.title).toBe(
      '\\[Ann\\]\\(https://x.example\\) calls out @everyone \\<@&123\\> \\*B\\*',
    );
    // With an id the name is not in the part that can ping at all.
    expect(postOf({}, { called }).content).toBe(`<@${BOBS_ID}>, you have been called out.`);
  });

  it('has no link that only works on one computer, and none when the group cannot be read', () => {
    for (const words of [{ origin: 'http://localhost:3000' }, { origin: null }, { group: null }]) {
      const post = postOf({}, words);
      expect(post.embeds[0]).toMatchObject({ title: 'Ann calls out Bob' });
      expect(JSON.stringify(post.embeds)).not.toContain('http');
    }
  });
});

describe('what is not posted', () => {
  const called = (id: string, minutes: number, more: Partial<Duel> = {}): Duel => {
    const at = T0 + minutes * MINUTE;
    const plain = { a: 'ann', b: 'bob', card: 'classic', crown: false, rounds: [], calls: {} } as const;
    return { ...plain, id, at, rounds: [], step: { name: 'called', since: at }, ...more };
  };
  const toldOf = (duels: Duel[], same?: DuelGroup['same']) =>
    duels.map(({ id }) => id).filter((id) => isTold(duels, id, same));

  it('the same two within half an hour, whoever calls', () => {
    const duels = [
      called('first', 0),
      called('taken back and sent again', 1),
      called('the other way round', 29, { a: 'bob', b: 'ann' }),
      called('somebody else', 29, { b: 'cat' }),
      // Half an hour after the message, and not after the calls nobody heard of.
      called('later', AGAIN_MS / MINUTE),
    ];
    expect(toldOf(duels)).toEqual(['first', 'somebody else', 'later']);
    // The order they are kept in says nothing.
    expect(toldOf(duels.toReversed())).toEqual(['later', 'somebody else', 'first']);
  });

  it('the same call to anybody, unless somebody took the one before', () => {
    const open = { b: null };
    expect(toldOf([called('first', 0, open), called('again', 5, open)])).toEqual(['first']);
    expect(toldOf([called('taken', 0), called('next', 20, open)])).toEqual(['taken', 'next']);
  });

  it('more than five an hour from one person', () => {
    const duels = Array.from({ length: 12 }, (_, n) => called(`${n}`, n * 6, { b: `b${n}` }));
    const others = called('of somebody else', 31, { a: 'cat', b: 'b2' });
    expect(MOST_AN_HOUR).toBe(5);
    // Every six minutes: the first five, and from the full hour on again, one for each that is an hour old.
    expect(toldOf([...duels, others])).toEqual(['0', '1', '2', '3', '4', '10', '11', 'of somebody else']);
  });

  it('knows somebody with two accounts as one person', () => {
    const duels = [called('first', 0, { b: 'old-bob' }), called('again', 5)];
    expect(toldOf(duels)).toEqual(['first', 'again']);
    expect(toldOf(duels, { 'old-bob': 'bob' })).toEqual(['first']);
  });

  it("a match of a tournament, which is nobody's call-out and in the way of none", () => {
    const cup = { id: 'cup-1', no: 1, needs: 1, ms: 30 * MINUTE, k: 32 };
    const matches = Array.from({ length: 6 }, (_, n) => called(`match ${n}`, n, { cup }));
    expect(toldOf([...matches, called('called out', 7)])).toEqual(['called out']);
  });

  it('a duel that is not there', () => {
    expect(isTold([], 'nothing')).toBe(false);
  });
});

describe('from a press to the channel', () => {
  const PLAYERS: Record<string, string | null>[] = [
    { puuid: 'ann', discord_id: '100000000000000001', display_name: 'ann', game_name: null },
    { puuid: 'bob', discord_id: BOBS_ID, display_name: 'bob', game_name: null },
    { puuid: 'dan', discord_id: null, display_name: 'dan', game_name: null },
    { puuid: 'gone', discord_id: '300000000000000003', display_name: null, game_name: 'Gone King' },
  ];
  const callout = (b: string | null, more: object = {}) =>
    press({ do: 'callout', b, card: 'classic', crown: false, ...more });

  /** A table with a channel behind it. `press` answers what was posted, once Discord has it. */
  function channel({
    group = DUELLISTS,
    players = PLAYERS,
    hook = HOOK as string | null,
    answers = async () => new Response(null, { status: 204 }),
  } = {}) {
    const table = duelTable({ group });
    const { client, recording } = recordingClient({
      groups: [{ id: DUEL_GROUP, slug: 'customs', name: 'Customs' }],
      discord_config: hook === null ? [] : [{ group_id: DUEL_GROUP, webhook_url: hook }],
      players,
    });
    const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => answers());
    const place = { client, groupId: DUEL_GROUP, store: table.store, group, origin: SITE };
    const posts = () => fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    const tell = async (who: string, body: ReturnType<typeof press>) => {
      const pressed = await table.presses(who, body);
      if (!pressed.ok) throw new Error(pressed.error);
      const before = fetchImpl.mock.calls.length;
      tellCallOut(body, pressed, place, { fetchImpl, sleep: async () => {} });
      await settleDetached();
      return { id: pressed.id ?? '', board: pressed.board as DuelBoard, posted: posts().slice(before) };
    };
    return { ...table, tell, fetchImpl, posts, place, recording };
  }

  const logs: string[] = [];
  beforeEach(() => {
    logs.length = 0;
    resetWebhookWarning();
    for (const level of ['error', 'info', 'log', 'warn'] as const) {
      vi.spyOn(console, level).mockImplementation((...line: unknown[]) => {
        logs.push(line.map(String).join(' '));
      });
    }
  });
  afterEach(() => vi.restoreAllMocks());

  it('pings the one who was called, and nobody else', async () => {
    const { tell, fetchImpl } = channel();
    const { id, board, posted } = await tell('ann', callout('bob'));
    expect(posted).toEqual([
      expect.objectContaining({
        content: `<@${BOBS_ID}>, you have been called out.`,
        allowed_mentions: { parse: [], users: [BOBS_ID] },
      }),
    ]);
    expect(posted[0].embeds[0]).toMatchObject({
      title: 'ann calls out bob',
      url: `${SITE}/g/customs#duel/${id}`,
    });
    // The hours it promises are the ones the duel gives them.
    expect(board.duels[id]?.until).toBe(T0 + 48 * HOUR);
    expect(posted[0].embeds[0].description).toContain('48 hours to answer.');
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(HOOK);
    expect(logs).toEqual([]);
  });

  it('names somebody who has never signed in, and posts a call to anybody without a word to one person', async () => {
    const { tell } = channel();
    const dan = await tell('ann', callout('dan'));
    expect(dan.posted[0].content).toBe('dan, you have been called out.');
    expect(dan.posted[0].allowed_mentions).toEqual({ parse: [] });
    const anybody = await tell('cat', callout(null, { card: 'spin' }));
    expect(anybody.posted[0].embeds[0].title).toBe('cat calls out anybody');
    expect(JSON.stringify(anybody.posted)).not.toContain('<@');
  });

  it('pings the winner of the duel when the loser wants revenge', async () => {
    const { tell, fight, wait } = channel();
    const lost = await fight('ann', 'bob');
    wait(HOUR);
    const { posted } = await tell('ann', press({ do: 'revenge', id: lost }));
    expect(posted[0].embeds[0].title).toBe('ann wants revenge on bob');
    expect(posted[0].allowed_mentions.users).toEqual([BOBS_ID]);
  });

  it('finds the id on the other account of somebody who has two, and the main one comes first', async () => {
    const group = { ...DUELLISTS, same: { 'old-bob': 'bob' } };
    const old = { puuid: 'old-bob', discord_id: '900000000000000009', display_name: 'old', game_name: null };
    const onlyOld = PLAYERS.map((row) => (row.puuid === 'bob' ? { ...row, discord_id: null } : row));
    const first = await channel({ group, players: [old, ...PLAYERS] }).tell('ann', callout('bob'));
    expect(first.posted[0].allowed_mentions.users).toEqual([BOBS_ID]);
    const second = await channel({ group, players: [old, ...onlyOld] }).tell('ann', callout('bob'));
    expect(second.posted[0].allowed_mentions.users).toEqual([old.discord_id]);
    expect(second.posted[0].embeds[0].title).toBe('ann calls out bob');
  });

  it('knows the name of a king who has left the group', async () => {
    const { place, store, fetchImpl, posts } = channel();
    const at = T0;
    const duel: Duel = {
      ...{ id: crypto.randomUUID(), a: 'ann', b: 'gone', card: 'classic', crown: true, king: 'b' },
      ...{ at, rounds: [], calls: {}, step: { name: 'called', since: at } },
    };
    await store.add(duel);
    const view = { ...duel, revenge: null };
    const board = { duels: { [duel.id]: view } } as unknown as DuelBoard;
    tellCallOut(callout('gone', { crown: true }), { ok: true, id: duel.id, board }, place, { fetchImpl });
    await settleDetached();
    expect(posts()[0].embeds[0].title).toBe('ann calls out Gone King');
  });

  it('is quiet about everything else that happens to a duel', async () => {
    const { tell, wait, fetchImpl } = channel();
    const { id } = await tell('ann', callout('bob'));
    const steps: [string, object][] = [
      ['bob', { do: 'accept', id }],
      ['cat', { do: 'call', id, won: 'a' }],
      ['ann', { do: 'lock', id, champ: 'C1' }],
      ['bob', { do: 'lock', id, champ: 'C2' }],
      ['ann', { do: 'say', id, won: 'b', way: 'cs' }],
      ['hana', { do: 'k', k: 40 }],
    ];
    for (const [who, body] of steps) await tell(who, press(body));
    wait(HOUR);
    const next = await tell('cat', callout('bob'));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await tell('bob', press({ do: 'refuse', id: next.id }));
    const open = await tell('cat', callout(null));
    await tell('cat', press({ do: 'withdraw', id: open.id }));
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('does not say it twice when a call is taken back and sent again', async () => {
    const { tell, wait } = channel();
    const { id } = await tell('ann', callout('bob'));
    await tell('ann', press({ do: 'withdraw', id }));
    wait(MINUTE);
    const again = await tell('ann', callout('bob', { card: 'mirror' }));
    expect(again.posted).toEqual([]);
    await tell('ann', press({ do: 'withdraw', id: again.id }));
    wait(AGAIN_MS);
    expect((await tell('ann', callout('bob'))).posted).toHaveLength(1);
  });

  it('does nothing in a group without a channel', async () => {
    const { tell, fetchImpl } = channel({ hook: null });
    await tell('ann', callout('bob'));
    await tell('cat', callout('bob'));
    expect(fetchImpl).not.toHaveBeenCalled();
    // What every post of a group without one says once, and nothing of ours.
    expect(logs).toEqual([expect.stringContaining('no webhook configured')]);
  });

  it('keeps the id and the address of the channel to itself, also when Discord is down', async () => {
    const down = async (): Promise<Response> => {
      throw new TypeError(`fetch failed ${HOOK}`);
    };
    const { tell, board } = channel({ answers: down });
    await tell('ann', callout('bob'));
    expect(logs).toEqual(['discord: posting the call-out embed failed after 2 attempts: TypeError']);
    expect(JSON.stringify(await board('bob'))).not.toContain(BOBS_ID);
  });
});
