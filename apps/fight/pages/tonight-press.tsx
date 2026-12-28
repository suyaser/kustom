// My corner of the print shop, on top of ui/paint: figures cut out with scissors, letters carved to fit around a figure,
// scraps of torn paper, the belt. Everything is drawn once and then only moved.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx, rnd, torn, type Side } from '../ui/kit';
import { Bake, paper, picture, ready, specks, trace, type G } from '../ui/paint';
import { cutFile, stamp, type place } from '../ui/fighter';
import { META } from '../ui/meta';
import { WEAR } from './tonight-tex';

type P = [number, number];
export type Placed = NonNullable<ReturnType<typeof place>>;
export const WEARS = [WEAR];
export const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  GOLD = '#ffc629';

/** True once these pictures are there (or are known to be missing). */
export function useReady(paths: string[]) {
  const [, up] = useState(0),
    gone = useRef(new Set<string>()),
    key = paths.join();
  useLayoutEffect(() => {
    let live = true;
    const miss = paths.filter((p) => !ready(p) && !gone.current.has(p));
    if (miss.length)
      Promise.allSettled(miss.map(picture)).then((r) => {
        r.forEach((x, i) => x.status === 'rejected' && gone.current.add(miss[i]!));
        if (live) up((n) => n + 1);
      });
    return () => {
      live = false;
    };
  }, [key]);
  return paths.every((p) => ready(p) || gone.current.has(p));
}
export function useFont(text: string) {
  const [ok, set] = useState(false);
  useLayoutEffect(() => {
    let live = true;
    Promise.all([
      document.fonts.load('900 60px Any', text),
      document.fonts.load('60px Box', 'KUSTOM'),
      document.fonts.load('800 20px Arc', text),
    ]).then(
      () => live && set(true),
      () => live && set(true),
    );
    return () => {
      live = false;
    };
  }, [text]);
  return ok;
}

/* ------------------------------------------------------------- scissors */

interface Cutline {
  polys: P[][] /** upper edge of the figure for a column 0..1, in figure heights */;
  top: (u: number) => number;
}
const lines = new Map<string, Cutline>(),
  nothing: Cutline = { polys: [], top: () => 0.5 };
const N = 250,
  PAD = 10,
  AWAY = 3.1;
/** The line the scissors take around a figure: a little away from it, in short straight cuts. */
export function cutline(champ: string): Cutline {
  const hit = lines.get(champ);
  if (hit) return hit;
  const i = ready(cutFile(champ)),
    m = META[champ];
  if (!i || !m) return nothing;
  const k = N / Math.max(m.w, m.h),
    W = Math.ceil(m.w * k) + PAD * 2,
    H = Math.ceil(m.h * k) + PAD * 2,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(i, PAD, PAD, m.w * k, m.h * k);
  let a: Uint8ClampedArray;
  try {
    a = g.getImageData(0, 0, W, H).data;
  } catch {
    lines.set(champ, nothing);
    return nothing;
  }
  const d = new Float32Array(W * H);
  for (let q = 0; q < d.length; q++)
    d[q] = 1.2 * (1 - Math.min(1, a[q * 4 + 3]! / 130)) + (a[q * 4 + 3]! > 60 ? 0 : 90);
  const pass = (y0: number, y1: number, s: number) => {
    for (let y = y0; y !== y1; y += s)
      for (let x = s > 0 ? 1 : W - 2; x > 0 && x < W - 1; x += s) {
        const q = y * W + x;
        d[q] = Math.min(
          d[q]!,
          d[q - s]! + 1,
          d[q - W * s]! + 1,
          d[q - W * s - 1]! + Math.SQRT2,
          d[q - W * s + 1]! + Math.SQRT2,
        );
      }
  };
  pass(1, H, 1);
  pass(H - 2, -1, -1);
  const v = (x: number, y: number) => (x < 1 || y < 1 || x > W - 2 || y > H - 2 ? -1 : AWAY - d[y * W + x]!),
    next = new Map<number, [number, P]>();
  const eH = (x: number, y: number) => 2 * (y * W + x),
    eV = (x: number, y: number) => 2 * (y * W + x) + 1;
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const A = v(x, y),
        B = v(x + 1, y),
        C = v(x + 1, y + 1),
        D = v(x, y + 1),
        n = (A > 0 ? 1 : 0) | (B > 0 ? 2 : 0) | (C > 0 ? 4 : 0) | (D > 0 ? 8 : 0);
      if (!n || n === 15) continue;
      const T: [number, P] = [eH(x, y), [x + A / (A - B), y]],
        R: [number, P] = [eV(x + 1, y), [x + 1, y + B / (B - C)]],
        U: [number, P] = [eH(x, y + 1), [x + D / (D - C), y + 1]],
        L: [number, P] = [eV(x, y), [x, y + A / (A - D)]];
      const go = (f: [number, P], t: [number, P]) => next.set(f[0], [t[0], f[1]]);
      if (n === 1) go(L, T);
      else if (n === 2) go(T, R);
      else if (n === 4) go(R, U);
      else if (n === 8) go(U, L);
      else if (n === 3) go(L, R);
      else if (n === 6) go(T, U);
      else if (n === 12) go(R, L);
      else if (n === 9) go(U, T);
      else if (n === 7) go(L, U);
      else if (n === 14) go(T, L);
      else if (n === 13) go(R, T);
      else if (n === 11) go(U, R);
      else if (n === 5) {
        go(L, T);
        go(R, U);
      } else {
        go(T, R);
        go(U, L);
      }
    }
  const loops: { p: P[]; a: number }[] = [];
  while (next.size) {
    const [s] = next.keys();
    let e = s!;
    const p: P[] = [];
    while (next.has(e)) {
      const [t, q] = next.get(e)!;
      next.delete(e);
      p.push(q);
      e = t;
    }
    let ar = 0;
    p.forEach(([x, y], j) => {
      const [X, Y] = p[(j + 1) % p.length]!;
      ar += x * Y - X * y;
    });
    if (Math.abs(ar) > 90) loops.push({ p, a: ar });
  }
  loops.sort((x, y) => Math.abs(y.a) - Math.abs(x.a));
  const sign = Math.sign(loops[0]?.a ?? 1);
  const cut = (p: P[], tol: number): P[] => {
    if (p.length < 3) return p;
    const [x0, y0] = p[0]!,
      [x1, y1] = p[p.length - 1]!,
      L = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
    let far = 0,
      at = 0;
    for (let j = 1; j < p.length - 1; j++) {
      const [x, y] = p[j]!,
        q = L < 1e-3 ? Math.hypot(x - x0, y - y0) : Math.abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / L;
      if (q > far) {
        far = q;
        at = j;
      }
    }
    return far < tol
      ? [p[0]!, p[p.length - 1]!]
      : [...cut(p.slice(0, at + 1), tol).slice(0, -1), ...cut(p.slice(at), tol)];
  };
  const polys = loops
    .filter((l) => Math.sign(l.a) === sign || Math.abs(l.a) > 420)
    .map((l) => {
      const h = Math.floor(l.p.length / 2);
      return [
        ...cut(l.p.slice(0, h + 1), 0.75).slice(0, -1),
        ...cut([...l.p.slice(h), l.p[0]!], 0.75).slice(0, -1),
      ].map(([x, y]): P => [(x - PAD) / (m.w * k), (y - PAD) / (m.h * k)]);
    });
  const up = new Float32Array(W).fill(9);
  for (let x = 0; x < W; x++)
    for (let y = 1; y < H - 1; y++)
      if (v(x, y) > 0) {
        up[x] = (y - PAD) / (m.h * k);
        break;
      }
  const r: Cutline = {
    polys,
    top: (u) => {
      const x = u * m.w * k + PAD;
      return x < 1 || x > W - 2 ? 9 : up[Math.round(x)]!;
    },
  };
  lines.set(champ, r);
  return r;
}
/** The kit's `place` without its rule for the top edge: on my posters a figure stands free above, the scissors go around them. */
export function stand(
  key: string,
  side: Side,
  w: number,
  h: number,
  at: P,
  r: number,
  floor = h,
): Placed | null {
  const m = META[key];
  if (!m) return null;
  const want = side === 'blue' ? 'right' : 'left',
    flip = m.facing !== 'front' && m.facing !== want,
    cut = (m.cut ?? '').replace(/[lr]/g, (c) => (flip ? (c === 'l' ? 'r' : 'l') : c));
  const fx = flip ? m.w - m.face[0] : m.face[0],
    fy = m.face[1];
  let k = r / m.face[2];
  if (cut.includes('b')) k = Math.max(k, Math.min(k * 1.5, (floor - at[1]) / (m.h - fy)));
  if (cut.includes('l')) k = Math.max(k, Math.min(k * 1.5, at[0] / fx));
  if (cut.includes('r')) k = Math.max(k, Math.min(k * 1.5, (w - at[0]) / (m.w - fx)));
  let x = at[0] - fx * k,
    y = at[1] - fy * k;
  if (cut.includes('l') && x > 0) x = 0;
  if (cut.includes('r') && x + m.w * k < w) x = w - m.w * k;
  if (cut.includes('b') && y + m.h * k < floor) y = floor - m.h * k;
  return { flip, k, x, y, w: m.w * k, h: m.h * k };
}
/** Riot's own picture, for a champion nobody has cut out yet: a whole rectangle, not a figure. */
export const photo = (champ: string) => META[champ]?.src === 'riot';
/** Such a picture with the face exactly where we want it: it is always cropped, so it does not have to reach the edges. */
export const plain = (champ: string, at: P, r: number): Placed | null => {
  const m = META[champ];
  if (!m) return null;
  const k = r / m.face[2];
  return { flip: false, k, x: at[0] - m.face[0] * k, y: at[1] - m.face[1] * k, w: m.w * k, h: m.h * k };
};
/** Where a figure stands of which the scissors leave only a part: its painting has to reach their line, not the edge of the poster. So the face stays where it was asked for. */
export const within = (
  champ: string,
  side: Side,
  w: number,
  h: number,
  at: P,
  r: number,
  floor = h,
  crop?: P[],
): Placed | null => {
  if (!crop) return stand(champ, side, w, h, at, r, floor);
  if (photo(champ)) return plain(champ, at, r);
  const xs = crop.map((q) => q[0]),
    x0 = Math.max(0, Math.min(...xs)),
    p = stand(
      champ,
      side,
      Math.min(w, Math.max(...xs)) - x0,
      h,
      [at[0] - x0, at[1]],
      r,
      Math.min(floor, Math.max(...crop.map((q) => q[1]))),
    );
  return p && { ...p, x: p.x + x0 };
};
/** How far that moved the face, in parts of its size. A painting that ends early is pushed until its straight edge is out of sight, and the face goes with it. */
export const slip = (champ: string, p: Placed, at: P, r: number) => {
  const m = META[champ]!;
  return (
    Math.hypot(p.x + (p.flip ? m.w - m.face[0] : m.face[0]) * p.k - at[0], p.y + m.face[1] * p.k - at[1]) / r
  );
};
/** The upper edge of a cutting line, for a place x. */
export const lid = (line: P[]) => (x: number) => {
  let y = 1e6;
  line.forEach(([a, b], i) => {
    const [c, d] = line[(i + 1) % line.length]!;
    if (a <= x !== c <= x) y = Math.min(y, b + ((x - a) / (c - a)) * (d - b));
  });
  return y;
};
/** Where the figure begins, seen from above, for a place x on the poster. What the scissors take away does not count. */
export const roof = (champ: string, p: Placed, crop?: P[]): ((x: number) => number) => {
  if (crop) {
    const f = roof(champ, p),
      l = lid(crop);
    return (x) => Math.max(f(x), l(x));
  }
  if (photo(champ)) {
    const [fx, fy, R] = META[champ]!.face,
      X = p.x + fx * p.k,
      Y = p.y + (fy - R * 2.6) * p.k;
    return (x: number) => (Math.abs(x - X) < R * p.k * 2.4 ? Y : 9999);
  }
  const c = cutline(champ);
  return (x: number) => {
    const u = (x - p.x) / p.w;
    return p.y + c.top(p.flip ? 1 - u : u) * p.h;
  };
};
const lay = (g: G, champ: string, p: Placed) => {
  g.beginPath();
  for (const q of cutline(champ).polys)
    trace(
      g,
      q.map(([u, v]): P => [p.x + (p.flip ? 1 - u : u) * p.w, p.y + v * p.h]),
    );
};

/** Scissors that go straight through capes and weapons: only head and shoulders stay. */
export const bust = (at: P, r: number, seed: number, wide = 2.1, up = 2.3, down = 9): P[] => {
  const q = rnd(seed),
    j = (v: number) => v + (q() - 0.5) * r * 0.3,
    [x, y] = at;
  return [
    [j(x - r * wide * 0.72), j(y - r * up)],
    [j(x + r * wide * 0.7), j(y - r * up)],
    [j(x + r * wide), j(y - r * up * 0.55)],
    [j(x + r * wide * 1.06), j(y + r * 1.2)],
    [j(x + r * wide * 1.1), y + r * down],
    [j(x - r * wide * 1.1), y + r * down],
    [j(x - r * wide * 1.04), j(y + r * 1.1)],
    [j(x - r * wide), j(y - r * up * 0.5)],
  ];
};
export const shrinkTo = (p: P[], by: number): P[] => {
  const cx0 = p.reduce((n, q) => n + q[0], 0) / p.length,
    cy0 = p.reduce((n, q) => n + q[1], 0) / p.length;
  return p.map(([x, y]) => {
    const l = Math.hypot(x - cx0, y - cy0) || 1;
    return [x - ((x - cx0) / l) * by, y - ((y - cy0) / l) * by];
  });
};
export interface Scissor {
  edge?: string | null /** cut through the figure along this line */;
  crop?: P[] /** soft shadow on the paper behind, in px */;
  lift?: number /** paint them as a black paper shape instead */;
  ink?: string;
}
/** A figure cut out of their painting with scissors: a rim of white paper, a shadow, and the painting itself untouched. */
export function cutout(g: G, champ: string, p: Placed, { edge = PAPER, lift = 14, ink, crop }: Scissor = {}) {
  const d = g.getTransform().a || 1;
  if (crop) {
    const T = g.getTransform(),
      c = document.createElement('canvas');
    c.width = g.canvas.width;
    c.height = g.canvas.height;
    const q = c.getContext('2d')!;
    q.setTransform(T);
    q.save();
    q.beginPath();
    trace(q, crop);
    q.clip();
    cutout(q, champ, p, { edge, ink, lift: 0 });
    q.restore();
    if (edge && !ink) {
      const rim = Math.max(p.w, p.h) * (AWAY / N);
      q.save();
      q.beginPath();
      trace(q, crop);
      trace(q, shrinkTo(crop, rim * 1.25).reverse());
      q.clip('evenodd');
      q.globalCompositeOperation = 'source-atop';
      q.fillStyle = edge;
      q.fillRect(-9999, -9999, 19999, 19999);
      q.restore();
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (lift) {
      g.shadowColor = 'rgba(20,4,0,.5)';
      g.shadowBlur = lift * d;
      g.shadowOffsetX = lift * 0.35 * d;
      g.shadowOffsetY = lift * 0.75 * d;
    }
    g.drawImage(c, 0, 0);
    g.restore();
    return;
  }
  if (edge || ink) {
    g.save();
    if (lift) {
      g.shadowColor = 'rgba(20,4,0,.5)';
      g.shadowBlur = lift * d;
      g.shadowOffsetX = lift * 0.35 * d;
      g.shadowOffsetY = lift * 0.75 * d;
    }
    g.fillStyle = ink ?? edge!;
    lay(g, champ, p);
    g.fill();
    g.restore();
  }
  if (!ink) smooth(g, champ, p);
}
/** The painting itself, its cut edge softened by a hair: only the edge, never the inside. */
function smooth(g: G, champ: string, p: Placed) {
  const T = g.getTransform(),
    W = g.canvas.width,
    H = g.canvas.height,
    layer = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const q = c.getContext('2d')!;
      q.setTransform(T);
      return [c, q] as const;
    };
  const [a, qa] = layer(),
    [b, qb] = layer();
  stamp(qa, champ, p);
  const px = Math.max(0.8, Math.min(2.6, p.k * (T.a || 1) * 1.5));
  qb.setTransform(1, 0, 0, 1, 0, 0);
  qb.filter = `blur(${px.toFixed(2)}px)`;
  qb.drawImage(a, 0, 0);
  qb.filter = 'none';
  qb.globalCompositeOperation = 'source-in';
  qa.setTransform(1, 0, 0, 1, 0, 0);
  qa.globalCompositeOperation = 'destination-in';
  qa.drawImage(b, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(a, 0, 0);
  g.restore();
}
/** Same as the kit's Fighter, with the white rim. Drawn once, moves freely. */
export function Cut({
  champ,
  side,
  w,
  h,
  at,
  r,
  floor,
  air = 70,
  className,
  style,
  label,
  ...s
}: {
  champ: string;
  side: Side;
  w: number;
  h: number;
  at: P;
  r: number;
  floor?: number;
  air?: number;
  className?: string;
  style?: CSSProperties;
  label?: string;
} & Scissor) {
  const p = within(champ, side, w, h, at, r, floor, s.crop),
    file = cutFile(champ);
  if (!p) return null;
  const m = 40,
    x0 = Math.max(p.x - m, -air),
    y0 = Math.max(p.y - m, -air),
    x1 = Math.min(p.x + p.w + m, w + air),
    y1 = Math.min(p.y + p.h + m, h + air);
  if (x1 <= x0 || y1 <= y0) return null;
  return (
    <Bake
      label={label}
      className={className}
      w={x1 - x0}
      h={y1 - y0}
      need={[file]}
      on={[file, p.x, p.y, p.w, p.flip, s.edge, s.ink, s.lift, s.crop?.[0]?.[0]]}
      style={{ ...style, left: x0, top: y0, transformOrigin: `${at[0] - x0}px ${at[1] - y0}px` }}
      draw={(g) =>
        cutout(
          g,
          champ,
          { ...p, x: p.x - x0, y: p.y - y0 },
          { ...s, crop: s.crop?.map(([x, y]) => [x - x0, y - y0]) },
        )
      }
    />
  );
}

/** Riot's picture on a poster with a name above it: torn out and pasted on below the name, so that it never covers a letter. `top`: where its torn edge runs. */
export function TornOff({
  champ,
  w,
  h,
  top,
  at,
  r,
  className,
  label,
}: {
  champ: string;
  w: number;
  h: number;
  top: number;
  at: P;
  r: number;
  className?: string;
  label?: string;
}) {
  const p = plain(champ, at, r),
    file = cutFile(champ),
    y0 = top - 34;
  if (!p) return null;
  return (
    <Bake
      label={label}
      className={className}
      w={w + 60}
      h={h - y0 + 20}
      need={[file]}
      on={[file, top, p.x, p.y, p.k]}
      style={{ left: -30, top: y0, transformOrigin: `${at[0] + 30}px ${at[1] - y0}px` }}
      draw={(g, W, H) => {
        const d = g.getTransform().a || 1,
          line = (y: number, s: number) => torn(-10, y, W + 10, y, s, 1.1),
          rest: P[] = [
            [W + 10, H + 20],
            [-10, H + 20],
          ];
        g.save();
        g.shadowColor = 'rgba(20,4,0,.55)';
        g.shadowBlur = 15 * d;
        g.fillStyle = PAPER;
        g.beginPath();
        trace(g, [...line(24, 41), ...rest]);
        g.fill();
        g.restore();
        g.save();
        g.beginPath();
        trace(g, [...line(36, 43), ...rest]);
        g.clip();
        stamp(g, champ, { ...p, x: p.x + 30, y: p.y - y0 }, file);
        paper(g, W, H, 0.4);
        g.restore();
      }}
    />
  );
}

/* --------------------------------------------------------------- letters */

const STRETCH = [
  'ultra-condensed',
  'extra-condensed',
  'condensed',
  'semi-condensed',
  'normal',
  'semi-expanded',
  'expanded',
  'ultra-expanded',
];
/** Sets one line of the fat letter so that it is exactly `w` wide and its capitals `cap` tall. */
export function setLine(g: G, text: string, x: number, y: number, w: number, cap: number, squeeze = 0.74) {
  let s = cap / 0.7,
    f = 0,
    wide = 0;
  for (let i = STRETCH.length - 1; i >= 0; i--) {
    g.font = `900 ${STRETCH[i]} ${s}px Any`;
    const m = g.measureText(text);
    wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    f = i;
    if (wide <= w * 1.04) break;
  }
  let k = w / wide;
  if (k < squeeze) {
    s *= k / squeeze;
    k = squeeze;
  }
  if (k > 1.5) k = 1.5;
  g.font = `900 ${STRETCH[f]} ${s}px Any`;
  const m = g.measureText(text),
    H = g.measureText('H').actualBoundingBoxAscent;
  wide = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * k;
  g.save();
  g.translate(x + (w - wide) / 2, y + (cap + H) / 2);
  g.scale(k, 1);
  g.fillText(text, m.actualBoundingBoxLeft, 0);
  g.restore();
  return { cap: H, k, font: g.font, left: m.actualBoundingBoxLeft };
}
/** Wood type is never perfect: grain, dents and salt where the ink did not reach the paper. */
export function wear(g: G, w: number, h: number, a = 0.9, size = 1) {
  const t = ready(WEAR);
  if (!t) return;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = a;
  g.scale(size, size);
  g.fillStyle = g.createPattern(t, 'repeat')!;
  g.fillRect(0, 0, w / size, h / size);
  g.restore();
}

/** One line of letters whose upper and lower edge follow a curve, the way the old poster shops carved a name around a
 *  photograph. Every letter is its own finished picture, so they can be stamped one after the other. */
export function Carved({
  text,
  w,
  h,
  top,
  bottom,
  on,
  ink = INK,
  className,
  worn = 0.9,
  still,
}: {
  text: string;
  w: number;
  h: number;
  top: (x: number) => number;
  bottom: (x: number) => number;
  on: unknown[];
  ink?: string;
  className?: string;
  worn?: number;
  still?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null),
    ok = useFont(text),
    tex = useReady([WEAR]),
    list = [...text];
  useLayoutEffect(() => {
    const e = box.current;
    if (!e || !ok || !tex || w < 10) return;
    const d = Math.min(2, e.ownerDocument.defaultView?.devicePixelRatio || 1),
      W = Math.round(w * d),
      H = Math.round(h * d);
    let M = 0;
    for (let x = 0; x <= w; x += 8) M = Math.max(M, bottom(x) - top(x));
    M = Math.min(1500, Math.round(M * d));
    const a = document.createElement('canvas'),
      over = Math.round(M * 0.06);
    a.width = W;
    a.height = M + over * 2;
    const g = a.getContext('2d')!;
    g.fillStyle = ink;
    let mean = 0;
    for (let i = 0; i < 40; i++) mean += (bottom((i / 39) * w) - top((i / 39) * w)) / 40;
    const s = Math.max(0.2, (mean * d) / M);
    g.save();
    g.translate(0, over);
    g.scale(1, 1 / s);
    const set = setLine(g, text, 0, 0, W, M * s, 0.6),
      real = set.cap / s,
      y0 = over + (M - real) / 2;
    g.restore();
    g.font = set.font;
    const ends = list.map((_, i) => (g.measureText(text.slice(0, i + 1)).width - set.left * 0) * set.k),
      all = ends[ends.length - 1] ?? 1,
      off = (W - all) / 2;
    const b = document.createElement('canvas');
    b.width = W;
    b.height = H;
    const q = b.getContext('2d')!;
    q.imageSmoothingQuality = 'high';
    for (let x = 0; x < W; x++) {
      const t = top(x / d) * d,
        l = bottom(x / d) * d,
        z = (l - t) / real;
      q.drawImage(a, x, 0, 1, a.height, x, t - y0 * z, 1, a.height * z);
    }
    if (worn) wear(q, W, H, worn, d);
    const cs = [...e.children] as HTMLCanvasElement[];
    cs.forEach((c, i) => {
      const x0 = Math.max(0, Math.round((i ? ends[i - 1]! : -off) + off) - 1),
        x1 = Math.min(W, Math.round(i === cs.length - 1 ? W : ends[i]! + off) + 1);
      c.width = Math.max(1, x1 - x0);
      c.height = H;
      c.style.left = x0 / d + 'px';
      c.style.width = c.width / d + 'px';
      c.style.height = H / d + 'px';
      c.getContext('2d')!.drawImage(b, -x0, 0);
    });
  }, [ok, tex, text, w, h, ink, worn, ...on]);
  return (
    <div
      ref={box}
      className={cx('tn-carved', !still && 'tn-stamped', className)}
      role="img"
      aria-label={text}
    >
      {list.map((_, i) => (
        <canvas key={i} style={{ '--i': i } as CSSProperties} />
      ))}
    </div>
  );
}
/** A curve that keeps `gap` above the figure, softened so that the letters stay letters. */
export function valley(
  who: [string, Placed | null, P[]?][],
  w: number,
  gap: number,
  low: number,
  high: number,
  soft = 0.075,
  steep = 0.7,
  /** something else the letters have to end above */ also?: (x: number) => number,
) {
  const n = 180,
    a = new Float32Array(n + 1).fill(low);
  for (const [champ, p, crop] of who)
    if (p) {
      const f = roof(champ, p, crop);
      for (let i = 0; i <= n; i++) a[i] = Math.min(a[i]!, f((i / n) * w));
    }
  if (also) for (let i = 0; i <= n; i++) a[i] = Math.min(a[i]!, also((i / n) * w));
  // never steeper than a letter can follow
  const most = (steep * w) / n;
  for (let i = 1; i <= n; i++) a[i] = Math.min(a[i]!, a[i - 1]! + most);
  for (let i = n - 1; i >= 0; i--) a[i] = Math.min(a[i]!, a[i + 1]! + most);
  const wide = Math.round(n * 0.022),
    b = a.map((_, i) => {
      let m = low;
      for (let j = Math.max(0, i - wide); j <= Math.min(n, i + wide); j++) m = Math.min(m, a[j]!);
      return m;
    }),
    s = soft * n,
    r = Math.ceil(s * 2.6);
  const c = b.map((_, i) => {
    let t = 0,
      u = 0;
    for (let j = -r; j <= r; j++) {
      const q = Math.exp((-j * j) / (2 * s * s)),
        v = b[Math.min(n, Math.max(0, i + j))]!;
      t += v * q;
      u += q;
    }
    return Math.max(high, Math.min(t / u, b[i]! + gap * 1.4) - gap);
  });
  // one more light pass takes the kinks out that the limits made
  const e = c.map((_, i) => {
    let t = 0,
      u = 0;
    for (let j = -6; j <= 6; j++) {
      const v = c[Math.min(n, Math.max(0, i + j))]!,
        q = 7 - Math.abs(j);
      t += v * q;
      u += q;
    }
    return t / u;
  });
  return (x: number) => {
    const t = Math.min(n - 1e-4, Math.max(0, (x / w) * n)),
      i = Math.floor(t);
    return e[i]! + (e[i + 1]! - e[i]!) * (t - i);
  };
}

/* ----------------------------------------------------------------- paper */

const TONES: Record<string, [string, string, string]> = {
  paper: ['#fffdf6', '#ffffff', '#f7f1e3'],
  gold: ['#ffcf33', '#ffc629', '#ffb81c'],
  ink: ['#191516', '#0d0b0c', '#151112'],
  blue: ['#19e3ff', '#7df3ff', '#19d0ff'],
  red: ['#ffd21a', '#ffe95c', '#ffbf1a'],
  hot: ['#ff2a3f', '#e4002e', '#d1002a'],
  deepblue: ['#1b5cff', '#1b46e8', '#1b30d0'],
};
export type Tone = keyof typeof TONES;
/** The outline of a scrap torn on all four sides (or cut straight where a side is given as clean). Leaves `m` px of room around. */
export function scrapLine(W: number, H: number, m: number, seed: number, rough: number, clean = ''): P[] {
  const s = (c: string, x0: number, y0: number, x1: number, y1: number, n: number): P[] =>
    clean.includes(c)
      ? [
          [x0, y0],
          [x1, y1],
        ]
      : torn(x0, y0, x1, y1, seed + n, rough);
  return [
    ...s('t', m, m, W - m, m, 1),
    ...s('r', W - m, m, W - m, H - m, 2),
    ...s('b', W - m, H - m, m, H - m, 3),
    ...s('l', m, H - m, m, m, 4),
  ];
}
export function scrap(
  g: G,
  W: number,
  H: number,
  {
    seed = 1,
    tone = 'paper',
    m = 20,
    rough = 0.5,
    clean = '',
    fibre = 4,
    lift = 9,
  }: {
    seed?: number;
    tone?: Tone;
    m?: number;
    rough?: number;
    clean?: string;
    fibre?: number;
    lift?: number;
  } = {},
) {
  const d = g.getTransform().a || 1,
    line = scrapLine(W, H, m, seed, rough, clean);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.42)';
  g.shadowBlur = lift * d;
  g.shadowOffsetY = lift * 0.6 * d;
  g.shadowOffsetX = lift * 0.2 * d;
  g.fillStyle = tone === 'ink' ? '#3b3233' : '#fff';
  g.beginPath();
  trace(g, line);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, line);
  g.clip();
  g.beginPath();
  trace(g, scrapLine(W, H, m + (fibre && fibre), seed + 40, rough, clean));
  g.clip();
  const l = g.createLinearGradient(0, 0, W, H),
    c = TONES[tone]!;
  l.addColorStop(0, c[0]);
  l.addColorStop(0.5, c[1]);
  l.addColorStop(1, c[2]);
  g.fillStyle = l;
  g.fillRect(0, 0, W, H);
  paper(g, W, H, tone === 'ink' ? 0.3 : 0.62);
  specks(g, W, H, tone === 'ink' ? 0.1 : 0.22);
  g.restore();
}
/** A scrap of paper with words on it. x, y, w, h are the paper itself. */
export function Scrap({
  x,
  y,
  w,
  h,
  tilt = 0,
  className,
  style,
  children,
  seed = 1,
  tone = 'paper',
  rough,
  clean,
  fibre,
}: {
  x?: number;
  y?: number;
  w: number;
  h: number;
  tilt?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  seed?: number;
  tone?: Tone;
  rough?: number;
  clean?: string;
  fibre?: number;
}) {
  const m = 20;
  return (
    <div
      className={cx('tn-scrap', className)}
      style={{
        ...style,
        left: x === undefined ? undefined : x - m,
        top: y === undefined ? undefined : y - m,
        width: w + m * 2,
        height: h + m * 2,
        rotate: tilt ? tilt + 'deg' : undefined,
      }}
    >
      <Bake
        w={w + m * 2}
        h={h + m * 2}
        on={[seed, tone, rough, clean, fibre]}
        draw={(g) => scrap(g, w + m * 2, h + m * 2, { seed, tone, m, rough, clean, fibre })}
      />
      <div className="tn-scrap-in">{children}</div>
    </div>
  );
}
/** Rays in one printed colour. */
export function sun(g: G, x: number, y: number, R: number, n: number, color: string, spin = 0.06, from = 0) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.28319,
      b = a + Math.PI / n;
    g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
    g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R);
    g.lineTo(x + Math.cos(b) * from, y + Math.sin(b) * from);
    g.closePath();
  }
  g.fill();
}
export const seeded = rnd;
