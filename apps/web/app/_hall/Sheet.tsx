import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Everything a page has beyond its first screen (docs/05-design.md 16.4): a solid sheet that slides over
 * the hall. Its first line, `peek`, shows above the bottom bar from the start, so nobody has to guess
 * that there is more; keep it to a few words, or one row of controls.
 */
export function Sheet({
  peek,
  children,
  className,
}: {
  peek: ReactNode;
  children: ReactNode;
  /** The column inside: its width and its grid. */
  className?: string | undefined;
}) {
  return (
    <div data-slot="sheet" className="sheet">
      <div className="mx-auto w-full max-w-[1180px] px-(--gutter)">
        <div className="sheet-peek">{peek}</div>
      </div>
      <div className={cn('mx-auto w-full max-w-[1180px] px-(--gutter) pt-2 pb-10', className)}>
        {children}
      </div>
    </div>
  );
}
