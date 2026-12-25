'use client';

import { nextRated } from '@customs/core';
import { type ModeSlice, useModeSlice } from '@/lib/mode/clientStore';
import { nextGameLine } from '@/lib/mode/ruleCopy';
import { ruleChosenNotice } from '@/lib/mode/ruleNotices';

/**
 * `Next game: Fearless. Rated.` on the hall's middle screen (M24, 05-design.md 16.2). Read from the
 * client mode store like the card (M19.13), so an admin's pick changes both with no server render.
 */
export function ModeSaid({
  groupId,
  slice,
  readFailed = false,
}: {
  groupId: string;
  slice: ModeSlice;
  readFailed?: boolean;
}) {
  const { row } = useModeSlice(groupId, slice, true, readFailed);
  return (
    <p className="st-line" data-small="">
      {row.pending === null
        ? nextGameLine(row.standing, nextRated(row))
        : ruleChosenNotice(row.pending, nextRated(row))}
    </p>
  );
}
