import type { Route } from 'next';
import { redirect } from 'next/navigation';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { hasMoved } from '@/lib/skin/moved';
import { type KeptQuery, tapePlace } from '@/lib/skin/places';
import { parseStatsParams } from '@/lib/stats/segment';
import { renderStatsSegment, type StatsRouteProps, statsMetadata } from '../../../../../_stats/render';

/**
 * Stats → Versus (M14.17). The shared route body is `app/_stats/render.tsx`. The original group's pair is
 * the tape on its front page (`lib/skin/places.ts`).
 */
export const dynamic = 'force-dynamic';

export function generateMetadata(props: StatsRouteProps) {
  return statsMetadata('versus', props);
}

export default async function StatsVersusPage(props: StatsRouteProps) {
  const query = await props.searchParams;
  if (await hasMoved(await requirePageGroup((await props.params).slug), query as KeptQuery)) {
    const { a, b } = parseStatsParams('versus', query);
    redirect(tapePlace(a, b) as Route);
  }
  return renderStatsSegment('versus', props);
}
