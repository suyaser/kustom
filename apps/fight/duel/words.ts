// The words of the Rift Duel, in one place: the page and the small window say the same thing about the same duel.
import {
  DUEL_RANKS,
  DUEL_TITLES,
  type DuelBoard,
  type DuelCard,
  type DuelMove,
  type DuelSide,
  type DuelTitleId,
  type DuelView,
  type DuelWay,
} from '../data/duel';
import { nameOf } from '../ui/face';

export const DUEL_FRONT = '#duel';
export const duelAt = (id: string): string => `#duel/${id}`;
export const cardOf = (who: string): string => `#duel/p/${who}`;

export const RULE = 'Mid lane, no jungle camps. First blood, the first tower or 100 CS wins.';

/** `rule`: what it means for the one who reads it. */
export const CARDS: Record<DuelCard, { name: string; rule: string }> = {
  classic: { name: 'Classic', rule: 'Play what you want.' },
  mirror: { name: 'Mirror', rule: 'Both play the same champion. The site draws it.' },
  roulette: { name: 'Roulette', rule: 'The site gives you three champions. Pick one.' },
  choice: { name: "Enemy's Choice", rule: 'You pick what the other one has to play.' },
  spin: { name: 'Spin', rule: 'The site picks one of the four for you.' },
};
/** The three ways to win, as they stand on a button. */
export const WAYS: Record<DuelWay, string> = { blood: 'First blood', tower: 'Tower', cs: '100 CS' };
/** "won by first blood" */
export const BY: Record<DuelWay | 'gaveup', string> = {
  blood: 'by first blood',
  tower: 'by the first tower',
  cs: 'by 100 CS',
  gaveup: 'because the other one left',
};

export const other = (side: DuelSide): DuelSide => (side === 'a' ? 'b' : 'a');
/** Which of the two somebody is. `null` for everybody else. */
export const sideOf = (view: DuelView, who: string | null): DuelSide | null =>
  who === null ? null : view.a === who ? 'a' : view.b === who ? 'b' : null;
export const whoIs = (view: DuelView, side: DuelSide): string | null => (side === 'a' ? view.a : view.b);
/** A name, also of somebody who has left the group. `null`: a call to anybody. */
export const called = (board: DuelBoard, who: string | null): string =>
  who === null ? 'Anybody' : (board.people[who]?.name ?? 'Somebody');
export const nameIn = (board: DuelBoard, view: DuelView, side: DuelSide): string =>
  called(board, whoIs(view, side));

export const rankName = (rank: number): string => DUEL_RANKS[rank]?.name ?? DUEL_RANKS[0].name;
export const titleName = (id: DuelTitleId): string => DUEL_TITLES.find((t) => t.id === id)?.name ?? '';

const MIN = 60_000;
const HOUR = 60 * MIN;
const n = (x: number, one: string): string => `${x} ${one}${x === 1 ? '' : 's'}`;
/** How long there still is, in one unit that never jumps up: "47 hours", "59 minutes", "12 seconds". */
export function left(ms: number): string {
  // a moment after the call it still says 48; close to the end nobody is promised more than there is
  if (ms >= 2 * HOUR) return n((ms >= 10 * HOUR ? Math.round : Math.floor)(ms / HOUR), 'hour');
  if (ms >= 2 * MIN) return n(Math.floor(ms / MIN), 'minute');
  return n(Math.max(0, Math.ceil(ms / 1000)), 'second');
}
/** How long ago: "just now", "12 minutes ago", "3 hours ago", "yesterday", "5 days ago". */
export function ago(ms: number): string {
  if (ms < 2 * MIN) return 'just now';
  if (ms < 2 * HOUR) return `${Math.floor(ms / MIN)} minutes ago`;
  if (ms < 24 * HOUR) return `${Math.floor(ms / HOUR)} hours ago`;
  return ms < 48 * HOUR ? 'yesterday' : `${Math.floor(ms / (24 * HOUR))} days ago`;
}
/** How long somebody has had something: "for 4 minutes", "for 26 hours", "for 6 days". */
export const held = (ms: number): string => {
  if (ms < 2 * HOUR) return `for ${n(Math.max(1, Math.floor(ms / MIN)), 'minute')}`;
  if (ms < 48 * HOUR) return `for ${n(Math.floor(ms / HOUR), 'hour')}`;
  return `for ${Math.floor(ms / (24 * HOUR))} days`;
};
/** A length of a game: 7:41. */
export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Where a duel stands, for everybody who is not in it. */
export function standing(board: DuelBoard, view: DuelView): string {
  const a = nameIn(board, view, 'a'),
    b = nameIn(board, view, 'b');
  const [x, y] = [view.score.a, view.score.b],
    score = x + y > 0 ? ` It is ${x}:${y}.` : '';
  switch (view.step) {
    case 'called':
      return view.b === null ? `${a} calls out anybody.` : `${a} called out ${b}. No answer yet.`;
    case 'pick': {
      const { a: la, b: lb } = view.locked;
      const who = la === lb ? 'Both are picking in secret.' : `${la ? b : a} still has to pick.`;
      return who + score;
    }
    case 'play':
      return `The ${view.cup ? 'match' : 'duel'} is on.${score}`;
    case 'said':
      return view.cup
        ? 'The result is in. It counts unless the other one says no.'
        : 'The result is in. It counts when it is confirmed.';
    case 'split':
      return 'They do not agree on who won.';
    case 'host':
      return 'A host decides who won.';
    default:
      return over(board, view);
  }
}
/** How it ended, in one sentence. */
export function over(board: DuelBoard, view: DuelView): string {
  if (view.won) {
    const w = nameIn(board, view, view.won),
      l = nameIn(board, view, other(view.won)),
      last = view.games[view.games.length - 1];
    if (view.games.length > 1 || view.crown || (view.cup?.needs ?? 1) > 1)
      return `${w} beat ${l} ${Math.max(view.score.a, view.score.b)}:${Math.min(view.score.a, view.score.b)}.`;
    return `${w} beat ${l} ${BY[last?.way ?? 'blood']}.`;
  }
  if (!view.off) return '';
  const by = view.off.by ? nameIn(board, view, view.off.by) : null;
  if (view.cup) return offInCup(board, view, by);
  switch (view.off.why) {
    case 'refused':
      return `${by ?? 'They'} chickened out.`;
    case 'withdrawn':
      return `${by ?? 'They'} took the call-out back.`;
    case 'late':
      return view.b === null
        ? 'Nobody took it in 48 hours.'
        : by
          ? `${by} let 48 hours pass.`
          : 'Nobody did anything for 48 hours.';
    case 'left':
      return by ? `${by} left before it was decided.` : 'They called it off. Nobody won.';
    default:
      return 'Called off. Nobody won.';
  }
}

/** A match of a tournament that ended without a game. The other one goes through, so it says who did not come. */
function offInCup(board: DuelBoard, view: DuelView, by: string | null): string {
  if (view.off?.why === 'late') return by ? `${by} did not lock in time.` : 'Neither of them locked in time.';
  if (view.off?.why === 'left') return by ? `${by} gave up.` : 'They both gave up.';
  const match = board.cups[view.cup?.id ?? '']?.matches.find((one) => one.no === view.cup?.no);
  if (match?.how === null) return 'The tournament was called off.';
  return match?.won
    ? `A host put ${nameIn(board, view, match.won)} through.`
    : 'Neither of them went through.';
}

/** A headline with the names in it. The parts, so that a page can set the names in heavier letters. */
export function headline(board: DuelBoard, view: DuelView): { text: string; strong: boolean }[] {
  const line = view.outcome?.headline?.replace(/Rift Cup (?=\d)/, 'Rift Cup\u00a0');
  if (!line) return [];
  // a crown that is free after two dodges: the king is the one who lost it. A final nobody played still has a winner.
  const cup = view.outcome?.moved.find((move) => move.what === 'cup'),
    w = view.won ?? sideOf(view, cup?.to ?? null) ?? other(view.king ?? 'b'),
    last = view.games[view.games.length - 1];
  const words: Record<string, string> = {
    '{W}': nameIn(board, view, w),
    '{L}': nameIn(board, view, other(w)),
    '{WC}': last?.picks ? nameOf(last.picks[w]) : 'their champion',
    '{LC}': last?.picks ? nameOf(last.picks[other(w)]) : 'their champion',
  };
  return line
    .split(/(\{W\}|\{L\}|\{WC\}|\{LC\})/)
    .filter(Boolean)
    .map((part) => ({ text: words[part] ?? part, strong: part === '{W}' || part === '{L}' }));
}
export const headlineText = (board: DuelBoard, view: DuelView): string =>
  headline(board, view)
    .map((part) => part.text)
    .join('');

/** What a title's number says: "5 in a row", "Beat somebody 61 points above", "In 6:12". */
export function titleValue(id: DuelTitleId, value: number, champ?: string): string {
  const row = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  switch (id) {
    case 'blood':
      return `${row(value, 'first blood')} in a row`;
    case 'giant':
      return `Beat somebody ${value} points above`;
    case 'alive':
      return `${row(value, 'duel')} without dying`;
    case 'trick':
      return `${row(value, 'win')} in a row${champ ? ` on ${nameOf(champ)}` : ''}`;
    case 'counter':
      return `${row(value, "Enemy's Choice win")} in a row`;
    case 'farmer':
      return `100 CS in ${clock(value)}`;
    case 'boss':
      return value === 1 ? 'Kept the crown once' : `Kept the crown ${value} times`;
    case 'inter':
      return `${value} lost in a row`;
  }
}
/** What changed hands, as a headline for the whole window: who has what now. */
export function movedSay(board: DuelBoard, move: DuelMove): string {
  const to = move.to === null ? null : called(board, move.to);
  if (move.what === 'crown') return to ? `${to} is the king` : 'The crown is free';
  if (move.what === 'first') return `${to} is number one`;
  if (move.what === 'cup') return `${to} won Rift Cup\u00a0${move.no}`;
  return to
    ? `${to} is the ${titleName(move.title).replace(/^The /, '')}`
    : `Nobody is the ${titleName(move.title).replace(/^The /, '')} now`;
}
/** "2026-12": "December", with its year when that is another one. */
export function monthName(month: string, now = Date.now()): string {
  const [y, m] = month.split('-').map(Number);
  const name = new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(y ?? 2026, (m ?? 1) - 1, 15));
  return new Date(now).getFullYear() === y ? name : `${name} ${y}`;
}
