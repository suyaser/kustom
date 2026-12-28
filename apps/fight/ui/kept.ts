// The page starts again in place whenever the truth changes: somebody says a lane, the teams stand, the result is in. Nobody may lose
// what they were in the middle of. What is open or half done is kept here from one start to the next, and no start comes under a hand.
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

type Open = Map<string, { x: unknown }>;
const G = globalThis as { __OPEN?: Open; __LEFT?: number; __TOUCH?: number; __FEELS?: WeakSet<Document> };

/** What stood open when the program before this one went. It counts until the new pictures hang and a moment longer: whoever opens the same thing
 *  later finds it closed. */
const was: Open = G.__OPEN && Date.now() - (G.__LEFT ?? 0) < 9000 ? G.__OPEN : new Map(),
  open: Open = (G.__OPEN = new Map());
let until = Date.now() + 3000,
  hanging = 0;
/** A new picture is being painted, and nobody knows how long this computer takes for it. The answer says that it hangs. */
export const painting = (): (() => void) => {
  let on = true;
  hanging += 1;
  until = Infinity;
  return () => {
    if (!on) return;
    on = false;
    hanging -= 1;
    if (!hanging) until = Date.now() + 1500;
  };
};
export const kept = <T>(name: string, first: T): T =>
  was.has(name) && Date.now() < until ? (was.get(name)!.x as T) : first;
export const keep = (name: string, x: unknown): void => {
  was.delete(name);
  open.set(name, { x });
};
/** Done with it: everything whose name begins like this is closed after the next start. */
export const drop = (begin: string): void => {
  for (const m of [open, was]) for (const k of [...m.keys()]) if (k.startsWith(begin)) m.delete(k);
};
/** For everything this program hangs on the window or the document: it comes down when the program goes. One that stays keeps the whole old
 *  program in memory, and in a long evening that is a hundred of them. */
const end = new AbortController();
export const going = end.signal;
/** This program goes. What the next one has to know lies in `open`; what nobody took up yet goes along. */
export const leave = (): void => {
  end.abort();
  G.__LEFT = Date.now();
  if (Date.now() < until) for (const [k, v] of was) if (!open.has(k)) open.set(k, v);
};
/** useState that outlives a new start in place. Closed by itself (another page, the other side of the window) it is forgotten as ever. What comes
 *  down because the whole program goes was not closed: two starts can follow each other so quickly that the one in between never hung. */
export function useKept<T>(name: string, first: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [x, set] = useState<T>(() =>
    was.has(name) && Date.now() < until
      ? (was.get(name)!.x as T)
      : typeof first === 'function'
        ? (first as () => T)()
        : first,
  );
  useEffect(() => {
    const mine = { x };
    was.delete(name);
    open.set(name, mine);
    return () => {
      if (!going.aborted && open.get(name) === mine) open.delete(name);
    };
  }, [name, x]);
  return [x, set];
}

/** From here on the page notices when a hand moves in this document: the page's own, or the small window's. */
export function feel(d: Document): void {
  const feels = (G.__FEELS ??= new WeakSet());
  if (feels.has(d)) return;
  feels.add(d);
  const f = () => {
    G.__TOUCH = Math.max(G.__TOUCH ?? 0, Date.now());
  };
  for (const e of ['keydown', 'pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchmove'])
    d.addEventListener(e, f, { capture: true, passive: true });
}
/** For so many milliseconds nobody has typed, pressed or moved the mouse. */
export const resting = (): number => Date.now() - (G.__TOUCH ?? 0);
/** Something runs that must not be cut short. As long as that counts as a hand that moves. */
export const busy = (ms: number): void => {
  G.__TOUCH = Math.max(G.__TOUCH ?? 0, Date.now() + ms);
};
