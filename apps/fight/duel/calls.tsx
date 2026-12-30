// "Who wins?" for everybody who is not in the duel: one press on a name before the game begins. Afterwards it says who
// called it. Nothing is bet and nothing is won: right calls in a row are a streak, and it stands behind the name.
import type { ReactNode } from 'react';
import { type DuelBoard, type DuelSide, type DuelView, missing, serverNow } from '../data/duel';
import { signIn } from '../live';
import { Name } from '../pages/fighters-kit';
import { cx, useBox } from '../ui/kit';
import { Bake, strip } from '../ui/paint';
import { askWho } from '../ui/who';
import { Stamp, usePress } from './kit';
import { isFinal } from './match';
import { called, nameIn, other } from './words';
import './calls.css';

const SIDES: DuelSide[] = ['a', 'b'],
  /** So many names stand there, the rest is a number. */
  MOST = 7;

/** "Raafat (3 right in a row), Jiro and 2 more". The longest streak first. */
function names(board: DuelBoard, ids: readonly string[]): ReactNode[] {
  const run = (who: string) => board.people[who]?.calls?.run ?? 0,
    all = [...ids].sort((x, y) => run(y) - run(x)),
    shown = all.slice(0, all.length === MOST + 1 ? MOST + 1 : MOST),
    more = all.length - shown.length;
  return shown.map((who, i) => (
    <span key={who}>
      {i > 0 && (i === shown.length - 1 && !more ? ' and ' : ', ')}
      {who === board.me ? (i ? 'you' : 'You') : called(board, who)}
      {run(who) > 1 && <i className="dk-calls-run"> ({run(who)} right in a row)</i>}
      {i === shown.length - 1 && more > 0 && ` and ${more} more`}
    </span>
  ));
}

/** A strip of paper in the colour of a corner, torn along its two long sides and exactly `w` wide. `top`: where it begins. */
export const Ribbon = ({
  side,
  w,
  h,
  seed,
  top = 0,
}: {
  side: DuelSide;
  w: number;
  h: number;
  seed: number;
  top?: number;
}) => (
  <Bake
    w={w + 16}
    h={h + 48}
    on={[side, seed]}
    style={{ left: -8, top: top - 24 }}
    draw={(g) => strip(g, side === 'a' ? 'blue' : 'red', w + 16, h + 48, seed)}
  />
);
/** A name on its strip: blue for the one who called, yellow for the other one. */
const Paper = ({ name, side, w, h }: { name: string; side: DuelSide; w: number; h: number }) => (
  <>
    <Ribbon side={side} w={w} h={h} seed={side === 'a' ? 17 : 23} />
    <Name w={w - 22} h={h - 6} poster>
      {name}
    </Name>
  </>
);

export function WhoWins({
  board,
  view,
  className,
}: {
  board: DuelBoard;
  view: DuelView;
  className?: string;
}) {
  const { press, busy, said } = usePress(),
    [ref, { w }] = useBox<HTMLDivElement>(),
    may = view.does.includes('call'),
    open = view.callsUntil !== null && serverNow() < view.callsUntil,
    mine = SIDES.find((side) => board.me !== null && view.calls[side].includes(board.me)) ?? null,
    any = view.calls.a.length + view.calls.b.length > 0,
    need = open && !may && board.me === null ? missing() : null,
    // in a tournament it is about more than this one game
    ask = !view.cup ? 'Who wins?' : isFinal(view) ? 'Who wins the cup?' : 'Who goes through?';

  if (view.won) return any ? <Called board={board} view={view} won={view.won} className={className} /> : null;
  if (view.off || (!may && !need && !any)) return null;

  const gap = w < 420 ? 10 : 18,
    col = Math.floor((w - gap) / 2),
    h = w < 340 ? 52 : w < 560 ? 58 : 66;
  return (
    <section className={cx('dk-calls', className)} aria-label={ask}>
      <p className="dk-calls-ask">{open ? ask : 'What the others say'}</p>
      <div ref={ref} className="dk-calls-two" style={{ gap }}>
        {w > 0 &&
          SIDES.map((side) => {
            const name = nameIn(board, view, side),
              ids = view.calls[side],
              on = mine === side;
            return (
              <div key={side} className="dk-calls-side" style={{ width: col }}>
                {may ? (
                  <button
                    type="button"
                    className={cx('dk-calls-name', on && 'on')}
                    style={{ height: h }}
                    aria-pressed={on}
                    aria-label={`${name} wins`}
                    disabled={busy}
                    onClick={(e) => void press({ do: 'call', id: view.id, won: side }, e.currentTarget)}
                  >
                    <Paper name={name} side={side} w={col} h={h} />
                    {on && (
                      <Stamp className="dk-calls-stamp" w={92} h={28} tilt={side === 'a' ? -6 : 5}>
                        YOUR CALL
                      </Stamp>
                    )}
                  </button>
                ) : (
                  <div className="dk-calls-name" style={{ height: h }}>
                    <Paper name={name} side={side} w={col} h={h} />
                  </div>
                )}
                <p className="dk-calls-who">
                  {ids.length > 0 && <b>{ids.length}</b>}
                  {ids.length > 0 ? names(board, ids) : 'Nobody yet'}
                </p>
              </div>
            );
          })}
      </div>
      {need && (
        <button
          type="button"
          className="dk-calls-in"
          onClick={(e) => (need === 'signin' ? signIn() : askWho(e.currentTarget))}
        >
          {need === 'signin' ? 'Sign in to call it' : 'Say who you are to call it'}
        </button>
      )}
      <p className="dk-calls-said" role="status">
        {said}
      </p>
    </section>
  );
}

/** It is decided: who was right, and whom the others had believed in. */
function Called({
  board,
  view,
  won,
  className,
}: {
  board: DuelBoard;
  view: DuelView;
  won: DuelSide;
  className?: string | undefined;
}) {
  const right = view.calls[won],
    wrong = view.calls[other(won)];
  return (
    <section className={cx('dk-calls', 'told', className)} aria-label="Who called it">
      <p className="dk-calls-who">
        {right.length > 0 ? <>{names(board, right)} called it.</> : 'Nobody saw this coming.'}
      </p>
      {wrong.length > 0 && (
        <p className="dk-calls-who">
          {names(board, wrong)} said {nameIn(board, view, other(won))}.
        </p>
      )}
    </section>
  );
}
