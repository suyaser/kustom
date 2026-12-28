// The print shop: paper, torn edges, rays, dots, letters that fill their line, cut-out fighters.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { lateFile } from './late';
declare global {
  interface Window {
    __A?: Record<string, string>;
  }
}
/** Where a picture lives: inside this file, on the live site under /fight, or next to the page while building. */
export const asset = (path: string) => {
  const p = lateFile(path) ?? path;
  return /^https?:/.test(p)
    ? p
    : (window.__A?.[p] ?? ((window as { __FIGHT?: unknown }).__FIGHT ? '/fight/' : '../') + p);
};
export type Side = 'blue' | 'red';
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
/** For a champion's name in a narrow row: one word of eleven letters or more (Heimerdinger, Mordekaiser) gets narrower letters and is never broken. */
export const tight = (name: string): string | undefined =>
  name.split(/[ -]/).some((w) => w.length > 10) ? 'tight' : undefined;

export const rnd = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** A hand-torn line between two points: big wander, small steps, and hair at the end. */
export function torn(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed = 1,
  rough = 1,
): [number, number][] {
  const r = rnd(seed),
    len = Math.hypot(x1 - x0, y1 - y0),
    n = Math.max(12, Math.round(len / 5)),
    nx = -(y1 - y0) / len,
    ny = (x1 - x0) / len;
  const oct = [
    [len / 170, 13],
    [len / 60, 6],
    [len / 22, 3.2],
    [len / 9, 1.7],
  ].map(([f, a]) => ({
    k: Array.from({ length: Math.ceil(f!) + 3 }, () => r() * 2 - 1),
    f: f!,
    a: a! * rough,
  }));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    let d = 0;
    for (const o of oct) {
      const p = t * o.f,
        j = Math.floor(p),
        u = p - j,
        s = u * u * (3 - 2 * u);
      d += (o.k[j]! * (1 - s) + o.k[j + 1]! * s) * o.a;
    }
    return [x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d];
  });
}
export const poly = (p: [number, number][]) =>
  `polygon(${p.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null),
    [box, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const go = () =>
      set((b) =>
        b.w === e.clientWidth && b.h === e.clientHeight ? b : { w: e.clientWidth, h: e.clientHeight },
      );
    go();
    const o = new (e.ownerDocument.defaultView ?? window).ResizeObserver(go);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, box] as const;
}

/** One line of poster lettering that fills its box: first the letters get wider or narrower, then bigger or smaller. */
const widths = new Map<string, number[]>(),
  at = [50, 75, 100, 125, 150];
/** Where letters are measured. It takes no room at all: a long line laid on the page itself makes a phone believe that the page is that
 *  wide, it zooms out for a moment, and whoever has scrolled down is thrown back up by whole screens. `remove()` it after. */
export const bench = (doc: Document): HTMLElement => {
  const b = doc.createElement('div');
  b.style.cssText =
    'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;contain:strict';
  doc.body.append(b);
  return b;
};
const measure = (doc: Document, text: string) => {
  const hit = widths.get(text);
  if (hit) return hit;
  const b = bench(doc),
    s = doc.createElement('span');
  s.textContent = text;
  s.style.cssText = 'position:absolute;white-space:pre;font:900 100px Any;letter-spacing:0;left:0;top:0';
  b.append(s);
  const w = at.map((k) => {
    s.style.fontStretch = k + '%';
    return s.getBoundingClientRect().width / 100;
  });
  b.remove();
  if (doc.fonts.check('900 100px Any', text)) widths.set(text, w);
  return w;
};
export const fit = (doc: Document, text: string, w: number, size: number, min = 50, max = 150) => {
  const m = measure(doc, text),
    of = (k: number) => {
      const i = Math.min(3, Math.max(0, Math.floor((k - 50) / 25)));
      return m[i]! + ((m[i + 1]! - m[i]!) * (k - at[i]!)) / 25;
    };
  if (of(min) * size > w) return { size: w / of(min), k: min };
  if (of(max) * size < w) return { size, k: max };
  let a = min,
    b = max;
  for (let i = 0; i < 14; i++) {
    const c = (a + b) / 2;
    if (of(c) * size > w) b = c;
    else a = c;
  }
  return { size, k: a };
};
export function Line({
  children,
  size,
  min,
  max,
  className,
  style,
  grow,
}: {
  children: string;
  size: number;
  min?: number;
  max?: number;
  className?: string;
  style?: CSSProperties;
  grow?: boolean;
}) {
  const [ref, box] = useBox<HTMLDivElement>(),
    [, ready] = useState(0);
  useLayoutEffect(() => {
    document.fonts.load('900 40px Any', children).then(() => {
      widths.delete(children);
      ready((n) => n + 1);
    });
  }, [children]);
  const f = box.w ? fit(ref.current!.ownerDocument, children, box.w, size, min, max) : { size, k: 100 };
  if (grow && box.w && f.k === (max ?? 150)) {
    const m = measure(ref.current!.ownerDocument, children);
    f.size = Math.min(size * 1.6, box.w / m[4]!);
  }
  return (
    <div
      ref={ref}
      className={cx('line', className)}
      style={{ ...style, fontSize: f.size, fontStretch: f.k + '%', height: f.size * 0.74 }}
    >
      <span>{children}</span>
    </div>
  );
}

export function Rays({
  x = 50,
  y = 50,
  side,
  n = 26,
  spin = 0,
}: {
  x?: number;
  y?: number;
  side: Side;
  n?: number;
  spin?: number;
}) {
  const d = 360 / n / 2,
    c = side === 'blue' ? 'rgba(160,248,255,.30)' : 'rgba(255,240,120,.34)';
  return (
    <i
      className="rays"
      style={{
        background: `repeating-conic-gradient(from ${spin}deg at ${x}% ${y}%,${c} 0deg ${d - 0.12}deg,transparent ${d}deg ${d * 2 - 0.12}deg,${c} ${d * 2}deg)`,
      }}
    />
  );
}
/** Printer's dots that grow along one direction. */
export function Dots({
  step = 12,
  color = '#0d0b0c',
  from = 0,
  to = 1,
  angle = 90,
  className,
  max = 0.72,
}: {
  step?: number;
  color?: string;
  from?: number;
  to?: number;
  angle?: number;
  className?: string;
  max?: number;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const url = useMemo(() => {
    if (!w || !h) return '';
    const c = document.createElement('canvas'),
      d = Math.min(2, devicePixelRatio || 1);
    c.width = w * d;
    c.height = h * d;
    const g = c.getContext('2d')!;
    g.scale(d, d);
    g.fillStyle = color;
    const a = (angle * Math.PI) / 180,
      vx = Math.cos(a),
      vy = Math.sin(a),
      L = Math.abs(w * vx) + Math.abs(h * vy);
    g.beginPath();
    for (let j = 0, y = 0; y < h + step; j++, y += step * 0.866)
      for (let x = (j % 2) * step * 0.5; x < w + step; x += step) {
        const t = ((x - w / 2) * vx + (y - h / 2) * vy) / L + 0.5,
          k = Math.min(1, Math.max(0, (t - from) / (to - from)));
        if (k <= 0.02) continue;
        const r = Math.sqrt(k) * step * max;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, 6.3);
      }
    g.fill();
    return c.toDataURL('image/png');
  }, [w, h, step, color, from, to, angle, max]);
  return (
    <div
      ref={ref}
      className={cx('dots', className)}
      style={{ backgroundImage: url ? `url(${url})` : undefined }}
    />
  );
}
/** Paper, creases and missing ink over everything that is printed. */
export const Print = ({ fold = 1 }: { fold?: number }) => (
  <>
    <i className="pr-paper" />
    <i className="pr-fold" style={{ opacity: fold }} />
    <i className="pr-speck" />
  </>
);
export const Tape = ({
  children,
  tilt = -2,
  tone = 'ink',
  className,
  style,
}: {
  children: ReactNode;
  tilt?: number;
  tone?: 'ink' | 'paper' | 'gold';
  className?: string;
  style?: CSSProperties;
}) => (
  <span className={cx('tape', tone, className)} style={{ ...style, rotate: tilt + 'deg' }}>
    {children}
  </span>
);
