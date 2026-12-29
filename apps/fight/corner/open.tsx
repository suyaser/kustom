// Opens the Corner in Chrome's own small always-on-top window (Document Picture-in-Picture: Chrome and Edge 116, Firefox 151).
// It is a page of this site in an ordinary browser window. It needs a click, cannot outlive the page it was opened from, touches nothing else.
// That page is not the site itself but a little window of its own (own.tsx), so the site can be closed and the window stays.
//
//   onClick: void openCorner(<Corner />).then((how) => { if (how === 'page') showItAsAFullPage(); });
//
// 'page' means: this browser has no such window (phones, Safari, inside a frame) or refused it.
import type { Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { sound } from '../sound/sound';
import { giveHand, hang, holdHand, whenHung } from '../ui/swap';
import { feel, going } from '../ui/kept';

interface SmallWindows {
  requestWindow(o?: { width?: number; height?: number }): Promise<Window>;
}
interface Up {
  win: Window;
  root: Root;
  box: HTMLElement /** the picture before this one, until this one hangs */;
  old?: { root: Root; box: HTMLElement } | null;
}
const W = globalThis as { __PIP?: Up | null; __FAR?: boolean; __BORN?: number; __BACK?: boolean };
let up: Up | null = null;
const watchers = new Set<() => void>(),
  tell = () => {
    for (const f of [...watchers]) f();
  };
const phone = () => matchMedia('(pointer: coarse) and (max-width: 900px)').matches,
  small = () => (window as Window & { documentPictureInPicture?: SmallWindows }).documentPictureInPicture;
/** This browser can put a small window on top of everything. On a phone it is a page of its own, also where the browser would have such a window. */
export const canPin = (): boolean => !!small() && window.top === window && !phone();

/** This page is the little window that carries the one on top. */
export const OWN = location.hash.startsWith('#corner/own');
/** Brings it up, or to the front when it is there. False: the browser did not let us, then the window opens from this page as before. */
export function openOwn(): boolean {
  if (OWN || phone() || window.top !== window) return false;
  const s = screen as Screen & { availLeft?: number; availTop?: number },
    w = window.open(
      `${location.pathname}${location.search}#corner/own`,
      'kustom-window',
      `popup,width=440,height=${Math.min(780, s.availHeight - 90)},left=${(s.availLeft ?? 0) + s.availWidth - 480},top=${(s.availTop ?? 0) + 40}`,
    );
  if (!w) return false;
  w.focus();
  return true;
}
/** That little window is another page. It says when it is in sight (or carries the one on top), so that this one keeps quiet: no sound and no alert
 *  comes twice. There is one of them: the younger one stays. */
let far = !OWN && !!W.__FAR;
export const cornerIsFar = (): boolean => far;
const line = typeof BroadcastChannel === 'function' ? new BroadcastChannel('kustom-window') : null;
if (line) {
  const born = (W.__BORN ??= Date.now() + Math.random()),
    say = (what: 'who' | 'here' | 'gone') => {
      if (!going.aborted) line.postMessage({ what, born });
    },
    seen = () => say(document.hidden && !W.__PIP ? 'gone' : 'here'),
    hear = (on: boolean) => {
      if (far !== on) {
        W.__FAR = far = on;
        tell();
      }
    };
  let t = 0;
  const ask = () => {
    say('who');
    clearTimeout(t);
    t = window.setTimeout(() => hear(false), 800);
  };
  line.onmessage = ({ data }: MessageEvent<{ what: string; born: number }>) => {
    if (data.born === born) return;
    if (OWN) {
      if (data.what === 'who') seen();
      else if (data.what === 'here' && data.born > born) window.close();
    } else if (data.what !== 'who') {
      clearTimeout(t);
      hear(data.what === 'here');
    }
  };
  if (OWN) {
    seen();
    watchers.add(seen);
    addEventListener('pagehide', () => say('gone'), { signal: going });
  } else ask();
  document.addEventListener('visibilitychange', OWN ? seen : ask, { signal: going });
  going.addEventListener('abort', () => {
    clearTimeout(t);
    line.close();
  });
}

/** For a page that wants to stay quiet or say "it is open" while the small window is up. Fits useSyncExternalStore. */
export const cornerIsNear = (): boolean => !!W.__PIP && !W.__PIP.win.closed; // also in the blink between two programs
export const cornerIsOpen = (): boolean => cornerIsNear() || far;
export const watchCorner = (f: () => void): (() => void) => {
  watchers.add(f);
  return () => {
    watchers.delete(f);
  };
};
export const closeCorner = (): void => up?.win.close();
/** How it was closed. "Back to tab" in its frame brings this page to the front first, its X does not. */
export const wantedBack = (): boolean => !!W.__BACK;
const went = () => {
  W.__BACK = document.hasFocus();
};

export async function openCorner(node: ReactNode): Promise<'window' | 'page'> {
  if (up && !up.win.closed) {
    up.root.render(node);
    up.win.focus();
    return 'window';
  }
  const api = small();
  if (!api || !canPin()) return 'page';
  let win: Window;
  try {
    win = await api.requestWindow({ width: 420, height: 700 });
  } catch {
    return 'page';
  }
  const doc = win.document,
    here = document.documentElement,
    box = doc.createElement('div');
  doc.documentElement.lang = here.lang || 'en';
  doc.documentElement.className = here.className;
  doc.title = 'Kustom';
  const fit = doc.createElement('meta');
  fit.name = 'viewport';
  fit.content = 'width=device-width, initial-scale=1';
  doc.head.append(fit);
  // the page's own styles and fonts; addresses are made whole, because the new window has none of its own
  const whole = (css: string) =>
    css.replace(
      /url\(\s*(["']?)(?!data:|blob:|https?:|file:|#)([^"')]+)\1\s*\)/g,
      (_, q: string, to: string) => `url(${q}${new URL(to, document.baseURI).href}${q})`,
    );
  for (const s of document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')) {
    if (s instanceof HTMLLinkElement) {
      const l = doc.createElement('link');
      l.rel = 'stylesheet';
      l.href = s.href;
      doc.head.append(l);
    } else {
      const c = doc.createElement('style');
      c.textContent = whole(s.textContent ?? '');
      doc.head.append(c);
    }
  }
  doc.body.style.cssText = 'margin:0;overflow:hidden;background:#0d0b0c';
  box.style.cssText = 'position:fixed;inset:0';
  doc.body.append(box);
  feel(doc);
  // letters are measured, so the fonts come first (but nobody waits for them longer than a second)
  await Promise.race([
    Promise.allSettled(['900 40px Any', '800 20px Arc', '20px Box'].map((f) => doc.fonts.load(f, 'AWz9ç'))),
    new Promise((r) => win.setTimeout(r, 1000)),
  ]);
  if (win.closed) return 'window';
  const root = hang(box);
  up = W.__PIP = { win, root, box };
  root.render(node);
  tell();
  win.addEventListener(
    'pagehide',
    () => {
      went();
      const now = W.__PIP;
      W.__PIP = null;
      up = null;
      now?.old?.root.unmount();
      now?.root.unmount();
      sound.stop();
      tell();
    },
    { once: true },
  );
  return 'window';
}

/** A new round starts the page anew in place. The small window stays where the player put it: the old picture goes, the new one comes. */
export const letGo = (): void => {
  const p = W.__PIP;
  up = null;
  if (!p) return;
  holdHand(p.box);
  if (p.old) {
    p.root.unmount();
    p.box.remove();
  } else {
    p.old = { root: p.root, box: p.box };
    p.box.inert = true;
  }
};
export function takeOver(node: ReactNode): boolean {
  const p = W.__PIP;
  if (!p || p.win.closed) return false;
  const box = p.win.document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;visibility:hidden';
  p.win.document.body.append(box);
  p.box = box;
  p.root = hang(box);
  up = p;
  p.root.render(node);
  // the program that opened the window is gone: this one has to hear for itself that it was closed, or it could never open another one
  p.win.addEventListener(
    'pagehide',
    () => {
      if (up === p) {
        went();
        up = null;
        tell();
      }
    },
    { once: true, signal: going },
  );
  // no black between two rounds: the old picture comes down when the new one hangs, and a scene never waits longer than a blink for it
  whenHung(
    p.win,
    box,
    () => {
      if (W.__PIP !== p || p.box !== box) return;
      const old = p.old;
      p.old = null;
      old?.root.unmount();
      old?.box.remove();
      box.style.visibility = '';
      giveHand(box);
    },
    400,
  );
  tell();
  return true;
}

/** A page of the site, opened out of the small window. It comes up in the tab the window belongs to: behind the panel of a phone, behind the window on
 *  top. The little browser window that carries it never leaves its place, so there the tab it was opened from goes to that page, and if that one is
 *  closed a new one opens. */
export function toSite(hash: string): void {
  if (!OWN) {
    location.hash = hash;
    window.focus();
    return;
  }
  let name = 'kustom-site';
  try {
    const from = window.opener as Window | null;
    if (from && !from.closed) name = from.name ||= name;
  } catch {
    /* somebody else's page by now */
  }
  window.open(`${location.pathname}${location.search}${hash}`, name)?.focus();
}
