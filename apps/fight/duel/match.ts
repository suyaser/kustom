// A match of a tournament is an ordinary duel, only what follows from it is another thing: somebody goes on in the bracket, and
// somebody is out. That is worked out here once, from the bracket as the server tells it, for the duel's page, the card and the wall.
import type { CupMatch, CupView, DuelBoard, DuelSide, DuelView } from '../data/duel';
import { cupName, roundIn, waitsFor } from './cup-words';
import { called, duelAt, nameIn, other, sideOf } from './words';

const SIDES: DuelSide[] = ['a', 'b'];

/** Games somebody has to win. */
export const needsOf = (view: DuelView): number => view.cup?.needs ?? (view.crown ? 2 : 1);
/** As many as it can have. Whoever begins one game up has the first of them already. */
export const mostOf = (view: DuelView): number => needsOf(view) * 2 - 1 - (view.cup?.lead ? 1 : 0);

/** "Rift Cup 1" */
export const cupOf = (view: DuelView): string => (view.cup ? cupName({ no: view.cup.cup }) : '');
/** "Semi-final, Rift Cup 1" */
export const roundOf = (view: DuelView): string => (view.cup ? `${view.cup.name}, ${cupOf(view)}` : '');
export const isFinal = (view: DuelView): boolean => view.cup?.name === 'Final';

/** The tournament and the place in its bracket, as long as the board has them and this duel still is that match. */
export function matchOf(board: DuelBoard, view: DuelView): { cup: CupView; match: CupMatch } | null {
  const cup = view.cup ? board.cups[view.cup.id] : undefined,
    match = cup?.matches.find((one) => one.duel === view.id);
  return cup && match ? { cup, match } : null;
}
/** Who has won the whole tournament with this duel. It is the final, or the last one when nobody was left to play the final. */
export function cupWon(view: DuelView): DuelSide | null {
  for (const move of view.outcome?.moved ?? []) if (move.what === 'cup') return sideOf(view, move.to);
  return null;
}
/** Whom the pictures show as the winner: a final that nobody had to play has one too. */
export const winnerOf = (view: DuelView): DuelSide | null => cupWon(view) ?? view.won;
/** Who goes through, also without a game. `null`: neither of them. `undefined`: that is still open, or was never decided. */
export function through(board: DuelBoard, view: DuelView): DuelSide | null | undefined {
  const at = matchOf(board, view);
  if (at && at.match.how !== null) return at.match.won;
  if (at || view.won) return view.won ?? undefined;
  // an older tournament has no bracket here any more
  const { off } = view;
  return off ? (off.by && off.why !== 'host' ? other(off.by) : null) : undefined;
}

/** How a match ended that nobody has won by playing: who did not come, and who goes through all the same. */
export function ending(board: DuelBoard, view: DuelView, me: DuelSide | null): string {
  const at = matchOf(board, view),
    won = through(board, view),
    why = at?.match.how === 'host' ? 'host' : view.off?.why,
    final = isFinal(view),
    You = (side: DuelSide): string => (side === me ? 'You' : nameIn(board, view, side)),
    you = (side: DuelSide): string => (side === me ? 'you' : nameIn(board, view, side));
  if (won === undefined)
    return at || view.off
      ? `${cupOf(view)} was called off before this was decided.`
      : 'This match is not on any more. The bracket has changed.';
  if (won === null) {
    const none = final ? 'Nobody wins the cup.' : 'Nobody goes through.';
    if (why === 'late') return `Neither of ${me ? 'you' : 'them'} locked in time. ${none}`;
    if (why === 'left') return `${me ? 'You both' : 'They both'} gave up. ${none}`;
    return `It was never settled. ${none}`;
  }
  if (why === 'host') return final ? `A host gave ${you(won)} the cup.` : `A host put ${you(won)} through.`;
  const s = won === me ? '' : 's';
  return `${You(other(won))} ${why === 'late' ? 'did not lock in time' : 'gave up'}. ${You(won)} ${
    final ? `win${s} the cup` : s ? 'goes through' : 'go through'
  }.`;
}

interface Came {
  match: CupMatch;
  /** The side they came in on. */
  side: DuelSide;
}
/** The match the winner or the loser of this one comes to. Where nobody can stand opposite they go through at once. */
function next(cup: CupView, no: number, as: 'won' | 'lost'): Came | null {
  for (const match of cup.matches)
    for (const side of SIDES) {
      const from = match[side],
        it = 'won' in from ? from.won : 'lost' in from ? from.lost : 0;
      if (it !== no || !(as in from)) continue;
      return match.empty[other(side)] && match.part !== 'final'
        ? next(cup, match.no, 'won')
        : { match, side };
    }
  return null;
}
/** Where somebody has to go from here. `null`: they are out, or it was the last one. */
function goesTo({ cup, match }: { cup: CupView; match: CupMatch }, side: DuelSide): Came | null {
  if (match.won === side) return next(cup, match.no, 'won');
  // only whoever has not lost before has another life, and only when one of the two has won
  return match.won && match.part === 'up' && cup.rules.lives === 2 ? next(cup, match.no, 'lost') : null;
}
/** Has this one of the two another life if they lose here? */
export function spare(board: DuelBoard, view: DuelView): boolean {
  const at = matchOf(board, view);
  return at !== null && at.match.part === 'up' && at.cup.rules.lives === 2;
}

export interface After {
  /** The one thing that follows: "You are in the final". */
  big: string;
  small: string;
  /** Your next match, when it is on already. */
  go: { say: string; href: string } | null;
}

/** What follows from a match that is over, for one of its two or for everybody else. */
export function after(board: DuelBoard, view: DuelView, me: DuelSide | null): After {
  const at = matchOf(board, view),
    champion = cupWon(view),
    say = (big: string, small = ''): After => ({ big, small, go: null });
  if (champion && view.cup) {
    const cup = board.cups[view.cup.id],
      has = board.champions[0]?.cup === view.cup.id,
      keeps = 'until somebody wins the next one.',
      second = cup ? `came second of ${cup.players.length}` : 'came second',
      name = nameIn(board, view, champion);
    if (me === champion)
      return say(has ? 'The cup is yours' : `You won ${cupOf(view)}`, has ? `You have it ${keeps}` : '');
    if (me) return say(`You ${second}`, `${name} ${has ? `has the cup ${keeps}` : `won ${cupOf(view)}.`}`);
    return say(
      has ? `${name} has the cup` : `${name} won ${cupOf(view)}`,
      `${nameIn(board, view, other(champion))} ${second}.`,
    );
  }
  if (!at) return say('');
  const { cup, match } = at,
    name = (side: DuelSide): string => (side === me ? 'You' : nameIn(board, view, side)),
    is = (side: DuelSide): string => (side === me ? 'You are' : `${name(side)} is`),
    // what was played stands, but a host has put the other one through
    fixed = match.how === 'host' && view.won !== null && match.won !== view.won,
    last = cup.won ? `${called(board, cup.won)} won ${cupOf(view)}.` : '';
  if (match.how === null) return say('', 'What was played still counts for the ladder.');
  if (!match.won)
    return say(
      me ? 'You are both out' : 'They are both out',
      [fixed ? 'A host decided that.' : '', last].filter(Boolean).join(' '),
    );

  /** One of them in the bracket: the round they are in, and against whom. */
  const path = (side: DuelSide): { say: string; more: string; came: Came | null } => {
    const came = goesTo(at, side);
    if (!came) return { say: `${is(side)} out`, more: '', came };
    const round = roundIn(came.match.name);
    if (came.match.how !== null) return { say: `${name(side)} went on to ${round}`, more: '', came };
    const foe = came.match.who[other(came.side)];
    return {
      say: `${is(side)} in ${round}`,
      more: foe
        ? `${name(side)} ${side === me ? 'play' : 'plays'} ${foe === board.me ? 'you' : called(board, foe)} there.`
        : `${name(side)} ${side === me ? 'wait' : 'waits'} for ${waitsFor(board, cup, came.match, other(came.side))}.`,
      came,
    };
  };
  const mine = path(me ?? match.won),
    theirs = path(other(me ?? match.won)),
    // from an older match as well: the one they are in now
    on = me && cup.matches.find((one) => one.no === cup.mine),
    id = on && on.no !== match.no ? on.duel : null;
  return {
    big: mine.say,
    small: [
      fixed ? ending(board, view, me) : '',
      mine.more,
      // whoever has another life left goes on below, and that is worth saying
      !me || !mine.came ? `${theirs.say}.` : '',
      last,
    ]
      .filter(Boolean)
      .join(' '),
    go:
      on && id && board.duels[id]
        ? {
            say: /final$/i.test(on.name) ? `Go to ${roundIn(on.name)}` : 'Go to your next match',
            href: duelAt(id),
          }
        : null,
  };
}
