import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResetStage } from '@/app/_mode/ModeStage';
import { FEARLESS_RESET_TITLE, fearlessResetBody } from '@/lib/fearless/copy';
import { loadFearless } from '@/lib/fearless/load';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { loadTonightLobbyLock } from '@/lib/mode/tonightRead';
import { fearlessCounts } from '@/lib/mode/view';
import { groupHome } from '@/lib/nav';
import { createPublicClient } from '@/lib/publicClient';
import { tonightStart } from '@/lib/tonight/night';
import { resetBodyLobbies } from '@/lib/tonight/switcher';
import { currentViewerState } from '@/lib/viewer';

/**
 * `Reset fearless` without JavaScript (M14.30; 05-design.md 5.13 "No-JS"): the Mode card's Reset is
 * a link here, so a reset is never one tap away. The same question as the AlertDialog, on the hall's
 * middle screen since M24 (`ResetStage`), then a real POST to `/api/admin/fearless/reset` that comes
 * back to Tonight with its notice, and `Cancel` back to Tonight. Admins and the owner only: anybody
 * else gets a 404, and the route re-checks the session and the group before it writes anyway. With
 * JavaScript nobody lands here.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: `${FEARLESS_RESET_TITLE} | Kustom` },
  robots: { index: false },
};

export default async function ResetFearlessConfirm({ params }: { params: Promise<{ slug: string }> }) {
  const group = await requirePageGroup((await params).slug);
  const viewer = await currentViewerState(group.id);
  if (viewer.kind !== 'linked' || !viewer.isAdmin) notFound();

  const client = createPublicClient();
  // M22.6 (14.11): with two or more lobbies live, the question names them all.
  const [pool, lobby] = await Promise.all([
    loadFearless(client, group.id),
    loadTonightLobbyLock(client, group.id, tonightStart()),
  ]);
  const lobbies = lobby?.liveTables ?? 0;
  const banned = fearlessCounts(pool).banned;

  return (
    <ResetStage
      body={lobbies >= 2 ? resetBodyLobbies(banned, lobbies) : fearlessResetBody(banned)}
      action="/api/admin/fearless/reset"
      groupId={group.id}
      tonight={groupHome(group)}
    />
  );
}
