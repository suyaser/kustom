// The bracket of a tournament, painted on the wall like for a boxing evening. One life: the two halves of the draw come from the
// left and the right and meet in the middle, under the paper cup. Two lives: the upper bracket hangs over the lower one, and
// both run into the final on the right. Every match is a pasted poster, the lines between them are painted on the plaster. On a phone
// it is one round at a time. The places are worked out before anything is painted, so a winner can walk from bill to bill.
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { cupPlan } from '../../../packages/core/src/duel/cup-plan';
import type { CupMatch, CupView, DuelBoard, DuelSide, DuelView } from '../data/duel';
import { calm, list, Name, useType } from '../pages/fighters-kit';
import { wear, WEARS } from '../pages/tonight-press';
import { Face } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { bench, cx, rnd, type Side, torn, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, type G, paper, sheet, specks, trace } from '../ui/paint';
import { put } from './callout';
import { CupArt } from './cup-kit';
import { decidedSay, needsYes, roundIn, waitsFor } from './cup-words';
import { champOf, Left } from './kit';
import { grey } from './wall';
import { BY, called, duelAt, other } from './words';
import './cup-bracket.css';

type Pt = [number, number];
const PAPER = '#fffdf6',
  GOLD = '#ffc629',
  SIDES: readonly DuelSide[] = ['a', 'b'],
  /** Blue is the first of the two, red the second, like on every duel. */
  CORNER: Record<DuelSide, Side> = { a: 'blue', b: 'red' };

/* ------------------------------------------------------------------ where everything hangs */

/** `face`: a poster with two halves. `rows`: two strips one over the other, where it is narrow. `free`: went through without a game. */
type Kind = 'face' | 'rows' | 'free';
interface Hung {
  match: CupMatch;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A painted line from a match to the one its winner comes to. */
interface Wire {
  from: number;
  to: number;
  pts: Pt[];
}
interface Hanging {
  w: number;
  h: number;
  spots: Hung[];
  wires: Wire[];
  /** Words painted over a half. */
  heads: { text: string; y: number }[];
  /** The box of the paper cup. */
  cup: { x: number; y: number; size: number };
  line: number;
}

/** Under every picture: how it stands, in two lines where it is narrow. Always the same, so that nothing jumps when a match is decided. */
export const footOf = (w: number): number => (w < 320 ? 56 : 42);
const FREE = 50,
  ROW = 38;

interface Node extends Omit<Hung, 'match'> {
  no: number;
  match: CupMatch | undefined;
  kids: Node[];
  depth: number;
}
const mid = (n: Node): number => n.y + n.h / 2;
const flat = (n: Node): Node[] => [n, ...n.kids.flatMap(flat)];
const down = (n: Node, by: number): void => {
  for (const one of flat(n)) one.y += by;
};
/** Those that come first hang one under the other, everybody else between the two they come from. Gives the lower end. */
function hang(n: Node, top: number, gap: number): number {
  const kids = n.kids.filter((kid) => flat(kid).some((one) => one.h > 0));
  if (!kids.length) {
    n.y = top;
    return top + n.h;
  }
  let y = top;
  kids.forEach((kid, i) => {
    y = hang(kid, y + (i ? gap : 0), gap);
  });
  // whoever hangs half under the two they come from needs room between them, and air above and below
  const [one, two] = kids;
  if (one && two && n.h && n.x < one.x + one.w && one.x < n.x + n.w) {
    const lack = n.h + 74 - (two.y - one.y - one.h);
    if (lack > 0) {
      down(two, lack);
      y += lack;
    }
  }
  n.y = kids.reduce((sum, kid) => sum + mid(kid), 0) / kids.length - n.h / 2;
  const short = top - n.y;
  if (short > 0) {
    down(n, short);
    y += short;
  }
  return Math.max(y, n.y + n.h);
}
/** With the smallest gap, or as much more as the room gives. */
function spread(n: Node, room: number, least: number): number {
  const leaves = flat(n).filter((x) => x.h > 0 && !x.kids.some((kid) => kid.h > 0)).length,
    need = hang(n, 0, least);
  return need < room && leaves > 1 ? hang(n, 0, least + (room - need) / (leaves - 1)) : need;
}

const planOf = (cup: CupView) => cupPlan(cup.players.length, cup.rules.lives);
/** Everything a match comes from by winning. */
function treeOf(cup: CupView, no: number, depth: number): Node | null {
  const spot = planOf(cup).find((one) => one.no === no);
  if (!spot) return null;
  return {
    no,
    match: cup.matches.find((one) => one.no === no),
    kids: SIDES.flatMap((side) => {
      const from = spot[side];
      return 'won' in from ? (treeOf(cup, from.won, depth + 1) ?? []) : [];
    }),
    depth,
    kind: 'face',
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}
/** The final, also when nobody was left to play it. */
export function finalOf(cup: CupView): CupMatch {
  const last = planOf(cup).at(-1),
    match = cup.matches.find((one) => one.no === last?.no);
  return (
    match ?? {
      ...(last ?? { no: 0, part: 'final', round: 0, spot: 0, a: { seed: 1 }, b: { seed: 2 } }),
      name: 'Final',
      who: { a: null, b: null },
      empty: { a: true, b: true },
      duel: null,
      score: { a: 0, b: 0 },
      won: null,
      how: 'nobody',
      at: null,
      puts: false,
    }
  );
}
const spotsOf = (nodes: Node[]): Hung[] =>
  nodes.flatMap(({ match, kind, x, y, w, h }) => (match && h > 0 ? [{ match, kind, x, y, w, h }] : []));

/** How many columns a half has: 4 people one, 8 two, 16 three, 32 four. */
const deep = (players: number): number => Math.max(1, Math.ceil(Math.log2(players)) - 1);
/** Every column from the outside towards the middle: where it begins and how wide it is, in parts of the whole. */
const COLUMNS: Record<number, Pt[]> = {
  1: [[0.014, 0.28]],
  2: [
    [0.004, 0.194],
    [0.136, 0.21],
  ],
  3: [
    [0.004, 0.133],
    [0.163, 0.139],
    [0.217, 0.153],
  ],
  4: [
    [0, 0.0985],
    [0.1115, 0.0985],
    [0.2235, 0.108],
    [0.263, 0.122],
  ],
};
const FINAL: Record<number, number> = { 1: 0.3, 2: 0.268, 3: 0.236, 4: 0.216 },
  /** Narrower than the first and nobody can read a name any more: then the wall is as wide as the second, and moved sideways. */
  LEAST: Record<number, Pt> = { 1: [700, 700], 2: [930, 960], 3: [1130, 1320], 4: [1290, 1330] };

function shape(n: Node, w: number, ratio: number, rows: boolean): void {
  const free = n.match?.how === 'free';
  n.w = w;
  n.kind = free ? 'free' : rows ? 'rows' : 'face';
  // nobody can ever come to a match that is not on the list
  n.h = !n.match ? 0 : free ? FREE : rows ? ROW * 2 + 32 : Math.round(w * ratio) + footOf(w);
}
/** Where what can be seen of a bill ends: nothing stands yet under one that has not begun. */
const endOf = ({ match, kind, y, w, h }: Node): number =>
  y + h - (match?.how === null && match.duel === null ? (kind === 'rows' ? 32 : footOf(w)) : 0);
/** From a match to the one next to it: through the gap between the two, or over it where it hangs half under it. */
function between(n: Node, kid: Node, line: number): Wire[] {
  if (!kid.h || !n.h) return [];
  const right = kid.x + kid.w / 2 < n.x + n.w / 2,
    dir = right ? 1 : -1,
    out = right ? kid.x + kid.w : kid.x,
    into = right ? n.x : n.x + n.w,
    y = mid(kid),
    up = y < mid(n) - 2,
    low = y > mid(n) + 2,
    room = (into - out) * dir,
    to = mid(n) + (up ? -line : low ? line : 0) * 1.4;
  if (room >= 8)
    return [
      {
        from: kid.no,
        to: n.no,
        pts:
          up || low
            ? [
                [out - 4 * dir, y],
                [out + (room / 2) * dir, y],
                [out + (room / 2) * dir, to],
                [into + 4 * dir, to],
              ]
            : [
                [out - 4 * dir, y],
                [into + 4 * dir, y],
              ],
      },
    ];
  const x = out + Math.max(26, (n.x + n.w / 2 - out) * dir) * dir;
  return [
    {
      from: kid.no,
      to: n.no,
      pts: [
        [out - 4 * dir, y],
        [x, y],
        [x, up ? n.y + 6 : endOf(n) - 6],
      ],
    },
  ];
}

function oneLife(cup: CupView, room: number, tall: number): Hanging {
  const d = deep(cup.players.length),
    [least, wide] = LEAST[d] ?? [0, 0],
    W = room < least ? wide : room,
    cols = COLUMNS[d] ?? [],
    last = finalOf(cup),
    [outer, next] = [cols[0]?.[1] ?? 0, cols[1]?.[1] ?? 0],
    // the pictures are as high as the window lets them be, and never flatter than half their width
    ask =
      d === 1
        ? 0.66
        : d === 2
          ? (tall - 52 - 3 * 56) / ((2 * outer + next) * W)
          : (tall - 40 - 4 * 56) / (4 * outer * W),
    ratio = Math.min(0.7, Math.max(0.5, ask)),
    halves = SIDES.map((side) => {
      const from = last[side];
      return 'won' in from ? treeOf(cup, from.won, 1) : null;
    });
  halves.forEach((half, i) => {
    for (const n of half ? flat(half) : []) {
      const [x, w] = cols[d - n.depth] ?? [0, 0.1];
      shape(n, Math.round(w * W), ratio, d === 4);
      n.x = Math.round(i ? W - (x + w) * W : x * W);
    }
  });
  const highs = halves.map((half) => (half ? spread(half, tall, d === 4 ? 10 : 13) : 0)),
    H = Math.round(Math.max(tall, ...highs));
  halves.forEach((half, i) => {
    if (half) down(half, (H - (highs[i] ?? 0)) / 2);
  });
  const fw = Math.round((FINAL[d] ?? 0.25) * W),
    fh = Math.round(fw * Math.min(0.62, ratio + 0.05)) + 54,
    fy = Math.round(Math.min(H - fh, H / 2 + 34)),
    fx = Math.round((W - fw) / 2),
    [ix, iw] = cols[d - 1] ?? [0, 0],
    size = Math.round(Math.min(500, (W * (1 - 2 * (ix + iw)) - 24) / 0.71, (fy + 130) / 0.8)),
    line = d === 4 ? 5 : d === 3 ? 6 : 8,
    nodes = halves.flatMap((half) => (half ? flat(half) : [])),
    wires = nodes.flatMap((n) => n.kids.flatMap((kid) => between(n, kid, line)));
  // both halves run into the final from below, so that nothing crosses the cup
  halves.forEach((half, i) => {
    if (!half?.h) return;
    const off = Math.min(46, half.w * 0.22),
      x = i ? half.x + off : half.x + half.w - off,
      y = fy + fh * 0.46,
      end: Pt = [i ? fx + fw - 4 : fx + 4, y];
    wires.push({
      from: half.no,
      to: last.no,
      pts:
        half.y + half.h + 14 < y
          ? [[x, endOf(half) - 6], [x, y], end]
          : [[i ? half.x + 4 : half.x + half.w - 4, y], end],
    });
  });
  return {
    w: W,
    h: H,
    line,
    wires,
    heads: [],
    spots: [...spotsOf(nodes), { match: last, kind: 'face', x: fx, y: fy, w: fw, h: fh }],
    cup: { x: Math.round(W / 2 - size * 0.485), y: Math.round(fy + 3 - size * 0.892), size },
  };
}

/** Room for the words over each half. */
const HEAD = 66;
function twoLives(cup: CupView, room: number): Hanging {
  const plan = planOf(cup),
    many = (part: 'up' | 'down') => 1 + Math.max(...plan.filter((s) => s.part === part).map((s) => s.round)),
    [ups, downs] = [many('up'), many('down')],
    gap = 34,
    fw = Math.round(Math.min(400, Math.max(276, room * 0.235))),
    W = Math.max(room, downs * (138 + gap) + fw + 40),
    free = W - fw - 34,
    last = finalOf(cup),
    line = downs > 6 ? 5 : 6;
  const half = (part: 'up' | 'down', count: number, top: number) => {
    const from = part === 'up' ? last.a : last.b,
      root = 'won' in from ? treeOf(cup, from.won, 1) : null,
      pitch = free / count,
      w = Math.round(Math.min(252, pitch - gap)),
      rows = w < 168 || plan.filter((s) => s.part === part && s.round === 0).length > 4;
    if (!root) return { root, end: top };
    for (const n of flat(root)) {
      const at = plan.find((s) => s.no === n.no)?.round ?? 0;
      shape(n, rows ? Math.min(w, 220) : w, 0.5, rows);
      n.x = Math.round(at * pitch);
    }
    const high = hang(root, 0, rows ? 12 : 20);
    down(root, top + HEAD);
    return { root, end: top + HEAD + high };
  };
  const upper = half('up', ups, 0),
    lower = half('down', downs, upper.end + 36),
    roots = [upper.root, lower.root],
    nodes = roots.flatMap((root) => (root ? flat(root) : [])),
    fh = Math.round(fw * 0.6) + 54,
    H = Math.round(Math.max(lower.end, 660)),
    size = Math.round(Math.min(450, fw * 1.2)),
    fx = W - fw,
    between2 = roots.reduce((sum, root) => sum + (root ? mid(root) / 2 : 0), 0),
    fy = Math.round(Math.min(H - fh, Math.max(between2 - fh * 0.3, size * 0.8 - 40))),
    x = free + 10,
    wires = nodes.flatMap((n) => n.kids.flatMap((kid) => between(n, kid, line)));
  roots.forEach((root, i) => {
    if (!root?.h) return;
    const y = fy + fh * (i ? 0.58 : 0.34);
    wires.push({
      from: root.no,
      to: last.no,
      pts: [
        [root.x + root.w - 4, mid(root)],
        [x, mid(root)],
        [x, y],
        [fx + 4, y],
      ],
    });
  });
  return {
    w: W,
    h: H,
    line,
    wires,
    // over a bracket that is played nobody is still in it
    heads: [
      { text: `Upper bracket${cup.step === 'on' ? ': nobody beat them yet' : ''}`, y: 0 },
      {
        text: `Lower bracket${cup.step === 'on' ? ': one more loss and they are out' : ''}`,
        y: upper.end + 36,
      },
    ],
    spots: [...spotsOf(nodes), { match: last, kind: 'face', x: fx, y: fy, w: fw, h: fh }],
    cup: {
      x: Math.round(fx + fw / 2 - size * 0.485),
      y: Math.round(fy + 3 - size * 0.892),
      size,
    },
  };
}

/* ------------------------------------------------------------------ rounds, ways, words */

interface Round {
  key: string;
  matches: CupMatch[];
}
/** The columns of the bracket in the order they are played, for a screen that shows one at a time. */
function roundsOf(cup: CupView): Round[] {
  const out: Round[] = [];
  for (const match of [...cup.matches].sort((x, y) => x.no - y.no)) {
    const key = `${match.part}${match.round}`,
      last = out.find((round) => round.key === key);
    if (last) last.matches.push(match);
    else out.push({ key, matches: [match] });
  }
  if (!out.some((round) => round.key.startsWith('final')))
    out.push({ key: 'final0', matches: [finalOf(cup)] });
  return out;
}
/** Where the winner of a match goes. */
function nextOf(cup: CupView, no: number): CupMatch | null {
  for (const match of [...cup.matches, finalOf(cup)])
    for (const side of SIDES) {
      const from = match[side];
      if ('won' in from && from.won === no) return match;
    }
  return null;
}
export const isIn = (match: CupMatch, who: string | null): boolean =>
  who !== null && (match.who.a === who || match.who.b === who);
const sideIn = (match: CupMatch, who: string | null): DuelSide | null =>
  who === null ? null : match.who.a === who ? 'a' : match.who.b === who ? 'b' : null;

/** Somebody's way through the bracket: their matches, the lines they went along, and the ones that are still ahead of them. */
export function wayOf(cup: CupView, who: string | null): { matches: Set<number>; lines: Set<number> } {
  const matches = new Set<number>(),
    lines = new Set<number>();
  if (who === null) return { matches, lines };
  let last: CupMatch | null = null;
  for (const match of [...cup.matches].sort((x, y) => x.no - y.no)) {
    if (!isIn(match, who)) continue;
    matches.add(match.no);
    if (match.how === null || (match.won && match.who[match.won] === who)) lines.add(match.no);
    last = match;
  }
  const alive = cup.step === 'on' && cup.players.some((one) => one.who === who && one.lives > 0);
  if (alive && last?.how === null)
    for (let next = nextOf(cup, last.no); next; next = nextOf(cup, next.no)) lines.add(next.no);
  return { matches, lines };
}
/** The same as words: whom they beat, and what they do now. */
export function waySay(board: DuelBoard, cup: CupView, who: string, bare = false): string {
  const name = called(board, who),
    mine = [...cup.matches].sort((x, y) => x.no - y.no).filter((match) => isIn(match, who)),
    foe = (match: CupMatch) => match.who[other(sideIn(match, who) ?? 'a')],
    beat = mine.flatMap((match) => {
      const them = foe(match);
      return match.won && match.who[match.won] === who && match.how !== 'free' && them
        ? called(board, them)
        : [];
    }),
    lost = mine.flatMap((match) => {
      const them = foe(match);
      return match.how !== null && match.won !== sideIn(match, who) && them
        ? `Lost to ${called(board, them)} in ${roundIn(match.name)}.`
        : [];
    }),
    on = mine.find((match) => match.how === null),
    them = on ? foe(on) : null,
    rest =
      cup.won === who
        ? bare
          ? ''
          : 'Won the cup.'
        : on && cup.step === 'on'
          ? them
            ? `Plays ${called(board, them)} in ${roundIn(on.name)}.`
            : `In ${roundIn(on.name)}, against ${waitsFor(board, cup, on, other(sideIn(on, who) ?? 'a'))}.`
          : '',
    past = beat.length ? `${name} beat ${list([...new Set(beat)])}.` : `${name} has not won a match yet.`;
  if (!mine.length) return `${name} is not in the bracket.`;
  return [past, ...lost, rest].filter(Boolean).join(' ');
}

/** "Round 2": which bracket it is stands over it. */
const labelOf = ({ name }: CupMatch): string => name.replace(/^(Upper|Lower) bracket, r/, 'R');
const cap = (s: string): string => s.slice(0, 1).toUpperCase() + s.slice(1);
const viewIn = (board: DuelBoard, match: CupMatch): DuelView | undefined =>
  match.duel === null ? undefined : board.duels[match.duel];
/** How it stands, as short as it can be said. */
function stands(board: DuelBoard, cup: CupView, match: CupMatch, narrow = false): string {
  const view = viewIn(board, match);
  switch (match.how) {
    case 'played': {
      const [x, y] = [Math.max(match.score.a, match.score.b), Math.min(match.score.a, match.score.b)],
        way = view?.games.at(-1)?.way;
      // the numbers stand on the tear
      return x > 1 ? (narrow ? `Won ${x}:${y}` : '') : way ? cap(BY[way]) : 'Decided';
    }
    case 'free':
      return 'Through without a game';
    case 'late':
      return 'The other one never locked';
    case 'left':
      return 'The other one gave up';
    case 'host':
      return match.won ? 'A host decided it' : 'A host put both out';
    case 'nobody':
      return 'Neither went through';
  }
  if (cup.step === 'off') return 'Called off';
  if (!view) return match.who.a && match.who.b ? 'About to begin' : '';
  switch (view.step) {
    case 'pick':
      return view.locked.a === view.locked.b
        ? 'Both have to lock'
        : `${called(board, view.locked.a ? view.b : view.a)} has to lock`;
    case 'play':
      return 'They play right now';
    case 'said':
      return needsYes(view) ? 'Waits for a yes' : 'Just decided';
    case 'split':
      return 'They do not agree';
    case 'host':
      return 'A host has to decide';
    default:
      return '';
  }
}
/** What a button that leads to my match says. */
export function whatNow(view: DuelView | undefined, narrow = false): string {
  const can = (x: string) => (view?.does as string[] | undefined)?.includes(x) ?? false;
  if (can('answer')) return 'Answer';
  if (can('say')) return 'Say who won';
  if (can('lock')) return narrow ? 'Lock now' : 'Lock your champion';
  if (can('again') || can('ask')) return 'Settle it';
  return 'See the duel';
}
/** The whole of it in one sentence, for whoever does not see the bracket. */
export function matchSay(board: DuelBoard, cup: CupView, match: CupMatch): string {
  if (match.how !== null) return decidedSay(board, match);
  const [a, b] = SIDES.map((side) => {
    const who = match.who[side];
    return who === null ? waitsFor(board, cup, match, side) : called(board, who);
  });
  const say = stands(board, cup, match);
  return `${cap(a ?? '')} against ${b}.${say ? ` ${say}.` : ''}`;
}
/** What they play in it, else whom they are shown as everywhere. */
function champIn(board: DuelBoard, match: CupMatch, side: DuelSide): string | null {
  const who = match.who[side],
    view = viewIn(board, match),
    pick = (view?.picks ?? view?.games.at(-1)?.picks)?.[side];
  return who === null ? null : pick && META[pick] ? pick : champOf(board, who);
}

/* ------------------------------------------------------------------ paint */

const AIR = 24,
  RIM = 6;
/** One half of a poster: their corner's paper, a white rim, the tear in the middle, and they stand out over the upper edge. */
function paintHalf(
  g: G,
  side: DuelSide,
  champ: string,
  w: number,
  h: number,
  seed: number,
  { lost, mine }: { lost: boolean; mine: boolean },
): void {
  if (w < 250) {
    g.beginPath();
    g.rect(-RIM - 1, -AIR, w + RIM * 2 + 2, h + AIR * 2);
    g.clip();
  }
  const d = g.getTransform().a || 1,
    left = side === 'a',
    out = left ? 0 : w,
    line = (o: number, n: number, r: number): Pt[] =>
      torn(w * 0.555 + o, -r, w * 0.445 + o, h + r, seed + n, Math.min(0.85, 0.2 + w / 480)),
    half = (o: number, n: number, r: number): Pt[] => [
      [left ? out - r : out + r, -r],
      ...line(o, n, r),
      [left ? out - r : out + r, h + r],
    ],
    x = w * (left ? 0.265 : 0.75),
    r = Math.min(w * 0.128, h * 0.225);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 9 * d;
  g.shadowOffsetY = 5 * d;
  g.fillStyle = mine ? GOLD : PAPER;
  g.beginPath();
  trace(g, half(left ? 5 : -6, 0, RIM));
  g.fill();
  g.restore();
  const paint = (q: G) => {
    q.save();
    q.beginPath();
    trace(q, half(0, 3, 0));
    q.clip();
    sheet(q, CORNER[side], w, h, { x, y: h * 0.42, n: 20, step: Math.max(5, w / 52), fold: 0.2, wear: 0.22 });
    q.restore();
    q.save();
    q.beginPath();
    trace(q, [
      [left ? -AIR : w + AIR, -AIR],
      [w * 0.565, -AIR],
      ...line(0, 3, 0),
      [left ? -AIR : w + AIR, h],
    ]);
    q.clip();
    put(
      q,
      champ,
      CORNER[side],
      left ? { x0: 0, y0: 0, x1: w * 0.56, y1: h } : { x0: w * 0.44, y0: 0, x1: w, y1: h },
      [x, h * 0.43],
      r,
      { air: AIR - 4, lift: 6 },
    );
    q.restore();
  };
  if (lost) grey(g, paint);
  else paint(g);
}
/** Where a poster will hang one day: marked out on the plaster with chalk. `half`: only that side is still open. `asks`: the
 *  sides nobody can say anything about yet get a question mark. */
function paintChalk(
  g: G,
  w: number,
  h: number,
  seed: number,
  half: DuelSide | null,
  asks: readonly DuelSide[],
): void {
  const r = rnd(seed),
    top = w * 0.555,
    low = w * 0.445,
    [x0, x1] = [half === 'b' ? top + 8 : 0, half === 'a' ? top - 8 : w],
    [u0, u1] = [half === 'b' ? low + 8 : 0, half === 'a' ? low - 8 : w],
    lines: [Pt, Pt][] = [
      [
        [x0 - 7, 0],
        [x1 + 7, 0],
      ],
      [
        [u0 - 7, h],
        [u1 + 7, h],
      ],
    ];
  if (half !== 'b')
    lines.push([
      [0, -7],
      [0, h + 7],
    ]);
  if (half !== 'a')
    lines.push([
      [w, -7],
      [w, h + 7],
    ]);
  if (half === null)
    lines.push([
      [top, 4],
      [low, h - 4],
    ]);
  g.fillStyle = 'rgba(20,0,6,.26)';
  g.beginPath();
  trace(g, [
    [x0, 0],
    [x1, 0],
    [u1, h],
    [u0, h],
  ]);
  g.fill();
  g.strokeStyle = PAPER;
  g.lineCap = 'round';
  for (const [[ax, ay], [bx, by]] of lines)
    for (let i = 0; i < 3; i++) {
      const j = () => (r() - 0.5) * 2.6;
      g.globalAlpha = 0.45 + r() * 0.3;
      g.lineWidth = 1 + r() * 1.1;
      g.beginPath();
      g.moveTo(ax + j(), ay + j());
      g.quadraticCurveTo((ax + bx) / 2 + j() * 1.4, (ay + by) / 2 + j() * 1.4, bx + j(), by + j());
      g.stroke();
    }
  // drawn with the side of the chalk: many thin strokes that never quite meet
  for (const side of asks) {
    const s = Math.min(h * 0.3, w * 0.13),
      x = w * (side === 'a' ? 0.26 : 0.74),
      y = h * 0.52;
    for (let i = 0; i < 16; i++) {
      const j = () => (r() - 0.5) * s * 0.2;
      g.globalAlpha = 0.3 + r() * 0.4;
      g.lineWidth = 1.2 + r() * 1.6;
      g.beginPath();
      g.moveTo(x - s * 0.55 + j(), y - s * 0.52 + j());
      g.bezierCurveTo(
        x - s * 0.5 + j(),
        y - s * 1.3 + j(),
        x + s * 0.72 + j(),
        y - s * 1.24 + j(),
        x + s * 0.55 + j(),
        y - s * 0.46 + j(),
      );
      g.bezierCurveTo(
        x + s * 0.44 + j(),
        y - s * 0.1 + j(),
        x + j(),
        y - s * 0.12 + j(),
        x + j(),
        y + s * 0.4 + j(),
      );
      g.stroke();
      g.beginPath();
      g.moveTo(x - s * 0.08 + j() * 0.6, y + s * 0.84 + j() * 0.7);
      g.lineTo(x + s * 0.08 + j() * 0.6, y + s * 0.88 + j() * 0.7);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  g.save();
  g.translate(-20, -20);
  wear(g, w + 40, h + 40, 0.5, 0.8);
  g.restore();
}
/** A place for a strip, marked out with chalk. */
export function paintFrame(g: G, w: number, h: number, seed: number): void {
  const r = rnd(seed * 13 + 5),
    j = () => (r() - 0.5) * 2,
    corners: Pt[] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ];
  g.fillStyle = 'rgba(20,0,6,.26)';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = PAPER;
  g.lineCap = 'round';
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 4] ?? [ax, ay],
      [ox, oy] = [Math.sign(bx - ax) * 3, Math.sign(by - ay) * 3];
    for (let k = 0; k < 2; k++) {
      g.globalAlpha = 0.4 + r() * 0.25;
      g.lineWidth = 0.9 + r() * 0.7;
      g.beginPath();
      g.moveTo(ax - ox + j(), ay - oy + j());
      g.lineTo(bx + ox + j(), by + oy + j());
      g.stroke();
    }
  });
  g.globalAlpha = 1;
}
/** A strip of paper cut by hand, for a name in a narrow bill. */
export function paintRow(g: G, w: number, h: number, seed: number, tone: string): void {
  const d = g.getTransform().a || 1,
    r = rnd(seed),
    j = () => (r() - 0.5) * 3,
    line: Pt[] = [
      [j(), j()],
      [w / 2, j() * 0.6],
      [w + j(), j()],
      [w + j(), h + j()],
      [w / 2, h + j() * 0.6],
      [j(), h + j()],
    ];
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 6 * d;
  g.shadowOffsetY = 3 * d;
  g.fillStyle = tone;
  g.beginPath();
  trace(g, line);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, line);
  g.clip();
  paper(g, w, h, 0.5);
  specks(g, w, h, 0.18);
  g.restore();
}
/** Painted with a flat brush: a handful of hairs next to each other that let go one after the other. */
export function brush(pts: Pt[], width: number, seed: number): string {
  const r = rnd(seed * 97 + 13),
    n = Math.max(3, Math.round(width / 1.7)),
    step = width / n,
    unit = pts.slice(1).map(([x, y], i): Pt => {
      const [px, py] = pts[i] ?? [x, y],
        l = Math.hypot(x - px, y - py) || 1;
      return [(x - px) / l, (y - py) / l];
    });
  let d = '';
  for (let k = 0; k < n; k++) {
    const o = (k - (n - 1) / 2) * step,
      end = () => r() * width * 1.1 - width * 0.2,
      [e0, e1] = [end(), end()],
      way = pts.map(([x, y], i): Pt => {
        const a = unit[i - 1],
          b = unit[i];
        if (a && b) {
          const turn = Math.abs(a[0] * b[1] - a[1] * b[0]) > 0.5;
          return turn ? [x - a[1] * o - b[1] * o, y + a[0] * o + b[0] * o] : [x - a[1] * o, y + a[0] * o];
        }
        const u = a ?? b ?? [1, 0],
          along = a ? e1 : -e0;
        return [x - u[1] * o + u[0] * along, y + u[0] * o + u[1] * along];
      });
    d += way
      .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y + (r() - 0.5) * 0.7).toFixed(1)}`)
      .join('');
  }
  return d;
}

/* Thirty paintings at once keep a weak computer busy for seconds. So the bracket stands first, with every name on it, and the
   pictures follow one after the other, as many as fit into a frame. */
const queue: (() => void)[] = [];
let turning = false;
function turn(): void {
  const from = performance.now();
  do queue.shift()?.();
  while (queue.length && performance.now() - from < 9);
  turning = queue.length > 0;
  if (turning) requestAnimationFrame(turn);
}
/** Whether it is this one's turn to be painted. `first`: before all the others. */
export function useTurn(first = false): boolean {
  const [on, set] = useState(false);
  useEffect(() => {
    let live = true;
    const go = () => {
      if (live) flushSync(() => set(true));
    };
    if (first) queue.unshift(go);
    else queue.push(go);
    if (!turning) {
      turning = true;
      requestAnimationFrame(turn);
    }
    return () => {
      live = false;
    };
  }, []);
  return on;
}

/* ------------------------------------------------------------------ one match */

/** Whose way is lit. Pointing lights it for a moment, a press keeps it. */
export interface Light {
  who: string | null;
  kept: string | null;
  point: (who: string | null) => void;
  keep: (who: string) => void;
}
function Who({
  board,
  who,
  light,
  w,
  h,
  poster,
  className,
}: {
  board: DuelBoard;
  who: string;
  light: Light;
  w: number;
  h: number;
  poster?: boolean;
  className?: string;
}) {
  const name = called(board, who);
  return (
    <button
      type="button"
      className={cx('kb-who', className)}
      aria-pressed={light.kept === who}
      aria-label={`${name}, their way through the bracket`}
      onPointerEnter={(e) => e.pointerType === 'mouse' && light.point(who)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && light.point(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && light.point(who)}
      onBlur={() => light.point(null)}
      onClick={() => light.keep(who)}
    >
      <Name w={w} h={h} poster={poster} least={13}>
        {name}
      </Name>
    </button>
  );
}

interface BillProps {
  board: DuelBoard;
  cup: CupView;
  match: CupMatch;
  light: Light;
  kind: Kind;
  w: number;
  h: number;
  /** Its name hangs on it. */
  tag: boolean;
  way: boolean;
  style?: CSSProperties;
  as?: 'li' | 'div';
  /** Painted at once. In the small window nothing may wait for the page behind it: that one can be asleep. */
  now?: boolean;
}
export function Bill({
  board,
  cup,
  match,
  light,
  kind,
  w,
  h,
  tag,
  way,
  style,
  as: T = 'li',
  now = false,
}: BillProps) {
  const { me } = board,
    view = viewIn(board, match),
    mine = isIn(match, me),
    on = match.how === null && cup.step === 'on',
    /** The one that is on for me: the loudest thing on the wall. */
    hot = mine && on && cup.mine === match.no,
    href = view ? duelAt(view.id) : null,
    both = match.who.a !== null && match.who.b !== null,
    say = stands(board, cup, match),
    lost = (side: DuelSide) => match.how !== null && match.won !== side && match.who[side] !== null,
    names = both ? `${called(board, match.who.a)} against ${called(board, match.who.b)}` : '',
    turn = useTurn(hot),
    paint = now || turn,
    until = on && view && (view.step !== 'said' || needsYes(view)) ? view.until : null,
    foot: ReactNode =
      hot && href ? (
        <a className="btn gold kb-do" href={href}>
          {whatNow(view, w < 180)}
        </a>
      ) : say ? (
        <p className="kb-say" aria-hidden={!until}>
          <span>{say}</span>
          {until !== null && (
            <b>
              <Left until={until} /> left
            </b>
          )}
        </p>
      ) : null;
  const look = cx(
    'kb-bill',
    `kb-${kind}`,
    hot && 'hot',
    mine && 'mine',
    on && both && 'on',
    match.how !== null && 'done',
    !match.who.a && !match.who.b ? 'blank' : !both && 'kb-ajar',
    match.part === 'final' && 'final',
    way && 'way',
  );
  if (kind === 'free') {
    const side: DuelSide = match.who.a ? 'a' : 'b',
      who = match.who[side];
    return (
      <T className={look} style={style}>
        <p className="only-read">{matchSay(board, cup, match)}</p>
        <Bake w={w} h={h} on={[mine]} draw={(g) => paintRow(g, w, h, match.no, mine ? GOLD : PAPER)} />
        {who !== null && (
          <span className="kb-one">
            <Face champ={champOf(board, who)} size={h - 8} />
            <span>
              <Who board={board} who={who} light={light} w={w - h - 4} h={28} />
              <i aria-hidden>No game needed</i>
            </span>
          </span>
        )}
      </T>
    );
  }
  if (kind === 'rows')
    return (
      <T className={look} style={style}>
        <p className="only-read">{matchSay(board, cup, match)}</p>
        {href && <a className="kb-go" href={href} aria-label={`See the duel, ${names}`} />}
        {tag && <span className="kb-tag">{labelOf(match)}</span>}
        {SIDES.map((side) => {
          const who = match.who[side],
            champ = champIn(board, match, side),
            gone = lost(side);
          return (
            <div
              key={side}
              className={cx(
                'kb-row',
                side,
                gone && 'lost',
                !who && 'wait',
                who !== null && who === me && 'me',
              )}
              data-side={`${match.no}${side}`}
              style={{ height: ROW }}
            >
              {who && champ ? (
                <>
                  <Bake
                    w={w}
                    h={ROW - 2}
                    on={[who === me, gone]}
                    draw={(g) =>
                      paintRow(
                        g,
                        w,
                        ROW - 2,
                        match.no * 2 + (side === 'a' ? 0 : 1),
                        who === me ? GOLD : gone ? '#b9aea6' : PAPER,
                      )
                    }
                  />
                  <Face champ={champ} size={ROW - 8} gone={gone} />
                  <Who
                    board={board}
                    who={who}
                    light={light}
                    w={w - ROW - (match.score[side] ? 26 : 8)}
                    h={ROW - 4}
                  />
                  {match.score.a + match.score.b > 1 && <b className="kb-n">{match.score[side]}</b>}
                </>
              ) : (
                <span className="kb-row-wait" aria-hidden>
                  <Bake
                    w={w + 12}
                    h={ROW + 8}
                    style={{ left: -6, top: -5 }}
                    on={[match.no]}
                    draw={(g) => {
                      g.translate(6, 5);
                      paintFrame(g, w, ROW - 4, match.no * 2 + (side === 'a' ? 0 : 1));
                    }}
                  />
                  <Words w={w - 18} size={15} most={2}>
                    {shortWait(board, cup, match, side) ?? '?'}
                  </Words>
                </span>
              )}
            </div>
          );
        })}
        {foot}
      </T>
    );
  const ph = h - (match.part === 'final' ? 54 : footOf(w)),
    big = w > 240,
    sh = Math.round(Math.min(ph * 0.29, big ? 46 : 38)),
    seed = match.no * 11 + 3,
    open = SIDES.filter((side) => match.who[side] === null),
    asks = open.filter((side) => shortWait(board, cup, match, side) === null),
    // one game needs no numbers: whoever is not torn off has won it
    score =
      Math.max(match.score.a, match.score.b) > 1 ||
      ((view?.cup?.needs ?? 1) > 1 && match.score.a + match.score.b > 0);
  return (
    <T className={look} style={style}>
      <p className="only-read">{matchSay(board, cup, match)}</p>
      {href && (
        <a
          className="kb-go"
          href={href}
          aria-label={`See the duel, ${names}`}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse')
              light.point(match.who[e.nativeEvent.offsetX < e.currentTarget.clientWidth / 2 ? 'a' : 'b']);
          }}
          onPointerLeave={() => light.point(null)}
        />
      )}
      {open.length > 0 && (
        <Bake
          w={w + 40}
          h={ph + 40}
          style={{ left: -20, top: -20 }}
          need={WEARS}
          on={[open.join(), asks.join(), seed]}
          draw={(g) => {
            g.translate(20, 20);
            paintChalk(g, w, ph, seed, open.length > 1 ? null : (open[0] ?? null), asks);
          }}
        />
      )}
      {SIDES.map((side) => {
        const who = match.who[side],
          champ = champIn(board, match, side),
          gone = lost(side),
          own = who !== null && who === me,
          wait = shortWait(board, cup, match, side);
        if (who === null || champ === null)
          return (
            <span
              key={side}
              className={cx('kb-wait', side)}
              data-side={`${match.no}${side}`}
              style={{ width: Math.floor(w * 0.46), height: ph }}
              aria-hidden
            >
              {wait !== null && <Words w={Math.floor(w * 0.46) - 12}>{wait}</Words>}
            </span>
          );
        return (
          <div
            key={side}
            className={cx('kb-half', side, gone && 'lost', own && 'me')}
            data-side={`${match.no}${side}`}
            style={{ width: w, height: ph }}
          >
            {paint && (
              <Bake
                w={w + AIR * 2}
                h={ph + AIR * 2}
                style={{ left: -AIR, top: -AIR }}
                need={[cutFile(champ)]}
                on={[champ, gone, hot, seed]}
                draw={(g) => {
                  g.translate(AIR, AIR);
                  paintHalf(g, side, champ, w, ph, seed, { lost: gone, mine: hot });
                }}
              />
            )}
            <Who
              board={board}
              who={who}
              light={light}
              w={Math.round(side === 'a' ? w * 0.455 : w * 0.525) - (w < 260 ? 6 : 14)}
              h={w < 260 ? 34 : sh - 4}
              poster={w >= 260}
              className={cx('kb-strip', w < 260 && 'thin')}
            />
          </div>
        );
      })}
      {score && (
        <b className="kb-score" aria-hidden style={{ top: ph * 0.36 }}>
          {match.score.a}:{match.score.b}
        </b>
      )}
      {tag && (
        // where the wall is narrow, the foot of the cup reaches over the corner this one hangs on
        <span className="kb-tag" style={match.part === 'final' && w < 300 ? { left: -22 } : undefined}>
          {labelOf(match)}
        </span>
      )}
      <div className="kb-foot" style={{ top: ph + 4 }}>
        {foot}
      </div>
    </T>
  );
}
/* Names in a narrow place. The lines are worked out before they are shown, so that there are never more than there is room for:
   first a long name goes on in a second line where a small letter meets a big one, then the letters get narrower. */
type Widths = [narrow: number, less: number, whole: number];
const SHARES = [64, 76, 100] as const,
  widths = new Map<string, Widths>();
/** How wide something is in the letters of a waiting place, very narrow, narrow and normal. */
function widthsOf(text: string): Widths {
  const hit = widths.get(text);
  if (hit) return hit;
  const at = bench(document),
    e = document.createElement('span');
  e.textContent = text;
  e.style.cssText = 'position:absolute;white-space:pre;font:700 100px Arc;left:0;top:0';
  at.append(e);
  const one = (share: number) => {
      e.style.fontStretch = `${share}%`;
      return e.getBoundingClientRect().width / 100;
    },
    out: Widths = [one(SHARES[0]), one(SHARES[1]), one(SHARES[2])];
  at.remove();
  if (document.fonts.check('700 100px Arc', text)) widths.set(text, out);
  return out;
}
const wideAt = (text: string, share: number): number => {
  const [x, y, z] = widthsOf(text);
  return share >= 76 ? y + ((z - y) * (share - 76)) / 24 : x + ((y - x) * (share - 64)) / 12;
};
/** The lines of it, `null` when there are more than `most` even in the narrowest letters. A name stays whole as long as it can,
 *  then it breaks between its words, and only at last where a small letter meets a big one. */
function linesOf(
  text: string,
  w: number,
  size: number,
  most: number,
): { lines: string[]; share: number } | null {
  for (const cut of [/ /, /[ \u00a0]/, /[ \u00a0]|(?<=\p{Ll})(?=\p{Lu})/u]) {
    const parts: { part: string; gap: string }[] = [];
    for (let rest = text, gap = ''; rest; ) {
      const at = cut.exec(rest),
        part = at ? rest.slice(0, at.index) : rest;
      parts.push({ part, gap });
      gap = at?.[0] ? ' ' : '';
      rest = at ? rest.slice(at.index + at[0].length) : '';
    }
    for (let share = 100; share >= 64; share -= 4) {
      const fits = (line: string) => wideAt(line, share) * size <= w,
        lines: string[] = [];
      let ok = true;
      for (const { part, gap } of parts) {
        const last = lines.at(-1),
          longer = last === undefined ? part : `${last}${gap}${part}`;
        if (last !== undefined && fits(longer)) lines[lines.length - 1] = longer;
        else lines.push(part);
        ok &&= fits(part);
      }
      if (ok && lines.length <= most) return { lines, share };
    }
  }
  return null;
}
function Words({
  children,
  w,
  size = 16,
  most = 3,
}: {
  children: string;
  w: number;
  size?: number;
  most?: number;
}) {
  useType();
  const got = linesOf(children, w, size, most) ?? linesOf(children, w, 15, most);
  return got ? (
    <span style={{ fontStretch: `${got.share}%`, fontSize: size }}>
      {got.lines.map((line, i) => (
        <span key={i}>{line}</span>
      ))}
    </span>
  ) : (
    <b>?</b>
  );
}
/** "Ana or Ben": who can still come to a place. `null` while nobody can say. The whole sentence is there for a screen reader. */
function shortWait(board: DuelBoard, cup: CupView, match: CupMatch, side: DuelSide): string | null {
  if (match.empty[side]) return 'Nobody';
  const from = match[side],
    no = 'won' in from ? from.won : 'lost' in from ? from.lost : 0,
    before = cup.matches.find((one) => one.no === no);
  if (!before?.who.a || !before.who.b) return null;
  const [a, b] = [before.who.a, before.who.b].map((who) => called(board, who).replaceAll(' ', '\u00a0'));
  return `${'lost' in from ? 'Loser: ' : ''}${a} or ${b}`;
}

/* ------------------------------------------------------------------ the wall */

interface BracketProps {
  board: DuelBoard;
  cup: CupView;
  light: Light;
  /** How high it would like to be. */
  tall?: number;
  /** Somebody plays right now: nothing moves by itself. */
  still?: boolean;
  /** Something is written right above it: the cup begins under that. */
  clear?: boolean;
}
/** How wide something is, or was the last time it could be seen. A window that is put away has no width for a moment, and nothing
 *  is thrown away and painted again for that. */
export function useWide<T extends HTMLElement>(): readonly [React.RefObject<T | null>, number] {
  const [ref, { w }] = useBox<T>(),
    last = useRef(0);
  if (w > 200) last.current = w;
  return [ref, last.current];
}
/** The whole bracket, or on a small screen one round of it. */
export function Bracket(props: BracketProps) {
  const [ref, w] = useWide<HTMLDivElement>(),
    small = w > 0 && (w < 700 || (w < 860 && props.cup.players.length > 4));
  return (
    <div ref={ref} className="kb">
      {w > 0 && (small ? <Rounds {...props} room={w} /> : <Wide {...props} room={w} />)}
    </div>
  );
}

function Wide({
  board,
  cup,
  light,
  tall = 620,
  still = false,
  clear = false,
  room,
}: BracketProps & { room: number }) {
  const at = useMemo(
      () => (cup.rules.lives === 2 ? twoLives(cup, room) : oneLife(cup, room, tall)),
      [cup, room, tall],
    ),
    box = useRef<HTMLDivElement>(null),
    moves = at.w > room + 2,
    way = useMemo(() => wayOf(cup, light.who), [cup, light.who]),
    mine = useMemo(() => wayOf(cup, board.me), [cup, board.me]),
    rounds = roundsOf(cup),
    { a, b } = finalOf(cup).who,
    chalk = a === null && b === null,
    over = new Set(cup.matches.filter((match) => match.won !== null).map((match) => match.no)),
    /** How far the cup stands out over the upper edge. */
    up = Math.max(0, Math.round(-at.cup.y - at.cup.size * 0.05)),
    lift = Math.max(34, up + 6);
  useWalk(box, at, still);
  // what goes on right now is in view, whatever part of the wall it hangs on
  const start = useRef(at);
  useLayoutEffect(() => {
    const e = box.current,
      { spots } = start.current;
    if (!e || !moves) return;
    const here =
      spots.find((s) => s.match.no === cup.mine) ??
      (cup.step === 'on' ? spots.find((s) => s.match.how === null && s.match.duel) : undefined) ??
      spots.at(-1);
    if (here) e.scrollLeft = here.x + here.w / 2 + 14 - e.clientWidth / 2;
  }, [moves]);
  const go = (to: number) => box.current?.scrollTo({ left: to, behavior: calm() ? 'auto' : 'smooth' });
  return (
    <>
      {moves && (
        <div className="kb-moves" role="group" aria-label="Move the bracket">
          {(cup.rules.lives === 2
            ? ([
                ['The first rounds', 0],
                ['The final', at.w],
              ] as const)
            : ([
                ['The left half', 0],
                ['The final', (at.w - room) / 2],
                ['The right half', at.w],
              ] as const)
          ).map(([say, to]) => (
            <button key={say} type="button" onClick={() => go(to)}>
              {say}
            </button>
          ))}
        </div>
      )}
      <div
        ref={box}
        className={cx('kb-scroll', moves && 'far')}
        style={moves ? { paddingTop: lift, marginTop: 8 } : { paddingTop: clear ? up : 0 }}
        {...(moves ? { tabIndex: 0, role: 'region', 'aria-label': 'The bracket, moves sideways' } : {})}
      >
        <div
          className={cx('kb-wall', light.who !== null && 'lit')}
          style={{ width: at.w, height: at.h }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && light.kept) light.keep(light.kept);
          }}
        >
          <svg className="kb-lines" width={at.w} height={at.h} aria-hidden>
            {at.wires.map(({ from, to, pts }) => (
              <path
                key={from}
                d={brush(pts, at.line, from * 7 + to)}
                strokeWidth={at.line / Math.max(3, Math.round(at.line / 1.7)) + 0.35}
                className={cx(
                  'kb-wire',
                  over.has(from) && 'over',
                  mine.lines.has(from) && 'mine',
                  way.lines.has(from) && 'way',
                )}
              />
            ))}
          </svg>
          {at.heads.map(({ text, y }) => (
            <p key={text} className="kb-head" style={{ top: y }}>
              <span>{text}</span>
            </p>
          ))}
          <CupArt
            size={at.cup.size}
            no={cup.no}
            className={cx('kb-cup', chalk && 'front')}
            style={{ left: at.cup.x, top: at.cup.y }}
          />
          {rounds.map((round) => (
            <section key={round.key} aria-label={manyOf(round)}>
              <ol>
                {round.matches.map((match) => {
                  const spot = at.spots.find((s) => s.match.no === match.no);
                  if (!spot) return null;
                  const { x, y, w, h, kind } = spot,
                    // where there are many of a kind, the first of each half says what they are
                    first =
                      (round.matches.length <= 4 && kind !== 'rows') ||
                      match.spot === 0 ||
                      (cup.rules.lives === 1 && match.spot === round.matches.length / 2);
                  return (
                    <Bill
                      key={match.no}
                      board={board}
                      cup={cup}
                      match={match}
                      light={light}
                      kind={kind}
                      w={w}
                      h={h}
                      tag={first}
                      way={way.matches.has(match.no)}
                      style={
                        {
                          left: x,
                          top: y,
                          width: w,
                          height: h,
                          '--t': `${(((match.no * 37) % 9) - 4) * (kind === 'face' ? 0.26 : 0.14)}deg`,
                        } as CSSProperties
                      }
                    />
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
/** Somebody has won while the page is open: their strip walks along the line to the next bill. Never when it is only opened. */
export function useWalk(
  box: React.RefObject<HTMLDivElement | null>,
  at: { spots: Omit<Hung, 'kind'>[] },
  still: boolean,
): void {
  const was = useRef<Map<string, string | null> | null>(null);
  useLayoutEffect(() => {
    const now = new Map<string, string | null>(
        at.spots.flatMap(({ match }) =>
          SIDES.map((side) => [`${match.no}${side}`, match.who[side]] as const),
        ),
      ),
      before = was.current;
    was.current = now;
    if (!before || still || calm()) return;
    for (const to of at.spots)
      for (const side of SIDES) {
        const key = `${to.match.no}${side}`,
          who = now.get(key);
        if (!who || before.get(key) !== null) continue;
        const from = to.match[side],
          no = 'won' in from ? from.won : 'lost' in from ? from.lost : 0,
          start = at.spots.find((s) => s.match.no === no),
          e = box.current?.querySelector<HTMLElement>(`[data-side="${key}"]`);
        if (!start || !e) continue;
        const x = start.x + start.w / 2 - to.x - to.w / 2,
          y = start.y + start.h / 2 - to.y - to.h / 2;
        e.style.zIndex = '6';
        e.animate(
          [
            { transform: `translate(${x}px, ${y}px) scale(0.72)`, opacity: 0 },
            { transform: `translate(${x}px, ${y}px) scale(0.86)`, opacity: 1, offset: 0.22 },
            { transform: 'translate(0, -8px) scale(1.07)', opacity: 1, offset: 0.8 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 1100, easing: 'cubic-bezier(.3,.75,.25,1)', delay: 260, fill: 'backwards' },
        ).onfinish = () => {
          e.style.zIndex = '';
        };
      }
  }, [at, still]);
}

/* ------------------------------------------------------------------ one round at a time */

/** "Quarter-finals", "Round of 16", "Round 2" */
function manyOf({ matches }: Round): string {
  const name = matches[0]?.name ?? '';
  if (matches.length === 1) return name;
  return /(Semi|Quarter)-final$/.test(name) ? `${name}s` : name;
}
/** The two lines of a tab. */
function tabOf(round: Round, cup: CupView): [string, string] {
  const name = manyOf(round),
    part = /^(Upper|Lower) bracket, round (\d+)$/.exec(name),
    on = cup.step === 'on' ? round.matches.filter((m) => m.how === null && m.duel).length : 0,
    left = round.matches.filter((m) => m.how === null).length,
    say = on ? `${on} on now` : left ? 'Not yet' : 'Played';
  return part ? [`Round ${part[2]}`, `${part[1]} bracket, ${say.toLowerCase()}`] : [name, say];
}
function Rounds({ board, cup, light, room }: BracketProps & { room: number }) {
  const rounds = useMemo(() => roundsOf(cup), [cup]),
    id = useId(),
    tabs = useRef<HTMLDivElement>(null),
    [at, set] = useState(() => {
      const mine = rounds.findIndex((r) => r.matches.some((m) => m.no === cup.mine)),
        on = rounds.findIndex((r) => r.matches.some((m) => m.how === null));
      return mine >= 0 ? mine : on >= 0 ? on : rounds.length - 1;
    }),
    here = Math.min(at, rounds.length - 1),
    round = rounds[here],
    way = useMemo(() => wayOf(cup, light.who), [cup, light.who]),
    touch = useRef<Pt | null>(null),
    show = useCallback((i: number) => set(Math.max(0, Math.min(rounds.length - 1, i))), [rounds.length]);
  // the open tab is always in sight. Only the strip of tabs moves, never the page.
  useEffect(() => {
    const strip = tabs.current,
      tab = strip?.children[here] as HTMLElement | undefined;
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, [here]);
  if (!round) return null;
  const last = round.key.startsWith('final'),
    groups = round.matches.reduce<{ next: CupMatch | null; of: CupMatch[] }[]>((out, match) => {
      const next = nextOf(cup, match.no),
        same = out.find((g) => g.next !== null && g.next.no === next?.no);
      if (same) same.of.push(match);
      else out.push({ next, of: [match] });
      return out;
    }, []),
    two = room >= 700,
    w = two ? (room - 40) / 2 - 26 : room - (last ? 0 : 26),
    flatter = round.matches.length > 4 ? 0.36 : 0.5;
  return (
    <div
      className={cx('kb-rounds', light.who !== null && way.matches.size > 0 && 'lit')}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = t && e.touches.length === 1 ? [t.clientX, t.clientY] : null;
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0],
          from = touch.current;
        touch.current = null;
        if (!t || !from || tabs.current?.contains(e.target as globalThis.Node)) return;
        const [x, y] = [t.clientX - from[0], t.clientY - from[1]];
        if (Math.abs(x) > 56 && Math.abs(y) < Math.abs(x) * 0.6) show(here + (x < 0 ? 1 : -1));
      }}
    >
      <div
        ref={tabs}
        className="kb-tabs"
        role="tablist"
        aria-label="Rounds"
        onKeyDown={(e) => {
          const to =
            e.key === 'ArrowRight'
              ? here + 1
              : e.key === 'ArrowLeft'
                ? here - 1
                : e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? rounds.length - 1
                    : null;
          if (to === null || !rounds[to]) return;
          e.preventDefault();
          show(to);
          (tabs.current?.children[to] as HTMLElement | undefined)?.focus({ preventScroll: true });
        }}
      >
        {rounds.map((r, i) => {
          const [name, say] = tabOf(r, cup);
          return (
            <button
              key={r.key}
              type="button"
              role="tab"
              id={`${id}${i}`}
              aria-selected={i === here}
              aria-controls={`${id}p`}
              tabIndex={i === here ? 0 : -1}
              className={cx(r.matches.some((m) => way.matches.has(m.no)) && 'way')}
              onClick={() => show(i)}
            >
              <b>{name}</b>
              <span>{say}</span>
            </button>
          );
        })}
      </div>
      <div
        id={`${id}p`}
        role="tabpanel"
        aria-labelledby={`${id}${here}`}
        className={cx('kb-panel', two && 'two')}
        key={round.key}
      >
        {last && <CupArt size={Math.min(300, room * 0.74)} no={cup.no} className="kb-round-cup" />}
        {groups.map(({ next, of }) => (
          <div
            key={of[0]?.no}
            className={cx('kb-group', of.length > 1 && 'pair')}
            style={{ width: last ? w : w + 26 }}
          >
            {of.map((match, i) => {
              const free = match.how === 'free',
                wide = Math.round(Math.min(w, 460)),
                h = free ? 58 : Math.round(wide * (last ? 0.62 : flatter)) + (last ? 54 : footOf(wide));
              return (
                <div key={match.no} className="kb-slot">
                  {i === 1 && next && (
                    <Next
                      board={board}
                      cup={cup}
                      match={next}
                      many
                      onGo={() => show(rounds.findIndex((r) => r.matches.some((m) => m.no === next.no)))}
                    />
                  )}
                  <Bill
                    as="div"
                    board={board}
                    cup={cup}
                    match={match}
                    light={light}
                    kind={free ? 'free' : 'face'}
                    w={wide}
                    h={h}
                    tag={false}
                    way={way.matches.has(match.no)}
                    style={{ width: wide, height: h }}
                  />
                  {of.length === 1 && next && (
                    <Next
                      board={board}
                      cup={cup}
                      match={next}
                      onGo={() => show(rounds.findIndex((r) => r.matches.some((m) => m.no === next.no)))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
/** Between two bills: where their winners meet, and the way there. */
function Next({
  board,
  cup,
  match,
  many,
  onGo,
}: {
  board: DuelBoard;
  cup: CupView;
  match: CupMatch;
  many?: boolean;
  onGo: () => void;
}) {
  const { a, b } = match.who,
    round = roundIn(match.name),
    say =
      a && b
        ? `${called(board, a)} against ${called(board, b)} in ${round}`
        : many
          ? `The winners meet in ${round}`
          : `The winner goes to ${round}`;
  return (
    <button type="button" className={cx('kb-next', cup.mine === match.no && 'mine')} onClick={onGo}>
      {say}
    </button>
  );
}
