// The side of the window for champion select: 25 seconds, and the eyes only jump over. First the whole list on one sheet (board.tsx).
// "Can I play it?"  Two letters, anywhere in the window, and it says OPEN or GONE in big letters, and who took it.
// "What is open in my lane?"  A press on a lane: the same sheet with that lane only, larger, and with the names.
// "Give me one."  The faces run by and one stops.
// Nothing here ever reads the game: the list is worked out from the site's own rounds.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { own, laneNow, narrow, results, spin, usePool, type Own, type Pick, type Pool } from '../data/pool';
import { day, LANES, LIVE, nightDate, players, rounds, score, type Lane, type Side } from '../data/facts';
import { KNOWN, MINE } from '../data/me';
import { BLIND, ME, PLAYING, useNight } from '../night';
import { askWho } from '../ui/who';
import { Face } from '../ui/face';
import { cx, Line } from '../ui/kit';
import { Bake } from '../ui/paint';
import { calm, hear, shout, stock, viewOf, Wall } from './bits';
import { tick } from '../sound/hands';
import { Board, Rule } from './board';
import { measure, wide } from './letters';
import { busy, useKept } from '../ui/kept';
import './picks.css';

/* ------------------------------------------------------------------ words */

/** Who took it, when, and how it went. Nobody is reminded of a bad score. */
function taken(p: Pick): string {
  const g = p.gone;
  if (!g) return '';
  const e = g.by[0];
  if (!g.round || !e) return 'Taken in a round this site does not list.';
  return `${e.name} took it ${g.round.date === nightDate() ? 'tonight' : `on ${day(g.round.date)}`} in round ${g.round.inNight} and ${e.won ? `won, ${score(e)}` : 'lost'}.`;
}
/** A name on one line: the letters get narrower before they get smaller, and a name that is still too long breaks into two lines. */
function Name({ text, w, size = 15 }: { text: string; w: number; size?: number }) {
  const m = wide(text);
  let s = size,
    k = 78,
    two = false;
  if (m) {
    const at = (px: number) => 62 + ((w / px - m[0]) / (m[1] - m[0])) * 38;
    k = at(s);
    while (k < 62 && s > 14) {
      s = Math.max(14, s - 0.5);
      k = at(s);
    }
    two = k < 61 && text.includes(' ');
    k = two ? 72 : Math.min(96, Math.max(62, k));
  }
  const cut = text.includes('&') ? text.indexOf('&') + 1 : text.indexOf(' ');
  return (
    <b className={cx('cp-word', two && 'two')} style={{ fontSize: s, fontStretch: k.toFixed(1) + '%' }}>
      {two ? (
        <>
          {text.slice(0, cut)}
          <br />
          {text.slice(cut).trim()}
        </>
      ) : (
        text
      )}
    </b>
  );
}

/* -------------------------------------------------------------- the cards */

/** The list did not come: then no card may say open or gone. */
let noList = false;
const unread = () => noList;

export const Stamp = ({
  word,
  size,
  tilt = -7,
  className,
  style,
}: {
  word: string;
  size: number;
  tilt?: number;
  className?: string;
  style?: CSSProperties;
}) => (
  <i className={cx('cp-stamp', className)} style={{ ...style, fontSize: size, rotate: tilt + 'deg' }}>
    {word}
  </i>
);
/** One small fight card: the face, and the name on a torn strip below. Your own ones on gold. */
function Card({
  p,
  w,
  h,
  mine,
  onOpen,
}: {
  p: Pick;
  w: number;
  h: number;
  mine?: Own | null;
  onOpen: (key: string) => void;
}) {
  const see = h - 15,
    off = Math.max(0, Math.min(w - see, w * 0.44 - see / 2));
  return (
    <button
      type="button"
      className={cx('cp-card', `cp-q${p.champ.key.length % 5}`, mine && 'mine', !p.open && 'gone')}
      style={{ width: w, height: h }}
      onClick={() => onOpen(p.champ.key)}
      aria-label={`${p.champ.name}${unread() ? '' : p.open ? ', open' : ', gone'}${mine ? `, you ${results(mine)}` : ''}`}
    >
      <Face
        champ={p.champ.key}
        size={Math.max(w, see)}
        gone={!p.open}
        style={{ marginTop: -off, marginLeft: Math.min(0, (w - see) / 2) }}
      />
      {!p.open && (
        <Stamp word="GONE" size={Math.min(26, w * 0.27)} style={{ top: Math.max(2, (see - 34) / 2) }} />
      )}
      <span className="cp-name">
        <Name text={p.champ.name} w={w - 8} />
      </span>
    </button>
  );
}
const GAP = 3,
  EDGE = 5;

/* ----------------------------------------------- one champion, in big letters */

const bestHere = (key: string) =>
  players
    .map((p) => ({ name: p.name, id: p.id, o: own(p.id).find((o) => o.champ.key === key) }))
    .filter((x): x is { name: string; id: string; o: Own } => !!x.o && x.o.won > 0 && x.o.won >= x.o.lost)
    .sort((a, b) => b.o.won - a.o.won || a.o.lost - b.o.lost)
    .slice(0, 3);
/** The answer: OPEN or GONE from across the room, then who and when, your own rounds with it, and who plays it best here. */
function Answer({
  p,
  w,
  pool,
  more,
  onOpen,
  tight,
  children,
}: {
  p: Pick;
  w: number;
  pool: Pool;
  more?: boolean;
  onOpen: (k: string) => void;
  tight?: boolean;
  children?: ReactNode;
}) {
  const F = Math.round(Math.min(tight ? 104 : 148, w * 0.34)),
    H = F + 22,
    room = w - F - 40,
    mine = own(MINE).find((o) => o.champ.key === p.champ.key),
    best = useMemo(() => bestHere(p.champ.key), [p.champ.key]),
    no = !pool.known,
    shut = !p.open && !no,
    barred = p.open && p.barred && !no,
    word = no ? 'NO LIST' : shut ? 'GONE' : barred ? 'NOT NOW' : 'OPEN';
  const l = p.lanes[0] ?? null,
    instead = useMemo(() => {
      if (no) return [];
      const mineOpen = own(MINE)
          .map((o) => pool.open.find((x) => x.champ.key === o.champ.key))
          .filter((x): x is Pick => !!x),
        at = (x: Pick) => !l || x.lanes[0] === l;
      return [
        ...new Set([
          ...mineOpen.filter(at),
          ...pool.open.filter(at),
          ...(shut || barred ? [...mineOpen, ...pool.open] : []),
        ]),
      ]
        .filter((x) => x !== p)
        .slice(0, more ? 8 : 4);
    }, [p.champ.key, pool]),
    W4 = Math.floor((w - EDGE * 2 - GAP * 3) / 4);
  return (
    <section className={cx('cp-answer', shut || barred ? 'no' : no ? 'dunno' : 'yes')} aria-live="polite">
      <div className="cp-sheet" style={{ height: H }}>
        <Bake
          className="fill"
          w={w}
          h={H}
          on={[shut, barred, no]}
          draw={(g) => stock(g, shut || barred || no ? 'paper' : 'gold', w, H, F * 0.6, H * 0.5, { step: 7 })}
        />
        <span className="cp-bill" style={{ width: F + 8, height: F + 8 }}>
          <Face champ={p.champ.key} size={F} gone={shut || barred} now />
        </span>
        <div className="cp-say" style={{ left: F + 28, width: room }}>
          <Line size={tight ? 30 : 36} min={50} max={112}>
            {shout(p.champ.name)}
          </Line>
          <span className="cp-word-box" key={p.champ.key + word}>
            <Line size={tight ? 66 : 84} min={62} max={128}>
              {word}
            </Line>
          </span>
        </div>
      </div>
      <div className="cp-facts">
        {shut && <p className="lead">{taken(p)}</p>}
        {barred && <p className="lead">This round is {pool.rule}. It comes back after it.</p>}
        {no && <p className="lead">The list could not be read. It tries again by itself.</p>}
        {p.only && !p.barred && <p className="lead">Only the {p.only} corner may pick it this round.</p>}
        {KNOWN && (
          <p>
            {mine ? (
              <>
                <b>You:</b> {results(mine)}
                {mine.best ? `. Best: ${score(mine.best)} on ${day(rounds[mine.best.round - 1]!.date)}` : ''}.
              </>
            ) : (
              <>
                <b>You:</b> never played it here.
              </>
            )}
          </p>
        )}
        {(more || !shut) &&
          (best.length ? (
            <p>
              <b>Best here:</b>{' '}
              {best.map((x) => `${x.id === MINE ? 'you' : x.name} ${results(x.o)}`).join('; ')}.
            </p>
          ) : (
            <p>
              <b>Best here:</b> nobody yet.
            </p>
          ))}
      </div>
      {instead.length > 0 && (
        <div className="cp-instead">
          <h4>{shut || barred ? 'Open instead' : `Also open${l ? ` in ${l}` : ''}`}</h4>
          <div className="cp-row wrap">
            {instead.map((x) => (
              <Card
                key={x.champ.key}
                p={x}
                w={W4}
                h={Math.round(W4 * 0.84)}
                mine={own(MINE).find((o) => o.champ.key === x.champ.key)}
                onOpen={onOpen}
              />
            ))}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

/* ------------------------------------------------------------- give me one */

/** The faces run by from right to left, slower and slower, and one stops between the two arrows. */
function Reel({
  w,
  h,
  list,
  lane,
  onClose,
  onOpen,
}: {
  w: number;
  h: number;
  list: Pick[];
  lane: Lane | null;
  onClose: () => void;
  onOpen: (k: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null),
    S = Math.round(Math.max(80, Math.min(w * 0.44, h - 236, 190))),
    low = h < 400,
    [turn, again] = useState(0),
    last = useRef<string | null>(null),
    [done, stop] = useState(-1),
    [one, hold] = useKept<string | null>('picks.one', null),
    stood = useRef(one).current;
  const { run, hit } = useMemo(() => {
    const one =
      (turn ? null : list.find((p) => p.champ.key === stood)) ?? spin(list, MINE, last.current) ?? list[0]!;
    last.current = one.champ.key;
    const other = list.filter((p) => p !== one),
      n = 24,
      out: Pick[] = [];
    for (let i = 0; i < n; i++)
      out.push((other.length ? other[Math.floor(Math.random() * other.length)] : one)!);
    for (let i = 1; i < n; i++)
      if (out[i] === out[i - 1] && other.length > 1)
        out[i] = other[(other.indexOf(out[i]!) + 1) % other.length]!;
    out[n - 3] = one;
    return { run: out, hit: n - 3 };
  }, [turn]);
  const won = run[hit]!,
    mine = own(MINE).find((o) => o.champ.key === won.champ.key),
    step = S + 8,
    x = (i: number) => w / 2 - S / 2 - i * step,
    over = done === turn;
  useEffect(() => {
    const e = track.current!,
      v = viewOf(e);
    let live = true,
      f = 0;
    const end = () => {
      if (!live) return;
      stop(turn);
      hold(won.champ.key);
      hear('yes');
    };
    if (calm(e) || list.length === 1 || (!turn && stood === won.champ.key)) {
      e.style.transform = `translate3d(${x(hit)}px,0,0)`;
      stop(turn);
      hold(won.champ.key);
      return;
    }
    hold(null);
    const ms = turn ? 1900 : 2600,
      t0 = v.performance.now();
    busy(ms + 900);
    const ease = (t: number) => 1 - (1 - t) ** 3.4;
    let seen = 0;
    const go = () => {
      if (!live) return;
      const t = Math.min(1, (v.performance.now() - t0) / ms),
        i = ease(t) * (hit - 0.5) + 0.5 + (t === 1 ? 0 : 0),
        by = Math.floor(i);
      if (by !== seen) {
        seen = by;
        if (by < hit) tick(hit - by);
      }
      e.style.transform = `translate3d(${x(i)}px,0,0)`;
      if (t < 1) f = v.requestAnimationFrame(go);
      else end();
    };
    e.style.transform = `translate3d(${x(0.5)}px,0,0)`;
    f = v.requestAnimationFrame(go);
    return () => {
      live = false;
      v.cancelAnimationFrame(f);
    };
  }, [turn, w]);
  const top = Math.max(low ? 46 : 58, (h - S - 190) / 2);
  return (
    <div ref={ref} className="cp-reel" role="dialog" aria-label="Give me one">
      <Bake
        className="fill"
        w={w}
        h={h}
        on={[0]}
        draw={(g) => stock(g, 'gold', w, h, w / 2, top + S / 2, { step: 9, n: 30 })}
      />
      <h2 style={{ top: top - (low ? 38 : 46) }}>{lane ? `ONE FOR ${shout(lane)}` : 'ONE OF ALL'}</h2>
      <div className="cp-window" style={{ top, height: S + 16 }}>
        <div ref={track} className="cp-track" style={{ gap: 8 }}>
          {run.map((p, i) => (
            <span key={i} className={cx(over && i !== hit && 'off')}>
              <Face champ={p.champ.key} size={S} now />
            </span>
          ))}
        </div>
      </div>
      <i className="cp-arrow up" style={{ top: top - 9 }} />
      <i className="cp-arrow down" style={{ top: top + S + 9 }} />
      <div className="cp-won" style={{ top: top + S + (low ? 24 : 30) }} aria-live="polite">
        {over && (
          <div className="cp-won-in slam">
            <Line size={low ? 34 : 46} min={56} max={120}>
              {shout(won.champ.name)}
            </Line>
            <p>
              {mine
                ? mine.won
                  ? `You: ${results(mine)} with it.`
                  : `You played it ${mine.games === 1 ? 'once' : `${mine.games} times`}. No win yet.`
                : KNOWN
                  ? 'You never played it here.'
                  : won.lanes[0]
                    ? `Usually ${won.lanes[0]}.`
                    : 'Any lane.'}
            </p>
          </div>
        )}
      </div>
      <div className="cp-do">
        <button type="button" className="btn" disabled={!over} onClick={() => again((n) => n + 1)}>
          {list.length > 1 ? 'Again' : 'The only one'}
        </button>
        <button type="button" className="btn" disabled={!over} onClick={() => onOpen(won.champ.key)}>
          Its card
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

const many = (n: number) => n > 44;
/** The rounds whose ten were crossed out in front of you already. */
const seen = ((globalThis as { __TEN?: Set<string> }).__TEN ??= new Set<string>());
/* --------------------------------------------------------------- the side */

/** The whole list, until somebody presses a lane. That holds until the evening gives you a lane, or another one. */
const kept = globalThis as { __LANE?: { on: string; lane: Lane | null } };
export function Picks({ w, h }: { w: number; h: number }) {
  const pool = usePool();
  noList = !pool.known;
  const n = useNight(),
    ref = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null),
    body = useRef<HTMLDivElement>(null);
  const still = PLAYING && !BLIND && n.phase === 'on',
    now = laneNow(LIVE),
    on = `${now.sure ? now.lane : ''}|${MINE}`,
    [, redo] = useState(0),
    lane = kept.__LANE?.on === on ? kept.__LANE.lane : null,
    press = (l: Lane | null) => {
      kept.__LANE = { on, lane: l };
      redo((x) => x + 1);
      body.current?.scrollTo({ top: 0 });
    };
  const [text, type] = useKept('picks.text', ''),
    [card, open] = useKept<string | null>('picks.card', null),
    [reel, roll] = useKept('picks.reel', false),
    [rule, tell] = useKept('picks.rule', false),
    [, ready] = useState(0),
    typed = useRef(text ? Date.now() : 0);
  const mine = useMemo(() => own(MINE), []),
    rec = useMemo(() => new Map(mine.map((o) => [o.champ.key, o])), [mine]);
  useLayoutEffect(() => {
    const go = () => {
      measure(['Nunu', 'Renata', ...pool.picks.map((p) => p.champ.name)]);
      ready((x) => x + 1);
    };
    if (document.fonts.check('800 20px Arc')) go();
    else void document.fonts.load('800 20px Arc').then(go);
  }, [pool.picks.length]);

  // the ten of the round that just ended are crossed out in front of you, once. On the first door of an evening the last round is an old one: then nothing is news
  const late = pool.fresh[0]?.gone?.round ?? null,
    news =
      pool.known &&
      pool.fearless &&
      !still &&
      late &&
      (n.phase === 'over' || n.phase === 'again' || late.date === nightDate()) &&
      !seen.has(late.id)
        ? late.id
        : null,
    [ten, show] = useState<string | null>(null);
  useEffect(() => {
    if (!news) return;
    seen.add(news);
    show(news);
    const v = viewOf(ref.current),
      t = v.setTimeout(() => show(null), 4000);
    return () => v.clearTimeout(t);
  }, [news]);
  const fresh = useMemo(
    () => new Set(ten || news ? pool.fresh.map((p) => p.champ.key) : []),
    [ten, news, pool],
  );

  // typing anywhere in the window is a search. After a pause the next letter starts a new one: nobody has to clear the field between two champions
  useEffect(() => {
    const e = ref.current!,
      d = e.ownerDocument,
      whole = d !== document || location.hash.startsWith('#corner');
    const key = (k: KeyboardEvent) => {
      if (d.querySelector('.who-sheet')) return;
      if (k.key === 'Escape') {
        if (card) open(null);
        else if (rule) tell(false);
        else if (reel) roll(false);
        else type('');
        return;
      }
      const t = k.target as HTMLElement;
      if (
        k.key.length !== 1 ||
        k.key === ' ' ||
        k.ctrlKey ||
        k.metaKey ||
        k.altKey ||
        (t !== field.current && t.closest?.('input,textarea,select,[contenteditable]')) ||
        (!whole && !e.matches(':hover') && !e.contains(d.activeElement))
      )
        return;
      const f = field.current;
      if (!f) return;
      if (card) open(null);
      if (rule) tell(false);
      if (reel) roll(false);
      const again = Date.now() - typed.current > 6000;
      typed.current = Date.now();
      if (d.activeElement !== f) f.focus({ preventScroll: true });
      if (again) f.select();
    };
    d.addEventListener('keydown', key);
    return () => d.removeEventListener('keydown', key);
  }, [card, reel, rule]);
  // an old answer is no answer: the board comes back by itself
  useEffect(() => {
    if (!text) return;
    const v = viewOf(ref.current),
      t = v.setTimeout(() => type(''), 60000);
    return () => v.clearTimeout(t);
  }, [text]);

  const side: Side | null = PLAYING && LIVE?.seats ? ME.side : null,
    may = useMemo(() => pool.open.filter((p) => !p.only || !side || p.only === side), [pool, side]),
    few = pool.known && pool.fearless && !many(may.length),
    tiny = h < 400;
  const found = useMemo(() => narrow(pool.picks, null, text), [pool, text]),
    list = useMemo(() => {
      const l = may.filter((p) => !lane || p.lanes[0] === lane),
        m = l.length ? l : narrow(may, lane);
      return m.length ? m : may;
    }, [may, lane]);
  const HEAD = tiny ? 44 : 48,
    TABS = text || !lane ? 0 : tiny ? 46 : 52,
    B = h - HEAD - TABS,
    total = pool.known ? pool.open.length : 0;
  const lines: ReactNode[] = [];
  if (pool.rule)
    lines.push(
      <p key="rule" className="cp-line gold">
        <b>This round: {pool.rule}.</b>
        {total < 10 ? ` ${total} open.` : ''}
      </p>,
    );
  if (!pool.known)
    lines.push(
      <p key="none" className="cp-line red">
        <b>The list could not be read.</b> It tries again by itself. These are all champions.
      </p>,
    );
  else if (!pool.fearless)
    lines.push(
      <p key="normal" className="cp-line">
        <b>Normal tonight.</b> Nothing is banned{w < 380 ? '' : `, all ${total} are open`}.
      </p>,
    );
  else if (!total && !pool.rule)
    lines.push(
      <p key="zero" className="cp-line red">
        <b>Nothing is left.</b> A host has to start the list over.
      </p>,
    );
  else if (total < 10 && !pool.rule)
    lines.push(
      <p key="few" className="cp-line red">
        <b>Not enough for one more round.</b> A host has to start the list over.
      </p>,
    );
  if (!KNOWN)
    lines.push(
      <button key="who" type="button" className="cp-line cp-ask" onClick={(e) => askWho(e.currentTarget)}>
        {w < 380 ? (
          <>
            <b>Press your name:</b> yours in gold, first
          </>
        ) : (
          <>
            <b>Press your name</b> and yours come first, in gold.
          </>
        )}
        <i aria-hidden="true">›</i>
      </button>,
    );
  const [box, room] = useLines(lines.length + w),
    one = card ? (pool.picks.find((p) => p.champ.key === card) ?? null) : null,
    W4 = Math.floor((w - EDGE * 2 - GAP * 3) / 4);
  return (
    <div ref={ref} className={cx('cp', still && 'cp-still', tiny && 'tiny')} style={{ width: w, height: h }}>
      <Wall w={w} h={h} dim={0.42} />
      <header className="cp-top" style={{ height: HEAD }}>
        <label className="cp-find">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm5 11.5L21 21"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
          <input
            ref={field}
            data-anywhere
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={text}
            placeholder="Can I pick …"
            aria-label="Type a champion: open or gone"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => {
              typed.current = Date.now();
              type(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && found[0] && text) {
                open(found[0].champ.key);
                e.currentTarget.blur();
              }
            }}
          />
          {text && (
            <button
              type="button"
              className="cp-x"
              aria-label="Clear"
              onClick={() => {
                type('');
                field.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </label>
        {!still && !text && list.length > 0 && pool.known && (
          <button
            type="button"
            className="cp-spin"
            onClick={() => {
              (field.current as HTMLElement | null)?.blur();
              roll(true);
            }}
          >
            <Dice />
            <b>Give me one</b>
          </button>
        )}
      </header>
      {!text && lane && (
        <div className="cp-lanes" role="group" aria-label="Lane" style={{ height: TABS }}>
          <button
            type="button"
            className={cx('cp-all', total > 99 && 'long')}
            aria-pressed={!lane}
            onClick={() => press(null)}
          >
            {pool.known && <b>{total}</b>}
            <span>{!pool.known ? 'all' : few ? 'left' : 'open'}</span>
          </button>
          {LANES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lane === l}
              className={cx(pool.known && pool.left[l] <= 2 && 'low')}
              onClick={() => press(lane === l ? null : l)}
            >
              {pool.known && <b>{pool.left[l]}</b>}
              <span>{l}</span>
            </button>
          ))}
        </div>
      )}
      <div ref={body} className="cp-body" style={{ height: B }}>
        {text ? (
          <>
            {found[0] ? (
              <Answer p={found[0]} w={w} pool={pool} tight={tiny} onOpen={open}>
                {found.length > 1 && (
                  <div className="cp-others">
                    <h4>Or did you mean</h4>
                    <div className="cp-row wrap">
                      {found.slice(1, 13).map((p) => (
                        <Card
                          key={p.champ.key}
                          p={p}
                          w={W4}
                          h={Math.round(W4 * 0.84)}
                          mine={rec.get(p.champ.key)}
                          onOpen={open}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </Answer>
            ) : (
              <div className="cp-none">
                <b>No champion here is called “{text.trim().slice(0, 18)}”.</b>
                <p>A new one this list does not know yet has not been picked here. So nobody took it.</p>
              </div>
            )}
          </>
        ) : (
          <>
            <div ref={box}>{lines}</div>
            <Board
              key={lane ?? ''}
              w={w}
              h={B - room}
              pool={pool}
              mine={rec}
              only={lane}
              lane={now.sure ? now.lane : null}
              side={side}
              fresh={still ? null : fresh}
              onOpen={open}
              onLane={press}
              onRule={() => tell(true)}
            />
          </>
        )}
      </div>
      {one && (
        <div className="cp-card-sheet" role="dialog" aria-label={one.champ.name}>
          <div key={one.champ.key}>
            <Answer p={one} w={w} pool={pool} tight={tiny} more onOpen={open} />
          </div>
          <button type="button" className="btn gold cp-shut" onClick={() => open(null)}>
            Close
          </button>
        </div>
      )}
      {rule && <Rule pool={pool} onClose={() => tell(false)} />}
      {reel && !still && (
        <Reel
          w={w}
          h={h}
          list={list}
          lane={lane}
          onClose={() => roll(false)}
          onOpen={(k) => {
            roll(false);
            open(k);
          }}
        />
      )}
    </div>
  );
}
/** The height of the lines above the wall, so that the cards know how much is left for them. */
function useLines(on: unknown) {
  const ref = useRef<HTMLDivElement>(null),
    [h, set] = useState(0);
  useLayoutEffect(() => {
    const e = ref.current;
    if (e && e.offsetHeight !== h) set(e.offsetHeight);
  });
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const o = new (viewOf(e).ResizeObserver)(() => set(e.offsetHeight));
    o.observe(e);
    return () => o.disconnect();
  }, [on]);
  return [ref, h] as const;
}
const Dice = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M4 7.5 14 3l6.5 5.5-2 11L8 21 3 16z" fill="currentColor" />
    <g fill="var(--gold)">
      <circle cx="9" cy="9.4" r="1.7" />
      <circle cx="14.6" cy="13" r="1.7" />
      <circle cx="8.6" cy="15.6" r="1.7" />
    </g>
  </svg>
);
