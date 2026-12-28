// The press behind Nights and The belt: letters on canvas that fill their line, my own materials, and sheets that are
// painted only when they come near the screen and thrown away when they are far from it.
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { asset, cx, rnd, type Side } from '../ui/kit';
import { cutFile, place, stamp } from '../ui/fighter';
import { META } from '../ui/meta';
import { painted } from '../ui/late';
import { picture, ready, type G } from '../ui/paint';
import sheetOf from '../ui/tex/faces.json';

/* ------------------------------------------------------------------ pictures */
/** My materials are named in the css (so the one-file build packs them) and used here by the same path. */
const own = (path: string, name: string) => {
  const A = (window.__A ??= {});
  if (!A[path]) {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue('--' + name)
      .trim();
    A[path] = v.replace(/^url\(\s*["']?/, '').replace(/["']?\s*\)$/, '') || asset(path);
  }
  return path;
};
export const MAT = {
  wall: 'pages/nights-wall.webp',
  wrinkle: 'pages/nights-wrinkle.webp',
  stencil: 'pages/nights-stencil.webp',
  leather: 'pages/belt-leather.webp',
  mat: 'pages/belt-mat.webp',
  bar: 'pages/belt-bar.webp',
  bars: 'pages/belt-bars.webp',
  wing: 'pages/belt-wing.webp',
  wings: 'pages/belt-wings.webp',
  shield: 'pages/belt-shield.webp',
  crown: 'pages/belt-crown.webp',
  tip: 'pages/belt-tip.webp',
  ruby: 'pages/belt-ruby.webp',
} as const;
export type Mat = keyof typeof MAT;
export const mat = (k: Mat) => own(MAT[k], 'm-' + k);
export const FACES = 'ui/tex/faces.webp';
export const got = (k: Mat) => ready(mat(k));
const sheets = new Map<string, HTMLCanvasElement>();
/** A material as a finished sheet. A picture file is unpacked again for every canvas it is used on, this is not. */
export function tex(path: string): HTMLCanvasElement | null {
  const hit = sheets.get(path);
  if (hit) return hit;
  const i = ready(path);
  if (!i?.naturalWidth) return null;
  const [c, g] = layer(i.naturalWidth, i.naturalHeight);
  g.drawImage(i, 0, 0);
  sheets.set(path, c);
  return c;
}
/** Paper fibre and small wear over a whole picture. The material is unpacked once: with the picture itself every new sheet cost 200 ms more. */
export function fibre(g: G, w: number, h: number, a = 0.7, b = 0.3) {
  for (const [path, op, k] of [
    ['ui/tex/paper.webp', 'multiply', a],
    ['ui/tex/speck.webp', 'source-over', b],
  ] as const) {
    const t = tex(path);
    if (!t || !k) continue;
    g.save();
    g.globalCompositeOperation = op;
    g.globalAlpha = k;
    g.fillStyle = g.createPattern(t, 'repeat')!;
    g.fillRect(0, 0, w, h);
    g.restore();
  }
}
export const layer = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!] as const;
};

/* ------------------------------------------------------------------ letters */
let type: Promise<unknown> | null = null,
  typed = false;
const widths = new Map<string, number>();
export const letters = () =>
  (type ??= Promise.all([
    document.fonts.load('900 40px Any', 'AĆ7'),
    document.fonts.load('40px Box', 'A7'),
    document.fonts.load('800 20px Arc', 'Ać7'),
  ]).then(() => {
    typed = true;
  }));
export type Face = 'Any' | 'Box' | 'Arc';
const steps: [number, CanvasFontStretch][] = [
  [50, 'ultra-condensed'],
  [62.5, 'extra-condensed'],
  [75, 'condensed'],
  [87.5, 'semi-condensed'],
  [100, 'normal'],
  [112.5, 'semi-expanded'],
  [125, 'expanded'],
  [150, 'extra-expanded'],
];
const caps = new Map<Face, number>();
export interface Set {
  font: string;
  stretch: CanvasFontStretch;
  sx: number;
  size: number;
  cap: number;
  w: number;
}
const use = (g: G, face: Face, size: number, stretch: CanvasFontStretch, weight: number) => {
  g.font = `${face === 'Box' ? 400 : weight} ${size}px ${face}`;
  g.fontStretch = face === 'Box' ? 'normal' : stretch;
};
/** How wide a text is for every pixel of its size. Measured once, and only remembered when the real letters are here. */
function per(g: G, text: string, face: Face, stretch: CanvasFontStretch, weight: number): number {
  const k = `${face}|${stretch}|${weight}|${text}`,
    hit = widths.get(k);
  if (hit !== undefined) return hit;
  g.save();
  use(g, face, 100, stretch, weight);
  const v = g.measureText(text).width / 100;
  g.restore();
  if (typed) {
    if (widths.size > 6000) widths.clear();
    widths.set(k, v);
  }
  return v;
}
/** How wide a text is on the page itself, in the reading letters. */
const pad = layer(1, 1)[1];
export const wide = (text: string, size: number, weight = 850, s: CanvasFontStretch = 'normal') =>
  per(pad, text, 'Arc', s, weight) * size;
/** A name on the page: a long one gets narrower letters until it fits `room`, and only then smaller ones. Measured, so it holds for every name. */
export function narrow(text: string, size: number, room: number, from = 100): CSSProperties {
  let k = from,
    n = 0;
  for (const [p, s] of [...steps.slice(1, 5)].reverse()) {
    if (p > from) continue;
    k = p;
    n = wide(text, size, 850, s);
    if (n < room) break;
  }
  return { fontStretch: k + '%', fontSize: n < room ? size : Math.max(12, (size * room) / n - 0.1) };
}
/** Finds the width of the letters (and only then their height) that fills a line of `w` with capitals `cap` high. */
export function fit(
  g: G,
  text: string,
  w: number,
  cap: number,
  o: { face?: Face; min?: number; max?: number; weight?: number; pull?: number } = {},
): Set {
  const face =
      o.face ?? (text[0] === '+' ? 'Arc' : 'Any') /* the plus of the big letters is too small to see */,
    weight = o.weight ?? 900,
    pull = o.pull ?? 1.16;
  let r = caps.get(face);
  if (!r) {
    g.save();
    use(g, face, 200, 'normal', 900);
    r = g.measureText('H').actualBoundingBoxAscent / 200 || 0.72;
    g.restore();
    if (typed) caps.set(face, r);
  }
  let size = cap / r,
    best: [CanvasFontStretch, number] | null = null;
  const list =
    face === 'Any'
      ? steps.filter(([k]) => k >= (o.min ?? 50) && k <= (o.max ?? 150))
      : face === 'Arc'
        ? steps.filter(([k]) => k >= Math.max(62.5, o.min ?? 62.5) && k <= Math.min(125, o.max ?? 125))
        : steps.slice(4, 5);
  for (const [, s] of list) {
    const m = per(g, text, face, s, weight) * size;
    if (m > w && best) break;
    best = [s, m];
    if (m > w) break;
  }
  const [stretch, m] = best!;
  let sx = w / m;
  if (sx > pull) sx = pull;
  if (sx < 0.84) {
    size *= sx / 0.84;
    sx = 0.84;
  }
  return {
    font: `${face === 'Box' ? 400 : weight} ${size}px ${face}`,
    stretch: face === 'Box' ? 'normal' : stretch,
    sx,
    size,
    cap: size * r,
    w: (m * size * sx) / (cap / r),
  };
}
export function write(
  g: G,
  text: string,
  s: Set,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right' = 'left',
  stroke = false,
) {
  g.save();
  g.font = s.font;
  g.fontStretch = s.stretch;
  g.textBaseline = 'alphabetic';
  g.translate(align === 'left' ? x : align === 'center' ? x - s.w / 2 : x - s.w, y);
  g.scale(s.sx, 1);
  if (stroke) g.strokeText(text, 0, 0);
  else g.fillText(text, 0, 0);
  g.restore();
}
/** One line that fills its box: x, y = top left of the capitals. Returns the height it took. */
export function line(
  g: G,
  text: string,
  x: number,
  y: number,
  w: number,
  cap: number,
  o: Parameters<typeof fit>[4] & { align?: 'left' | 'center' | 'right' } = {},
) {
  const s = fit(g, text, w, cap, o);
  write(
    g,
    text,
    s,
    o.align === 'center' ? x + w / 2 : o.align === 'right' ? x + w : x,
    y + s.cap,
    o.align ?? 'left',
  );
  return s.cap;
}
/** A line to read: too long for its place it gets narrower letters first, and only then smaller ones. Returns its width. */
export function words(
  g: G,
  text: string,
  x: number,
  y: number,
  size: number,
  max: number,
  weight = 750,
  align: 'left' | 'center' = 'left',
) {
  let n = 0,
    stretch: CanvasFontStretch = 'normal';
  for (const s of ['normal', 'semi-condensed', 'condensed', 'extra-condensed'] as const) {
    stretch = s;
    n = per(g, text, 'Arc', s, weight) * size;
    if (n <= max) break;
  }
  const k = Math.min(1, max / n);
  g.save();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  use(g, 'Arc', size, stretch, weight);
  g.translate(align === 'center' ? x - (n * k) / 2 : x, y);
  g.scale(k, 1);
  g.fillText(text, 0, 0);
  g.restore();
  return n * k;
}
export function plain(
  g: G,
  text: string,
  x: number,
  y: number,
  size: number,
  o: { weight?: number; stretch?: CanvasFontStretch; align?: CanvasTextAlign; max?: number } = {},
) {
  g.save();
  g.font = `${o.weight ?? 700} ${size}px Arc`;
  g.fontStretch = o.stretch ?? 'normal';
  g.textAlign = o.align ?? 'left';
  const m = g.measureText(text).width;
  if (o.max && m > o.max) {
    g.fontStretch = 'condensed';
    const n = g.measureText(text).width;
    if (n > o.max) {
      g.translate(x, y);
      g.scale(o.max / n, 1);
      g.fillText(text, 0, 0);
      g.restore();
      return o.max;
    }
  }
  g.fillText(text, x, y);
  const n = g.measureText(text).width;
  g.restore();
  return n;
}

/* ------------------------------------------------------------------ fighters */
const list = (sheetOf as { list: { id: string }[] }).list,
  index = new Map(list.map((c, i) => [c.id, i])),
  COLS = 15,
  CELL = 116;
/** A painting of its own. The few that have none get a photograph, not the mystery figure: it says who it was. */
export const cutOf = (key: string) => painted(key);
/** Riot's own picture with its background on it, for a champion newer than this build: it fills its frame, so nothing can stand behind it. */
export const flat = (key: string) => META[key]?.src === 'riot';
/** The pictures a champion needs: their cut-out, or the sheet of small faces. */
export const needs = (key: string, wide = 999): string[] =>
  cutOf(key) ? [cutFile(key, wide * 1.7)] : [FACES];
/** Whichever size of the cut-out is here: the right one, the large one, the small one. */
export const here = (key: string, wide: number) =>
  [cutFile(key, wide), cutFile(key), cutFile(key, 1)].find((f) => ready(f)) ?? cutFile(key);
/** The small square face, never larger than it is. `false`: that champion is not on the sheet. */
export function smallFace(g: G, key: string, x: number, y: number, s: number, flip = false): boolean {
  const i = index.get(key),
    im = ready(FACES);
  if (i === undefined || !im) return false;
  g.save();
  g.imageSmoothingQuality = 'high';
  if (flip) {
    g.translate(x + s, y);
    g.scale(-1, 1);
    x = 0;
    y = 0;
  }
  g.drawImage(im, (i % COLS) * CELL + 1, Math.floor(i / COLS) * CELL + 1, CELL - 2, CELL - 2, x, y, s, s);
  g.restore();
  return true;
}
/** Themself, by their face, in a box at x, y. Falls back to the small square face. */
export function man(
  g: G,
  key: string,
  side: Side,
  x: number,
  y: number,
  w: number,
  h: number,
  at: [number, number],
  r: number,
  floor = h,
  clip = true,
) {
  g.save();
  if (clip) {
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
  }
  g.translate(x, y);
  const p = place(key, side, w, h, [at[0] * w, at[1] * h], r, floor);
  if (p) stamp(g, key, p, here(key, p.w));
  g.restore();
  return p;
}
/** The same one, cut out with scissors: a white paper edge around them. */
export function scissors(
  g: G,
  key: string,
  p: NonNullable<ReturnType<typeof place>>,
  edge: number,
  color = '#fffdf6',
) {
  const d = g.getTransform().a || 1,
    [c, q] = layer(p.w * d + edge * 4 * d, p.h * d + edge * 4 * d);
  q.scale(d, d);
  q.translate(edge * 2, edge * 2);
  stamp(q, key, { ...p, x: 0, y: 0 }, here(key, p.w));
  q.globalCompositeOperation = 'source-in';
  q.fillStyle = color;
  q.fillRect(-edge * 2, -edge * 2, p.w + edge * 4, p.h + edge * 4);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832;
    g.drawImage(
      c,
      p.x - edge * 2 + Math.cos(a) * edge,
      p.y - edge * 2 + Math.sin(a) * edge,
      p.w + edge * 4,
      p.h + edge * 4,
    );
  }
  stamp(g, key, p, here(key, p.w));
}

/* ------------------------------------------------------------------ painting near the screen */
interface Job {
  el: HTMLElement;
  run: () => void;
}
let jobs: Job[] = [],
  busy = false;
const idle = (f: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 120 }) : setTimeout(f, 8);
const mid = (e: HTMLElement) => {
  const b = e.getBoundingClientRect();
  return Math.abs((b.top + b.bottom) / 2 - innerHeight / 2);
};
const pump = () => {
  if (busy || !jobs.length) return;
  busy = true;
  idle(() => {
    const t = performance.now();
    while (jobs.length && performance.now() - t < 9) {
      let k = 0,
        m = Infinity;
      jobs.forEach((j, i) => {
        const v = mid(j.el);
        if (v < m) {
          m = v;
          k = i;
        }
      });
      const [j] = jobs.splice(k, 1);
      j!.run();
    }
    busy = false;
    pump();
  });
};
/** A box of fixed size. Its picture is painted when it is within `ahead` pixels of the screen and dropped when it is three times as far. */
export function Near({
  w,
  h,
  draw,
  first,
  firstNeed = [],
  need = [],
  on = [],
  ahead = 900,
  tone = 'transparent',
  className,
  style,
  onReady,
}: {
  w: number;
  h: number;
  draw: (
    g: G,
    w: number,
    h: number,
  ) => void /** A cheap version without the fine work, painted at once so the box is never empty. */;
  first?: (g: G, w: number, h: number) => void;
  firstNeed?: string[];
  need?: string[];
  on?: unknown[];
  ahead?: number;
  tone?: string;
  className?: string;
  style?: CSSProperties;
  onReady?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    fresh = useRef({ draw, need, onReady, first, firstNeed });
  fresh.current = { draw, need, onReady, first, firstNeed };
  useEffect(() => {
    const el = box.current,
      c = el?.firstElementChild as HTMLCanvasElement | null;
    if (!el || !c || w < 1 || h < 1) return;
    let live = true,
      want = false,
      has = false,
      bare = false;
    const pen = () => {
      const d = Math.min(2, el.ownerDocument.defaultView?.devicePixelRatio || 1);
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
      const g = c.getContext('2d')!;
      g.setTransform(d, 0, 0, d, 0, 0);
      return g;
    };
    const paint = () => {
      if (!live || !want || has) return;
      const t = performance.now(),
        g = pen();
      g.imageSmoothingQuality = 'high';
      fresh.current.draw(g, w, h);
      has = bare = true;
      el.dataset.on = String(Math.round(performance.now() - t));
      fresh.current.onReady?.();
    };
    const quick = () => {
      const f = fresh.current;
      if (!f.first || has || bare || !want || !f.firstNeed.every((p) => ready(p))) return;
      const t = performance.now();
      f.first(pen(), w, h);
      bare = true;
      el.dataset.first = String(Math.round(performance.now() - t));
    };
    const near = new IntersectionObserver(
      (e) => {
        want = e[e.length - 1]!.isIntersecting;
        if (!want || has) return;
        quick();
        if (!bare && fresh.current.first)
          Promise.allSettled(fresh.current.firstNeed.map(picture)).then(() => live && quick());
        Promise.allSettled([letters(), ...fresh.current.need.map(picture)]).then(() => {
          if (!live || !want || has) return;
          jobs = jobs.filter((j) => j.el !== el);
          jobs.push({ el, run: paint });
          pump();
        });
      },
      { rootMargin: `${ahead}px 0px` },
    );
    const far = new IntersectionObserver(
      (e) => {
        if (!e[e.length - 1]!.isIntersecting && (has || bare)) {
          has = bare = false;
          c.width = c.height = 0;
          delete el.dataset.on;
        }
      },
      { rootMargin: `${ahead * 3}px 0px` },
    );
    near.observe(el);
    far.observe(el);
    return () => {
      live = false;
      near.disconnect();
      far.disconnect();
      jobs = jobs.filter((j) => j.el !== el);
    };
  }, [w, h, ahead, ...on]);
  return (
    <div
      ref={box}
      className={cx('near', className)}
      style={{ ...style, width: w, height: h, background: tone }}
      aria-hidden="true"
    >
      <canvas style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  );
}
/** The size of the page the part lives in, measured before the first picture. */
export function useWide<T extends HTMLElement>(
  ref: React.RefObject<T | null>,
  set: (w: number, h: number) => void,
) {
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const go = () => set(e.clientWidth, innerHeight);
    go();
    const o = new ResizeObserver(go);
    o.observe(e);
    return () => o.disconnect();
  }, []);
}
export { rnd };
