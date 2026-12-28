/**
 * The evening everything runs on. The site and the Corner read the same state, so they always show the same moment.
 * On the real site this state comes from the server (who is in the lobby, the teams, the round started, the scoreboard,
 * and what players throw). Here it replays 24 December, round 3. Real: people, teams, champions, scores, ratings, belt.
 * Made up: who arrived when, who threw what.
 */
import { useSyncExternalStore } from 'react';
import {
  cast,
  demo,
  entries,
  headToHead,
  LANES,
  LIVE,
  player,
  rounds,
  type Champ,
  type Entry,
  type Lane,
  type Side,
} from './data/facts';

/** quiet: nobody is here. door: people arrive. teams: the draw, lane by lane. ready: teams are set, loading.
 *  on: the round is being played. over: the scoreboard is in. again: who stays for the next one. */
export type Phase = 'quiet' | 'door' | 'teams' | 'ready' | 'on' | 'over' | 'again';
export const PHASES: Phase[] = ['quiet', 'door', 'teams', 'ready', 'on', 'over', 'again'];
export interface Seat {
  id: string;
  name: string;
  champ: string;
  champName: string;
  lane: Lane /** The lane is no guess: the League lobby said it, the draw, the scoreboard, or one of the people here. */;
  sure: boolean;
  side: Side;
  entry: Entry;
}
export interface Thrown {
  by: string;
  to: string;
  hits: number;
  at: number;
}
export interface Night {
  phase: Phase;
  since: number;
  /** Who is in the lobby, first come first. */ here: string[];
  /** Lanes already drawn, 0 to 5. Your own lane comes last. */ drawn: Lane[];
  /** Hits on each face this round, and who threw them. */ hits: Record<string, number>;
  from: Record<string, Record<string, number>>;
  /** Marks on each poster, as the booth stores them. */ marks: Record<string, unknown>;
  /** Who got you, as you pressed it. */ gotYou: Record<string, number>;
  /** Newest first, 12 at most. */ log: Thrown[];
  /** Best single count this round. */ best: Thrown | null;
  /** Back in the lobby after the round. */ back: string[];
}
const board = rounds.find((r) => r.no === demo.round.no),
  certain = (id: string): boolean =>
    board
      ? !!board.all.find((x) => x.player === id)?.lane
      : !LIVE?.seats || !!LIVE.seats.find((x) => x.id === id)?.sure;
const seat = (e: Entry): Seat => ({
  id: e.player,
  name: e.name,
  champ: e.champ.key,
  champName: e.champ.name,
  lane: e.lane!,
  sure: certain(e.player),
  side: e.side,
  entry: e,
});
export const seats: Seat[] = demo.fights.flatMap((f) => [seat(f.blue), seat(f.red)]);
/** Somebody who is not one of the ten: they stand there as the champion and the lane they play most. */
const standIn = (id: string): Seat => {
  const p = player(id),
    e: Entry = {
      ...demo.round.all[0]!,
      player: p.id,
      name: p.name,
      side: 'red',
      won: false,
      lane: p.lane ?? 'Mid',
      champ: cast([id]).get(id)!.champ,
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
  return seat(e);
};
export const seatOf = (id: string) => seats.find((s) => s.id === id) ?? standIn(id);
/** We know who is looking (`data/me.ts`: signed in, or tapped their name once), and whether that is one of the ten of this round. On the replay both are true. */
export const SIGNED = !LIVE || LIVE.me !== null,
  PLAYING = !LIVE || (LIVE.me !== null && seats.some((s) => s.id === LIVE!.me));
/** The round is on, but nobody told the site who is in which corner. */
export const BLIND = LIVE?.phase === 'on' && !LIVE.seats;
/** You. While there are no teams you are still you, whoever fought the last round. */
export const ME = seatOf(LIVE?.me && (PLAYING || !LIVE.seats) ? LIVE.me : demo.you.player);
export const RIVAL = seats.find((s) => s.lane === ME.lane && s.side !== ME.side)!;
export const theirs = seats.filter((s) => s.side !== ME.side),
  ours = seats.filter((s) => s.side === ME.side);
/** Your own fight is no guess: your lane is known, and who stands in it on the other side. */
export const CERTAIN = ME.sure && RIVAL.sure;
/** Nobody drew these teams: this is how the ten sit in the League lobby right now. */
export const SITTING = LIVE?.from === 'lobby';
/** The League lobby tells us the roles: somebody picked one there. `CLASH`: two of one side picked the same one, and nobody has settled it. */
export const PICKED = !!LIVE?.seats?.some((s) => (s.pick ?? null) !== null);
export const CLASH: { ids: string[]; lane: Lane } | null = (() => {
  for (const s of LIVE?.seats ?? []) {
    if (s.sure || (s.pick ?? null) === null) continue;
    const same = LIVE!.seats!.filter((x) => !x.sure && x.side === s.side && x.pick === s.pick);
    if (same.length > 1) return { ids: same.map((x) => x.id), lane: LANES[s.pick!]! };
  }
  return null;
})();
export const lanePair = (lane: Lane) => ({
  blue: seats.find((s) => s.lane === lane && s.side === 'blue')!,
  red: seats.find((s) => s.lane === lane && s.side === 'red')!,
});
/** Holder before and after the round. The holder is not always one of the ten: then the MVP of the round gets the belt. */
export const HOLDER = seatOf(demo.belt.before.player),
  NEW_HOLDER = seatOf(demo.belt.after.player),
  LOOSE = !seats.some((s) => s.id === demo.belt.before.player);
/** The champion that goes on somebody's poster before anybody has picked: one they really played, another one every round, the same on all ten screens. As soon as they have a
 *  corner it is the one they stand there as, across from whoever they meet. */
export const standsAs = (id: string): Champ =>
  (LIVE?.seats && LIVE.phase !== 'over' ? seats.find((x) => x.id === id)?.entry.champ : undefined) ??
  cast([...s.here, ...seats.map((x) => x.id), id]).get(id)!.champ;
export const between = headToHead(ME.id, RIVAL.id, demo.round.no),
  myLast = entries(ME.id, demo.round.no).slice(-5);

/* ---- the live evening: phases come from the server, throws from the other windows ---- */
interface Kept {
  key: string;
  phase: Phase /** the teams were read from the lobby, there was no draw */;
  sat?: boolean /** the draw that was shown last */;
  drew?: string;
  hits: Night['hits'];
  from: Night['from'];
  marks: Night['marks'];
  gotYou: Night['gotYou'];
  log: Thrown[];
  best: Thrown | null;
}
const box = globalThis as {
  __KEEP?: Kept;
  __SEND?: (t: { by: string; to: string; hits: number; marks?: unknown }) => void;
};
/** Which draw it is, whoever sits on which side. */
const DREW =
    LIVE?.from === 'draw' && LIVE.seats
      ? [0, 1]
          .map((x) =>
            LIVE!
              .seats!.filter((t) => t.side === x)
              .map((t) => t.id + t.lane)
              .sort()
              .join(),
          )
          .sort()
          .join('|')
      : undefined,
  drewLast = box.__KEEP?.drew;
const roundKey = LIVE ? `${LIVE.lobby}:${demo.round.no}` : 'replay'; // one lobby can see more than one round
const names = (list: string[]) => (LIVE ? [] : list.map((n) => player(n).id));
const arrive = LIVE
  ? LIVE.here.filter((id) => player(id))
  : names([
      'PRT Empty',
      'knifiy',
      'Weeeehaa',
      'Menaçe',
      'SugarPapy',
      'Bot',
      'H4RDC0R33',
      'Syndrome Axes',
      'CarryMePleeease',
      'TopGap',
    ]);
const back = names(['Weeeehaa', 'knifiy', 'PRT Empty', 'TopGap', 'Menaçe', 'Bot', 'SugarPapy']);
const order: Lane[] = ['Top', 'Jungle', 'ADC', 'Support', 'Mid'];
const fresh = (phase: Phase): Night => ({
  phase,
  since: performance.now(),
  here: phase === 'quiet' || phase === 'door' ? [] : [...arrive],
  drawn: ['ready', 'on', 'over', 'again'].includes(phase) ? [...order] : [],
  hits: {},
  from: {},
  marks: {},
  gotYou: {},
  log: [],
  best: null,
  back: [],
});
const began = (): Night => {
  if (!LIVE) return fresh('quiet');
  const k = box.__KEEP?.key === roundKey ? box.__KEEP : null,
    p: Phase =
      LIVE.phase === 'teams'
        ? !SITTING &&
          (k?.phase === 'teams' ||
            ((box.__KEEP?.phase === 'door' || box.__KEEP?.sat) && box.__KEEP.drew !== DREW))
          ? 'teams'
          : 'ready'
        : LIVE.phase;
  return {
    ...fresh(p),
    here: [...LIVE.here],
    ...(k ? { hits: k.hits, from: k.from, marks: k.marks, gotYou: k.gotYou, log: k.log, best: k.best } : {}),
  };
};
let s = began();
const subs = new Set<() => void>(),
  keep = () => {
    if (LIVE)
      box.__KEEP = {
        key: roundKey,
        phase: s.phase,
        sat: SITTING,
        drew: SITTING ? drewLast : (DREW ?? drewLast),
        hits: s.hits,
        from: s.from,
        marks: s.marks,
        gotYou: s.gotYou,
        log: s.log,
        best: s.best,
      };
  },
  set = (p: Partial<Night>) => {
    s = { ...s, ...p };
    keep();
    subs.forEach((f) => f());
  };
let timers: number[] = [];
const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms / speed)),
  clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
let speed = 1,
  a = 11;
const r = () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(list: T[], w: (x: T) => number) => {
  let n = r() * list.reduce((q, x) => q + w(x), 0);
  for (const x of list) if ((n -= w(x)) <= 0) return x;
  return list[0]!;
};

function land(t: Thrown) {
  const from = { ...s.from, [t.to]: { ...s.from[t.to], [t.by]: (s.from[t.to]?.[t.by] ?? 0) + t.hits } };
  set({
    hits: { ...s.hits, [t.to]: (s.hits[t.to] ?? 0) + t.hits },
    from,
    log: [t, ...s.log].slice(0, 12),
    best: !s.best || t.hits > s.best.hits ? t : s.best,
  });
}
/** A friend goes down and throws. The more somebody killed that night, the more they get. */
function friend() {
  const by = pick(
      seats.filter((x) => x.id !== ME.id),
      (x) => x.entry.d,
    ),
    to = pick(
      seats.filter((x) => x.side !== by.side),
      (x) => x.entry.k ** 1.5 + 1,
    );
  land({ by: by.id, to: to.id, hits: 6 + Math.floor(r() * 17), at: performance.now() });
}

const someone = (id: string) => {
  try {
    player(id);
    return true;
  } catch {
    return false;
  }
};
/** What somebody throws counts at once in their own window. To the other windows it goes one at a time, this far apart, so that nobody covers the
 *  others; those drop what comes faster. Nobody is ever told to wait. */
export const REST_MS = 9000;
type Sent = { by: string; to: string; hits: number; marks?: unknown };
const waiting: Sent[] = [];
let sentAt = -Infinity,
  clock = 0;
const post = (t?: Sent) => {
  if (t) waiting.push(t);
  if (clock || !waiting.length) return;
  const ms = sentAt + REST_MS - performance.now();
  if (ms > 0) {
    clock = window.setTimeout(() => {
      clock = 0;
      post();
    }, ms);
    return;
  }
  sentAt = performance.now();
  box.__SEND?.(waiting.shift()!);
  post();
};
export const night = {
  get: () => s,
  sub: (f: () => void) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  /** Jump to a moment. With `run` the evening goes on by itself from there. */
  go(phase: Phase, run = true) {
    if (LIVE) return;
    clear();
    const keep =
      phase === 'over' || phase === 'again'
        ? { hits: s.hits, from: s.from, marks: s.marks, gotYou: s.gotYou, log: s.log, best: s.best }
        : {};
    s = { ...fresh(phase), ...keep };
    if (phase === 'over' && !Object.keys(s.hits).length) for (let i = 0; i < 26; i++) friend();
    if (!run) {
      if (phase === 'door') s = { ...s, here: arrive.slice(0, 8) };
      if (phase === 'again') s = { ...s, back: back.slice(0, 7) };
      if (phase === 'on') for (let i = 0; i < 9; i++) friend();
      set({});
      return;
    }
    if (phase === 'door') {
      arrive.forEach((id, i) =>
        later(700 + i * 820 + (i === 9 ? 1900 : 0), () => set({ here: [...s.here, id] })),
      );
      later(11600, () => night.go('teams'));
    }
    if (phase === 'teams') {
      order.forEach((l, i) =>
        later(1100 + i * 1150 + (i === 4 ? 1500 : 0), () => set({ drawn: [...s.drawn, l] })),
      );
      later(11500, () => night.go('ready'));
    }
    if (phase === 'ready') later(6500, () => night.go('on'));
    if (phase === 'on') {
      const loop = () => {
        friend();
        later(2600 + r() * 5200, loop);
      };
      later(1800, loop);
    }
    if (phase === 'over') later(12000, () => night.go('again'));
    if (phase === 'again')
      back.forEach((id, i) => later(900 + i * 1300, () => set({ back: [...s.back, id] })));
    set({});
  },
  /** You went down and pressed the face that got you. */
  down(by: string) {
    set({ gotYou: { ...s.gotYou, [by]: (s.gotYou[by] ?? 0) + 1 } });
  },
  /** Your ten count is over. */
  threw(to: string, hits: number, marks?: unknown) {
    const by = PLAYING ? ME.id : LIVE!.me;
    if (!by) return;
    const had = s.marks[to],
      fresh = Array.isArray(marks)
        ? marks.filter((m) => !(Array.isArray(had) && had.includes(m))).slice(-80)
        : [];
    if (marks) set({ marks: { ...s.marks, [to]: marks } });
    if (hits) {
      land({ by, to, hits, at: performance.now() });
      if (LIVE) post({ by, to, hits, marks: fresh });
    }
  },
  /** The live site: the server says who is here, or the game began. Same ten, so nothing has to start again. */
  now(p: { here?: string[]; phase?: Phase }) {
    if (p.phase && p.phase !== s.phase)
      set({
        phase: p.phase,
        since: performance.now(),
        drawn: [...order],
        ...(p.here ? { here: p.here } : {}),
      });
    else if (p.here && p.here.join() !== s.here.join()) set({ here: p.here });
  },
  /** A throw from another window. One of the ten throws only at the other corner; somebody in the stands, who does not play this round, at
   *  anybody of the ten, and everybody at their own face ("my own fault"). When nobody told us the sides, at anybody in the lobby. Never more
   *  than a ten count can hold, and nobody twice within {@link REST_MS}. */
  got(t: Sent) {
    const a = seats.find((x) => x.id === t.by),
      b = seats.find((x) => x.id === t.to),
      hits = Math.round(Number(t.hits));
    if (
      BLIND
        ? !LIVE!.here.includes(t.to) || !someone(t.by) || !someone(t.to)
        : !b || (a ? a.side === b.side && t.by !== t.to : !someone(t.by))
    )
      return;
    if (!(hits > 0) || hits > 80 || (LIVE && t.by === LIVE.me)) return;
    const last = s.log.find((x) => x.by === t.by);
    if (last && performance.now() - last.at < REST_MS - 1000) return;
    const fresh = Array.isArray(t.marks)
        ? t.marks.filter((m) => Number.isInteger(m) && m >= 0 && m < 34e6).slice(0, 80)
        : [],
      had = s.marks[t.to];
    if (fresh.length)
      set({ marks: { ...s.marks, [t.to]: Array.isArray(had) ? [...had, ...fresh].slice(-400) : fresh } });
    land({ by: t.by, to: t.to, hits, at: performance.now() });
  },
  stop: clear,
  set speed(n: number) {
    speed = n;
  },
  get speed() {
    return speed;
  },
};
export const useNight = () => useSyncExternalStore(night.sub, night.get, night.get);
/** Total hits a face took this round, the most hit first. */
export const mostHit = (n: Night, side?: Side) =>
  seats
    .filter((x) => !side || x.side === side)
    .map((x) => ({ seat: x, hits: n.hits[x.id] ?? 0 }))
    .sort((p, q) => q.hits - p.hits);
if (LIVE) {
  keep();
  if (s.phase === 'teams') {
    order.sort((a, b) => Number(a === ME.lane) - Number(b === ME.lane));
    order.forEach((l, i) =>
      later(1100 + i * 1150 + (i === 4 ? 1500 : 0), () => set({ drawn: [...s.drawn, l] })),
    );
    later(11500, () => {
      if (s.phase === 'teams') set({ phase: 'ready', since: performance.now() });
    });
  }
}
