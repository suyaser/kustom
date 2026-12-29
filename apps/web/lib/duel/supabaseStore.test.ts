import { callOut, type Duel } from '@customs/core';
import type { Database } from '@customs/db';
import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUEL_GROUP, T0 } from '../testing/duelKit';
import { supabaseDuelStore } from './supabaseStore';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function called(n: number, more: Partial<Parameters<typeof callOut>[0]> = {}): Duel {
  const call = {
    id: uuid(n),
    a: 'ann',
    b: 'bob',
    card: 'classic',
    crown: false,
    king: null,
    now: T0,
  } as const;
  const got = callOut({ ...call, ...more });
  if (!got.ok) throw new Error(got.why);
  return got.duel;
}
const row = (duel: Duel, rev = 0) => ({ id: duel.id, rev, state: duel });

interface Asked {
  /** `GET duels` */
  what: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
}
type Answer = [status: number, body: unknown];

/** The store over the real client, and a PostgREST that answers what the test says. */
function storeOver(answers: (asked: Asked) => Answer | undefined) {
  const asked: Asked[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const request = {
      what: `${init?.method ?? 'GET'} ${url.pathname.replace('/rest/v1/', '')}`,
      query: Object.fromEntries(url.searchParams),
      body: init?.body ? JSON.parse(String(init.body)) : {},
    };
    asked.push(request);
    const PLAYERS = [
      { id: uuid(901), puuid: 'ann' },
      { id: uuid(902), puuid: 'bob' },
    ];
    const [status, body] = answers(request) ?? [200, request.what === 'GET players' ? PLAYERS : []];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  const options = { global: { fetch }, auth: { persistSession: false } };
  const client = createClient<Database>('http://kustom.test', 'a-key', options);
  return { store: supabaseDuelStore(client, DUEL_GROUP), asked };
}
const on = (what: string, answer: Answer) => (request: Asked) => (request.what === what ? answer : undefined);

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => errors.mockRestore());

describe('reading', () => {
  it('goes on until it has all of them, in the order they were called', async () => {
    const all = Array.from({ length: 1_003 }, (_, n) => row(called(n), n % 4));
    const { store, asked } = storeOver(({ what, query }) => {
      if (what === 'GET duel_rules') return [200, [{ k: 40 }]];
      const from = Number(query.offset);
      return [200, all.slice(from, from + Number(query.limit))];
    });
    const kept = await store.read();
    expect(kept?.k).toBe(40);
    expect(kept?.duels.map(({ duel, rev }) => [duel.id, rev])).toEqual(all.map(({ id, rev }) => [id, rev]));
    const pages = asked.filter(({ what }) => what === 'GET duels').map(({ query }) => query);
    expect(pages.map(({ offset }) => offset)).toEqual(['0', '1000']);
    for (const { group_id, order } of pages) {
      expect([group_id, order]).toEqual([`eq.${DUEL_GROUP}`, 'created_at.asc,id.asc']);
    }
  });

  it('has the usual K while the group has no rules of its own', async () => {
    expect(await storeOver(() => undefined).store.read()).toEqual({ duels: [], k: 32 });
  });

  it.each([
    ['duels', 404, 'PGRST205', "Could not find the table 'public.duels' in the schema cache"],
    ['duel_rules', 404, 'PGRST205', "Could not find the table 'public.duel_rules' in the schema cache"],
    ['duels', 404, '42P01', 'relation "public.duels" does not exist'],
    ['duels', 400, '42P01', 'relation "public.duels" does not exist'],
    ['duels', 404, 'PGRST299', 'a code nobody has heard of yet'],
  ])(
    'says there are none before the migration, and does not fill the log: %s %i %s',
    async (table, status, code, message) => {
      const { store } = storeOver(on(`GET ${table}`, [status, { code, message }]));
      expect(await store.read()).toBeNull();
      expect(errors).not.toHaveBeenCalled();
    },
  );

  it('any other failure is one', async () => {
    const down: Answer = [500, { code: 'XX000', message: 'database down' }];
    await expect(storeOver(on('GET duels', down)).store.read()).rejects.toThrow('database down');
    await expect(storeOver(on('GET duel_rules', down)).store.read()).rejects.toThrow('database down');
  });

  it('leaves out one it cannot read, and says so in the log', async () => {
    const newer = { ...called(2), step: { name: 'thumbwar', since: T0 } };
    const rows = [row(called(1)), { id: newer.id, rev: 0, state: newer }, row(called(3))];
    const kept = await storeOver(on('GET duels', [200, rows])).store.read();
    expect(kept?.duels.map(({ duel }) => duel.id)).toEqual([uuid(1), uuid(3)]);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(newer.id), expect.anything());
  });
});

describe('writing', () => {
  it('has the whole duel in one column, and beside it what the database has to know', async () => {
    const { store, asked } = storeOver(on('POST duels', [201, null]));
    const duel = called(7, { crown: true });
    expect(await store.add(duel)).toBe('written');
    expect(asked.at(-1)?.body).toEqual({
      id: duel.id,
      group_id: DUEL_GROUP,
      open: true,
      crown: true,
      caller_id: uuid(901),
      opponent_id: uuid(902),
      state: duel,
    });
    await store.add(called(8, { b: null }));
    expect(asked.at(-1)?.body).toMatchObject({ caller_id: uuid(901), opponent_id: null });
  });

  it('writes over the version it read, and says when that one is gone', async () => {
    const over: Duel = { ...called(7), step: { name: 'off', since: T0, why: 'refused', by: 'b' } };
    const { store, asked } = storeOver(on('PATCH duels', [200, [{ id: over.id }]]));
    expect(await store.save(over, 3)).toBe('written');
    const { query, body } = asked.at(-1) ?? {};
    expect(query).toMatchObject({ id: `eq.${over.id}`, group_id: `eq.${DUEL_GROUP}`, rev: 'eq.3' });
    expect(body).toMatchObject({ rev: 4, open: false, state: over });
    // Nothing was under that number any more.
    expect(await storeOver(() => undefined).store.save(over, 3)).toBe('lost');
  });

  it.each([
    ['duels_one_open_crown_idx', 'crownTaken'],
    ['duels_one_open_pair_idx', 'twice'],
    ['duels_one_open_call_idx', 'openTwice'],
  ])('knows what was in the way: %s', async (index, clash) => {
    const refused: Answer = [
      409,
      { code: '23505', message: `duplicate key value violates unique constraint "${index}"` },
    ];
    expect(await storeOver(on('POST duels', refused)).store.add(called(7))).toBe(clash);
    expect(await storeOver(on('PATCH duels', refused)).store.save(called(7), 0)).toBe(clash);
  });

  it('anything else in the way is a failure', async () => {
    const same: Answer = [
      409,
      { code: '23505', message: 'duplicate key value violates unique constraint "duels_pkey"' },
    ];
    await expect(storeOver(on('POST duels', same)).store.add(called(7))).rejects.toThrow('duels_pkey');
    await expect(storeOver(on('GET players', [200, []])).store.add(called(7))).rejects.toThrow(
      'no player row',
    );
  });

  it('keeps one row of rules for each group', async () => {
    const { store, asked } = storeOver(on('POST duel_rules', [201, null]));
    await store.setK(24);
    expect(asked).toEqual([expect.objectContaining({ body: { group_id: DUEL_GROUP, k: 24 } })]);
    const down = on('POST duel_rules', [500, { code: 'XX000', message: 'database down' }]);
    await expect(storeOver(down).store.setK(24)).rejects.toThrow('database down');
  });
});
