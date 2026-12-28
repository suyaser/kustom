/**
 * The words on the posters: 25 true things, 15 about the belt and 10 about pairs of players.
 * Every name and every number is worked out from the rounds. A line whose claim stops being true drops out by itself.
 *
 *   lines                     in the order written here
 *   linesAbout('Weeeehaa')    the ones somebody is in, for their own page
 *
 * `head` is for the poster (capitals), `text` for the small print. `cast` is who should be on it and with which champion.
 * `spoils` lines tell how the demo round ended: keep them off the page until it is over.
 */
import {
  board,
  champs,
  day,
  entries,
  entryIn,
  headToHead,
  nightOf,
  nights,
  player,
  players,
  reigns,
  rounds,
  score,
} from './facts';
import type { Champ, Entry, HeadToHead, Player, Reign } from './facts';

/** `entry` is their line in the round the words are about. `null`: it is about many rounds, and the champion is their poster champion. */
export interface Cast {
  player: string;
  name: string;
  champ: Champ;
  entry: Entry | null;
}
export interface Line {
  id: string;
  about: 'belt' | 'pair';
  head: string;
  text: string;
  cast: Cast[];
  /** The round it happened in, when it was one round. */
  round: number | null;
  spoils: boolean;
}
/** `until`: the last round the words speak about, when nobody on the picture is from it. */
type Draft = Omit<Line, 'id' | 'about' | 'spoils'> & { until?: number };

const NUMBERS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
const shout = (n: number) => (NUMBERS[n] ?? String(n)).toUpperCase();
const and = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
const or = (names: string[]) => and(names).replace(' and ', ' or ');
const best = <T>(list: readonly T[], rank: (x: T) => number): T | null =>
  list.reduce<T | null>((top, x) => (top === null || rank(x) > rank(top) ? x : top), null);
const as = (e: Entry): Cast => ({ player: e.player, name: e.name, champ: e.champ, entry: e });
const star = (id: string): Cast => {
  const p = player(id);
  return { player: p.id, name: p.name, champ: p.signature.champ, entry: null };
};

const pairs: HeadToHead[] = players.flatMap((a, i) =>
  players.slice(i + 1).map((b) => headToHead(a.id, b.id)),
);
/** The same pair seen from the other side. */
const turned = (h: HeadToHead) => headToHead(h.b, h.a);
const ahead = (h: HeadToHead) => (h.lane.won >= h.lane.lost ? h : turned(h));
const share = (t: { won: number; games: number }) => t.won / t.games;
/** Reigns that ended because the holder was not in the round. */
const away = (r: Reign) => r.lostRound !== null && entryIn(r.player, r.lostRound) === null;
const taken = reigns.filter((r) => r.how === 'lane');
const hadIt = players.filter((p) => p.belt.times > 0);
const beltsOf = (p: Player) => reigns.filter((r) => r.player === p.id);

const belt: Record<string, () => Draft | null> = {
  notThere: () => {
    const lost = reigns.filter((r) => r.lostRound !== null),
      gone = lost.filter(away);
    return {
      head: 'NOT THERE, NO BELT',
      text: `The belt has changed hands ${lost.length} times. ${gone.length} of those times nobody beat the holder: the holder was not in the round.`,
      cast: [],
      round: null,
    };
  },
  noDefence: () => {
    const p = best(
      hadIt.filter((x) => x.belt.longest === 0 && !x.belt.has),
      (x) => x.belt.times,
    );
    if (!p) return null;
    return {
      head: `${shout(p.belt.times)} BELTS, NO DEFENCES`,
      text: `${p.name} has taken the belt ${p.belt.times} times. Every time it was gone in the very next round.`,
      cast: [star(p.id)],
      round: null,
    };
  },
  longest: () => {
    const r = best(reigns, (x) => x.kept);
    if (!r || !r.days || !away(r) || nightOf(r.lostRound!).scores.some((x) => x.player === r.player))
      return null;
    return {
      head: `${r.days} DAYS WITH THE BELT`,
      text: `${r.name} held the belt from ${day(r.date)} to ${day(r.lostDate!)} and defended it ${r.kept} times. Nobody won it off ${r.name}: the holder was not there that night and it went to ${r.lostToName}.`,
      cast: [as(r.entry)],
      round: r.round,
    };
  },
  most: () => {
    const p = best(hadIt, (x) => x.belt.times)!;
    if (hadIt.some((x) => x !== p && (x.belt.times >= p.belt.times || x.belt.defended >= p.belt.defended)))
      return null;
    return {
      head: `${shout(p.belt.times)} TIMES CHAMPION`,
      text: `${p.name} has had the belt ${p.belt.times} times and defended it ${p.belt.defended} times. Nobody has more of either.`,
      cast: [star(p.id)],
      round: null,
    };
  },
  everyRound: () => {
    const n = best(
      nights.filter(
        (x) =>
          x.moves.length === x.rounds.length && new Set(x.moves.map((m) => m.player)).size === x.moves.length,
      ),
      (x) => x.moves.length,
    );
    if (!n) return null;
    return {
      head: `${shout(n.rounds.length)} ROUNDS, ${shout(n.moves.length)} CHAMPIONS`,
      text: `On ${day(n.date)} the belt changed hands in every single round: ${and(n.moves.map((m) => m.name))}.`,
      cast: n.moves.map((m) => as(m.entry)),
      round: null,
    };
  },
  noKills: () => {
    const i = reigns.findIndex(
      (r, k) =>
        r.entry.k === 0 &&
        reigns[k + 1]?.entry.k === 0 &&
        reigns[k + 1]?.round === r.round + 1 &&
        reigns[k + 1]?.how === 'lane',
    );
    if (i < 0) return null;
    const one = reigns[i]!,
      two = reigns[i + 1]!;
    return {
      head: 'TWO CHAMPIONS, NO KILLS',
      text: `${day(one.date)}: ${one.name} got the belt with ${one.entry.champ.name}, ${score(one.entry)}. The next round ${two.name} took it with ${two.entry.champ.name}, ${score(two.entry)}.`,
      cast: [as(one.entry), as(two.entry)],
      round: two.round,
    };
  },
  firstRound: () => {
    const wait = (p: Player) => entries(p.id).findIndex((e) => e.round === beltsOf(p)[0]!.round) + 1;
    const fast = best(
        hadIt.filter((p) => wait(p) === 1),
        (p) => beltsOf(p)[0]!.entry.k,
      ),
      top = player(board()[0]!.player);
    if (!fast || !top.belt.times) return null;
    const first = beltsOf(fast)[0]!.entry;
    return {
      head: `ONE ROUND OR ${wait(top)}`,
      text: `${fast.name} had the belt after one single round on the site: ${first.champ.name}, ${score(first)}. ${top.name}, first on the Board, got it in round number ${wait(top)}.`,
      cast: [as(first), star(top.id)],
      round: first.round,
    };
  },
  neverBeaten: () => {
    const men = hadIt.filter((p) => p.belt.times === 2 && beltsOf(p).every(away));
    if (men.length < 2) return null;
    return {
      head: 'NOBODY BEAT THEM FOR IT',
      text: `${and(men.map((p) => p.name))} have had the belt twice each. All ${men.reduce((n, p) => n + p.belt.times, 0)} times they lost it by not being there.`,
      cast: men.map((p) => as(beltsOf(p)[0]!.entry)),
      round: null,
    };
  },
  sameMan: () => {
    const p = best(hadIt, (x) => x.belt.from[0]?.times ?? 0),
      from = p?.belt.from[0];
    if (!p || !from || from.times < 3) return null;
    const his = taken.filter((r) => r.player === p.id && r.from === from.player),
      back = taken.find(
        (r) =>
          r.player === from.player &&
          r.from === p.id &&
          his.some((x) => x.no === r.no - 1) &&
          his.some((x) => x.no === r.no + 1 && x.night === r.night),
      );
    if (!back) return null;
    return {
      head: `${from.name.toUpperCase()} WINS IT, ${p.name.toUpperCase()} TAKES IT`,
      text: `${p.name} has taken the belt off ${from.name} ${from.times} times. On ${day(back.date)} ${p.name} took it, ${from.name} took it back, and ${p.name} took it again.`,
      cast: [as(his[his.length - 1]!.entry), star(from.player)],
      round: null,
    };
  },
  numberOne: () => {
    const [one, two] = board();
    if (!one || !two) return null;
    const p = player(one.player);
    if (p.belt.times < 3 || p.belt.longest > 2) return null;
    return {
      head: 'NUMBER ONE CANNOT KEEP IT',
      text: `${p.name} is first on the Board by ${one.rating - two.rating} rating, has had the belt ${p.belt.times} times and never defended it more than ${p.belt.longest} rounds.`,
      cast: [star(p.id)],
      round: null,
    };
  },
  fewerKills: () => {
    const r = best(taken, (x) => x.beaten!.k - x.entry.k)!,
      old = r.beaten!;
    if (old.k <= r.entry.k) return null;
    return {
      head: `${old.k} KILLS AGAINST ${r.entry.k}`,
      text: `${day(r.date)}: ${old.name} had the belt and ${old.k} kills on ${old.champ.name}. ${r.name} had ${r.entry.k} on ${r.entry.champ.name}, won the round and took it.`,
      cast: [as(old), as(r.entry)],
      round: r.round,
    };
  },
  manyKills: () => {
    const lost = taken.map((r) => r.beaten!).sort((a, b) => b.k - a.k),
      e = lost[0]!,
      again = lost.find((x) => x !== e && x.player === e.player);
    if (!again || again.k < 15) return null;
    return {
      head: `${e.k} KILLS, BELT GONE`,
      text: `${e.name} lost the belt with ${e.k} kills on ${e.champ.name}, and another time with ${again.k} on ${again.champ.name}. Nobody has lost it with more than ${e.k}.`,
      cast: [as(e)],
      round: e.round,
    };
  },
  oneRound: () => {
    const r = best(taken, (x) => x.entry.k)!;
    if (r.kept !== 0 || r.lostRound === null || taken.some((x) => x !== r && x.entry.k >= r.entry.k))
      return null;
    return {
      head: `${r.entry.k} KILLS FOR ONE ROUND`,
      text: `${r.name} beat the holder with ${r.entry.k} kills on ${r.entry.champ.name}. Nobody has ever done it with more. The next round it was gone.`,
      cast: [as(r.entry)],
      round: r.round,
      until: r.lostRound,
    };
  },
  theWait: () => {
    const r = reigns[reigns.length - 1]!,
      p = player(r.player),
      no = entries(p.id).findIndex((e) => e.round === r.round) + 1;
    if (p.belt.times !== 1 || r.how !== 'lane' || headToHead(p.id, r.from!, r.round).lane.games > 0)
      return null;
    return {
      head: `IT TOOK ${no} ROUNDS`,
      text: `${p.name} fought ${no - 1} rounds without the belt. Then came ${r.fromName} in lane, for the first time, with the belt. One round later it had a new holder.`,
      cast: [as(r.entry), as(r.beaten!)],
      round: r.round,
    };
  },
  champion: () => {
    const men = champs
        .map((c) => ({ c, r: reigns.filter((r) => r.entry.champ.key === c.key) }))
        .map((x) => ({ ...x, n: [...new Set(x.r.map((r) => r.name))] }))
        .sort((a, b) => b.n.length - a.n.length),
      [one, two] = men;
    if (!one || !two || one.n.length === two.n.length) return null;
    return {
      head: `${one.c.name.toUpperCase()}, ${shout(one.n.length)} TIMES`,
      text: `${one.n.length} different people have won the belt with ${one.c.name}: ${and(one.n)}. No other champion has done that for more than ${two.n.length}.`,
      cast: one.r.map((r) => as(r.entry)),
      round: null,
    };
  },
};

const pair: Record<string, () => Draft | null> = {
  lostLead: () => {
    const story = (h: HeadToHead) => {
      let lead = 0,
        top = 0,
        at = 0,
        now = 0;
      h.lane.list.forEach((m, i) => {
        now += m.won ? 1 : -1;
        if (now > top) {
          top = now;
          at = i + 1;
        }
        lead = now;
      });
      return { h, top, at, lead };
    };
    const s = best(
      [...pairs, ...pairs.map(turned)].map(story).filter((x) => x.lead <= 0),
      (x) => x.top,
    );
    if (!s) return null;
    const won = s.h.lane.list.slice(0, s.at).filter((m) => m.won).length,
      lost = s.at - won,
      rest = s.h.lane.list.slice(s.at);
    if (rest.some((m) => m.won) || s.lead !== 0) return null;
    return {
      head: `${won} TO ${lost} AHEAD, NOW LEVEL`,
      text: `${s.h.aName} led ${s.h.bName} ${won} to ${lost} in lane. ${s.h.bName} won the next ${rest.length}. Now it is ${s.h.lane.won} each.`,
      cast: [star(s.h.a), star(s.h.b)],
      round: null,
    };
  },
  circle: () => {
    const known = [...pairs, ...pairs.map(turned)].filter(
      (h) => h.lane.games >= 4 && h.lane.won > h.lane.lost,
    );
    const rings = known.flatMap((x) =>
      known
        .filter((y) => y.a === x.b)
        .flatMap((y) => known.filter((z) => z.a === y.b && z.b === x.a).map((z) => [x, y, z])),
    );
    const ring = best(rings, (r) => Math.min(...r.map((h) => share(h.lane))));
    if (!ring) return null;
    const start = ring.indexOf(best(ring, (h) => -player(h.a).fought)!),
      turn = [...ring.slice(start), ...ring.slice(0, start)];
    return {
      head: 'ROCK, PAPER, SCISSORS',
      text: `In lane ${and(turn.map((h) => `${h.aName} beats ${h.bName} ${h.lane.won} to ${h.lane.lost}`))}.`,
      cast: turn.map((h) => star(h.a)),
      round: null,
    };
  },
  oneSided: () => {
    const h = ahead(best(pairs, (x) => Math.abs(x.lane.won - x.lane.lost))!),
      l = h.lane.list,
      last = l[l.length - 1]!,
      but = l[l.length - 2]!;
    let row = 0;
    for (let i = l.length - 3; i >= 0 && l[i]!.won; i--) row += 1;
    if (!last.won || but.won || last.round !== but.round + 1) return null;
    return {
      head: `${h.lane.won} TO ${h.lane.lost}`,
      text: `${h.aName} has beaten ${h.bName} in lane ${h.lane.won} times out of ${h.lane.games}. On ${day(but.date)} ${h.bName} broke a run of ${row}.`,
      cast: [as(last.mine), as(last.theirs)],
      round: last.round,
    };
  },
  nearlyAll: () => {
    const h = ahead(
        best(
          pairs.filter((x) => x.lane.games >= 8),
          (x) => Math.max(x.lane.won, x.lane.lost) / x.lane.games,
        )!,
      ),
      only = h.lane.list.filter((m) => !m.won);
    if (only.length !== 1) return null;
    const since = h.lane.list.length - 1 - h.lane.list.indexOf(only[0]!);
    return {
      head: `${h.lane.won} OUT OF ${h.lane.games}`,
      text: `${h.aName} has met ${h.bName} in lane ${h.lane.games} times and won ${h.lane.won}, the last ${since} in a row. ${h.bName} won on ${day(only[0]!.date)}.`,
      cast: [star(h.a), star(h.b)],
      round: null,
    };
  },
  level: () => {
    const h = best(
      pairs.filter((x) => x.all.won === x.all.lost),
      (x) => x.all.games,
    );
    if (!h) return null;
    return {
      head: `${h.all.games} FIGHTS, DEAD LEVEL`,
      text: `${h.aName} and ${h.bName} have stood in opposite corners ${h.all.games} times. It is ${h.all.won} each.`,
      cast: [star(h.a), star(h.b)],
      round: null,
    };
  },
  mostMet: () => {
    const h = ahead(best(pairs, (x) => x.lane.games)!);
    if (pairs.filter((x) => x.lane.games === h.lane.games).length > 1) return null;
    return {
      head: `${h.lane.games} TIMES IN THE SAME LANE`,
      text: `${h.aName} and ${h.bName} have met in lane ${h.lane.games} times, more than any other two. ${h.aName} leads ${h.lane.won} to ${h.lane.lost}.`,
      cast: [star(h.a), star(h.b)],
      round: null,
    };
  },
  neverWon: () => {
    const row = players.map((p) => ({
        p,
        v: players
          .filter((o) => o !== p)
          .map((o) => headToHead(p.id, o.id))
          .filter((h) => h.lane.games >= 4 && h.lane.won === 0),
      })),
      s = best(row, (x) => x.v.reduce((n, h) => n + h.lane.games, 0));
    if (!s) return null;
    const top = headToHead(s.p.id, board()[0]!.player).lane,
      all = s.v.reduce((n, h) => n + h.lane.games, 0);
    if (top.won <= top.lost || top.games < 4 || s.v.length < 2) return null;
    return {
      head: 'BEATS NUMBER ONE, NOT THESE THREE',
      text: `${s.p.name} leads ${board()[0]!.name}, first on the Board, ${top.won} to ${top.lost} in lane. Against ${and(s.v.sort((a, b) => b.lane.games - a.lane.games).map((h) => h.bName))} it is ${all} lane fights without a win.`,
      cast: [star(s.p.id), ...s.v.map((h) => star(h.b))],
      round: null,
    };
  },
  numberTwo: () => {
    const two = board()[1]!,
      v = players
        .filter((o) => o.id !== two.player)
        .map((o) => headToHead(two.player, o.id))
        .filter((h) => h.lane.games >= 3 && h.lane.won === 0);
    if (v.length !== 2 || v[0]!.lane.games !== v[1]!.lane.games) return null;
    return {
      head: 'NUMBER TWO HAS TWO PROBLEMS',
      text: `${two.name} is second on the Board and has never beaten ${or(v.map((h) => h.bName))} in lane. ${v[0]!.lane.games} tries each.`,
      cast: [star(two.player), ...v.map((h) => star(h.b))],
      round: null,
    };
  },
  enemies: () => {
    const h = best(
      [...pairs, ...pairs.map(turned)].filter((x) => x.all.games >= 6 && x.together.games >= 6),
      (x) => share(x.all) - share(x.together),
    );
    if (!h) return null;
    return {
      head: 'BETTER AS ENEMIES',
      text: `${h.aName} has won ${h.all.won} of ${h.all.games} against ${h.bName}. In the same corner they have won ${h.together.won} of ${h.together.games}.`,
      cast: [star(h.a), star(h.b)],
      round: null,
    };
  },
};

const build = (about: Line['about'], from: Record<string, () => Draft | null>): Line[] =>
  Object.entries(from).flatMap(([id, make]) => {
    const d = make();
    if (!d) return [];
    const { until, ...rest } = d;
    return [
      {
        id,
        about,
        ...rest,
        spoils: until === rounds.length || d.cast.some((c) => c.entry?.round === rounds.length),
      },
    ];
  });
export const lines: Line[] = [...build('belt', belt), ...build('pair', pair)];
export const linesAbout = (who: string): Line[] => {
  const id = player(who).id;
  return lines.filter((l) => l.cast.some((c) => c.player === id));
};
/** Rounds the lines were worked out from. */
export const linesFrom: number = rounds.length;
