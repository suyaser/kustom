// The bell. First which corner won, then the belt, then the result: it stays, and everything somebody asks after a round is on
// it. Who won, what happened to the belt, what happened to you, who was the best, and which ten champions are gone now.
import { useMemo, useRef, useState } from 'react';
import { board, demo, LIVE, player, score, SETTLED, signed, type Entry } from '../data/facts';
import { usePool } from '../data/pool';
import { HOLDER, LOOSE, ME, NEW_HOLDER, PLAYING, seatOf, seats, type Night, type Seat } from '../night';
import { cx, Line, torn } from '../ui/kit';
import { Bake, sheet, trace } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { Strip } from '../ui/faceoff';
import { Face } from '../ui/face';
import { shout, useBeats, useHear, useMoment, Wall, type Size } from './bits';
import { once } from '../sound/evening';
import { Belt } from './belt';
import { FOOT, LowHalf, LowName, plan, TopHalf, TopName } from './stare';
import { marksOn } from './marks';
import { SHAPE, Still } from './still';
import { Star } from './draw';
import { Fit, Floor, painted, Paper, Photo, Plate, vars } from './pieces';
import { cap, isMe, LANED, moved, other, ROUND, th, word } from './say';
import { DomMark } from '../ui/dom';
import { isDom, movedSay, worthSay } from './dom-say';

const R = demo.round,
  WIN = R.winner,
  LOST = other(WIN),
  won = PLAYING && ME.side === WIN,
  same = HOLDER.id === NEW_HOLDER.id;
/** When the next picture comes by itself, in ms. A press brings it sooner, but never before the belt has landed. */
const TAPS = [3000, 8200],
  LANDED = 2950,
  kills = `${R.kills[WIN]} kills to ${R.kills[LOST]}, ${R.minutes} minutes.`;
/** The result was seen: turning the window over and back does not ring the bell a second time. */
const seen = globalThis as { __SAW?: string };
export function Over({ w, h }: Size) {
  const n = useMoment(),
    ref = useRef<HTMLDivElement>(null),
    had = useRef(!!LIVE && seen.__SAW === R.id).current,
    beat = useBeats(ref, TAPS),
    [skip, set] = useState(had ? 2 : 0),
    at = Math.max(beat, skip),
    since = useRef(performance.now()),
    was = useRef(at);
  if (was.current !== at) {
    was.current = at;
    since.current = performance.now();
  }
  if (at === 2) seen.__SAW = R.id;
  const next = () => {
    if (at === 1 && !same && performance.now() - since.current < LANDED) return;
    set(Math.min(2, at + 1));
  };
  return (
    <div ref={ref} className="cr-scene cm-scene cr-over">
      {at < 2 ? (
        <button
          type="button"
          className="fill cm-whole"
          onClick={next}
          aria-label={`${cap(WIN)} won. ${moved} Press for the result.`}
        >
          <Bell w={w} h={h} gone={at > 0} />
          {at === 1 && <Hands w={w} h={h} />}
        </button>
      ) : (
        <Result w={w} h={h} n={n} fresh={!had} />
      )}
    </div>
  );
}

/** Red won: five of them behind one word. */
function Bell({ w, h: H, gone }: Size & { gone: boolean }) {
  const h = H - FOOT(H) + 8,
    five = seats.filter((s) => s.side === WIN),
    mvp = five.find((s) => s.entry.mark === 'MVP') ?? five[0]!,
    order = [...five.filter((s) => s !== mvp).sort((a, b) => a.entry.k - b.entry.k), mvp],
    xs = [0.12, 0.88, 0.3, 0.7, 0.5],
    r = Math.min(w * 0.135, h * 0.1);
  useHear('in', () => {
    if (!gone) once(won && PLAYING ? 'win' : 'end', won && PLAYING ? 'win' : 'end', { delay: 0.1 });
  });
  return (
    <div className="cr-scene">
      <Bake
        w={w}
        h={h}
        className="cr-cut"
        need={five.map((s) => cutFile(s.champ))}
        on={[]}
        label={`The ${WIN} team: ${five.map((s) => s.name).join(', ')}`}
        draw={(g) => {
          sheet(g, WIN, w, h, { x: w / 2, y: h * 0.47, step: Math.max(8, w / 46), fold: 0, n: 30 });
          order.forEach((s, i) => {
            const lead = s === mvp,
              p = place(
                s.champ,
                xs[i]! > 0.5 ? 'red' : 'blue',
                w,
                h,
                [w * xs[i]!, h * (lead ? 0.45 : i < 2 ? 0.37 : 0.4)],
                r * (lead ? 1.12 : i < 2 ? 0.86 : 0.95),
                h * 0.74,
                h * 0.14,
              );
            if (p) stamp(g, s.champ, p);
          });
        }}
      />
      {order.map(
        (s, i) =>
          !painted(s.champ) && (
            <Photo
              key={s.id}
              champ={s.champ}
              x={w * xs[i]!}
              y={h * (s === mvp ? 0.45 : i < 2 ? 0.37 : 0.4)}
              size={r * 2.1}
              tilt={(i % 3) * 3 - 3}
            />
          ),
      )}
      <Strip
        side={WIN}
        name={`TEAM ${shout(WIN)}`}
        x={-10}
        y={h * 0.045}
        w={w + 20}
        h={h * 0.145}
        seed={51}
        tilt={-2}
        className="slam cr-d1"
      />
      <Strip
        side={WIN}
        tone="ink"
        name="WINS"
        x={-10}
        y={h * 0.665}
        w={w + 20}
        h={h * 0.3}
        seed={57}
        tilt={-2.4}
        className="slam cr-d2 cr-wins"
      />
      <Floor
        w={w}
        h={H}
        say={{
          big: [!PLAYING ? `Round ${ROUND} goes to ${WIN}.` : won ? 'You won.' : 'You lost this one.'],
          small: [kills],
        }}
      />
    </div>
  );
}

/** The belt leaves one strip and lands on the other one. Then whoever has it now takes the whole poster. */
function Hands({ w, h: H }: Size) {
  const h = H - FOOT(H) + 8,
    ref = useRef<HTMLDivElement>(null),
    opp = same ? seats.find((s) => s.lane === HOLDER.lane && s.side !== HOLDER.side)! : NEW_HOLDER,
    beat = useBeats(ref, [1150, 1830, 2150]),
    B = w * 0.94,
    small = 0.42,
    now = isMe(NEW_HOLDER.id),
    p = plan(w, h);
  useHear('in', () => {
    if (!same) once('gold', 'gold', { delay: 1.83 });
  });
  return (
    <div ref={ref} className="cr-scene cr-hands" data-beat={beat}>
      <div className="fill from-left">
        <TopHalf w={w} h={h} m={{ seat: HOLDER, champ: HOLDER.champ }} />
      </div>
      {beat > 0 && !same && <i className="cr-out" style={{ height: h * 0.6 }} />}
      <div className="fill from-right">
        <LowHalf w={w} h={h} full={H} m={{ seat: opp, champ: opp.champ }} />
      </div>
      <TopName w={w} h={h} side={HOLDER.side} name={HOLDER.name} className="slam cr-d1" />
      {!painted(HOLDER.champ) && <Photo champ={HOLDER.champ} x={p.top[0]} y={p.top[1]} size={p.r * 2.1} />}
      {!painted(opp.champ) && <Photo champ={opp.champ} x={p.low[0]} y={p.low[1]} size={p.r * 2.1} tilt={3} />}
      {(same || beat < 3) && <LowName w={w} h={h} side={opp.side} name={opp.name} className="slam cr-d2" />}
      {beat >= 3 && !same && <Champion w={w} h={h} seat={opp} />}
      {beat >= 2 && !same && <Star w={w} at={h * 0.78} />}
      <div
        className={cx('cr-prize', !same && beat > 0 && 'cr-fly', 'cr-prize-in')}
        style={vars({
          width: B,
          left: (w - B) / 2,
          bottom: H - h * 0.885,
          '--a': `translate(${w * 0.25}px, ${-h * 0.4}px) scale(${small}) rotate(-7deg)`,
          '--b': `translate(0px, ${-h * 0.2}px) scale(1.12) rotate(5deg)`,
        })}
      >
        <Belt
          w={B}
          shot={devicePixelRatio > 1.2 ? 'front' : 'small'}
          name={beat < 3 ? HOLDER.name : NEW_HOLDER.name}
          label={`The belt, ${NEW_HOLDER.name}`}
        />
      </div>
      <Floor
        w={w}
        h={H}
        say={
          same
            ? {
                big: [moved],
                small: LANED
                  ? [`${isMe(opp.id) ? 'You' : opp.name} played for it and lost.`]
                  : [`${cap(WIN)} won, so the belt stays.`],
              }
            : beat < 2
              ? {
                  big: ['And the belt?'],
                  small: [
                    LOOSE
                      ? `${isMe(HOLDER.id) ? 'You' : HOLDER.name} had it and sat this one out.`
                      : `${isMe(HOLDER.id) ? 'You' : HOLDER.name} brought it and lost.`,
                  ],
                }
              : {
                  big: [now ? 'It is yours.' : `${NEW_HOLDER.name} has it now.`],
                  small: LOOSE
                    ? ['It goes to the MVP of the round.']
                    : demo.belt.result === 'mvp'
                      ? [
                          'Nobody told the lanes, so the MVP of the round has it.',
                          'No lanes known, so it goes to the MVP.',
                        ]
                      : [`Taken from ${isMe(HOLDER.id) ? 'you' : HOLDER.name}.`],
                }
        }
      />
    </div>
  );
}
/** One person, the whole window, room for the belt. */
export function Champion({ w, h, seat, gold }: Size & { seat: Seat; gold?: boolean }) {
  const at: [number, number] = [w * 0.5, h * 0.27],
    H = h + 40;
  return (
    <div className="fill cr-takes">
      <Bake
        w={w}
        h={H}
        need={[cutFile(seat.champ)]}
        on={[seat.id, gold]}
        style={{ top: -10 }}
        label={seat.name}
        draw={(g) => {
          const d = g.getTransform().a,
            e = torn(-20, 16, w + 20, 10, 83, 1),
            c = torn(-20, 6, w + 20, 2, 84, 1.1);
          g.save();
          g.shadowColor = 'rgba(0,0,0,.55)';
          g.shadowBlur = 12 * d;
          g.fillStyle = '#fff';
          g.beginPath();
          trace(g, [...c, [w + 20, H], [-20, H]]);
          g.fill();
          g.restore();
          g.save();
          g.beginPath();
          trace(g, [...e, [w + 20, H], [-20, H]]);
          g.clip();
          sheet(g, seat.side, w, H, { x: at[0], y: at[1], step: Math.max(8, w / 46), fold: 0, n: 30 });
          const p = place(seat.champ, 'red', w, h, at, Math.min(w * 0.25, h * 0.16), h * 0.9);
          if (p) stamp(g, seat.champ, p);
          g.restore();
        }}
      />
      {!painted(seat.champ) && (
        <Photo champ={seat.champ} x={at[0]} y={at[1] + 10} size={Math.min(w * 0.5, h * 0.36)} />
      )}
      <Strip
        side={seat.side}
        name={shout(seat.name)}
        x={-10}
        y={h * 0.855}
        w={w + 20}
        h={h * 0.135}
        seed={88}
        tilt={-1.4}
        className="slam cr-d1"
      />
    </div>
  );
}

/** What the round did to you, in plain words: your rating, and your place on the Board. */
function yours(e: Entry): { rating: string[]; place: string[] } {
  const c = demo.board,
    a = c.before?.place,
    b = c.after?.place,
    all = board().length,
    p = player(e.player);
  const rating =
    e.change === null
      ? [`Rating ${e.after}, this round did not count.`, `Rating ${e.after}, not counted.`]
      : [`Rating ${e.after}, that is ${signed(e.change)}.`, `Rating ${e.after} (${signed(e.change)}).`];
  const up = b && a && b < a ? c.passed[0]?.name : null,
    to = SETTLED - p.games;
  return {
    rating,
    place: b
      ? up
        ? [
            `${th(b)} of ${all} on the Board. You passed ${up}.`,
            `${th(b)} on the Board, you passed ${up}.`,
            `${th(b)} on the Board, it was ${th(a!)}.`,
          ]
        : [
            `${th(b)} of ${all} on the Board${a && a !== b ? `, it was ${th(a)}` : ''}.`,
            `${th(b)} on the Board.`,
          ]
      : to > 0
        ? [
            `${cap(word(to))} more ${to === 1 ? 'round' : 'rounds'} until you are on the Board.`,
            `${cap(word(to))} more until you are on the Board.`,
          ]
        : [''],
  };
}
/** The result. It stays until the next lobby, or until somebody turns to the picks. */
function Result({ w, h, n, fresh }: Size & { n: Night; fresh: boolean }) {
  const pool = usePool(),
    ref = useRef<HTMLDivElement>(null),
    me = R.all.find((e) => isMe(e.player)) ?? null,
    mvp = R.mvp ?? R.best,
    ace = R.ace,
    gone = pool.fearless ? pool.fresh : [],
    till = 'until the list starts over',
    two = !!ace && ace.player !== mvp.player,
    news = useMemo(movedSay, []);
  // heights: every part gets its share of what the window has
  const gap = Math.max(5, h * 0.014),
    want = {
      head: 0.15,
      belt: me ? 0.17 : 0.215,
      dom: news.length * 0.05,
      own: me ? 0.215 : 0,
      best: me ? 0.145 : 0.2,
      gone: gone.length ? 0.115 : 0,
      go: 0.098,
    },
    sum = Object.values(want).reduce((a, b) => a + b, 0),
    parts = Object.values(want).filter(Boolean).length,
    unit = (h - gap * (parts - 0.4)) / sum,
    H = (k: keyof typeof want) =>
      Math.min(want[k] * unit, k === 'go' ? 66 : k === 'gone' ? 104 : k === 'dom' ? news.length * 32 : 210);
  let y = 0;
  const put = (k: keyof typeof want) => {
      const at = y;
      if (want[k]) y += H(k) + gap;
      return at;
    },
    yh = put('head'),
    yb = put('belt'),
    yd = put('dom'),
    yo = put('own'),
    yt = put('best'),
    yg = put('gone'),
    yy = Math.max(y, h - H('go') - gap);
  const go = () => {
      (ref.current?.ownerDocument.querySelector('.cr-bar [role=tab]') as HTMLElement | null)?.click();
    },
    d = (i: number) => vars({ '--d': (fresh ? i * 0.1 : 0) + 's' }),
    hh = H('head'),
    bh = H('belt'),
    th_ = H('best'),
    nh = H('dom') / Math.max(1, news.length),
    F = Math.min(H('gone') - 24, (w - 28 - 5 * (gone.length - 1)) / Math.max(5, gone.length), 60);
  return (
    <div ref={ref} className="fill cm-result">
      <Wall w={w} h={h} dim={0.74} fy={0.6} />
      <Paper y={yh - 14} w={w} h={hh + 14} tone={WIN} seed={44} foot className={fresh ? 'cm-up' : undefined}>
        <Line
          size={(hh * 0.42) / 0.74}
          min={62}
          max={112}
          className="cm-head"
          style={{ left: 14, right: 14, top: 14 + hh * 0.16 }}
        >{`${shout(WIN)} WON ROUND ${ROUND}`}</Line>
        <span style={{ position: 'absolute', left: 14, right: 14, top: 14 + hh * 0.66 }}>
          <Fit
            say={[me ? `${me.won ? 'You won' : 'You lost'}. ${kills}` : cap(kills), cap(kills)]}
            w={w - 28}
            size={Math.max(15, Math.min(20, hh * 0.2))}
            weight={800}
          />
        </span>
      </Paper>
      <Plate
        champ={NEW_HOLDER.champ}
        tone="gold"
        side="blue"
        name={NEW_HOLDER.name}
        note={[
          moved,
          ...(moved.startsWith(NEW_HOLDER.name + ' ') ? [cap(moved.slice(NEW_HOLDER.name.length + 1))] : []),
        ]}
        belt={NEW_HOLDER.name}
        w={w - 6}
        h={bh * 0.82}
        up={bh * 0.17}
        face={bh * 1.12}
        seed={5}
        you={isMe(NEW_HOLDER.id)}
        className={fresh ? 'cm-up' : undefined}
        style={{ left: 3, top: yb + bh * 0.17, ...d(1) }}
        label={moved}
      />
      {/* a lane has a new dominator: one quiet line under the belt, which stays the news of the round */}
      {news.map((x, i) => (
        <div
          key={x.lane}
          className={cx('cm-newdom', fresh && 'cm-up')}
          style={{ top: yd + i * nh, height: nh, ...d(1.6) }}
        >
          <DomMark size={Math.min(26, nh)} />
          <Fit
            say={[x.say]}
            w={w - 36 - Math.min(26, nh)}
            size={Math.max(15, Math.min(19, nh * 0.62))}
            weight={700}
          />
        </div>
      ))}
      {me && <Own w={w} h={H('own')} y={yo} n={n} e={me} style={d(2)} fresh={fresh} />}
      {[mvp, ...(two ? [ace!] : [])].map((e, i) => {
        const W = two ? w / 2 - 5 : w - 6,
          words = e === mvp ? ['MVP', 'best of the round'] : ['ACE', `best of ${LOST}`];
        return (
          <Plate
            key={e.player}
            champ={e.champ.key}
            tone={e.side}
            side={i ? 'red' : 'blue'}
            flip={i === 1}
            name={e.name}
            tag={words[0]}
            note={
              th_ > 60
                ? [`${words[0]} as ${e.champ.name}, ${score(e)}`, `${words[0]}, ${score(e)}`]
                : undefined
            }
            you={isMe(e.player)}
            dom={isDom(seatOf(e.player), true) ? e.lane! : undefined}
            w={W}
            h={th_ * 0.8}
            up={th_ * 0.18}
            seed={12 + i}
            className={fresh ? 'cm-up' : undefined}
            style={{ left: i ? w - W - 3 : 3, top: yt + th_ * 0.18, ...d(3 + i) }}
            label={`${words[0]}, ${words[1]}: ${e.name} as ${e.champ.name}, ${score(e)}`}
          />
        );
      })}
      {gone.length > 0 && (
        <div className={cx('cm-gone', fresh && 'cm-up')} style={{ top: yg, ...d(5) }}>
          <Fit
            say={
              pool.anew?.id === R.id
                ? [
                    `A new list began. These ${word(gone.length)} are gone:`,
                    `New list. These ${word(gone.length)} are gone:`,
                  ]
                : gone.length === 1
                  ? [`This one is gone ${till}:`, 'This one is gone now:']
                  : [
                      `These ${word(gone.length)} are gone ${till}:`,
                      `These ${word(gone.length)} are gone now:`,
                    ]
            }
            w={w - 28}
            size={15}
            weight={700}
          />
          <div style={{ gap: 5 }}>
            {gone.map((p) => (
              <Face key={p.champ.key} champ={p.champ.key} size={F} label={`${p.champ.name} is gone`} />
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        className={cx('cm-go', fresh && 'cm-up')}
        style={{ top: yy, height: H('go'), ...d(6) }}
        onClick={go}
      >
        <Fit
          say={[
            pool.fearless ? `What is open for the next one (${pool.open.length})` : 'Pick for the next one',
            pool.fearless ? 'What is open next' : 'Pick for the next one',
          ]}
          w={w - 96}
          size={19}
        />
        <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden>
          <path d="M2 2l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="3.4" />
        </svg>
      </button>
    </div>
  );
}
/** Your own poster with everything they threw at it, your score, your rating, your place. */
function Own({
  w,
  h,
  y,
  n,
  e,
  style,
  fresh,
}: Size & { y: number; n: Night; e: Entry; style: React.CSSProperties; fresh: boolean }) {
  const seat = seatOf(e.player),
    hits = n.hits[e.player] ?? 0,
    who = Object.entries(n.from[e.player] ?? {}).sort((a, b) => b[1] - a[1])[0],
    PH = h * 1.06,
    PW = PH * SHAPE,
    x = PW + 26,
    room = w - x - 14,
    line = Math.max(15, Math.min(20, h * 0.145)),
    t = yours(e),
    worth = useMemo(worthSay, []),
    tall = h > 104 + (worth ? line : 0) && hits > 0;
  return (
    <Paper x={0} y={y} w={w} h={h} seed={27} foot className={fresh ? 'cm-up' : undefined} style={style}>
      <div
        style={{
          position: 'absolute',
          left: 10,
          top: (h - PH) / 2,
          width: PW,
          height: PH,
          rotate: '-2.4deg',
        }}
      >
        <Still seat={seat} champ={e.champ.key} marks={marksOn(n, e.player)} hits={hits} w={PW} />
        {!painted(e.champ.key) && <Photo champ={e.champ.key} x={PW / 2} y={PH * 0.42} size={PW * 0.8} />}
      </div>
      <div className="cm-lines" style={{ left: x, right: 12, gap: Math.max(3, h * 0.035) }}>
        <Line
          size={Math.min(34, h * 0.25) / 0.74}
          min={55}
          max={108}
        >{`${score(e)} AS ${shout(e.champ.name)}`}</Line>
        <Fit say={t.rating} w={room} size={line + 1} />
        <Fit say={t.place} w={room} size={line} weight={600} />
        {worth && <Fit say={worth} w={room} size={line} weight={700} />}
        {tall && (
          <Fit
            say={[
              `${hits} hits on your face, most of them from ${seatOf(who![0]).name}.`,
              `${hits} hits, most from ${seatOf(who![0]).name}.`,
              `${hits} hits on your face.`,
            ]}
            w={room}
            size={line}
            weight={600}
          />
        )}
      </div>
    </Paper>
  );
}
