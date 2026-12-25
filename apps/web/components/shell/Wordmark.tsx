// Not `@/lib/nav`: that module's copy imports would ride into every page's first load (M19.18).
import { WORDMARK } from '@/lib/shellCopy';

/**
 * The KUSTOM lockup's mark (05-design.md 5.11, 7.1): a 5x22 `--primary-text` bar, the lamp, then the
 * six letters in the display face at its heaviest.
 */
export function Wordmark() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span aria-hidden="true" className="h-[22px] w-[5px] bg-primary-text" />
      <span className="font-display text-[1.875rem] leading-none font-black tracking-[0.005em] uppercase">
        {WORDMARK}
      </span>
    </span>
  );
}
