// The strap. One leather strap, one gold plate for every time the belt changed hands, newest on top. It swings to the corner
// that took it: left for blue, right for red. Where everything lies is worked out once (lay). The leather is painted in tiles
// (tile), every plate on its own (paintPlate): a plate is there whole or not at all, however fast somebody jumps.
import type { Reign } from '../data/facts';
import { rnd, type Side } from '../ui/kit';
import { place, stamp } from '../ui/fighter';
import { META } from '../ui/meta';
import { ready, type G } from '../ui/paint';
import { engrave, small } from './belt-gold';
import { after, kept, won } from './belt-words';
import {
  cutOf,
  FACES,
  fit,
  got,
  here,
  layer,
  line,
  man,
  mat,
  needs,
  smallFace,
  write,
  type Mat,
} from './nights-press';
import faces from '../ui/tex/faces.json';
export type Kind = 'bar' | 'wing' | 'shield' | 'crown' | 'bars' | 'wings';
export const SIZE: Record<Kind, [number, number]> = {
  bar: [560, 116],
  wing: [600, 158],
  shield: [640, 292],
  crown: [720, 572],
  bars: [356, 108],
  wings: [366, 152],
};
export interface Slot {
  r: Reign;
  kind: Kind;
  k: number;
  w: number;
  h: number;
  y: number;
  x: number;
  a: number;
  now: boolean;
}
export interface Stamp {
  text: string;
  y: number;
  x: number;
  a: number;
  small?: boolean;
}
export interface Word {
  text: string;
  y: number;
  long: number;
  tone: Side;
}
export interface Tip {
  head: string;
  text: string;
}
export interface Line {
  page: number;
  W: number;
  H: number;
  u: number;
  small: boolean;
  slots: Slot[];
  stamps: Stamp[];
  words: Word[];
  px: Float32Array;
  py: Float32Array;
  pa: Float32Array;
  pk: Float32Array;
  end: number;
  tip: Tip | null;
  key: string;
}
const STEP = 2;
export interface Ask {
  /** Width of the place it lies in. */ page: number /** The reign that is running. */;
  now: number /** Under every plate: who had it after. For one person's plates. */;
  notes: boolean /** The gold end of the strap. Without it the strap goes on under the canvas. */;
  tip: Tip | null;
  date: (d: string) => string;
  month: (d: string) => string;
  key: string;
}
export function lay(list: readonly Reign[], o: Ask): Line {
  const { page } = o,
    phone = page < 700,
    u = phone ? 1 : page > 1800 ? 1.3 : page > 1250 ? 1.12 : 1,
    W = phone ? Math.min(374, page - 14) : Math.min(620 * u, page - 60),
    k0 = phone ? (W - 10) / 356 : Math.min(1, W / (620 * u)) * u,
    slots: Slot[] = [],
    stamps: Stamp[] = [],
    words: Word[] = [];
  let y = phone ? 26 : 30,
    day0 = '',
    month = '';
  for (const r of list) {
    if (r.date !== day0 || o.notes) {
      day0 = r.date;
      const m = o.month(r.date);
      if (m !== month) {
        month = m;
        words.push({ text: m.toUpperCase(), y: y + 20, long: 0, tone: words.length % 2 ? 'red' : 'blue' });
      }
      y += phone ? 16 : 20 * u;
      const cap = phone ? 16 : 18 * u;
      stamps.push({ text: o.date(r.date).toUpperCase(), y: y + cap / 2, x: 0, a: 0 });
      y += cap + (phone ? 14 : 16 * u);
    }
    const now = r.no === o.now,
      kind: Kind = phone
        ? now || r.kept > 1
          ? 'crown'
          : r.kept
            ? 'wings'
            : 'bars'
        : now || r.kept > 3
          ? 'crown'
          : r.kept > 1
            ? 'shield'
            : r.kept
              ? 'wing'
              : 'bar',
      k = kind === 'crown' && phone ? (W + 6) / 720 : k0,
      [w, h] = SIZE[kind];
    if (kind === 'crown') y += 24 * k;
    slots.push({ r, kind, k, w: w * k, h: h * k, y: y + (h * k) / 2, x: 0, a: 0, now });
    y += h * k + (phone ? 10 : 13 * u);
    if (o.notes) {
      const cap = phone ? 13 : 13 * u;
      stamps.push({ text: after(r), y: y + 2 + cap / 2, x: 0, a: 0, small: true });
      y += cap + (phone ? 16 : 20 * u);
    }
  }
  const end = o.tip ? y + (phone ? 40 : 56 * u) : y + 120,
    H = o.tip ? end + (phone ? 152 : 262 * k0) : y + 46;
  // where the middle of the strap runs: pulled to the side that took it, then smoothed
  const n = Math.ceil(H / 8) + 24,
    t = new Float32Array(n),
    room = phone ? 2.5 : Math.max(4, Math.min(110, (page - W) / 2 - 30));
  for (const s of slots)
    for (let i = Math.floor((s.y - s.h / 2) / 8); i <= (s.y + s.h / 2) / 8; i++)
      if (i >= 0 && i < n) t[i] = (s.r.entry.side === 'blue' ? -1 : 1) * Math.min(1.6, 0.8 + s.r.kept * 0.2);
  for (let p = 0; p < 3; p++) {
    const r = phone ? 24 : 26,
      c = Float32Array.from(t);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += c[Math.min(n - 1, Math.max(0, i))]!;
    for (let i = 0; i < n; i++) {
      t[i] = sum / (2 * r + 1);
      sum += c[Math.min(n - 1, i + r + 1)]! - c[Math.max(0, i - r)]!;
    }
  }
  let m = 0;
  for (const v of t) m = Math.max(m, Math.abs(v));
  const at = (v: number) => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(v / 8))),
      f = Math.min(1, Math.max(0, v / 8 - i));
    return page / 2 + ((t[i]! * (1 - f) + t[i + 1]! * f) / (m || 1)) * room;
  };
  const N = Math.ceil((end + 100) / STEP),
    px = new Float32Array(N),
    py = new Float32Array(N),
    pa = new Float32Array(N),
    pk = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    py[i] = -60 + i * STEP;
    px[i] = at(py[i]!);
  }
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 6),
      b = Math.min(N - 1, i + 6);
    pa[i] = Math.atan2(-(px[b]! - px[a]!), py[b]! - py[a]!);
  }
  for (let i = 0; i < N; i++)
    pk[i] = (Math.abs(pa[Math.min(N - 1, i + 8)]! - pa[Math.max(0, i - 8)]!) / 16) * (W / 2);
  const seat = (q: { x: number; y: number; a: number }) => {
    const i = Math.min(N - 1, Math.max(0, Math.round((q.y + 60) / STEP)));
    q.x = px[i]!;
    q.a = pa[i]!;
  };
  slots.forEach(seat);
  stamps.forEach(seat);
  words.forEach((w, i) => {
    w.long = Math.min(1250, (words[i + 1]?.y ?? y) - w.y - 120);
  });
  return {
    page,
    W,
    H,
    u,
    small: phone,
    slots,
    stamps,
    words: phone || o.notes || (page - W) / 2 - room < 120 ? [] : words.filter((w) => w.long > 380),
    px,
    py,
    pa,
    pk,
    end,
    tip: o.tip,
    key: o.key,
  };
}

/* ------------------------------------------------------------------ leather */
const strips = new Map<string, HTMLCanvasElement>();
/** 720 px of strap, seen flat: grain, painted edges, a pressed groove, blue thread on the blue side and red on the red side. */
function strap(W: number, S: number): HTMLCanvasElement {
  const key = `strap${W}/${S}`,
    hit = strips.get(key);
  if (hit) return hit;
  const P = 720,
    [c, g] = layer(W * S, P * S);
  g.scale(S, S);
  const t = got('leather');
  g.fillStyle = '#171314';
  g.fillRect(0, 0, W, P);
  if (t) {
    const p = g.createPattern(t, 'repeat')!;
    p.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = p;
    g.fillRect(0, 0, W, P);
  }
  const sheen = g.createLinearGradient(0, 0, W, 0);
  [
    [0, 0],
    [0.06, 0.02],
    [0.27, 0.13],
    [0.5, 0.03],
    [0.78, 0.075],
    [0.95, 0.01],
    [1, 0],
  ].forEach(([a, b]) => sheen.addColorStop(a!, `rgba(196,190,214,${b})`));
  g.globalCompositeOperation = 'color-dodge';
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, P);
  g.globalCompositeOperation = 'source-over';
  const e = Math.max(5, W * 0.013),
    e2 = Math.max(15, W * 0.036),
    bar = (x: number, w: number, color: string) => {
      g.fillStyle = color;
      g.fillRect(x, 0, w, P);
    };
  for (const s of [0, 1]) {
    const at = (v: number) => (s ? W - v : v),
      gr = g.createLinearGradient(at(0), 0, at(e * 1.8), 0);
    gr.addColorStop(0, 'rgba(4,2,3,.95)');
    gr.addColorStop(0.42, 'rgba(10,6,7,.7)');
    gr.addColorStop(0.55, s ? 'rgba(190,170,160,.16)' : 'rgba(255,240,230,.42)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(s ? W - e * 1.8 : 0, 0, e * 1.8, P);
    const q = at(e2 * 0.62);
    bar(q - 1.2, 1.6, 'rgba(0,0,0,.78)');
    bar(q + 0.4, 1, 'rgba(255,240,230,.17)');
  }
  const st = 18,
    len = 11.5,
    r = rnd(4);
  for (const s of [0, 1])
    for (let y = 0; y < P; y += st) {
      const x = s ? W - e2 : e2,
        j = (r() - 0.5) * 0.9,
        tone = s ? ['#ff5a3a', '#d3152f', '#6d0214'] : ['#7fdcff', '#1f7bff', '#0b2a86'];
      g.save();
      g.translate(x + j, y + st / 2);
      g.rotate((s ? -1 : 1) * 0.13);
      g.lineCap = 'round';
      g.fillStyle = 'rgba(0,0,0,.85)';
      g.beginPath();
      g.ellipse(0, -len / 2 - 1.4, 2, 1.7, 0, 0, 7);
      g.ellipse(0, len / 2 + 1.4, 2, 1.7, 0, 0, 7);
      g.fill();
      const l = (dx: number, w: number, color: string) => {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(dx, -len / 2);
        g.lineTo(dx, len / 2);
        g.stroke();
      };
      l(1.5, 3.4, 'rgba(0,0,0,.7)');
      l(0, 3.3, tone[2]!);
      l(-0.2, 2.5, tone[1]!);
      l(-0.7, 0.9, tone[0]!);
      g.restore();
    }
  strips.set(key, c);
  if (strips.size > 4) strips.delete(strips.keys().next().value!);
  return c;
}
/* ------------------------------------------------------------------ one plate, finished */
const win: Record<Kind, [number, number, number, number]> = {
  bar: [43, 24, 68, 68],
  wing: [76, 27, 104, 104],
  shield: [72, 58, 176, 176],
  crown: [112, 104, 496, 206],
  bars: [32, 23, 62, 62],
  wings: [47, 34, 84, 84],
};
const enamel: Record<Side, [string, string, string, string]> = {
  blue: ['#0b2fd0', '#1b7dff', '#0a1f96', '#35b8ff'],
  red: ['#c4001f', '#ff4a22', '#860016', '#ff8f2a'],
};
/** Glass colour melted between gold wires: rays, as on the posters. */
export function glaze(
  g: G,
  side: Side,
  x: number,
  y: number,
  w: number,
  h: number,
  cx: number,
  cy: number,
  n: number,
  wire: number,
) {
  const c = enamel[side],
    R = Math.hypot(w, h);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const b = g.createLinearGradient(0, y, 0, y + h);
  b.addColorStop(0, c[2]);
  b.addColorStop(1, c[0]);
  g.fillStyle = b;
  g.fillRect(x, y, w, h);
  const l = g.createLinearGradient(0, y, 0, y + h);
  l.addColorStop(0, c[1]);
  l.addColorStop(1, c[3]);
  g.fillStyle = l;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = 0.1 + (i / n) * 6.28319,
      q = a + Math.PI / n;
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    g.lineTo(cx + Math.cos(q) * R, cy + Math.sin(q) * R);
    g.closePath();
  }
  g.fill();
  const ray = (dx: number, color: string, wd: number) => {
    g.strokeStyle = color;
    g.lineWidth = wd;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = 0.1 + (i / n) * Math.PI;
      g.moveTo(cx + dx, cy + dx);
      g.lineTo(cx + dx + Math.cos(a) * R, cy + dx + Math.sin(a) * R);
    }
    g.stroke();
  };
  ray(0.8, 'rgba(40,14,0,.55)', wire * 1.25);
  ray(0, '#e2a733', wire);
  ray(-0.3, '#ffeaa0', wire * 0.35);
  const s = g.createLinearGradient(x, y, x + w * 0.7, y + h);
  s.addColorStop(0, 'rgba(255,255,255,.34)');
  s.addColorStop(0.3, 'rgba(255,255,255,.06)');
  s.addColorStop(0.31, 'rgba(255,255,255,0)');
  g.fillStyle = s;
  g.fillRect(x, y, w, h);
  g.restore();
}
const known = new Set((faces as { list: { id: string }[] }).list.map((c) => c.id));
/** The champion in the window of a plate. The painting, else the small face, else (a champion newer than our pictures) the first letter in gold. */
function face(g: G, s: Slot, quick: boolean) {
  const e = s.r.entry,
    key = e.champ.key,
    [x, y, w, h] = win[s.kind],
    wide = s.kind === 'crown',
    fx = 0.5,
    fy = wide ? 0.4 : 0.47,
    rad = wide ? h * 0.27 : w * 0.3;
  glaze(
    g,
    e.side,
    x - 3,
    y - 3,
    w + 6,
    h + 6,
    x + w * fx,
    y + h * fy,
    wide ? 22 : 9,
    wide ? 2.6 : s.kind === 'shield' ? 2 : 1.2,
  );
  const p = cutOf(key) && !quick ? place(key, e.side, w, h, [w * fx, h * fy], rad, h) : null;
  if (p) {
    man(g, key, e.side, x, y, w, h, [fx, fy], rad);
    return p;
  }
  if (!known.has(key)) {
    const t = e.champ.name.slice(0, 1).toUpperCase(),
      f = fit(g, t, w * 0.7, h * 0.56, { pull: 1 });
    g.fillStyle = 'rgba(40,14,0,.6)';
    write(g, t, f, x + w / 2 + 2, y + h / 2 + f.cap / 2 + 2, 'center');
    g.fillStyle = '#ffe38a';
    write(g, t, f, x + w / 2, y + h / 2 + f.cap / 2, 'center');
    return null;
  }
  if (wide) {
    const q = 168;
    g.fillStyle = '#e2a733';
    g.fillRect(x + w / 2 - q / 2 - 4, y + h / 2 - q / 2 - 4, q + 8, q + 8);
    smallFace(g, key, x + w / 2 - q / 2, y + h / 2 - q / 2, q);
  } else smallFace(g, key, x - 1, y - 1, w + 2);
  return null;
}
const done = new Map<string, HTMLCanvasElement>(),
  fits = (g: G, t: string, size: number, w: number) => {
    g.save();
    g.font = `750 ${size}px Arc`;
    g.fontStretch = 'condensed';
    const m = g.measureText(t).width;
    g.restore();
    return m <= w;
  };
export function plate(s: Slot, S: number, quick = false): HTMLCanvasElement {
  const r = s.r,
    key = `${r.no}/${s.kind}/${s.k}/${S}/${s.now}/${r.kept}/${r.name}/${quick}`,
    hit = done.get(key);
  if (hit) {
    done.delete(key);
    done.set(key, hit);
    return hit;
  }
  const [w, h] = SIZE[s.kind],
    P = 14,
    up = s.kind === 'crown' ? 30 : 0,
    [c, g] = layer((w + P * 2) * s.k * S, (h + P * 2 + up) * s.k * S);
  g.setTransform(s.k * S, 0, 0, s.k * S, P * s.k * S, (P + up) * s.k * S);
  g.imageSmoothingQuality = 'high';
  const e = r.entry,
    [x, y, ww] = win[s.kind],
    im = got(s.kind as Mat),
    wide = s.kind === 'crown',
    who = r.name.toUpperCase(),
    f = 1 / s.k,
    p = face(g, s, quick);
  if (im) g.drawImage(im, -P, -P, w + P * 2, h + P * 2);
  if (p && wide) {
    // the head stands in front of the frame; what is far beside it melts away, so nothing ends in a straight edge
    const z = s.k * S,
      [m, q] = layer((ww - 20) * z, 90 * z);
    q.setTransform(z, 0, 0, z, 0, 0);
    q.translate(-10, 78);
    stamp(q, e.champ.key, p, here(e.champ.key, p.w));
    q.setTransform(z, 0, 0, z, 0, 0);
    q.globalCompositeOperation = 'destination-in';
    const l = q.createLinearGradient(0, 0, ww - 20, 0);
    [
      [0, 0],
      [0.2, 1],
      [0.8, 1],
      [1, 0],
    ].forEach(([a, b]) => l.addColorStop(a!, `rgba(0,0,0,${b})`));
    q.fillStyle = l;
    q.fillRect(0, 0, ww - 20, 90);
    if (p.y < -76 || META[e.champ.key]?.cut?.includes('t')) {
      const u = Math.max(0, 78 + p.y),
        t = q.createLinearGradient(0, u, 0, u + 34);
      t.addColorStop(0, 'rgba(0,0,0,0)');
      t.addColorStop(1, '#000');
      q.fillStyle = t;
      q.fillRect(0, 0, ww - 20, 90);
    }
    g.drawImage(m, x + 10, y - 78, ww - 20, 90);
  }
  const stone = got('ruby'),
    gem = (cx: number, cy: number, d: number) => {
      if (stone) {
        g.save();
        g.shadowColor = 'rgba(40,16,0,.75)';
        g.shadowBlur = 3 * S;
        g.shadowOffsetX = 1.5 * S;
        g.shadowOffsetY = 2.5 * S;
        g.drawImage(stone, cx - d * 0.85, cy - d * 0.85, d * 1.7, d * 1.7);
        g.restore();
      }
    };
  const name = (
    nx: number,
    ny: number,
    nw: number,
    cap: number,
    o: { up?: boolean; align?: 'center' } = {},
  ) => void engrave(g, who, nx, ny, nw, cap, o);
  const tell = (nx: number, ny: number, size: number, max: number, align?: CanvasTextAlign) => {
    const long = won(r);
    small(g, fits(g, long, size, max) ? long : won(r, true), nx, ny, size, { max, align });
  };
  if (s.kind === 'bar') {
    name(130, 27, 328, 32);
    tell(131, 86, 18, 328);
  }
  if (s.kind === 'bars') {
    name(112, 23, 212, 29);
    tell(112, 81, 16, 214);
  }
  if (s.kind === 'wing') {
    name(202, 30, 262, 37);
    tell(203, 92, 18, 266);
    gem(216, 118, 27);
    small(g, kept(r), 238, 124, 18);
  }
  if (s.kind === 'wings') {
    name(151, 26, 176, 31);
    tell(151, 82, 16, 178);
    gem(163, 107, 24);
    small(g, kept(r), 182, 113, 16, { max: 146 });
  }
  if (s.kind === 'shield') {
    for (let i = 0; i < r.kept; i++) gem(292 + i * 42, 86, 34);
    name(272, 120, 314, 47);
    tell(273, 200, 20, 258);
    small(g, kept(r), 273, 228, 20, { max: 226 });
  }
  if (wide) {
    const tiny = s.k < 0.8,
      size = tiny ? 16 * f : 21,
      n = r.kept,
      many = n > (tiny ? 7 : 10),
      d = Math.min(tiny ? 44 : 37, (tiny ? 400 : 440) / Math.max(1, n) / 1.26);
    name(360, 346, 520, 52, { up: true, align: 'center' });
    tell(360, tiny ? 457 : 450, size, tiny ? 420 : 390, 'center');
    if (!n) {
      if (s.now) small(g, 'Has it now', 360, tiny ? 492 : 482, size, { align: 'center', max: 300 });
    } else if (many) {
      const t = kept(r);
      small(g, t, 360, tiny ? 494 : 486, size, { align: 'center', max: 260 });
      for (const q of [-1, 1]) gem(360 + q * (tiny ? 168 : 134), tiny ? 487 : 480, tiny ? 40 : 32);
    } else for (let i = 0; i < n; i++) gem(360 + (i - (n - 1) / 2) * d * 1.26, tiny ? 492 : 486, d);
  }
  done.set(key, c);
  if (done.size > 40) done.delete(done.keys().next().value!);
  return c;
}
/** Room around a plate for its shadow. */
export const PAD = 36;
export const over = (s: Slot) => (s.kind === 'crown' ? 30 * s.k : 0);
/** The shadow of a kind of plate. A blur is the slowest thing here, so there is one for all plates of a kind. */
const shades = new Map<string, HTMLCanvasElement>();
function shade(s: Slot, S: number): HTMLCanvasElement | null {
  const key = `${s.kind}/${s.k}/${S}`,
    hit = shades.get(key),
    im = got(s.kind as Mat);
  if (hit || !im) return hit ?? null;
  const [pw, ph] = SIZE[s.kind],
    up = over(s),
    [c, g] = layer((s.w + PAD * 2) * S, (s.h + PAD * 2 + up) * S),
    off = 4000;
  g.shadowColor = 'rgba(0,0,0,.72)';
  g.shadowBlur = 15 * S;
  g.shadowOffsetX = off + 6 * S;
  g.shadowOffsetY = 11 * S;
  g.drawImage(
    im,
    (PAD - 14 * s.k) * S - off,
    (PAD + up - 14 * s.k) * S,
    (pw + 28) * s.k * S,
    (ph + 28) * s.k * S,
  );
  shades.set(key, c);
  if (shades.size > 12) shades.delete(shades.keys().next().value!);
  return c;
}
/** One plate with its shadow, in a box of its own that is PAD larger on every side. `quick`: the painting of the champion is not here yet. `on`: the pressed one, with a light edge along its own shape. */
export function paintPlate(g: G, s: Slot, quick = false, on = false) {
  const S = g.getTransform().a || 1,
    im = plate(s, S, quick),
    at = PAD - 14 * s.k,
    w = im.width / S,
    h = im.height / S,
    dark = shade(s, S);
  if (dark) g.drawImage(dark, 0, 0, dark.width / S, dark.height / S);
  g.drawImage(im, at, at, w, h);
  if (on) {
    const [c, q] = layer(im.width, im.height);
    q.drawImage(im, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = '#fffdf6';
    q.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.2832;
      g.drawImage(c, at + Math.cos(a) * 5, at + Math.sin(a) * 5, w, h);
    }
    g.drawImage(im, at, at, w, h);
  }
}
/** What a plate cannot do without, and what makes it fine. */
export const plateFirst = (s: Slot) => [mat(s.kind as Mat), mat('ruby'), FACES];
export const plateNeeds = (s: Slot) => [
  ...plateFirst(s),
  ...(cutOf(s.r.entry.champ.key)
    ? needs(s.r.entry.champ.key, s.kind === 'crown' || s.kind === 'shield' ? s.w : 1)
    : []),
];

/* ------------------------------------------------------------------ the floor and a piece of leather */
/** Letters painted on the ring floor, walked over for months. */
export function floorPaint(g: G, w: number, h: number, y0: number, tone: string, draw: (q: G) => void) {
  const S = g.getTransform().a || 1,
    [c, q] = layer(w * S, h * S);
  q.setTransform(S, 0, 0, S, 0, -y0 * S);
  q.fillStyle = tone;
  draw(q);
  const t = ready('ui/tex/speck.webp');
  q.globalCompositeOperation = 'destination-out';
  if (t)
    for (const [k, a, ox] of [
      [2.1, 0.95, 0],
      [0.9, 0.8, 300],
      [5.2, 0.62, 90],
    ] as const) {
      const p = q.createPattern(t, 'repeat')!;
      p.setTransform(new DOMMatrix().translate(ox, ox * 2).scale(k));
      q.globalAlpha = a;
      q.fillStyle = p;
      q.fillRect(0, y0, w, h);
    }
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.9;
  g.drawImage(c, 0, 0, w, h);
  g.restore();
}
export const INK: Record<Side, string> = { blue: '#1d49d6', red: '#d8172c' };
export function floor(g: G, w: number, h: number, y0: number) {
  const t = got('mat');
  g.fillStyle = '#e9e2d2';
  g.fillRect(0, 0, w, h);
  if (t) {
    const p = g.createPattern(t, 'repeat')!;
    p.setTransform(new DOMMatrix().translate(0, -(y0 % 1080)));
    g.fillStyle = p;
    g.fillRect(0, 0, w, h);
  }
}
/** A month, painted down the floor beside the strap. */
export function month(g: G, w: number, h: number, word: Word) {
  floorPaint(g, w, h, 0, INK[word.tone], (q) => {
    q.save();
    q.translate(w / 2, 0);
    q.rotate(Math.PI / 2);
    line(q, word.text, 0, -w / 2, h, w, { max: 150, pull: 1.3 });
    q.restore();
  });
}
/** Leather, dates and the gold end: h px of it from y0 down. The floor shows through beside it. */
export function tile(g: G, L: Line, y0: number, h: number) {
  const { W } = L,
    S = g.getTransform().a || 1,
    idx = (v: number) => Math.min(L.py.length - 1, Math.max(0, Math.floor((v + 60) / STEP))),
    far = Math.max(90, W * 0.26),
    a = idx(y0 - far),
    b = idx(Math.min(y0 + h + far, L.end + 8)) + 1;
  const run = (im: HTMLCanvasElement) => {
    const iw = im.width;
    for (let i = a; i < b; i++) {
      if (L.py[i]! > L.end + 6) break;
      const c = Math.cos(L.pa[i]!),
        s = Math.sin(L.pa[i]!);
      g.setTransform(S * c, S * s, -S * s, S * c, L.px[i]! * S, (L.py[i]! - y0) * S);
      g.drawImage(
        im,
        0,
        ((i * STEP) % 720) * S,
        iw,
        STEP * S,
        -W / 2,
        -0.5 - L.pk[i]! * 0.5,
        W,
        STEP + 1 + L.pk[i]!,
      );
    }
    g.setTransform(S, 0, 0, S, 0, 0);
  };
  g.save();
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = a; i < b; i += 5) {
    if (L.py[i]! > L.end) break;
    const x = L.px[i]! + 8,
      v = L.py[i]! - y0 + 13;
    if (i === a) g.moveTo(x, v);
    else g.lineTo(x, v);
  }
  g.strokeStyle = 'rgba(28,14,8,.062)';
  for (let q = 0; q < 13; q++) {
    g.lineWidth = W - 22 + q * q * 0.52;
    g.stroke();
  }
  g.restore();
  run(strap(W, S));
  for (const s of L.stamps)
    if (Math.abs(s.y - y0 - h / 2) < h / 2 + 40) {
      g.save();
      g.translate(s.x, s.y - y0);
      g.rotate(s.a);
      if (s.small) {
        const z = L.small ? 17 : 19 * L.u;
        g.font = `650 ${z}px Arc`;
        g.textAlign = 'center';
        const m = g.measureText(s.text).width;
        if (m > W * 0.84) g.scale((W * 0.84) / m, 1);
        g.fillStyle = 'rgba(0,0,0,.9)';
        g.fillText(s.text, 0, z * 0.35 - 1.1);
        g.fillStyle = '#e6c069';
        g.fillText(s.text, 0, z * 0.35);
      } else {
        const cap = L.small ? 16 : 18 * L.u,
          foil = (dy: number, color: string) => {
            g.fillStyle = color;
            line(g, s.text, -W * 0.34, -cap / 2 + dy, W * 0.68, cap, {
              face: 'Box',
              align: 'center',
              pull: 1,
            });
          };
        foil(-1.2, 'rgba(0,0,0,.9)');
        foil(1.1, 'rgba(255,240,225,.22)');
        foil(0, '#d9a437');
      }
      g.restore();
    }
  if (L.tip && L.end - y0 < h + 290 && L.end + 290 > y0) {
    const im = got('tip'),
      k = (W + 14) / 520,
      i = idx(L.end - 20),
      d = L.small;
    if (im) {
      g.save();
      g.translate(L.px[i]!, L.end - y0 - 40 * k);
      g.rotate(L.pa[i]!);
      g.shadowColor = 'rgba(0,0,0,.62)';
      g.shadowBlur = 16 * S;
      g.shadowOffsetX = 8 * S;
      g.shadowOffsetY = 14 * S;
      g.drawImage(im, (-260 - 14) * k, -14 * k, 548 * k, 258 * k);
      g.shadowColor = 'transparent';
      engrave(g, L.tip.head.toUpperCase(), 0, 52 * k, 372 * k, d ? 28 : 40 * L.u, { align: 'center' });
      small(g, L.tip.text, 0, (d ? 128 : 124) * k, d ? 16.5 : 19 * L.u, { align: 'center', max: 316 * k });
      g.restore();
    }
  }
}
export const strapNeeds = (tip: boolean): string[] =>
  ((tip ? ['leather', 'tip'] : ['leather']) as Mat[]).map(mat);
export const plateMat = (k: Kind) => mat(k as Mat);
