import 'server-only';
import type { Duel, DuelBoard } from '@customs/core';
import type { CompanionGameEogPayload } from '@customs/db/schemas';
import { cachedRead } from '../cache/cached';
import { groupTag, NAMES_TAG } from '../cache/tags';
import { loadFightFacts, type Packed } from '../fight/facts';
import type { PageGroup } from '../groups/pageGroup';
import { printedName } from '../names/distinct';
import { loadRosterLabels } from '../names/roster';
import { getServiceClient, type ServiceClient } from '../supabase';
import { viewerIsAdmin, viewerPuuid } from '../tonight/viewer';
import { currentViewerState } from '../viewer';
import { caughtGameOf } from './caught';
import {
  catchDuelGame,
  type DuelClock,
  type DuelGroup,
  type DuelViewer,
  duelBoardFor,
  duelGroupOf,
  everyDuel,
} from './service';
import { supabaseDuelStore } from './supabaseStore';

/**
 * The Rift Duel's reads for the site: the thin side with Next, the cache and Supabase in it. What is done with them is
 * `service.ts`.
 */

type Group = Pick<PageGroup, 'id'>;

/**
 * Everybody who can be called out, under the name the page prints, and whether they have signed in here with Discord.
 * Read with the service role, because only it can see that somebody has; which account it is stays on the server.
 */
const cachedMembers = cachedRead(
  'duel-members-v1',
  async (groupId: string): Promise<DuelGroup['members']> => {
    const client = getServiceClient();
    const [{ data, error }, labels] = await Promise.all([
      client
        .from('group_memberships')
        .select('players!inner(puuid, display_name, game_name, discord_id)')
        .eq('group_id', groupId),
      loadRosterLabels(client, groupId),
    ]);
    if (error) throw new Error(`duel: reading the members failed: ${error.message}`);
    return Object.fromEntries(
      data.map(({ players: { puuid, display_name, game_name, discord_id } }) => [
        puuid,
        { name: printedName(display_name ?? game_name, labels.get(puuid)), signedIn: discord_id !== null },
      ]),
    );
  },
  {
    tags: (groupId) => [groupTag('roster', groupId), groupTag('games', groupId), NAMES_TAG],
    revalidate: 300,
  },
);

/**
 * What the engine has to know, from the page's own facts and the members. It throws when one of the two cannot be read:
 * with fewer champions the clock would draw others than everybody else sees.
 */
export async function loadDuelGroup(
  group: Group,
  facts: Promise<Packed> = loadFightFacts(group),
): Promise<DuelGroup> {
  const [packed, members] = await Promise.all([facts, cachedMembers(group.id)]);
  return duelGroupOf(packed, members);
}

const storeOf = (groupId: string, client: ServiceClient = getServiceClient()) =>
  supabaseDuelStore(client, groupId);

/**
 * The board for `viewer`. Whether somebody has signed in here is for the members of the group; it never reaches anybody
 * else (`lib/tonight/viewer.ts`), so for them everybody has.
 */
function boardFor(
  groupId: string,
  group: Promise<DuelGroup>,
  viewer: Promise<DuelViewer>,
  telling: Pick<DuelClock, 'due'>,
): Promise<DuelBoard | null> {
  const known = Promise.all([group, viewer]).then(([all, { me }]): DuelGroup => {
    if (me !== null && Object.hasOwn(all.members, all.same?.[me] ?? me)) return all;
    const members = Object.entries(all.members).map(([who, one]) => [who, { ...one, signedIn: true }]);
    return { ...all, members: Object.fromEntries(members) };
  });
  return duelBoardFor(storeOf(groupId), known, viewer, telling);
}

/**
 * The duels as whoever is asking sees them; `null` where there are none. Throws when a read fails.
 * @param due Here and below: what to do when a tournament has news nobody has written down yet ({@link DuelClock}).
 */
export async function loadDuelBoard(group: Group, due?: () => void): Promise<DuelBoard | null> {
  const viewer = currentViewerState(group.id).then(
    (state): DuelViewer => ({ me: viewerPuuid(state), host: viewerIsAdmin(state) }),
  );
  return boardFor(group.id, loadDuelGroup(group), viewer, due ? { due } : {});
}

/** The same for the whole page, out of what it is reading anyway. A page without the duels is still the page. */
export async function loadDuelBoardOrNone(
  group: Group,
  reads: { facts: Promise<Packed>; live: Promise<{ me: string | null; admin: boolean }> },
  due?: () => void,
): Promise<DuelBoard | null> {
  try {
    const viewer = reads.live.then(({ me, admin }): DuelViewer => ({ me, host: admin }));
    return await boardFor(group.id, loadDuelGroup(group, reads.facts), viewer, due ? { due } : {});
  } catch (error) {
    console.error('fight: reading the duels failed', error);
    return null;
  }
}

/** Every duel of the group, the matches of its tournaments too, for the evening that leaves their lobbies out. */
export async function loadDuels(groupId: string): Promise<Duel[] | null> {
  return everyDuel(storeOf(groupId), () => loadDuelGroup({ id: groupId }));
}

/**
 * An end-of-game block was stored: when it was the game of an open duel, it decides it. Says whether something was
 * written. Never throws, because the post it comes with has nothing to do with duels, and a game of more than two
 * people is not even looked at.
 */
export async function catchDuelOf(
  client: ServiceClient,
  { groupId, gameId }: { groupId: string; gameId: string },
  block: CompanionGameEogPayload,
  due?: () => void,
): Promise<boolean> {
  if (block.participants.length !== 2) return false;
  try {
    const game = caughtGameOf(gameId, block);
    if (game === null) return false;
    const group = () => loadDuelGroup({ id: groupId });
    return await catchDuelGame(storeOf(groupId, client), group, game, due ? { due } : {});
  } catch (error) {
    console.error(`duel: game ${gameId} could not be looked up`, error);
    return false;
  }
}
