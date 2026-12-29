/**
 * Kustom Fight Night: the numbers. Pure: no React, no page, no clock, no storage.
 * Everything is worked out from `facts.json` (the group's real rounds, packed by `data/build.mjs`).
 *
 *   players, player('Weeeehaa')      everybody as of today, most rounds first; every function takes a name or an id
 *   playerAt('TopGap', 146)          the same card as it was BEFORE round 146
 *   rounds, nights                   oldest first; rounds are numbered 1 to 146, nights 1 to 46
 *   holder, reigns, beltIn(round)    who has the belt, everybody who had it, what happened to it in one round
 *   headToHead(a, b)                 in lane, against each other at all, and on the same side; `won` is a's
 *   nemesis(a), favourite(a)         in lane, three meetings or more
 *   records, record('kills')         with who, champion and date
 *   fightsOf(round)                  the five lane fights of a round, with their history BEFORE that round
 *   board(), climb(a, round)         the site's Board at any moment, and who somebody passed in a round
 *   demo                             24 December, round 3, seen by Weeeehaa
 *   day, score, signed, thousands, tookIt, inLane     the same words everywhere
 *
 * Many functions take `before`, a round number: then only the rounds before that one count. Use it for anything shown
 * before a round is over, or the page gives the result away.
 *
 * Rating, place, `games`, `won` and `lost` are the site's own (143 rated rounds), so they match the Board everybody knows.
 * Everything else counts all 146. Talking about the belt? Say `fought`, not `games`: it was at stake in the other three too.
 */
import packed from './facts.json';
import { NEW, painted, standIns } from '../ui/late';
import { saved } from './saved';
import { forget, heard, upTo, type Sayings } from './lanes';

/* ------------------------------------------------------------------ types */

export type Side = 'blue' | 'red';
export const LANES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'] as const;
export type Lane = (typeof LANES)[number];

/** `key` is the Data Dragon key and the file name in `art/cut` and `art/full`. `name` is what people read. */
export interface Champ {
  key: string;
  name: string;
}

/** One fighter in one round. */
export interface Entry {
  player: string;
  name: string;
  round: number;
  side: Side;
  won: boolean;
  /** `null` when the site does not know. */
  lane: Lane | null;
  /** League never saved that lane, the site worked it out from everybody's other rounds. It is printed as a guess ("Mid?"), and nothing is won or lost by it: no points of
   *  a lane title, no belt. */
  guess: boolean;
  champ: Champ;
  k: number;
  d: number;
  a: number;
  damage: number;
  gold: number;
  cs: number;
  vision: number | null;
  /** Rating going in, the change, rating coming out. `change` is `null` in the three rounds that were not rated. */
  before: number;
  change: number | null;
  after: number;
  mark: 'MVP' | 'ACE' | null;
  /** The site's own score for how well they played that round, 0 to 10,000: the one number the MVP is picked by. `null` when their lane or the numbers of the round are not known. */
  score: number | null;
  /** Against the one opposite them, by that score: 1 they played better, -1 the other one did, 0 level or nobody can say. */
  duel: 1 | 0 | -1;
}

export interface Round {
  /** 1 is the first round the site ever saw. */
  no: number;
  id: string;
  /** "2026-12-24"; print it with `day()`. */
  date: string;
  /** Fight night 1 to 46, and the round's number inside that night. The site's night: 6 in the morning to 6 the next morning, Cairo. */
  night: number;
  inNight: number;
  minutes: number;
  winner: Side;
  /** Top to Support; anybody whose lane is not known comes last. `all` is blue, then red. */
  blue: Entry[];
  red: Entry[];
  all: Entry[];
  kills: { blue: number; red: number };
  /** The site's own MVP and ACE. `null` in the 34 rounds where it named none. */
  mvp: Entry | null;
  ace: Entry | null;
  /** The MVP, or in those 34 rounds the best (kills + assists) per death of the winners. This is whom the belt goes to. */
  best: Entry;
  /** Blue's chance in percent, as the site printed it before the round. Red's is 100 minus this. */
  odds: number | null;
  state: 'rated' | 'not rated' | 'voided';
  /** Played on Fearless. False: the group was on Normal or on another mode then, and the round took nothing from the list. */
  fearless: boolean;
}

/** `first` opened the line; `lane` beat the holder in their lane; `mvp` got it because the holder was not in the round. */
export type How = 'first' | 'lane' | 'mvp';
/** One holder of the belt, from the round they took it to the round they lost it. */
export interface Reign {
  /** 1 to 85. The first one opened the line, so the belt changed hands 84 times. */
  no: number;
  player: string;
  name: string;
  how: How;
  /** The round they took it in, and their own line in it (champion, score). */
  round: number;
  night: number;
  date: string;
  entry: Entry;
  /** Who had it before them. `beaten` is the old holder's line in that round, when they were in it. */
  from: string | null;
  fromName: string | null;
  beaten: Entry | null;
  /** Rounds they defended it. 0 means the very next round took it off them. */
  kept: number;
  /** All `null` while they still have it. `days` is from the night they took it to the night they lost it. */
  lostRound: number | null;
  lostDate: string | null;
  lostTo: string | null;
  lostToName: string | null;
  days: number | null;
}
/** What happened to the belt in one round. */
export interface BeltStep {
  round: number;
  before: string | null;
  after: string;
  result: How | 'defended';
  /** The reign that was running when the round ended. */
  reign: Reign;
}

export interface Meeting {
  round: number;
  date: string;
  mine: Entry;
  theirs: Entry;
  won: boolean;
}
/** Seen from the first player: `won` is theirs. `five` is newest first, `last` the newest, `list` oldest first. */
export interface Tally {
  won: number;
  lost: number;
  games: number;
  last: Meeting | null;
  five: Meeting[];
  list: Meeting[];
}
export interface HeadToHead {
  a: string;
  b: string;
  aName: string;
  bName: string;
  /** Same lane, other corner: a real fight. */
  lane: Tally;
  /** Other corner, any lane (the lane fights are in here too). */
  all: Tally;
  /** Same corner: `won` is won together. */
  together: Tally;
}
export interface Rival {
  player: string;
  name: string;
  tally: Tally;
}

export interface ChampCount {
  champ: Champ;
  games: number;
  won: number;
}
export interface Run {
  length: number;
  from: number;
  to: number;
  since: string;
  until: string;
}
export interface Times {
  player: string;
  name: string;
  times: number;
}
export interface Player {
  id: string;
  name: string;
  rating: number;
  /** Place on the Board. `null` until they have ten rated rounds. */
  rank: number | null;
  /** As on the Board: rated rounds only. Always print these three together. */
  games: number;
  won: number;
  lost: number;
  /** Every round they walked into, with the three that were not rated. This is the count for the belt ("26 rounds to get it"). */
  fought: number;
  kills: number;
  deaths: number;
  assists: number;
  mvps: number;
  aces: number;
  /** Fight nights they turned up for, and the first and last of them. */
  nights: number;
  first: string;
  last: string;
  /** The lane they fight in most, and their rounds in each. */
  lane: Lane | null;
  lanes: Record<Lane, number>;
  /** Their three most played, and the one that belongs on their poster (most played; a tie goes to one with a cut-out). */
  champs: ChampCount[];
  signature: ChampCount;
  /** Their finest round: a win with the most kills and assists over deaths. */
  best: Entry | null;
  /** Most wins in a row ever, wins in a row now, defeats in a row now, last five results newest first. */
  longestRun: Run | null;
  runNow: number;
  lossesNow: number;
  five: boolean[];
  belt: {
    /** Times they had it: `inLane` by beating the holder, `asMvp` without beating them. */
    times: number;
    inLane: number;
    asMvp: number;
    /** Most rounds they defended it in one reign, and in all of them together. */
    longest: number;
    defended: number;
    /** Whom they beat for it in lane, and who beat them for it in lane. */
    from: Times[];
    lostTo: Times[];
    has: boolean;
  };
}

export interface NightScore {
  player: string;
  name: string;
  gained: number;
  won: number;
  lost: number;
}
export interface Night {
  no: number;
  date: string;
  rounds: Round[];
  minutes: number;
  /** Everybody who fought that night, most rating gained first. */
  scores: NightScore[];
  /** Fighter of the night: most rating gained. When two gained the same: more wins, then more MVPs, then better scores. */
  star: NightScore | null;
  /** Who gained exactly as much as the star. Empty on 41 of the 46 nights, not on 24 December: print them together. */
  tied: NightScore[];
  /** The belt going in and coming out, and every change of hands that night. */
  holderIn: string | null;
  holderOut: string;
  moves: Reign[];
}

export type RecordKey = 'kills' | 'assists' | 'damage' | 'jump' | 'upset' | 'longest' | 'shortest' | 'rounds';
export interface RecordHeld {
  key: RecordKey;
  label: string;
  value: number;
  /** The number as it is printed: "48", "119.0k", "57 min", "+24". */
  show: string;
  /** Whoever did it first. For a round: the ten in it (upset: the five who won). For a night: who fought every round of it. */
  who: { player: string; name: string }[];
  champ: Champ | null;
  entry: Entry | null;
  round: Round | null;
  night: Night;
  date: string;
  /** The same number, reached again later by these. */
  also: Entry[];
}

export interface BoardRow {
  place: number;
  player: string;
  name: string;
  rating: number;
  games: number;
}
export interface Climb {
  player: string;
  name: string;
  before: BoardRow | null;
  after: BoardRow | null;
  /** `passed`: above them before the round, below them after it. `passedBy`: the other way round. */
  passed: BoardRow[];
  passedBy: BoardRow[];
}
export interface Fight {
  lane: Lane;
  blue: Entry;
  red: Entry;
  winner: Side;
  /** `a` is the blue fighter, `b` the red one. Only rounds before this one. */
  history: HeadToHead;
  /** The corner the holder stood in, when this was their lane. */
  belt: Side | null;
  /** Before a round: the round these two hang there as, seen from blue. `null`: they never stood against each other. */
  from?: Meeting | null;
}

/* ------------------------------------------------------------- unpacking */

/** The last one, the score, is not there in an answer from before 27 December 2026: then nobody played better than anybody. */
type PackedRow = [
  number,
  0 | 1,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number | null,
  number | null,
  0 | 1 | 2,
  (number | null)?,
];
interface Packed {
  champs: (string | [string, string])[];
  /** One sign per champion, in the same order: the lane a draft usually reaches for them in, 0 to 4, `-` when nobody said. */
  lanes?: string;
  cut: string[];
  people: [string, string, number, number | null, number, number][];
  rounds: [string, string, number, 0 | 1, number | null, 0 | 1 | 2, PackedRow[], (1 | undefined)?][];
  /** Somebody's second account, whose rounds are their main one's now: the old id, the main one. */
  same?: [string, string][];
}
/** What the server knows about this very moment. */
export interface LiveNow {
  v: number | null;
  phase: 'quiet' | 'door' | 'teams' | 'on' | 'over';
  lobby: string | null;
  here: string[];
  people: [string, string, number, number | null, number, number][];
  /** Who stands in which corner. From the server `lane` is the draw's (`null`: no draw) and `pick` the role they picked in the League lobby. `seen`
   *  makes one lane of it for everybody, with what the people here said and our guess for the rest. `sure`: the lobby said it, the draw or a person.
   *  Without it, it is the guess and is printed as one. */
  seats: LiveSeat[] | null;
  /** Where the seats come from: how everybody sits in the League lobby right now, the draw, who started the round, or its scoreboard. */ from?:
    | 'lobby'
    | 'draw'
    | 'start'
    | 'score'
    | null;
  odds: number | null;
  startedAt: string | null;
  game: string | null;
  me: string | null;
  signedIn: boolean;
  admin: boolean;
  roll: { url: string; body: unknown } | null;
  reroll: { url: string; body: unknown } | null;
  /** Signed in, but not tied to a player yet: the players this account may take, tonight's and the last twelve hours' (`/api/me/link`). */
  claimable?: string[];
  /** The server said who this is (`seen` fills it in), not a tap in this browser. */
  tied?: boolean;
  /** The fearless list. `null` or missing: it could not be read. */
  pool?: LivePool | null;
}
export interface LiveSeat {
  id: string;
  side: 0 | 1;
  lane: 0 | 1 | 2 | 3 | 4 | null;
  pick?: 0 | 1 | 2 | 3 | 4 | null;
  sure?: boolean;
}
/** `on` is false while the group plays Normal: `gone` is then what comes back when Fearless is picked again. */
export interface LivePool {
  on: boolean;
  since: string | null;
  rounds: number;
  /** Key, and the round that closed it (`Round.id`). */ gone: [string, string | null][];
  /** One round with a rule: only these champions, for both or for each corner. */ rule: {
    name: string;
    only: string[] | { blue: string[]; red: string[] } | null;
    blue?: string;
    red?: string;
  } | null;
}
const given = (globalThis as { __FIGHT?: { facts: Packed; live: LiveNow } }).__FIGHT;
/** The server knows this person: signed in, and tied to a player. */
export const TIED = !!given && given.live.me !== null;
/** Two accounts, one person: an old link, a name this browser kept or a seat in a lobby with the second account means the main one. */
const moved = new Map<string, string>(given?.facts.same ?? []),
  today = (id: string): string => moved.get(id) ?? id;
/** The same for all of what the server says about this moment. With both accounts in one lobby somebody else sits at the second one, so nobody is made one there. */
function asOne(l: LiveNow): LiveNow {
  if (!moved.size) return l;
  const all = new Set([...l.here, ...(l.seats ?? []).map((s) => s.id)]),
    one = (id: string) => (all.has(id) && all.has(today(id)) ? id : today(id));
  return {
    ...l,
    me: l.me && today(l.me),
    here: l.here.map(one),
    people: l.people.map(([id, ...rest]) => [one(id), ...rest]),
    seats: l.seats && l.seats.map((s) => ({ ...s, id: one(s.id) })),
    ...(l.claimable ? { claimable: [...new Set(l.claimable.map(today))] } : {}),
  };
}
/** Everybody else taps their own name once, and this browser keeps it. From then on it counts as if the server had said it. */
const kept = given && !TIED ? saved() : null,
  picked = kept && today(kept),
  mine =
    picked &&
    (given!.facts.people.some((p) => p[0] === picked) || given!.live.people.some((p) => p[0] === picked))
      ? picked
      : null;
const look = (live: LiveNow): LiveNow => {
  const l = asOne(live);
  return { ...l, me: l.me ?? (TIED ? null : mine), tied: l.me !== null };
};
/** The round is over, but the list of rounds does not have it yet. The page reads 'quiet' for those seconds and says that the result is coming. */
export const LATE: boolean =
  !!given && given.live.phase === 'over' && !given.facts.rounds.some((r) => r[0] === given.live.game);
/** `null` on the replay of 24 December. */
export const LIVE: LiveNow | null = !given
  ? null
  : // the result can be known a moment before the list of rounds has it. Then nothing has happened yet: never an older round in its place
    look(
      LATE
        ? { ...given.live, phase: 'quiet', lobby: null, here: [], seats: null, odds: null, game: null }
        : given.live,
    );
const raw = (given?.facts ?? packed) as unknown as Packed;

/** Everybody starts here. */
export const START = 1200;
/** Rated rounds before somebody has a place on the Board. */
export const SETTLED = 10;

/** All 173, in alphabetical order of their keys. */
export const champs: Champ[] = raw.champs.map((c) =>
  typeof c === 'string' ? { key: c, name: c } : { key: c[0], name: c[1] },
);
standIns(champs); // a champion without a painting never leaves a hole
/** The lane a draft usually reaches for them in. */
export const mainLane = new Map<string, Lane | null>(
  champs.map((c, i) => [c.key, LANES[Number(raw.lanes?.[i] ?? '-')] ?? null]),
);
const champBy = new Map<string, Champ>(
  champs.flatMap((c) => [
    [c.key.toLowerCase(), c],
    [c.name.toLowerCase(), c],
  ]),
);
/** By key or by name: `champ("KSante")` and `champ("K'Sante")` are the same. */
export function champ(keyOrName: string): Champ {
  const c = champBy.get(keyOrName.toLowerCase());
  if (!c) throw new Error(`no champion called ${keyOrName}`);
  return c;
}

// somebody who walks in for the first time has no round yet, but has a name and a rating
const people = [
  ...raw.people,
  ...(LIVE?.people ?? []).filter((p) => !raw.people.some((q) => q[0] === p[0])),
].map(([id, name, rating, rank, won, lost]) => ({ id, name, rating, rank, won, lost }));
const personOf = new Map(people.map((p) => [p.id, p]));
const idOf = new Map(
  people.flatMap((p) => [
    [p.id, p.id],
    [p.name.toLowerCase(), p.id],
  ]),
);
for (const [old, main] of moved) if (!idOf.has(old) && personOf.has(main)) idOf.set(old, main);
function idFor(nameOrId: string): string {
  const id = idOf.get(nameOrId) ?? idOf.get(nameOrId.toLowerCase());
  if (!id) throw new Error(`no player called ${nameOrId}`);
  return id;
}
const nameOf = (id: string): string => personOf.get(id)!.name;

const perDeath = (e: Entry) => (e.k + e.a) / (e.d || 1);
const laneNo = (e: Entry) => (e.lane ? LANES.indexOf(e.lane) : LANES.length),
  byLane = (x: Entry, y: Entry) => laneNo(x) - laneNo(y);
const STATES = ['rated', 'not rated', 'voided'] as const;

/** Oldest first. The order inside each night is proven by `data/order.mjs`. */
export const rounds: Round[] = (() => {
  const rating = new Map<string, number>(people.map((p) => [p.id, START]));
  const out: Round[] = [];
  let night = 0,
    inNight = 0;
  for (const [id, date, minutes, won, odds, state, rows, other] of raw.rounds) {
    if (out[out.length - 1]?.date !== date) {
      night += 1;
      inNight = 0;
    }
    inNight += 1;
    const no = out.length + 1,
      winner: Side = won === 0 ? 'blue' : 'red',
      blue: Entry[] = [],
      red: Entry[] = [],
      kills = { blue: 0, red: 0 };
    let mvp: Entry | null = null,
      ace: Entry | null = null;
    for (const r of rows) {
      // by number, not taken apart: 1460 rows, and this runs before the first picture
      const who = people[r[0]]!,
        side: Side = r[1] === 0 ? 'blue' : 'red',
        before = rating.get(who.id)!,
        change = r[11],
        after = before + (change ?? 0);
      const e: Entry = {
        player: who.id,
        name: who.name,
        round: no,
        side,
        won: side === winner,
        lane: LANES[r[2] % LANES.length] ?? null,
        guess: r[2] >= LANES.length,
        champ: champs[r[3]]!,
        k: r[4],
        d: r[5],
        a: r[6],
        damage: r[7],
        gold: r[8],
        cs: r[9],
        vision: r[10],
        before,
        change,
        after,
        mark: r[12] === 1 ? 'MVP' : r[12] === 2 ? 'ACE' : null,
        score: r[13] ?? null,
        duel: 0,
      };
      rating.set(who.id, after);
      kills[side] += e.k;
      (side === 'blue' ? blue : red).push(e);
      if (e.mark === 'MVP') mvp = e;
      else if (e.mark === 'ACE') ace = e;
    }
    blue.sort(byLane);
    red.sort(byLane);
    for (const x of blue) {
      const y = x.lane && red.find((e) => e.lane === x.lane);
      if (y && x.score !== null && y.score !== null && x.score !== y.score) {
        x.duel = x.score > y.score ? 1 : -1;
        y.duel = x.duel === 1 ? -1 : 1;
      }
    }
    const winners = winner === 'blue' ? blue : red;
    out.push({
      no,
      id,
      date,
      night,
      inNight,
      minutes,
      winner,
      blue,
      red,
      all: [...blue, ...red],
      kills,
      mvp,
      ace,
      best: mvp ?? winners.reduce((x, y) => (perDeath(y) > perDeath(x) ? y : x)),
      odds,
      state: STATES[state],
      fearless: other !== 1,
    });
  }
  return out;
})();
const roundAt = (round: Round | number): Round => {
  const r = typeof round === 'number' ? rounds[round - 1] : round;
  if (!r) throw new Error(`no round ${String(round)}`);
  return r;
};
const entriesBy = new Map<string, Entry[]>(people.map((p) => [p.id, []]));
for (const r of rounds) for (const e of r.all) entriesBy.get(e.player)!.push(e);

/** The night a moment belongs to: 6 in the morning to 6 the next morning, Cairo. */
/** Tonight's date: a night runs from six to six in the group's own time, as on the server. */
export const nightDate = (at = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(at - 6 * 3600000);

/* ------------------------------------------------------------- the lanes */

/** Somebody picked no role in the League lobby, or two of a side want the same one. This is how well each lane fits somebody: the lanes of the
 *  last rounds, the newest ones most, and the one they have just played tonight. On the 102 rounds up to 26 December it was right six times in
 *  ten, so it is a guess and is always printed as one. (By all rounds alike it was five in ten, and the draw was right five times in ten too.) */
const HALF = 12,
  fitted = new Map<string, number[]>();
function fits(id: string): number[] {
  const hit = fitted.get(id);
  if (hit) return hit;
  const mine = (entriesBy.get(id) ?? []).filter((e) => e.lane),
    n = mine.length,
    w = [0, 0, 0, 0, 0],
    tonight = nightDate(),
    last = mine[n - 1];
  let sum = 0;
  mine.forEach((e, i) => {
    const k = 0.5 ** ((n - 1 - i) / HALF);
    w[LANES.indexOf(e.lane!)]! += k;
    sum += k;
  });
  const out = w.map(
    (x, l) =>
      Math.log((x + 0.35) / (sum + 1.75)) +
      (last && LANES.indexOf(last.lane!) === l && rounds[last.round - 1]!.date === tonight ? 1 : 0),
  );
  fitted.set(id, out);
  return out;
}
/** Five people of one side, every lane once. What somebody here said counts first and the newest most. Then the role each of them picked in the
 *  League lobby, unless two want the same. Then the draw, for whoever picked none; as long as it is news it goes before the picks. The rest is the
 *  guess. When four are known the fifth is no guess any more. */
export function settle(
  ids: readonly string[],
  drawn: readonly (number | null)[],
  said: Sayings = {},
  picks: readonly (number | null)[] = [],
  news = false,
): { lane: 0 | 1 | 2 | 3 | 4; sure: boolean }[] {
  const at: (number | null)[] = ids.map(() => null),
    free = new Set([0, 1, 2, 3, 4]),
    take = (i: number, lane: number | null) => {
      if (at[i] === null && lane !== null && free.delete(lane)) at[i] = lane;
    },
    want = (i: number) => picks[i] ?? null;
  ids
    .map((id, i) => ({ i, s: said[id] }))
    .filter((x) => x.s)
    .sort((a, b) => b.s!.n - a.s!.n || (b.s!.by > a.s!.by ? 1 : -1))
    .forEach(({ i, s }) => take(i, s!.lane));
  if (news) drawn.forEach((lane, i) => take(i, lane));
  const waits = ids.map((_, i) => at[i] === null);
  ids.forEach((_, i) => {
    if (waits[i] && !ids.some((_, j) => j !== i && waits[j] && want(j) === want(i))) take(i, want(i));
  });
  drawn.forEach((lane, i) => {
    if (want(i) === null) take(i, lane);
  });
  // two want the same lane: one of them has it, whoever it fits better
  const open = ids.flatMap((_, i) => (at[i] === null ? [i] : [])),
    sure = at.map((l) => l !== null || open.length === 1),
    score = open.map((i) => fits(ids[i]!).map((x, l) => (l === want(i) ? x + 9 : x)));
  let best = [...free],
    top = -Infinity;
  const walk = (left: number[], out: number[], sum: number) => {
    if (out.length === open.length) {
      if (sum > top) {
        top = sum;
        best = out;
      }
      return;
    }
    for (const l of left)
      walk(
        left.filter((x) => x !== l),
        [...out, l],
        sum + score[out.length]![l]!,
      );
  };
  walk([...free], [], 0);
  return at.map((l, i) => ({ lane: (l ?? best[open.indexOf(i)]!) as 0, sure: sure[i]! }));
}
const seated = (l: LiveNow): LiveNow => {
  if (!l.seats || l.phase === 'over' || l.phase === 'quiet') return l;
  const said = heard(l.lobby, l.v, Object.fromEntries(l.seats.map((s) => [s.id, s.pick ?? null])));
  return {
    ...l,
    seats: ([0, 1] as const).flatMap((side) => {
      const five = l.seats!.filter((s) => s.side === side);
      if (five.length !== 5) return five;
      const at = settle(
        five.map((s) => s.id),
        five.map((s) => s.lane),
        said,
        five.map((s) => s.pick ?? null),
        l.from === 'draw',
      );
      return five.map((s, i): LiveSeat => ({ ...s, ...at[i]! }));
    }),
  };
};
/** What the server says, seen by whoever is looking here, with a lane for everybody. */
export const seen = (l: LiveNow): LiveNow => seated(look(l));
if (LIVE) {
  if (LIVE.phase === 'over') forget();
  else upTo(rounds.length);
  LIVE.seats = seated(LIVE).seats;
}

/** Every round somebody fought, oldest first. */
export const entries = (who: string, before = Infinity): Entry[] => {
  const mine = entriesBy.get(idFor(who))!;
  return before === Infinity ? [...mine] : mine.filter((e) => e.round < before);
};
export const entryIn = (who: string, round: Round | number): Entry | null => {
  const id = idFor(who);
  return roundAt(round).all.find((e) => e.player === id) ?? null;
};

/* --------------------------------------------------------------- the belt */

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/**
 * One belt. The rule, whole:
 * the holder is in the round and wins, they keep it; they lose, the one in that lane has it;
 * they are not in the round, its MVP has it. So it is at stake in every single round.
 * (They lost, and League never saved who stood in their lane: the MVP has it. That happened once, in round 5. A guess gives nobody the belt.)
 */
export function runBelt(list: readonly Round[]): { reigns: Reign[]; steps: BeltStep[] } {
  const reigns: Reign[] = [],
    steps: BeltStep[] = [];
  for (const r of list) {
    const now = reigns[reigns.length - 1] ?? null;
    const old = now ? (r.all.find((e) => e.player === now.player) ?? null) : null;
    if (now && old?.won) {
      now.kept += 1;
      steps.push({ round: r.no, before: now.player, after: now.player, result: 'defended', reign: now });
      continue;
    }
    const rival =
      old?.lane && !old.guess
        ? (r.all.find((e) => e.side !== old.side && e.lane === old.lane && !e.guess) ?? null)
        : null;
    const next = rival ?? r.best,
      how: How = !now ? 'first' : rival ? 'lane' : 'mvp';
    if (now)
      Object.assign(now, {
        lostRound: r.no,
        lostDate: r.date,
        lostTo: next.player,
        lostToName: next.name,
        days: daysBetween(now.date, r.date),
      });
    const reign: Reign = {
      no: reigns.length + 1,
      player: next.player,
      name: next.name,
      how,
      round: r.no,
      night: r.night,
      date: r.date,
      entry: next,
      from: now?.player ?? null,
      fromName: now?.name ?? null,
      beaten: old,
      kept: 0,
      lostRound: null,
      lostDate: null,
      lostTo: null,
      lostToName: null,
      days: null,
    };
    reigns.push(reign);
    steps.push({ round: r.no, before: now?.player ?? null, after: next.player, result: how, reign });
  }
  return { reigns, steps };
}
const belt = runBelt(rounds);
/** Every reign, oldest first. */
export const reigns: Reign[] = belt.reigns;
/** One per round, same order as `rounds`. */
export const beltSteps: BeltStep[] = belt.steps;
export const beltIn = (round: Round | number): BeltStep => beltSteps[roundAt(round).no - 1]!;
/** The belt today. */
export const holder: Reign = reigns[reigns.length - 1]!;
/** Who walked into this round with it. `null` only for the very first round. */
export const holderBefore = (round: Round | number): Reign | null => {
  const no = roundAt(round).no;
  let last: Reign | null = null;
  for (const r of reigns) {
    if (r.round >= no) break;
    last = r;
  }
  return last;
};

/* -------------------------------------------------------- pairs of players */

function tallyOf(list: Meeting[]): Tally {
  const won = list.filter((m) => m.won).length;
  return {
    won,
    lost: list.length - won,
    games: list.length,
    last: list[list.length - 1] ?? null,
    five: list.slice(-5).reverse(),
    list,
  };
}
export function headToHead(a: string, b: string, before = Infinity): HeadToHead {
  const A = idFor(a),
    B = idFor(b),
    lane: Meeting[] = [],
    all: Meeting[] = [],
    together: Meeting[] = [];
  if (A !== B)
    for (const mine of entries(A, before)) {
      const r = roundAt(mine.round),
        theirs = r.all.find((e) => e.player === B);
      if (!theirs || r.state === 'voided') continue; // a round a host took out counts for nothing
      const m: Meeting = { round: r.no, date: r.date, mine, theirs, won: mine.won };
      if (theirs.side === mine.side) {
        together.push(m);
        continue;
      }
      all.push(m);
      if (mine.lane && mine.lane === theirs.lane) lane.push(m);
    }
  return {
    a: A,
    b: B,
    aName: nameOf(A),
    bName: nameOf(B),
    lane: tallyOf(lane),
    all: tallyOf(all),
    together: tallyOf(together),
  };
}
/** The round two people stand across from each other in: the last one in the same lane, else the last one on opposite sides. `null`: they never stood
 *  against each other. Whoever shows two people face to face takes both champions from it. One champion from this round and one from that is a fight that never was. */
export const facedIn = (h: HeadToHead): Meeting | null => h.lane.last ?? h.all.last;
/** Everybody they met in lane, most meetings first. */
export function rivals(who: string, before = Infinity): Rival[] {
  const met = new Map<string, Meeting[]>();
  for (const mine of entries(who, before)) {
    if (!mine.lane) continue;
    const r = roundAt(mine.round),
      theirs = r.all.find((e) => e.side !== mine.side && e.lane === mine.lane);
    if (!theirs || r.state === 'voided') continue;
    met.set(theirs.player, [
      ...(met.get(theirs.player) ?? []),
      { round: r.no, date: r.date, mine, theirs, won: mine.won },
    ]);
  }
  return [...met]
    .map(([id, list]) => ({ player: id, name: nameOf(id), tally: tallyOf(list) }))
    .sort((x, y) => y.tally.games - x.tally.games || y.tally.last!.round - x.tally.last!.round);
}
/** Meetings in lane before two people are a story. */
export const A_STORY = 3;
/** The one they lose to most in lane: three meetings or more, and behind in them. `null` when nobody is. */
export const nemesis = (who: string, before = Infinity): Rival | null =>
  rivals(who, before)
    .filter((r) => r.tally.games >= A_STORY && r.tally.lost > r.tally.won)
    .sort(
      (x, y) =>
        y.tally.lost - x.tally.lost || x.tally.won - y.tally.won || y.tally.last!.round - x.tally.last!.round,
    )[0] ?? null;
/** The one they beat most in lane: three meetings or more, and ahead in them. `null` when nobody is. */
export const favourite = (who: string, before = Infinity): Rival | null =>
  rivals(who, before)
    .filter((r) => r.tally.games >= A_STORY && r.tally.won > r.tally.lost)
    .sort(
      (x, y) =>
        y.tally.won - x.tally.won || x.tally.lost - y.tally.lost || y.tally.last!.round - x.tally.last!.round,
    )[0] ?? null;

/* ----------------------------------------------------------------- players */

const boards = new Map<number, BoardRow[]>();
/** The Board as the site prints it: ten rated rounds or more, best rating first. */
export function board(before = Infinity): BoardRow[] {
  const known = boards.get(before);
  if (known) return known;
  const rows = people
    .map((p) => {
      let games = 0,
        rating = START;
      for (const e of entriesBy.get(p.id)!) {
        if (e.round >= before) break;
        if (e.change !== null) {
          games += 1;
          rating = e.after;
        }
      }
      return { player: p.id, name: p.name, games, rating, rank: p.rank };
    })
    .filter((r) => r.games >= SETTLED)
    .sort((a, b) => b.rating - a.rating || (a.rank ?? 99) - (b.rank ?? 99))
    .map((r, i) => ({ place: i + 1, player: r.player, name: r.name, rating: r.rating, games: r.games }));
  boards.set(before, rows);
  return rows;
}

const timesOf = (list: { player: string; name: string }[]): Times[] => {
  const n = new Map<string, Times>();
  for (const x of list) {
    const t = n.get(x.player);
    if (t) t.times += 1;
    else n.set(x.player, { player: x.player, name: x.name, times: 1 });
  }
  return [...n.values()].sort((a, b) => b.times - a.times);
};
const worth = (e: Entry) => e.k + e.a - e.d;
const none: Reign[] = [];
const reignsBy = new Map<string, Reign[]>();
for (const r of reigns) {
  const his = reignsBy.get(r.player);
  if (his) his.push(r);
  else reignsBy.set(r.player, [r]);
}
/** One player as they stood before a round, or today. */
export function playerAt(who: string, before = Infinity): Player {
  const id = idFor(who),
    info = personOf.get(id)!,
    today = before === Infinity;
  const lanes: Record<Lane, number> = { Top: 0, Jungle: 0, Mid: 0, ADC: 0, Support: 0 },
    by = new Map<string, ChampCount & { top: number }>(),
    results: boolean[] = [];
  let won = 0,
    lost = 0,
    kills = 0,
    deaths = 0,
    assists = 0,
    mvps = 0,
    aces = 0,
    nightsIn = 0,
    lastNight = 0,
    first = '',
    last = '',
    rating = START;
  let from = 0,
    runNow = 0,
    lossesNow = 0,
    longestRun: Run | null = null,
    finest: Entry | null = null;
  for (const e of entriesBy.get(id)!) {
    if (e.round >= before) break;
    const r = rounds[e.round - 1]!,
      c = by.get(e.champ.key) ?? { champ: e.champ, games: 0, won: 0, top: -Infinity };
    kills += e.k;
    deaths += e.d;
    assists += e.a;
    rating = e.after;
    results.push(e.won);
    last = r.date;
    if (!first) first = r.date;
    if (e.change !== null) {
      if (e.won) won += 1;
      else lost += 1;
    }
    if (e.mark === 'MVP') mvps += 1;
    else if (e.mark === 'ACE') aces += 1;
    if (r.night !== lastNight) {
      nightsIn += 1;
      lastNight = r.night;
    }
    if (e.lane) lanes[e.lane] += 1;
    c.games += 1;
    c.top = Math.max(c.top, worth(e));
    by.set(e.champ.key, c);
    if (!e.won) {
      runNow = 0;
      lossesNow += 1;
      continue;
    }
    c.won += 1;
    lossesNow = 0;
    if (runNow === 0) from = e.round;
    runNow += 1;
    if (runNow > (longestRun?.length ?? 0))
      longestRun = { length: runNow, from, to: e.round, since: rounds[from - 1]!.date, until: r.date };
    if (!finest || worth(e) > worth(finest)) finest = e;
  }
  if (today) {
    won = info.won;
    lost = info.lost;
    rating = info.rating;
  }
  const lane = LANES.reduce<Lane | null>((most, l) => (lanes[l] > (most ? lanes[most] : 0) ? l : most), null),
    cut = (c: ChampCount) => (painted(c.champ.key) ? 1 : 0);
  const played = [...by.values()]
    .sort((a, b) => b.games - a.games || cut(b) - cut(a) || b.won - a.won || b.top - a.top)
    .slice(0, 3)
    .map((c): ChampCount => ({ champ: c.champ, games: c.games, won: c.won }));

  const had = (reignsBy.get(id) ?? none).filter((r) => r.round < before),
    inLane = had.filter((r) => r.how === 'lane'),
    over = (r: Reign) => r.lostRound !== null && r.lostRound < before;
  const kept = had.map((r) => (over(r) || today ? r.kept : before - 1 - r.round));
  return {
    id,
    name: info.name,
    rating,
    rank: today ? info.rank : (board(before).find((b) => b.player === id)?.place ?? null),
    games: won + lost,
    won,
    lost,
    fought: results.length,
    kills,
    deaths,
    assists,
    mvps,
    aces,
    nights: nightsIn,
    first,
    last,
    lane,
    lanes,
    champs: played,
    signature: played[0] ?? { champ: NEW, games: 0, won: 0 },
    best: finest,
    longestRun,
    runNow,
    lossesNow,
    five: results.slice(-5).reverse(),
    belt: {
      times: had.length,
      inLane: inLane.length,
      asMvp: had.length - inLane.length,
      longest: Math.max(0, ...kept),
      defended: kept.reduce((n, k) => n + k, 0),
      from: timesOf(inLane.map((r) => ({ player: r.from!, name: r.fromName! }))),
      lostTo: timesOf(
        had
          .filter((r) => over(r) && reigns[r.no]!.how === 'lane')
          .map((r) => ({ player: r.lostTo!, name: r.lostToName! })),
      ),
      has: had.length > 0 && !over(had[had.length - 1]!),
    },
  };
}
/** Most rounds first. */
export const players: Player[] = people.map((p) => playerAt(p.id));
const playerBy = new Map(players.map((p) => [p.id, p]));
/** By name or by id, as of today. */
export const player = (nameOrId: string): Player => playerBy.get(idFor(nameOrId))!;

export function climb(who: string, round: Round | number): Climb {
  const id = idFor(who),
    no = roundAt(round).no,
    was = board(no),
    is = board(no + 1);
  const before = was.find((r) => r.player === id) ?? null,
    after = is.find((r) => r.player === id) ?? null;
  const both =
    before && after
      ? is
          .filter((r) => r.player !== id)
          .flatMap((r) => {
            const w = was.find((x) => x.player === r.player);
            return w ? [{ row: r, was: w.place < before.place, is: r.place < after.place }] : [];
          })
      : [];
  return {
    player: id,
    name: nameOf(id),
    before,
    after,
    passed: both.filter((x) => x.was && !x.is).map((x) => x.row),
    passedBy: both.filter((x) => !x.was && x.is).map((x) => x.row),
  };
}

/* -------------------------------------------------------- rounds and nights */

/** The five lane fights of a round, Top to Support. A lane with somebody unknown in it is left out. */
export function fightsOf(round: Round | number): Fight[] {
  const r = roundAt(round),
    had = holderBefore(r);
  return LANES.flatMap((lane): Fight[] => {
    const blue = r.blue.find((e) => e.lane === lane),
      red = r.red.find((e) => e.lane === lane);
    if (!blue || !red) return [];
    return [
      {
        lane,
        blue,
        red,
        winner: r.winner,
        history: headToHead(blue.player, red.player, r.no),
        belt: had?.player === blue.player ? 'blue' : had?.player === red.player ? 'red' : null,
      },
    ];
  });
}

const byNight: Round[][] = [];
for (const r of rounds) (byNight[r.night - 1] ??= []).push(r);
/** Oldest first. */
export const nights: Night[] = byNight.map((list, i) => {
  const no = i + 1,
    sum = new Map<string, NightScore & { mvps: number; worth: number }>();
  for (const r of list)
    for (const e of r.all) {
      const s = sum.get(e.player) ?? {
        player: e.player,
        name: e.name,
        gained: 0,
        won: 0,
        lost: 0,
        mvps: 0,
        worth: 0,
      };
      s.gained += e.change ?? 0;
      if (e.won) s.won += 1;
      else s.lost += 1;
      s.mvps += e.mark === 'MVP' ? 1 : 0;
      s.worth += worth(e);
      sum.set(e.player, s);
    }
  const scores = [...sum.values()]
    .sort((a, b) => b.gained - a.gained || b.won - a.won || b.mvps - a.mvps || b.worth - a.worth)
    .map((s): NightScore => ({ player: s.player, name: s.name, gained: s.gained, won: s.won, lost: s.lost }));
  const steps = list.map((r) => beltIn(r));
  return {
    no,
    date: list[0]!.date,
    rounds: list,
    minutes: list.reduce((n, r) => n + r.minutes, 0),
    scores,
    star: scores[0]!.gained > 0 ? scores[0]! : null,
    tied: scores.slice(1).filter((x) => x.gained === scores[0]!.gained),
    holderIn: steps[0]!.before,
    holderOut: steps[steps.length - 1]!.after,
    moves: steps.filter((s) => s.result !== 'defended').map((s) => s.reign),
  };
});
export const nightOf = (round: Round | number): Night => nights[roundAt(round).night - 1]!;

/* ------------------------------------------------------------------- words */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "2026-12-24" is "24 December"; `short` is "24 Dec"; `full` is "Thursday 24 December". */
export function day(date: string, how: 'plain' | 'short' | 'full' = 'plain'): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number],
    month = MONTHS[m - 1]!;
  if (how === 'short') return `${d} ${month.slice(0, 3)}`;
  return how === 'full'
    ? `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!} ${d} ${month}`
    : `${d} ${month}`;
}
/** "10/10/7" */
export const score = (e: { k: number; d: number; a: number }): string => `${e.k}/${e.d}/${e.a}`;
/** 9 is "+9", -10 is "-10". */
export const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));
/** 119000 is "119.0k". */
export const thousands = (n: number): string => `${(n / 1000).toFixed(1)}k`;

const laneWord = (lane: Lane): string =>
  lane === 'ADC'
    ? 'as ADC'
    : lane === 'Support'
      ? 'as support'
      : lane === 'Jungle'
        ? 'in the jungle'
        : `in the ${lane.toLowerCase()} lane`;
/** How somebody came to the belt, in one true sentence: "Won it from TopGap in the mid lane." */
export function tookIt(r: Reign): string {
  const title = roundAt(r.round).mvp ? 'MVP of the round' : 'best of the winners';
  if (r.how === 'first') return `First holder ever, ${title}.`;
  if (r.how === 'lane') return `Won it from ${r.fromName} ${laneWord(r.entry.lane!)}.`;
  return r.beaten
    ? `${r.fromName} lost, League never saved who stood in that lane, so the ${title} got it.`
    : `${r.fromName} was not there, so the ${title} got it.`;
}
/** Two people in lane so far: "First time in lane.", "3 each in lane.", "Syndrome Axes leads 12 to 3 in lane." */
export function inLane(h: HeadToHead): string {
  const { won, lost, games } = h.lane;
  if (games === 0) return 'First time in lane.';
  return won === lost
    ? `${won} each in lane.`
    : `${won > lost ? h.aName : h.bName} leads ${Math.max(won, lost)} to ${Math.min(won, lost)} in lane.`;
}

/* ----------------------------------------------------------------- records */

export const records: RecordHeld[] = (() => {
  const out: RecordHeld[] = [],
    ids = (list: Entry[]) => list.map((e) => ({ player: e.player, name: e.name }));
  const fighter = (
    key: RecordKey,
    label: string,
    pick: (e: Entry) => number,
    show: (n: number) => string,
  ) => {
    let value = -Infinity,
      hit: Entry[] = [];
    for (const r of rounds)
      for (const x of r.all) {
        const v = pick(x);
        if (v > value) {
          value = v;
          hit = [x];
        } else if (v === value) hit.push(x);
      }
    const e = hit[0]!,
      round = roundAt(e.round);
    out.push({
      key,
      label,
      value,
      show: show(value),
      who: ids([e]),
      champ: e.champ,
      entry: e,
      round,
      night: nightOf(round),
      date: round.date,
      also: hit.slice(1),
    });
  };
  fighter('kills', 'Most kills in a round', (e) => e.k, String);
  fighter('assists', 'Most assists in a round', (e) => e.a, String);
  fighter('damage', 'Most damage in a round', (e) => e.damage, thousands);
  fighter('jump', 'Biggest jump in one round', (e) => e.change ?? -Infinity, signed);
  const whole = (key: RecordKey, label: string, round: Round, value: number, show: string, who = round.all) =>
    out.push({
      key,
      label,
      value,
      show,
      who: ids(who),
      champ: null,
      entry: null,
      round,
      night: nightOf(round),
      date: round.date,
      also: [],
    });
  const finished = rounds.filter((r) => r.state !== 'voided'),
    first = (better: (a: Round, b: Round) => boolean, of = finished) =>
      of.reduce((best, r) => (better(r, best) ? r : best));
  const chance = (r: Round) => (r.winner === 'blue' ? r.odds! : 100 - r.odds!),
    upset = first(
      (a, b) => chance(a) < chance(b),
      finished.filter((r) => r.odds !== null),
    );
  whole(
    'upset',
    'Biggest upset',
    upset,
    chance(upset),
    `${chance(upset)}%`,
    upset.all.filter((e) => e.won),
  );
  const longest = first((a, b) => a.minutes > b.minutes),
    shortest = first((a, b) => a.minutes < b.minutes);
  whole('longest', 'Longest round', longest, longest.minutes, `${longest.minutes} min`);
  whole('shortest', 'Shortest round', shortest, shortest.minutes, `${shortest.minutes} min`);
  const night = nights.reduce((best, n) => (n.rounds.length > best.rounds.length ? n : best));
  out.push({
    key: 'rounds',
    label: 'Most rounds in one night',
    value: night.rounds.length,
    show: String(night.rounds.length),
    who: night.scores
      .filter((s) => s.won + s.lost === night.rounds.length)
      .map((s) => ({ player: s.player, name: s.name })),
    champ: null,
    entry: null,
    round: null,
    night,
    date: night.date,
    also: [],
  });
  return out;
})();
export const record = (key: RecordKey): RecordHeld => records.find((r) => r.key === key)!;

/* ---------------------------------------------------------------- the demo */

export interface Demo {
  /** Weeeehaa: red corner, mid. */
  you: Entry;
  /** `round.blue` and `round.red` are Top to Support with champion, score, rating before and after, MVP and ACE. */
  round: Round;
  night: Night;
  /** Rounds 1 and 2 of the same night. */
  earlier: Round[];
  /** Top to Support, with the history before this round. */
  fights: Fight[];
  /** Who walked in with the belt, who walked out with it, and in which lane it changed hands. */
  belt: { before: Reign; after: Reign; lane: Lane; result: BeltStep['result'] };
  /** Weeeehaa on the Board before and after, and who they passed. */
  board: Climb;
  /** All ten as they stood when the round began, by player id. */
  before: Record<string, Player>;
}
/** Everybody as they stood before a round, also whoever sat it out: the one who looks is not always one of the ten. */
const beforeAll = (no: number): Record<string, Player> =>
  Object.fromEntries(players.map((p) => [p.id, playerAt(p.id, no)]));
/* ------------------------------------------------------------------ who stands there as whom */

/** Somebody as one of the champions they really played here. `last` and `best` are missing for somebody who never fought. */
export interface Look {
  champ: Champ;
  games: number;
  won: number;
  last: Entry | null;
  best: Entry | null;
}
const looked = new Map<string, Look[]>();
/** Nobody belongs to one champion. Every champion somebody played here that has a painting, the latest first, so anything that
 *  shows a person without a finished round behind it can show another one the next time. Never empty. */
export function looks(who: string): Look[] {
  let id = who;
  try {
    id = idFor(who);
  } catch {
    return [{ champ: NEW, games: 0, won: 0, last: null, best: null }];
  }
  const hit = looked.get(id);
  if (hit) return hit;
  const by = new Map<string, Look>();
  for (const e of entries(id)) {
    const l = by.get(e.champ.key) ?? { champ: e.champ, games: 0, won: 0, last: e, best: null };
    l.games += 1;
    if (e.won) l.won += 1;
    l.last = e;
    if (!l.best || worth(e) > worth(l.best)) l.best = e;
    by.set(e.champ.key, l);
  }
  const all = [...by.values()],
    drawn = all.filter((l) => painted(l.champ.key)).sort((a, b) => b.last!.round - a.last!.round),
    most = all.sort((a, b) => b.games - a.games)[0] ?? {
      champ: NEW,
      games: 0,
      won: 0,
      last: null,
      best: null,
    };
  const out = drawn.length ? drawn : [most];
  looked.set(id, out);
  return out;
}
const salt = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Another number after every round and on every new night, the same on all ten screens. */
const TURN = rounds.length + Math.floor((Date.now() - 4 * 3600000) / 86400000),
  casts = new Map<string, Map<string, Look>>();
/** The people of tonight, first come first: everybody as one of their champions, no champion twice. Somebody who comes later changes nobody. `not`: champions that
 *  hang there already. */
export function cast(ids: readonly string[], not: readonly string[] = []): Map<string, Look> {
  const key = [...ids, '|', ...not].join(),
    hit = casts.get(key);
  if (hit) return hit;
  const out = new Map<string, Look>(),
    taken = new Set<string>(not);
  for (const id of ids) {
    if (out.has(id)) continue;
    const l = looks(id),
      n = l.length,
      at = salt(id) + TURN;
    let pick = l[at % n]!;
    for (let i = 0; i < n; i++) {
      const x = l[(at + i) % n]!;
      if (!taken.has(x.champ.key)) {
        pick = x;
        break;
      }
    }
    taken.add(pick.champ.key);
    out.set(id, pick);
  }
  casts.set(key, out);
  return out;
}

/** The posters of a round nobody has picked for yet. The two of a lane hang there as in the last round they really stood against each other. Is one of those two champions
 *  on the card already, then as in the round before that one, and so on: no champion twice if it can be helped. Whoever has the fewest such rounds goes first. */
function billed(pairs: readonly (readonly [string, string])[]): {
  as: Map<string, Champ>;
  from: (Meeting | null)[];
} {
  const as = new Map<string, Champ>(),
    taken = new Set<string>(),
    from: (Meeting | null)[] = pairs.map(() => null);
  const met = pairs
    .map(([a, b], i) => {
      const h = headToHead(a, b);
      return { i, list: (h.lane.games ? h.lane : h.all).list };
    })
    .filter((x) => x.list.length)
    .sort((x, y) => x.list.length - y.list.length || x.i - y.i);
  for (const { i, list } of met) {
    const m =
      [...list].reverse().find((x) => !taken.has(x.mine.champ.key) && !taken.has(x.theirs.champ.key)) ??
      list[list.length - 1]!;
    from[i] = m;
    for (const e of [m.mine, m.theirs]) {
      as.set(e.player, e.champ);
      taken.add(e.champ.key);
    }
  }
  return { as, from };
}
/** The same round with all five lanes on both sides, for a scoreboard that did not say who stood where. */
function whole(r: Round): Round {
  if (fightsOf(r).length === 5) return r;
  const side = (list: Entry[]) => {
    const l = settle(
      list.map((e) => e.player),
      list.map((e) => (e.lane ? LANES.indexOf(e.lane) : null)),
    );
    return list.map((e, i): Entry => ({ ...e, lane: LANES[l[i]!.lane]! })).sort(byLane);
  };
  const blue = side(r.blue),
    red = side(r.red),
    all = [...blue, ...red],
    same = (e: Entry | null) => (e ? all.find((x) => x.player === e.player)! : null);
  return { ...r, blue, red, all, mvp: same(r.mvp), ace: same(r.ace), best: same(r.best)! };
}
/** A round that is not over yet: ten people, their corners, nothing else known. Nobody's champion is known, so the two of a lane stand there as the last time
 *  they met (`billed`), and whoever never met the one across as a champion they really played: another one every round. While people still arrive nobody has a corner: the ten of the last round keep the
 *  places warm, and no page shows them as tonight's. */
function unfinished(live: LiveNow): Demo {
  const no = rounds.length + 1,
    date = nightDate(),
    last = nights[nights.length - 1],
    same = last?.date === date,
    earlier = same ? last.rounds : [];
  const ten = live.seats
    ? live.seats.map((s) => ({ id: s.id, side: s.side, lane: s.lane! as number }))
    : whole(rounds[rounds.length - 1]!).all.map((e) => ({
        id: e.player,
        side: e.side === 'red' ? 1 : 0,
        lane: LANES.indexOf(e.lane!),
      }));
  const lanes = LANES.map(
      (_, l) =>
        [0, 1].map((side) => ten.find((s) => s.side === side && s.lane === l)!.id) as [string, string],
    ),
    { as: met, from } = live.seats ? billed(lanes) : { as: new Map<string, Champ>(), from: [] };
  const as = cast(
      [...live.here, ...ten.map((s) => s.id)].filter((id) => !met.has(id)),
      [...met.values()].map((c) => c.key),
    ),
    all = ten.map((s): Entry => {
      const p = player(s.id);
      return {
        player: p.id,
        name: p.name,
        round: no,
        side: s.side ? 'red' : 'blue',
        won: false,
        lane: LANES[s.lane]!,
        guess: false,
        champ: met.get(p.id) ?? as.get(p.id)!.champ,
        k: 0,
        d: 0,
        a: 0,
        damage: 0,
        gold: 0,
        cs: 0,
        vision: null,
        before: p.rating,
        change: null,
        after: p.rating,
        mark: null,
        score: null,
        duel: 0,
      };
    });
  const blue = all.filter((e) => e.side === 'blue').sort(byLane),
    red = all.filter((e) => e.side === 'red').sort(byLane),
    had = holder.player;
  const round: Round = {
    no,
    id: live.lobby ?? 'now',
    date,
    night: nights.length + (same ? 0 : 1),
    inNight: earlier.length + 1,
    minutes: 0,
    winner: 'blue',
    blue,
    red,
    all: [...blue, ...red],
    kills: { blue: 0, red: 0 },
    mvp: null,
    ace: null,
    best: all[0]!,
    odds: live.odds,
    state: 'rated',
    fearless: live.pool?.on ?? true,
  };
  const you = all.find((e) => e.player === live.me) ?? all.find((e) => e.player === had) ?? all[0]!,
    row = board().find((r) => r.player === you.player) ?? null;
  return {
    you,
    round,
    earlier,
    night: same
      ? last
      : {
          no: round.night,
          date,
          rounds: [],
          minutes: 0,
          scores: [],
          star: null,
          tied: [],
          holderIn: had,
          holderOut: had,
          moves: [],
        },
    fights: LANES.map((lane, i): Fight => {
      const b = blue.find((e) => e.lane === lane)!,
        r = red.find((e) => e.lane === lane)!;
      return {
        lane,
        blue: b,
        red: r,
        winner: 'blue',
        from: from[i] ?? null,
        history: headToHead(b.player, r.player),
        belt: had === b.player ? 'blue' : had === r.player ? 'red' : null,
      };
    }),
    belt: {
      before: holder,
      after: holder,
      lane: all.find((e) => e.player === had)?.lane ?? 'Mid',
      result: 'defended',
    },
    board: { player: you.player, name: you.name, before: row, after: row, passed: [], passedBy: [] },
    before: Object.fromEntries(players.map((p) => [p.id, p])),
  };
}
export const demo: Demo = (() => {
  if (LIVE && LIVE.phase !== 'quiet' && LIVE.phase !== 'over') return unfinished(LIVE);
  if (LIVE) {
    // the round that just ended, or the last one there was
    const round = whole(rounds.find((r) => r.id === LIVE.game) ?? rounds[rounds.length - 1]!),
      night = nightOf(round),
      step = beltIn(round);
    const you = (LIVE.me ? entryIn(LIVE.me, round) : null) ?? entryIn(step.after, round) ?? round.best;
    return {
      you,
      round,
      night,
      earlier: night.rounds.filter((r) => r.no < round.no),
      fights: fightsOf(round),
      belt: {
        before: holderBefore(round) ?? step.reign,
        after: step.reign,
        lane: entryIn(step.after, round)?.lane ?? 'Mid',
        result: step.result,
      },
      board: climb(you.player, round),
      before: beforeAll(round.no),
    };
  }
  const night = nights[nights.length - 1]!,
    round = night.rounds[2]!,
    step = beltIn(round),
    you = entryIn('Weeeehaa', round)!;
  return {
    you,
    round,
    night,
    earlier: night.rounds.slice(0, 2),
    fights: fightsOf(round),
    belt: {
      before: holderBefore(round)!,
      after: step.reign,
      lane: step.reign.entry.lane!,
      result: step.result,
    },
    board: climb(you.player, round),
    before: beforeAll(round.no),
  };
})();
