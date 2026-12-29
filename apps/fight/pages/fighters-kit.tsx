// What the fighters' pages share: whose picture goes up, busts cut out with scissors, people painted once and kept,
// letters that fill their line without watching it, torn sheets of any shape.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { bench, cx, fit, rnd, torn, type Side } from '../ui/kit';
import {
  Bake,
  blend,
  dotInk,
  dots,
  folds,
  paper,
  picture,
  rays,
  ready,
  specks,
  strip,
  trace,
  type G,
} from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { META } from '../ui/meta';
import { going } from '../ui/kept';
import { go } from '../ui/shell';
import { ME } from '../night';
import { DomMark, small, titleOf } from '../ui/dom';
import { lanesOf } from '../data/doms';
import {
  day,
  LIVE,
  entries,
  facedIn,
  headToHead,
  looks,
  player,
  players,
  rivals,
  rounds,
  type Champ,
  type Look as Guise,
  type Meeting,
  type Player,
} from '../data/facts';
import faces from '../ui/tex/faces.json';
import { PACK } from '../ui/faces/list';

export type Pt = [number, number];
export const FACES = 'ui/tex/faces.webp';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const dprOf = () => Math.min(2, window.devicePixelRatio || 1);
export const shout = (s: string) => s.toLocaleUpperCase('en');
export const nth = (n: number) => {
  const t = n % 100;
  return n + (t > 10 && t < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
};
export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export const list = (a: string[]) =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
/** Raafat's, Syndrome Axes' */
export const whose = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
export const pageOf = (name: string) => '#fighters/' + encodeURIComponent(name);
export const tapeOf = (a: string, b: string) => `#tape/${encodeURIComponent(a)}/${encodeURIComponent(b)}`;
/** The lanes somebody is the best of today: "Top and ADC dominator", or `the` for the middle of a sentence: "the top and ADC dominator". Empty for everybody else. */
export const domOf = (id: string, the = false): string => {
  const l = lanesOf(id);
  return !l.length
    ? ''
    : the
      ? `the ${list(l.map(small))} dominator`
      : l.length < 2
        ? titleOf(l[0]!)
        : `${list(l.map((x, i) => (i ? small(x) : x)))} dominator`;
};
/** A name out of the address bar. Null when nobody is called that. */
export const findMan = (raw: string): Player | null => {
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {
    /* as it came */
  }
  try {
    return player(s);
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ whose picture */

/** Nobody belongs to one champion. Every opening of a page hangs everybody as the next one they really played here, and on their
 *  own page the next one comes after a while. Who hung there last is kept on this computer. */
const KEEP = 'kustom.fighters.hung',
  last: Record<string, string> = (() => {
    try {
      const x: unknown = JSON.parse(localStorage.getItem(KEEP) ?? '{}');
      return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, string>) : {};
    } catch {
      return {};
    }
  })();
const keep = () => {
    try {
      localStorage.setItem(KEEP, JSON.stringify(last));
    } catch {
      /* no storage: only for now */
    }
  },
  salt = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const hung = new Map<string, number>(),
  stands = new Map<string, number>();
let open = '';
/** The next one in line. Never the one from the last time, and if there is a choice nobody who hangs there already. */
const draw = (id: string, taken?: Set<string>) => {
  const l = looks(id),
    n = l.length,
    was = l.findIndex((x) => x.champ.key === last[id]),
    from = was < 0 ? salt(id) % n : was + 1,
    line = Array.from({ length: was < 0 || n < 2 ? n : n - 1 }, (_, k) => (from + k) % n);
  const i = line.find((k) => !taken?.has(l[k]!.champ.key)) ?? line[0]!;
  hung.set(id, i);
  last[id] = l[i]!.champ.key;
  return i;
};
const hang = (id: string) => {
  let i = hung.get(id);
  if (i === undefined) {
    i = draw(id);
    keep();
  }
  return i;
};
/** A page opens. Whom you just looked at on the wall walks over to the next page as they stood there. */
export function opening(page: 'wall' | 'man' | 'tape' | 'you') {
  const over = open === 'wall' && page !== 'wall' ? [...stands] : [];
  open = page;
  hung.clear();
  stands.clear();
  pairs.clear();
  for (const [id, i] of over) {
    hung.set(id, i);
    last[id] = looks(id)[i]!.champ.key;
  }
  if (page === 'wall') {
    const taken = new Set<string>();
    for (const p of [...WALL].sort((a, b) => looks(a.id).length - looks(b.id).length))
      taken.add(looks(p.id)[draw(p.id, taken)]!.champ.key);
  }
  keep();
}
/** The champion somebody hangs there as, from the opening of this page to the next. */
export const faceOf = (id: string): string => looks(id)[hang(id)]!.champ.key;
/** The champion the big one stands there as at this moment. */
export const nowAs = (id: string): Guise => looks(id)[stands.get(id) ?? hang(id)]!;
const after = (id: string) => (stands.has(id) ? (stands.get(id)! + 1) % looks(id).length : hang(id));
/** Who comes the next time, and: now it is the next time. */
export const nextAs = (id: string): Guise => looks(id)[after(id)]!;
export const turnTo = (id: string) => {
  stands.set(id, after(id));
};
/** The wall says whom it shows big at this moment, and as whom: they walk over to the next page like that. */
export const standing = (...big: [id: string, champ: string][]) => {
  stands.clear();
  for (const [id, champ] of big) {
    const i = looks(id).findIndex((l) => l.champ.key === champ);
    if (i >= 0) stands.set(id, i);
  }
};

/** Two people across from each other stand there as in a round that really was: the last one they met in lane, else the last one on opposite sides (`facedIn`). Who was whom, and
 *  when. Only two who never stood against each other are there as a champion of their own, on both sides another one; `k` is for a page with several of them: every time the next one. */
export interface Facing {
  mine: Champ;
  theirs: Champ;
  from: Meeting | null /** that round was in the same lane */;
  lane: boolean;
}
const pairs = new Map<string, Facing>();
export function facing(a: string, b: string, k = 0): Facing {
  const key = [a, b, k].join(),
    hit = pairs.get(key);
  if (hit) return hit;
  const m = facedIn(headToHead(a, b)),
    own = (n: number) => {
      const l = looks(a);
      return l[(hang(a) + n) % l.length]!.champ;
    },
    theirs = looks(b)[hang(b)]!.champ;
  const f: Facing = m
    ? {
        mine: m.mine.champ,
        theirs: m.theirs.champ,
        from: m,
        lane: !!m.mine.lane && m.mine.lane === m.theirs.lane,
      }
    : { mine: own(own(k).key === theirs.key ? k + 1 : k), theirs, from: null, lane: false };
  pairs.set(key, f);
  return f;
}
/** The face somebody hangs on the wall with. Is somebody chosen, everybody hangs there as in their last round against that one: the face you point at is the face you get. */
export const faceTo = (id: string, one: string | null): string =>
  one && one !== id ? facing(one, id).theirs.key : faceOf(id);
/** The round the picture of two people is from, on a strip under their score. */
export const roundSay = (f: Facing): string | undefined =>
  f.from ? `${f.lane ? 'Last time' : 'In other lanes'}: ${day(f.from.date, 'short')}` : undefined;
/** Every round somebody fought, rated or not: rounds, won and lost always add up. */
export const tallyOf = (id: string) => {
  const e = entries(id),
    won = e.filter((x) => x.won).length;
  return { rounds: e.length, won, lost: e.length - won };
};
/** How it went with that champion. */
export const recordOf = (l: Guise) =>
  !l.games
    ? ''
    : !l.won
      ? `${l.games} round${l.games === 1 ? '' : 's'} so far`
      : l.games === 1
        ? '1 round, won'
        : `${l.games} rounds, ${l.won} won`;
export const asOf = (c: Champ) => `as ${c.name}`;
/** Something that changes by itself every `ms`, but only in front of open eyes: the page is on screen, somebody moved or pressed
 *  something in the last minute, and nobody asked for calm. `go` answers false when it is not ready yet. */
export function useRestless(ms: number, go: () => boolean | void, on: unknown[]) {
  const f = useRef(go);
  f.current = go;
  useEffect(() => {
    if (calm()) return;
    let t = 0;
    const wait = (n: number) => {
      t = window.setTimeout(() => {
        if (document.hidden || performance.now() - moved > 60_000) wait(1500);
        else wait(f.current() === false ? 500 : ms);
      }, n);
    };
    wait(ms);
    return () => clearTimeout(t);
  }, on);
}
let moved = performance.now();
for (const k of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'])
  addEventListener(
    k,
    () => {
      moved = performance.now();
    },
    { passive: true, capture: true, signal: going },
  );
/** The last `most` used stay, the rest is let go. */
export function kept<T>(m: Map<string, T>, k: string, v: T, most: number): T {
  m.delete(k);
  m.set(k, v);
  for (const old of m.keys()) {
    if (m.size <= most) break;
    m.delete(old);
  }
  return v;
}
/** The corner they win in more often. Their page is printed in its colours. */
export function homeCorner(id: string): { side: Side; won: number; of: number } {
  const at = (s: Side) => {
      const e = entries(id).filter((x) => x.side === s);
      return { side: s, won: e.filter((x) => x.won).length, of: e.length };
    },
    b = at('blue'),
    r = at('red');
  return (r.won + 1) / (r.of + 2) > (b.won + 1) / (b.of + 2) ? r : b;
}
const fought = players.filter((p) => p.fought > 0),
  settled = fought.filter((p) => p.rank !== null).sort((a, b) => a.rank! - b.rank!);
/** The order of the wall: the Board first, then those with under ten rounds, most rounds first. */
export const WALL: Player[] = [
  ...settled,
  ...fought.filter((p) => p.rank === null).sort((a, b) => b.fought - a.fought || b.rating - a.rating),
];
export const ON_BOARD = settled.length;

/** Whoever is looking. Null when nobody is signed in, or when they never fought. */
export const meNow = (): Player | null => {
  const id = LIVE ? LIVE.me : (ME as { id?: string } | null | undefined)?.id;
  if (!id) return null;
  try {
    const p = player(id);
    return p && p.fought > 0 ? p : null;
  } catch {
    return null;
  }
};
/** Signed in, whether they fought or not. */
export const signedIn = () => (LIVE ? LIVE.signedIn : !!(ME as { id?: string } | null | undefined)?.id);
/** Signed in and a player here, but no round fought yet. */
export const newHere = () => !!LIVE?.me;
/** Nobody told us who is looking: one press on their own name does it. */
export const askFirst = () => !meNow() && !newHere();
/** With whom somebody was in the same round, and how often. */
const mets = new Map<string, Map<string, number>>();
export const metOf = (id: string) => {
  const hit = mets.get(id);
  if (hit) return hit;
  const m = new Map<string, number>();
  for (const r of rounds)
    if (r.all.some((e) => e.player === id))
      for (const e of r.all) if (e.player !== id) m.set(e.player, (m.get(e.player) ?? 0) + 1);
  mets.set(id, m);
  return m;
};
/** How the two of you stand, in one line. Nothing when nobody knows who is looking, or when it is you. */
export function usOf(id: string): string | null {
  const me = meNow();
  if (!me || me.id === id) return null;
  const h = headToHead(me.id, id),
    { won, lost, games } = h.lane,
    n = (x: number) => `${x} round${x === 1 ? '' : 's'}`;
  return games
    ? won === lost
      ? `${won} each in lane`
      : won > lost
        ? `You lead ${won} to ${lost} in lane`
        : `${lost} to ${won} against you in lane`
    : h.all.games
      ? `${n(h.all.games)} against you`
      : h.together.games
        ? `${n(h.together.games)} on your side`
        : 'Never in a round with you';
}
/** Finds people the way friends type them: without accents, spaces and capitals, and with letters for the digits in a name (H4RDC0R33 is "hardcore", 7ambolyy is "hambolyy"). */
const bare = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ''),
  digits = (s: string, map: Record<string, string>) => s.replace(/\d/g, (d) => map[d] ?? d),
  LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' },
  ARABIC = { 0: 'o', 2: 'a', 3: 'a', 5: 'kh', 7: 'h', 9: 's' },
  called = new Map<string, string[]>();
export function find(q: string): Player[] | null {
  const k = bare(q);
  if (!k) return null;
  const at = (p: Player) => {
    let c = called.get(p.id);
    if (!c) {
      const b = bare(p.name);
      c = [b, digits(b, LEET), digits(b, ARABIC), ...p.name.split(/\s+/).slice(1).map(bare)];
      called.set(p.id, c);
    }
    const l = c.map((x) => x.indexOf(k)).filter((i) => i >= 0);
    return l.length ? Math.min(...l) : -1;
  };
  return WALL.map((p) => [p, at(p)] as const)
    .filter(([, i]) => i >= 0)
    .sort((a, b) => Number(a[1] > 0) - Number(b[1] > 0))
    .map(([p]) => p);
}
/** Whom somebody met most in lane: they stand there first. */
export const firstRival = (id: string) => rivals(id)[0]?.player ?? WALL.find((p) => p.id !== id)!.id;
/** Who is picked on the wall. Kept while you are on other pages, and other pages can set it. */
export const chosen: { now: { one: string | null; at: string } } = {
  now: { one: null, at: meNow()?.id ?? WALL[0]!.id },
};
export const pickFor = (id: string) => {
  chosen.now = { one: id, at: firstRival(id) };
  go('fighters');
};

const where = new Map((faces as { list: { id: string }[] }).list.map((c, i) => [c.id, i]));
/** The square face everybody knows from picking: sharp, one picture each. A champion newer than our pictures has its letter. */
export const faceFile = (key: string) => (PACK.has(key) ? `ui/faces/${key}.webp` : FACES);
export function photo(g: G, key: string, x: number, y: number, w: number, h = w) {
  const own = PACK.has(key) ? ready(faceFile(key)) : undefined,
    i = own ?? ready(FACES),
    n = where.get(key),
    t = Math.min(1, h / w),
    k = Math.min(1, w / h);
  g.save();
  g.imageSmoothingQuality = 'high';
  if (own) {
    const s = own.naturalWidth;
    g.drawImage(own, (s * (1 - k)) / 2, (s * (1 - t)) / 3, s * k, s * t, x, y, w, h);
  } else if (i && n !== undefined) {
    const s = 116;
    g.drawImage(
      i,
      (n % 15) * s + (s * (1 - k)) / 2 + 1,
      Math.floor(n / 15) * s + (s * (1 - t)) / 3 + 1,
      s * k - 2,
      s * t - 2,
      x,
      y,
      w,
      h,
    );
  } else if (i) {
    g.fillStyle = '#ece4d2';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#0d0b0c';
    g.font = `900 ${Math.min(w, h) * 0.9}px Any`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(key[0]!.toUpperCase(), x + w / 2, y + h / 2 + Math.min(w, h) * 0.32);
  }
  g.restore();
}
/** A printed photograph: white border, a little crooked, its own shadow. */
export function snapshot(g: G, key: string, cx0: number, cy0: number, s: number, tilt: number, border = 5) {
  const d = g.getTransform().a;
  g.save();
  g.translate(cx0, cy0);
  g.rotate((tilt * Math.PI) / 180);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 7 * d;
  g.shadowOffsetY = 4 * d;
  g.fillStyle = '#fffdf6';
  g.fillRect(-s / 2 - border, -s / 2 - border, s + border * 2, s + border * 2);
  g.restore();
  photo(g, key, -s / 2, -s / 2, s);
  g.restore();
}

/* ------------------------------------------------------------------ painting */

export const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
export const flat = (from: HTMLCanvasElement, color: string, k = 1) => {
  const c = canvas(from.width * k, from.height * k),
    g = c.getContext('2d')!;
  g.drawImage(from, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
};

/** Head and shoulders cut out with scissors, white paper left around the edge. w and h are their place in the row; a little of them sticks out of it. */
const busts = new Map<string, HTMLCanvasElement>(),
  BUSTS = 96;
export const AIR = { x: 0.16, t: 0.2 };
const bustSpot = (key: string, side: Side, w: number, h: number, big: number) =>
  place(key, side, w, h, [w * 0.5, h * 0.56], Math.min(h * 0.33, w * 0.31) * big, h + 4);
/** The sharp picture they need at this size, and the light one that is there first. */
export const bustFile = (key: string, w: number, h: number, big = 1) => {
  const p = bustSpot(key, 'blue', w, h, big);
  return p ? cutFile(key, p.w) : faceFile(key);
};
export const lightFile = (key: string) => (META[key] ? cutFile(key, 1) : faceFile(key));
export function bust(
  key: string,
  side: Side,
  w: number,
  h: number,
  d: number,
  edge = '#fff',
  line = 2.5,
  big = 1,
): HTMLCanvasElement {
  const p = bustSpot(key, side, w, h, big),
    sharp = p ? (ready(cutFile(key, p.w)) ?? ready(cutFile(key))) : ready(faceFile(key)),
    id = [key, side, Math.round(w), Math.round(h), d, edge, line, big, !!sharp].join();
  const hit = busts.get(id);
  if (hit) return kept(busts, id, hit, BUSTS);
  const ax = w * AIR.x,
    at = h * AIR.t,
    a = canvas((w + ax * 2) * d, (h + at) * d),
    g = a.getContext('2d')!;
  g.scale(d, d);
  g.translate(ax, at);
  const light = p && !sharp ? ready(lightFile(key)) : null,
    has = p ? !!(sharp ?? light) : !!sharp;
  if (p && has) stamp(g, key, p, sharp ? undefined : lightFile(key));
  else {
    const s = Math.max(w, h) * 1.02;
    photo(g, key, (w - s) / 2, h - s + 2, s);
  }
  g.globalCompositeOperation = 'destination-in';
  g.beginPath();
  const q = rnd(key.length * 131 + key.charCodeAt(0) * 7 + key.charCodeAt(1)),
    j = () => (q() - 0.5) * 0.035;
  trace(
    g,
    (
      [
        [-0.03, 1.1],
        [-0.07, 0.72],
        [-0.05, 0.5],
        [0.01, 0.2],
        [0.1, -0.02],
        [0.27, -0.13],
        [0.5, -0.17],
        [0.74, -0.13],
        [0.9, -0.01],
        [0.99, 0.21],
        [1.05, 0.5],
        [1.07, 0.73],
        [1.03, 1.1],
      ] as Pt[]
    ).map(([x, y]) => [(x + j()) * w, (y + j()) * h]),
  );
  g.fill();
  const out = canvas(a.width, a.height),
    o = out.getContext('2d')!,
    white = flat(a, edge),
    R = line * d;
  o.save();
  o.shadowColor = 'rgba(13,11,12,.55)';
  o.shadowBlur = 4 * d;
  o.shadowOffsetY = 1.5 * d;
  o.drawImage(white, 0, 0);
  o.restore();
  for (let i = 0; i < 14; i++)
    o.drawImage(white, Math.cos((i / 14) * 6.2832) * R, Math.sin((i / 14) * 6.2832) * R);
  o.drawImage(a, 0, 0);
  return has ? kept(busts, id, out, BUSTS) : out;
}
/** Draws that bust so that their place starts at x, y. */
export const putBust = (g: G, b: HTMLCanvasElement, x: number, y: number, w: number, h: number) =>
  g.drawImage(b, x - w * AIR.x, y - h * AIR.t, w * (1 + 2 * AIR.x), h * (1 + AIR.t));

/** A whole figure, huge, painted once and kept together with their printed shadow. The last sixteen stay ready. */
export interface Shot {
  man: HTMLCanvasElement;
  shade: HTMLCanvasElement;
}
const shots = new Map<string, Shot>();
/** `r` = the face as big as we want it, `most` = the largest the cut-out may be drawn: a small face in a big pose stays sharp and shows the pose. */
export interface Spot {
  /** free above the paper strips: whoever never played stands in there whole, with the question mark */ clear?: number;
  side: Side;
  w: number;
  h: number;
  at: Pt;
  r: number;
  most: number;
  floor?: number;
  ink?: string /** the paper they are printed on: they end where it was torn */;
  on?: Pt[];
}
export function shot(key: string, s: Spot): Shot | null {
  const d = dprOf(),
    id = [
      key,
      s.side,
      Math.round(s.w),
      Math.round(s.h),
      ...s.at.map(Math.round),
      Math.round(s.r),
      s.most.toFixed(2),
      s.ink,
      s.on?.length,
      d,
    ].join(),
    hit = shots.get(id);
  if (hit) {
    shots.delete(id);
    shots.set(id, hit);
    return hit;
  }
  const file = artFile(key);
  if (!ready(file)) return null;
  const n = key === 'New' && s.clear ? META[key] : undefined;
  if (n) {
    const z = s.clear! / 1150;
    s = { ...s, at: [s.at[0], n.face[1] * z + 6], r: n.face[2] * z, most: 9, floor: s.clear! + 8 };
  }
  const css = (c: HTMLCanvasElement, x: number, y: number, w: number, h: number) => {
    c.className = 'ft-cut';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform-origin:${s.at[0] - x}px ${s.at[1] - y}px`;
    return c;
  };
  const m = META[key],
    p = place(key, s.side, s.w, s.h, s.at, m ? Math.min(s.r, m.face[2] * s.most) : s.r, s.floor),
    air = 70;
  let man: HTMLCanvasElement, box: [number, number, number, number];
  if (p) {
    const x0 = Math.max(p.x, -air),
      y0 = Math.max(p.y, -air),
      x1 = Math.min(p.x + p.w, s.w + air),
      y1 = Math.min(p.y + p.h, s.h + air);
    box = [x0, y0, x1 - x0, y1 - y0];
    man = canvas(box[2] * d, box[3] * d);
    const g = man.getContext('2d')!;
    g.scale(d, d);
    stamp(g, key, { ...p, x: p.x - x0, y: p.y - y0 });
    if (s.on) {
      g.globalCompositeOperation = 'destination-in';
      g.beginPath();
      trace(
        g,
        s.on.map(([x, y]) => [x - x0, y - y0]),
      );
      g.fill();
    }
  } else {
    const S = Math.min(250, s.r * 2.2),
      B = S + 60;
    box = [s.at[0] - B / 2, s.at[1] - B / 2, B, B];
    man = canvas(B * d, B * d);
    const g = man.getContext('2d')!;
    g.scale(d, d);
    snapshot(g, key, B / 2, B / 2, S, -3, 9);
  }
  const got: Shot = {
    man: css(man, ...box),
    shade: css(s.on ? canvas(1, 1) : flat(man, s.ink ?? '#0a0f86', 0.5), ...box),
  };
  shots.set(id, got);
  const most = d > 1 ? 10 : 16;
  for (const k of shots.keys()) {
    if (shots.size <= most) break;
    shots.delete(k);
  }
  return got;
}
export const artFile = (key: string) => (META[key] ? cutFile(key) : faceFile(key));

/** A sheet of printed paper with your own blend, cut to `shape`, white where it was torn. */
export function printed(
  g: G,
  side: Side,
  w: number,
  h: number,
  o: {
    shape?: Pt[];
    core?: Pt[];
    stops: [number, string][];
    sun?: Pt;
    n?: number;
    step?: number;
    dots?: [number, number] | null;
    ink?: string;
    wear?: number;
    fold?: number;
  },
) {
  const d = g.getTransform().a;
  if (o.core) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 10 * d;
    g.shadowOffsetY = 3 * d;
    g.fillStyle = '#fffefa';
    g.beginPath();
    trace(g, o.core);
    g.fill();
    g.restore();
  }
  g.save();
  if (o.shape) {
    g.beginPath();
    trace(g, o.shape);
    g.clip();
  }
  blend(g, side, 0, 0, w, h, o.stops);
  if (o.sun) rays(g, side, o.sun[0], o.sun[1], Math.hypot(w, h) * 1.2, o.n ?? 26);
  if (o.dots !== null) dots(g, 0, 0, w, h, o.step ?? 11, o.ink ?? dotInk[side], ...(o.dots ?? [0.45, 1.25]));
  paper(g, w, h);
  specks(g, w, h, o.wear ?? 0.3);
  if (o.fold) folds(g, w, h, o.fold);
  g.restore();
}
/** Follows points with a hand-torn line. */
export const tear = (p: Pt[], seed: number, rough = 0.8): Pt[] =>
  p
    .slice(1)
    .flatMap((b, i) => torn(p[i]![0], p[i]![1], b[0], b[1], seed + i * 7, rough).slice(i ? 1 : 0)) as Pt[];

/* ------------------------------------------------------------------ letters */

let loaded = false;
const waiting = new Set<() => void>();
Promise.all(['900 40px Any', '800 40px Arc'].map((f) => document.fonts?.load(f, 'AĆÇ'))).then(() => {
  loaded = true;
  waiting.forEach((f) => f());
});
export const useType = () => {
  const [ok, set] = useState(loaded);
  useLayoutEffect(() => {
    if (loaded) {
      set(true);
      return;
    }
    const f = () => set(true);
    waiting.add(f);
    return () => {
      waiting.delete(f);
    };
  }, []);
  return ok;
};
/** One line of poster letters that fills `w`, at most `size` high (font size; the capitals are 0.74 of it). Letters get smaller before they are squeezed. */
export function Fit({
  children,
  w,
  size,
  min = 72,
  max,
  grow,
  className,
  style,
  as: T = 'div',
}: {
  children: string;
  w: number;
  size: number;
  min?: number;
  max?: number;
  grow?: number;
  className?: string;
  style?: CSSProperties;
  as?: 'div' | 'h1' | 'h2' | 'h3';
}) {
  useType();
  let f = fit(document, children, w, size, min, max);
  if (grow && f.k === (max ?? 150)) {
    const wide = fit(document, children, w, size * grow, min, max);
    f = wide;
  }
  return (
    <T
      className={cx('line', className)}
      style={{ ...style, width: w, fontSize: f.size, fontStretch: f.k + '%', height: f.size * 0.74 }}
    >
      <span>{children}</span>
    </T>
  );
}
/** How wide a line is in the reading letters: very narrow, narrow and normal. */
const plain = new Map<string, [number, number, number]>(),
  plainOf = (t: string): [number, number, number] => {
    const hit = plain.get(t);
    if (hit) return hit;
    const b = bench(document),
      s = document.createElement('span');
    s.textContent = t;
    s.style.cssText = 'position:absolute;white-space:pre;font:800 100px Arc;left:0;top:0';
    b.append(s);
    const w = [64, 76, 100].map((x) => {
      s.style.fontStretch = x + '%';
      return s.getBoundingClientRect().width / 100;
    }) as [number, number, number];
    b.remove();
    if (document.fonts.check('800 100px Arc', t)) plain.set(t, w);
    return w;
  };
/** Letters get smaller before they are squeezed, but only down to 16: under that they get narrower first. */
const inPlain = (t: string, w: number, size: number) => {
  const [c, a, b] = plainOf(t),
    low = Math.min(16, size);
  return b * size <= w
    ? { size, k: 100 }
    : a * size < w
      ? { size, k: 76 + (24 * (w / size - a)) / (b - a) }
      : a * low <= w
        ? { size: w / a, k: 76 }
        : c * low <= w
          ? { size: low, k: 64 + (12 * (w / low - c)) / (a - c) }
          : { size: w / c, k: 64 };
};
/** Where a name may go on in a second line: at a space, or where a small letter meets a big one. */
const breaks = (t: string) => {
  const c = [...t];
  return c.flatMap((x, i): [string, string][] =>
    !i
      ? []
      : x === ' '
        ? [[c.slice(0, i).join(''), c.slice(i + 1).join('')]]
        : /\p{Ll}/u.test(c[i - 1]!) && /\p{Lu}/u.test(x)
          ? [[c.slice(0, i).join(''), c.slice(i).join('')]]
          : [],
  );
};
/** One long word that would get too small to read is cut near its middle. Never an Arabic one: there the letters hold on to each other. */
const cuts = (t: string) => {
  const c = [...t];
  return c.length < 8 || /\p{Script=Arabic}/u.test(t)
    ? []
    : c.flatMap((_, i): [string, string][] =>
        Math.abs(2 * i - c.length) > 4 ? [] : [[c.slice(0, i).join('').trim(), c.slice(i).join('').trim()]],
      );
};
/** A name in the room it has. Long ones go over two lines when that makes them bigger; nothing is squeezed. `flat`: one line, whatever it costs. */
function nameIn(
  t: string,
  w: number,
  h: number,
  poster?: boolean,
  flat?: boolean,
  least = 15.5,
): { lines: string[]; size: number; k: number } {
  const as = (x: string, s: number) => (poster ? fit(document, shout(x), w, s, 84, 116) : inPlain(x, w, s)),
    one = as(t, poster ? h * 0.8 : Math.min(26, h * 0.56));
  let best = { lines: [t], ...one };
  if (flat) return best;
  const go = (list: [string, string][]) => {
    const than = best.size * (best.k < 76 ? 0.95 : 1.1);
    let first = true;
    for (const two of list) {
      const s = poster ? h * 0.5 : h * 0.49,
        a = as(two[0], s),
        b = as(two[1], s),
        size = Math.min(a.size, b.size),
        odd = Math.abs(two[0].length - two[1].length);
      if (
        size > than &&
        (first ||
          size > best.size * 1.02 ||
          (size > best.size * 0.98 && odd < Math.abs(best.lines[0]!.length - best.lines[1]!.length)))
      ) {
        best = { lines: two, size, k: Math.min(a.k, b.k) };
        first = false;
      }
    }
  };
  go(breaks(t));
  if (best.size < least) go(cuts(t));
  return best;
}
export function Name({
  children: t,
  w,
  h,
  poster,
  flat,
  least,
}: {
  children: string;
  w: number;
  h: number /** poster letters, else the reading ones */;
  poster?: boolean;
  flat?: boolean;
  /** One long word stays whole down to this size. */
  least?: number;
}) {
  const type = useType(),
    { lines, size, k } = useMemo(
      () => nameIn(t, w, h, poster, flat, least),
      [t, w, h, poster, flat, least, type],
    );
  return (
    <span
      className={cx('ft-nm', poster && 'caps', lines.length > 1 && 'two')}
      style={{ fontSize: size, fontStretch: k + '%' }}
    >
      {lines.map((x, i) => (
        <span key={i}>{poster ? shout(x) : x}</span>
      ))}
    </span>
  );
}
/** A name on the strip under the pictures. Whoever is the best of a lane today has the sign of it there: beside the name, or over it where the letters stay bigger that way. */
export function Called({ id, w, h, poster }: { id: string; w: number; h: number; poster?: boolean }) {
  const type = useType(),
    t = player(id).name,
    has = lanesOf(id).length > 0,
    beside = Math.round(Math.min(20, h * 0.48)),
    over = Math.round(Math.min(15, h * 0.38)),
    up = useMemo(() => {
      if (!has || nameIn(t, w, h, poster).lines.length > 1) return false;
      const next = nameIn(t, w - beside - 5, h, poster);
      return next.lines.length > 1 || nameIn(t, w, h, poster, true).size > next.size * 1.08;
    }, [has, t, w, h, poster, type]);
  if (!has)
    return (
      <Name w={w} h={h} poster={poster}>
        {t}
      </Name>
    );
  return (
    <span className={cx('ft-dom', up && 'over')}>
      <DomMark size={up ? over : beside} />
      <Name w={up ? w : w - beside - 5} h={h} poster={poster} flat={up}>
        {t}
      </Name>
    </span>
  );
}
/** A strip of bright torn paper with one line of letters on it. x, y, w, h = the paper. */
/** How wide a line is at its widest letters. */
const widest = (t: string, size: number) => {
  let a = 0,
    b = 6000;
  for (let i = 0; i < 18; i++) {
    const m = (a + b) / 2;
    if (fit(document, t, m, size, 150, 150).size < size * 0.999) a = m;
    else b = m;
  }
  return b;
};
export function Pasted({
  children,
  x,
  y,
  w: room,
  h,
  tone = 'paper',
  seed = 3,
  tilt = 0,
  className,
  fill = 0.66,
  style,
  node,
  hug,
  sign = 0,
}: {
  children?: string /** the sign of a dominator before the words, this big */;
  sign?: number;
  x: number;
  y: number;
  w: number /** as long as the words, `w` at most */;
  hug?: boolean;
  h: number;
  tone?: Side | 'paper' | 'ink' | 'gold';
  seed?: number;
  tilt?: number;
  className?: string;
  fill?: number;
  style?: CSSProperties;
  node?: ReactNode;
}) {
  const type = useType(),
    pad = Math.max(10, Math.min(h * 0.3, room * 0.035)),
    lp = Math.max(0, -x) + pad,
    si = sign ? sign + Math.round(h * 0.2) : 0,
    w = useMemo(
      () =>
        hug && children ? Math.min(room, widest(children, (h * fill) / 0.74) + lp + si + pad * 1.6) : room,
      [hug, children, room, h, fill, lp, si, pad, type],
    ),
    W = w + 52,
    H = h + 48;
  return (
    <div
      className={cx('ft-pasted', tone, className)}
      style={{
        ...style,
        left: x - 26,
        top: y - 24,
        width: W,
        height: H,
        rotate: tilt ? tilt + 'deg' : undefined,
      }}
    >
      <Bake
        w={W}
        h={H}
        on={[tone, seed, W]}
        draw={(g) => {
          if (tone === 'gold') {
            strip(g, 'red', W, H, seed);
            g.save();
            g.globalCompositeOperation = 'source-atop';
            g.globalAlpha = 0.5;
            const l = g.createLinearGradient(0, 0, W, 0);
            [
              ['#c98a10', 0],
              ['#ffe98a', 0.3],
              ['#ffc629', 0.55],
              ['#fff0a8', 0.75],
              ['#d99a16', 1],
            ].forEach(([c, a]) => l.addColorStop(a as number, c as string));
            g.fillStyle = l;
            g.fillRect(0, 26, W, H - 52);
            g.restore();
          } else strip(g, tone, W, H, seed);
        }}
      />
      <div className="ft-pasted-in" style={{ left: 26 + lp, top: 24, width: w - lp - pad, height: h }}>
        {sign > 0 && <DomMark size={sign} style={{ marginRight: si - sign }} />}
        {children ? (
          <Fit w={w - lp - pad - si} size={(h * fill) / 0.74}>
            {children}
          </Fit>
        ) : null}
        {node}
      </div>
    </div>
  );
}

/** "AS BRIAR": says as whom somebody stands there. As long as the words need, never longer than `max`. When only the champion
 *  changes, it is pasted on anew: from its own end, so that no letter ever leaves the screen. It comes with the picture, never before it. */
export function As({
  who,
  as: look,
  full,
  x,
  y,
  h,
  max,
  right,
  tone = 'ink',
  seed = 3,
  tilt = 0,
  fill = 0.58,
}: {
  who: string;
  as: Guise | Champ /** with the record */;
  full?: boolean;
  x: number;
  y: number;
  h: number;
  max: number /** x is its right end */;
  right?: boolean;
  tone?: Side | 'paper' | 'ink' | 'gold';
  seed?: number;
  tilt?: number;
  fill?: number;
}) {
  const ref = useRef<HTMLDivElement>(null),
    was = useRef(''),
    as = 'champ' in look ? look : null,
    champ = as?.champ ?? (look as Champ),
    there = usePictures([artFile(champ.key)]),
    text = shout(full && as?.games ? `${asOf(champ)}   ${recordOf(as)}` : asOf(champ)),
    w = Math.min(max, text.length * ((h * fill) / 0.74) * 0.6 + h * 0.8),
    left = right ? x - w : x;
  useLayoutEffect(() => {
    const same = was.current === who;
    was.current = who;
    if (there && same && !calm())
      ref.current?.animate(
        [
          {
            transform: `translateY(-18px) scale(${Math.min(1.5, Math.max(1.04, (max + 12) / w))}) rotate(${right ? 2.5 : -2.5}deg)`,
            opacity: 0,
          },
          { opacity: 1, offset: 0.4 },
          { transform: 'scale(.985) rotate(.3deg)', offset: 0.72 },
          { transform: 'none' },
        ],
        { duration: 300, easing: 'cubic-bezier(.2,.85,.3,1.12)' },
      );
  }, [who, champ.key, there]);
  return (
    <div
      ref={ref}
      className="ft-as"
      style={{
        visibility: there ? undefined : 'hidden',
        transformOrigin: `${right ? x - 8 : Math.max(8, left)}px ${y + h / 2}px`,
      }}
    >
      <Pasted x={left} y={y} w={w} h={h} tone={tone} seed={seed} tilt={tilt} fill={fill}>
        {text}
      </Pasted>
    </div>
  );
}

/* ------------------------------------------------------------------ small things */

/** The size of the stage: what is left between the black bar and the replay strip. */
export function useStage<T extends HTMLElement>() {
  const ref = useRef<T>(null),
    [box, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const go = () => {
      const w = e.clientWidth,
        h = e.clientHeight;
      set((b) => (b.w === w && b.h === h ? b : { w, h }));
    };
    go();
    const o = new ResizeObserver(go);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, box] as const;
}
/** Tells when all of these pictures are in. */
export function usePictures(files: string[]) {
  const key = files.join(),
    [n, up] = useState(0);
  useLayoutEffect(() => {
    let live = true;
    const miss = files.filter((f) => !ready(f));
    if (miss.length) Promise.allSettled(miss.map(picture)).then(() => live && up((x) => x + 1));
    return () => {
      live = false;
    };
  }, [key]);
  return useMemo(() => files.every((f) => ready(f)), [key, n]);
}
/** Starts once, when it is scrolled to: things arrive when somebody is there to see it. */
export function useSeen<T extends HTMLElement>(margin = '-18% 0px') {
  const ref = useRef<T>(null),
    [seen, set] = useState(() => calm());
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e || seen) return;
    const o = new IntersectionObserver(
      (x) => {
        if (x.some((y) => y.isIntersecting)) {
          set(true);
          o.disconnect();
        }
      },
      { rootMargin: margin },
    );
    o.observe(e);
    return () => o.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/* ------------------------------------------------------------------ paper you can write on, rows of people, sections */

/** A sheet of paper torn on all four sides, as big as what is on it. */
export function Leaf({
  children,
  seed = 5,
  tone = 'paper',
  className,
  style,
  tilt = 0,
}: {
  children: ReactNode;
  seed?: number;
  tone?: 'paper' | 'gold' | 'ink' | Side;
  className?: string;
  style?: CSSProperties;
  tilt?: number;
}) {
  const [ref, { w, h }] = useStage<HTMLDivElement>(),
    a = 24;
  return (
    <div
      ref={ref}
      className={cx('ft-leaf', tone, className)}
      style={{ ...style, rotate: tilt ? tilt + 'deg' : undefined }}
    >
      {w > 0 && (
        <Bake
          w={w + a * 2}
          h={h + a * 2}
          style={{ left: -a, top: -a }}
          on={[tone, seed]}
          draw={(g) => {
            const box = (o: number, s: number): Pt[] =>
                tear(
                  [
                    [a - o, a - o],
                    [a + w + o, a - o],
                    [a + w + o, a + h + o],
                    [a - o, a + h + o],
                    [a - o, a - o],
                  ],
                  s,
                  0.45,
                ),
              d = g.getTransform().a;
            g.save();
            g.shadowColor = 'rgba(0,0,0,.45)';
            g.shadowBlur = 12 * d;
            g.shadowOffsetY = 7 * d;
            g.fillStyle = '#fff';
            g.beginPath();
            trace(g, box(4, seed));
            g.fill();
            g.restore();
            g.save();
            g.beginPath();
            trace(g, box(0, seed + 50));
            g.clip();
            const l = g.createLinearGradient(0, 0, w, h),
              c = {
                paper: ['#fffdf6', '#f7f0df'],
                gold: ['#ffe27a', '#ffc21f'],
                ink: ['#1a1517', '#0d0b0c'],
                blue: ['#5ff0ff', '#19d3ff'],
                red: ['#ffe34f', '#ffc21a'],
              }[tone];
            l.addColorStop(0, c[0]!);
            l.addColorStop(1, c[1]!);
            g.fillStyle = l;
            g.fillRect(0, 0, w + a * 2, h + a * 2);
            paper(g, w + a * 2, h + a * 2, 0.6);
            if (tone !== 'ink') specks(g, w + a * 2, h + a * 2, 0.12);
            g.restore();
          }}
        />
      )}
      <div className="ft-leaf-in">{children}</div>
    </div>
  );
}
/** Lines of poster letters, each as wide as the sheet. [text, font size at most, class] */
export const Stack = ({
  w,
  lines,
  gap,
  className,
}: {
  w: number;
  lines: [string, number, string?][];
  gap?: number;
  className?: string;
}) => (
  <div className={cx('ft-stack', className)} style={{ width: w, rowGap: gap }}>
    {lines.map(([t, s, c], i) => (
      <Fit key={i} w={w} size={s} className={c}>
        {t}
      </Fit>
    ))}
  </div>
);

/** The look of one piece of paper across the page. */
export interface Look {
  side: Side;
  stops: [number, string][];
  sun?: [number, number];
  n?: number;
  dots?: [number, number] | null;
  ink?: string;
  wear?: number;
  fold?: number;
}
export const INK: Look = {
  side: 'red',
  stops: [
    [0, '#1d1718'],
    [1, '#0d0b0c'],
  ],
  dots: [0.35, 1.3],
  ink: '#3d2a06',
  wear: 0.16,
  n: 32,
};
export const CREAM: Look = {
  side: 'red',
  stops: [
    [0, '#fff6d8'],
    [1, '#ffe9a8'],
  ],
  dots: [0.3, 1.6],
  ink: '#f3b52c',
  wear: 0.2,
  n: 30,
};
export const BRIGHT: Record<Side, Look> = {
  red: {
    side: 'red',
    stops: [
      [0, '#ffd21a'],
      [0.28, '#ff9d17'],
      [0.62, '#ff4a1c'],
      [1, '#c8002b'],
    ],
    ink: '#8c0022',
    fold: 0.4,
    n: 30,
    dots: [0.5, 1.25],
  },
  blue: {
    side: 'blue',
    stops: [
      [0, '#19e3ff'],
      [0.3, '#19a6ff'],
      [0.64, '#1660ff'],
      [1, '#1519a8'],
    ],
    ink: '#0a0f86',
    fold: 0.4,
    n: 30,
    dots: [0.5, 1.25],
  },
};
/** A band across the whole page, torn along its upper edge, lying over the one before it. */
export function Band({
  W,
  h,
  seed,
  look,
  children,
  className,
  tilt = 10,
}: {
  W: number;
  h: number;
  seed: number;
  look: Look;
  children: ReactNode;
  className?: string;
  tilt?: number;
}) {
  const up = 46,
    top = (o: number, s: number): Pt[] =>
      tear(
        [
          [-14, up - 14 + tilt - o],
          [W * 0.37, up - 14 - o],
          [W * 0.7, up - 12 + tilt * 0.4 - o],
          [W + 14, up - 14 - tilt - o],
        ],
        s,
        0.8,
      );
  return (
    <section className={cx('ft-band', className)} style={{ height: h }}>
      {W > 0 && h > 0 && (
        <Bake
          w={W}
          h={h + up}
          style={{ top: -up }}
          on={[seed, look]}
          draw={(g) => {
            const end: Pt[] = [
              [W + 14, h + up + 9],
              [-14, h + up + 9],
            ];
            printed(g, look.side, W, h + up, {
              shape: [...top(0, seed), ...end],
              core: [...top(8, seed + 60), ...end],
              stops: look.stops,
              sun: look.sun ? [look.sun[0] * W, up + look.sun[1] * h] : undefined,
              n: look.n,
              dots: look.dots,
              ink: look.ink,
              wear: look.wear,
              fold: look.fold,
              step: W < 760 ? 7 : 11,
            });
          }}
        />
      )}
      {children}
    </section>
  );
}

export interface Cell {
  id: string;
  n: number;
  x: number;
  y: number;
  w: number;
  h: number;
  name: number;
}
export interface Row {
  x: number;
  y: number;
  w: number;
  h: number;
  name: number;
  cells: Cell[] /** the names in reading letters */;
  plain?: boolean;
}
/** People shoulder to shoulder, their names on one strip of paper under them. `one`: they hang there as in their last round against that person. The faces from before stay up until all the new ones are here. */
export function Men({
  row,
  i = 0,
  tall = false,
  mark,
  one = null,
}: {
  row: Row;
  i?: number;
  tall?: boolean;
  mark?: string | null;
  one?: string | null;
}) {
  const zoom = tall ? 1.14 : 1,
    light = useMemo(() => [...new Set(row.cells.map((c) => lightFile(faceTo(c.id, one))))], [row, one]),
    here = usePictures(light),
    sharp = usePictures(
      here ? [...new Set(row.cells.map((c) => bustFile(faceTo(c.id, one), c.w, c.h, zoom)))] : light,
    ),
    mx = 30,
    my = 30,
    w = row.w + mx * 2,
    h = row.h + my + 4;
  const up = useRef<{ row: Row; one: string | null } | null>(null);
  if (here) up.current = { row, one };
  const ok = up.current?.row === row,
    to = ok ? up.current!.one : one;
  return (
    <div
      className="ft-row slam"
      style={
        {
          left: row.x,
          top: row.y,
          width: row.w,
          height: row.h + row.name,
          '--d': `${0.05 + i * 0.055}s`,
          '--spin': `${i % 2 ? 1.4 : -1.4}deg`,
        } as CSSProperties
      }
    >
      {ok && (
        <Bake
          className="slam"
          w={w}
          h={h}
          style={{ left: -mx, top: -my }}
          on={[row, to, here && sharp]}
          draw={(g) => {
            const d = g.getTransform().a;
            row.cells.forEach((c) =>
              putBust(
                g,
                bust(faceTo(c.id, to), 'blue', c.w, c.h, d, '#fff', tall ? 1.8 : 2.4, zoom),
                mx + c.x - row.x,
                my,
                c.w,
                c.h,
              ),
            );
          }}
        />
      )}
      {row.name > 0 && (
        <>
          <Bake
            w={row.w + 40}
            h={row.name + 48}
            style={{ left: -20, top: row.h - 24 }}
            on={[row]}
            draw={(g) => strip(g, 'paper', row.w + 40, row.name + 48, 60 + i * 5)}
          />
          {row.cells.map((c) => (
            <span
              key={c.id}
              className={cx('ft-name', c.id === mark && 'gold')}
              style={{ left: c.x - row.x + 3, top: row.h + 1, width: c.w - 6, height: row.name - 2 }}
            >
              <Called id={c.id} w={c.w - 12} h={row.name - 2} poster={!row.plain} />
            </span>
          ))}
        </>
      )}
    </div>
  );
}
/** The same for any list of people: everybody gets the same room, at most `cw` wide. */
export const rowOf = (ids: string[], w: number, cw: number, ask = 0.84, name = 24): Row => {
  const c = Math.min(cw, w / ids.length),
    h = c * ask;
  return {
    x: 0,
    y: 0,
    w: c * ids.length,
    h,
    name,
    cells: ids.map((id, i) => ({ id, n: i, x: i * c, y: 0, w: c, h, name })),
  };
};

/** On a staredown: somebody whose champion nobody cut out is there as a pasted photograph. Same places as the kit's FaceOff. */
export function Photos({
  blue,
  red,
  w,
  h,
  tall,
}: {
  blue: string;
  red: string;
  w: number;
  h: number;
  tall: boolean;
}) {
  if (META[blue] && META[red]) return null;
  const s = tall ? Math.min(w * 0.4, h * 0.23) : Math.min(h * 0.46, w * 0.26),
    at: Record<Side, Pt> = tall
      ? { blue: [w * 0.36, h * 0.2], red: [w * 0.64, h * 0.68] }
      : { blue: [w * 0.25, h * 0.37], red: [w * 0.74, h * 0.37] };
  return (
    <Bake
      className="fill"
      w={w}
      h={h}
      need={[blue, red].filter((x) => !META[x]).map(faceFile)}
      on={[blue, red]}
      draw={(g) => {
        if (!META[blue]) snapshot(g, blue, ...at.blue, s, -3, s * 0.05);
        if (!META[red]) snapshot(g, red, ...at.red, s, 2.5, s * 0.05);
      }}
    />
  );
}
/** Points on two pieces of paper, blue for the first, yellow for the second. `from`: the round the two in the picture are from. */
export const Points = ({
  a,
  b,
  size,
  note,
  from,
  className,
  style,
}: {
  a: number;
  b: number;
  size: number;
  note?: string;
  from?: string;
  className?: string;
  style?: CSSProperties;
}) => (
  <div className={cx('ft-score', className)} style={style}>
    <span
      className="blue"
      style={{ width: Math.max(size, size * 0.62 * String(a).length), height: size, fontSize: size * 0.86 }}
    >
      {a}
    </span>
    <span
      className="red"
      style={{ width: Math.max(size, size * 0.62 * String(b).length), height: size, fontSize: size * 0.86 }}
    >
      {b}
    </span>
    {(note || from) && (
      <em>
        {note}
        {from && <i>{from}</i>}
      </em>
    )}
  </div>
);
