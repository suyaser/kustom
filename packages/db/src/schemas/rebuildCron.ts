import { z } from 'zod';
import { groupIdSchema } from './groups';

/**
 * `GET /api/cron/rebuild` (M14.63): the daily fold that rates backfilled games.
 *
 * One line per group that had an unrated backfilled game when the cron looked; a group with
 * nothing waiting is not listed.
 *
 * - `rated`: the group was folded (after at most two re-runs on the fence).
 * - `blocked`: the guard said no (a live lobby, or a game in the last 15 minutes); tomorrow's run
 *   tries again.
 * - `fenced`: games kept landing through every re-run; tomorrow's run tries again.
 * - `deferred`: the run was out of time before this group's turn; tomorrow's run tries again.
 * - `failed`: the fold threw; the next group still ran.
 *
 * A `rated` line with a `reason` is a fold that wrote and also named a data problem (the
 * command's exit 1), such as the same player twice on a scoreboard.
 */
export const rebuildCronGroupSchema = z.object({
  groupId: groupIdSchema,
  status: z.enum(['rated', 'blocked', 'fenced', 'deferred', 'failed']),
  /** Games the fold rated, when it ran to the end. */
  ratedGames: z.number().int().nonnegative().nullable(),
  /** Unrated backfilled games the cron found waiting in this group. */
  pendingGames: z.number().int().positive(),
  /** Why it did not finish, when it did not. */
  reason: z.string().nullable(),
});

/**
 * The step after the folds: one record for somebody with two League accounts (web `lib/people/`). One line per
 * group it had work in, and never which accounts.
 *
 * - `moved`: the old account's rounds are the main account's now, and the group was folded.
 * - `returned`: the way back, the same way.
 * - `blocked`: the guard said no, or the running daily game is about one of the rounds; tomorrow's run tries again.
 * - `fenced`, `failed`: the fold did not finish and the rounds were put back; tomorrow's run tries again.
 * - `deferred`: the run was out of time before this group's turn.
 */
export const rebuildCronAccountSchema = z.object({
  groupId: groupIdSchema,
  status: z.enum(['moved', 'returned', 'blocked', 'fenced', 'deferred', 'failed']),
  /** Rounds that changed hands. Zero on a line that only finished an earlier run's fold. */
  rounds: z.number().int().nonnegative(),
  reason: z.string().nullable(),
});

export const rebuildCronResponseSchema = z.object({
  ok: z.literal(true),
  groups: z.array(rebuildCronGroupSchema),
  /** Absent on a run with nothing to move, which is every ordinary one. */
  accounts: z.array(rebuildCronAccountSchema).optional(),
});

export type RebuildCronGroup = z.infer<typeof rebuildCronGroupSchema>;
export type RebuildCronAccount = z.infer<typeof rebuildCronAccountSchema>;
export type RebuildCronResponse = z.infer<typeof rebuildCronResponseSchema>;
