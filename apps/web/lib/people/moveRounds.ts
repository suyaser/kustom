import type { RebuildCronAccount } from '@customs/db/schemas';
import { inChunks, mapChunks } from '../chunks';
import { ensureMemberships } from '../ingest/memberships';
import { readRatingsSince } from '../ingest/ratingsEpoch';
import { guardBlocker, type RebuildResult, rebuildRatings } from '../ingest/rebuild';
import { FENCE_RERUNS } from '../ingest/rebuildCron';
import type { LiveChanges } from '../live/bump';
import { resolveFacts } from '../stats/gameFacts';
import type { ServiceClient } from '../supabase';
import { playersByHash } from './players';
import { SAME_ACCOUNTS, type SameAccount } from './sameAccounts';
import { puuidHash } from './samePerson';

/**
 * One record for somebody with two League accounts (`sameAccounts.ts`): the last step of the daily rebuild cron.
 *
 * `together: true` hands the old account's `game_players` rows to the main one; `together: false` hands back the
 * ones that were played on the old account, which the stored block of each game still says. Then the group is
 * folded from its first game by {@link rebuildRatings}, which makes every number here, and an account with no
 * counted round left loses its `ratings` row. Nothing else moves: the players, the lobbies, the draws, the
 * blocks and the memberships stay as they were written.
 *
 * - **Group by group, and only in a quiet one**: the rebuild's own guard (a live lobby, a game in the last
 *   fifteen minutes), and no running daily game whose answer is one of these rows. Otherwise tomorrow.
 * - **All or nothing**: a fold that does not finish has the rows put back, as `admin/voidGame.ts` does.
 * - **Cut off halfway** (the function's time limit), the next run finishes it: an account with a `ratings` row
 *   and no counted round, or the other way round, is a move whose fold is missing.
 * - A round both accounts sat in was two people's. Both rows stay.
 * - **One run at a time**: a round's row goes to the run whose update gets it. A run that gets none stops.
 * - Nothing to do is one small read, and two more for each entry.
 */

/** PostgREST's `max_rows`. */
const PAGE_SIZE = 1_000;

export interface MoveRoundsOptions {
  /** Milliseconds since the cron started; checked before a group starts, as for its folds. */
  elapsedMs(): number;
  /** No group starts after this many milliseconds. */
  startBudgetMs: number;
  live?: LiveChanges;
  now?: Date;
  /** Only rounds that still wait, not a fold an earlier run left open: that run may be at it right now. */
  onlyWaiting?: boolean;
  /** The per-group fold. Tests only; the route passes nothing and gets {@link rebuildRatings}. */
  rebuild?: (client: ServiceClient, groupId: string) => Promise<RebuildResult>;
}

/** One group's share of the work. No games: only the fold that an earlier run did not finish. */
interface Job {
  groupId: string;
  gameIds: string[];
  /** `players.id` of the account that hands its rows over, and of the one that gets them. */
  giver: string;
  taker: string;
  done: 'moved' | 'returned';
}

/** One line per group it had work in. Never throws: the folds before it have already been done. */
export async function moveRounds(
  client: ServiceClient,
  options: MoveRoundsOptions,
): Promise<RebuildCronAccount[]> {
  const lines: RebuildCronAccount[] = [];
  if (SAME_ACCOUNTS.length === 0) return lines;
  try {
    const players = await playersByHash(
      client,
      SAME_ACCOUNTS.flatMap(({ from, to }) => [from, to]),
    );
    for (const entry of SAME_ACCOUNTS) {
      const oldId = players.get(entry.from);
      const mainId = players.get(entry.to);
      if (oldId === undefined || mainId === undefined) continue;
      for (const job of await findJobs(client, entry, oldId, mainId)) {
        if (options.onlyWaiting && job.gameIds.length === 0) continue;
        lines.push(await runJob(client, job, options));
      }
    }
  } catch (error) {
    console.error('cron rebuild: the same-accounts step failed', error);
  }
  return lines;
}

async function findJobs(
  client: ServiceClient,
  entry: SameAccount,
  oldId: string,
  mainId: string,
): Promise<Job[]> {
  const [oldRounds, ratedIn] = await Promise.all([roundsOf(client, oldId), groupsRatedIn(client, oldId)]);
  const giving = entry.together
    ? oldRounds
    : await playedOnOldAccount(client, entry, await roundsOf(client, mainId));
  const taken = entry.together
    ? await heldBy(client, mainId, [...oldRounds.keys()])
    : new Set(oldRounds.keys());

  const work = new Map<string, string[]>();
  for (const [gameId, groupId] of giving) {
    if (!taken.has(gameId)) work.set(groupId, [...(work.get(groupId) ?? []), gameId]);
  }
  for (const groupId of new Set([...ratedIn, ...oldRounds.values()])) {
    if (work.has(groupId)) continue;
    if ((await hasCountedRound(client, groupId, oldId)) !== ratedIn.has(groupId)) work.set(groupId, []);
  }

  const [giver, taker] = entry.together ? [oldId, mainId] : [mainId, oldId];
  const done = entry.together ? 'moved' : 'returned';
  return [...work].map(([groupId, gameIds]) => ({ groupId, gameIds, giver, taker, done }));
}

async function runJob(
  client: ServiceClient,
  job: Job,
  options: MoveRoundsOptions,
): Promise<RebuildCronAccount> {
  const { groupId, giver, taker } = job;
  const line = (
    status: RebuildCronAccount['status'],
    rounds: number,
    reason: string | null,
  ): RebuildCronAccount => ({ groupId, status, rounds, reason });
  const outOfTime = () => options.elapsedMs() >= options.startBudgetMs;
  // The guard is asked here, before anything is written; `force` only skips asking it again.
  const rebuild = options.rebuild ?? ((db, id) => rebuildRatings(db, { groupId: id, force: true }));

  const moved: string[] = [];
  let failure = line('failed', 0, 'internal error');
  try {
    if (outOfTime()) return line('deferred', 0, 'out of time before this group; tomorrow’s run does it');
    const now = options.now ?? new Date();
    const blocker = (await guardBlocker(client, groupId, now)) ?? (await dailyGameBlocker(client, job, now));
    if (blocker !== null) return line('blocked', 0, blocker);

    options.live?.touch(groupId, 'ratings');
    await ensureMemberships(client, groupId, [taker]);
    await handOver(client, groupId, giver, taker, job.gameIds, moved);
    // Another run got every one of them between the look and the update, and folds the group itself.
    if (job.gameIds.length > 0 && moved.length === 0)
      return line('deferred', 0, 'another run has these rounds');
    let result = await rebuild(client, groupId);
    for (let rerun = 0; rerun < FENCE_RERUNS && !result.ok && !outOfTime(); rerun += 1) {
      result = await rebuild(client, groupId);
    }
    if (result.ok) {
      const { problems } = result.report;
      if (problems.length > 0) console.error(`cron rebuild: group ${groupId} problems`, problems);
      await dropEmptyRating(client, groupId, giver);
      return line(job.done, moved.length, problems.length > 0 ? problems.join('; ') : null);
    }
    failure = line('fenced', 0, result.message);
  } catch (error) {
    console.error(`cron rebuild: group ${groupId}: the same-accounts step failed`, error);
  }

  if (moved.length === 0) return failure;
  try {
    await handOver(client, groupId, taker, giver, moved, []);
    // The fold that did not finish may have written numbers for the rows as they stood during the move.
    const again = await rebuild(client, groupId);
    if (again.ok) await dropEmptyRating(client, groupId, taker);
    else console.error(`cron rebuild: group ${groupId}: rounds put back, not folded again: ${again.message}`);
  } catch (error) {
    console.error(`cron rebuild: group ${groupId}: putting ${moved.length} rounds back failed`, error);
  }
  return failure;
}

/**
 * Hands these games' rows from one account to the other, each only while it still is the giver's. Every game
 * that moved is added to `moved` as it moves, so a call that fails part way can be put back.
 */
async function handOver(
  client: ServiceClient,
  groupId: string,
  giver: string,
  taker: string,
  gameIds: readonly string[],
  moved: string[],
): Promise<void> {
  for (const chunk of inChunks(gameIds)) {
    const { data, error } = await client
      .from('game_players')
      .update({ player_id: taker })
      .eq('group_id', groupId)
      .eq('player_id', giver)
      .in('game_id', chunk)
      .select('game_id');
    if (error) throw new Error(`same accounts: moving rounds failed: ${error.message}`);
    moved.push(...(data ?? []).map((row) => row.game_id));
  }
}

/** Every game this account has a row in, with its group. */
async function roundsOf(client: ServiceClient, playerId: string): Promise<Map<string, string>> {
  const rounds = new Map<string, string>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from('game_players')
      .select('game_id, group_id')
      .eq('player_id', playerId)
      .order('game_id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`same accounts: round lookup failed: ${error.message}`);
    const rows = data ?? [];
    for (const row of rows) rounds.set(row.game_id, row.group_id);
    if (rows.length < PAGE_SIZE) return rounds;
  }
}

/** Which of these games this account has a row in. */
async function heldBy(
  client: ServiceClient,
  playerId: string,
  gameIds: readonly string[],
): Promise<Set<string>> {
  const pages = await mapChunks(gameIds, (chunk) =>
    client.from('game_players').select('game_id').eq('player_id', playerId).in('game_id', chunk),
  );
  const held = new Set<string>();
  for (const { data, error } of pages) {
    if (error) throw new Error(`same accounts: shared round lookup failed: ${error.message}`);
    for (const row of data ?? []) held.add(row.game_id);
  }
  return held;
}

/** Of the main account's rounds, the ones played on the old account: its stored block names only that one. */
async function playedOnOldAccount(
  client: ServiceClient,
  entry: SameAccount,
  rounds: ReadonlyMap<string, string>,
): Promise<Map<string, string>> {
  const pages = await mapChunks([...rounds.keys()], async (chunk) => {
    const { data, error } = await client
      .from('games')
      .select('id, game_facts(facts_version, facts)')
      .in('id', chunk);
    if (error) throw new Error(`same accounts: game lookup failed: ${error.message}`);
    return resolveFacts(client, data ?? []);
  });
  const onOld = new Set<string>();
  for (const page of pages) {
    for (const [gameId, facts] of page) {
      const named = new Set(Object.keys(facts.byPuuid).map(puuidHash));
      if (named.has(entry.from) && !named.has(entry.to)) onOld.add(gameId);
    }
  }
  return new Map([...rounds].filter(([gameId]) => onOld.has(gameId)));
}

/** The groups this account has a Rating in. */
async function groupsRatedIn(client: ServiceClient, playerId: string): Promise<Set<string>> {
  const { data, error } = await client.from('ratings').select('group_id').eq('player_id', playerId);
  if (error) throw new Error(`same accounts: rating lookup failed: ${error.message}`);
  return new Set((data ?? []).map((row) => row.group_id));
}

/** Whether this account has a rated round here since the group's last ratings reset: what earns a Rating. */
async function hasCountedRound(client: ServiceClient, groupId: string, playerId: string): Promise<boolean> {
  const since = await readRatingsSince(client, groupId);
  const rated = client
    .from('game_players')
    .select('game_id, games!inner(started_at)')
    .eq('group_id', groupId)
    .eq('player_id', playerId)
    .not('r_after', 'is', null);
  const { data, error } = await (since === null ? rated : rated.gte('games.started_at', since)).limit(1);
  if (error) throw new Error(`same accounts: rated round lookup failed: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Off the Board with an account that has no counted round left here. */
async function dropEmptyRating(client: ServiceClient, groupId: string, playerId: string): Promise<void> {
  if (await hasCountedRound(client, groupId, playerId)) return;
  const { error } = await client.from('ratings').delete().eq('group_id', groupId).eq('player_id', playerId);
  if (error) throw new Error(`same accounts: dropping an empty rating failed: ${error.message}`);
}

/** A daily game that is still open and whose answer is one of these rows: it reads the row by its player. */
async function dailyGameBlocker(
  client: ServiceClient,
  { groupId, giver, gameIds }: Job,
  now: Date,
): Promise<string | null> {
  const { data, error } = await client
    .from('daily_mysteries')
    .select('game_id')
    .eq('group_id', groupId)
    .eq('mystery_player_id', giver)
    .gt('expires_at', now.toISOString());
  if (error) throw new Error(`same accounts: daily game lookup failed: ${error.message}`);
  return (data ?? []).some((row) => gameIds.includes(row.game_id))
    ? 'the running daily game is about one of these rounds'
    : null;
}
