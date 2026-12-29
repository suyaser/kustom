import { afterResponse } from '../afterResponse';
import { invalidateGroup } from '../cache/tags';
import { withLiveSignal } from '../live/bump';
import { siteMetadataBase } from '../og/meta';
import { getServiceClient } from '../supabase';
import { moveRounds } from './moveRounds';

/**
 * A one-off for the entries of December 2026 (`sameAccounts.ts`): their rounds move with the first visit after the
 * deploy, not with the next daily rebuild. From {@link UNTIL} on this does nothing and the file can go. The date
 * leaves two weeks for the second entry to be merged.
 *
 * - The visitor has the page already: the work starts after the answer.
 * - One look per server. An entry whose rounds have moved is two small reads and no write, whatever another waits for.
 * - Only at the site's own address. A preview of a branch has another one, and never writes.
 * - Two servers at the same moment: the rounds go to one of them, the other stops (`moveRounds.ts`).
 * - A live lobby, a game in the last fifteen minutes or a run that was cut off: the daily rebuild does it.
 */
export const UNTIL = Date.parse('2027-01-12T00:00:00Z');

/** The rebuild cron's own: no group starts after this many milliseconds. */
const START_BUDGET_MS = 30_000;

let looked = false;

export function moveWaitingRounds(request: Request): void {
  if (looked || Date.now() >= UNTIL) return;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (host !== siteMetadataBase().host) return;
  looked = true;
  afterResponse(async () => {
    const started = Date.now();
    const client = getServiceClient();
    const lines = await withLiveSignal(client, (live) =>
      moveRounds(client, {
        elapsedMs: () => Date.now() - started,
        startBudgetMs: START_BUDGET_MS,
        live,
        onlyWaiting: true,
      }),
    );
    for (const { groupId } of lines) invalidateGroup(groupId, ['stats', 'games']);
  });
}
