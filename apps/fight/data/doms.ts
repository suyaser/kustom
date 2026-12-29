/**
 * The five dominators: who is the best of each lane. Pure, like `facts.ts`, and worked out from the same rounds.
 *
 * The rule, whole. Every lane is a ladder of its own, and everybody starts it at zero.
 * Your team wins the round and you play better than the one opposite you: you take points from them. Your team loses and they play better than you: they
 * take points from you. Anything else moves nothing. Between two who are level it is 8, more against somebody above you, less against somebody below (`prize`).
 * That is the rating of the Board, with the step it uses for everybody who has settled, only between two people instead of two teams. Whole points, so that
 * every list on a page adds up.
 * The first ten rounds in a lane are the placements, as on the Board: nobody stands on the ladder before that (`PLACED`). So ten out of ten stands above
 * thirty out of fifty, and five out of five does not stand above twenty out of forty.
 * Whoever is on top has the title. Level with them is not enough to take it.
 * Who played better is the site's own score, the one the MVP is picked by (`Entry.duel`).
 * A lane that is only the site's guess (`Entry.guess`) moves no points: nobody loses a title to a guess.
 *
 *   titles()                       the five of today, Top to Support; `titlesAt(round)` the five as they were before that round
 *   table('Mid')                   everybody who was ever there: the ladder, best first, then whoever is still in their placements; `rankOf(who, 'Mid')` one of them
 *   gain(entry)                    the points that round moved for them in the lane they stood in
 *   foes(who, 'Mid')               everybody they met in that lane, and the points each of them brought; together it is their number
 *   climb(rounds, 'Mid')           the same count from zero over just these rounds, for a Fearless
 *   movedIn(round)                 the titles that changed hands in that round
 *   stake('Mid', a, b)             what the next round in that lane can do to the title: who has it when a wins and plays better, who when b does
 *   story('Mid')                   everybody who had it, oldest first
 *   postersOf(titles)              the champion each of them hangs there as: one they really won with in that lane, another one every round
 */
import { LANES, player, rounds, type Champ, type Entry, type Lane, type Meeting, type Round } from './facts';
import { painted } from '../ui/late';

/** So many rounds in a lane before somebody stands on its ladder. */
export const PLACED = 10;
/** What whoever wins the round and plays better takes from the other one. Both numbers are the points they had before it. */
export const prize = (winner: number, loser: number): number =>
  Math.max(1, Math.round(16 / (1 + 10 ** ((winner - loser) / 400))));
/** What it is between two who are level. */
export const EVEN = prize(0, 0);

/** The ladder of a lane over these rounds, from zero: the points every one of them moved, for the two it moved them between. A round a host has taken out moves nothing. */
export function climb(list: readonly Round[], lane: Lane): Map<Entry, number> {
  const out = new Map<Entry, number>(),
    has = new Map<string, number>(),
    of = (e: Entry) => has.get(e.player) ?? 0;
  for (const r of list) {
    if (r.state === 'voided') continue;
    const a = r.all.find((e) => e.lane === lane && e.won && e.duel > 0),
      b = a && r.all.find((e) => e.lane === lane && e.side !== a.side);
    if (!a || !b || a.guess || b.guess) continue;
    const p = prize(of(a), of(b));
    out.set(a, p);
    out.set(b, -p);
    has.set(a.player, of(a) + p);
    has.set(b.player, of(b) - p);
  }
  return out;
}
const ever = new Map<Lane, Map<Entry, number>>(),
  all = (lane: Lane) => {
    let m = ever.get(lane);
    if (!m) ever.set(lane, (m = climb(rounds, lane)));
    return m;
  };
/** The points a round moved for somebody in the lane they stood in. */
export const gain = (e: Entry): number => (e.lane ? (all(e.lane).get(e) ?? 0) : 0);

/** What somebody has in a lane. */
export interface Sum {
  /** Rounds in that lane, and how they went. */
  fought: number;
  won: number;
  lost: number;
  /** Rounds they played better than the one opposite. */ better: number;
  /** Rounds they won and played better, and rounds they lost and played worse. */ up: number;
  down: number;
  /** The points the first ones brought and the second ones cost. */ took: number;
  gave: number;
  /** `took` minus `gave`: this is what counts. */ score: number;
}
/** Somebody they met in that lane. Everything is theirs whose list it is. */
export interface Foe extends Sum {
  player: string;
  name: string /** oldest first */;
  list: Meeting[];
}
export interface Rank extends Sum {
  player: string;
  name: string;
  lane: Lane;
  /** The last round they stood in that lane. */ last: number;
  /** 1 is whoever has the title. Only for people on the ladder with a number above zero. */ place:
    | number
    | null;
}
export interface Title {
  lane: Lane;
  player: string;
  name: string;
  /** The round they took it in. */ round: number;
  date: string;
  night: number;
  /** Whoever had it before. `null`: nobody had it then. */ from: string | null;
  fromName: string | null;
  /** `beat`: they passed them. `free`: nobody had it. */ how: 'beat' | 'free';
  /** They stood in that lane in the round that gave it to them. `false`: the one before lost there and fell back behind them. */ there: boolean;
  /** Rounds they have stood in that lane since, and the round it was gone again. `null` while they have it. */
  kept: number;
  lost: number | null;
}

export const NONE: Sum = {
  fought: 0,
  won: 0,
  lost: 0,
  better: 0,
  up: 0,
  down: 0,
  took: 0,
  gave: 0,
  score: 0,
};
/** One more round on top of it, and the points it moved, as a new sum: somebody may still be reading the old one. */
export const add = (s: Sum, e: Pick<Entry, 'won' | 'duel'>, p: number): Sum => ({
  fought: s.fought + 1,
  won: s.won + (e.won ? 1 : 0),
  lost: s.lost + (e.won ? 0 : 1),
  better: s.better + (e.duel > 0 ? 1 : 0),
  up: s.up + (p > 0 ? 1 : 0),
  down: s.down + (p < 0 ? 1 : 0),
  took: s.took + Math.max(0, p),
  gave: s.gave + Math.max(0, -p),
  score: s.score + p,
});
/** Do they stand on the ladder, or are these still their placements? */
export const placed = (s: Pick<Sum, 'fought'>): boolean => s.fought >= PLACED;

/* ------------------------------------------------------------------ the books: one per lane, filled round by round */

interface Line {
  sum: Sum;
  last: number;
  /** Rounds there whose lane is no guess. Nobody gets the title by a placement that is one. */
  sure: number;
}
interface Book {
  by: Map<string, Line>;
  has: Title | null;
}
const note = (
  b: Book,
  id: string,
  e: Pick<Entry, 'won' | 'duel'> & { guess?: boolean },
  p: number,
  no: number,
) => {
  const old = b.by.get(id);
  b.by.set(id, { sum: add(old?.sum ?? NONE, e, p), last: no, sure: (old?.sure ?? 0) + (e.guess ? 0 : 1) });
};
const rank = (lane: Lane, id: string, { sum, last }: Line): Rank => ({
  ...sum,
  player: id,
  name: player(id).name,
  lane,
  last,
  place: null,
});
/** Who stands before whom: the ladder first, by points. Level: whoever has the title, then whoever did it over more rounds. After them the placements, whoever is closest to the end of them first. */
const before = (has: string | null) => (x: Rank, y: Rank) =>
  Number(placed(y)) - Number(placed(x)) ||
  (placed(x)
    ? y.score - x.score || Number(y.player === has) - Number(x.player === has) || y.fought - x.fought
    : y.fought - x.fought || y.score - x.score) ||
  y.better - x.better ||
  y.last - x.last;
/** Who has the title now that this round is over. */
function next(b: Book, lane: Lane): Rank | null {
  const first = before(b.has?.player ?? null);
  let top: Rank | null = null;
  for (const [id, l] of b.by) {
    if (l.sum.score <= 0 || l.sure < PLACED) continue;
    const r = rank(lane, id, l);
    if (!top || first(r, top) < 0) top = r;
  }
  return top;
}

/** Whoever stood in that lane. Not always two: in a few rounds the site does not know everybody's lane. A round a host has taken out counts for nothing. */
const inLane = (no: number, lane: Lane): Entry[] => {
  const r = rounds[no - 1]!;
  return r.state === 'voided' ? [] : r.all.filter((e) => e.lane === lane);
};
const books = new Map<Lane, { book: Book; story: Title[] }>();
/** Every round of a lane once, oldest first. Only when somebody asks for it. */
function read(lane: Lane): { book: Book; story: Title[] } {
  const hit = books.get(lane);
  if (hit) return hit;
  const b: Book = { by: new Map(), has: null },
    story: Title[] = [];
  for (const r of rounds) {
    const two = inLane(r.no, lane);
    for (const e of two) {
      note(b, e.player, e, gain(e), r.no);
      if (b.has?.player === e.player) b.has.kept += 1;
    }
    const top = next(b, lane),
      had = b.has;
    if ((top?.player ?? null) === (had?.player ?? null)) continue;
    if (had) had.lost = r.no;
    b.has = top && {
      lane,
      player: top.player,
      name: top.name,
      round: r.no,
      date: r.date,
      night: r.night,
      from: had?.player ?? null,
      fromName: had?.name ?? null,
      how: had ? 'beat' : 'free',
      there: two.some((e) => e.player === top.player),
      kept: 0,
      lost: null,
    };
    if (b.has) story.push(b.has);
  }
  const out = { book: b, story };
  books.set(lane, out);
  return out;
}

/* ------------------------------------------------------------------ what the pages ask for */

/** Everybody who had it, oldest first. */
export const story = (lane: Lane): Title[] => read(lane).story;
/** Whoever has it today. `null`: nobody on that ladder is above zero. */
export const titleIn = (lane: Lane): Title | null => read(lane).book.has;
export const titles = (): (Title | null)[] => LANES.map(titleIn);
/** The five as they were when this round began. */
export const titlesAt = (no: number): (Title | null)[] =>
  LANES.map((l) => story(l).find((t) => t.round < no && (t.lost === null || t.lost >= no)) ?? null);
/** The lanes somebody has today, Top to Support. */
export const lanesOf = (who: string): Lane[] => {
  const id = player(who).id;
  return LANES.filter((l) => titleIn(l)?.player === id);
};

const tables = new Map<Lane, Rank[]>();
/** Everybody who was ever there: whoever has the title, whoever is next, and at the end whoever is still in their placements. */
export function table(lane: Lane): Rank[] {
  const hit = tables.get(lane);
  if (hit) return hit;
  let n = 0;
  const all = [...read(lane).book.by]
    .map(([id, l]) => rank(lane, id, l))
    .sort(before(titleIn(lane)?.player ?? null));
  for (const r of all) if (r.score > 0 && placed(r)) r.place = n += 1;
  tables.set(lane, all);
  return all;
}
export const rankOf = (who: string, lane: Lane): Rank | null => {
  const id = player(who).id;
  return table(lane).find((r) => r.player === id) ?? null;
};
/** The next in line. */
export const nextIn = (lane: Lane): Rank | null => table(lane).find((r) => r.place === 2) ?? null;

/** Everybody somebody met in that lane, whoever brought them most first. Their numbers together are the whole one. */
export function foes(who: string, lane: Lane): Foe[] {
  const id = player(who).id,
    by = new Map<string, Foe>();
  for (const r of rounds) {
    const two = inLane(r.no, lane),
      mine = two.find((e) => e.player === id),
      theirs = mine && two.find((e) => e.side !== mine.side);
    if (!mine || !theirs) continue;
    const f = by.get(theirs.player) ?? { ...NONE, player: theirs.player, name: theirs.name, list: [] };
    by.set(theirs.player, {
      ...f,
      ...add(f, mine, gain(mine)),
      list: [...f.list, { round: r.no, date: r.date, mine, theirs, won: mine.won }],
    });
  }
  return [...by.values()].sort(
    (a, b) =>
      b.score - a.score ||
      b.won - b.lost - (a.won - a.lost) ||
      b.list[b.list.length - 1]!.round - a.list[a.list.length - 1]!.round,
  );
}
/** So many more points in that lane, and they have passed whoever that is. */
export const missing = (mine: Rank | null, there: Rank): number => there.score - (mine?.score ?? 0) + 1;

/** The titles that changed hands in one round. `to` is `null` when nobody has it any more. */
export function movedIn(no: number): { lane: Lane; from: Title | null; to: Title | null }[] {
  return LANES.flatMap((lane) => {
    const s = story(lane),
      to = s.find((t) => t.round === no) ?? null,
      from = s.find((t) => t.lost === no) ?? null;
    return to || from ? [{ lane, from, to }] : [];
  });
}
/** The next round in that lane, before it is played: who has the title now, who has it when `a` wins and plays better, and who when `b` does. Any other way it ends changes nothing. */
export function stake(
  lane: Lane,
  a: string,
  b: string,
): { now: string | null; a: string | null; b: string | null } {
  const { book: now } = read(lane),
    of = (id: string) => now.by.get(id)?.sum.score ?? 0,
    then = (w: string, l: string) => {
      const c: Book = { by: new Map(now.by), has: now.has },
        p = prize(of(w), of(l));
      note(c, w, { won: true, duel: 1 }, p, rounds.length);
      note(c, l, { won: false, duel: -1 }, -p, rounds.length);
      return next(c, lane)?.player ?? null;
    };
  return { now: now.has?.player ?? null, a: then(a, b), b: then(b, a) };
}

/* ------------------------------------------------------------------ who hangs there as whom */

const TURN = rounds.length + Math.floor((Date.now() - 4 * 3600000) / 86400000),
  salt = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** The champions somebody won with in that lane, the latest first. Never empty for somebody who has the title. */
export function wonAs(who: string, lane: Lane): Entry[] {
  const id = player(who).id,
    by = new Map<string, Entry>();
  for (const r of rounds)
    if (r.state !== 'voided')
      for (const e of r.all)
        if (e.player === id && e.lane === lane && e.won && !e.guess) by.set(e.champ.key, e);
  const all = [...by.values()].sort((a, b) => b.round - a.round),
    drawn = all.filter((e) => painted(e.champ.key));
  return drawn.length ? drawn : all;
}
/** One round for each of them: they won it in that lane, and hang there as in it. No champion twice. Another one after every round and every day. */
export function postersOf(list: readonly (Title | null)[]): (Entry | null)[] {
  const taken = new Set<string>();
  return list.map((t) => {
    if (!t) return null;
    const l = wonAs(t.player, t.lane),
      n = l.length;
    if (!n) return null;
    const at = salt(t.player + t.lane) + TURN;
    let e = l[at % n]!;
    for (let i = 0; i < n; i++) {
      const x = l[(at + i) % n]!;
      if (!taken.has(x.champ.key)) {
        e = x;
        break;
      }
    }
    taken.add(e.champ.key);
    return e;
  });
}
export type { Champ };
