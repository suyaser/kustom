// Every sentence about the belt, in one place. Whoever looks is "you", everybody else goes by name.
import {
  day,
  demo,
  headToHead,
  LIVE,
  player,
  reigns,
  rounds,
  score,
  type Lane,
  type Player,
  type Reign,
} from '../data/facts';
import { MINE } from '../data/me';
import { seats, type Phase } from '../night';

/** Who is looking, when we know it. */
export const YOU: string | null = MINE;
export const isYou = (id: string | null) => id !== null && id === YOU;
/** Their card, or `null` for somebody the list does not have yet. */
export const card = (id: string): Player | null => {
  try {
    return player(id);
  } catch {
    return null;
  }
};
export const inThe = (l: Lane | null) =>
  l === null
    ? ''
    : l === 'ADC'
      ? 'as ADC'
      : l === 'Support'
        ? 'as support'
        : l === 'Jungle'
          ? 'in the jungle'
          : `in the ${l.toLowerCase()} lane`;
const laneWord = (l: Lane | null) => (l === null ? '' : l === 'ADC' ? 'ADC' : l.toLowerCase());
export const roundOf = (no: number) => rounds[no - 1]!;
/** The reign after this one. */
export const nextOf = (r: Reign): Reign | null => (r.lostRound === null ? null : (reigns[r.no] ?? null));
export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n}\u00a0times`);
/** A name of one long word gets narrow letters in a headline, or it would be broken in the middle. */
export const tight = (text: string, room: number) =>
  text.split(/\s/).some((w) => w.length > room) ? 'bl-long' : undefined;
export const some = (n: number, one: string, many = one + 's') => `${n}\u00a0${n === 1 ? one : many}`;
/** "24 December", and "24 December 2025" as soon as that could be another one. */
const LAST = rounds[rounds.length - 1]?.date ?? '2026-12-31',
  far = (ym: string) =>
    (+LAST.slice(0, 4) - +ym.slice(0, 4)) * 12 + (+LAST.slice(5, 7) - +ym.slice(5, 7)) > 9;
export const when = (date: string) => day(date) + (far(date) ? ` ${date.slice(0, 4)}` : '');
export const monthOf = (ym: string) =>
  day(ym.slice(0, 7) + '-01').split(' ')[1]! + (far(ym) ? ` ${ym.slice(0, 4)}` : '');

/* ------------------------------------------------------------------ on a plate */
/** One line of a plate: where the belt came from. */
export const won = (r: Reign, short = false) =>
  r.how === 'lane'
    ? `Won it from ${r.fromName}${short || !r.entry.lane ? '' : `, ${laneWord(r.entry.lane)}`}`
    : r.how === 'first'
      ? 'Had it first'
      : short
        ? r.entry.mark === 'MVP'
          ? 'Got it as MVP'
          : 'Best of the winners'
        : `${r.entry.mark === 'MVP' ? 'MVP' : 'Best of the winners'}, ${r.fromName} ${r.beaten ? 'lost' : 'sat out'}`;
export const kept = (r: Reign) =>
  r.kept === 0 ? '' : r.kept === 1 ? 'Kept it one round' : `Kept it ${r.kept} rounds`;
/** Pressed into the leather under somebody's own plates: who had it after. */
export const after = (r: Reign) => {
  const n = nextOf(r);
  return !n
    ? isYou(r.player)
      ? 'You have it now'
      : 'Has it now'
    : n.how === 'lane'
      ? `Then ${n.name} won it`
      : `Then ${n.name} got it`;
};
export const spoken = (r: Reign) =>
  `${r.name}, ${when(r.date)}, with ${r.entry.champ.name}. ${won(r)}. ${[kept(r), after(r)].filter(Boolean).join('. ')}.`;

/* ------------------------------------------------------------------ in the open plate */
const who = (id: string | null, name: string | null) => (isYou(id) ? 'you' : (name ?? '')),
  Who = (id: string | null, name: string | null) => (isYou(id) ? 'You' : (name ?? ''));
const best = (r: Reign) => (r.entry.mark === 'MVP' ? 'the MVP' : 'the best of the winners'),
  as = (r: Reign) => (r.entry.mark === 'MVP' ? 'as MVP' : 'as the best of the winners');
export const headline = (r: Reign) => {
  const a = Who(r.player, r.name);
  return r.how === 'lane'
    ? `${a} won it from ${who(r.from, r.fromName)}`
    : r.how === 'first'
      ? `${a} had it first`
      : `${a} got it ${as(r)}`;
};
const role = (l: Lane | null) => (l === null ? 'the same lane' : l === 'ADC' ? 'ADC' : l.toLowerCase());
/** The rule, told with this one round. */
export function why(r: Reign): string {
  const a = who(r.player, r.name),
    old = Who(r.from, r.fromName),
    both = isYou(r.player) || isYou(r.from) ? 'Both of you' : 'Both';
  if (r.how === 'first') return `The first round this site ever saw. The belt went to ${best(r)}.`;
  if (r.how === 'lane')
    return `${both} played ${role(r.entry.lane)}. ${isYou(r.from) ? 'Your side' : `The side of ${r.fromName}`} lost the round, so the belt went to ${a}.`;
  return r.beaten
    ? `${old} had the belt and lost the round, but nobody told the site who stood in that lane. So it went to ${best(r)}: ${a}.`
    : `${old} had the belt and ${isYou(r.from) ? 'were' : 'was'} not in the round. So it went to ${best(r)}: ${a}.`;
}
/** A score that would only make fun of somebody stays away: the round has it for whoever looks there. */
const proud = (r: Reign) => r.entry.k + r.entry.a >= r.entry.d;
/** The champions of that round, in the order of the headline. Whoever lost it is named with the champion only. */
export const champs = (r: Reign) =>
  `${r.entry.champ.name}${proud(r) ? ' ' + score(r.entry) : ''}${r.beaten ? ` against ${r.beaten.champ.name}` : ''}`;
export function howLong(r: Reign): string {
  const n = nextOf(r),
    me = isYou(r.player),
    a = me ? 'You' : r.name;
  if (!n)
    return r.kept
      ? `${a} ${me ? 'have' : 'has'} kept it ${some(r.kept, 'round')} and ${me ? 'have' : 'has'} it now.`
      : `${a} ${me ? 'have' : 'has'} it now.`;
  const b = isYou(n.player) ? 'you' : n.name,
    way = n.how === 'lane' ? `${b} won it ${inThe(n.entry.lane)}`.trim() : `${b} got it ${as(n)}`,
    on = n.date === r.date ? '' : ` on ${when(n.date)}`;
  return r.kept ? `${a} kept it ${some(r.kept, 'round')}. Then ${way}${on}.` : `One round later ${way}${on}.`;
}

/* ------------------------------------------------------------------ the first look */
export interface Said {
  head: string;
  text: string;
  more?: string;
}
export function has(now: Reign): Said {
  const e = now.entry,
    you = isYou(now.player),
    a = you ? 'You' : now.name,
    had = now.kept ? ` ${a} ${you ? 'have' : 'has'} kept it ${some(now.kept, 'round')} since.` : '';
  const old = isYou(now.from) ? 'you' : now.fromName,
    was = isYou(now.from) ? 'were' : 'was',
    way =
      now.how === 'lane'
        ? `won it from ${old} ${inThe(e.lane)}`
        : now.how === 'first'
          ? 'had it first'
          : `got it ${as(now)}`,
    because =
      now.how !== 'mvp'
        ? ''
        : now.beaten
          ? `, because ${old} lost and nobody told the site who stood in that lane`
          : `, because ${old} ${was} not in the round`;
  return {
    head: you ? 'You have the belt' : `${now.name} has the belt`,
    text: `There is one belt for all of us, and every round can move it. ${a} ${way} on ${when(now.date)}, with ${e.champ.name}${proud(now) ? ', ' + score(e) : ''}${because}.${had}`,
  };
}
/** The rule, whole. Nobody should have to ask again. */
export function rule(now: Reign): Said {
  if (isYou(now.player))
    return {
      head: 'How you keep it',
      text: 'Win your round and it stays with you.',
      more: 'Lose, and it goes to whoever stood against you in lane. Sit a round out, and it goes to the MVP of that round, the best player of the side that won.',
    };
  return {
    head: 'How you get it',
    text: `Win a round against ${now.name} in lane and it is yours.`,
    more: `Is ${now.name} not in the round? Then it goes to the MVP of that round, the best player of the side that won. If ${now.name} wins, nothing changes.`,
  };
}
const nth = (n: number) => {
  const a = [
    '',
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'sixth',
    'seventh',
    'eighth',
    'ninth',
    'tenth',
  ][n];
  return (
    a ??
    `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`
  );
};
/** You and the belt. `null` while nobody knows who is looking. */
export function yours(now: Reign, list: readonly Reign[]): Said | null {
  if (!YOU) return null;
  const mine = list.filter((r) => r.player === YOU),
    n = mine.length,
    last = mine.reduce<Reign | null>((a, b) => (!a || b.no > a.no ? b : a), null),
    long = Math.max(0, ...mine.map((r) => r.kept));
  if (isYou(now.player))
    return {
      head: `Your ${nth(n)} time with it`,
      text:
        n > 1
          ? `The first time was ${when(mine.reduce((a, b) => (b.no < a.no ? b : a)).date)}.${long > 0 ? ` The longest you kept it: ${some(long, 'round')}.` : ''}`
          : 'Every round you win from here puts a red stone on your plate.',
    };
  if (last)
    return {
      head: `You had it ${times(n)}`,
      text: `${n === 1 ? 'That was on' : 'The last time was'} ${when(last.date)}. ${howLong(last)}`,
    };
  const p = card(YOU),
    t = p ? headToHead(YOU, now.player).lane : null,
    l = card(now.player)?.lane ?? null,
    home = l
      ? ` ${now.name} mostly plays ${l === 'ADC' ? 'ADC' : l === 'Jungle' ? 'jungle' : l.toLowerCase()}.`
      : '';
  return {
    head: 'You have not had it yet',
    text: `${!p || p.fought === 0 ? 'Your very first round can be the one.' : t!.games ? `Against ${now.name} in lane so far: ${t!.won} won, ${t!.lost} lost.` : `You never stood against ${now.name} in lane.`}${home}`,
  };
}
/** What is happening to the belt this minute. `null` when nothing is. */
export function rightNow(phase: Phase, here: readonly string[], now: Reign): string | null {
  const you = isYou(now.player),
    a = you ? 'You' : now.name,
    be = you ? 'are' : 'is';
  if (phase === 'door')
    return here.includes(now.player) ? `${a} ${be} here tonight, so the belt is at stake.` : null;
  if ((phase !== 'ready' && phase !== 'on') || (LIVE && !LIVE.seats)) return null;
  const no = `Round ${demo.round.inNight} ${phase === 'on' ? 'is on' : 'is about to start'}.`,
    s = seats.find((x) => x.id === now.player);
  if (!s) return `${no} ${a} ${be} not in it, so its MVP gets the belt.`;
  const v = s.sure ? seats.find((x) => x.lane === s.lane && x.side !== s.side && x.sure) : null;
  if (!v) return `${no} ${a} ${be} in it, so the belt is at stake.`;
  if (isYou(v.id)) return `${no} You stand against ${now.name} ${inThe(s.lane)}. Win, and the belt is yours.`;
  return `${no} ${v.name} stands against ${you ? 'you' : now.name} ${inThe(s.lane)}. Whoever wins has the belt.`;
}

/* ------------------------------------------------------------------ beside the strap */
const count = (list: { id: string; name: string }[]) => {
  const m = new Map<string, { id: string; name: string; n: number }>();
  for (const x of list) {
    const c = m.get(x.id);
    if (c) c.n++;
    else m.set(x.id, { ...x, n: 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
};
const names = (l: { id: string; name: string; n: number }[]) => {
  const top = l.slice(0, 4),
    rest = l.length - top.length,
    t = top.map((x) => `${isYou(x.id) ? 'you' : x.name}${x.n > 1 ? ' ' + times(x.n) : ''}`);
  return rest > 0
    ? `${t.join(', ')} and ${some(rest, 'other')}`
    : t.length > 1
      ? `${t.slice(0, -1).join(', ')} and ${t[t.length - 1]}`
      : t.join('');
};
/** Somebody's whole story with the belt: `mine` is newest first. */
export function story(mine: readonly Reign[]): { head: string; lines: string[] } {
  const a = mine[0]!,
    z = mine[mine.length - 1]!,
    you = isYou(a.player),
    n = mine.length,
    long = mine.reduce((x, y) => (y.kept > x.kept ? y : x)),
    lost = count(
      mine.flatMap((r) => {
        const x = nextOf(r);
        return x && x.how === 'lane' ? [{ id: x.player, name: x.name }] : [];
      }),
    ),
    took = count(mine.filter((r) => r.how === 'lane').map((r) => ({ id: r.from!, name: r.fromName! }))),
    gift = mine.filter((r) => r.how !== 'lane'),
    mvp = gift.length,
    how = gift.every((r) => r.entry.mark === 'MVP') ? 'as MVP' : 'as the best of the winners',
    once = `Got it ${how}${n === 1 ? '' : ' ' + times(mvp)}.`;
  const lines = [
    n === 1
      ? `On ${when(a.date)}.`
      : a.date === z.date
        ? `All on ${when(a.date)}.`
        : `First on ${when(z.date)}, last on ${when(a.date)}.`,
  ];
  if (long.kept)
    lines[0] +=
      n === 1
        ? ` Kept it ${some(long.kept, 'round')}.`
        : ` The longest ${you ? 'you' : 'they'} kept it: ${some(long.kept, 'round')}.`;
  if (took.length) lines.push(`Won it from ${names(took)}.${mvp ? ' ' + once : ''}`);
  else if (mvp) lines.push(once);
  if (lost.length) lines.push(`Lost it to ${names(lost)}.`);
  return {
    head: nextOf(a)
      ? `${you ? 'You' : a.name} had it ${times(n)}`
      : `${you ? 'You have' : `${a.name} has`} it for the ${nth(n)} time`,
    lines,
  };
}
