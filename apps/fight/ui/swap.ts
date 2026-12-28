/**
 * The page starts again in place whenever the truth changes: the draw, the result, somebody saying who they are, a new champion.
 * The old picture stays on the wall until the new one hangs. No black in between, and whoever was reading stays where they were.
 *
 *   stepAside(box, root)   the old program, on its way out: its picture stays, a new empty wall stands behind it
 *   arrive(box)            the new program, after its first render: when its pictures are there the old one comes down
 *   whenHung(win, box, done)   the same waiting for the small window
 *   holdHand, giveHand     whoever is typing goes on typing, in the page and in the small window
 */
import { createRoot, type Root } from 'react-dom/client';
import { stopClock } from './clock';
import { going, painting } from './kept';

interface Old {
  root: Root;
  box: HTMLElement;
}
let up = 0;
/** React hangs one listener on the document and never takes it down. With it the whole program stays in memory after every new start, so it goes
 *  with the root. When the last picture of a program that has gone comes down, its clock stops as well. */
export function hang(box: HTMLElement): Root {
  const d = box.ownerDocument,
    own: [string, EventListenerOrEventListenerObject, (boolean | AddEventListenerOptions)?][] = [];
  Object.defineProperty(d, 'addEventListener', {
    configurable: true,
    value: (...a: (typeof own)[number]) => {
      own.push(a);
      Document.prototype.addEventListener.apply(d, a);
    },
  });
  let root: Root;
  try {
    root = createRoot(box);
  } finally {
    delete (d as { addEventListener?: unknown }).addEventListener;
  }
  const down = root.unmount.bind(root);
  up += 1;
  let on = true;
  root.unmount = () => {
    if (!on) return;
    on = false;
    down();
    for (const [k, f, o] of own) d.removeEventListener(k, f, o);
    up -= 1;
    if (!up && going.aborted) setTimeout(stopClock, 1000);
  };
  return root;
}
const held = globalThis as {
  __OLD?: Old | null;
  __HANDS?: WeakMap<Document, Hand>;
  __PICS?: { store: Map<string, unknown>; done: Map<string, unknown> };
};
const HIDDEN = 'position:absolute;top:0;left:0;right:0;visibility:hidden';

/** The new picture is painted, and every photo that was asked for is there, three looks in a row; never longer than `most`. Nobody looking: as soon as it is painted.
 *  The time begins when something is painted, not when the painting begins: a computer that is busy with a game needs longer than that for the
 *  painting alone. Then the old picture came down in front of an empty wall, and took the word along that somebody was typing. */
export function whenHung(win: Window, box: HTMLElement, done: () => void, most = 800): void {
  let calm = 0,
    bare = 0,
    since = 0;
  const hangs = painting(),
    end = () => {
      hangs();
      done();
    };
  const all = () => {
    const p = held.__PICS;
    return !p || [...p.store.keys()].every((k) => p.done.has(k));
  };
  const look = () => {
    if (going.aborted) return; // the truth changed once more and this program has gone: the old picture is not its business any longer, the next one takes it down
    if (win.closed) return end();
    if (!since && (box.querySelector('.page > * > *, .corner > *, .safe') || (bare += 1) > 200))
      since = Date.now();
    calm = since && all() ? calm + 1 : 0;
    if (since && (calm > 2 || win.document.hidden || Date.now() - since > most)) end();
    else win.setTimeout(look, 30);
  };
  win.setTimeout(look, 30);
}

/* What somebody is typing goes along: the word, the cursor, and the letters that come while one picture hands over to the next. */
interface Hand {
  /** what had the keyboard */ tag: string;
  name: string;
  text: string;
  from: number;
  to: number /** a letter came meanwhile */;
  more: boolean;
  stop: () => void;
}
const nameOf = (e: Element): string =>
  e.getAttribute('aria-label') ?? (e.id || (e.textContent ?? '').trim().slice(0, 60));
/** The old picture is on its way out: from here on every letter is caught. */
export function holdHand(box: HTMLElement): void {
  const d = box.ownerDocument,
    all = (held.__HANDS ??= new WeakMap());
  if (all.has(d)) return; // still the same word: the picture between the two never hung
  const e = d.activeElement as HTMLInputElement | null,
    on = !!e && e !== d.body && box.contains(e),
    field = on && e!.tagName === 'INPUT',
    mine = field || (on && e!.matches(':focus-visible')),
    end = field ? e!.value.length : 0;
  const t: Hand = {
    tag: mine ? e!.tagName : '',
    name: mine ? nameOf(e!) : '',
    text: field ? e!.value : '',
    from: field ? (e!.selectionStart ?? end) : 0,
    to: field ? (e!.selectionEnd ?? end) : 0,
    more: false,
    stop: () => d.removeEventListener('keydown', key, true),
  };
  // the old picture still shows every letter, in the field that has it or the one that takes letters from anywhere
  const shown = field ? e! : box.querySelector<HTMLInputElement>('input[data-anywhere]');
  const key = (k: KeyboardEvent) => {
    if (
      k.ctrlKey ||
      k.metaKey ||
      k.altKey ||
      (k.key.length === 1 ? k.key === ' ' && !field : k.key !== 'Backspace' || !field)
    )
      return;
    k.preventDefault();
    k.stopImmediatePropagation();
    if (k.key.length === 1) {
      t.text = t.text.slice(0, t.from) + k.key + t.text.slice(t.to);
      t.from += 1;
      t.more = true;
    } else {
      const at = t.from === t.to ? Math.max(0, t.from - 1) : t.from;
      t.text = t.text.slice(0, at) + t.text.slice(t.to);
      t.from = at;
    }
    t.to = t.from;
    if (shown) shown.value = t.text;
  };
  d.addEventListener('keydown', key, true);
  all.set(d, t);
}
/** The new picture hangs: the word is in its field, and the cursor where it was. Letters nobody had a field for go to the one that takes them from anywhere. */
export function giveHand(box: HTMLElement): void {
  const d = box.ownerDocument,
    t = held.__HANDS?.get(d);
  if (!t) return;
  held.__HANDS!.delete(d);
  t.stop();
  const to =
    (t.tag
      ? [...box.querySelectorAll<HTMLElement>(t.tag)].filter((e) => nameOf(e) === t.name).at(-1)
      : undefined) ?? (t.more ? box.querySelector<HTMLElement>('input[data-anywhere]') : null);
  if (!to) return;
  const f = to.tagName === 'INPUT' ? (to as HTMLInputElement) : null;
  // React hears of a new value only when it is written past its own hand
  if (f && f.value !== t.text) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), 'value')!.set!.call(f, t.text);
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }
  to.focus({ preventScroll: true });
  f?.setSelectionRange(t.from, t.to);
}

export function stepAside(box: HTMLElement, root: Root): void {
  holdHand(box);
  const wall = document.createElement('div');
  if (held.__OLD) {
    box.after(wall);
    root.unmount();
    box.remove();
  } // this one never hung: the one before it stays up
  else {
    held.__OLD = { root, box };
    box.removeAttribute('id');
    box.inert = true;
    box.setAttribute('aria-hidden', 'true');
    box.after(wall);
  }
  wall.id = 'app';
  wall.style.cssText = HIDDEN;
}

export function arrive(box: HTMLElement): void {
  const old = held.__OLD;
  if (!old) return;
  whenHung(window, box, () => {
    if (held.__OLD !== old || document.getElementById('app') !== box) return; // the truth changed once more meanwhile
    held.__OLD = null;
    const y = scrollY;
    old.root.unmount();
    old.box.remove();
    box.removeAttribute('style');
    scrollTo(0, y);
    giveHand(box);
  });
}
