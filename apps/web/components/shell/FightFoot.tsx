import type { Route } from 'next';
import Link from 'next/link';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { groupHref } from '@/lib/nav';
import { GET_KUSTOM_LABEL, HOW_THE_BOT_DECIDES_LABEL, WHATS_KUSTOM_LABEL } from '@/lib/shellCopy';
import {
  DAILY_PAGE_LABEL,
  HOST_LABEL,
  HOST_MODE_LABEL,
  HOST_TOOLS_LABEL,
  MORE_PAGES_LABEL,
} from '@/lib/skin/copy';
import { KUSTOM_PAGES } from '@/lib/skin/places';
import { STATS_LABEL } from '@/lib/stats/copy';
import { FightNotice } from './FightNotice';

const BASE = `/g/${ORIGINAL_GROUP.slug}`;

/**
 * The foot of the group's front page: Riot's notice, the host's two pages for a host, and every page that
 * is not one of the seven places. `Mode` is a plain link so it opens as the page: a soft navigation would lay
 * it over this one (`@panel/(.)mode`).
 */
export function FightFoot({ isAdmin }: { isAdmin: boolean }) {
  return (
    <footer className="skin-foot">
      <FightNotice />
      <div className="skin-foot-links">
        {isAdmin ? (
          <nav aria-label={HOST_LABEL} className="skin-host">
            <b aria-hidden="true">{HOST_LABEL}</b>
            <a href={`${BASE}/mode`}>{HOST_MODE_LABEL}</a>
            <Link href={`${BASE}/admin` as Route}>{HOST_TOOLS_LABEL}</Link>
          </nav>
        ) : null}
        <nav aria-label={MORE_PAGES_LABEL}>
          <Link href={groupHref(ORIGINAL_GROUP, { page: 'stats' }) ?? '/'}>{STATS_LABEL}</Link>
          <Link href={groupHref(ORIGINAL_GROUP, { page: 'mystery' }) ?? '/'}>{DAILY_PAGE_LABEL}</Link>
          <Link href={KUSTOM_PAGES['/how'] as Route}>{HOW_THE_BOT_DECIDES_LABEL}</Link>
          <Link href={KUSTOM_PAGES['/download'] as Route}>{GET_KUSTOM_LABEL}</Link>
          <Link href={KUSTOM_PAGES['/about'] as Route}>{WHATS_KUSTOM_LABEL}</Link>
        </nav>
      </div>
    </footer>
  );
}
