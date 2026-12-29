import { loadDuelBoard } from '@/lib/duel/load';
import { FIGHT_HEADERS } from '@/lib/fight/headers';
import { ORIGINAL_GROUP_SLUG } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';

// The service-role client and the session lookup keep this on Node.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The Rift Duel right now, for whoever is asking (core's `DuelBoard`): what the page reads when `group_live` says
 * `duel` or `game`, and when the clock has changed something. `{ board: null }` where there are no duels. A failed
 * read is a 503, so an open page keeps what it shows.
 */
export async function GET(): Promise<Response> {
  const group = await requirePageGroup(ORIGINAL_GROUP_SLUG);
  try {
    return Response.json({ board: await loadDuelBoard(group) }, { headers: FIGHT_HEADERS });
  } catch (error) {
    console.error('fight: reading the duels failed', error);
    return Response.json({ ok: false, error: 'not ready' }, { status: 503, headers: FIGHT_HEADERS });
  }
}
