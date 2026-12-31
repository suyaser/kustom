// The words of a tournament, in one place: its page, the front of the Rift Duel and the small window say the same about it.
import { DUEL_UNDO_MS } from '../../../packages/core/src/duel/model';
import type {
  CupGames,
  CupLives,
  CupMatch,
  CupMinutes,
  CupOrder,
  CupRules,
  CupView,
  DuelBoard,
  DuelCard,
  DuelSide,
  DuelView,
} from '../data/duel';
import { CARDS, called, left, other } from './words';

export const CUP_FRONT = '#duel/cup';
export const cupAt = (id: string): string => `${CUP_FRONT}/${id}`;
/** Where the next one is opened. */
export const CUP_NEW = `${CUP_FRONT}/new`;
/** "Rift Cup 1", with the number on the same line wherever a sentence breaks. */
export const cupName = ({ no }: { no: number }): string => `Rift Cup\u00a0${no}`;

/* ---- how it is played, as it stands on the buttons and on the page ---- */

export interface Choice {
  name: string;
  /** What it means for the one who reads it. */
  rule: string;
}
export const LIVES: Record<CupLives, Choice> = {
  1: { name: 'One life', rule: 'Lose and you are out.' },
  2: {
    name: 'Two lives',
    rule: 'With a lower bracket: lose once and you play on there. Lose twice and you are out.',
  },
};
export const ORDERS: Record<CupOrder, Choice> = {
  draw: { name: 'By lot', rule: 'The site draws who meets whom.' },
  ladder: { name: 'By the ladder', rule: 'The best of this month meet last.' },
  hand: { name: 'By hand', rule: 'Whoever opens it puts the list in order.' },
};
export const MINUTES: Record<CupMinutes, Choice> = {
  30: {
    name: '30 minutes',
    rule: '30 minutes to lock your champion, two hours to play. For a quick evening.',
  },
  60: { name: '1 hour', rule: 'An hour to lock your champion, two hours to play. For one evening.' },
  1440: { name: '24 hours', rule: '24 hours to lock your champion, 24 more to play. For a few days.' },
  2880: { name: '48 hours', rule: '48 hours to lock your champion, 48 more to play. For a slow week.' },
};
/** With two lives the final is never a single game: whoever comes into it unbeaten starts it one game up. */
export function gamesOf(games: CupGames, lives: CupLives): Choice {
  if (games === 'long') return { name: 'Long', rule: 'Two wins take a match. The final goes to three.' };
  if (games === 'normal' || lives === 2)
    return {
      name: games === 'normal' ? 'Normal' : 'Short',
      rule: 'One game each. The final goes to two wins.',
    };
  return { name: 'Short', rule: 'One game each, the final too.' };
}
/** The card as it is played in a tournament. */
export const cardIn = (card: DuelCard): Choice =>
  card === 'spin' ? { name: CARDS.spin.name, rule: 'The site draws a card for every match.' } : CARDS[card];

/** All of it, for a list. */
export const rulesOf = ({ lives, card, games, order, minutes }: CupRules): (Choice & { what: string })[] => [
  { what: 'Lives', ...LIVES[lives] },
  { what: 'Champions', ...cardIn(card) },
  { what: 'Games', ...gamesOf(games, lives) },
  { what: 'Who meets whom', ...ORDERS[order] },
  { what: 'Time for a match', ...MINUTES[minutes] },
];

/* ---- where it stands ---- */

const people = (n: number): string => (n === 1 ? 'One person is in.' : `${n} people are in.`);
/** "the semi-final", "the round of 16", "round 2 of the lower bracket". */
export function roundIn(name: string): string {
  const part = /^(Upper|Lower) bracket, round (\d+)$/.exec(name);
  return part
    ? `round ${part[2]} of the ${part[1]?.toLowerCase()} bracket`
    : `the ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}
/** Matches somebody is playing right now. */
export const running = (cup: CupView): CupMatch[] =>
  cup.step === 'on' ? cup.matches.filter((match) => match.how === null && match.duel !== null) : [];
/** Matches that are not decided yet, the ones nobody is in yet among them. */
export const toGo = (cup: CupView): number => cup.matches.filter((match) => match.how === null).length;

/** Where it stands, for everybody. */
export function cupStanding(board: DuelBoard, cup: CupView, now: number): string {
  const name = (who: string | null): string => (who === null ? 'Nobody' : called(board, who));
  switch (cup.step) {
    case 'open': {
      const wait = left((cup.until ?? now) - now),
        few = cup.players.length < cup.least;
      return `${people(cup.players.length)} It ${few ? `takes ${cup.least} and ` : ''}starts in ${wait}.`;
    }
    case 'on': {
      const on = running(cup),
        [one] = on;
      if (one && on.length === 1) return `${one.name}: ${name(one.who.a)} against ${name(one.who.b)}.`;
      return `${on.length} matches are on, ${toGo(cup)} to go.`;
    }
    case 'done':
      if (cup.won === null) return 'Nobody was left at the end.';
      return `${name(cup.won)} won it.${cup.second ? ` ${name(cup.second)} came second.` : ''}`;
    case 'off':
      if (cup.off?.why === 'few')
        return `It takes ${cup.least} people, and only ${cup.players.length} signed up.`;
      return cup.off?.by ? `${name(cup.off.by)} called it off.` : 'It was called off.';
  }
}

/** The match somebody comes from: whoever is not there yet is "the winner of Ann against Bob". */
export function waitsFor(board: DuelBoard, cup: CupView, match: CupMatch, side: DuelSide): string {
  const from = match[side],
    no = 'won' in from ? from.won : 'lost' in from ? from.lost : 0,
    before = cup.matches.find((one) => one.no === no),
    which = 'lost' in from ? 'loser' : 'winner';
  if (!before) return 'whoever comes next';
  const { a, b } = before.who;
  if (a && b) return `the ${which} of ${called(board, a)} against ${called(board, b)}`;
  const round = roundIn(before.name),
    // the ones there is only one of
    single = /^(Final|Upper final|Lower final)$/.test(before.name);
  return `the ${which} of ${single ? round : `a match in ${round.replace(/^the semi-final$/, 'the semi-finals')}`}`;
}

/** What it is for `board.me` right now. `duel`: the match to go to. `null`: they are not in it. */
export function cupMine(
  board: DuelBoard,
  cup: CupView,
  now: number,
): { say: string; duel: string | null } | null {
  const me = cup.players.find((player) => player.who === board.me);
  if (!me || board.me === null) return null;
  if (cup.step === 'open') {
    const wait = left((cup.until ?? now) - now);
    return { say: `You are in. It starts in ${wait}.`, duel: null };
  }
  if (cup.step === 'off') return { say: cupStanding(board, cup, now), duel: null };
  if (cup.won === board.me) return { say: 'You won it.', duel: null };
  if (me.lives === 0 || cup.step === 'done') {
    const last = cup.matches.find((match) => match.no === me.out);
    if (cup.second === board.me) return { say: 'You came second.', duel: null };
    return { say: last ? `You are out. It ended in ${roundIn(last.name)}.` : 'You are out.', duel: null };
  }
  const match = cup.matches.find((one) => one.no === cup.mine);
  if (!match) return { say: 'You are still in.', duel: null };
  const side: DuelSide = match.who.a === board.me ? 'a' : 'b',
    foe = match.who[other(side)];
  return foe
    ? { say: `You play ${called(board, foe)} in ${roundIn(match.name)}.`, duel: match.duel }
    : {
        say: `You are in ${roundIn(match.name)}. You wait for ${waitsFor(board, cup, match, other(side))}.`,
        duel: null,
      };
}

export interface CupDoor {
  big: string;
  small: string;
  to: string;
  /** The number on the cup beside it. */
  no?: number;
}
/** What stands on the way to it at the top of the page. While none is on it says "tournament": that is what somebody looks for. */
export function cupDoor(board: DuelBoard): CupDoor {
  const cup = board.cup === null ? undefined : board.cups[board.cup],
    { me } = board;
  if (cup?.step === 'open') {
    const many = cup.players.length,
      isIn = me !== null && cup.players.some(({ who }) => who === me),
      door = { to: CUP_FRONT, no: cup.no };
    if (isIn)
      return {
        ...door,
        big: `${cupName(cup)} is open`,
        small: many === 1 ? 'You are the first one in' : `You are in, with ${many - 1} more`,
      };
    return {
      ...door,
      big: cup.does.includes('join') ? 'Sign up for the tournament' : 'The tournament is open',
      small: `${cupName(cup)}, ${many} ${many === 1 ? 'is' : 'are'} in`,
    };
  }
  if (cup?.step === 'on') {
    const mine = cup.matches.find((match) => match.no === cup.mine && match.duel !== null),
      still = cup.players.filter(({ lives }) => lives > 0).length;
    return {
      big: mine ? 'Your match is on' : 'The tournament is on',
      small: `${cupName(cup)}, ${mine ? roundIn(mine.name) : `${still} still in`}`,
      to: CUP_FRONT,
      no: cup.no,
    };
  }
  if (cup?.won)
    return {
      big: board.canCup ? 'Open the next tournament' : 'The tournament',
      small: `${cup.won === me ? 'You have' : `${called(board, cup.won)} has`} the cup`,
      to: board.canCup ? CUP_NEW : CUP_FRONT,
      no: cup.no,
    };
  return {
    big: board.canCup ? 'Open a tournament' : 'The tournament',
    small: 'Nobody has the cup yet',
    to: CUP_FRONT,
  };
}

/** Somebody has said who won. "I won" waits for the other one's yes, "I lost" counts by itself a moment later. */
export const needsYes = ({ step, since, until }: DuelView): boolean =>
  step === 'said' && (until === null || until - since > DUEL_UNDO_MS);

/** How a match was decided, in one sentence. Empty while it is not. */
export function decidedSay(board: DuelBoard, match: CupMatch): string {
  if (match.how === null) return '';
  const { won, score } = match,
    name = (side: DuelSide): string => called(board, match.who[side]);
  if (!won) return match.who.a && match.who.b ? 'Neither of them went through.' : 'Nobody came here.';
  const w = name(won),
    l = name(other(won)),
    on = match.part === 'final' ? 'won the cup' : 'went through';
  switch (match.how) {
    case 'free':
      return `${w} ${on} without a game.`;
    case 'late':
      return `${l} did not lock in time. ${w} ${on}.`;
    case 'left':
      return `${l} gave up. ${w} ${on}.`;
    case 'host':
      return match.part === 'final' ? `A host gave ${w} the cup.` : `A host put ${w} through.`;
    default: {
      const [x, y] = [score[won], score[other(won)]];
      return x > 1 ? `${w} beat ${l} ${x}:${y}.` : `${w} beat ${l}.`;
    }
  }
}

/** How far somebody came: "Won it", "Second", "Semi-final". Empty while they are still in it. */
export function wentTo(cup: CupView, who: string): string {
  if (cup.won === who) return 'Won it';
  if (cup.second === who) return 'Second';
  const player = cup.players.find((one) => one.who === who);
  if (!player || player.lives > 0) return '';
  const last = cup.matches.find((match) => match.no === player.out);
  return last ? last.name : 'Gave up';
}
