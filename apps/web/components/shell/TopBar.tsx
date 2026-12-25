'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { ADMIN_TAB_LABEL, groupHome, groupHref } from '@/lib/nav';
import { SIGN_IN_LABEL } from '@/lib/shellCopy';
import { cn } from '@/lib/utils';
import { LinkPendingProbe, useNavPending } from './navPending';
import { ThemeToggle } from './ThemeToggle';
import { Wordmark } from './Wordmark';

export type ShellAccount = 'anonymous' | 'signed-in';

/**
 * The top bar (05-design.md 5.11; M24, 16.5). 60px, not sticky. Over the hall it has no surface of its
 * own (`hall.css`); on a page without a stage it is a plain `--card` bar.
 *
 * - The lockup: `KUSTOM`, then the group's name, one link to the group's tonight page. The name is
 *   printed as typed and wraps between words, never mid-word (a single word too wide for the room ends
 *   in an ellipsis, full name in `title`). No switcher, and no tabs: the five places are the bar at the
 *   bottom, at every width.
 * - At the far end the Day / Night toggle (M14.47) and, from 1024px, `Admin` for this group's admins and
 *   `Sign in` for a signed-out visitor, a real POST form (no JavaScript needed). Below 1024 both live on
 *   You. Account menus are banned (5.0); You is a page.
 */
export function TopBar({
  group,
  isAdmin,
  account,
}: {
  group: PageGroup;
  isAdmin: boolean;
  account: ShellAccount;
}) {
  const pathname = usePathname();
  const admin = isAdmin ? groupHref(group, { page: 'admin' }) : null;
  const adminCurrent = admin !== null && (pathname === admin || pathname.startsWith(`${admin}/`));
  const { pendingTab } = useNavPending();

  return (
    <header data-slot="top-bar" className="pt-[env(safe-area-inset-top)]">
      {/* flex-wrap (large text): at 200% text the lockup, the toggle and `Sign in` no longer fit one
          line; they wrap to new lines instead of squeezing the group name to a letter per line and
          pushing the page sideways. At 100% they fit, so the bar is unchanged. */}
      <div className="flex min-h-(--topbar-h) w-full flex-wrap items-center gap-x-4 px-(--gutter)">
        <Link
          href={groupHome(group)}
          className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 rounded-control py-2"
        >
          <Wordmark />{' '}
          {/* When the name has less than 8em beside KUSTOM (200% text) it drops to its own line, full
              width. It wraps between words; only a single word wider than the bar ends in an ellipsis,
              never a mid-word break (05-design 14.13 item 7). The full name stays in the text and title. */}
          <span
            title={group.name}
            className="min-w-0 grow basis-[8em] overflow-hidden text-sm leading-snug font-semibold text-ellipsis"
          >
            {group.name}
          </span>
        </Link>

        {admin === null ? null : (
          <Link
            prefetch="auto"
            href={admin}
            aria-current={adminCurrent ? 'page' : undefined}
            data-pending={!adminCurrent && pendingTab === 'admin-nav' ? '' : undefined}
            className={cn(
              'hidden min-h-11 items-center rounded-control px-3 font-semibold hover:bg-accent lg:flex',
              'aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-4',
              'data-pending:bg-accent',
            )}
          >
            <LinkPendingProbe tab="admin-nav" current={adminCurrent} />
            {ADMIN_TAB_LABEL}
          </Link>
        )}

        {/* Day / Night at every width (M14.47). */}
        <ThemeToggle />

        {account === 'anonymous' ? (
          <form action="/auth/signin" method="post" className="hidden lg:block">
            <input type="hidden" name="next" value={pathname} />
            <button
              type="submit"
              className="flex min-h-11 cursor-pointer items-center rounded-control bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90"
            >
              {SIGN_IN_LABEL}
            </button>
          </form>
        ) : null}
      </div>
    </header>
  );
}
