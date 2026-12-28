// What the window says about this very moment, in plain words. Every line is true for whoever is looking: one of the ten,
// somebody who sits the round out, somebody the site does not know. A lane nobody told the site is our guess, and it always carries its question mark.
// A list of sentences is one sentence in several lengths, the longest first: the window takes the first one that fits.
import { day, demo, headToHead, LATE, LIVE, playerAt, START, type Side } from '../data/facts';
import { news } from '../data/lanes';
import { KNOWN, MINE } from '../data/me';
import {
  BLIND,
  CERTAIN,
  CLASH,
  HOLDER,
  LOOSE,
  ME,
  NEW_HOLDER,
  PICKED,
  PLAYING,
  RIVAL,
  seatOf,
  seats,
  type Night,
  type Seat,
} from '../night';
import { isDom, theDom, titleSay } from './dom-say';

export { KNOWN };
/** We know who is looking, and that person is one of the ten of this round. */
export const IN = PLAYING;
const no = demo.round.no;
export const ROUND = demo.round.inNight;
export const isMe = (id: string): boolean => MINE !== null && id === MINE;
/** Every lane of this round is known: the League lobby said it, a draw, the scoreboard, or the people here. Else some of them are our guess. */
export const LANED: boolean = !BLIND && seats.every((s) => s.sure);
/** "Mid", or "Mid?" as long as nobody said so. */
export const laneOf = (...s: Seat[]): string => `${s[0]!.lane}${s.every((x) => x.sure) ? '' : '?'}`;
/** The lane of a pair. One of the two is known: then the lane is, and only the other name is our guess. */
export const laneIn = (a: Seat, b: Seat): string => `${a.lane}${a.sure || b.sure ? '' : '?'}`;
export const nameIn = (s: Seat, o: Seat): string => (!s.sure && o.sure ? `${s.name}?` : s.name);
/** Whoever stands in the same lane on the other side, when both are known. */
export const facing = (s: Seat | undefined): Seat | undefined =>
  s?.sure ? seats.find((x) => x.sure && x.lane === s.lane && x.side !== s.side) : undefined;

export interface Words {
  big: string[];
  small: string[];
}
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const word = (n: number) => NUMBERS[n] ?? String(n);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const Word = (n: number) => cap(word(n));
export const roundsOf = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`;
export const th = (n: number) =>
  `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
export const other = (s: Side): Side => (s === 'blue' ? 'red' : 'blue');
/** "With Bot, knifiy, PRT Empty and Menaçe." in as many names as fit. */
export const together = (names: string[], before = 'With '): string[] => {
  const n = names.length;
  if (!n) return [''];
  const all = n === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[n - 1]}`;
  return [
    `${before}${all}.`,
    ...(n > 3 ? [`${before}${names[0]}, ${names[1]} and ${word(n - 2)} more.`] : []),
    ...(n > 1 ? [`${before}${names[0]} and ${word(n - 1)} more.`] : []),
  ];
};

/* ------------------------------------------------------------------- two people */

/** How these two stood before this round: against each other in any lane first (the same count as on the page), then in this lane. */
export function stood(a: Seat, b: Seat): Words {
  const h = headToHead(a.id, b.id, no),
    t = h.all,
    l = h.lane,
    o = h.together,
    you = isMe(a.id),
    lead = you ? 'You lead' : `${a.name} leads`;
  if (!t.games)
    return {
      big: [you ? `First time against ${b.name}.` : 'First time against each other.', 'First time.'],
      small: [
        o.games
          ? `On the same side ${you ? 'you' : 'they'} won ${o.won} of ${o.games}.`
          : `${you ? 'You' : 'They'} never played together either.`,
      ],
    };
  const big =
    t.won === t.lost
      ? [`${you ? `You and ${b.name}` : 'So far'}: ${word(t.won)} each.`, `${Word(t.won)} each so far.`]
      : t.won > t.lost
        ? [`${lead} ${b.name} ${t.won} to ${t.lost}.`, `${lead} ${t.won} to ${t.lost}.`]
        : [
            `${b.name} leads ${you ? 'you' : a.name} ${t.lost} to ${t.won}.`,
            `${b.name} leads ${t.lost} to ${t.won}.`,
          ];
  // the date belongs to the picture above it: both hang there as in that round
  const hangs = demo.fights.find(
      (x) => x.from && [x.blue.player, x.red.player].every((p) => p === a.id || p === b.id),
    )?.from,
    last = (hangs && t.list.find((m) => m.round === hangs.round)) ?? t.last!,
    which =
      last === t.last ? 'Last time' : last.round === l.last?.round ? 'Last time in lane' : 'In the picture',
    when = [
      `${which}: ${day(last.date)}, ${you ? (last.won ? 'you won' : 'you lost') : `${last.won ? a.name : b.name} won`}.`,
      `${which}: ${day(last.date)}.`,
    ];
  const small =
    !a.sure || !b.sure || l.games === t.games
      ? when
      : !l.games
        ? ['Never in this lane before.']
        : [
            l.won === l.lost
              ? `In this lane ${word(l.won)} each.`
              : l.won > l.lost
                ? `In this lane ${you ? 'you lead' : `${a.name} leads`} ${l.won} to ${l.lost}.`
                : `In this lane ${b.name} leads ${l.lost} to ${l.won}.`,
          ];
  return { big, small };
}
/** Somebody was pressed. */
export function about(s: Seat): Words {
  const p = playerAt(s.id, no),
    had = p.belt.times,
    has = s.id === HOLDER.id,
    lane = p.lane
      ? [`${roundsOf(p.fought)} here, most of them ${p.lane}.`, `${roundsOf(p.fought)} here.`]
      : [`${roundsOf(p.fought)} here.`];
  // the title of the lane they stand in: it goes before everything but the belt
  const dom = isDom(s) ? theDom(s.lane) : null,
    belt = [
      ...(dom
        ? [isMe(s.id) ? `You have the belt and are ${dom}.` : `${s.name} has the belt and is ${dom}.`]
        : []),
      isMe(s.id) ? 'You have the belt.' : `${s.name} has the belt.`,
    ];
  if (isMe(s.id))
    return {
      big: has
        ? belt
        : [`You: ${roundsOf(p.fought)} here, ${p.won} won.`, `You: ${roundsOf(p.fought)} here.`],
      small: [
        has
          ? dom
            ? 'Lose and your lane opponent takes the belt.'
            : 'Lose a round and your lane opponent takes it.'
          : dom
            ? `You are ${dom}.`
            : had
              ? `You had the belt ${had === 1 ? 'once' : had === 2 ? 'twice' : `${word(had)} times`}.`
              : 'The belt was never yours so far.',
      ],
    };
  if (!p.fought) return { big: [`${s.name} is new here.`], small: [`Everybody starts at ${START}.`] };
  if (!KNOWN)
    return {
      big: has ? belt : lane.map((x) => `${s.name}: ${x}`),
      small: [
        has
          ? dom
            ? 'Win against them in lane and the belt is yours.'
            : 'Win a round against them in lane and it is yours.'
          : dom
            ? `${cap(dom)}.`
            : had
              ? `Had the belt ${had === 1 ? 'once' : had === 2 ? 'twice' : `${word(had)} times`}.`
              : 'Never had the belt so far.',
      ],
    };
  const h = headToHead(MINE!, s.id, no),
    a = h.all,
    t = h.together,
    side = t.games ? [`On the same side you won ${t.won} of ${t.games}.`] : lane,
    both = dom ? [`${cap(dom)}. ${side[0]}`, `${cap(dom)}.`] : side;
  if (!a.games)
    return { big: [`You never played against ${s.name}.`, `${s.name}: never against you.`], small: both };
  return {
    big: [
      a.won === a.lost
        ? `You and ${s.name}: ${word(a.won)} each.`
        : a.won > a.lost
          ? `You lead ${s.name} ${a.won} to ${a.lost}.`
          : `${s.name} leads you ${a.lost} to ${a.won}.`,
    ],
    small: has ? belt : both,
  };
}

/* -------------------------------------------------------------------- the belt */

/** What this round can do to the belt. */
export const stake = ((): Words => {
  const h = HOLDER,
    x = LOOSE ? undefined : facing(h);
  if (LOOSE)
    return {
      big: isMe(h.id)
        ? ['You have the belt and sit this one out.', 'You have the belt, but not this round.']
        : [
            `${h.name} has the belt and sits this one out.`,
            `${h.name} has the belt, but sits out.`,
            `${h.name} sits this one out.`,
          ],
      small: ['So the MVP of this round gets the belt.', 'The MVP gets the belt.'],
    };
  if (isMe(h.id))
    return {
      big: ['You have the belt.'],
      small: x
        ? [`Win and you keep it. Lose and ${x.name} takes it.`, `Lose and ${x.name} takes it.`]
        : ['Lose and your lane opponent takes it.'],
    };
  if (x && isMe(x.id))
    return { big: [`${h.name} has the belt.`], small: ['Win this round and it is yours.'] };
  return {
    big: [`${h.name} has the belt.`],
    small: x
      ? [`If ${x.side} wins, ${x.name} takes it.`]
      : [`Win against ${h.name} in lane and it is yours.`, 'Win against them in lane and it is yours.'],
  };
})();
/** What the round did to it. */
export const moved = ((): string => {
  const a = HOLDER,
    b = NEW_HOLDER,
    r = demo.belt.result;
  if (r === 'defended' || a.id === b.id)
    return isMe(b.id) ? 'You kept the belt.' : `${b.name} kept the belt.`;
  if (r === 'lane')
    return isMe(b.id)
      ? `You took the belt from ${a.name}.`
      : isMe(a.id)
        ? `${b.name} took the belt from you.`
        : `${b.name} took the belt from ${a.name}.`;
  return isMe(b.id) ? 'The belt is yours now.' : `${b.name} has the belt now.`;
})();
/** Who has it today, for the evenings when nothing is going on. */
export const holds: string[] = isMe(NEW_HOLDER.id)
  ? ['You have the belt.']
  : [
      `${NEW_HOLDER.name} has the belt. Win against them in lane and it is yours.`,
      `${NEW_HOLDER.name} has the belt.`,
    ];

/* ------------------------------------------------------------------- the moment */

/** How long the round is on, in whole minutes. `null` when nobody told the site. */
export const minutes = (): number | null => {
  const t = LIVE?.startedAt ? Date.parse(LIVE.startedAt) : NaN,
    m = Math.floor((Date.now() - t) / 60000);
  return m >= 0 && m < 100 ? m : null;
};
/** Your own place in this round, or what there is to see for somebody who has none. */
export const place = (): Words => (where ??= here());
let where: Words | null = null;
function here(): Words {
  if (IN && CERTAIN)
    return {
      big: [`You are ${ME.lane}, against ${RIVAL.name}.`, `${ME.lane}, against ${RIVAL.name}.`],
      small:
        ME.id === HOLDER.id || RIVAL.id === HOLDER.id
          ? stake.small
          : titleSay()?.moves
            ? titleSay()!.say
            : stood(ME, RIVAL).big,
    };
  if (IN && ME.sure)
    return {
      big: [`You are ${ME.lane}. Against ${RIVAL.name}?`, `${ME.lane}. Against ${RIVAL.name}?`],
      small: stood(ME, RIVAL).big,
    };
  if (IN)
    return {
      big: [`You play ${cap(ME.side)}.`],
      small: together(seats.filter((s) => s.side === ME.side && s.id !== ME.id).map((s) => s.name)),
    };
  const x = facing(seats.find((s) => s.id === HOLDER.id));
  return {
    big: ['The teams are set.'],
    small: x
      ? [`${HOLDER.name} against ${x.name} for the belt.`, 'See who plays whom.']
      : ['See who plays whom.'],
  };
}
/** Not every lane is known: why, and what helps. */
export const unsure = (can: boolean): Words => {
  const two =
      CLASH && CLASH.ids.length === 2
        ? [...CLASH.ids]
            .sort((a) => (isMe(a) ? -1 : 1))
            .map((id) => (isMe(id) ? 'You' : seatOf(id).name))
            .join(' and ')
        : null,
    press = can ? 'Press two names, they swap.' : 'Press your name, then you can put them right.';
  if (CLASH)
    return {
      big: [
        ...(two ? [`${two} both picked ${CLASH.lane}.`] : []),
        `${Word(CLASH.ids.length)} picked ${CLASH.lane}.`,
      ],
      small: [
        `Change it in the League lobby. ${can ? 'Or press two names, they swap.' : ''}`.trim(),
        'Change it in the League lobby.',
      ],
    };
  if (PICKED)
    return {
      big: ['Somebody picked no role.', 'Not all roles are picked.'],
      small: [
        `Pick it in the League lobby. ${can ? 'Or press two names, they swap.' : ''}`.trim(),
        'Pick it in the League lobby.',
      ],
    };
  return {
    big: ['The lanes are a guess.'],
    small: can ? ['Wrong? Press two names, they swap.', press] : [press, 'The sides are from the lobby.'],
  };
};
/** Somebody has just said who plays which lane, or picked another role in the League lobby: whose, and who said it. For a few seconds, then it is no news any more. */
export function justSaid(): { ids: string[]; words: Words } | null {
  const n = LIVE ? news(LIVE.lobby) : null,
    on = n ? seats.filter((s) => n.ids.includes(s.id)) : [];
  if (!n || Date.now() - n.at > 7000) return null;
  if (n.league) {
    const now = on.filter((s) => s.sure);
    if (!now.length) return null;
    return {
      ids: now.map((s) => s.id),
      words: {
        big:
          now.length > 2
            ? ['The lanes have changed.']
            : [
                `${now.map((s, i) => `${isMe(s.id) ? (i ? 'you are' : 'You are') : `${s.name} is`} ${s.lane}`).join(', ')}.`,
                'Two lanes have changed.',
              ],
        small: ['Picked in the League lobby.'],
      },
    };
  }
  const said = on.filter((s) => s.sure),
    who = (s: Seat) => (isMe(s.id) ? 'You are' : `${s.name} is`),
    mine = isMe(n.by),
    by =
      !n.by || mine
        ? ''
        : (() => {
            try {
              return seatOf(n.by).name;
            } catch {
              return '';
            }
          })();
  return {
    ids: n.ids,
    words: {
      big:
        said.length === 1
          ? [`${who(said[0]!)} ${said[0]!.lane}.`]
          : said.length === 2
            ? [
                `${who(said[0]!)} ${said[0]!.lane}, ${isMe(said[1]!.id) ? 'you are' : `${said[1]!.name} is`} ${said[1]!.lane}.`,
                'Two lanes changed.',
              ]
            : ['The lanes are set.'],
      small: mine ? ['Everybody here sees it now.'] : by ? [`${by} said so.`] : ['Somebody here said so.'],
    },
  };
}
/** The one line on top of the window. Never empty. */
export function momentOf(n: Night): Words {
  const here = n.here.length,
    left = 10 - here;
  switch (n.phase) {
    case 'quiet':
      return LATE
        ? { big: ['The round is over.'], small: ['The result comes in a moment.'] }
        : { big: ['Nobody is here yet.'], small: holds };
    case 'door':
      if (!here) return { big: ['The lobby is open.'], small: ['Nobody is in it yet.'] };
      if (here > 10)
        return {
          big: [`${here} are here.`],
          small: [`Ten play, ${word(here - 10)} ${here === 11 ? 'sits' : 'sit'} out.`],
        };
      return left
        ? {
            big: [`${here} of 10 ${here === 1 ? 'is' : 'are'} here.`],
            small: [`${Word(left)} more to come.`],
          }
        : {
            big: ['All ten are here.'],
            small: ['Sit five and five, then the teams hang here.', 'Sit five and five.'],
          };
    case 'teams':
      return n.drawn.includes(ME.lane)
        ? place()
        : {
            big: ['The draw is on.'],
            small: ['Who plays which lane, against whom.', 'Who plays against whom.'],
          };
    case 'ready':
      return place();
    case 'on': {
      const m = minutes(),
        at = m === null ? '' : m === 0 ? ', it just began' : `, ${m} ${m === 1 ? 'minute' : 'minutes'} in`;
      return {
        big: [`Round ${ROUND} is on${at}.`, `Round ${ROUND} is on.`],
        small: BLIND
          ? ['Nobody told the site the teams.', 'The teams are not known.']
          : IN
            ? place().big
            : place().small,
      };
    }
    case 'over':
      return {
        big: [`${cap(demo.round.winner)} won round ${ROUND}.`, `${cap(demo.round.winner)} won.`],
        small: [moved],
      };
    case 'again':
      return { big: ['One more?'], small: [`${n.back.length} of 10 are still here.`] };
  }
}
