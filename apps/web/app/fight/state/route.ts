import { FIGHT_HEADERS } from '@/lib/fight/headers';
import { readFightLive } from '@/lib/fight/live';
import { ORIGINAL_GROUP_SLUG } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';

// The service-role client and the session lookup keep this on Node.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The evening right now, for whoever is asking (`FightLive`): what the page reads when `group_live` moves. A
 * failed read is a 503, so an open page keeps the evening it shows instead of falling quiet.
 */
export async function GET(): Promise<Response> {
  const group = await requirePageGroup(ORIGINAL_GROUP_SLUG);
  try {
    return Response.json(await readFightLive(group), { headers: FIGHT_HEADERS });
  } catch (error) {
    console.error('fight: reading the evening failed', error);
    return Response.json({ ok: false, error: 'not ready' }, { status: 503, headers: FIGHT_HEADERS });
  }
}
