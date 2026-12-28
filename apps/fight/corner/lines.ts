// What the Corner may say about people. Every line is worked out from the real rounds BEFORE this one.
import { day, demo, entries, headToHead, holderBefore, rounds, type Entry } from '../data/facts';
import { HOLDER, ME, RIVAL, type Seat } from '../night';

const no = demo.round.no,
  ROUND = demo.round.inNight;
export { ROUND };
const COUNTED = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const counted = (n: number) => COUNTED[n] ?? String(n);
export const low = (s: string) => s.toLowerCase();
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** How the holder got it, short. */
export const howHeGotIt = (() => {
  const r = demo.belt.before,
    e = r.entry,
    last = r.round === no - 1;
  return r.how === 'lane' && e.k >= 15
    ? `Took it ${last ? 'last round ' : ''}with ${e.k} kills.`
    : last
      ? 'Took it last round.'
      : `Kept it for ${plural(r.kept, 'round')} now.`;
})();
export const stake = `${HOLDER.name} has the belt.`;

/** One line about somebody at the door, seen by me. */
export function about(s: Seat): string {
  if (s.id === HOLDER.id) return howHeGotIt;
  if (s.id === ME.id) {
    const had = demo.before[ME.id]!.belt.times;
    return had
      ? `You had it ${had === 1 ? 'once' : `${had} times`}.`
      : `You: ${demo.before[ME.id]!.fought} rounds, never had it.`;
  }
  const h = headToHead(ME.id, s.id, no),
    a = h.all,
    t = h.together;
  if (a.games >= 2)
    return a.won === a.lost
      ? `You and ${s.name}: ${a.won} each.`
      : a.won > a.lost
        ? `You lead ${s.name} ${a.won} to ${a.lost}.`
        : `${s.name} leads you ${a.lost} to ${a.won}.`;
  if (t.games >= 2) return `With ${s.name} you won ${t.won} of ${t.games}.`;
  return `${s.name}: ${plural(demo.before[s.id]!.fought, 'round')} so far.`;
}

/** Holders I met in my own lane before tonight, newest first. */
const shots = (() =>
  rounds
    .filter((r) => r.no < no)
    .flatMap((r) => {
      const h = holderBefore(r.no),
        me = r.all.find((e) => e.player === ME.id),
        he = h && r.all.find((e) => e.player === h.player);
      return h && me?.lane && he && he.side !== me.side && he.lane === me.lane
        ? [{ round: r, name: h.name, won: me.won }]
        : [];
    })
    .reverse())();

/** Two short lines each: what is printed big, and what stands under it. The first one is the best one. */
export const betweenUs: [string, string][] = (() => {
  const out: [string, string][] = [],
    h = headToHead(ME.id, RIVAL.id, no),
    tonight = h.all.list.filter((m) => m.date === demo.round.date),
    one = tonight.filter((m) => m.won).length,
    two = tonight.length - one,
    belt = RIVAL.id === HOLDER.id;
  if (tonight.length >= 2 && one === two)
    out.push([
      `One each tonight.`.replace('One', counted(one)),
      belt ? 'This one is for the belt.' : 'This one decides.',
    ]);
  else if (h.lane.games)
    out.push([
      h.lane.won === h.lane.lost
        ? `${counted(h.lane.won)} each in this lane.`
        : h.lane.won > h.lane.lost
          ? `You lead this lane ${h.lane.won} to ${h.lane.lost}.`
          : `${RIVAL.name} leads this lane ${h.lane.lost} to ${h.lane.won}.`,
      belt ? 'This one is for the belt.' : `Last time: ${day(h.lane.last!.date)}.`,
    ]);
  const his: Entry | undefined = entries(RIVAL.id, no).at(-1);
  if (his && his.round === no - 1 && his.k >= 15)
    out.push([
      `${RIVAL.name}: ${his.k} kills last round.`,
      belt ? 'That is how the belt changed hands.' : 'Still warm.',
    ]);
  if (!h.lane.games) out.push(['You two never met in this lane.', 'So nobody knows how this ends.']);
  const mine = demo.before[ME.id]!;
  if (belt && !mine.belt.times)
    out.push([
      `${mine.fought} rounds without it.`,
      shots[0]
        ? `One shot so far: ${day(shots[0].round.date)}. ${shots[0].name} kept it.`
        : 'Your first shot at it.',
    ]);
  return out;
})();
/** After the round. */
export const firstTime = demo.before[ME.id]!.belt.times === 0;
export const roundsItTook = demo.before[ME.id]!.fought + 1;
