import type { Metadata } from 'next';
import { type ReactNode, Suspense } from 'react';
import { JoinedNotice } from '@/app/join/_components/JoinedNotice';
import { FightShell } from '@/components/shell/FightShell';
import { Shell } from '@/components/shell/Shell';
import { isUnlinkedCreator } from '@/lib/admin/groupAdminPage';
import { joinPitch } from '@/lib/groups/pageCopy';
import { isOriginalGroup } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { currentViewerState } from '@/lib/viewer';
import { PageGroupProvider } from '../../../_shell/PageGroup';

/**
 * One group's pages: `/g/<slug>` and everything under it, in the Kustom 2.0 shell (M14.7; the group
 * resolution is M13.9's).
 *
 * The slug is resolved first (`requirePageGroup`): an unknown one is a 404 (`../not-found.tsx`, the
 * unknown-group page), and a uuid that names a game is a 308 to that game's page, before any markup is
 * sent. The group is then the shell's (its name, every link, `Admin` for its admins) and every client
 * component's below (`PageGroupProvider`).
 *
 * The original group's front page is a site of its own look (`app/fight/route.ts`), so its other pages wear
 * that look too: `FightShell` instead of `Shell`. Nothing else here differs between the groups.
 *
 * Public by link: nothing here needs a session. A session only adds `Admin` for an admin and turns
 * the desktop `Sign in` into the account link.
 */
/**
 * Every group page's description names the group (M14.42, scene-walk gap 9): the join page's own
 * pitch, `<Group> uses Kustom to pick fair teams for your customs.`, instead of the root's generic
 * line. Pages set their own titles (`groupPageTitle`).
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const group = await requirePageGroup((await params).slug);
  return { description: joinPitch(group.name) };
}

export default async function GroupLayout({
  children,
  panel,
  params,
}: {
  children: ReactNode;
  /** M14.30: the `@panel` slot, where `(.)mode` overlays the mode panel on a soft navigation. */
  panel: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // The slug, then one verified session lookup for this group (`session_player`: the session, the
  // player and the role together). The token check is local, so there is nothing worth starting
  // beside the slug lookup; both are React-cached, so the page and its metadata join these reads.
  const group = await requirePageGroup(slug);
  const viewer = await currentViewerState(group.id);
  // M14.51: the group's creator before they link gets `Admin` too (only they pay for the read).
  const isAdmin =
    (viewer.kind === 'linked' && viewer.isAdmin) ||
    (viewer.kind === 'unlinked' && (await isUnlinkedCreator(group)));
  const frame = {
    group,
    isAdmin,
    account: viewer.kind === 'anonymous' ? 'anonymous' : 'signed-in',
  } as const;
  const inside = (
    <>
      {/* `You're in.` after a join (M14.21); renders nothing without `?joined=1`. */}
      <Suspense fallback={null}>
        <JoinedNotice />
      </Suspense>
      {children}
      {panel}
    </>
  );

  return (
    <PageGroupProvider group={group}>
      {isOriginalGroup(group) ? (
        <FightShell {...frame}>{inside}</FightShell>
      ) : (
        <Shell {...frame}>{inside}</Shell>
      )}
    </PageGroupProvider>
  );
}
