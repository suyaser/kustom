'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { SORT_LABEL, SORT_SUBMIT, sortOptionLabel } from '@/lib/board/copy';
import { BOARD_SORTS, type BoardSort } from '@/lib/board/order';
import type { WindowKind } from '@/lib/night';

/**
 * The board's sort (STRATEGY §6(b)): a native select in a GET form (05-design 5.0, "keep native"),
 * so the URL owns the state and it works without JavaScript. With JavaScript, choosing an option
 * submits the form; without it, the `Sort` button inside `<noscript>` does.
 *
 * On a week the default option reads `Points` (M14.57: week boards rank by net points); the URL
 * value is `rating` on every window. The window rides along as a hidden field, and the page resets to 1 (a new order starts at the
 * top).
 *
 * One row, label beside the select (M24, docs/05-design.md 16.4): it is the sheet's first line, over
 * the list it sorts. `action` may end in `#id`: a GET form keeps it, so the sorted list is on screen.
 */
export function SortSelect({
  action,
  window,
  sort,
}: {
  action: string;
  window: WindowKind;
  sort: BoardSort;
}) {
  return (
    <form method="get" action={action} className="flex min-w-0 shrink-0 items-center gap-2 font-sans">
      <input type="hidden" name="window" value={window} />
      <Label htmlFor="board-sort" className="whitespace-nowrap">
        {SORT_LABEL}
      </Label>
      <NativeSelect
        id="board-sort"
        name="sort"
        defaultValue={sort}
        className="w-auto"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {BOARD_SORTS.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {sortOptionLabel(option, window)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <noscript>
        <Button type="submit" variant="secondary">
          {SORT_SUBMIT}
        </Button>
      </noscript>
    </form>
  );
}
