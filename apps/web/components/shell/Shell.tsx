import type { ReactNode } from 'react';
import { HallProvider } from '@/app/_hall/HallProvider';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { Footer } from './Footer';
import { NavPendingProvider, PendingMain } from './navPending';
import { SkipLink } from './SkipLink';
import { TabBar } from './TabBar';
import { type ShellAccount, TopBar } from './TopBar';

/**
 * The Kustom shell for one group's pages (M14.7; the hall since M24, 05-design.md 5.11 and 16). Mounted
 * by `app/(group)/g/[slug]/layout.tsx`. The 1.0 shell (`app/_shell`, the `(site)` pages) is gone
 * (M14.25); only `app/_shell/PageGroup.tsx`, the group context, is left there.
 *
 * DOM order: the skip link, the bar's `<nav aria-label="Main">` (fixed at the bottom, so its place in the
 * source does not move it on screen), the top bar, `<main id="main">`, the footer. Exactly one h1 per
 * page and it is the page's: the shell has none (the wordmark is never the h1, 6.3).
 *
 * The outer box is the hall's (`HallProvider`): the page surface, the room the fixed bar needs, and the
 * 3D room behind every tab. It stays mounted from tab to tab, so the camera walks and nothing reloads.
 *
 * M19.15 (05-design.md 5.9a): `NavPendingProvider` carries the tab a tap is waiting on, from the
 * probes in the bars' links to `PendingMain`, which draws that tab's frame after 300 ms. The page
 * itself stays a server component passed through as `children`.
 */
export interface ShellProps {
  children: ReactNode;
  group: PageGroup;
  /** Decided on the server from the session; draws `Admin`. The admin pages check again. */
  isAdmin: boolean;
  account: ShellAccount;
}

export function Shell({ children, group, isAdmin, account }: ShellProps) {
  return (
    <NavPendingProvider>
      <HallProvider className="flex min-h-svh flex-col bg-page pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] text-foreground">
        <SkipLink />
        <TabBar group={group} />
        <TopBar group={group} isAdmin={isAdmin} account={account} />
        {/* `<main id="main">`, with the pending frame of a slow tab tap (5.9a, M19.15). */}
        <PendingMain>{children}</PendingMain>
        <Footer inGroup />
      </HallProvider>
    </NavPendingProvider>
  );
}
