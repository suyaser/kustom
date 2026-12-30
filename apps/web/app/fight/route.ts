import { loadDuelBoardOrNone } from '@/lib/duel/load';
import { tellCupsOf } from '@/lib/duel/tellCup';
import { BUILD } from '@/lib/fight/build';
import { loadFightFacts } from '@/lib/fight/facts';
import { FIGHT_HEADERS } from '@/lib/fight/headers';
import { loadFightLive } from '@/lib/fight/live';
import { type FightPage, fightDocument } from '@/lib/fight/page';
import { ORIGINAL_GROUP_SLUG } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { moveWaitingRounds } from '@/lib/people/moveWaiting';
import { readPublicSupabaseEnv } from '@/lib/publicEnv';

// The service-role client and the session lookup keep this on Node.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Room for what {@link moveWaitingRounds} does after the answer: the rebuild cron's ceiling. */
export const maxDuration = 60;

/** The Tonight page of before, at its own address (`next.config.ts` leaves `?classic` alone). */
const CLASSIC = `/g/${ORIGINAL_GROUP_SLUG}?classic=1`;

const OWN_PAGE = 'This address is a page of its own.';

/**
 * Fight Night: the whole page as one HTML document, outside the app's layouts. `/g/customs` is rewritten here.
 *
 * - An old page's `<Link>` or prefetch asks for this address with the `rsc` header. This is not a page of that
 *   router, so the answer is one line of text at once: the router then opens the address as a normal page load.
 * - When the facts cannot be read, the visitor gets the Tonight page of before. Nobody sees a broken page.
 */
export async function GET(request: Request): Promise<Response> {
  if (request.headers.has('rsc')) return new Response(OWN_PAGE, { headers: FIGHT_HEADERS });

  const group = await requirePageGroup(ORIGINAL_GROUP_SLUG);
  let page: FightPage;
  try {
    const env = readPublicSupabaseEnv();
    const reads = { facts: loadFightFacts(group), live: loadFightLive(group) };
    const duels = loadDuelBoardOrNone(group, reads, () => tellCupsOf(group.id, request));
    const [facts, live, duel] = await Promise.all([reads.facts, reads.live, duels]);
    // The facts can be a moment behind a result that just landed. The page sees that and says so
    // (`LATE` in the front page's own source), then asks again.
    page = {
      facts,
      live,
      duel,
      env: { url: env.NEXT_PUBLIC_SUPABASE_URL, key: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, group: group.id },
    };
  } catch (error) {
    console.error('fight: the page could not be made, showing the classic one', error);
    return new Response(null, { status: 307, headers: { ...FIGHT_HEADERS, Location: CLASSIC } });
  }
  moveWaitingRounds(request);
  return new Response(fightDocument(group, page, { build: BUILD, classic: CLASSIC }), {
    headers: { ...FIGHT_HEADERS, 'Content-Type': 'text/html; charset=utf-8' },
  });
}
