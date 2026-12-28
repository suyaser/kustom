// The print shop without React: the same paper, rays, dots, torn strips and letters as ui/paint.tsx and ui/kit.tsx.
import type { Side } from '../booth';
import { dice } from './marks';

export type G = CanvasRenderingContext2D;
export type Pt = [number, number];
export const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  GOLD = '#ffc629';

export function sheet(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

/** A hand-torn line between two points: big wander, small steps, and hair at the end. */
export function torn(x0: number, y0: number, x1: number, y1: number, seed = 1, rough = 1): Pt[] {
  const r = dice(seed),
    len = Math.hypot(x1 - x0, y1 - y0),
    n = Math.max(12, Math.round(len / 4)),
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
export const trace = (g: G, p: Pt[]) => {
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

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
export const dotInk: Record<Side, string> = { blue: '#0a0f86', red: '#7c0020' };

export function blend(g: G, side: Side, x: number, y: number, w: number, h: number): void {
  const l = g.createLinearGradient(0, y, 0, y + h);
  DEEP[side].forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(x, y, w, h);
}
export function rays(g: G, side: Side, x: number, y: number, R: number, n = 18, spin = 0.1): void {
  g.fillStyle = side === 'blue' ? 'rgba(160,248,255,.30)' : 'rgba(255,240,120,.34)';
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * Math.PI * 2,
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
  w: number,
  h: number,
  step: number,
  color: string,
  from: number,
  to: number,
  max = 0.72,
): void {
  g.fillStyle = color;
  g.beginPath();
  for (let j = 0, y = 0; y < h + step; j++, y += step * 0.866) {
    const k = Math.min(1, Math.max(0, (y / h - from) / (to - from)));
    if (k <= 0.02) continue;
    const r = Math.sqrt(k) * step * max;
    for (let x = (j % 2) * step * 0.5; x < w + step; x += step) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, 6.3);
    }
  }
  g.fill();
}
export const over = (g: G, op: GlobalCompositeOperation, a: number, f: () => void) => {
  g.save();
  g.globalCompositeOperation = op;
  g.globalAlpha = a;
  f();
  g.restore();
};
export function tile(
  g: G,
  pic: CanvasImageSource | undefined,
  w: number,
  h: number,
  op: GlobalCompositeOperation,
  a: number,
  size = 1,
): void {
  if (!pic) return;
  over(g, op, a, () => {
    const p = g.createPattern(pic, 'repeat')!;
    if (size !== 1) p.setTransform(new DOMMatrix().scale(size));
    g.fillStyle = p;
    g.fillRect(0, 0, w, h);
  });
}

const STRIP = {
  blue: ['#19e3ff', '#7df3ff', '#19e3ff'],
  red: ['#ffd21a', '#ffe95c', '#ffc21a'],
  ink: ['#1a1617', '#0d0b0c', '#151213'],
  paper: ['#fffdf6', '#ffffff', '#fbf6ea'],
  gold: ['#ffc629', '#ffe27a', '#ffb81a'],
  shout: ['#e4002e', '#ff2d3f', '#d0002a'],
} as const;
export type Tone = keyof typeof STRIP;
/** Bright paper with two torn long sides, white fibre and its own shadow. x, y, w, h is the paper itself; unit = CSS px of this drawing. */
export function strip(
  g: G,
  tone: Tone,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  paper?: CanvasImageSource,
  rough = 0.5,
  shadow = true,
): void {
  const up = (s: number, o: number) => torn(x, y + o, x + w, y + o, s, rough),
    dn = (s: number, o: number) => torn(x + w, y + h + o, x, y + h + o, s, rough),
    px = Math.abs(g.getTransform().a) || 1;
  const fibre = 3.4 * rough + 1;
  g.save();
  if (shadow) {
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 8 * px;
    g.shadowOffsetY = 4 * px;
  }
  g.fillStyle = '#fff';
  trace(g, [...up(seed, -fibre), ...dn(seed + 1, fibre * 1.2)]);
  g.fill();
  g.restore();
  g.save();
  trace(g, [...up(seed + 2, 0), ...dn(seed + 3, 0)]);
  g.clip();
  const l = g.createLinearGradient(x, 0, x + w, 0);
  STRIP[tone].forEach((c, i) => l.addColorStop(i / 2, c));
  g.fillStyle = l;
  g.fillRect(x - 9, y - 20, w + 18, h + 40);
  if (paper) {
    g.translate(x, y - 20);
    tile(g, paper, w, h + 40, 'multiply', 0.6, 0.6);
  }
  g.restore();
}

// ---- letters that fill their line: first wider or narrower (the font can do that), then bigger or smaller
let FAMILY = 'Any, "Arial Black", Impact, sans-serif',
  SMALL = 'Arc, Archivo, Arial, sans-serif';
export const useFonts = (fat: string, small: string) => {
  FAMILY = fat;
  SMALL = small;
  memo.clear();
  wide.clear();
  stamps.clear();
};
const WIDTHS: [CanvasFontStretch, number][] = [
  ['ultra-condensed', 50],
  ['extra-condensed', 62.5],
  ['condensed', 75],
  ['semi-condensed', 87.5],
  ['normal', 100],
  ['semi-expanded', 112.5],
  ['expanded', 125],
  ['extra-expanded', 150],
];
const memo = new Map<string, number[]>();
let ruler: G | null = null;
const measure = (text: string) => {
  let m = memo.get(text);
  if (m) return m;
  ruler ??= sheet(8, 8)[1];
  m = WIDTHS.map(([s]) => {
    ruler!.font = `900 100px ${FAMILY}`;
    ruler!.fontStretch = s;
    return ruler!.measureText(text).width / 100;
  });
  memo.set(text, m);
  return m;
};
export interface Fit {
  size: number;
  stretch: CanvasFontStretch;
  squeeze: number;
  width: number;
}
/** The biggest letters for a line of w wide and cap height `cap` high. Capitals are 0.7 of the size. */
export function fit(text: string, w: number, cap: number, min = 50, max = 150): Fit {
  const m = measure(text),
    size = cap / CAP;
  let best = -1;
  WIDTHS.forEach(([, k], i) => {
    if (k < min || k > max) return;
    if (best < 0 || m[i]! * size <= w * 1.04) best = i;
  });
  const own = m[best]! * size,
    squeeze = Math.min(1.07, Math.max(0.93, w / own)),
    k = own * squeeze > w ? w / (own * squeeze) : 1;
  return { size: size * k, stretch: WIDTHS[best]![0], squeeze, width: own * squeeze * k };
}
export const CAP = 0.7;
/** Draws capitals with their middle at x, their foot at y. */
export function letters(
  g: G,
  text: string,
  x: number,
  y: number,
  f: Fit,
  fill: string | CanvasGradient,
  line = 0,
  lineColor = INK,
): void {
  g.save();
  g.translate(x, y);
  g.scale(f.squeeze, 1);
  g.font = `900 ${f.size}px ${FAMILY}`;
  g.fontStretch = f.stretch;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  if (line) {
    g.strokeStyle = lineColor;
    g.lineWidth = line;
    g.strokeText(text, 0, 0);
  }
  g.fillStyle = fill;
  g.fillText(text, 0, 0);
  g.restore();
}
const stamps = new Map<string, HTMLCanvasElement>(),
  MOST = 1.4;
/** Outlined numbers that pop up and grow. An outline is slow to draw, so each one is drawn once, sharp enough for its biggest moment, and
 *  after that only stamped. The middle is at x, or the left end with `left`; the middle is at y. */
export function stampLetters(
  g: G,
  text: string,
  x: number,
  y: number,
  cap: number,
  z: number,
  fill: string,
  line: number,
  left = false,
): void {
  const d = g.getTransform().a || 1,
    C = cap * MOST * d,
    L = line * MOST * d,
    key = `${text}|${Math.round(C)}|${fill}`;
  let c = stamps.get(key);
  if (!c) {
    const f = fit(text, 9999, C, 75, 87.5),
      s = sheet(f.width + L * 2 + 4, C + L * 2 + 4);
    c = s[0];
    letters(s[1], text, c.width / 2, (c.height + C) / 2, f, fill, L);
    if (stamps.size > 80) stamps.clear();
    stamps.set(key, c);
  }
  const k = z / MOST / d,
    w = c.width * k,
    h = c.height * k;
  g.drawImage(c, left ? x : x - w / 2, y - h / 2, w, h);
}
export function small(
  g: G,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  align: CanvasTextAlign = 'left',
  weight = 800,
): number {
  g.save();
  g.font = `${weight} ${size}px ${SMALL}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillStyle = fill;
  g.fillText(text, x, y);
  const w = g.measureText(text).width;
  g.restore();
  return w;
}
const wide = new Map<string, number>();
export function smallWidth(text: string, size: number, weight = 800): number {
  const key = `${weight}|${text}`;
  let w = wide.get(key);
  if (w === undefined) {
    ruler ??= sheet(8, 8)[1];
    ruler.font = `${weight} 100px ${SMALL}`;
    ruler.fontStretch = 'normal';
    w = ruler.measureText(text).width / 100;
    if (wide.size > 200) wide.clear();
    wide.set(key, w);
  }
  return w * size;
}
/** A shout is in capitals, but a small x at both ends of a name stays what it is. */
export const shout = (name: string) => name.toLocaleUpperCase('en');
