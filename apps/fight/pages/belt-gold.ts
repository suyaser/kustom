// The engraver. The bare plates are cast by pages/belt-plates.py; here a name is cut into one of them (or stands up from
// black enamel). Light is worked out from the depth of the cut, with the same studio the plates were lit in.
import type { G } from '../ui/paint';
import { fit, layer, write, type Face } from './nights-press';
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const ramp = [
  [0, 14, 5, 1],
  [0.08, 44, 20, 3],
  [0.2, 96, 50, 7],
  [0.34, 152, 88, 14],
  [0.48, 201, 132, 27],
  [0.62, 236, 176, 54],
  [0.75, 253, 211, 99],
  [0.86, 255, 233, 153],
  [0.95, 255, 246, 208],
  [1.08, 255, 254, 244],
  [9, 255, 255, 250],
] as const;
const tone = (L: number, o: Uint8ClampedArray, i: number) => {
  let k = 0;
  while (L > ramp[k + 1]![0]) k++;
  const a = ramp[k]!,
    b = ramp[k + 1]!,
    t = Math.max(0, (L - a[0]) / (b[0] - a[0]));
  o[i] = a[1] + (b[1] - a[1]) * t;
  o[i + 1] = a[2] + (b[2] - a[2]) * t;
  o[i + 2] = a[3] + (b[3] - a[3]) * t;
};
/** What polished gold sees: a softbox above, a tall strip on the right, a thin one on the left, black between them. */
const room = (x: number, y: number, z: number) => {
  const s = 0.06,
    box = (u: number, v: number, cu: number, cv: number, hu: number, hv: number) =>
      (1 - step(hu - s, hu + s, Math.abs(u - cu))) * (1 - step(hv - s, hv + s, Math.abs(v - cv)));
  let L = 0.085 + 0.11 * Math.max(0, y) + 0.04 * Math.max(0, -y);
  L +=
    1.02 * box(x + y * 0.22, y, -0.16, -0.68, 0.62, 0.27) +
    0.8 * box(x, y + x * 0.1, 0.83, 0.05, 0.105, 0.62) +
    0.5 * box(x, y, -0.93, 0.16, 0.055, 0.5) +
    0.36 * box(x - y * 0.3, y, 0.1, 0.9, 0.7, 0.13) +
    0.72 * Math.exp(-((x + 0.1) ** 2 / 0.16 + (y + 0.15) ** 2 / 0.055)) +
    0.24 * Math.exp(-((x - 0.1) ** 2 + (y - 0.12) ** 2) / 0.32);
  return z < 0 ? L * (0.5 + 0.5 * (1 + z)) : L;
};
const M = 256;
let look: Uint8ClampedArray | null = null;
const studio = () => {
  if (look) return look;
  look = new Uint8ClampedArray(M * M * 3);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      let a = (i / (M - 1)) * 2 - 1,
        b = (j / (M - 1)) * 2 - 1;
      const q = Math.hypot(a, b);
      if (q > 0.999) {
        a *= 0.999 / q;
        b *= 0.999 / q;
      }
      const c = Math.sqrt(1 - a * a - b * b);
      tone(room(2 * c * a, 2 * c * b, 2 * c * c - 1), look, (j * M + i) * 3);
    }
  return look;
};
/** Distance to the nearest pixel outside (Felzenszwalb). */
function inside(a: Uint8ClampedArray, w: number, h: number): Float32Array {
  const INF = 1e9,
    g = new Float32Array(w * h),
    n = Math.max(w, h),
    v = new Int32Array(n),
    z = new Float32Array(n + 1),
    f = new Float32Array(n),
    d = new Float32Array(n);
  for (let i = 0; i < w * h; i++) g[i] = a[i * 4 + 3]! < 128 ? 0 : INF;
  const pass = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k--;
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) k++;
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]!;
    pass(h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) f[x] = g[o + x]!;
    pass(w);
    for (let x = 0; x < w; x++) g[o + x] = Math.sqrt(d[x]!);
  }
  return g;
}
/** Big letters, a little further apart than in print: the cut edges eat the gap between two of them. `up`: they stand up, polished, on black. Otherwise they are cut in and filled with black. x, y = top left (or middle) of the capitals, w = room for them. */
export function engrave(
  g: G,
  text: string,
  x: number,
  y: number,
  w: number,
  cap: number,
  o: { up?: boolean; align?: 'left' | 'center'; face?: Face; max?: number } = {},
) {
  const S = Math.max(1, g.getTransform().a || 1),
    n = [...text].length,
    s = fit(g, text, w - n * cap * 0.045, cap, {
      face: o.face,
      min: text.length > 15 ? 75 : text.length > 10 ? 62.5 : 50,
      max: o.max,
      pull: 1.1,
    }),
    air = s.cap * 0.045,
    full = s.w + n * air,
    pad = 5,
    over = s.cap * 0.42,
    W = Math.ceil((full + pad * 2) * S),
    H = Math.ceil((s.cap + over * 2) * S),
    [c, q] = layer(W, H);
  q.setTransform(S, 0, 0, S, 0, 0);
  q.letterSpacing = `${(air / s.sx).toFixed(2)}px`;
  q.fillStyle = '#fff';
  write(q, text, s, pad, over + s.cap);
  const im = q.getImageData(0, 0, W, H),
    px = im.data,
    d = inside(px, W, H),
    z = new Float32Array(W * H),
    L = studio(),
    half = M / 2 - 0.5;
  for (let i = 0; i < W * H; i++) {
    const a = px[i * 4 + 3]! / 255,
      t = d[i]! / S;
    z[i] = o.up
      ? (a * 0.5 + 2.3 * Math.sqrt(1 - (1 - Math.min(1, t / 2.6)) ** 2)) * S
      : -(a * 0.5 + Math.min(1.9, t * 0.9)) * S;
  }
  const out = q.createImageData(W, H),
    p = out.data;
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const i = Y * W + X,
        a = px[i * 4 + 3]! / 255,
        l = z[X ? i - 1 : i]!,
        r = z[X < W - 1 ? i + 1 : i]!,
        u = z[Y ? i - W : i]!,
        b = z[Y < H - 1 ? i + W : i]!,
        edge = Math.min(1, (Math.abs(r - l) + Math.abs(b - u)) * 0.55);
      if (!a && edge < 0.02) continue;
      const gx = (r - l) * 0.5 - (X / W - 0.5) * 0.22,
        gy = (b - u) * 0.5 - (Y / H - 0.5) * 0.5,
        n = 1 / Math.sqrt(gx * gx + gy * gy + 1),
        j = (((-gy * n + 1) * half + 0.5) | 0) * M + (((-gx * n + 1) * half + 0.5) | 0),
        t = j * 3,
        k = i * 4;
      if (o.up) {
        p[k] = L[t]!;
        p[k + 1] = L[t + 1]!;
        p[k + 2] = L[t + 2]!;
        p[k + 3] = 255 * a;
      } else if (a > 0.02) {
        const m = Math.max(0, L[t]! - 190) * 0.42;
        p[k] = 24 + m;
        p[k + 1] = 14 + m * 0.8;
        p[k + 2] = 8 + m * 0.5;
        p[k + 3] = 255 * Math.min(1, a * 1.15);
        if (a < 0.98) {
          const e = (1 - a) * edge;
          p[k] = p[k]! * (1 - e) + L[t]! * e;
          p[k + 1] = p[k + 1]! * (1 - e) + L[t + 1]! * e;
          p[k + 2] = p[k + 2]! * (1 - e) + L[t + 2]! * e;
        }
      } else {
        p[k] = L[t]!;
        p[k + 1] = L[t + 1]!;
        p[k + 2] = L[t + 2]!;
        p[k + 3] = 235 * edge;
      }
    }
  q.putImageData(out, 0, 0);
  const X0 = (o.align === 'center' ? x - (full - air) / 2 : x) - pad,
    Y0 = y + (cap - s.cap) / 2 - over; // a long name is lower, and stays in the middle of its line
  if (o.up) {
    g.save();
    g.globalAlpha = 0.6;
    g.shadowColor = '#000';
    g.shadowBlur = 3 * S;
    g.shadowOffsetX = 2 * S;
    g.shadowOffsetY = 3 * S;
    g.drawImage(c, X0, Y0, W / S, H / S);
    g.restore();
  }
  g.drawImage(c, X0, Y0, W / S, H / S);
  return s;
}
/** Small letters: black in the cut, light on the lower lip. */
export function small(
  g: G,
  text: string,
  x: number,
  y: number,
  size: number,
  o: { max?: number; align?: CanvasTextAlign; weight?: number } = {},
) {
  g.save();
  g.font = `${o.weight ?? 750} ${size}px Arc`;
  g.textAlign = o.align ?? 'left';
  let s = size;
  const m = g.measureText(text).width;
  if (o.max && m > o.max) {
    g.fontStretch = 'condensed';
    const n = g.measureText(text).width;
    if (n > o.max) {
      s = (size * o.max) / n;
      g.font = `${o.weight ?? 750} ${s}px Arc`;
      g.fontStretch = 'condensed';
    }
  }
  g.fillStyle = 'rgba(255,244,196,.75)';
  g.fillText(text, x + 0.3, y + 1);
  g.fillStyle = '#1d1006';
  g.fillText(text, x, y);
  g.restore();
}
