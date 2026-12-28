import type { PlayerIdsByPuuid } from '../ingest/players';
import type { ServiceClient } from '../supabase';
import { playersByHash } from './players';
import { oldAccount, personKey } from './samePerson';

/**
 * Whose `game_players` row each account of a round is written to: its own, except for an old account on the
 * list (`sameAccounts.ts`), whose rounds go to the main account.
 *
 * The answer never adds a second row for one seat, whatever the nightly step has done so far: a round that
 * already has a row of either account keeps that one, so a repeated post stays a no-op. When two accounts of one
 * person sat in the round, two people did, and both keep their own.
 *
 * Only the row moves. `ensurePlayers` has already put the name, tag and summoner id on the account that played.
 */
export async function rowOwners(
  client: ServiceClient,
  gameId: string,
  playerIds: PlayerIdsByPuuid,
): Promise<PlayerIdsByPuuid> {
  const accounts = [...playerIds.keys()];
  const owners = new Map(playerIds);
  for (const [puuid, ownId] of playerIds) {
    const entry = oldAccount(puuid);
    if (entry === null || accounts.some((other) => other !== puuid && personKey(other) === entry.to))
      continue;
    const mainId = (await playersByHash(client, [entry.to])).get(entry.to);
    if (mainId === undefined) continue;

    const { data, error } = await client
      .from('game_players')
      .select('player_id')
      .eq('game_id', gameId)
      .in('player_id', [ownId, mainId]);
    if (error) throw new Error(`same accounts: stored row lookup failed: ${error.message}`);
    const stored = new Set((data ?? []).map((row) => row.player_id));
    if (stored.has(mainId) || (entry.together && !stored.has(ownId))) owners.set(puuid, mainId);
  }
  return owners;
}
