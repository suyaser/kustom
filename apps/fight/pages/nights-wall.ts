// How the wall is papered: every month is a grid without holes. A night takes one cell, a wide flyer two, a big night four.
// And what one person did on each night, for the wall that shows only their nights.
import { nights, player, type Entry, type Night, type Reign } from '../data/facts';

/* ------------------------------------------------------------------ the grid */
export interface Cell {
  /** number in the list, or -1 where nothing happened yet */ i: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
type Kind = 's' | 'w' | 'b';
/** Papers `cols` columns with `n` sheets, first one first, so that no cell stays empty. `want` says how much a sheet deserves
 *  four cells (0 to 1). `taken` are cells somebody else stands in. Only when it cannot come out even, a cell gets -1. */
export function paper(
  n: number,
  cols: number,
  want: (i: number) => number,
  taken: [x: number, y: number, w: number, h: number][] = [],
): { cells: Cell[]; rows: number } {
  const full = (1 << cols) - 1,
    held: number[] = [];
  for (const [x, y, w, h] of taken)
    for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) held[r] = (held[r] ?? 0) | (1 << c);
  const last = held.length,
    memo = new Map<string, { score: number; kind: Kind | null }>(),
    at = (r: number) => held[r] ?? 0;
  const free = (m: number) => {
    let k = 0;
    for (let c = 0; c < cols; c++) if (!(m & (1 << c))) k++;
    return k;
  };
  const cost = (i: number, k: Kind) => {
    const v = want(i);
    return k === 'b' ? (v >= 0.5 ? v * 4 : -5) : k === 'w' ? (v >= 0.5 ? -1.2 : -1.6) : v >= 0.5 ? -v * 3 : 0;
  };
  const solve = (i: number, row: number, now: number, next: number): { score: number; kind: Kind | null } => {
    while (now === full) {
      row += 1;
      now = next;
      next = at(row + 1);
    }
    if (i === n)
      return {
        score: -7 * ((now === 0 && row >= last ? 0 : free(now)) + (next ? free(next) : 0)),
        kind: null,
      };
    const key = `${i}|${Math.min(row, last)}|${now}|${next}`,
      hit = memo.get(key);
    if (hit) return hit;
    let c = 0;
    while (now & (1 << c)) c++;
    const two = c + 1 < cols && !(now & (1 << (c + 1))),
      pair = 3 << c;
    let best: { score: number; kind: Kind | null } = { score: -Infinity, kind: 's' };
    const go = (kind: Kind, a: number, b: number) => {
      const s = solve(i + 1, row, a, b).score + cost(i, kind);
      if (s > best.score + 1e-9) best = { score: s, kind };
    };
    if (two && !(next & pair)) go('b', now | pair, next | pair);
    go('s', now | (1 << c), next);
    if (two) go('w', now | pair, next);
    memo.set(key, best);
    return best;
  };
  const cells: Cell[] = [];
  let row = 0,
    now = at(0),
    next = at(1);
  for (let i = 0; i < n; i++) {
    while (now === full) {
      row += 1;
      now = next;
      next = at(row + 1);
    }
    let c = 0;
    while (now & (1 << c)) c++;
    const kind = solve(i, row, now, next).kind ?? 's',
      w = kind === 's' ? 1 : 2,
      h = kind === 'b' ? 2 : 1,
      bits = (w === 2 ? 3 : 1) << c;
    cells.push({ i, x: c, y: row, w, h });
    now |= bits;
    if (h === 2) next |= bits;
  }
  while (now === full) {
    row += 1;
    now = next;
    next = at(row + 1);
  }
  for (;;) {
    if (now === 0 && next === 0 && row >= last) break;
    for (let c = 0; c < cols; c++) if (!(now & (1 << c))) cells.push({ i: -1, x: c, y: row, w: 1, h: 1 });
    row += 1;
    now = next;
    next = at(row + 1);
  }
  return { cells, rows: row };
}

/* ------------------------------------------------------------------ one person's nights */
export interface Mine {
  night: Night;
  list: Entry[];
  gained: number;
  won: number;
  lost: number /** the round to be proud of */;
  best: Entry;
  took: Reign[] /** walked in with it and walked out with it */;
  kept: boolean;
  star: boolean;
}
export const form = (e: Entry) => (e.won ? 100 : 0) + (e.k + e.a * 0.55) - e.d * 0.6;
/** What somebody did on one night, `null` when they were not there. */
export function onNight(n: Night, id: string): Mine | null {
  const list = n.rounds.flatMap((r) => r.all.filter((e) => e.player === id));
  if (!list.length) return null;
  const s = n.scores.find((x) => x.player === id)!;
  return {
    night: n,
    list,
    gained: s.gained,
    won: s.won,
    lost: s.lost,
    best: [...list].sort((a, b) => form(b) - form(a))[0]!,
    took: n.moves.filter((m) => m.player === id),
    kept: n.holderIn === id && n.holderOut === id,
    star: n.star?.player === id || (!!n.star && n.tied.some((t) => t.player === id)),
  };
}
const known = new Map<string, Mine[]>();
/** Every night somebody fought, newest first. */
export function nightsOf(id: string): Mine[] {
  const hit = known.get(id);
  if (hit) return hit;
  const out = [...nights].reverse().flatMap((n) => onNight(n, id) ?? []);
  known.set(id, out);
  return out;
}
/** The evening with the most rating gained; more wins break a tie. `null` when no evening ended above zero. */
export const bestOf = (id: string): Mine | null =>
  nightsOf(id)
    .filter((m) => m.gained > 0)
    .sort((a, b) => b.gained - a.gained || b.won - a.won || a.lost - b.lost)[0] ?? null;

/** Everybody who ever fought a night, by name. */
export const everybody = () =>
  [...new Set(nights.flatMap((n) => n.scores.map((s) => s.player)))]
    .map((id) => player(id))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
/** The address of somebody's wall. A name that is only a number would read as the number of a night. */
export const wallOf = (id: string) => {
  const p = player(id);
  return '#nights/' + encodeURIComponent(/^[\d.\s+-]*$/.test(p.name) || p.name.includes('/') ? p.id : p.name);
};
