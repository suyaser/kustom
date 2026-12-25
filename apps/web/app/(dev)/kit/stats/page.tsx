import { notFound } from 'next/navigation';
import type { StatsSearchParams } from '@/lib/stats/segment';
import { KitStats } from './KitStats';

/**
 * Dev-only: Stats, Records and Champions, on the hall's stage (M24) over sample games, which the shared
 * local stack has too few of. `?view=records` (default: the cup and its plaque) or `?view=champions`
 * (the three screens). `?window=last-week` is a thin week, `?window=this-week` the empty window;
 * `?mode=aram` a map nobody played; `?viewer=hana` signs a sample friend in (`hana`, `omar`, `iris`,
 * `karim`, `noor`, `theo` and their lane rivals in `sample.ts`); `?all=<list>` opens one list. 1v1 is
 * `/kit/versus`. A 404 in production.
 */
export default async function KitStatsPage({ searchParams }: { searchParams: Promise<StatsSearchParams> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const search = await searchParams;
  return <KitStats segment={search.view === 'champions' ? 'champions' : 'records'} search={search} />;
}
