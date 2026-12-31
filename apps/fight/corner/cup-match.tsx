// What a match of a Rift Cup says more than a duel does. It goes through the same steps in the small window (duel.tsx), so all of it is here: which one
// it is, the paper cup on its pictures, and where it goes on for the two after it.
import type { CSSProperties } from 'react';
import type { CupMatch, CupView, DuelBoard, DuelMatch, DuelSide, DuelView } from '../data/duel';
import { CupArt } from '../duel/cup-kit';
import { cupName, roundIn } from '../duel/cup-words';
import { called, other, sideOf } from '../duel/words';
import { cx } from '../ui/kit';
import './cup.css';

/** The tournament with this id, as far as the board still has it. */
export const cupOf = (b: DuelBoard, id: string | null | undefined): CupView | null =>
  (id && b.cups[id]) || null;
/** "Semi-final, Rift Cup 1" */
export const matchSay = (m: DuelMatch): string => `${m.name}, ${cupName({ no: m.cup })}`;
/** One of the two has won something already, or was one game up from the start. */
export const scored = ({ score }: DuelView): boolean => score.a + score.b > 0;

/** The match the winner or the loser of this one comes to. Where nobody waits for them they go on to the one after it. */
function after(cup: CupView, no: number, as: 'won' | 'lost'): CupMatch | null {
  const next = cup.matches.find((m) =>
    [m.a, m.b].some((from) =>
      as === 'won' ? 'won' in from && from.won === no : 'lost' in from && from.lost === no,
    ),
  );
  return next?.how === 'free' ? after(cup, next.no, 'won') : (next ?? null);
}
/** What a decided match means for whoever is looking, in one sentence. `null`: they are not in it, or it has gone on without waiting for them to read. */
export function goesOn(b: DuelBoard, cup: CupView | null, no: number): string | null {
  const m = cup?.matches.find((x) => x.no === no),
    me: DuelSide | null = !m || b.me === null ? null : m.who.a === b.me ? 'a' : m.who.b === b.me ? 'b' : null;
  if (!cup || !m || !me || m.at === null) return null;
  const name = cupName(cup),
    won = m.won === me;
  if (m.part === 'final')
    return won ? `${name} is yours.` : m.won ? `You are second in ${name}.` : 'Nobody gets the cup.';
  if (cup.step === 'off') return `${name} is off.`;
  if (!won && !(m.won && m.part === 'up' && cup.rules.lives === 2)) return 'You are out.';
  const next = after(cup, m.no, won ? 'won' : 'lost'),
    gone = cup.players.find((x) => x.who === b.me)?.lives === 0;
  if (!next || next.at !== null || gone) return null;
  const rival = next.who[next.who.a === b.me ? 'b' : 'a'];
  if (won) return `You are in ${roundIn(next.name)}${rival ? ` against ${called(b, rival)}` : ''}.`;
  return `One life left. ${rival ? `${called(b, rival)} is next.` : `Next is ${roundIn(next.name)}.`}`;
}
/** The next match of whoever is looking, when it waits for them: for their champion, or for the game itself where nobody picks. */
export function nextUp(b: DuelBoard, view: DuelView): DuelView | null {
  if (!view.cup) return null;
  const cup = cupOf(b, view.cup.id),
    id = cup?.matches.find((m) => m.no === cup.mine)?.duel,
    next = id ? b.duels[id] : undefined;
  return next &&
    next.id !== view.id &&
    sideOf(next, b.me) !== null &&
    !next.games.length &&
    (next.step === 'pick' ? next.does.includes('lock') : next.step === 'play' && next.plays === 'mirror')
    ? next
    : null;
}
/** They are in the middle of a later match of the same tournament by now, or that one is over too: how this one went is old news. */
export const behind = (b: DuelBoard, view: DuelView): boolean =>
  !!cupOf(b, view.cup?.id)?.matches.some((m) => {
    const x = m.duel && m.duel !== view.id ? b.duels[m.duel] : undefined;
    return (
      !!x &&
      sideOf(x, b.me) !== null &&
      x.since >= view.since &&
      nextUp(b, view) !== x &&
      (x.step !== 'pick' || x.games.length > 0 || !x.does.includes('lock'))
    );
  });
/** How a match ended that nobody played, for one of its two. `null`: it was played, or it went down with the whole tournament. */
export function unplayed(b: DuelBoard, view: DuelView): string | null {
  const m = view.cup && cupOf(b, view.cup.id)?.matches.find((x) => x.no === view.cup?.no),
    me = sideOf(view, b.me);
  if (!m || !me || view.step !== 'off') return null;
  const won = m.won === me,
    they = called(b, m.who[other(me)]);
  switch (m.how) {
    case 'late':
      return won ? `${they} did not lock in time.` : 'You did not lock in time.';
    case 'left':
      return won ? `${they} gave up.` : `${they} goes through.`;
    case 'nobody':
      return 'Neither of you locked in time.';
    case 'host':
      return won
        ? 'A host put you through.'
        : m.won
          ? `A host put ${they} through.`
          : 'Neither of you goes through.';
    default:
      return null;
  }
}

/** How they got to this match when nobody played the one before it. */
export function unplayedBefore(b: DuelBoard, view: DuelView): string | null {
  const [last] = Object.values(b.duels)
    .filter(
      (x) =>
        x.cup?.id === view.cup?.id &&
        x.id !== view.id &&
        sideOf(x, b.me) !== null &&
        (x.step === 'done' || x.step === 'off'),
    )
    .sort((x, y) => y.since - x.since);
  return last ? unplayed(b, last) : null;
}

/** The paper cup with the name of the match beside it: a sticker in the corner of a picture. */
export const Tag = ({ m, className, style }: { m: DuelMatch; className?: string; style?: CSSProperties }) => (
  <span className={cx('cr-cup-tag', className)} style={style}>
    <CupArt size={60} no={m.cup} tilt={-5} />
    <span>
      <b>{m.name}</b>
      <i>{cupName({ no: m.cup })}</i>
    </span>
  </span>
);
/** Where a face goes when that sticker hangs in the corner: to the right of it where there is no room below. */
export const beside = (
  m: DuelMatch | null,
  w: number,
  [x, y]: [number, number],
  r: number,
): [number, number] => [m && y - r * 1.15 < 64 ? Math.max(x, Math.min(w - r * 1.3, 184 + r)) : x, y];
/** Beside the two on the poster: the cup, the score of a match over more than one game, and which one it is. Between them where they stand side by
 *  side. Where one stands above the other it hangs at the right of the upper one, so that it lies on nobody's face. */
export const Prize = ({
  m,
  view,
  x,
  y,
  tall,
}: {
  m: DuelMatch;
  view: DuelView;
  x: number;
  y: number;
  tall: boolean;
}) => (
  <span
    className={cx('cr-duel-score cr-cup-score', tall && 'cr-cup-side')}
    style={tall ? { top: y * 0.025 } : { left: x / 2, top: y * 0.02 }}
  >
    <CupArt size={Math.round(Math.max(58, Math.min(96, x * 0.22, y * 0.26)))} no={m.cup} tilt={-5} />
    {m.needs > 1 && <b>{`${view.score.a}:${view.score.b}`}</b>}
    <em>
      {/* "Upper bracket, round 2" is wider than the room between two faces */}
      {m.name.split(', ').map((line) => (
        <span key={line}>{line}</span>
      ))}
    </em>
  </span>
);
