// The whole bracket as small as it can still be read, for the window that everybody has open. It runs from the left to the final on the right, with two
// lives the upper bracket over the lower one. A match is two names, one over the other. Whoever goes through without a game stands in their next match
// at once, so those matches are left out. Numbers only: nothing in here knows a screen.
import type { CupMatch, CupView } from '../../../packages/core/src/duel/cup-model';
import { cupPlan } from '../../../packages/core/src/duel/cup-plan';
import type { DuelSide } from '../../../packages/core/src/duel/model';

export type Pt = [number, number];
export interface Tile {
  match: CupMatch;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** From a match to the one its winner comes to. */
export interface Wire {
  from: number;
  to: number;
  pts: Pt[];
}
export interface CupMap {
  w: number;
  h: number;
  spots: Tile[];
  wires: Wire[];
  /** What stands over a bracket when there are two of them. */
  heads: { text: string; y: number }[];
  /** There is room for a face beside every name. */
  faces: boolean;
}

/** One name. */
export const LINE = 28;
const TILE = LINE * 2 + 1,
  /** Between two matches under each other. */
  AIR = 8,
  HEAD = 25,
  /** Between the upper bracket and the words over the lower one. */
  APART = 14,
  /** `wide`: a face beside every name. `slim`: the names alone, so that eight people with two lives fit into the window as it opens. */
  LOOKS = {
    wide: { lane: 20, edge: 8, least: 112 },
    slim: { lane: 13, edge: 5, least: 88 },
  },
  /** A short name on a longer strip looks lost. */
  MOST = 236;

interface Node {
  match: CupMatch;
  col: number;
  kids: Node[];
  y: number;
}
const flat = (n: Node): Node[] => [n, ...n.kids.flatMap(flat)];
const SIDES: readonly DuelSide[] = ['a', 'b'];

/** Those that come first hang one under the other, everybody else between the two they come from. Gives the lower end. */
function hang(n: Node, top: number): number {
  let end = top;
  n.kids.forEach((kid, i) => {
    end = hang(kid, i ? end + AIR : top);
  });
  n.y = n.kids.length ? n.kids.reduce((sum, kid) => sum + kid.y, 0) / n.kids.length : top;
  return Math.max(end, n.y + TILE);
}
const deep = (n: Node): number => 1 + Math.max(0, ...n.kids.map(deep));
/** A column for every round that is played: the first one that counts is at the left. */
function place(n: Node, col: number): void {
  n.col = col;
  for (const kid of n.kids) place(kid, col - 1);
}

export function mapOf(cup: CupView, room: number): CupMap {
  const plan = cupPlan(cup.players.length, cup.rules.lives),
    two = cup.rules.lives === 2,
    last = plan.at(-1)?.no ?? 0;
  /** Everything a match comes from by winning, without the ones nobody plays. */
  const tree = (no: number): Node[] => {
    const spot = plan.find((one) => one.no === no),
      match = cup.matches.find((one) => one.no === no),
      kids = SIDES.flatMap((side) => {
        const from = spot?.[side];
        return from && 'won' in from ? tree(from.won) : [];
      });
    return match && match.how !== 'free' ? [{ match, col: 0, kids, y: 0 }] : kids;
  };
  const roots = tree(last),
    end = roots.find((n) => n.match.no === last),
    // with two lives the final belongs to neither of the two: it hangs behind the upper bracket and over the end of the lower one
    halves = two && end ? end.kids : roots,
    heads: CupMap['heads'] = [];
  let y = 0;
  for (const half of halves) {
    if (y) y += two ? APART : AIR;
    if (two) {
      heads.push({ text: half.match.part === 'down' ? 'Lower bracket' : 'Upper bracket', y });
      y += HEAD;
    }
    place(half, deep(half) - 1);
    y = hang(half, y);
  }
  const nodes = halves.flatMap(flat);
  if (two && end) {
    const upper = halves.find((half) => half.match.part === 'up'),
      lower = halves.find((half) => half.match.part === 'down');
    end.y = upper?.y ?? lower?.y ?? 0;
    end.col = Math.max(upper ? upper.col + 1 : 0, lower ? lower.col + (upper ? 0 : 1) : 0);
    nodes.push(end);
  }
  const cols = 1 + Math.max(0, ...nodes.map(({ col }) => col)),
    fit = ({ lane, edge }: { lane: number; edge: number }) =>
      Math.floor((room - edge * 2 - lane * (cols - 1)) / cols),
    look = fit(LOOKS.wide) >= LOOKS.wide.least ? LOOKS.wide : LOOKS.slim,
    w = Math.max(look.least, Math.min(MOST, fit(look))),
    wide = cols * w + (cols - 1) * look.lane + look.edge * 2,
    // where it is smaller than the window it stands in the middle of it
    left = Math.max(0, Math.floor((room - wide) / 2)) + look.edge,
    spots = nodes
      .map(
        ({ match, col, y: top }): Tile => ({
          match,
          x: left + col * (w + look.lane),
          y: Math.round(top),
          w,
          h: TILE,
        }),
      )
      .sort((a, b) => a.match.no - b.match.no),
    at = new Map(spots.map((s) => [s.match.no, s])),
    wires = nodes.flatMap((n) =>
      n.kids.flatMap((kid): Wire[] => {
        const from = at.get(kid.match.no),
          to = at.get(n.match.no);
        return from && to ? [{ from: kid.match.no, to: n.match.no, pts: line(from, to, look.lane) }] : [];
      }),
    );
  return {
    w: Math.max(room, wide),
    h: nodes.length ? Math.round(y) : 0,
    spots,
    wires,
    heads,
    faces: look === LOOKS.wide,
  };
}
/** Past the rounds between the two, then up or down right in front of the match it leads to. Into the final it comes from below. */
function line(from: Tile, to: Tile, lane: number): Pt[] {
  const [x0, y0, x1, y1] = [from.x + from.w, from.y + from.h / 2, to.x, to.y + to.h / 2];
  if (to.match.part === 'final' && from.match.part === 'down' && from.y > to.y) {
    const x = Math.round(to.x + to.w / 2);
    return from.x < to.x
      ? [
          [x0, y0],
          [x, y0],
          [x, to.y + to.h],
        ]
      : [
          [x, from.y],
          [x, to.y + to.h],
        ];
  }
  const bend = x1 - lane / 2;
  return Math.abs(y0 - y1) < 2
    ? [
        [x0, y0],
        [x1, y1],
      ]
    : [
        [x0, y0],
        [bend, y0],
        [bend, y1],
        [x1, y1],
      ];
}
