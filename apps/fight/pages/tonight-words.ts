// What this page says, and to whom. One place, so that nobody is talked about while they are looking.
import { beltIn, demo, headToHead, type Lane, type Round } from '../data/facts';
import { MINE } from '../data/me';
import { HOLDER, lanePair, LOOSE, seats, type Seat } from '../night';
import { nameOf, word } from './tonight-kit';

export const isMe = (id: string) => id === MINE;
/** Every lane of this round is known: the League lobby said it, the draw, the people here, or the scoreboard. As long as one is missing it is our guess. */
export const LANED = seats.every((s) => s.sure);
/** Both of this fight are known, nobody in it is a guess. */
export const fixed = (l: Lane): boolean => {
  const { blue, red } = lanePair(l);
  return blue.sure && red.sure;
};
/** A lane as it may be printed: "Mid", and "Mid?" as long as it is our guess. One of the two is known: then the lane is, and only the other name is our guess. */
export const laneSay = (l: Lane): string => {
  const { blue, red } = lanePair(l);
  return blue.sure || red.sure ? l : `${l}?`;
};
export const nameSay = (s: Seat): string => {
  const { blue, red } = lanePair(s.lane),
    o = s === blue ? red : blue;
  return !s.sure && o.sure ? `${s.name}?` : s.name;
};
export const cap = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1);
/** "Bot", "Bot and TopGap", "Bot, TopGap and knifiy" */
export const listed = (a: string[]) =>
  a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]!}`;
export const laneIs = (l: Lane) =>
  l === 'ADC'
    ? 'as ADC'
    : l === 'Support'
      ? 'as support'
      : l === 'Jungle'
        ? 'in the jungle'
        : `in ${l.toLowerCase()}`;

/** How two people stood against each other in the same lane before this round, in the words the page You has. Only never in lane so far: then what other lanes say (`short`: not even that). `sure`: as long as the lane is only a guess all their rounds against each other count, as in the window. */
export function met(a: string, b: string, short = false, sure = true): string {
  const [x, y] = isMe(b) ? [b, a] : [a, b],
    h = headToHead(x, y, demo.round.no),
    you = isMe(x),
    first = sure && !h.lane.games,
    { won, lost, games } = first || !sure ? h.all : h.lane,
    up = won > lost,
    where = !sure ? 'in all lanes' : first ? 'in other lanes' : 'in lane';
  if (!games) return 'The first time against each other.';
  const so =
    won === lost
      ? `${cap(word(won))} each ${where}.`
      : `${up ? (you ? 'You' : h.aName) : h.bName} ${up && you ? 'lead' : 'leads'} ${Math.max(won, lost)} to ${Math.min(won, lost)} ${where}.`;
  return !first ? so : short ? 'The first time in lane.' : `The first time in lane. ${so}`;
}
/** Whoever stands in the same lane on the other side, when both lanes are known. */
export const against = (id: string): Seat | null => {
  const s = seats.find((x) => x.id === id),
    o = s?.sure ? seats.find((x) => x.lane === s.lane && x.side !== s.side) : null;
  return o?.sure ? o : null;
};
/** What this round does with the belt. */
export function stake(): string {
  const you = isMe(HOLDER.id);
  if (LOOSE)
    return you
      ? 'You have the belt and sit this one out. The MVP of this round gets it.'
      : `${HOLDER.name} has the belt and is not in this round. The MVP gets it.`;
  const o = against(HOLDER.id);
  if (!o)
    return you
      ? 'You have the belt. If you lose, it goes to whoever stood in your lane.'
      : `${HOLDER.name} has the belt. If ${HOLDER.side} loses, it goes to whoever stood in the same lane.`;
  return you
    ? `You win: the belt stays with you. ${o.name} wins: it is gone.`
    : isMe(o.id)
      ? `You win: the belt is yours. ${HOLDER.name} wins: it stays there.`
      : `${o.name} wins: a new holder. ${HOLDER.name} wins: the belt stays.`;
}
/** What happened to the belt in a finished round. */
export function beltDid(r: Round): string {
  const s = beltIn(r),
    now = s.reign,
    to = now.player,
    old = s.before,
    you = isMe(to),
    n = nameOf(to);
  if (s.result === 'defended') return you ? 'You kept the belt.' : `${n} kept the belt.`;
  if (s.result === 'first' || !old) return `${you ? 'You were' : `${n} was`} the first to have the belt.`;
  const from = isMe(old) ? 'you' : nameOf(old);
  return s.result === 'lane'
    ? `${you ? 'You' : n} took the belt from ${from} in lane.`
    : now.beaten
      ? `${you ? 'You' : n} got the belt as MVP, ${from} lost it.`
      : `${from === 'you' ? 'You were' : `${from} was`} not there, so ${you ? 'you' : n} got the belt as MVP.`;
}
