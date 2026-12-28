/**
 * Fearless rounds. One runs from a full list of champions until the list starts over. Then it is done and has a number, the MVP of all of it, and
 * the best of each lane in it. Worked out from the rounds like everything else here, so it follows by itself.
 *
 * When a list starts over: a host presses it on the site, or they just do it. Then a round brings back three champions or more that were gone, which
 * is how `pool.ts` reads the list they really play by (`NEW`). A list that ended with fewer than a hundred champions gone was broken off: no number.
 * Rounds on Normal, unrated ones and those a host has taken out took nothing from the list, so they are not part of it.
 *
 * What counts is what counts for the dominators (`doms.ts`): points from the one opposite for every round won and played better. Only here everybody starts at
 * zero with every Fearless. The best of a lane stood in it for three rounds or more (`STOOD`). The MVP of all of it played half of its rounds or more: the points
 * of all lanes together, and `EVEN` more for every round they were the MVP of. Level: whoever won more of their rounds, then whoever was the MVP more often,
 * then whoever gained more rating.
 *
 *   lapsOf(live)   { done, now }: the finished ones, oldest first, and the one that is running
 *   useLaps()      the same, and it follows the evening
 *   crowns(id)     the finished ones somebody was the MVP of
 *   listSay(pool)  which one the list belongs to and since when, for every place that prints the rule
 */
import { useMemo } from 'react';
import { useLive } from '../live';
import { LANES, LIVE, player, rounds, type Entry, type Lane, type LiveNow, type Round } from './facts';
import { add, climb, EVEN, NONE, type Sum } from './doms';
import { NEW, type Pool } from './pool';
import { painted } from '../ui/late';

/** So many champions gone, and a list that starts over was a whole fearless round. Nobody ever got to all of them: the last ones do not make ten picks. */
export const ENOUGH = 100;
/** So many rounds in a lane before somebody can be the best of it. One or two lucky ones say nothing. */
export const STOOD = 3;

export interface Star extends Sum {
  player: string;
  name: string;
  /** Rounds they were the MVP of. In the number of the MVP of all of it, not in the one of a lane. */ mvps: number;
  /** The round they hang there as in: one they won. */ as: Entry;
}
export interface Lap {
  /** 1 is the first one the site saw whole. The running one has the next number. */
  no: number;
  /** It is the one being played. */ running: boolean;
  rounds: Round[];
  /** Champions gone, in the order they were taken. */ gone: string[];
  /** `null`: nobody who was there long enough has a number above zero. */ mvp: Star | null;
  /** Top to Support. */ lanes: (Star | null)[];
}
export interface Laps {
  done: Lap[];
  now: Lap /** Lists since the last finished one that were started over too soon: they have no number. */;
  cut: { rounds: Round[]; gone: number }[];
}

interface List {
  rounds: Round[];
  gone: Set<string>;
}
/** Every list there ever was, oldest first. The last one is the one they play by now, empty when a host has just started it over. */
function lists(live: LiveNow | null): List[] {
  const pool = live?.pool ?? null,
    site = pool && new Map(pool.gone),
    no = new Map(rounds.map((r) => [r.id, r.no])),
    took = (key: string) => {
      const id = site!.get(key);
      return id === undefined ? Infinity : (id && no.get(id)) || 0;
    };
  // the first round since a host started the list over on the site: from there on the site's own list says which rounds count
  const cut = site
      ? Math.min(rounds.length + 1, ...[...site.values()].map((id) => (id && no.get(id)) || Infinity))
      : Infinity,
    out: List[] = [];
  let now: List = { rounds: [], gone: new Set() };
  const over = () => {
    if (now.rounds.length) out.push(now);
    now = { rounds: [], gone: new Set() };
  };
  for (const r of rounds) {
    if (r.no === cut) over();
    if (
      !r.fearless ||
      r.state === 'voided' ||
      (r.no >= cut ? !r.all.every((e) => took(e.champ.key) <= r.no) : r.state !== 'rated')
    )
      continue;
    if (r.all.filter((e) => now.gone.has(e.champ.key)).length >= NEW) over();
    now.rounds.push(r);
    for (const e of r.all) now.gone.add(e.champ.key);
  }
  if (cut > rounds.length && site) over();
  out.push(now);
  return out;
}

/** `score`: the points, and for all lanes together the MVPs on top. */
interface Line extends Sum {
  id: string;
  mvps: number;
  gain: number;
}
/** What everybody has there. `lane` null: all lanes together, and with the MVPs. */
function lines(list: readonly Round[], lane: Lane | null): Line[] {
  const by = new Map<string, Line>(),
    points = new Map((lane ? [lane] : LANES).flatMap((l) => [...climb(list, l)]));
  for (const r of list)
    for (const e of r.all)
      if (!lane || e.lane === lane) {
        const l = by.get(e.player) ?? { ...NONE, id: e.player, mvps: 0, gain: 0 },
          mvp = r.mvp === e ? 1 : 0,
          s = add(l, e, points.get(e) ?? 0);
        by.set(e.player, {
          ...s,
          id: l.id,
          mvps: l.mvps + mvp,
          gain: l.gain + (e.change ?? 0),
          score: s.score + (lane ? 0 : mvp * EVEN),
        });
      }
  return [...by.values()];
}
const over = (s: Sum) => s.won - s.lost;
/** So many rounds somebody has to have been there for. */
const least = (list: readonly Round[], lane: Lane | null): number =>
  lane ? STOOD : Math.ceil(list.length / 2);
/** Everybody who was there long enough and came out above zero, best first. With exactly zero only somebody who won more than they lost. */
export const standings = (list: readonly Round[], lane: Lane | null): Line[] =>
  lines(list, lane)
    .filter((s) => s.fought >= least(list, lane) && s.won > 0 && (s.score > 0 || (!s.score && over(s) > 0)))
    .sort((a, b) => b.score - a.score || over(b) - over(a) || b.mvps - a.mvps || b.gain - a.gain);
/** The best, and the round they hang there as in: one they were the MVP of, else the last one they won, and nobody hangs there as somebody else already does. */
function star(list: readonly Round[], lane: Lane | null, taken: Set<string>): Star | null {
  const s = standings(list, lane)[0];
  if (!s) return null;
  const won = list
      .flatMap((r) => r.all.filter((e) => e.player === s.id && e.won && (!lane || e.lane === lane)))
      .reverse(),
    good = (e: Entry) =>
      (taken.has(e.champ.key) ? 0 : 4) + (painted(e.champ.key) ? 2 : 0) + (e.mark === 'MVP' ? 1 : 0),
    as = won.reduce((x, y) => (good(y) > good(x) ? y : x));
  taken.add(as.champ.key);
  const { id, gain: _, ...sum } = s;
  return { ...sum, player: id, name: player(id).name, as };
}
const lap = (l: List, no: number, running: boolean): Lap => {
  const taken = new Set<string>();
  return {
    no,
    running,
    rounds: l.rounds,
    gone: [...l.gone],
    mvp: star(l.rounds, null, taken),
    lanes: LANES.map((x) => star(l.rounds, x, taken)),
  };
};

let last: { at: string; laps: Laps } | null = null;
export function lapsOf(live: LiveNow | null = LIVE): Laps {
  const at = live?.pool
    ? `${live.pool.since}|${live.pool.gone.length}|${live.pool.gone.map((g) => g[1]).join()}`
    : '';
  if (last?.at === at) return last.laps;
  const all = lists(live),
    now = all.pop()!,
    whole = all.filter((l) => l.gone.size >= ENOUGH),
    done = whole.map((l, i) => lap(l, i + 1, false)),
    cut = all
      .slice(all.lastIndexOf(whole[whole.length - 1]!) + 1)
      .map((l) => ({ rounds: l.rounds, gone: l.gone.size }));
  last = { at, laps: { done, now: lap(now, done.length + 1, true), cut } };
  return last.laps;
}
export function useLaps(): Laps {
  const live = useLive() ?? LIVE,
    stamp = JSON.stringify(live?.pool ?? null);
  return useMemo(() => lapsOf(live), [stamp]);
}
/** Whoever has as much in one lane as the MVP has in all of it, or more: what they have over all lanes, and what the MVP is before them by. `few`: they were not there for half of the rounds. `null`: over all lanes they have less. */
export interface Beside {
  star: Star;
  lane: Lane;
  all: number;
  fought: number;
  by: 'few' | 'won' | 'mvps' | 'gain' | null;
}
export function besides(l: Lap): Beside | null {
  const m = l.mvp;
  if (!m) return null;
  const best = l.lanes
    .flatMap((s, i) => (s && s.player !== m.player && s.score >= m.score ? [{ s, lane: LANES[i]! }] : []))
    .sort((a, b) => b.s.score - a.s.score)[0];
  if (!best) return null;
  const s = lines(l.rounds, null).find((x) => x.id === best.s.player)!,
    all = s.score;
  return {
    star: best.s,
    lane: best.lane,
    all,
    fought: s.fought,
    by:
      all < m.score
        ? null
        : s.fought < least(l.rounds, null)
          ? 'few'
          : over(s) < over(m)
            ? 'won'
            : s.mvps < m.mvps
              ? 'mvps'
              : 'gain',
  };
}
/** The finished ones somebody was the MVP of, the latest first. */
export const crowns = (who: string): Lap[] => {
  const id = player(who).id;
  return lapsOf()
    .done.filter((l) => l.mvp?.player === id)
    .reverse();
};
/** ["Fearless 5", " began on 26 December, one round ago."] The first part is a name, so a page can make a link of it. Whoever looks at the site's own list sees another count: that one has no number. */
export const listSay = (p: Pool): [string, string] => {
  const { now } = lapsOf();
  return p.other?.to === 'played'
    ? ['This list', ` ${p.words.began ?? 'is new'}.`]
    : [`Fearless ${now.no}`, p.words.began ? ` ${p.words.began}.` : ' begins with the next round.'];
};
