import { loadFightFacts } from '@/lib/fight/facts';
import { FIGHT_HEADERS } from '@/lib/fight/headers';
import { readFightLive } from '@/lib/fight/live';
import { ORIGINAL_GROUP_SLUG } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';

// The service-role client and the session lookup keep this on Node.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `{ facts, live }`: everything the page works from, read again after a round is over. The evening is read
 * first, so the facts are never older than the result it names. A failed read is a 503 and the page keeps what
 * it has.
 */
export async function GET(): Promise<Response> {
  const group = await requirePageGroup(ORIGINAL_GROUP_SLUG);
  try {
    const live = await readFightLive(group);
    const facts = await loadFightFacts(group);
    return Response.json({ facts, live }, { headers: FIGHT_HEADERS });
  } catch (error) {
    console.error('fight: reading everything again failed', error);
    return Response.json({ ok: false, error: 'not ready' }, { status: 503, headers: FIGHT_HEADERS });
  }
}
