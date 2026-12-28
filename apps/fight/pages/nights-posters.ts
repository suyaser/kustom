// The posters. Each night gets its own bill: the day, who was the best, how many rounds, what the belt did. All four can be
// read on the smallest one, without a press. Six ways to set it, nine inks, and weather: the older the night, the more the
// street has done to it. Nothing is set by hand, a new night makes its own poster.
import {
  beltIn,
  day,
  demo,
  nights,
  player,
  records,
  score,
  signed,
  type Entry,
  type Night,
  type NightScore,
  type Reign,
} from '../data/facts';
import { form } from './nights-wall';
import { rnd, torn } from '../ui/kit';
import { place, stamp } from '../ui/fighter';
import { dots, ready, trace, type G } from '../ui/paint';
import {
  cutOf,
  FACES,
  fit,
  flat,
  got,
  here,
  layer,
  line,
  man,
  mat,
  needs,
  scissors,
  smallFace,
  tex,
  words,
  write,
} from './nights-press';

/* ------------------------------------------------------------------ what is on the bill */
export type Way = 'giant' | 'card' | 'slash' | 'head' | 'disc';
export interface Bill {
  night: Night;
  no: number;
  date: string;
  num: string;
  month: string;
  week: string;
  /** The big line: the fighter of the night, two when two gained the same. On one person's wall: the champion of their best round. */ star: string;
  two: [string, string] | null;
  /** Their best round of that night, and the champion they really played in it. */ best: Entry;
  /** One thing that is true of the names on this poster: "30 KILLS". */ label: [
    string,
    string,
  ] /** what they gained, if they did */;
  small: string;
  /** "Thursday. 3 rounds" */ count: string;
  /** What the belt did, in three lengths. */ belt: string;
  short: string;
  tiny: string /** it changed hands */;
  moved: boolean;
  way: Way;
  ink: InkName;
  weight: number;
  age: number;
}
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const rounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;
/** Beaten in lane: it was taken. The holder was not there, or nobody knows who beat them: somebody got it. */
const verb = (m: readonly Reign[]) => (m.some((x) => x.how === 'lane') ? 'took' : 'got');
/** One line about the belt that night. */
export function beltLine(n: Night): string {
  const out = player(n.holderOut).name,
    first = n.holderIn && player(n.holderIn).name,
    m = n.moves.length;
  if (!m) return `${out} kept the belt`;
  if (!first) return `The first belt went to ${out}`;
  const one = n.moves[0]!;
  if (m === 1)
    return one.how === 'lane'
      ? `${out} took the belt from ${one.fromName}`
      : `${out} got the belt. ${one.fromName} ${one.beaten ? 'lost' : 'was not there'}`;
  return n.holderIn === n.holderOut
    ? `The belt changed hands ${m} times and came back to ${out}`
    : `The belt changed hands ${m} times. ${out} went home with it`;
}
/** Fighter of the night. When nobody gained anything it is whoever lost least. */
export const topOf = (n: Night): NightScore => n.star ?? n.scores[0]!;
/** The night of the replay as it stood before its last round: nothing on it tells how that round ends. */
export function before(n: Night): Night {
  if (n.no !== demo.night.no || n.rounds.length < 2) return n;
  const rounds = n.rounds.filter((r) => r.no < demo.round.no),
    sum = new Map<string, NightScore>();
  for (const e of rounds.flatMap((r) => r.all)) {
    const s = sum.get(e.player) ?? { player: e.player, name: e.name, gained: 0, won: 0, lost: 0 };
    s.gained += e.change ?? 0;
    if (e.won) s.won += 1;
    else s.lost += 1;
    sum.set(e.player, s);
  }
  const scores = [...sum.values()].sort((a, b) => b.gained - a.gained || b.won - a.won),
    steps = rounds.map((r) => beltIn(r));
  return {
    ...n,
    rounds,
    minutes: rounds.reduce((m, r) => m + r.minutes, 0),
    scores,
    star: scores[0]!.gained > 0 ? scores[0]! : null,
    tied: scores.slice(1).filter((x) => x.gained === scores[0]!.gained),
    holderOut: steps[steps.length - 1]!.after,
    moves: steps.filter((s) => s.result !== 'defended').map((s) => s.reign),
  };
}
/** What the label shouts. Only what is true of the names on the poster: 30 kills of somebody else are not theirs. */
function labelOf(
  mine: Entry[],
  s: { gained: number; won: number; lost: number },
  both: boolean,
  own: boolean,
): [string, string] {
  const best = mine[0]!,
    most = Math.max(...mine.map((e) => e.k)),
    up: [string, string] = s.gained > 0 ? [signed(s.gained), 'RATING'] : ['', ''];
  if (both || own) return up;
  if (s.won >= 3 && !s.lost) return [`${s.won}-0`, 'NIGHT'];
  return most >= 20 ? [String(most), 'KILLS'] : up[0] ? up : best.won ? [score(best), 'SCORE'] : ['', ''];
}
// a new night gets its look by its number. Where two that hang next to each other would look the same, the wall changes one (`beside`)
const ways: Way[] = ['giant', 'head', 'slash', 'disc', 'card'],
  inks: InkName[] = ['fire', 'sea', 'gold', 'dusk', 'lime', 'bone', 'day', 'night', 'mint'];
const record = new Set(
  records.flatMap((r) =>
    ['longest', 'shortest', 'upset', 'kills', 'rounds'].includes(r.key) ? [r.night.no] : [],
  ),
);
/** How much of the wall a night deserves, 0 to 1: many rounds, a belt that would not stay, a record. */
const weigh = (n: Night) =>
  Math.min(
    1,
    (n.rounds.length >= 5 ? 0.6 : n.rounds.length === 4 ? 0.3 : 0) +
      (n.moves.length >= 4 ? 0.3 : n.moves.length === 3 ? 0.15 : 0) +
      (record.has(n.no) ? 0.35 : 0),
  );
/** The bill of a night. With `who` it is that person's own bill of that night; `you` when they are the one who looks. */
export function billOf(n: Night, who?: string, you = false): Bill {
  const top = topOf(n),
    id = who ?? top.player,
    s = n.scores.find((x) => x.player === id) ?? top,
    mine = n.rounds
      .flatMap((r) => r.all)
      .filter((e) => e.player === id)
      .sort((a, b) => form(b) - form(a)),
    best = mine[0]!,
    two =
      !who && n.star && n.tied.length === 1
        ? ([s.name.toUpperCase(), n.tied[0]!.name.toUpperCase()] as [string, string])
        : null;
  const [week, num, month] = day(n.date, 'full').split(' ') as [string, string, string],
    name = you ? 'You' : s.name,
    out = player(n.holderOut).name,
    took = !!who && n.moves.some((m) => m.player === who),
    kept = !!who && n.holderIn === who && n.holderOut === who,
    mineTook = verb(n.moves.filter((m) => m.player === who)),
    outTook = verb(n.moves.slice(-1));
  return {
    night: n,
    no: n.no,
    date: n.date,
    num,
    month: month.toUpperCase(),
    week,
    star: who ? best.champ.name.toUpperCase() : two ? two.join(' & ') : s.name.toUpperCase(),
    two,
    best,
    label: labelOf(mine, s, !!two, !!who),
    small: s.gained > 0 ? signed(s.gained) : '',
    count: `${week}. ${who && s.won ? `Won ${s.won} of ${mine.length}` : rounds(who ? mine.length : n.rounds.length)}`,
    belt: took
      ? `${name} ${mineTook} the belt${n.holderOut === who ? '' : ' and lost it again'}`
      : kept
        ? `${name} kept the belt`
        : beltLine(n),
    short: took
      ? `${name} ${mineTook} the belt`
      : kept
        ? `${name} kept the belt`
        : !n.moves.length
          ? `${out} kept the belt`
          : n.holderIn === n.holderOut
            ? `${out} ${outTook === 'took' ? 'won' : 'got'} the belt back`
            : `${out} ${outTook} the belt`,
    tiny: took
      ? `${name} ${mineTook} it`
      : kept
        ? `${name} kept it`
        : !n.moves.length
          ? `${out} kept it`
          : n.holderIn === n.holderOut
            ? `Back to ${out}`
            : `${out} ${outTook} it`,
    moved: who ? took : n.moves.length > 0,
    way: ways[n.no % ways.length]!,
    ink: inks[n.no % inks.length]!,
    weight: weigh(n),
    age: 1 - (n.no - 1) / Math.max(1, nights.length - 1),
  };
}
/** The same bill, looking different from the ones it hangs next to. */
export function beside(b: Bill, next: Bill[]): Bill {
  if (!next.length) return b;
  const no = (list: readonly string[], at: string, used: string[]) => {
    const i = list.indexOf(at);
    for (let k = 0; k < list.length; k++) {
      const x = list[(i + k) % list.length]!;
      if (!used.includes(x)) return x;
    }
    return at;
  };
  return {
    ...b,
    way: no(
      ways,
      b.way,
      next.map((x) => x.way),
    ) as Way,
    ink: no(
      inks,
      b.ink,
      next.map((x) => x.ink),
    ) as InkName,
  };
}
const PAPERS = ['ui/tex/paper.webp', 'ui/tex/speck.webp', 'ui/tex/fold.webp'];
export const billNeeds = (b: Bill, wide = 999): string[] => [
  mat('wrinkle'),
  ...PAPERS,
  FACES,
  ...needs(b.best.champ.key, wide),
];

/* ------------------------------------------------------------------ ink */
export type InkName = 'fire' | 'sea' | 'day' | 'lime' | 'dusk' | 'mint' | 'bone' | 'night' | 'gold';
export interface Ink {
  stops: [number, string][];
  key: string;
  spot: string;
  hot: string;
  ray: string;
  dot: string;
  strip: [string, string];
}
const BLACK = '#0d0b0c',
  WHITE = '#fffdf6';
export const INKS: Record<InkName, Ink> = {
  fire: {
    stops: [
      [0, '#e4002e'],
      [0.36, '#ff3d1c'],
      [0.7, '#ff8a1c'],
      [1, '#ffd21a'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#1b22c8',
    ray: 'rgba(255,240,120,.36)',
    dot: '#7c0020',
    strip: ['#ffd21a', '#ffe95c'],
  },
  sea: {
    stops: [
      [0, '#0f3df0'],
      [0.38, '#1673ff'],
      [0.72, '#19b9ff'],
      [1, '#19e3ff'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#ff3d1c',
    ray: 'rgba(160,248,255,.32)',
    dot: '#0a0f86',
    strip: ['#19e3ff', '#7df3ff'],
  },
  day: {
    stops: [
      [0, '#ff1f7a'],
      [0.42, '#ff6a2c'],
      [0.78, '#ffd400'],
      [1, '#fff04a'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#1b22c8',
    ray: 'rgba(255,250,150,.34)',
    dot: '#a3004e',
    strip: [WHITE, '#ffffff'],
  },
  lime: {
    stops: [
      [0, '#00873c'],
      [0.4, '#3fc41e'],
      [0.76, '#c6ee1a'],
      [1, '#fff02e'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#e4002e',
    ray: 'rgba(250,255,140,.36)',
    dot: '#00502a',
    strip: ['#fff02e', '#fff88a'],
  },
  dusk: {
    stops: [
      [0, '#3a13b8'],
      [0.36, '#a51ed0'],
      [0.7, '#ff3a8c'],
      [1, '#ffa02a'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#ffe11a',
    ray: 'rgba(255,190,240,.28)',
    dot: '#2a0a78',
    strip: ['#ffb02a', '#ffd45c'],
  },
  mint: {
    stops: [
      [0, '#00857f'],
      [0.4, '#0fc0a2'],
      [0.76, '#8cf0b0'],
      [1, '#f4ffb0'],
    ],
    key: BLACK,
    spot: WHITE,
    hot: '#e4002e',
    ray: 'rgba(230,255,200,.36)',
    dot: '#004c52',
    strip: ['#ff5a1f', '#ff8a4a'],
  },
  bone: {
    stops: [
      [0, '#f8efd9'],
      [1, '#fffaee'],
    ],
    key: BLACK,
    spot: '#e4002e',
    hot: '#1540d8',
    ray: 'rgba(228,0,46,.13)',
    dot: '#e4002e',
    strip: ['#e4002e', '#ff2d4d'],
  },
  night: {
    stops: [
      [0, '#100d10'],
      [1, '#1b1419'],
    ],
    key: '#ffd21a',
    spot: '#ff3d1c',
    hot: '#19b9ff',
    ray: 'rgba(255,210,26,.12)',
    dot: '#ff3d1c',
    strip: ['#ffd21a', '#ffe95c'],
  },
  gold: {
    stops: [
      [0, '#ffb400'],
      [1, '#ffd83a'],
    ],
    key: BLACK,
    spot: '#e4002e',
    hot: '#1540d8',
    ray: 'rgba(255,255,210,.42)',
    dot: '#e07a00',
    strip: ['#e4002e', '#ff2d4d'],
  },
};
const dark = (c: string) => c === '#e4002e' || c === '#1b22c8' || c === '#1540d8' || c === BLACK;
export const ground = (g: G, w: number, h: number, k: Ink, up = false) => {
  const l = g.createLinearGradient(0, up ? h : 0, 0, up ? 0 : h);
  k.stops.forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
};
export const sun = (g: G, x: number, y: number, R: number, n: number, color: string, spin = 0.08) => {
  g.fillStyle = color;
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
};
/** One pass of the press: what is drawn here takes ink badly in places, so the sheet below shows through. Only for the biggest letters,
 *  never for a name or a small line. `from`, `to`: the part of the sheet it touches. */
export function pass(g: G, w: number, h: number, wear: number, draw: (q: G) => void, from = 0, to = h) {
  const S = g.getTransform().a || 1,
    H = to - from,
    [c, q] = layer(w * S, H * S);
  q.setTransform(S, 0, 0, S, 0, -from * S);
  q.imageSmoothingQuality = 'high';
  draw(q);
  const t = wear ? tex('ui/tex/speck.webp') : null;
  if (t) {
    q.setTransform(S, 0, 0, S, 0, 0);
    q.globalCompositeOperation = 'destination-out';
    q.globalAlpha = wear;
    const p = q.createPattern(t, 'repeat')!;
    p.setTransform(new DOMMatrix().translate((w * 7) % 300, (h * 3) % 200).scale(0.8));
    q.fillStyle = p;
    q.fillRect(0, 0, w, H);
  }
  g.drawImage(c, 0, from, c.width / S, c.height / S);
}
/** Torn bright paper pasted on the bill, with one line of letters that fills it, or two. */
export function slip(
  g: G,
  text: string | string[],
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  c: readonly [string, string],
  o: { tilt?: number; color?: string; pad?: number; min?: number } = {},
) {
  const S = g.getTransform().a || 1,
    list = typeof text === 'string' ? [text] : text,
    n = list.length,
    pad = o.pad ?? (h / n) * 0.2,
    r = Math.min(0.55, h / 90),
    e = Math.max(2, (h / n) * 0.055);
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(((o.tilt ?? 0) * Math.PI) / 180);
  g.translate(-w / 2, -h / 2);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = h * 0.12 * S;
  g.shadowOffsetY = h * 0.07 * S;
  g.fillStyle = '#fffdf8';
  g.beginPath();
  trace(g, [...torn(0, -e, w, -e, seed, r), ...torn(w, h + e * 1.2, 0, h + e * 1.2, seed + 1, r)]);
  g.fill();
  g.restore();
  const l = g.createLinearGradient(0, 0, w, 0);
  l.addColorStop(0, c[0]);
  l.addColorStop(0.5, c[1]);
  l.addColorStop(1, c[0]);
  g.fillStyle = l;
  g.beginPath();
  trace(g, [...torn(0, 0, w, 0, seed + 2, r), ...torn(w, h, 0, h, seed + 3, r)]);
  g.fill();
  g.fillStyle = o.color ?? BLACK;
  const each = (h - pad * 2 - pad * 0.7 * (n - 1)) / n;
  list.forEach((t, i) => {
    const s = fit(g, t, w - pad * 1.6, each, { min: o.min }),
      mid = pad + each / 2 + i * (each + pad * 0.7);
    write(g, t, s, w / 2, mid + s.cap / 2, 'center');
  });
  g.restore();
}
/** A label slapped on: a burst with teeth. */
export function burst(
  g: G,
  a: string,
  b: string,
  x: number,
  y: number,
  r: number,
  fill: string,
  tilt = -0.18,
) {
  const S = g.getTransform().a || 1;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.shadowColor = 'rgba(0,0,0,.42)';
  g.shadowBlur = 7 * S;
  g.shadowOffsetY = 3 * S;
  g.fillStyle = fill;
  g.beginPath();
  const n = 22;
  for (let i = 0; i < n * 2; i++) {
    const q = i % 2 ? r * 0.86 : r,
      t = (i / (n * 2)) * 6.28319;
    g.lineTo(Math.cos(t) * q, Math.sin(t) * q);
  }
  g.closePath();
  g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = dark(fill) ? WHITE : BLACK;
  const w = r * 1.36;
  if (b) {
    const s = fit(g, a, w, r * 0.62),
      t = fit(g, b, w * 0.94, r * 0.23);
    write(g, a, s, 0, s.cap * 0.4, 'center');
    write(g, b, t, 0, s.cap * 0.4 + t.cap + r * 0.12, 'center');
  } else {
    const s = fit(g, a, w, r * 0.5);
    write(g, a, s, 0, s.cap / 2, 'center');
  }
  g.restore();
}
/* ------------------------------------------------------------------ the parts every poster has */
const GOLD = '#ffd21a',
  clip = (g: G, x: number, y: number, w: number, h: number, f: () => void) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    f();
    g.restore();
  };
/** Two of these hang side by side on a phone. */ const small = (w: number) => w < 240;
/** Reading letters, never under 16 pixels. */ const read = (w: number) =>
    Math.max(16, Math.min(25, w * 0.034)),
  margin = (w: number) => Math.max(9, w * 0.05),
  FOOT = (w: number) => Math.round(read(w) * (small(w) ? 2.95 : 3.1));
const warm = (k: Ink) => (dark(k.strip[0]) ? GOLD : k.strip[0]),
  onStrip = (k: Ink) => (dark(k.strip[0]) ? WHITE : BLACK);
/** The month in full where there is room for it, else its first three letters. */ const monthIn = (
  b: Bill,
  r: number,
  cap: number,
) => (r >= b.month.length * cap * 0.62 ? b.month : b.month.slice(0, 3));
/** The belt, as small as a word. */
function strap(g: G, x: number, y: number, h: number, on: boolean) {
  const w = h * 2.05;
  g.fillStyle = on ? '#a85a22' : '#7d6b5b';
  g.beginPath();
  g.roundRect(x, y + h * 0.27, w, h * 0.46, h * 0.14);
  g.fill();
  g.fillStyle = on ? GOLD : '#d8cdb8';
  g.fillRect(x + w * 0.12, y + h * 0.31, w * 0.12, h * 0.38);
  g.fillRect(x + w * 0.76, y + h * 0.31, w * 0.12, h * 0.38);
  g.beginPath();
  g.arc(x + w / 2, y + h / 2, h * 0.5, 0, 6.3);
  g.fill();
  g.fillStyle = on ? '#c4001f' : '#6d5c4e';
  g.beginPath();
  g.arc(x + w / 2, y + h / 2, h * 0.2, 0, 6.3);
  g.fill();
  return w;
}
/** The black foot, the same on every poster: the day and the rounds, then what the belt did. Gold when it changed hands. */
function foot(g: G, w: number, h: number, b: Bill, hi: string, wide = false) {
  const H = FOOT(w),
    z = read(w),
    m = margin(w),
    W = w - m * 2,
    one = h - H + (H - z * 2.12) / 2 + z * 0.78,
    two = one + z * 1.32;
  g.fillStyle = BLACK;
  g.fillRect(0, h - H, w, H + 1);
  g.fillStyle = hi;
  words(g, b.count, m, one, z, W, 800);
  const k = strap(g, m, two - z * 0.82, z, b.moved) + z * 0.42;
  g.fillStyle = b.moved ? GOLD : WHITE;
  words(g, small(w) ? b.tiny : w >= 420 || wide ? b.belt : b.short, m + k, two, z, W - k, 700);
}
/** The height of the name: two people who share a night get a line each, unless the poster is wide enough for both. */
const twoLines = (b: Bill, w: number) => !!b.two && w < 700,
  nameH = (b: Bill, w: number, one: number) => (twoLines(b, w) ? one * 1.62 : one),
  nameOf = (b: Bill, w: number) => (twoLines(b, w) ? [`${b.two![0]} &`, b.two![1]] : [b.star]);
/** The name in big letters, straight on the ink. x, y = top left of the box. */
function bigName(
  g: G,
  b: Bill,
  x: number,
  y: number,
  w: number,
  h: number,
  put?: (t: string, s: ReturnType<typeof fit>, x: number, y: number) => void,
) {
  const list = nameOf(b, w * 1.1),
    n = list.length,
    gap = n > 1 ? h * 0.1 : 0,
    cap = (h - gap * (n - 1)) / n;
  list.forEach((t, i) => {
    const s = fit(g, t, w, cap, { pull: 1.3, min: 75 }),
      X = x + (w - s.w) / 2,
      Y = y + i * (cap + gap) + (cap + s.cap) / 2;
    if (put) put(t, s, X, Y);
    else write(g, t, s, X, Y);
  });
}
/** The label: two lines where both can be read, else only what they gained. */
function label(g: G, b: Bill, x: number, y: number, w: number, fill: string, tilt?: number) {
  if (small(w)) {
    if (b.small) burst(g, b.small, '', x, y, 30, fill, tilt);
  } else if (b.label[0]) burst(g, b.label[0], b.label[1], x, y, radius(w), fill, tilt);
}
/** How worn the big letters are. */ const wear = (w: number) => (small(w) ? 0.3 : 0.62),
  tag = (b: Bill, w: number) => (small(w) ? b.small && b.small + ' RATING' : b.label.join(' ').trim());
const radius = (w: number) => (small(w) ? 30 : Math.max(48, w * 0.118));
/** How much of the letters a figure would hide, 0 to 1. Measured on a copy the size of a stamp. */
function hides(
  w: number,
  h: number,
  key: string,
  p: NonNullable<ReturnType<typeof place>>,
  letters: (q: G) => void,
): number {
  const W = 84,
    k = W / w,
    H = Math.ceil(h * k),
    one = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const q = c.getContext('2d', { willReadFrequently: true })!;
      q.scale(k, k);
      return q;
    },
    a = one(),
    c = one();
  letters(a);
  stamp(c, key, p, here(key, p.w));
  try {
    const A = a.getImageData(0, 0, W, H).data,
      B = c.getImageData(0, 0, W, H).data;
    let all = 0,
      hid = 0;
    for (let i = 3; i < A.length; i += 4)
      if (A[i]! > 110) {
        all += 1;
        if (B[i]! > 110) hid += 1;
      }
    return all ? hid / all : 0;
  } catch {
    return 0;
  }
}
/** The champion as a small photograph, for the few that have no painting. One that is not even in the sheet of faces gets its first letter. */
function photo(g: G, b: Bill, x: number, y: number, s: number, tilt = 0) {
  const S = g.getTransform().a || 1;
  g.save();
  g.translate(x + s / 2, y + s / 2);
  g.rotate(tilt);
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 8 * S;
  g.shadowOffsetY = 4 * S;
  g.fillStyle = WHITE;
  g.fillRect(-s / 2 - 5, -s / 2 - 5, s + 10, s + 10);
  g.shadowColor = 'transparent';
  g.fillStyle = BLACK;
  g.fillRect(-s / 2, -s / 2, s, s);
  if (!smallFace(g, b.best.champ.key, -s / 2, -s / 2, s)) {
    g.fillStyle = GOLD;
    const t = b.best.champ.name.slice(0, 1).toUpperCase(),
      f = fit(g, t, s * 0.7, s * 0.56);
    write(g, t, f, 0, f.cap / 2, 'center');
  }
  g.restore();
}

/* ------------------------------------------------------------------ the ways */
type Set = (g: G, w: number, h: number, b: Bill, k: Ink) => void;
/** The date as a wall, the fighter in front of it, wherever the number stays readable. */
const spots = new Map<string, { p: NonNullable<ReturnType<typeof place>>; at: number } | null>();
const giant: Set = (g, w, h, b, k) => {
  const m = margin(w),
    W = w - m * 2,
    floor = h - FOOT(w),
    nh = nameH(b, w, Math.max(37, h * 0.118)),
    key = b.best.champ.key,
    c1 = h * 0.076,
    y2 = h * 0.036 + c1 + h * 0.021,
    number = (q: G) => {
      q.fillStyle = k.key;
      line(q, b.num, m, y2, W, h * 0.36, { pull: 1.55, align: 'center' });
    };
  const id = `${b.no}|${key}|${Math.round(w)}|${Math.round(h)}`;
  let spot = spots.get(id);
  if (spot === undefined) {
    let least = 0.25;
    spot = null;
    for (const [x, r] of [
      [0.5, 0.15],
      [0.69, 0.15],
      [0.31, 0.15],
      [0.5, 0.122],
      [0.69, 0.122],
      [0.31, 0.122],
    ] as const) {
      const p = place(key, b.best.side, w, h, [w * x, floor - nh - w * (r + 0.05)], w * r, floor);
      if (!p) break;
      const v = hides(w, h, key, p, number);
      if (v < least) {
        least = v;
        spot = { p, at: x };
      }
      if (v < 0.15) break;
    }
    if (ready(here(key, w))) spots.set(id, spot);
  }
  if (!spot) return head(g, w, h, b, k);
  const { p, at } = spot,
    edge = Math.max(2.5, w * 0.009);
  ground(g, w, h, k);
  sun(g, w * 0.5, h * 0.46, h, 20, k.ray);
  dots(g, 0, 0, w, h, Math.max(6, w / 46), k.dot, 0.55, 1.35);
  pass(
    g,
    w,
    h,
    wear(w),
    (q) => {
      q.fillStyle = k.key;
      line(q, b.month, m, h * 0.036, W, c1, { pull: 1.35, align: 'center' });
      number(q);
    },
    0,
    y2 + h * 0.37,
  );
  clip(g, 0, 0, w, floor, () =>
    b.ink === 'bone' || b.ink === 'night' ? scissors(g, key, p, edge) : stamp(g, key, p, here(key, p.w)),
  );
  slip(g, nameOf(b, w), -w * 0.02, floor - nh * 1.02, w * 1.04, nh, b.no * 5 + 3, k.strip, {
    tilt: small(w) ? -1.2 : -1.6,
    color: onStrip(k),
    min: 75,
  });
  foot(g, w, h, b, warm(k));
  const r = radius(w);
  label(g, b, at > 0.5 ? r + 5 : w - r - 5, floor - nh * 1.1 - r * 1.06, w, k.hot);
};
/** The old boxing card: paper, two inks, a photograph that will not stay in its frame. */
const card: Set = (g, w, h, b, k) => {
  const m = margin(w),
    W = w - m * 2,
    red = k.spot === WHITE ? '#e4002e' : k.spot,
    blue = k.hot,
    floor = h - FOOT(w),
    top = Math.max(26, h * 0.085),
    nh = nameH(b, w, h * 0.095),
    y0 = top + h * 0.028 + nh + h * 0.028,
    dh = h * 0.165,
    y1 = floor - dh - h * 0.05,
    key = b.best.champ.key;
  ground(g, w, h, INKS.bone);
  pass(g, w, h, 0.55, (q) => {
    q.fillStyle = red;
    q.fillRect(0, 0, w, top);
    q.fillStyle = blue;
    q.fillRect(0, y0, w, y1 - y0);
  });
  g.fillStyle = WHITE;
  line(g, 'FIGHT NIGHT', m, top * 0.27, W, top * 0.5, { face: 'Box', align: 'center', pull: 1.4 });
  g.fillStyle = BLACK;
  bigName(g, b, m, top + h * 0.03, W, nh);
  clip(g, 0, y0, w, y1 - y0, () => {
    sun(g, w * 0.5, (y0 + y1) / 2, w, 20, 'rgba(255,255,255,.2)');
    dots(g, 0, y0, w, y1 - y0, Math.max(6, w / 46), 'rgba(0,0,40,.5)', 0.4, 1.3);
  });
  const p = place(key, b.best.side, w, h, [w * 0.5, y0 + (y1 - y0) * 0.44], w * 0.15, y1);
  if (p)
    clip(g, 0, y0 - h * 0.022, w, y1 - y0 + h * 0.022, () => scissors(g, key, p, Math.max(2.5, w * 0.009)));
  const s = fit(g, b.num, w * 0.42, dh, { pull: 1.5 }),
    y = y1 + h * 0.025,
    x = m + s.w + w * 0.04,
    r = w - m - x,
    t = tag(b, w),
    c = t ? dh * 0.54 : dh * 0.8;
  pass(
    g,
    w,
    h,
    wear(w),
    (q) => {
      q.fillStyle = red;
      write(q, b.num, s, m, y + s.cap);
    },
    y1,
    floor,
  );
  g.fillStyle = BLACK;
  line(g, monthIn(b, r, c), x, y, r, c, { pull: 1.4 });
  if (t) line(g, t, x, y + dh * 0.69, r, dh * 0.31, { pull: 1.4, min: 75 });
  foot(g, w, h, b, GOLD);
};
const PAIR: Record<InkName, InkName> = {
  fire: 'sea',
  sea: 'fire',
  night: 'fire',
  lime: 'day',
  gold: 'night',
  mint: 'gold',
  dusk: 'gold',
  day: 'sea',
  bone: 'fire',
};
/** Cut across: one ink torn over the other, the date on the tear. */
const slash: Set = (g, w, h, b, k) => {
  const j = INKS[PAIR[b.ink]],
    m = margin(w),
    floor = h - FOOT(w),
    nh = nameH(b, w, Math.max(37, h * 0.108)),
    S = g.getTransform().a || 1,
    cap = h * 0.168,
    L = floor - cap - h * 0.062,
    R = L - h * 0.085,
    key = b.best.champ.key,
    cut = (o: number) => torn(-12, L + o, w + 12, R + o, b.no * 3 + (o ? 5 : 1), 0.35 + w / 1000),
    low: [number, number][] = [
      [w + 12, h + 9],
      [-12, h + 9],
    ];
  ground(g, w, h, k);
  sun(g, w * 0.6, h * 0.36, h, 22, k.ray);
  dots(g, 0, 0, w, h * 0.7, Math.max(6, w / 44), k.dot, 0.55, 1.5);
  const p = place(
    key,
    b.best.side,
    w,
    h,
    [w * 0.55, nh + (R - nh) * 0.54],
    Math.min(w * 0.185, (R - nh) * 0.34),
    floor,
  );
  if (p)
    clip(g, 0, 0, w, h, () =>
      b.ink === 'night' || b.ink === 'bone'
        ? scissors(g, key, p, Math.max(2.5, w * 0.009))
        : stamp(g, key, p, here(key, p.w)),
    );
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 9 * S;
  g.shadowOffsetY = -3 * S;
  g.fillStyle = '#fffdf8';
  g.beginPath();
  trace(g, [...cut(-w * 0.018), ...low]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [...cut(0), ...low]);
  g.clip();
  g.translate(0, R - 14);
  ground(g, w, h - R + 14, j, true);
  g.restore();
  const turn = (q: G) => {
      q.translate(m, L + h * 0.022);
      q.rotate(-Math.atan2(L - R, w + 24) * 0.55);
      q.fillStyle = j.key;
    },
    s = fit(g, b.num, w * 0.45, cap, { pull: 1.45 }),
    x = s.w + w * 0.04,
    r = w - m * 2 - x,
    t = tag(b, w),
    c = t ? cap * 0.56 : cap * 0.84;
  pass(
    g,
    w,
    h,
    wear(w),
    (q) => {
      turn(q);
      write(q, b.num, s, 0, s.cap);
      line(q, monthIn(b, r, c), x, 0, r, c, { pull: 1.45 });
    },
    R - 12,
    floor,
  );
  if (t) {
    g.save();
    turn(g);
    line(g, t, x, cap * 0.7, r, cap * 0.3, { pull: 1.4, min: 75 });
    g.restore();
  }
  slip(g, nameOf(b, w), -w * 0.02, h * 0.028, w * 1.04, nh, b.no * 7, [WHITE, '#ffffff'], {
    tilt: small(w) ? 0.9 : 1.3,
    min: 75,
  });
  foot(g, w, h, b, warm(j));
};
/** Only the head, as big as it goes, and a leaf torn off the calendar. */
const head: Set = (g, w, h, b, k) => {
  const floor = h - FOOT(w),
    nh = nameH(b, w, Math.max(42, h * 0.142)),
    S = g.getTransform().a || 1,
    bw = w * (small(w) ? 0.45 : 0.35),
    bh = bw * 0.98,
    y0 = floor - nh,
    r = radius(w),
    key = b.best.champ.key;
  ground(g, w, h, k);
  sun(g, w * 0.55, h * 0.4, h, 16, k.ray, 0.2);
  dots(g, 0, 0, w, h * 0.9, Math.max(8, w / 28), k.dot, 0.4, 1.5);
  clip(g, 0, 0, w, floor, () =>
    man(
      g,
      key,
      b.best.side,
      0,
      0,
      w,
      h,
      [0.6, (y0 * 0.56) / h],
      Math.min(w * 0.23, y0 * 0.24),
      y0 + nh * 0.6,
    ),
  );
  g.fillStyle = BLACK;
  g.beginPath();
  trace(g, [...torn(-9, y0, w + 9, y0 - h * 0.018, b.no, 0.5), [w + 9, h + 9], [-9, h + 9]]);
  g.fill();
  g.fillStyle = warm(k);
  bigName(g, b, margin(w), y0 + nh * 0.17, w - margin(w) * 2, nh * 0.7);
  foot(g, w, h, b, warm(k));
  g.save();
  g.translate(w * 0.05, h * 0.032);
  g.rotate(-0.04);
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 6 * S;
  g.shadowOffsetY = 3 * S;
  g.fillStyle = WHITE;
  g.fillRect(0, 0, bw, bh);
  g.shadowColor = 'transparent';
  g.fillStyle = '#e4002e';
  g.fillRect(0, 0, bw, bh * 0.3);
  g.fillStyle = WHITE;
  line(g, monthIn(b, bw * 0.84, bh * 0.155), bw * 0.08, bh * 0.075, bw * 0.84, bh * 0.155, {
    align: 'center',
    pull: 1.4,
  });
  g.fillStyle = BLACK;
  line(g, b.num, bw * 0.08, bh * 0.38, bw * 0.84, bh * 0.53, { align: 'center', pull: 1.5 });
  g.restore();
  label(g, b, w - r - 6, y0 - r * 0.86, w, k.hot, 0.14);
};
/** Lucha libre: a flat sun behind, letters with a hard shade in front. */
const disc: Set = (g, w, h, b, k) => {
  const m = margin(w),
    floor = h - FOOT(w),
    cx = w * 0.5,
    end = k.stops[k.stops.length - 1]![1],
    hot =
      b.ink === 'gold' || b.ink === 'lime' || b.ink === 'mint'
        ? '#e4002e'
        : b.ink === 'sea'
          ? '#ff3d1c'
          : '#ffe11a',
    d = Math.max(2.5, w * 0.012),
    nh = nameH(b, w, h * 0.112),
    cap = h * 0.162,
    by = floor - cap - h * 0.032,
    top = m * 0.9 + nh + d,
    cy = (top + by) / 2 + h * 0.03,
    R = w * 0.43,
    key = b.best.champ.key;
  ground(g, w, h, k);
  sun(g, cx, cy, h, 28, k.ray);
  g.fillStyle = hot;
  g.beginPath();
  g.arc(cx, cy, R, 0, 6.3);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, 6.3);
  g.clip();
  dots(g, cx - R, cy - R, R * 2, R * 2, Math.max(6, w / 46), k.stops[0]![1], 0.5, 1.4);
  g.restore();
  const p = place(
    key,
    b.best.side,
    w,
    h,
    [cx, top + (by - top) * 0.5],
    Math.min(w * 0.165, (by - top) * 0.36),
    floor,
  );
  if (p) clip(g, 0, 0, w, floor, () => scissors(g, key, p, Math.max(2.5, w * 0.009)));
  const l = g.createLinearGradient(0, by - h * 0.06, 0, by + cap * 0.4);
  l.addColorStop(0, k.stops[0]![1] + '00');
  l.addColorStop(1, b.ink === 'bone' ? '#1540d8' : k.stops[0]![1]);
  g.fillStyle = l;
  g.fillRect(0, by - h * 0.06, w, floor - by + h * 0.06);
  const shade = (q: G, t: string, s: ReturnType<typeof fit>, x: number, y: number, c: string) => {
    q.fillStyle = BLACK;
    for (let i = d; i > 0; i -= 0.7) write(q, t, s, x + i, y + i);
    q.fillStyle = c;
    write(q, t, s, x, y);
  };
  bigName(g, b, m, m * 0.9, w - m * 2 - d, nh, (t, s, x, y) =>
    shade(g, t, s, x, y, b.ink === 'fire' || b.ink === 'lime' || b.ink === 'mint' ? end : WHITE),
  );
  const s = fit(g, b.num, w * 0.4, cap, { pull: 1.5 }),
    x = m + s.w + w * 0.045,
    r = w - m - d - x,
    t = tag(b, w),
    c = t ? cap * 0.54 : cap * 0.84,
    M = monthIn(b, r, c),
    a = fit(g, M, r, c, { pull: 1.4 });
  pass(
    g,
    w,
    h,
    wear(w) * 0.7,
    (q) => {
      shade(q, b.num, s, m, by + s.cap, '#ffe11a');
      shade(q, M, a, x, by + a.cap, WHITE);
    },
    by - 6,
    floor,
  );
  if (t) {
    const y = by + cap * 0.68;
    g.fillStyle = BLACK;
    g.fillRect(x, y, r + d, cap * 0.36);
    g.fillStyle = '#ffe11a';
    line(g, t, x + w * 0.02, y + cap * 0.07, r + d - w * 0.04, cap * 0.22, {
      align: 'center',
      pull: 1.3,
      min: 75,
    });
  }
  foot(g, w, h, b, '#ffe11a');
};
/** No painting of that champion yet: the letters are the picture, a photograph says who it was. */
const type: Set = (g, w, h, b, k) => {
  const m = margin(w),
    W = w - m * 2,
    floor = h - FOOT(w),
    s = Math.min(small(w) ? 62 : 104, w * 0.36),
    fy = floor - s - m * 1.1,
    nh = nameH(b, w, h * 0.15),
    ny = fy - nh - h * 0.03,
    end = k.stops[k.stops.length - 1]![1],
    paper = b.ink === 'bone',
    night = b.ink === 'night';
  ground(g, w, h, k);
  sun(g, w * 0.5, floor, h * 1.3, 26, k.ray);
  pass(
    g,
    w,
    h,
    wear(w),
    (q) => {
      q.fillStyle = k.key;
      const c = line(q, b.month, m, h * 0.036, W, h * 0.076, { pull: 1.4, align: 'center' }),
        y = h * 0.036 + c + h * 0.022;
      q.fillStyle = paper || night || b.ink === 'gold' ? k.spot : k.key;
      line(q, b.num, m, y, W, ny - y - h * 0.026, { pull: 1.9, align: 'center' });
      q.fillStyle = k.key;
      q.fillRect(0, ny, w, nh);
    },
    0,
    ny + nh,
  );
  g.fillStyle = paper ? WHITE : night ? BLACK : end;
  bigName(g, b, m, ny + nh * 0.16, W, nh * 0.68);
  photo(g, b, m + 5, fy, s, -0.03);
  const x = m + s + w * 0.07,
    r = w - m - x,
    sc = score(b.best);
  g.fillStyle = k.key;
  const c = line(g, b.best.champ.name.toUpperCase(), x, fy + s * 0.08, r, s * 0.32, { pull: 1.2 });
  line(g, sc, x, fy + s * 0.08 + c + s * 0.12, r, s * 0.34, { pull: 1.2 });
  foot(g, w, h, b, warm(k));
};
/** A flyer, wider than high. */
const handbill: Set = (g, w, h, b, k) => {
  const m = margin(w) * 0.8,
    floor = h - FOOT(w),
    nh = Math.max(37, h * 0.17),
    key = b.best.champ.key,
    half = w * 0.46,
    top = h * 0.05,
    space = floor - nh - top - h * 0.035,
    t = b.label.join(' '),
    c2 = space * (t ? 0.17 : 0.24),
    c3 = t ? space * 0.13 : 0,
    c1 = space - c2 - c3 - h * (t ? 0.07 : 0.035);
  ground(g, w, h, k);
  sun(g, w * 0.74, h * 0.42, w, 20, k.ray);
  dots(g, 0, 0, w, h, Math.max(6, w / 52), k.dot, 0.6, 1.5);
  const p = cutOf(key)
    ? place(key, 'red', w, h, [w * 0.74, (floor - nh) * 0.5], Math.min((floor - nh) * 0.27, w * 0.15), floor)
    : null;
  if (p)
    clip(g, half * 0.9, 0, w, floor, () =>
      b.ink === 'bone' || b.ink === 'night'
        ? scissors(g, key, p, Math.max(2.5, w * 0.006))
        : stamp(g, key, p, here(key, p.w)),
    );
  else {
    const s = Math.min(110, space * 0.8);
    photo(g, b, w * 0.74 - s / 2, top + (space - s) / 2, s, 0.04);
  }
  const tw = half * 0.88 - m;
  pass(
    g,
    w,
    h,
    wear(w),
    (q) => {
      q.fillStyle = k.key;
      line(q, b.num, m, top, tw, c1, { pull: 1.7 });
    },
    0,
    floor - nh,
  );
  g.fillStyle = k.key;
  line(g, b.month, m, top + c1 + h * 0.035, tw, c2, { pull: 1.4 });
  if (t) {
    g.fillStyle = b.ink === 'bone' || b.ink === 'night' || b.ink === 'gold' ? k.spot : k.key;
    line(g, t, m, top + c1 + c2 + h * 0.07, tw, c3, { pull: 1.3, min: 75 });
  }
  slip(
    g,
    w > 560 && b.two ? b.star : nameOf(b, 1),
    -8,
    floor - nh * (b.two && w <= 560 ? 1.4 : 1.02),
    w + 16,
    nh * (b.two && w <= 560 ? 1.4 : 1),
    b.no,
    k.strip,
    { tilt: -0.9, color: onStrip(k), min: 75 },
  );
  foot(g, w, h, b, warm(k), true);
};
const WAYS: Record<Way, Set> = { giant, card, slash, head, disc };
/** An old sheet nobody took down. It has no night, it only covers the wall. */
export const leftover = (g: G, w: number, h: number, seed: number) =>
  pasted(
    g,
    w,
    h,
    ROOM,
    seed,
    0.9,
    (q, a, c) => {
      const k = INKS[inks[seed % inks.length]!];
      ground(q, a, c, k);
      sun(q, a / 2, c * 0.52, c * 1.2, 24, k.ray);
      dots(q, 0, 0, a, c, Math.max(8, a / 30), k.dot, 0.3, 1.4);
      pass(q, a, c, 1, (x) => {
        x.fillStyle = k.key;
        line(x, 'FIGHT', a * 0.06, c * 0.3, a * 0.88, c * 0.2, { face: 'Box', align: 'center', pull: 1.5 });
        line(x, 'NIGHT', a * 0.06, c * 0.54, a * 0.88, c * 0.2, { face: 'Box', align: 'center', pull: 1.5 });
      });
    },
    { soft: true },
  );

/* ------------------------------------------------------------------ the street */
/** Everything that happens to paper on a wall: paste under it, folds, sun, rain, hands. `room` = air around the sheet for its shadow. */
export function pasted(
  g: G,
  W: number,
  H: number,
  room: number,
  seed: number,
  age: number,
  draw: (g: G, w: number, h: number) => void,
  o: {
    tear?: number;
    clean?: boolean /** letters stand near the edge: only small bites */;
    soft?: boolean;
  } = {},
) {
  const S = g.getTransform().a || 1,
    w = W - room * 2,
    h = H - room * 2,
    [c, q] = layer(w * S, h * S),
    r = rnd(seed * 31 + 7);
  q.setTransform(S, 0, 0, S, 0, 0);
  q.imageSmoothingQuality = 'high';
  draw(q, w, h);
  const over = (op: GlobalCompositeOperation, a: number, f: () => void) => {
    q.save();
    q.globalCompositeOperation = op;
    q.globalAlpha = a;
    f();
    q.restore();
  };
  over('multiply', 0.8, () => {
    const t = tex(PAPERS[0]!);
    if (!t) return;
    const p = q.createPattern(t, 'repeat')!;
    p.setTransform(new DOMMatrix().translate(r() * 400, r() * 400));
    q.fillStyle = p;
    q.fillRect(0, 0, w, h);
  });
  if (age > 0.12)
    over('source-over', age * 0.2, () => {
      q.fillStyle = '#f3dfae';
      q.fillRect(0, 0, w, h);
    });
  const wr = got('wrinkle') && tex(mat('wrinkle'));
  if (wr)
    over('hard-light', o.clean ? 0.35 : 0.62 + age * 0.3, () => {
      const n = Math.floor(r() * 3);
      q.translate(w / 2, h / 2);
      q.scale(r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1);
      q.drawImage(wr, n * 500, 0, 500, 1000, -w / 2, -h / 2, w, h);
    });
  if (r() < 0.55)
    over('hard-light', 0.4, () => {
      const f = tex(PAPERS[2]!);
      if (!f) return;
      if (h > w) {
        q.translate(w / 2, h / 2);
        q.rotate(Math.PI / 2);
        q.drawImage(f, -h / 2, -w / 2, h, w);
      } else q.drawImage(f, 0, 0, w, h);
    });
  if (age > 0.25)
    over('multiply', 1, () => {
      for (let i = 0; i < 9 * age; i++) {
        const x = r() * w,
          d = 3 + r() * r() * 26,
          L = h * (0.3 + r() * 0.7),
          l = q.createLinearGradient(0, 0, 0, L);
        l.addColorStop(0, `rgba(96,72,44,${0.05 + 0.16 * age * r()})`);
        l.addColorStop(1, 'rgba(96,72,44,0)');
        q.fillStyle = l;
        q.fillRect(x, 0, d, L);
      }
    });
  // torn corners and edges: white fibre stays, the wall looks through
  const bites = o.tear ?? (age < 0.04 ? 1 : Math.round(1 + age * 4 + r() * 1.4)),
    bite = (path: (d: number) => [number, number][]) => {
      q.save();
      q.fillStyle = '#fbf5e6';
      q.beginPath();
      trace(q, path(1));
      q.fill();
      q.globalCompositeOperation = 'destination-out';
      q.fillStyle = '#000';
      q.beginPath();
      trace(q, path(0));
      q.fill();
      q.restore();
    };
  for (let i = 0; i < bites; i++) {
    const z = Math.min(w, h),
      k = o.soft ? (0.035 + r() * 0.03) * z : (0.07 + r() * r() * (0.12 + age * 0.17)) * z,
      e = Math.max(o.soft ? 2.5 : 4, z * (o.soft ? 0.009 : 0.014)) * (0.8 + r()),
      sd = Math.floor(r() * 9999);
    if (r() < 0.72) {
      const cx = r() < 0.5 ? 0 : w,
        cy = r() < 0.62 ? 0 : h,
        a = k * (0.8 + r() * 1.3),
        b = k * (0.8 + r() * 1.3),
        sx = cx ? -1 : 1,
        sy = cy ? -1 : 1;
      bite((d) => [
        ...torn(cx + sx * (a + d * e), cy - sy * 6, cx - sx * 6, cy + sy * (b + d * e), sd + d, 0.45),
        [cx - sx * 20, cy - sy * 20],
      ]);
    } else {
      const s = r() < 0.5 ? 1 : -1,
        X = s > 0 ? 0 : w,
        y = h * (0.12 + r() * 0.7),
        L = k * (1 + r() * 2),
        dp = k * 0.42;
      bite((d) => [
        ...torn(X - s * 5, y - d * e, X + s * (dp + d * e), y + L * 0.45, sd + d, 0.4),
        ...torn(X + s * (dp + d * e), y + L * 0.45, X - s * 5, y + L + d * e, sd + 3 + d, 0.4),
        [X - s * 20, y + L / 2],
      ]);
    }
  }
  g.save();
  g.shadowColor = 'rgba(20,10,5,.55)';
  g.shadowBlur = Math.min(room, 7) * S;
  g.shadowOffsetY = 2.5 * S;
  g.shadowOffsetX = S;
  g.drawImage(c, room, room, w, h);
  g.restore();
}
export const ROOM = 9;
/** One night's poster with everything the street did to it. w, h include ROOM on every side. Wider than high: a flyer. */
export const poster = (g: G, w: number, h: number, b: Bill, tear = b.age < 0.04 ? 0 : undefined) =>
  pasted(
    g,
    w,
    h,
    ROOM,
    b.no,
    b.age * 0.8,
    (q, a, c) =>
      (a > c
        ? handbill
        : !cutOf(b.best.champ.key)
          ? type
          : flat(b.best.champ.key) && (b.way === 'giant' || b.way === 'disc')
            ? slash
            : WAYS[b.way])(q, a, c, b, INKS[b.ink]),
    { tear, soft: true },
  );
