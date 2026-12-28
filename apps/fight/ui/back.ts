// Something lies over the page: the name sheet, or on a phone the window. The phone's Back closes it first and only then leads
// back. It is one step in the browser's own history, with the same address and a word in its state.
import { useEffect, useRef } from 'react';

/** What lies on top in this step of the history: `window`, `who`, or nothing. */
export const lies = (): string | undefined => (history.state as { over?: string } | null)?.over;
/** `open` lies over the page: Back calls `close`. Closed with its own button, the step is taken back too. */
export function useBack(open: boolean, close: () => void, name: string): void {
  const shut = useRef(close),
    was = useRef(open);
  shut.current = close;
  useEffect(() => {
    if (open) {
      if (lies() !== name) history.pushState({ ...(history.state as object | null), over: name }, '');
    } else if (was.current && lies() === name) history.back();
    was.current = open;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const f = () => {
      if (lies() !== name) shut.current();
    };
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, [open]);
}
