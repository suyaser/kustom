// Everything printed is painted ONCE into a finished picture. Moving it afterwards costs next to nothing, even with no
// graphics card. No blend modes, filters or clip-paths on anything that moves.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { asset, cx, torn, type Side } from './kit';
import { going } from './kept';
export type G = CanvasRenderingContext2D;
// kept on the page: when a new round starts the page anew in place, no picture is fetched twice
const held = globalThis as {
    __PICS?: { store: Map<string, Promise<HTMLImageElement>>; done: Map<string, HTMLImageElement> };
  },
  { store, done } = (held.__PICS ??= { store: new Map(), done: new Map() });
/** Pictures that did not come. Whoever waits for one draws without it, so that nothing ever stays empty, and the next one who needs it asks again. */
const missed = new Set<string>();
export const missing = (path: string) => missed.has(path);
export const picture = (path: string) => {
  let p = store.get(path);
  if (!p) {
    p = new Promise((ok, no) => {
      const i = new Image(),
        src = asset(path);
      if (/^https?:/.test(src)) i.crossOrigin = 'anonymous';
      i.onload = () => {
        (i.decode ? i.decode() : Promise.resolve())
          .catch(() => {})
          .then(() => {
            done.set(path, i);
            missed.delete(path);
            ok(i);
          });
      };
      i.onerror = () => {
        missed.add(path);
        store.delete(path);
        no(new Error('no picture: ' + path));
      };
      i.src = src;
    });
    p.catch(() => {});
    store.set(path, p);
  }
  return p;
};
export const ready = (path: string) => done.get(path);
const TEX = { paper: 'ui/tex/paper.webp', speck: 'ui/tex/speck.webp', fold: 'ui/tex/fold.webp' };
Object.values(TEX).forEach(picture);

/** A picture drawn once in the exact pixels of the screen it is on. `need` = pictures it waits for; one that does not come is left out and asked for twice more. It draws again only when `on` changes,
 *  and never for a program that has gone: its wall is coming down, and the new one needs the computer. */
export function Bake({
  w,
  h,
  draw,
  on,
  need = [],
  className,
  style,
  label,
}: {
  w: number;
  h: number;
  draw: (g: G, w: number, h: number) => void;
  on: unknown[];
  need?: string[];
  className?: string;
  style?: CSSProperties;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    all = [...Object.values(TEX), ...need],
    [n, up] = useState(0);
  useLayoutEffect(() => {
    let live = true;
    const miss = all.filter((p) => !done.has(p));
    let clock = 0;
    const get = (list: string[], left: number): void =>
      void Promise.allSettled(list.map(picture)).then(() => {
        if (!live) return;
        up((x) => x + 1);
        const no = list.filter((p) => !done.has(p));
        if (no.length && left) clock = window.setTimeout(() => get(no, left - 1), 4000);
      });
    if (miss.length) get(miss, 2);
    return () => {
      live = false;
      clearTimeout(clock);
    };
  }, [all.join()]);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || w < 1 || h < 1 || going.aborted) return;
    if (need.some((p) => !done.has(p) && !missed.has(p))) return;
    const d = Math.min(2, c.ownerDocument.defaultView?.devicePixelRatio || 1);
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
    const g = c.getContext('2d')!;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.imageSmoothingQuality = 'high';
    draw(g, w, h);
  }, [w, h, n, ...on]);
  return (
    <canvas
      ref={ref}
      className={cx('bake', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ ...style, width: w, height: h }}
    />
  );
}
export const DEEP: Record<Side, [number, string][]> = {
  blue: [
    [0, '#0f3df0'],
    [0.38, '#1673ff'],
    [0.72, '#19b9ff'],
    [1, '#19e3ff'],
  ],
  red: [
    [0, '#e4002e'],
    [0.34, '#ff3d1c'],
    [0.68, '#ff8a1c'],
    [1, '#ffd21a'],
  ],
};
export const trace = (g: G | Path2D, p: [number, number][]) => {
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};
export function blend(g: G, side: Side, x: number, y: number, w: number, h: number, stops = DEEP[side]) {
  const l = g.createLinearGradient(0, y, 0, y + h);
  stops.forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(x, y, w, h);
}
export function rays(g: G, side: Side, x: number, y: number, R: number, n = 26, spin = 0.1) {
  g.fillStyle = side === 'blue' ? 'rgba(160,248,255,.30)' : 'rgba(255,240,120,.34)';
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.28319,
      b = a + Math.PI / n;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R);
    g.closePath();
  }
  g.fill();
}
export function dots(
  g: G,
  x0: number,
  y0: number,
  w: number,
  h: number,
  step: number,
  color: string,
  from = 0.35,
  to = 1.2,
  max = 0.72,
) {
  g.fillStyle = color;
  g.beginPath();
  for (let j = 0, y = 0; y < h + step; j++, y += step * 0.866) {
    const k = Math.min(1, Math.max(0, (y / h - from) / (to - from)));
    if (k <= 0.02) continue;
    const r = Math.sqrt(k) * step * max;
    for (let x = (j % 2) * step * 0.5; x < w + step; x += step) {
      g.moveTo(x0 + x + r, y0 + y);
      g.arc(x0 + x, y0 + y, r, 0, 6.3);
    }
  }
  g.fill();
}
const over = (g: G, op: GlobalCompositeOperation, a: number, f: () => void) => {
  g.save();
  g.globalCompositeOperation = op;
  g.globalAlpha = a;
  f();
  g.restore();
};
export function paper(g: G, w: number, h: number, a = 0.75) {
  const t = done.get(TEX.paper);
  if (t)
    over(g, 'multiply', a, () => {
      g.fillStyle = g.createPattern(t, 'repeat')!;
      g.fillRect(0, 0, w, h);
    });
}
export function specks(g: G, w: number, h: number, a = 0.35) {
  const t = done.get(TEX.speck);
  if (t)
    over(g, 'source-over', a, () => {
      g.fillStyle = g.createPattern(t, 'repeat')!;
      g.fillRect(0, 0, w, h);
    });
}
export function folds(g: G, w: number, h: number, a = 0.55) {
  const t = done.get(TEX.fold);
  if (t) over(g, 'hard-light', a, () => g.drawImage(t, 0, 0, w, h));
}
export const dotInk: Record<Side, string> = { blue: '#0a0f86', red: '#7c0020' };
/** One corner's printed paper: blend, rays behind their head, dots, paper, wear. The start of every poster. */
export function sheet(
  g: G,
  side: Side,
  w: number,
  h: number,
  o: {
    x?: number;
    y?: number;
    dots?: [number, number] | null;
    step?: number;
    wear?: number;
    fold?: number;
    n?: number;
    stops?: [number, string][];
  } = {},
) {
  blend(g, side, 0, 0, w, h, o.stops);
  rays(g, side, o.x ?? w / 2, o.y ?? h * 0.4, Math.hypot(w, h), o.n);
  if (o.dots !== null)
    dots(
      g,
      0,
      0,
      w,
      h,
      o.step ?? Math.max(7, Math.min(w, h) / 64),
      dotInk[side],
      ...(o.dots ?? [0.38, 1.25]),
    );
  paper(g, w, h);
  specks(g, w, h, o.wear ?? 0.3);
  if (o.fold !== 0) folds(g, w, h, o.fold ?? 0.45);
}
export const Sheet = ({
  side,
  w,
  h,
  className,
  style,
  ...o
}: { side: Side; w: number; h: number; className?: string; style?: CSSProperties } & Parameters<
  typeof sheet
>[4]) => (
  <Bake
    w={w}
    h={h}
    on={[side, JSON.stringify(o)]}
    className={className}
    style={style}
    draw={(g) => sheet(g, side, w, h, o)}
  />
);
/** Bright paper with two torn long sides, white fibre and its own shadow. Room of 26 px on every side for the shadow and the tear. */
export function strip(g: G, side: Side | 'paper' | 'ink', W: number, H: number, seed: number) {
  const up = (s: number, o: number) => torn(8, 24 + o, W - 8, 24 + o, s, 0.55),
    dn = (s: number, o: number) => torn(W - 8, H - 24 + o, 8, H - 24 + o, s, 0.55);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.42)';
  g.shadowBlur = 9 * (g.getTransform().a || 1);
  g.shadowOffsetY = 6 * (g.getTransform().a || 1);
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, [...up(seed, -5), ...dn(seed + 1, 6)]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [...up(seed + 2, 0), ...dn(seed + 3, 0)]);
  g.clip();
  const l = g.createLinearGradient(0, 0, W, 0),
    c =
      side === 'blue'
        ? ['#19e3ff', '#7df3ff', '#19e3ff']
        : side === 'red'
          ? ['#ffd21a', '#ffe95c', '#ffc21a']
          : side === 'ink'
            ? ['#151213', '#0d0b0c', '#151213']
            : ['#fffdf6', '#ffffff', '#fbf6ea'];
  c.forEach((x, i) => l.addColorStop(i / 2, x));
  g.fillStyle = l;
  g.fillRect(0, 0, W, H);
  paper(g, W, H, 0.6);
  g.restore();
}
