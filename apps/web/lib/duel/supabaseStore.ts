import { DUEL_K, type Duel, duelOver } from '@customs/core';
import type { Json } from '@customs/db';
import { duelSchema } from '@customs/db/schemas';
import type { ServiceClient } from '../supabase';
import type { DuelStore, DuelWrite, StoredDuel } from './store';

/** PostgREST's `max_rows`. */
const PAGE = 1_000;

/** The unique indexes of `0053_rift_duel.sql`, by what each of them refuses. */
const IN_THE_WAY: readonly (readonly [index: string, DuelWrite])[] = [
  ['duels_one_open_crown_idx', 'crownTaken'],
  ['duels_one_open_pair_idx', 'twice'],
  ['duels_one_open_call_idx', 'openTwice'],
];

interface Refused {
  code: string;
  message: string;
}

/** The table is not there: this build runs before its migration did. PostgREST answers 404, whichever code it gives. */
const isMissing = ({ status, error }: { status: number; error: Refused | null }): boolean =>
  error !== null && (status === 404 || ['42P01', 'PGRST202', 'PGRST205'].includes(error.code));

/** `duels` and `duel_rules` (`0053_rift_duel.sql`) of one group. The service role is the only one who can read them. */
export function supabaseDuelStore(client: ServiceClient, groupId: string): DuelStore {
  /** The document, and beside it what the database has to know: people as `players.id`, open or not, for the crown or not. */
  const rowOf = async (duel: Duel) => {
    const two = duel.b === null ? [duel.a] : [duel.a, duel.b];
    const { data, error } = await client.from('players').select('id, puuid').in('puuid', two);
    if (error) throw new Error(`duel: player lookup failed: ${error.message}`);
    const [caller, opponent] = two.map((puuid) => data.find((player) => player.puuid === puuid)?.id);
    if (caller === undefined || (duel.b !== null && opponent === undefined)) {
      throw new Error(`duel: ${duel.id} names somebody who has no player row`);
    }
    return {
      open: !duelOver(duel),
      crown: duel.crown,
      caller_id: caller,
      opponent_id: opponent ?? null,
      state: duel as unknown as Json,
    };
  };

  return {
    async read() {
      const rules = client.from('duel_rules').select('k').eq('group_id', groupId).maybeSingle();
      const [duels, { data, status, error }] = await Promise.all([readDuels(client, groupId), rules]);
      if (duels === null || isMissing({ status, error })) return null;
      if (error) throw new Error(`duel: reading the rules failed: ${error.message}`);
      return { duels, k: data?.k ?? DUEL_K };
    },

    async add(duel) {
      const row = await rowOf(duel);
      const { error } = await client.from('duels').insert({ id: duel.id, group_id: groupId, ...row });
      return error === null ? 'written' : clashOf(error);
    },

    async save(duel, rev) {
      const row = await rowOf(duel);
      const { data, error } = await client
        .from('duels')
        .update({ ...row, rev: rev + 1 })
        .eq('id', duel.id)
        .eq('group_id', groupId)
        .eq('rev', rev)
        .select('id');
      if (error) return clashOf(error);
      return data.length === 0 ? 'lost' : 'written';
    },

    async setK(k) {
      const { error } = await client.from('duel_rules').upsert({ group_id: groupId, k });
      if (error) throw new Error(`duel: writing the rules failed: ${error.message}`);
    },
  };
}

/** Every duel in the order they were called, page by page. `null`: no such table. */
async function readDuels(client: ServiceClient, groupId: string): Promise<StoredDuel[] | null> {
  const duels: StoredDuel[] = [];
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
      const duel = duelSchema.safeParse(state);
      if (duel.success) duels.push({ duel: duel.data, rev });
      // One that this build cannot read must not cost everybody the others.
      else console.error(`duel: ${id} could not be read`, duel.error.issues);
    }
    if (data.length < PAGE) return duels;
  }
}

/** A unique index said no: which of the three. Anything else is a failure. */
function clashOf(error: Refused): DuelWrite {
  const clash = IN_THE_WAY.find(([index]) => error.code === '23505' && error.message.includes(index));
  if (clash === undefined) throw new Error(`duel: writing a duel failed: ${error.message}`);
  return clash[1];
}
