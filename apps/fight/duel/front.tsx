// The front page of the Rift Duel, from the top: what waits for you, the king and the sheet to call somebody out as one big
// poster, and what is open and on right now. The results, the ladder and the titles are the wall under it (wall.tsx).
import { type CSSProperties, type ReactNode, useMemo, useRef, useState } from 'react';
import {
  type DuelBoard,
  type DuelReign,
  type DuelSide,
  type DuelView,
  missing,
  useDuel,
  useServerNow,
} from '../data/duel';
import { useNight } from '../night';
import { calm, Fit, Pasted, shout } from '../pages/fighters-kit';
import { bust, cutout, photo, plain, setLine, sun, WEARS } from '../pages/tonight-press';
import { sound } from '../sound/sound';
import { nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, type Side, torn, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, dots, folds, type G, paper, sheet, specks, trace } from '../ui/paint';
import { go } from '../ui/shell';
import { WhoWins } from './calls';
import { CallOut, type CallOutProps, colour, endsOf, foesOf, Paper, put, standIn, tornOff } from './callout';
import { CupFront, cupIsOn } from './cup-front';
import { CupMark } from './cup-kit';
import { CUP_FRONT, cupAt, cupName, roundIn } from './cup-words';
import { CardArt, CardBack, champOf, crownSpot, Left, paintCrown, usePress } from './kit';
import { Wall } from './wall';
import { BY, CARDS, called, cardOf, duelAt, held, nameIn, other, over, sideOf, standing } from './words';
import './front.css';

type Pt = [number, number];
const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  RAY = 'rgba(255,198,41,.62)';
type Ask = NonNullable<CallOutProps['ask']>;
type Choose = (who: string | null | undefined, crown: boolean) => void;
const ONE = 'One against one in the mid lane';

export function Front() {
  const board = useDuel(),
    round = useNight().phase === 'on',
    [ask, set] = useState<Ask>({ crown: false, no: 0 }),
    sheet = useRef<HTMLDivElement>(null),
    [above, { h: over }] = useBox<HTMLDivElement>();
  if (!board) return null;
  /** A button anywhere on the page chooses on the sheet, and the sheet comes into view. */
  const choose: Choose = (who, crown) => {
    set((a) => ({ who, crown, no: a.no + 1 }));
    const e = sheet.current;
    if (!e) return;
    const box = e.getBoundingClientRect();
    if (box.top < 60 || box.bottom > innerHeight + 80)
      e.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
    e.focus({ preventScroll: true });
  };
  const open = viewsOf(board, board.open),
    mine = board.me === null ? undefined : board.people[board.me],
    // nothing moves by itself while somebody plays
    still = round || open.some((view) => view.step === 'play' && sideOf(view, board.me)),
    wait = board.waits.length > 0,
    // while people sign up or play it hangs under the poster, else further down
    cup = cupIsOn(board);
  return (
    <div
      className={cx('dk-wall du', still && 'still', over > 0 && 'has')}
      style={{ '--over': `${over}px` } as CSSProperties}
    >
      <div className="du-head">
        <h1>The Rift Duel</h1>
        <p>{wait ? `${ONE}. First blood, the first tower or 100 CS wins.` : ONE}</p>
      </div>
      <div ref={above} className="du-above">
        <Waiting board={board} />
        <Fizzled board={board} choose={choose} />
      </div>
      <div className="du-stage">
        <King board={board} choose={choose} bare={over > 0} />
        <div className="du-call" ref={sheet} tabIndex={-1}>
          <CallOut ask={ask} />
        </div>
      </div>
      {cup && <CupFront board={board} />}
      <Now board={board} choose={choose} />
      {!cup && <CupFront board={board} />}
      {!(mine && mine.won + mine.lost > 0) && <Goes board={board} />}
      <Wall board={board} />
    </div>
  );
}

const viewsOf = (board: DuelBoard, ids: readonly string[]): DuelView[] =>
  ids.flatMap((id) => board.duels[id] ?? []);
/** The other one, for one of the two. */
const against = (board: DuelBoard, view: DuelView): DuelSide => (sideOf(view, board.me) === 'a' ? 'b' : 'a');
const paperOf = (side: DuelSide): Side => (side === 'a' ? 'blue' : 'red');
/** " in the semi-final of Rift Cup 1", for a match of a tournament. */
const inCup = ({ cup }: DuelView): string =>
  cup ? ` in ${roundIn(cup.name)} of ${cupName({ no: cup.cup })}` : '';

/* ------------------------------------------------------------------ what waits for you */

interface Wants {
  /** Two lines as wide as they go, and one sentence. */
  big: [string, string];
  say: string;
  /** The way to the duel's page. Missing for a call-out, which is answered here. */
  button?: string;
  /** Whose picture. */
  side: DuelSide;
}
function wants(board: DuelBoard, view: DuelView): Wants {
  const them = against(board, view),
    name = nameIn(board, view, them),
    can = (x: string) => (view.does as string[]).includes(x);
  if (can('answer')) {
    const way = view.said ? BY[view.said.way] : '';
    return {
      big: [name, 'says they won'],
      say: `${way.slice(0, 1).toUpperCase()}${way.slice(1)}. Is that right?`,
      button: 'Answer',
      side: them,
    };
  }
  if (can('say') && view.quits === them)
    return {
      big: [name, 'wants to call it off'],
      say: 'Then nobody wins. You have to want that too.',
      button: 'Answer',
      side: them,
    };
  if (can('say'))
    return {
      big: ['Who won?', `You or ${name}`],
      say: 'When the game is over, one of you says it here.',
      button: 'Say who won',
      side: them,
    };
  if (can('again') || can('ask'))
    return {
      big: ['Who won?', 'You do not agree'],
      say: view.again.includes(them)
        ? `${name} wants to play it again. ${can('ask') ? 'Say yes, or ask a host.' : 'If not, a host decides.'}`
        : 'Play it again, or ask a host.',
      button: 'Settle it',
      side: them,
    };
  if (can('lock'))
    return {
      big: ['Pick your', 'champion'],
      say: view.locked[them]
        ? `${name} has picked${inCup(view)}. You see both the moment you do.`
        : `You against ${name}${inCup(view)}. Both pick in secret.`,
      button: 'Pick a champion',
      side: them,
    };
  if (can('decide'))
    return {
      big: ['A host has', 'to decide'],
      say: `${nameIn(board, view, 'a')} and ${nameIn(board, view, 'b')} do not agree on who won${inCup(view)}.`,
      button: 'Decide it',
      side: 'a',
    };
  const mine = view.king !== null && view.king === sideOf(view, board.me);
  return {
    big: [name, mine ? 'wants your crown' : view.revenge ? 'wants revenge' : 'calls you out'],
    say: mine
      ? 'Best of three. Dodge twice and the crown is free.'
      : view.crown
        ? `Best of three for the crown. ${CARDS[view.card].rule}`
        : CARDS[view.card].rule,
    side: them,
  };
}

function Waiting({ board }: { board: DuelBoard }) {
  const [first, ...rest] = viewsOf(board, board.waits);
  if (!first) return null;
  return (
    <section className="du-waits" aria-label="Waiting for you">
      <Ticket key={first.id} board={board} view={first} />
      {rest.length > 0 && (
        <ul className="du-slips">
          {rest.map((view, i) => (
            <Slip key={view.id} board={board} view={view} i={i} />
          ))}
        </ul>
      )}
    </section>
  );
}
/** Yes or no, right where it stands. */
function Answer({ view }: { view: DuelView }) {
  const { press, busy, said } = usePress();
  return (
    <div className="du-answer">
      <button
        type="button"
        className="btn gold"
        disabled={busy}
        onClick={(e) =>
          void press({ do: 'accept', id: view.id }, e.currentTarget).then((id) => {
            if (id === null) return;
            sound.play('yes');
            go(duelAt(id).slice(1));
          })
        }
      >
        Accept
      </button>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={(e) => void press({ do: 'refuse', id: view.id }, e.currentTarget)}
      >
        Chicken out
      </button>
      {said && (
        <p role="alert" className="du-said">
          {said}
        </p>
      )}
    </div>
  );
}
function Ticket({ board, view }: { board: DuelBoard; view: DuelView }) {
  const [ref, { w, h }] = useBox<HTMLElement>(),
    [main, { w: mw, h: mh }] = useBox<HTMLDivElement>(),
    tall = w > 0 && w < 760,
    want = wants(board, view),
    who = view[want.side],
    side = paperOf(want.side),
    champ = champOf(board, who),
    up = tall ? 24 : 32,
    card = view.plays ?? view.card,
    r = tall ? 46 : Math.min(76, mh * 0.3, mw * 0.09),
    // the words stand on two strips of paper that lie over the picture
    x = mw * (tall ? 0.4 : 0.345),
    [a, b] = tall ? [54, 46] : [mh * 0.42, mh * 0.35],
    y = (mh - a - b - 2) / 2;
  return (
    <section ref={ref} className={cx('du-ticket slam', tall && 'tall')} aria-label={want.big.join(' ')}>
      {w > 0 && h > 0 && (
        <Bake
          w={w + 40}
          h={h + 40}
          style={{ left: -20, top: -20 }}
          on={[side, mw, mh, tall]}
          draw={(g) => paintTicket(g, w, h, tall ? mh : mw, tall, side)}
        />
      )}
      <div ref={main} className="du-t-main">
        {mw > 0 && (
          <>
            <Bake
              w={mw}
              h={mh + up}
              style={{ top: -up }}
              need={[cutFile(champ)]}
              on={[champ, side, r]}
              label={`${called(board, who)} as ${nameOf(champ)}`}
              draw={(g) => {
                g.translate(0, up);
                const room = { x0: 8, y0: 8, x1: mw * (tall ? 0.5 : 0.42), y1: mh - (tall ? 0 : 8) };
                put(g, champ, 'blue', room, [mw * (tall ? 0.2 : 0.17), mh * 0.46], r, {
                  air: up,
                  lift: 10,
                });
              }}
            />
            <h2 className="du-t-big">
              <Pasted x={x} y={y} w={mw - x - (tall ? 2 : 22)} h={a} tilt={-1.3} seed={7} fill={0.72} hug>
                {shout(want.big[0])}
              </Pasted>{' '}
              <Pasted
                className="gold"
                x={x + (tall ? 8 : 26)}
                y={y + a + 2}
                w={mw - x - (tall ? 10 : 48)}
                h={b}
                tone="ink"
                tilt={-0.8}
                seed={12}
                fill={0.68}
                hug
              >
                {shout(want.big[1])}
              </Pasted>
            </h2>
          </>
        )}
      </div>
      <div className="du-t-stub">
        <span className="du-t-card">
          <CardArt card={card} w={tall ? 84 : 118} h={tall ? 98 : 152} />
        </span>
        <div className="du-t-say">
          <b>{CARDS[card].name}</b>
          <p>{want.say}</p>
          {view.until !== null && (
            <p className="left">
              <Left until={view.until} /> left
            </p>
          )}
        </div>
        {want.button ? (
          <a className="btn gold" href={duelAt(view.id)}>
            {want.button}
          </a>
        ) : (
          <Answer view={view} />
        )}
      </div>
    </section>
  );
}
/** A ticket: holes along both short ends, and a row of them where the stub comes off. */
function paintTicket(g: G, w: number, h: number, cut: number, tall: boolean, side: Side): void {
  const d = g.getTransform().a || 1,
    hole = tall ? 5 : 7,
    step = hole * 3.1;
  g.save();
  g.translate(20, 20);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 14 * d;
  g.shadowOffsetY = 8 * d;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  g.restore();
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  paper(g, w, h, 0.6);
  g.beginPath();
  if (tall) g.rect(8, 8, w - 16, cut - 8);
  else g.rect(8, 8, cut - 8, h - 16);
  g.clip();
  sheet(g, side, tall ? w : cut, tall ? cut : h, {
    x: (tall ? w : cut) * 0.18,
    y: (tall ? cut : h) * 0.44,
    n: 26,
    step: 8,
    fold: 0.3,
  });
  g.restore();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  const dot = (x: number, y: number, r = hole) => {
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, 6.3);
  };
  if (tall) {
    for (let x = step / 2; x < w; x += step) {
      dot(x, 0);
      dot(x, h);
      dot(x, cut, hole * 0.55);
    }
    dot(0, cut, 15);
    dot(w, cut, 15);
  } else {
    for (let y = step / 2; y < h; y += step) {
      dot(0, y);
      dot(w, y);
      dot(cut, y, hole * 0.5);
    }
    dot(cut, 0, 18);
    dot(cut, h, 18);
  }
  g.fill();
  g.restore();
}
/** Whatever else waits: one line each. */
function Slip({ board, view, i }: { board: DuelBoard; view: DuelView; i: number }) {
  const want = wants(board, view);
  return (
    <li>
      <Paper
        className="du-slip"
        seed={60 + i * 7}
        rough={0.25}
        style={{ rotate: `${i % 2 ? 0.3 : -0.25}deg` }}
      >
        <b>{want.big.join(' ')}</b>
        <span>
          {want.button ? want.say : `${CARDS[view.card].name}. ${CARDS[view.card].rule}`}{' '}
          {view.until !== null && (
            <>
              <Left until={view.until} /> left.
            </>
          )}
        </span>
        {want.button ? (
          <a className="btn" href={duelAt(view.id)}>
            {want.button}
          </a>
        ) : (
          <Answer view={view} />
        )}
      </Paper>
    </li>
  );
}

/* ------------------------------------------------------------------ what came to nothing */

/** A match of a tournament that ended without a game, said to one of the two. */
function without(board: DuelBoard, view: DuelView): string {
  const me = sideOf(view, board.me),
    them = nameIn(board, view, against(board, view)),
    match = board.cups[view.cup?.id ?? '']?.matches.find((one) => one.no === view.cup?.no),
    by = view.off?.by ?? null,
    who = by === me ? 'You' : them;
  // the whole tournament was called off
  if (!match || match.how === null) return over(board, view);
  const final = match.part === 'final',
    on = !match.won
      ? 'Neither of you goes through.'
      : match.won === me
        ? final
          ? 'The cup is yours.'
          : 'You go through.'
        : final
          ? `${them} has the cup.`
          : `${them} goes through.`;
  switch (view.off?.why) {
    case 'late':
      return by ? `${who} did not lock in time. ${on}` : `Neither you nor ${them} locked in time. ${on}`;
    case 'left':
      return by ? `${who} gave up. ${on}` : `You and ${them} both gave up. ${on}`;
    default:
      return `A host decided your match with ${them}. ${on}`;
  }
}
function fizz(board: DuelBoard, view: DuelView): string {
  if (view.cup) return without(board, view);
  const me = sideOf(view, board.me),
    by = view.off?.by ?? null,
    mine = by !== null && by === me,
    them = nameIn(board, view, against(board, view));
  switch (view.off?.why) {
    case 'refused':
      return mine ? `You chickened out against ${them}.` : `${them} chickened out.`;
    case 'late':
      return view.b === null
        ? 'Nobody took your call in 48 hours.'
        : mine
          ? `You let 48 hours pass. The duel with ${them} is off.`
          : by
            ? `${them} let 48 hours pass.`
            : `You and ${them} let 48 hours pass.`;
    case 'left':
      return mine ? `You left the duel with ${them}.` : `${them} left before it was decided.`;
    default:
      return over(board, view);
  }
}
function Fizzled({ board, choose }: { board: DuelBoard; choose: Choose }) {
  const list = viewsOf(board, board.fizzled);
  if (!list.length) return null;
  return (
    <ul className="du-fizz">
      {list.map((view) => {
        const them = view[against(board, view)];
        return (
          <li key={view.id}>
            <span>{fizz(board, view)}</span>
            {view.cup ? (
              <a href={cupAt(view.cup.id)}>See the bracket</a>
            ) : (
              <button type="button" onClick={() => choose(them, false)}>
                {them === null ? 'Call again' : 'Call them out again'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ the king */

const defended = (n: number) => (n ? `, ${n} defense${n === 1 ? '' : 's'}` : '');
/** `bare`: the name of the page does not hang on this poster, something else waits above it. */
function King({ board, choose, bare }: { board: DuelBoard; choose: Choose; bare: boolean }) {
  const [ref, { w, h }] = useBox<HTMLElement>(),
    now = useServerNow(60_000),
    { king } = board,
    who = king?.who ?? null,
    me = who !== null && who === board.me,
    fight = board.crownDuel ? (board.duels[board.crownDuel] ?? null) : null,
    // beside the sheet to call somebody out, whose left edge lies over this one, it stays a poster also when it is narrow
    slim = w > 0 && w < 620 && innerWidth < 1000,
    room = w - (slim ? 40 : 130),
    before = board.kings[0],
    // whoever let their own call for it come to nothing: the others get their turn first
    later = board.crownFrom && (
      <>
        {' '}
        Your last call for it came to nothing. You can try again in <Left until={board.crownFrom} />.
      </>
    );
  const say: ReactNode = fight ? (
    <Challenge board={board} view={fight} king={king} />
  ) : king ? (
    <>
      <b>
        {me ? 'You have been king' : 'King'} {held(now - king.from)}
        {defended(king.defenses)}.
      </b>{' '}
      {king.dodges > 0
        ? me
          ? 'You dodged once. One more and the crown is free.'
          : 'Dodged once. One more and the crown is free.'
        : me
          ? 'The others have to call you out.'
          : !board.crownFrom && 'Beat them twice and it is yours.'}
      {later}
    </>
  ) : (
    <>
      <b>{before ? `${called(board, before.who)} lost it by dodging twice.` : 'Nobody has had it yet.'}</b>{' '}
      {!board.crownFrom && `Win a best of three for it and you are the ${before ? 'king' : 'first king'}.`}
      {later}
    </>
  );
  return (
    <section ref={ref} className={cx('du-king', slim && 'slim', !king && 'free')} aria-label="The king">
      {w > 0 && h > 0 && (
        <Poster w={w} h={h} bare={bare} board={board} fight={king && fight ? fight : null} />
      )}
      <div className="du-king-in">
        <h2 className="du-king-name">
          {w > 0 &&
            (who !== null ? (
              <a href={cardOf(who)}>
                <Fit w={room} size={slim ? 88 : Math.min(230, h * 0.27)} min={50}>
                  {shout(called(board, who))}
                </Fit>
              </a>
            ) : slim ? (
              <Fit w={room} size={90} min={50}>
                THE CROWN IS FREE
              </Fit>
            ) : (
              <>
                <Fit w={room} size={h * 0.112} min={50}>
                  THE CROWN
                </Fit>{' '}
                <Fit w={room} size={h * 0.205} min={50}>
                  IS FREE
                </Fit>
              </>
            ))}
        </h2>
        <div className="du-king-foot">
          <p>{say}</p>
          {fight ? (
            <a className="btn gold" href={duelAt(fight.id)}>
              See the duel
            </a>
          ) : me || board.crownFrom ? null : (
            <button type="button" className="btn gold" onClick={() => choose(who ?? undefined, true)}>
              {king ? 'Call out the king' : 'Fight for it'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
/** Somebody fights for the crown right now: who, how it stands, and what everybody waits for. */
function Challenge({ board, view, king }: { board: DuelBoard; view: DuelView; king: DuelReign | null }) {
  const side = view.king;
  if (!king || !side)
    return (
      <>
        <b>
          {nameIn(board, view, 'a')} and {view.b === null ? 'whoever takes it' : nameIn(board, view, 'b')}{' '}
          fight for it.
        </b>{' '}
        {standing(board, view)}
      </>
    );
  const they = nameIn(board, view, other(side)),
    you = view[other(side)] === board.me,
    mine = view[side] === board.me,
    k = mine ? 'You' : nameIn(board, view, side),
    s = you ? '' : 's',
    open = view.step === 'called' || (view.step === 'pick' && !view.locked[side]);
  return (
    <>
      <b>
        {you ? 'You' : they} {view.step === 'called' ? `want${s} the crown.` : `fight${s} for the crown.`}
      </b>{' '}
      {view.score.a + view.score.b > 0 && `It is ${view.score[other(side)]}:${view.score[side]}. `}
      {open && view.until !== null ? (
        <>
          {k} {mine ? 'have' : 'has'} <Left until={view.until} /> to{' '}
          {view.step === 'called' ? 'answer and pick' : 'pick'}.
        </>
      ) : view.step === 'play' ? (
        'The duel is on.'
      ) : view.step === 'pick' ? (
        you ? (
          'You still have to pick.'
        ) : (
          `${they} still has to pick.`
        )
      ) : (
        standing(board, view)
      )}
    </>
  );
}
/** Whoever could be the king next: you in the middle, and around you the ones you know, everybody as somebody else. */
function crowdOf(board: DuelBoard, most: number): { who: string; champ: string }[] {
  const all = [
      ...(board.me === null ? [] : [{ who: board.me, champ: champOf(board, board.me) }]),
      ...foesOf(board),
    ],
    taken = new Set<string>();
  return all
    .filter(({ champ }) => champ !== 'New' && !taken.has(champ) && taken.add(champ))
    .slice(0, most)
    .map(({ who, champ }) => ({ who, champ }));
}
/** Night-black paper with gold rays. On it the king with the paper crown on, or the crown alone while nobody has it. Further down
 *  they go into the black in printer's dots, and there stand the letters. */
function Poster({
  w,
  h,
  bare,
  board,
  fight,
}: {
  w: number;
  h: number;
  bare: boolean;
  board: DuelBoard;
  fight: DuelView | null;
}) {
  const beside = innerWidth >= 1000,
    slim = w < 620 && !beside,
    tight = w < 620 && beside,
    who = board.king?.who ?? null,
    champ = who === null ? null : champOf(board, who),
    foe = fight?.king ? fight[other(fight.king)] : null,
    rival = foe === null ? null : champOf(board, foe),
    // the paper begins under the name of the page, the crown stands out over it
    top = slim ? (bare ? 44 : 112) : bare ? 66 : 138,
    air = 60,
    right = w - (slim ? -20 : 26),
    r = Math.min(w * (slim ? 0.165 : 0.155), h * 0.125),
    x = slim ? w * 0.5 : bare ? w * 0.46 : tight ? w * 0.43 : Math.max(w * 0.47, 392),
    step = slim ? 6 : 10;
  // the free crown: as big as the room above the letters allows
  const lift = slim ? top - 22 : bare ? 16 : 82,
    cw = slim ? Math.min(w * 0.66, h * 0.43) : Math.min(w * 0.6, h * 0.765 - 138 - lift),
    seat = lift + cw * 0.81,
    sunY = champ ? top + r * 2.3 : seat - cw * 0.3;
  const side = (o: number, s: number) => torn(right + o, top - 10, right - 10 + o, h - 12, s + 3, 0.7),
    foot = (o: number, s: number) => torn(right - 10 + o, h - 12 + o, -30, h - 26 + o, s + 5, 0.7),
    edge = (o: number, s: number): Pt[] => [
      ...torn(-30, top + 8 - o, right + o, top - 6 - o, s, 0.7),
      ...side(o, s),
      ...foot(o, s),
    ];
  const files = champ ? [champ, ...(rival ? [rival] : [])] : [];
  return (
    <>
      <Bake
        w={w + air}
        h={h + air}
        on={[x, sunY, top]}
        draw={(g) => {
          const d = g.getTransform().a || 1;
          g.save();
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 18 * d;
          g.shadowOffsetY = 8 * d;
          g.fillStyle = PAPER;
          g.beginPath();
          trace(g, edge(7, 11));
          g.fill();
          g.restore();
          g.save();
          g.beginPath();
          trace(g, edge(0, 12));
          g.clip();
          const l = g.createLinearGradient(0, 0, 0, h);
          l.addColorStop(0, '#2b2022');
          l.addColorStop(1, INK);
          g.fillStyle = l;
          g.fillRect(-40, 0, w + air + 40, h + air);
          sun(g, x, sunY, Math.hypot(w, h), 30, RAY, 0.05);
          dots(g, 0, 0, w + air, h, step, INK, 0.25, 0.86);
          paper(g, w + air, h + air, 0.4);
          specks(g, w + air, h + air, 0.16);
          folds(g, w + air, h + air, 0.3);
          g.restore();
        }}
      />
      <Bake
        w={w + air}
        h={h + air}
        need={files.map((c) => cutFile(c))}
        on={[files.join(), x, top, r, cw, seat]}
        label={
          champ
            ? `${called(board, who)} as ${nameOf(champ)}, with the crown on`
            : 'The crown, and nobody has it'
        }
        draw={(g) => {
          const room = { x0: 0, y0: top, x1: right, y1: h * 0.84 },
            /** Down into the black, all of it black where the letters begin. */
            fade = (from: number, to: number) =>
              dots(g, 0, from, w, h - from, step, INK, 0, (to - from) / (h - from));
          if (champ) {
            const m = META[champ],
              own = m ? endsOf(champ) : null,
              // whose painting ends right above the head stands with that edge on the edge of the paper, under the crown
              high = m && own?.t ? Math.min(2.35, m.face[1] / m.face[2]) : 2.35,
              // no point of the crown goes under the name of the page, or out of the picture
              clear = bare ? 10 : slim || tight ? 86 : 36,
              at: Pt = [x, top + high * r],
              cut = photo(champ) ? null : standIn(champ, 'blue', room, at, r),
              p = cut ?? plain(champ, at, r);
            if (!p) return;
            const first = crownSpot(champ, p);
            p.y += Math.max(0, clear - (first.y - first.w * 0.86));
            g.save();
            g.beginPath();
            trace(
              g,
              own?.t ? edge(0, 12) : [[-40, -40], [right, -40], ...side(0, 12), ...foot(0, 12), [-40, h]],
            );
            g.clip();
            cutout(g, champ, p, {
              lift: 16,
              crop: cut ? tornOff(cut, room, 90, 5) : bust(at, r, 7, 1.9, 2),
            });
            fade(h * (slim ? (bare ? 0.47 : 0.51) : 0.5), h * (slim ? (bare ? 0.66 : 0.7) : 0.82));
            g.restore();
            const c = crownSpot(champ, p);
            paintCrown(g, c.x, c.y, c.w, -8);
            return;
          }
          paintCrown(g, x, seat, cw, -6);
        }}
      />
      {rival && foe && <Rival board={board} view={fight} who={foe} champ={rival} w={w} h={h} />}
    </>
  );
}
/** Whoever is after the crown right now, on a blue scrap pasted over the king's poster, and how it stands. */
function Rival({
  board,
  view,
  who,
  champ,
  w,
  h,
}: {
  board: DuelBoard;
  view: DuelView | null;
  who: string;
  champ: string;
  w: number;
  h: number;
}) {
  // on a phone they stand beside the face of the king, never on it
  const slim = w < 620,
    s = slim ? w * 0.27 : Math.min(w * 0.36, h * 0.3, 250),
    // it ends above the letters of the name, also when the poster is a low one
    at = slim ? (h < 580 ? 0.36 : 0.43) : h < 620 ? 0.3 : 0.4,
    up = s * 0.22,
    k = view?.king;
  return (
    <span className="du-rival" style={{ width: s, height: s, top: h * at, ...(slim && { left: 6 }) }}>
      <Bake
        w={s + 40}
        h={s + up + 30}
        style={{ left: -20, top: -up }}
        need={[cutFile(champ)]}
        on={[champ]}
        label={`${called(board, who)} as ${nameOf(champ)}`}
        draw={(g) => {
          colour(g, 'blue', { x0: 20, y0: up, x1: 20 + s, y1: up + s }, [20 + s * 0.5, up + s * 0.4], 41);
          put(
            g,
            champ,
            'blue',
            { x0: 22, y0: up + 2, x1: 18 + s, y1: up + s - 2 },
            [20 + s * 0.5, up + s * 0.42],
            s * 0.2,
            {
              air: up - 4,
            },
          );
        }}
      />
      {k && view && view.score.a + view.score.b > 0 && (
        <b aria-hidden>
          {view.score[other(k)]}:{view.score[k]}
        </b>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ open and on right now */

/** What is most worth looking at: yours, the crown, a game that is on, a call you can take, then the rest. */
const WORTH: Partial<Record<DuelView['step'], number>> = {
  play: 40,
  said: 30,
  pick: 20,
  split: 15,
  called: 10,
  host: 5,
};
const worth = (board: DuelBoard, view: DuelView): number =>
  (sideOf(view, board.me) ? 100 : 0) +
  (view.crown ? 50 : 0) +
  (view.b === null ? 35 : (WORTH[view.step] ?? 0));

function Now({ board, choose }: { board: DuelBoard; choose: Choose }) {
  const list = useMemo(
    () =>
      viewsOf(board, board.open)
        .filter((view) => !board.waits.includes(view.id))
        .sort((x, y) => worth(board, y) - worth(board, x) || y.since - x.since),
    [board],
  );
  // up to sixteen matches of a tournament are on at once: a few of them hang here, the bracket has them all
  const others = list.filter((view) => view.cup && !sideOf(view, board.me)),
    rest = others.length > 5 ? others.slice(4) : [],
    bills = list.filter((view) => !rest.includes(view)),
    cup = rest[0]?.cup;
  // before the first duel ever there is nothing to say here, only how it goes
  if (!list.length && !board.news.length) return null;
  return (
    <section className="du-now" aria-label="Open and on right now">
      <h2 className="du-now-head">{list.length ? 'On right now' : 'Nobody is fighting'}</h2>
      {list.length ? (
        <div className={cx('du-bills', `n${Math.min(6, bills.length)}`)}>
          {bills.map((view, i) => (
            <Bill key={view.id} board={board} view={view} i={i} />
          ))}
        </div>
      ) : (
        <Invitation board={board} choose={choose} />
      )}
      {cup && (
        <a className="btn du-rest" href={CUP_FRONT}>
          {rest.length} more matches of {cupName({ no: cup.cup })}
        </a>
      )}
    </section>
  );
}
/** Where it stands, said to one of the two when it is theirs. */
function stands(board: DuelBoard, view: DuelView): string {
  const me = sideOf(view, board.me);
  if (!me)
    return view.b === null
      ? `${standing(board, view)} The first one who takes it plays.`
      : standing(board, view);
  const them = nameIn(board, view, other(me));
  switch (view.step) {
    case 'called':
      return view.b === null
        ? 'You call out anybody. Nobody has taken it yet.'
        : `You called out ${them}. No answer yet.`;
    case 'pick':
      return `You have picked. ${them} still has to.`;
    case 'said':
      return view.said?.by === me
        ? view.said.won === me
          ? `You said you won. ${them} has to say yes.`
          : `You said ${them} won.`
        : standing(board, view);
    case 'split':
      return `You want to play it again. ${them} has to say yes.`;
    default:
      return standing(board, view);
  }
}
/** Does `WhoWins` stand on this bill? Then the names are on it, and the picture does not say them once more. */
const askedOn = (board: DuelBoard, view: DuelView): boolean =>
  view.callsUntil !== null &&
  !view.off &&
  (view.does.includes('call') ||
    view.calls.a.length + view.calls.b.length > 0 ||
    (board.me === null && missing() !== null));
const TURN = [-1, 1.5, -0.9, 0.9, -1.6, 0.8];
function Bill({ board, view, i }: { board: DuelBoard; view: DuelView; i: number }) {
  const [ref, { w, h }] = useBox<HTMLSpanElement>(),
    { press, busy, said } = usePress(),
    big = i === 0,
    champ = (side: DuelSide): string | null => {
      const who = view[side],
        pick = view.picks?.[side];
      return pick && META[pick] ? pick : side === 'b' && who === null ? null : champOf(board, who);
    },
    a = champ('a') ?? 'New',
    b = champ('b'),
    names = [nameIn(board, view, 'a'), nameIn(board, view, 'b')] as const,
    both = `${names[0]} against ${view.b === null ? 'anybody' : names[1]}`,
    take = view.does.includes('accept') && view.b === null,
    asked = askedOn(board, view),
    see = view.cup ? 'See the match' : 'See the duel';
  return (
    <article className={cx('du-bill', big && 'big')} style={{ '--t': `${TURN[i % 6]}deg` } as CSSProperties}>
      <h3 className="only-read">{both}</h3>
      {/* the words under it lead there too, so the keys stop once */}
      <a
        className="du-bill-pic"
        href={duelAt(view.id)}
        {...(take ? { 'aria-label': `${see}, ${both}` } : { tabIndex: -1, 'aria-hidden': true })}
      >
        <span ref={ref} className="du-bill-box">
          {w > 0 && (
            <>
              <Versus w={w} h={h} a={a} b={b} seed={i * 9 + 3} />
              {!asked && (
                <>
                  <span className="du-bill-a">
                    <Fit w={w * 0.44} size={big ? 58 : 36} min={56}>
                      {shout(names[0])}
                    </Fit>
                  </span>
                  {b !== null && (
                    <span className="du-bill-b">
                      <Fit w={w * 0.44} size={big ? 58 : 36} min={56}>
                        {shout(names[1])}
                      </Fit>
                    </span>
                  )}
                </>
              )}
            </>
          )}
        </span>
      </a>
      <div className={cx('du-bill-in', asked && 'asked')}>
        {asked && <WhoWins board={board} view={view} />}
        <p className="du-bill-card">
          {CARDS[view.plays ?? view.card].name}
          {view.crown && <b>For the crown</b>}
          {view.cup && (
            <b className="cup">
              <CupMark size={20} />
              {cupName({ no: view.cup.cup })}, {view.cup.name.toLowerCase()}
            </b>
          )}
        </p>
        <p className="du-bill-say">{stands(board, view)}</p>
        {take ? (
          <button
            type="button"
            className="btn gold"
            disabled={busy}
            onClick={(e) =>
              void press({ do: 'accept', id: view.id }, e.currentTarget).then((id) => {
                if (id === null) return;
                sound.play('yes');
                go(duelAt(id).slice(1));
              })
            }
          >
            Take it
          </button>
        ) : (
          <a className="du-bill-go" href={duelAt(view.id)} aria-label={`${see}, ${both}`}>
            {see}
          </a>
        )}
        {said && (
          <p role="alert" className="du-said">
            {said}
          </p>
        )}
      </div>
    </article>
  );
}
/** Two champions across a tear. Nobody on the right yet: bare paper. */
function Versus({ w, h, a, b, seed }: { w: number; h: number; a: string; b: string | null; seed: number }) {
  const air = 28,
    r = Math.min(w * 0.115, h * 0.2);
  return (
    <Bake
      w={w + air * 2}
      h={h + air}
      style={{ left: -air, top: -air }}
      need={[cutFile(a), ...(b ? [cutFile(b)] : []), ...WEARS]}
      on={[a, b, seed]}
      draw={(g) => {
        g.translate(air, air);
        const line = torn(w * 0.55, -air - 4, w * 0.45, h + 6, seed, 0.8),
          core = torn(w * 0.55 - 8, -air - 4, w * 0.45 - 8, h + 6, seed + 4, 0.8),
          rest: Pt[] = [
            [w + air, h + 6],
            [w + air, -air - 4],
          ],
          ground = (side: Side, x: number) => {
            g.save();
            g.beginPath();
            g.rect(0, 0, w, h);
            g.clip();
            sheet(g, side, w, h, { x, y: h * 0.4, n: 22, step: Math.max(5, w / 60), fold: 0.25 });
            g.restore();
          };
        ground('blue', w * 0.25);
        put(g, a, 'blue', { x0: 0, y0: 0, x1: w * 0.56, y1: h }, [w * 0.25, h * 0.42], r, { air: air - 3 });
        g.save();
        g.beginPath();
        trace(g, [...core, ...rest]);
        g.clip();
        g.clearRect(0, -air, w + air, h + air * 2);
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        g.restore();
        g.save();
        g.beginPath();
        trace(g, [...line, ...rest]);
        g.clip();
        if (b) {
          ground('red', w * 0.76);
          put(g, b, 'red', { x0: w * 0.44, y0: 0, x1: w, y1: h }, [w * 0.76, h * 0.42], r, { air: air - 3 });
        } else {
          g.fillStyle = PAPER;
          g.fillRect(0, 0, w, h);
          paper(g, w, h, 0.7);
          g.fillStyle = INK;
          setLine(g, 'ANYBODY', w * 0.585, h * 0.41, w * 0.375, Math.min(h * 0.2, w * 0.1));
        }
        g.restore();
      }}
    />
  );
}
/** Nobody has a duel open: a call to anybody, half printed, waiting for whoever is looking. */
function Invitation({ board, choose }: { board: DuelBoard; choose: Choose }) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  return (
    <article className="du-invite">
      <div ref={ref} className="du-invite-pic" aria-hidden>
        {w > 0 && (
          <Versus
            w={w}
            h={h}
            a={board.me === null ? (crowdOf(board, 1)[0]?.champ ?? 'New') : champOf(board, board.me)}
            b={null}
            seed={5}
          />
        )}
      </div>
      <div className="du-invite-in">
        <p>Leave a call open for anybody. The first one who takes it plays.</p>
        <button type="button" className="btn gold" onClick={() => choose(null, false)}>
          Call out anybody
        </button>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ how it goes */

const STEPS: { big: string; say: string; wide: number }[] = [
  { big: 'Call somebody out', say: 'They say yes within 48 hours, or they chicken out.', wide: 27 },
  { big: 'Pick in secret', say: 'Both champions turn over at the same moment.', wide: 21 },
  { big: 'Meet in the mid lane', say: 'First blood, the first tower or 100 CS wins.', wide: 30 },
  { big: 'Say who won', say: 'The other one says yes, and it counts.', wide: 22 },
];
/** For whoever has never fought a duel: the whole thing as one strip of four pictures, and the one it is about is you. */
function Goes({ board }: { board: DuelBoard }) {
  const [ref, { w }] = useBox<HTMLOListElement>(),
    slim = w > 0 && w < 760,
    [hero, foe] = useMemo(() => crowdOf(board, 2).map((c) => c.champ), [board]),
    h = slim ? 190 : Math.round(Math.min(340, Math.max(230, w * 0.235)));
  return (
    <section className="du-goes" aria-labelledby="du-goes">
      <h2 id="du-goes" className="du-now-head">
        How it goes
      </h2>
      <Paper className="du-goes-sheet" seed={44} rough={0.5} under="gold">
        <ol ref={ref} className={cx(slim && 'slim')}>
          {w > 0 &&
            STEPS.map((step, i) => {
              const pw = slim ? w : Math.round((w * step.wide) / 100);
              return (
                <li key={step.big} style={slim ? undefined : { width: pw }}>
                  <div className="du-step" style={{ height: h }} aria-hidden>
                    <Step i={i} w={pw} h={h} slim={slim} hero={hero ?? 'New'} foe={foe ?? 'New'} />
                    {i === 1 && (
                      <>
                        <CardBack
                          className="du-secret a"
                          w={Math.round(h * 0.46)}
                          h={Math.round(h * 0.66)}
                          label=""
                        />
                        <CardBack
                          className="du-secret b"
                          w={Math.round(h * 0.46)}
                          h={Math.round(h * 0.66)}
                          label=""
                        />
                      </>
                    )}
                  </div>
                  <h3>
                    <Fit w={pw - (slim ? 36 : 50)} size={slim ? 44 : Math.min(50, w * 0.036)} min={56}>
                      {shout(step.big)}
                    </Fit>
                  </h3>
                  <p>{step.say}</p>
                </li>
              );
            })}
        </ol>
      </Paper>
    </section>
  );
}
/** One picture of the strip. Each lies with a torn left edge over the one before it. */
function Step({
  i,
  w,
  h,
  slim,
  hero,
  foe,
}: {
  i: number;
  w: number;
  h: number;
  slim: boolean;
  hero: string;
  foe: string;
}) {
  const air = 30,
    lean = slim || !i ? 0 : 26,
    r = h * 0.19;
  return (
    <Bake
      w={w + lean + (slim ? 0 : air)}
      h={h + air}
      style={{ left: -lean, top: -air }}
      need={[cutFile(hero), cutFile(foe)]}
      on={[i, hero, foe, slim]}
      draw={(g) => {
        g.translate(lean, air);
        const W = w + (slim ? 0 : air),
          cut = (o: number, s: number): Pt[] =>
            lean
              ? torn(lean * 0.9 - o, -air - 4, -lean * 0.9 - o, h + 4, s, 0.7)
              : [
                  [0, -air],
                  [0, h],
                ],
          rest: Pt[] = [
            [W, h + 4],
            [W, -air - 4],
          ],
          room = { x0: 0, y0: 0, x1: W, y1: h },
          ground = (paint: () => void) => {
            g.save();
            g.beginPath();
            g.rect(-lean, 0, W + lean, h);
            g.clip();
            paint();
            g.restore();
          };
        if (lean) {
          g.save();
          g.beginPath();
          trace(g, [...cut(8, 70 + i), ...rest]);
          g.clip();
          ground(() => {
            g.fillStyle = '#fff';
            g.fillRect(-lean, 0, W + lean, h);
          });
          g.restore();
        }
        g.beginPath();
        trace(g, [...cut(0, 80 + i), ...rest]);
        g.clip();
        const step = Math.max(5, h / 42);
        if (i === 0) {
          ground(() => sheet(g, 'blue', W, h, { x: w * 0.46, y: h * 0.4, n: 22, step, fold: 0.25 }));
          put(g, hero, 'blue', room, [w * 0.46, h * 0.44], r * 1.2, { air: air - 3 });
        } else if (i === 2) {
          const mid = w * 0.52;
          ground(() => sheet(g, 'blue', W, h, { x: w * 0.26, y: h * 0.4, n: 20, step, fold: 0.2 }));
          put(g, hero, 'blue', { ...room, x0: -lean, x1: mid + 20 }, [w * 0.27, h * 0.45], r, {
            air: air - 3,
          });
          g.save();
          g.beginPath();
          trace(g, [...torn(mid + 14, -air, mid - 22, h + 4, 91, 0.7), ...rest]);
          g.clip();
          ground(() => {
            g.fillStyle = '#fff';
            g.fillRect(0, 0, W, h);
          });
          g.beginPath();
          trace(g, [...torn(mid + 22, -air, mid - 14, h + 4, 95, 0.7), ...rest]);
          g.clip();
          ground(() => sheet(g, 'red', W, h, { x: w * 0.78, y: h * 0.4, n: 20, step, fold: 0.2 }));
          put(g, foe, 'red', { ...room, x0: mid - 20 }, [w * 0.77, h * 0.45], r, { air: air - 3 });
          g.restore();
        } else {
          ground(() => {
            const l = g.createLinearGradient(0, 0, 0, h);
            l.addColorStop(0, '#2b2022');
            l.addColorStop(1, INK);
            g.fillStyle = l;
            g.fillRect(-lean, 0, W + lean, h);
            sun(g, w * 0.5, h * 0.5, Math.hypot(W, h), 24, i === 1 ? 'rgba(228,0,46,.5)' : RAY, 0.06);
            dots(g, -lean, 0, W + lean, h, step, INK, 0.35, 1.2);
            paper(g, W, h, 0.4);
            specks(g, W, h, 0.16);
          });
          if (i === 3) {
            const p = put(g, hero, 'red', room, [w * 0.5, h * 0.56], r, { air: 0 });
            if (p) {
              const c = crownSpot(hero, p);
              paintCrown(g, c.x, c.y, c.w, 8);
            }
          }
        }
      }}
    />
  );
}
