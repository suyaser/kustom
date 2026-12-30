import { DUEL_K, type Duel, duelOver } from '@customs/core';
import type { Database, Json } from '@customs/db';
import { cupSchema, duelSchema } from '@customs/db/schemas';
import type { ServiceClient } from '../supabase';
import type { DuelStore, DuelWrite, StoredCup, StoredDuel } from './store';

/** PostgREST's `max_rows`. */
const PAGE = 1_000;

/** The unique indexes of `0053_rift_duel.sql`, by what each of them refuses. */
const IN_THE_WAY: readonly (readonly [index: string, DuelWrite])[] = [
  ['duels_one_open_crown_idx', 'crownTaken'],
  ['duels_one_open_pair_idx', 'twice'],
  ['duels_one_open_call_idx', 'openTwice'],
];

type Changes = Database['public']['Tables']['duels']['Update'];

interface Refused {
  code: string;
  message: string;
}
const isTaken = ({ code, message }: Refused, index: string): boolean =>
  code === '23505' && message.includes(index);

/** The table is not there: this build runs before its migration did. PostgREST answers 404, whichever code it gives. */
const isMissing = ({ status, error }: { status: number; error: Refused | null }): boolean =>
  error !== null && (status === 404 || ['42P01', 'PGRST202', 'PGRST205'].includes(error.code));

/**
 * `duels` and `duel_rules` (`0053_rift_duel.sql`) of one group. The service role is the only one who can read them. A
 * tournament is a row of `duels` as well, and `state.kind` says so.
 */
export function supabaseDuelStore(client: ServiceClient, groupId: string): DuelStore {
  /** The two of a row as the database knows them, by `players.id`. */
  const peopleOf = async (id: string, a: string, b: string | null) => {
    const two = b === null ? [a] : [a, b];
    const { data, error } = await client.from('players').select('id, puuid').in('puuid', two);
    if (error) throw new Error(`duel: player lookup failed: ${error.message}`);
    const [caller, opponent] = two.map((puuid) => data.find((player) => player.puuid === puuid)?.id);
    if (caller === undefined || (b !== null && opponent === undefined)) {
      throw new Error(`duel: ${id} names somebody who has no player row`);
    }
    return { caller_id: caller, opponent_id: opponent ?? null };
  };
  /** The document, and beside it what the database has to know: the two, open or not, for the crown or not. */
  const rowOf = async (duel: Duel) => ({
    open: !duelOver(duel),
    crown: duel.crown,
    ...(await peopleOf(duel.id, duel.a, duel.b)),
    state: duel as unknown as Json,
  });
  /** Writes over the version somebody read. No row in the answer: that one is gone. */
  const update = (id: string, rev: number, row: Changes) =>
    client
      .from('duels')
      .update({ ...row, rev: rev + 1 })
      .eq('id', id)
      .eq('group_id', groupId)
      .eq('rev', rev)
      .select('id');

  return {
    async read() {
      const rules = client.from('duel_rules').select('k').eq('group_id', groupId).maybeSingle();
      const [kept, { data, status, error }] = await Promise.all([readRows(client, groupId), rules]);
      if (kept === null || isMissing({ status, error })) return null;
      if (error) throw new Error(`duel: reading the rules failed: ${error.message}`);
      return { ...kept, k: data?.k ?? DUEL_K };
    },

    async add(duel) {
      const row = await rowOf(duel);
      const { error } = await client.from('duels').insert({ id: duel.id, group_id: groupId, ...row });
      return error === null ? 'written' : clashOf(error);
    },

    async save(duel, rev) {
      const { data, error } = await update(duel.id, rev, await rowOf(duel));
      if (error) return clashOf(error);
      return data.length === 0 ? 'lost' : 'written';
    },

    async addCup(cup) {
      // `open` and `crown` are what the three indexes ask for, and a tournament is in the way of none of them.
      const row = { open: false, crown: false, ...(await peopleOf(cup.id, cup.by, null)) };
      const state = cup as unknown as Json;
      const { error } = await client.from('duels').insert({ id: cup.id, group_id: groupId, ...row, state });
      if (error === null) return 'written';
      // The third one of a group has the same id whoever opens it (core's `cupId`).
      if (isTaken(error, 'duels_pkey')) return 'lost';
      throw new Error(`duel: opening a tournament failed: ${error.message}`);
    },

    async saveCup(cup, rev) {
      const { data, error } = await update(cup.id, rev, { state: cup as unknown as Json });
      if (error) throw new Error(`duel: writing a tournament failed: ${error.message}`);
      return data.length === 0 ? 'lost' : 'written';
    },

    async setK(k) {
      const { error } = await client.from('duel_rules').upsert({ group_id: groupId, k });
      if (error) throw new Error(`duel: writing the rules failed: ${error.message}`);
    },
  };
}

const isCup = (state: Json): boolean =>
  typeof state === 'object' && state !== null && 'kind' in state && state.kind === 'cup';

/** Every duel in the order they were called, and every tournament, page by page. `null`: no such table. */
async function readRows(
  client: ServiceClient,
  groupId: string,
): Promise<{ duels: StoredDuel[]; cups: StoredCup[] } | null> {
  const duels: StoredDuel[] = [];
  const cups: StoredCup[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, status, error } = await client
      .from('duels')
      .select('id, rev, state')
      .eq('group_id', groupId)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1);
    if (isMissing({ status, error })) return null;
    if (error) throw new Error(`duel: reading the duels failed: ${error.message}`);
    for (const { id, rev, state } of data) {
      // One that this build cannot read must not cost everybody the others.
      if (isCup(state)) {
        const cup = cupSchema.safeParse(state);
        if (cup.success) cups.push({ cup: cup.data, rev });
        else console.error(`duel: the tournament ${id} could not be read`, cup.error.issues);
        continue;
      }
      const duel = duelSchema.safeParse(state);
      if (duel.success) duels.push({ duel: duel.data, rev });
      else console.error(`duel: ${id} could not be read`, duel.error.issues);
    }
    if (data.length < PAGE) return { duels, cups };
  }
}

/** A unique index said no: which of the three. Anything else is a failure. */
function clashOf(error: Refused): DuelWrite {
  const clash = IN_THE_WAY.find(([index]) => isTaken(error, index));
  if (clash === undefined) throw new Error(`duel: writing a duel failed: ${error.message}`);
  return clash[1];
}
