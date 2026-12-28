// The poster: printed once, then everything that hits it is stamped into it for good.
import type { Mark, Target } from '../booth';
import { META } from '../../ui/meta';
import { cuts, loaded, pic } from './assets';
import { dice, POINTS, STAGE_AT, unpack } from './marks';
import {
  blend,
  CAP,
  dotInk,
  dots,
  fit,
  INK,
  letters,
  over,
  PAPER,
  rays,
  sheet,
  shout,
  small,
  smallWidth,
  strip,
  tile,
  torn,
  trace,
  type G,
  type Pt,
} from './print';

export const SHAPE = 17 / 25;
/** W and H are the size of the whole poster, which every mark is measured on, also where only a part of it is seen. */
export interface Poster {
  W: number;
  H: number;
  s: number;
  air: number;
  live: HTMLCanvasElement;
  g: G;
  face: { x: number; y: number; r: number };
  target: Target /** How big a splat is here, 1 = as in the booth. */;
  mark?: number /** Where the poster's corner lies on the sheet, when it is not the sheet itself. */;
  ox?: number;
  oy?: number;
}

/** Where the fighter stands: placed by the face, blue looks right, red looks left, cut edges of the painting never show. */
function place(t: Target, w: number, h: number, floor: number, at?: Pt, big = w * 0.25) {
  const m = META[t.champ];
  if (!m) return null;
  const want = t.side === 'blue' ? 'right' : 'left',
    flip = m.facing !== 'front' && m.facing !== want,
    cut = (m.cut ?? '').replace(/[lr]/g, (c) => (flip ? (c === 'l' ? 'r' : 'l') : c));
  const ax = at?.[0] ?? w * (flip === (want === 'right') || m.facing === 'front' ? 0.52 : 0.5),
    ay = at?.[1] ?? h * 0.4;
  let k = Math.min(big / m.face[2], 1.5);
  const fx = flip ? m.w - m.face[0] : m.face[0],
    fy = m.face[1];
  let x = ax - fx * k,
    y = ay - fy * k;
  const grow = (n: number) => {
    if (n > k) {
      k = Math.min(n, k * 1.4);
      x = ax - fx * k;
      y = ay - fy * k;
    }
  };
  if (cut.includes('b') && y + m.h * k < floor) grow((floor - ay) / (m.h - fy));
  if (cut.includes('t') && y > 0) grow(ay / fy);
  if (cut.includes('l') && x > 0) {
    grow(ax / fx);
    if (x > 0) x = 0;
  }
  if (cut.includes('r') && x + m.w * k < w) {
    grow((w - ax) / (m.w - fx));
    if (x + m.w * k < w) x = w - m.w * k;
  }
  if (cut.includes('b') && y + m.h * k < floor) y = floor - m.h * k;
  if (cut.includes('t') && y > 0) y = 0;
  return { flip, x, y, w: m.w * k, h: m.h * k, face: { x: x + fx * k, y: y + fy * k, r: m.face[2] * k } };
}

const BUFF: [number, string][] = [
  [0, '#fff8e6'],
  [0.55, '#f7e9c8'],
  [1, '#eccf93'],
];
/** The colours of a corner behind somebody, or plain paper while nobody knows the corner. */
function ground(
  g: G,
  t: Target,
  w: number,
  h: number,
  x: number,
  y: number,
  step: number,
  from = 0.42,
  to = 1.25,
): void {
  if (t.tone !== 'paper') {
    blend(g, t.side, 0, 0, w, h);
    rays(g, t.side, x, y, Math.hypot(w, h) * 1.2, 18, 0.12);
    dots(g, w, h, step, dotInk[t.side], from, to);
    return;
  }
  const l = g.createLinearGradient(0, 0, 0, h),
    R = Math.hypot(w, h) * 1.2;
  BUFF.forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(13,11,12,.085)';
  g.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = 0.12 + (i / 18) * 6.28319,
      b = a + Math.PI / 18;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R);
    g.closePath();
  }
  g.fill();
  dots(g, w, h, step, '#6b4a22', from + 0.1, to + 0.25);
}
type Stand = NonNullable<ReturnType<typeof place>>;
/** The painting with its printed shadow. A champion nobody has painted yet stands there as a dark figure with the first letter of the name. */
function figure(
  g: G,
  t: Target,
  p: Stand | null,
  f: { x: number; y: number; r: number },
  w: number,
  h: number,
  floor: number,
  U: number,
  s: number,
): void {
  const i = cuts.get(t.champ),
    deep = t.tone === 'paper' ? '#5a3b1c' : t.side === 'blue' ? '#070a4e' : '#4a0010';
  if (p && i) {
    const man = (q: G) => {
      q.save();
      if (p.flip) {
        q.translate(p.x + p.w, p.y);
        q.scale(-1, 1);
        q.drawImage(i, 0, 0, p.w, p.h);
      } else q.drawImage(i, p.x, p.y, p.w, p.h);
      q.restore();
    };
    const [d, dg] = sheet(w * s, h * s);
    dg.scale(s, s);
    man(dg);
    dg.globalCompositeOperation = 'source-in';
    dg.fillStyle = deep;
    dg.fillRect(0, 0, w, h);
    g.globalAlpha = 0.62;
    g.drawImage(d, 5 * U, 6 * U, w, h);
    g.globalAlpha = 1;
    g.imageSmoothingQuality = 'high';
    man(g);
    return;
  }
  const { x, y, r } = f,
    body = () => {
      g.beginPath();
      g.moveTo(x - r * 2.3, floor + 4);
      g.bezierCurveTo(x - r * 2.2, y + r * 1.3, x - r * 0.95, y + r * 1.3, x - r * 0.42, y + r * 0.9);
      g.lineTo(x + r * 0.42, y + r * 0.9);
      g.bezierCurveTo(x + r * 0.95, y + r * 1.3, x + r * 2.2, y + r * 1.3, x + r * 2.3, floor + 4);
      g.closePath();
      g.moveTo(x + r * 0.88, y);
      g.ellipse(x, y, r * 0.88, r * 1.08, 0, 0, 6.3);
    };
  g.save();
  g.translate(5 * U, 6 * U);
  g.globalAlpha = 0.5;
  g.fillStyle = deep;
  body();
  g.fill();
  g.restore();
  g.fillStyle = INK;
  body();
  g.fill();
  const a = shout([...t.name][0] ?? '?'),
    q = fit(a, r * 1.25, r * 1.15);
  letters(g, a, x, y + (q.size * CAP) / 2, q, PAPER);
}
/** The name on its own strip of bright paper. x, y, w, h: the paper itself. */
export function plate(
  g: G,
  t: Target,
  x: number,
  y: number,
  w: number,
  h: number,
  seed = 21,
  tilt = -0.03,
): void {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(tilt);
  strip(
    g,
    t.tone === 'paper' ? 'gold' : t.side,
    -w / 2,
    -h / 2,
    w,
    h,
    seed,
    pic.paper,
    Math.min(0.42, h / 90),
  );
  const name = shout(t.name),
    f = fit(name, w * 0.9, h * 0.62);
  letters(g, name, 0, (f.size * CAP) / 2, f, INK);
  g.restore();
}
/** The small tag of ink with a word or two. Returns how wide it is. */
export function tag(g: G, text: string, x: number, y: number, size: number, tilt = -0.035): number {
  const w = smallWidth(text, size) + size * 1.3,
    h = size * 1.75;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.fillStyle = INK;
  g.fillRect(0, 0, w, h);
  small(g, text, size * 0.65, size * 1.24, size, PAPER);
  g.restore();
  return w;
}

/** How often somebody was hit: a tomato and the number, on a scrap of paper. x is its left end, or its right end when `right`. */
export function chip(
  g: G,
  n: number,
  x: number,
  y: number,
  size: number,
  o: { right?: boolean; gold?: boolean; tilt?: number } = {},
): number {
  const text = String(n),
    f = fit(text, 999, size * 0.74, 75, 100),
    pad = size * 0.34,
    icon = size * 1.12,
    w = pad + icon + f.width + pad * 1.5,
    h = size * 1.42,
    i = pic.tomato1;
  g.save();
  g.translate(o.right ? x - w : x, y);
  g.rotate(o.tilt ?? -0.04);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 5 * (Math.abs(g.getTransform().a) || 1);
  g.shadowOffsetY = 2 * (Math.abs(g.getTransform().a) || 1);
  g.fillStyle = o.gold ? '#ffc629' : PAPER;
  trace(g, [
    [0, h * 0.07],
    [w * 0.5, 0],
    [w, h * 0.05],
    [w * 0.985, h * 0.94],
    [w * 0.45, h],
    [w * 0.012, h * 0.95],
  ]);
  g.fill();
  g.restore();
  if (i) {
    const k = icon * 1.28;
    g.drawImage(i, pad * 0.6 + icon / 2 - k / 2, h / 2 - k / 2, k, k);
  }
  letters(g, text, pad + icon + f.width / 2 + pad * 0.2, h / 2 + (f.size * CAP) / 2, f, INK);
  g.restore();
  return w;
}

export interface Frame {
  /** Size of the sheet. */ w: number;
  h: number;
  /** Where the middle of the face goes, and how big it is (radius). */ at: Pt;
  r: number;
  /** The outline of the print, and of the white paper under it. Left out: the whole sheet. */ shape?: Pt[];
  under?: Pt[];
  /** From here down the picture may end, something covers it. */ floor?: number;
  /** How big a splat is, 1 = as in the booth. Smaller on a small face, so that one still sees who it is. */ mark?: number;
  /** Only the paper: the painting is still on its way. */ bare?: boolean;
}
/** Somebody on a sheet of any shape. The face goes where we want it, and everything that ever hit their poster moves along with it. */
export function printCard(t: Target, s: number, f: Frame): Poster {
  const { w, h } = f,
    floor = f.floor ?? h,
    air = 14,
    N = 1000,
    M = N / SHAPE,
    sh = M * 0.175,
    face0 = place(t, N, M, M - sh * 1.17 + sh * 0.5)?.face ?? { x: N / 2, y: M * 0.4, r: N * 0.25 },
    p = place(t, w, h, floor, f.at, f.r),
    face = p?.face ?? { x: f.at[0], y: f.at[1], r: f.r };
  const W = (face.r / face0.r) * N,
    H = W / SHAPE,
    ox = face.x - (face0.x / N) * W,
    oy = face.y - (face0.y / M) * H,
    U = Math.max(0.3, W / 272),
    [c, g] = sheet((w + air * 2) * s, (h + air * 2) * s);
  g.setTransform(s, 0, 0, s, air * s, air * s);
  if (f.under) {
    g.fillStyle = PAPER;
    trace(g, f.under);
    g.fill();
  }
  g.save();
  if (f.shape) {
    trace(g, f.shape);
    g.clip();
  } else {
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
  }
  ground(g, t, w, h, face.x, face.y, Math.max(4, 8 * U));
  if (!f.bare) figure(g, t, p, face, w, h, floor, U, s);
  tile(g, pic.paper, w, h, 'multiply', 0.55, 0.62);
  tile(g, pic.speck, w, h, 'source-over', 0.22, 0.62);
  g.restore();
  g.translate(ox, oy);
  return {
    W,
    H,
    s,
    air,
    live: c,
    g,
    face: { x: face.x - ox, y: face.y - oy, r: face.r },
    target: t,
    mark: f.mark,
    ox,
    oy,
  };
}

/** Prints the clean poster at w CSS pixels wide, s real pixels per CSS pixel. */
export function printPoster(t: Target, W: number, s: number): Poster {
  const H = W / SHAPE,
    air = Math.ceil(W * 0.05),
    [c, g] = sheet((W + air * 2) * s, (H + air * 2) * s),
    seed = [...t.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) | 0, 7) >>> 0,
    U = W / 272;
  g.setTransform(s, 0, 0, s, air * s, air * s);
  const edge = [
    ...torn(0, 0, W, 0, seed, 0.09 * U),
    ...torn(W, 0, W, H, seed + 1, 0.09 * U),
    ...torn(W, H, 0, H, seed + 2, 0.12 * U),
    ...torn(0, H, 0, 0, seed + 3, 0.09 * U),
  ];
  g.save();
  g.fillStyle = PAPER;
  trace(g, edge);
  g.fill();
  g.clip();
  const sh = H * 0.175,
    top = H - sh * 1.17,
    p = place(t, W, H, top + sh * 0.5),
    f = p?.face ?? { x: W / 2, y: H * 0.4, r: W * 0.25 },
    m = 3.2 * U;
  g.save();
  g.beginPath();
  g.rect(m, m, W - m * 2, H - m * 2);
  g.clip();
  ground(g, t, W, H, f.x, f.y, 8 * U);
  figure(g, t, p, f, W, H, top + sh * 0.5, U, s);
  g.restore();
  tile(g, pic.paper, W, H, 'multiply', 0.55, 0.62 * U);
  tile(g, pic.speck, W, H, 'source-over', 0.24, 0.62 * U);
  if (pic.fold) over(g, 'hard-light', 0.3, () => g.drawImage(pic.fold!, 0, 0, W, H));
  g.restore();
  // whose corner, or what the caller wants to say. In the booth always big enough to read
  const say =
    t.say ??
    (t.tone === 'paper'
      ? ''
      : `${t.side === 'blue' ? 'Blue' : 'Red'} corner${t.lane ? `. ${t.lane}.` : '.'}`);
  if (say) tag(g, say, 12 * U, 13 * U, W > 165 ? Math.max(14, 13 * U) : 13 * U);
  // the name, on its own strip of bright paper
  g.save();
  g.translate(W / 2, top + sh / 2);
  g.rotate(-0.03);
  strip(
    g,
    t.tone === 'paper' ? 'gold' : t.side,
    -W / 2 - 6 * U,
    -sh / 2,
    W + 12 * U,
    sh,
    seed + 21,
    pic.paper,
    0.42 * U,
  );
  const name = shout(t.name),
    ft = fit(name, W * 0.93, sh * 0.64);
  letters(g, name, 0, (ft.size * CAP) / 2, ft, INK);
  if (pic.speck) {
    g.save();
    g.beginPath();
    g.rect(-W / 2, -sh / 2 + 5 * U, W, sh - 10 * U);
    g.clip();
    g.globalAlpha = 0.28;
    g.translate(-W / 2, -sh / 2);
    g.fillStyle = g.createPattern(pic.speck, 'repeat')!;
    g.fillRect(0, 0, W, sh);
    g.restore();
  }
  g.restore();
  // brass eyes for the cords
  for (const x of [15 * U, W - 15 * U]) {
    const y = 12 * U,
      l = g.createRadialGradient(x - 1.5 * U, y - 2 * U, 0.5, x, y, 6.4 * U);
    l.addColorStop(0, '#fff2c4');
    l.addColorStop(0.45, '#d9a436');
    l.addColorStop(1, '#6b4210');
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath();
    g.arc(x + 0.6 * U, y + 1.6 * U, 6.4 * U, 0, 7);
    g.fill();
    g.fillStyle = l;
    g.beginPath();
    g.arc(x, y, 6 * U, 0, 7);
    g.fill();
    g.fillStyle = '#120c08';
    g.beginPath();
    g.arc(x, y, 2.7 * U, 0, 7);
    g.fill();
  }
  return { W, H, s, air, live: c, g, face: f, target: t };
}

// ---- what one number looks like
export interface Drip {
  x: number;
  y: number;
  len: number;
  w: number;
  v: number;
  wait: number;
  time: number;
}
export interface Look {
  mark: Mark;
  item: ReturnType<typeof unpack>['item'];
  x: number;
  y: number;
  v: number;
  turn: number;
  flip: boolean;
  size: number;
  slide: number;
  slideTime: number;
  meatTurn: number;
  meatSize: number;
  drips: Drip[];
  seed: number;
}
export function lookOf(mark: Mark): Look {
  const { item, x, y } = unpack(mark),
    r = dice(mark * 7 + 11),
    wet = item === 'tomato' ? 8 : 5,
    n = item === 'tomato' ? 1 + Math.floor(r() * 2.6) : item === 'egg' ? 1 + Math.floor(r() * 1.8) : 0,
    size = item === 'tomato' ? 0.58 * (0.84 + r() * 0.4) : item === 'egg' ? 0.6 * (0.88 + r() * 0.28) : 0.5;
  return {
    mark,
    item,
    x,
    y,
    v: Math.floor(r() * wet),
    turn: (r() - 0.5) * (item === 'shebsheb' || item === 'gold' ? 1.5 : 0.66),
    flip: r() < 0.5,
    size,
    slide: item === 'egg' ? 0.1 + r() * 0.2 : 0.02 + r() * r() * 0.14,
    slideTime: 1.5 + r() * 1.6,
    meatTurn: (r() - 0.5) * 0.9,
    meatSize: 0.88 + r() * 0.3,
    seed: Math.floor(r() * 1e9),
    drips: Array.from({ length: n }, () => ({
      x: (r() - 0.5) * size * 0.34,
      y: size * (0.1 + r() * 0.06) * SHAPE,
      len: 0.05 + r() * r() * 0.34,
      w: 0.7 + r() * 0.6,
      v: Math.floor(r() * 3),
      wait: 0.15 + r() * 0.5,
      time: 1.2 + r() * 1.7,
    })),
  };
}

const cell = (
  g: G,
  i: CanvasImageSource | undefined,
  cw: number,
  ch: number,
  cols: number,
  n: number,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  if (i) g.drawImage(i, (n % cols) * cw, Math.floor(n / cols) * ch, cw, ch, x, y, w, h);
};
/** The juice: flat on the paper. k = size now (it pops up when it hits). */
export function film(g: G, P: Poster, l: Look, k = 1): void {
  const w = l.size * P.W * k;
  g.save();
  g.translate(l.x * P.W, l.y * P.H);
  g.rotate(l.turn);
  g.scale(l.flip ? -1 : 1, 1);
  if (l.item === 'tomato') cell(g, pic.film, 480, 480, 4, l.v, -w / 2, -w / 2, w, w);
  else if (l.item === 'egg') cell(g, pic.egg, 480, 480, 5, l.v, -w / 2, -w / 2, w, w);
  g.restore();
}
/** The solid part, already slid down by `down` (0 to 1 of its way). */
export function meat(g: G, P: Poster, l: Look, down: number, k = 1): void {
  if (l.item !== 'tomato' && l.item !== 'egg') return;
  const egg = l.item === 'egg',
    w = l.size * P.W * (egg ? 0.34 : 0.45) * l.meatSize * k;
  g.save();
  g.translate(l.x * P.W, l.y * P.H + (egg ? 0 : l.size * P.W * 0.03) + down * l.slide * P.H);
  g.rotate(l.meatTurn * (egg ? 0.2 : 1));
  g.scale(l.flip ? -1 : 1, 1 + (egg ? 0.12 * Math.min(1, down * 3) * (1 - down) : 0));
  if (egg) cell(g, pic.yolk, 192, 192, 3, l.seed % 3, -w / 2, -w / 2, w, w);
  else cell(g, pic.meat, 256, 256, 4, l.v, -w / 2, -w / 2, w, w);
  g.restore();
}
/** What the solid part leaves behind while it slides. */
export function smear(g: G, P: Poster, l: Look, from: number, to: number): void {
  if (to <= from || l.item !== 'egg' || !pic.drip) return;
  const w = l.size * P.W * 0.34 * 0.42,
    x = l.x * P.W,
    y0 = l.y * P.H + from * l.slide * P.H,
    y1 = l.y * P.H + to * l.slide * P.H;
  g.save();
  g.globalAlpha = 0.8;
  g.drawImage(
    pic.drip,
    120 + (l.seed % 3) * 40 + 10,
    Math.min(300, from * 300),
    20,
    Math.max(2, (to - from) * 100),
    x - w / 2,
    y0,
    w,
    y1 - y0 + 1,
  );
  g.restore();
}
const KIND = { tomato: 0, egg: 2, shebsheb: 0, gold: 0, chair: 0 } as const;
export const dripWidth = (P: Poster, d: Drip) => 15 * d.w * (P.W / 272);
export function trail(g: G, P: Poster, l: Look, d: Drip, from: number, to: number): void {
  if (to <= from || !pic.drip) return;
  const w = dripWidth(P, d),
    x = (l.x + d.x) * P.W,
    y = l.y * P.H + ((d.y * P.H) / SHAPE) * SHAPE,
    L = d.len * P.H,
    a = from * L,
    b = to * L,
    k = 400 / (P.H * 0.42);
  g.drawImage(
    pic.drip,
    (KIND[l.item] * 3 + d.v) * 40,
    a * k,
    40,
    Math.max(1, (b - a) * k),
    x - w / 2,
    y + a,
    w,
    b - a + 0.6,
  );
}
export function dropHead(
  g: G,
  P: Poster,
  l: Look,
  d: Drip,
  at: number,
  x = (l.x + d.x) * P.W,
  y = l.y * P.H + d.y * P.H + at * d.len * P.H,
): void {
  if (!pic.head) return;
  const w = dripWidth(P, d) * 1.32,
    h = (w * 72) / 56;
  g.drawImage(pic.head, KIND[l.item] * 56, 0, 56, 72, x - w / 2, y - h * 0.62, w, h);
}

/** Dust and rubber: the sole of the shebsheb, and the skin turning red under it. */
let soles: HTMLCanvasElement | null = null;
export function sole(): HTMLCanvasElement {
  if (soles) return soles;
  const [c, g] = sheet(240, 520);
  const path = () => {
    g.beginPath();
    g.moveTo(118, 14);
    g.bezierCurveTo(205, 10, 232, 92, 214, 178);
    g.bezierCurveTo(203, 236, 178, 262, 184, 326);
    g.bezierCurveTo(194, 420, 178, 508, 116, 508);
    g.bezierCurveTo(56, 508, 40, 424, 50, 330);
    g.bezierCurveTo(56, 262, 30, 226, 22, 160);
    g.bezierCurveTo(12, 76, 44, 18, 118, 14);
    g.closePath();
  };
  g.save();
  path();
  g.clip();
  g.strokeStyle = 'rgba(232,214,186,.95)';
  g.lineWidth = 8;
  for (let y = -10; y < 540; y += 21) {
    g.beginPath();
    for (let x = -10; x < 260; x += 20) g.lineTo(x, y + ((x / 20) & 1 ? 9 : 0));
    g.stroke();
  }
  g.lineWidth = 20;
  path();
  g.stroke();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(70,48,30,.34)';
  for (let i = 0; i < 90; i++) {
    const r = dice(i + 5);
    g.beginPath();
    g.ellipse(r() * 240, r() * 520, 8 + r() * 26, 5 + r() * 18, r() * 3, 0, 7);
    g.fill();
  }
  g.restore();
  g.globalCompositeOperation = 'destination-out';
  const r = dice(77);
  for (let i = 0; i < 900; i++) {
    g.globalAlpha = 0.25 + r() * 0.7;
    g.beginPath();
    g.arc(r() * 240, r() * 520, 0.6 + r() * r() * 7, 0, 7);
    g.fill();
  }
  return (soles = c);
}
export function print(g: G, P: Poster, l: Look): void {
  const h = P.W * 0.56 * (P.mark ?? 1),
    w = (h * 240) / 520;
  g.save();
  g.translate(l.x * P.W, l.y * P.H);
  g.rotate(l.turn);
  if (l.flip) g.scale(-1, 1);
  const red = g.createRadialGradient(0, 0, w * 0.1, 0, 0, h * 0.56);
  red.addColorStop(0, 'rgba(255,40,30,.62)');
  red.addColorStop(0.55, 'rgba(235,20,20,.38)');
  red.addColorStop(1, 'rgba(220,0,20,0)');
  g.save();
  g.scale(0.62, 1);
  g.fillStyle = red;
  g.fillRect(-h, -h, h * 2, h * 2);
  g.restore();
  g.globalAlpha = 0.55;
  g.drawImage(sole(), -w / 2 + 2, -h / 2 + 3, w, h);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.92;
  g.drawImage(sole(), -w / 2, -h / 2, w, h);
  g.restore();
}

/** Lays on top of the paper only, never beside it. */
export const onPaper = (P: Poster, f: (g: G) => void) => {
  P.g.save();
  P.g.globalCompositeOperation = 'source-atop';
  f(P.g);
  P.g.restore();
};
/** A mark in its final state, everything run down and still. */
export function stamp(P: Poster, look: Look): void {
  const k = P.mark ?? 1,
    l: Look =
      k === 1
        ? look
        : {
            ...look,
            size: look.size * k,
            drips: look.drips.map((d) => ({ ...d, x: d.x * k, y: d.y * k, w: d.w * k, len: d.len * k })),
          };
  onPaper(P, (g) => {
    if (l.item === 'tomato' || l.item === 'egg') {
      film(g, P, l);
      for (const d of l.drips) {
        trail(g, P, l, d, 0, 1);
        dropHead(g, P, l, d, 1);
      }
      smear(g, P, l, 0, 1);
      meat(g, P, l, 1);
    } else print(g, P, l);
  });
}

// ---- the face takes it: stickers slapped on the poster
const sticker = (g: G, draw: (g: G, outline: boolean) => void) => {
  const s = Math.abs(g.getTransform().a) || 1;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 5 * s;
  g.shadowOffsetY = 3 * s;
  draw(g, true);
  g.restore();
  draw(g, false);
};
export function plaster(g: G, r: number): void {
  const w = r * 1.05,
    h = r * 0.36,
    body = (o: number) => {
      g.beginPath();
      g.roundRect(-w / 2 - o, -h / 2 - o, w + o * 2, h + o * 2, h / 2 + o);
    };
  sticker(g, (_, line) => {
    if (line) {
      body(r * 0.05);
      g.fillStyle = '#fff';
      g.fill();
      return;
    }
    body(0);
    const l = g.createLinearGradient(0, -h / 2, 0, h / 2);
    l.addColorStop(0, '#f7cfa0');
    l.addColorStop(0.5, '#eab37c');
    l.addColorStop(1, '#cf8d55');
    g.fillStyle = l;
    g.fill();
    g.fillStyle = '#f9dfbd';
    g.beginPath();
    g.roundRect(-h * 0.62, -h * 0.4, h * 1.24, h * 0.8, h * 0.12);
    g.fill();
    g.strokeStyle = 'rgba(140,80,35,.45)';
    g.lineWidth = r * 0.012;
    g.stroke();
    g.fillStyle = 'rgba(120,66,28,.55)';
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++)
        for (let j = -1; j <= 1; j++) {
          g.beginPath();
          g.arc(sx * (h * 0.86 + i * h * 0.2), j * h * 0.22, r * 0.013, 0, 7);
          g.fill();
        }
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.beginPath();
    g.roundRect(-w * 0.42, -h * 0.4, w * 0.84, h * 0.1, h * 0.05);
    g.fill();
  });
}
export function blackEye(g: G, r: number): void {
  const shape = (k: number) => {
    g.beginPath();
    g.moveTo(-r * 0.46 * k, r * 0.02 * k);
    g.bezierCurveTo(-r * 0.42 * k, -r * 0.36 * k, r * 0.4 * k, -r * 0.4 * k, r * 0.47 * k, -r * 0.02 * k);
    g.bezierCurveTo(r * 0.46 * k, r * 0.34 * k, -r * 0.36 * k, r * 0.4 * k, -r * 0.46 * k, r * 0.02 * k);
    g.closePath();
  };
  sticker(g, (_, line) => {
    if (line) {
      shape(1.13);
      g.fillStyle = '#fff';
      g.fill();
      return;
    }
    shape(1);
    const l = g.createRadialGradient(0, r * 0.04, r * 0.05, 0, 0, r * 0.5);
    l.addColorStop(0, '#2a0d3a');
    l.addColorStop(0.45, '#5b1e7c');
    l.addColorStop(0.75, '#9a2f86');
    l.addColorStop(1, '#d8a02c');
    g.fillStyle = l;
    g.fill();
    g.beginPath();
    g.ellipse(0, -r * 0.08, r * 0.33, r * 0.17, 0, 0, 7);
    const u = g.createLinearGradient(0, -r * 0.25, 0, r * 0.1);
    u.addColorStop(0, '#b765cf');
    u.addColorStop(1, '#451360');
    g.fillStyle = u;
    g.fill();
    g.beginPath();
    g.ellipse(0, r * 0.085, r * 0.29, r * 0.055, 0, 0, 7);
    g.fillStyle = '#fff3e6';
    g.fill();
    g.beginPath();
    g.ellipse(r * 0.03, r * 0.085, r * 0.075, r * 0.055, 0, 0, 7);
    g.fillStyle = '#1a0a10';
    g.fill();
    g.strokeStyle = '#1d0628';
    g.lineWidth = r * 0.03;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-r * 0.31, r * 0.05);
    g.quadraticCurveTo(0, r * 0.0, r * 0.31, r * 0.05);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.beginPath();
    g.ellipse(-r * 0.12, -r * 0.17, r * 0.1, r * 0.035, -0.2, 0, 7);
    g.fill();
  });
}
export function star(g: G, x: number, y: number, r: number, turn = 0): void {
  const p = (k: number) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = turn - Math.PI / 2 + (i * Math.PI) / 5,
        q = i & 1 ? r * 0.46 * k : r * k;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
  };
  g.lineJoin = 'round';
  p(1);
  g.strokeStyle = INK;
  g.lineWidth = r * 0.42;
  g.stroke();
  g.fillStyle = '#ffd21a';
  g.fill();
  g.fillStyle = '#fff3a8';
  g.beginPath();
  g.arc(x - r * 0.2, y - r * 0.24, r * 0.17, 0, 7);
  g.fill();
}
export function bump(g: G, r: number, stars = true): void {
  const shape = (o: number) => {
    g.beginPath();
    g.moveTo(-r * 0.4 - o, r * 0.16 + o);
    g.bezierCurveTo(-r * 0.36 - o, -r * 0.62 - o, r * 0.36 + o, -r * 0.66 - o, r * 0.4 + o, r * 0.16 + o);
    g.quadraticCurveTo(0, r * 0.3 + o * 1.6, -r * 0.4 - o, r * 0.16 + o);
    g.closePath();
  };
  sticker(g, (_, line) => {
    if (line) {
      shape(r * 0.055);
      g.fillStyle = '#fff';
      g.fill();
      return;
    }
    shape(0);
    const l = g.createRadialGradient(-r * 0.08, -r * 0.26, r * 0.04, 0, -r * 0.08, r * 0.52);
    l.addColorStop(0, '#ffc2b0');
    l.addColorStop(0.35, '#ff7361');
    l.addColorStop(1, '#c2183a');
    g.fillStyle = l;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.ellipse(-r * 0.1, -r * 0.31, r * 0.1, r * 0.045, -0.4, 0, 7);
    g.fill();
    g.save();
    g.translate(r * 0.06, -r * 0.08);
    for (const a of [0.7, -0.75]) {
      g.save();
      g.rotate(a);
      g.fillStyle = '#f0c08c';
      g.strokeStyle = 'rgba(120,60,25,.6)';
      g.lineWidth = r * 0.014;
      g.beginPath();
      g.roundRect(-r * 0.25, -r * 0.06, r * 0.5, r * 0.12, r * 0.05);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.restore();
  });
  if (stars)
    for (const [x, y, q] of [
      [-0.62, -0.2, 0.13],
      [-0.34, -0.72, 0.1],
      [0.3, -0.78, 0.13],
      [0.64, -0.26, 0.1],
    ] as const)
      star(g, x * r, y * r, q * r, x);
}
/** Sticker number 1, 2 or 3 with its place on this face. k = how big it is right now while it is slapped on. */
export function hurt(g: G, P: Poster, n: number, k = 1): void {
  const f = P.face,
    r = f.r * k,
    side = P.target.side === 'blue' ? 1 : -1;
  g.save();
  if (n === 1) {
    g.translate(f.x - side * f.r * 0.32, f.y + f.r * 0.3);
    g.rotate(-0.42 * side);
    plaster(g, r);
  } else if (n === 2) {
    g.translate(f.x + side * f.r * 0.3, f.y - f.r * 0.12);
    g.rotate(0.12 * side);
    blackEye(g, r);
  } else {
    g.translate(f.x - side * f.r * 0.1, Math.max(f.r * 0.9, f.y - f.r * 0.98));
    g.rotate(-0.1 * side);
    bump(g, r * 1.05);
  }
  g.restore();
}

/** At most this many marks are drawn: under a hundred tomatoes nobody knows who it was. */
export const MOST = 64;
/** Everything that already stuck, in order, with the stickers where they came in. */
export function stampAll(P: Poster, marks: Mark[], hits: number): void {
  const pts = marks.map((m) => POINTS[unpack(m).item]),
    sum = pts.reduce((a, b) => a + b, 0);
  let n = Math.max(0, hits - sum),
    at = 0;
  const from = Math.max(0, marks.length - MOST),
    put = () => {
      while (at < 3 && n >= STAGE_AT[at]!) {
        at++;
        const q = at;
        onPaper(P, (g) => hurt(g, P, q));
      }
    };
  if (!from) put();
  marks.forEach((m, i) => {
    n += pts[i]!;
    if (i < from) return;
    stamp(P, lookOf(m));
    put();
  });
}

/** Marks that came later, on top of a poster that is printed already. `hits`: how often it was hit before them. */
export function addMarks(P: Poster, marks: Mark[], hits: number): void {
  let n = hits;
  for (const m of marks) {
    const was = n;
    n += POINTS[unpack(m).item];
    stamp(P, lookOf(m));
    STAGE_AT.forEach((at, i) => {
      if (was < at && n >= at) onPaper(P, (g) => hurt(g, P, i + 1));
    });
  }
}

export function paintStill(ctx: CanvasRenderingContext2D, t: Target, w: number, h: number): boolean {
  const W = Math.min(w, h * SHAPE),
    H = W / SHAPE,
    x = (w - W) / 2,
    y = (h - H) / 2;
  if (!loaded(t.champ)) {
    ctx.save();
    ctx.translate(x, y);
    blend(ctx, t.side, 0, 0, W, H);
    ctx.restore();
    return false;
  }
  const s = Math.max(1, Math.abs(ctx.getTransform().a) || 1),
    P = printPoster(t, W, s);
  stampAll(P, t.marks, t.hits);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(P.live, P.air * s, P.air * s, W * s, H * s, x, y, W, H);
  ctx.restore();
  return true;
}
