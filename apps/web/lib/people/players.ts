import type { ServiceClient } from '../supabase';
import { puuidHash } from './samePerson';

/** PostgREST's `max_rows`. */
const PAGE_SIZE = 1_000;

/**
 * The `players.id` of each of these accounts, by the hash the list names it with. An account that never played
 * here has no entry. The table is every account the server ever met, a few hundred short rows, and it is read
 * only by the nightly step and for a round that somebody on the list was in.
 */
export async function playersByHash(
  client: ServiceClient,
  wanted: readonly string[],
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from('players')
      .select('id, puuid')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`same accounts: player lookup failed: ${error.message}`);
    const rows = data ?? [];
    for (const row of rows) {
      const hash = puuidHash(row.puuid);
      if (wanted.includes(hash)) found.set(hash, row.id);
    }
    if (rows.length < PAGE_SIZE) return found;
  }
}
