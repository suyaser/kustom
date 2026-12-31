// The Rift Cup as a side of the small window, and the same one for everybody who has it open: before the start who is in and how long it takes, from
// the start on what is played right now and under it the whole bracket, at the end whoever won it. A result comes up on every screen in the same moment
// and the winner walks on to their next match. Nobody has to sign in to look. What only one of them can press leads to the duel side.
import {
  type CSSProperties,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { type CupView, type DuelBoard, serverNow, useDuel, useServerNow } from '../data/duel';
import {
  Bill,
  brush,
  finalOf,
  footOf,
  isIn,
  type Light,
  matchSay,
  paintFrame,
  paintRow,
  useWalk,
  wayOf,
  waySay,
} from '../duel/cup-bracket';
import { CupArt } from '../duel/cup-kit';
import { type CupMap, LINE, mapOf, type Tile } from '../duel/cup-map';
import { cupWhen } from '../duel/cup-time';
import {
  cardIn,
  cupAt,
  cupMine,
  cupName,
  cupStanding,
  LIVES,
  MINUTES,
  running,
  toGo,
} from '../duel/cup-words';
import { busy, inFront, posters, shown } from '../duel/cup-state';
import { champOf, usePress } from '../duel/kit';
import { called, left } from '../duel/words';
import { night } from '../night';
import { Name } from '../pages/fighters-kit';
import { Face } from '../ui/face';
import { resting } from '../ui/kept';
import { cx, Line } from '../ui/kit';
import { Bake } from '../ui/paint';
import { calm, viewOf, Wall, type Size } from './bits';
import { cupOf } from './cup-match';
import { duelling } from './duel';
import { toSite } from './open';
import './cup-side.css';

const PAPER = '#fffdf6',
  GOLD = '#ffc629',
  LOST = '#b9aea6';

/** What may be longer than the window can be moved with the keys as well. */
const moves = (label: string) => ({ tabIndex: 0, role: 'region', 'aria-label': label });
/** The tournament this side is about. `null`: there is no such side now. */
function cupHere(b: DuelBoard | null, now: number): CupView | null {
  const cup = b && cupOf(b, b.cup);
  return cup && shown(cup, now) ? cup : null;
}
/** Whether there is such a side, and whether the window shows it by itself. `act` changes when it starts and when somebody has won it: then every
 *  window turns to it, whatever was chosen in it before. All of that waits until no hand is moving, like everything here. */
export function useCupSide(ref: RefObject<HTMLElement | null>): {
  cup: CupView | null;
  fore: boolean;
  act: string;
} {
  const b = useDuel(),
    now = useServerNow(20_000),
    cup = cupHere(b, now),
    want = cup && inFront(cup, now) ? `${cup.id} ${cup.step}` : '',
    [seen, set] = useState({ want, act: want });
  useEffect(() => {
    if (want === seen.want) return;
    const v = viewOf(ref.current);
    let t = 0;
    const look = () => {
      if (resting() > 1500 && !ref.current?.querySelector('[role="dialog"]'))
        set({ want, act: want || seen.act });
      else t = v.setTimeout(look, 700);
    };
    look();
    return () => v.clearTimeout(t);
  }, [want, seen]);
  return { cup, fore: seen.want !== '' && !!cup, act: seen.act };
}

/* ------------------------------------------------------------------ one match of the small bracket */

function Mini({
  b,
  cup,
  at,
  faces,
  light,
  way,
  put,
}: {
  b: DuelBoard;
  cup: CupView;
  at: Tile;
  faces: boolean;
  light: Light;
  way: boolean;
  /** While it is being drawn: whose turn it is. */
  put: number;
}) {
  const { match, x, y, w, h } = at,
    on = cup.step === 'on' && match.how === null && match.duel !== null,
    // beside a long name in a narrow place it has no room: there the poster over it says it
    games =
      w >= 108 && (Math.max(match.score.a, match.score.b) > 1 || (on && match.score.a + match.score.b > 0)),
    // a name comes first: beside a score there is not always room for a face as well
    face = faces && w - (games ? 50 : 35) >= 76 ? 22 : 0;
  return (
    <li
      className={cx(
        'cs-tile',
        on && 'on',
        match.how !== null && 'done',
        isIn(match, b.me) && on && 'mine',
        way && 'way',
        put >= 0 && 'put',
      )}
      style={{ left: x, top: y, width: w, height: h, '--n': put } as CSSProperties}
    >
      <p className="only-read">{matchSay(b, cup, match)}</p>
      {/* their places are there first */}
      {put >= 0 &&
        [0, 1].map((i) => (
          <Bake
            key={i}
            w={w + 8}
            h={LINE + 6}
            style={{ left: -4, top: i * (LINE + 1) - 3 }}
            on={[]}
            draw={(g) => {
              g.translate(4, 3);
              paintFrame(g, w, LINE - 1, match.no * 2 + i);
            }}
          />
        ))}
      {(['a', 'b'] as const).map((side) => {
        const who = match.who[side],
          me = who !== null && who === b.me,
          won = match.how !== null && match.won === side,
          gone = match.how !== null && !won && who !== null,
          // the one who has the cup is gold for everybody
          tone = me || (won && match.part === 'final') ? GOLD : gone ? LOST : PAPER,
          name = called(b, who);
        return (
          <div
            key={side}
            className={cx('cs-row', gone && 'lost')}
            data-side={`${match.no}${side}`}
            style={{ height: LINE }}
          >
            <Bake
              w={w + 8}
              h={LINE + 6}
              style={{ left: -4, top: -3 }}
              on={[tone, who === null]}
              draw={(g) => {
                g.translate(4, 3);
                const seed = match.no * 2 + (side === 'a' ? 0 : 1);
                if (who === null) paintFrame(g, w, LINE - 1, seed);
                else paintRow(g, w, LINE - 1, seed, tone);
              }}
            />
            {who !== null && (
              <button
                type="button"
                className="cs-who"
                aria-pressed={light.kept === who}
                aria-label={`${name}, their way through the bracket`}
                onClick={() => light.keep(who)}
              >
                {face > 0 && <Face champ={champOf(b, who)} size={face} gone={gone} now />}
                <span>
                  <Name w={w - (face ? face + 13 : 10) - (games ? 15 : 0)} h={LINE - 1} least={14}>
                    {name}
                  </Name>
                </span>
                {games && <b>{match.score[side]}</b>}
              </button>
            )}
          </div>
        );
      })}
    </li>
  );
}

/** The whole bracket. It stands still under the hand and moves with whatever is on. */
function Mapped({
  b,
  cup,
  at,
  w,
  h,
  light,
  still,
  draw,
}: Size & { b: DuelBoard; cup: CupView; at: CupMap; light: Light; still: boolean; draw: number[] }) {
  const box = useRef<HTMLDivElement>(null),
    first = useRef(true),
    way = useMemo(() => wayOf(cup, light.who), [cup, light.who]),
    mine = useMemo(() => wayOf(cup, b.me), [cup, b.me]),
    on = running(cup),
    eye = [cup.mine ?? '', ...on.map((m) => m.no)].join(),
    top = Math.max(SKY, Math.min(90, (h - at.h) / 2)),
    end = at.spots.find((s) => s.match.part === 'final'),
    // it stands on the final, as big as there is air over it
    size = end ? Math.min(124, (end.y + top - 2) / 0.87, (at.w - end.x - end.w / 2) / 0.515) : 0;
  useWalk(box, at, still);
  useLayoutEffect(() => {
    const e = box.current,
      go =
        at.spots.find((s) => s.match.no === cup.mine) ??
        at.spots.find((s) => on.includes(s.match)) ??
        at.spots.at(-1);
    if (!e || !go) return;
    const smooth = !first.current;
    // never under the hand of somebody who has just moved it themselves
    if (smooth && (still || resting() < 5000)) return;
    first.current = false;
    e.scrollTo({
      left: go.x + go.w / 2 - e.clientWidth / 2,
      top: go.y + top + go.h / 2 - e.clientHeight / 2,
      behavior: smooth && !calm(e) ? 'smooth' : 'auto',
    });
  }, [eye, w, h]);
  return (
    <div ref={box} className="cs-scroll" style={{ height: h }} {...moves('The bracket')}>
      <div
        className={cx('cs-wall', light.who !== null && 'lit')}
        style={{ width: at.w, height: Math.max(h - 1, at.h + top + SKY + (light.kept === null ? 0 : 104)) }}
      >
        <div className="cs-hang" style={{ top, width: at.w, height: at.h }}>
          <svg className="cs-lines" width={at.w} height={at.h} aria-hidden>
            {at.wires.map(({ from, to, pts }) => (
              <path
                key={from}
                d={brush(pts, 4, from * 7 + to)}
                className={cx(
                  cup.matches.some((m) => m.no === from && m.won !== null) && 'over',
                  mine.lines.has(from) && 'mine',
                  way.lines.has(from) && 'way',
                )}
              />
            ))}
          </svg>
          {at.heads.map(({ text, y }) => (
            <p key={text} className="cs-head" style={{ top: y }}>
              <span>{text}</span>
            </p>
          ))}
          {end && size > 50 && (
            <CupArt
              size={size}
              no={cup.no}
              className="cs-prize"
              style={{ left: end.x + end.w / 2 - size * 0.485, top: end.y + 2 - size * 0.892 }}
            />
          )}
          <ol>
            {at.spots.map((s) => (
              <Mini
                key={s.match.no}
                b={b}
                cup={cup}
                at={s}
                faces={at.faces}
                light={light}
                way={way.matches.has(s.match.no)}
                put={draw.indexOf(s.match.no)}
              />
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ before the start */

function Signs({ b, cup, w, h, now }: Size & { b: DuelBoard; cup: CupView; now: number }) {
  const { press, busy, said } = usePress(),
    until = cup.until ?? now,
    { day, time } = cupWhen(until, now),
    isIn = cup.players.some((p) => p.who === b.me),
    can = cup.does.includes('join'),
    lack = cup.least - cup.players.length,
    two = w >= 330,
    cw = Math.floor(two ? (w - 26) / 2 : w - 16),
    foot = can || b.me === null ? 72 : isIn ? 58 : 0,
    rules = [
      LIVES[cup.rules.lives].name,
      cardIn(cup.rules.card).name,
      `${MINUTES[cup.rules.minutes].name} to lock`,
    ],
    big = Math.min(150, h * 0.27);
  return (
    <>
      <div className="cs-scroll" style={{ height: h - foot }} {...moves('Who is in')}>
        <div className="cs-when" style={{ minHeight: big * 0.86 }}>
          <CupArt size={big} no={cup.no} style={{ position: 'absolute', right: 0, top: -big * 0.06 }} />
          <div style={{ width: w - big * 0.86 - 14 }}>
            <Line size={Math.min(34, w * 0.08)} max={110}>
              {day}
            </Line>
            <Line className="cs-time" size={Math.min(84, w * 0.2)} max={120}>
              {time}
            </Line>
            <p>In {left(Math.max(0, until - now))}</p>
          </div>
        </div>
        <p className="cs-many">
          <b>{cup.players.length === 1 ? 'One is in' : `${cup.players.length} are in`}</b>
          {lack > 0 && <span>{`It takes ${cup.least}`}</span>}
        </p>
        <ul className="cs-people" style={{ gridTemplateColumns: two ? '1fr 1fr' : '1fr' }}>
          {cup.players.map(({ who }, i) => (
            <li key={who} className="cs-person">
              <Bake
                w={cw + 8}
                h={52}
                style={{ left: -4, top: -3 }}
                on={[who === b.me]}
                draw={(g) => {
                  g.translate(4, 3);
                  paintRow(g, cw, 45, i + 5, who === b.me ? GOLD : PAPER);
                }}
              />
              <Face champ={champOf(b, who)} size={38} now />
              <span>
                <Name w={cw - 56} h={44} least={16}>
                  {called(b, who)}
                </Name>
              </span>
            </li>
          ))}
          {Array.from({ length: Math.max(0, lack) }, (_, i) => (
            <li key={i} className="cs-person free">
              <Bake
                w={cw + 8}
                h={52}
                style={{ left: -4, top: -3 }}
                on={[]}
                draw={(g) => {
                  g.translate(4, 3);
                  paintFrame(g, cw, 45, i + 40);
                }}
              />
              <span>Still free</span>
            </li>
          ))}
        </ul>
        <p className="cs-rules">
          {`${rules.join('. ')}. `}
          The bracket comes up here for everybody when it starts.
        </p>
      </div>
      {foot > 0 && (
        <div className="cs-foot" style={{ height: foot }}>
          {can ? (
            <button
              type="button"
              className="cs-do gold"
              data-busy={busy || undefined}
              aria-busy={busy || undefined}
              onClick={(e) => void press({ do: 'join', id: cup.id }, e.currentTarget)}
            >
              I'm in
            </button>
          ) : isIn ? (
            <>
              <b>You are in</b>
              {cup.does.includes('quit') && (
                <button
                  type="button"
                  className="cs-do"
                  data-busy={busy || undefined}
                  onClick={(e) => void press({ do: 'quit', id: cup.id }, e.currentTarget)}
                >
                  Take me out
                </button>
              )}
            </>
          ) : (
            <button type="button" className="cs-do gold" onClick={() => toSite(cupAt(cup.id))}>
              Sign up on the site
            </button>
          )}
        </div>
      )}
      {said && (
        <p className="cs-no" role="alert" style={{ bottom: foot }}>
          {said}
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ the side */

const HEAD = 60,
  /** Over the cards: their labels stick out. */
  AIR = 24,
  /** Over the bracket and under it. */
  SKY = 6,
  /** Whoever opens the window that soon after the start still sees it being drawn. */
  DRAWN = 12_000;
export function CupSide({ w, h, duel }: Size & { duel: (() => void) | null }) {
  const b = useDuel(),
    live = b && cupOf(b, b.cup),
    now = useServerNow(live && busy(live, serverNow()) ? 1000 : 20_000),
    drawn = useRef<{ id: string; nos: number[] }>(undefined),
    [kept, keep] = useState<string | null>(null),
    [point, set] = useState<string | null>(null),
    cup = cupHere(b, now),
    at = useMemo(() => cup && mapOf(cup, w), [cup, w]);
  if (!b || !cup || !at) return <div className="cr-scene cs" />;
  const light: Light = {
      who: point ?? kept,
      kept,
      point: set,
      keep: (who) => keep((x) => (x === who ? null : who)),
    },
    playing = night.get().phase === 'on',
    still = duelling(b) || playing,
    on = running(cup),
    cards = cup.step === 'done' ? [finalOf(cup)] : posters(cup, b.me, now),
    // the same number as on the site
    rest = toGo(cup),
    low = h < 500,
    one = cards.length === 1,
    // a third one shows its edge
    cw = Math.round(
      one ? Math.min(w - 40, 310) : Math.max(170, Math.min(250, (w - (cards.length > 2 ? 64 : 34)) / 2)),
    ),
    foot = Math.max(0, ...cards.map((m) => (m.part === 'final' ? 54 : footOf(cw)))),
    me = cup.step === 'on' ? cup.players.find((p) => p.who === b.me) : undefined,
    // the card says it already when it is on
    mine = me && me.lives > 0 && (low || !cards.some((m) => m.no === cup.mine)) ? cupMine(b, cup, now) : null,
    M = mine ? 42 : 0,
    // the pictures give way first, so that the whole bracket can be seen at once
    art = Math.round(Math.max(cw * 0.36, Math.min(cw * 0.47, h - HEAD - M - AIR - foot - at.h - SKY * 2))),
    C = low || !cards.length ? 0 : art + foot + AIR,
    say =
      cup.step === 'on' ? (
        <>
          {on.length > 0 && (
            <b>
              {on[0]?.part === 'final'
                ? 'The final is on'
                : on.length === 1
                  ? '1 match is on'
                  : `${on.length} matches are on`}
            </b>
          )}
          {rest > on.length && w >= 380 && `${rest} to go`}
        </>
      ) : cup.step === 'done' ? (
        cupStanding(b, cup, now)
      ) : (
        'Whoever wins it has the cup.'
      ),
    /** A match of mine leads to the side where I press, everything else to its page on the site. */
    follow = (e: MouseEvent) => {
      const a = (e.target as Element).closest('a');
      if (!a) return;
      e.preventDefault();
      if (duel && a.classList.contains('kb-do')) duel();
      else toSite(a.getAttribute('href') ?? cupAt(cup.id));
    };
  // it has started this moment: the names are pasted on one after the other, in every window at the same time
  if (cup.step === 'on' && drawn.current?.id !== cup.id)
    drawn.current = {
      id: cup.id,
      nos: serverNow() - cup.since < DRAWN && !playing ? on.map(({ no }) => no) : [],
    };
  const draw = (cup.step === 'on' && drawn.current?.nos) || [];
  return (
    <div
      className={cx('cr-scene cs', draw.length > 0 && 'drawn')}
      style={{ '--step': `${Math.min(0.6, 5 / draw.length)}s`, '--all': draw.length } as CSSProperties}
      onClickCapture={follow}
    >
      <Wall w={w} h={h} dim={0.5} />
      <header className="cs-top" style={{ height: HEAD }}>
        <CupArt size={60} no={cup.no} tilt={-5} />
        <div>
          <Line size={27} max={100}>
            {cupName(cup)}
          </Line>
          <p>{say}</p>
        </div>
        <button type="button" onClick={() => toSite(cupAt(cup.id))}>
          On the site
        </button>
      </header>
      <div className="cs-body" style={{ top: HEAD, height: h - HEAD }}>
        {cup.step === 'open' ? (
          <Signs b={b} cup={cup} w={w} h={h - HEAD} now={now} />
        ) : (
          <>
            {mine && (
              <button
                type="button"
                className="cs-mine"
                style={{ height: M }}
                onClick={() => (duel && mine.duel ? duel() : toSite(cupAt(cup.id)))}
              >
                <span>{mine.say}</span>
              </button>
            )}
            {C > 0 && (
              <ul className={cx('cs-cards', one && 'one')} style={{ height: C }} aria-label="On right now">
                {cards.map((m) => (
                  <Bill
                    key={m.no}
                    board={b}
                    cup={cup}
                    match={m}
                    light={light}
                    kind="face"
                    w={cw}
                    h={art + (m.part === 'final' ? 54 : footOf(cw))}
                    tag
                    way={false}
                    now
                    style={{ width: cw, height: art + (m.part === 'final' ? 54 : footOf(cw)) }}
                  />
                ))}
              </ul>
            )}
            <Mapped
              b={b}
              cup={cup}
              at={at}
              w={w}
              h={h - HEAD - M - C}
              light={light}
              still={still}
              draw={draw}
            />
          </>
        )}
      </div>
      {kept !== null && cup.step !== 'open' && (
        <div className="cs-way" role="status">
          <p>{waySay(b, cup, kept)}</p>
          <button type="button" aria-label="Close" onClick={() => keep(null)}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
              <path d="M3 3l14 14M17 3L3 17" fill="none" stroke="currentColor" strokeWidth="3.6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
