import type { Database } from '@customs/db';
import { createClient } from '@supabase/supabase-js';
import { supabaseDuelStore } from '../duel/supabaseStore';
import { DUEL_GROUP } from './duelKit';

/**
 * `duels` as the database keeps it, in memory behind the real client: the store's own requests, the primary key, the
 * three unique indexes and `where rev = ...`. For the tests that play over the tables without a database.
 */

type Row = Database['public']['Tables']['duels']['Insert'] & { rev: number };
const taken = (index: string): Response =>
  json(409, { code: '23505', message: `duplicate key value violates unique constraint "${index}"` });
const json = (status: number, body: unknown): Response =>
  new Response(status === 201 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** `players.id` of somebody the tests only know by name. */
const idOf = (puuid: string): string => `player-${puuid}`;

export function duelTables() {
  const rows = new Map<string, Row>();

  /** The unique indexes of `0053_rift_duel.sql`. */
  const clash = (row: Row): Response | null => {
    if (!row.open) return null;
    const others = [...rows.values()].filter(({ id, open }) => open && id !== row.id);
    const pair = ({ caller_id, opponent_id }: Row) => [caller_id, opponent_id ?? ''].sort().join();
    if (row.crown && others.some(({ crown }) => crown)) return taken('duels_one_open_crown_idx');
    if (!others.some((other) => pair(other) === pair(row))) return null;
    return taken(row.opponent_id ? 'duels_one_open_pair_idx' : 'duels_one_open_call_idx');
  };

  const duels = (method: string, query: URLSearchParams, body: Partial<Row>): Response => {
    const is = (column: string) => query.get(column)?.replace(/^eq\./, '');
    if (method === 'GET') {
      const from = Number(query.get('offset'));
      const page = [...rows.values()].slice(from, from + Number(query.get('limit')));
      return json(
        200,
        page.map(({ id, rev, state }) => ({ id, rev, state })),
      );
    }
    if (method === 'POST') {
      const row = { rev: 0, ...body } as Row;
      if (rows.has(String(row.id))) return taken('duels_pkey');
      const refused = clash(row);
      if (refused === null) rows.set(String(row.id), row);
      return refused ?? json(201, null);
    }
    const old = rows.get(String(is('id')));
    if (old?.group_id !== is('group_id') || String(old?.rev) !== is('rev')) return json(200, []);
    const row = { ...old, ...body } as Row;
    const refused = clash(row);
    if (refused === null) rows.set(String(row.id), row);
    return refused ?? json(200, [{ id: row.id }]);
  };

  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { pathname, searchParams } = new URL(String(input));
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (pathname.endsWith('/duels')) return duels(init?.method ?? 'GET', searchParams, body);
    if (pathname.endsWith('/players')) {
      const names =
        searchParams
          .get('puuid')
          ?.match(/[^(),"]+/g)
          ?.slice(1) ?? [];
      return json(
        200,
        names.map((puuid) => ({ id: idOf(puuid), puuid })),
      );
    }
    return json(200, []);
  };
  const options = { global: { fetch }, auth: { persistSession: false } };
  const client = createClient<Database>('http://kustom.test', 'a-key', options);
  return { store: supabaseDuelStore(client, DUEL_GROUP), rows };
}
