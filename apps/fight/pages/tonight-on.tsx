// The round is being played. For everybody who is not in it: who stands against whom, what it does with the belt, how long it has been
// going. And when somebody goes down: whom they throw at, with the same marks and the same count as in the small window.
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx, type Side } from '../ui/kit';
import { Bake, sheet, strip } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import {
  HOLDER,
  LOOSE,
  mostHit,
  PLAYING,
  seatOf,
  seats,
  useNight,
  type Night,
  type Seat,
  type Thrown,
} from '../night';
import { useLive } from '../live';
import { demo, LANES, rounds } from '../data/facts';
import { cutout, GOLD, INK, Scrap, scrap, setLine, stand, useFont, useReady } from './tonight-press';
import { WALL, WEAR } from './tonight-tex';
import { bigSheet, calm, css, Dom, useKnock, wall, type Box } from './tonight-kit';
import { Belt } from './tonight-belt';
import {
  allOf,
  lands,
  marksOn,
  paintShot,
  SHAPE,
  Shot,
  shotStyle,
  Thing,
  unpack,
  useBooth,
  type Mark,
} from './tonight-marks';
import { against, isMe, met, stake } from './tonight-words';
import { inward, isDom, theDom, titleSay } from '../corner/dom-say';

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}
const TILT = [-2.2, 1.6, 1.8, -1.4, 2.1, -1.7, 1.2, -2, 1.5, -1.2];
const five = (side: Side) =>
  seats.filter((s) => s.side === side).sort((a, b) => LANES.indexOf(a.lane) - LANES.indexOf(b.lane));
/** What a round takes here: half of them are over by then. */
const USUAL = (() => {
  const m = rounds
    .filter((r) => r.state !== 'voided')
    .map((r) => r.minutes)
    .sort((a, b) => a - b);
  return m[m.length >> 1] ?? 32;
})();
/** "14 minutes in. Most rounds here take about 32." */
function useClock(short?: boolean, tiny?: boolean) {
  const l = useLive(),
    n = useNight(),
    at = l?.startedAt ? Date.parse(l.startedAt) : l ? null : Date.now() - (performance.now() - n.since),
    [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);
  const m = at === null || Number.isNaN(at) ? null : Math.max(0, Math.floor((Date.now() - at) / 60000));
  return m === null
    ? `Rounds here take about ${USUAL} minutes.`
    : m > 75
      ? 'Still marked as on.'
      : m < 1 && tiny
        ? 'It just began.'
        : m > USUAL + 6
          ? `${m} minutes in. This one is long.`
          : `${m < 1 ? (short ? 'Just began.' : 'It just began.') : `${m} minute${m === 1 ? '' : 's'} in.`} Most ${short ? '' : 'rounds here '}take about ${USUAL}${m < 1 ? ' minutes' : ''}.`;
}

export function On({ w, h, tall, onCorner }: Box & { onCorner?: () => void }) {
  const n = useNight(),
    ev = n.log[0] ?? null,
    start = useRef(ev?.at ?? 0).current,
    lead = mostHit(n)[0]!,
    ok = useReady([WALL, WEAR]),
    shot = useBooth(seats.map((s) => s.champ)),
    font = useFont('ROUND BLUE RED CORNER HITS 0123456789');
  // whoever is hit hangs in the middle, and a quarter of a minute after the last throw what the round is about comes back
  const [quiet, still] = useState(0);
  useEffect(() => {
    if (!ev || ev.at === start) return;
    const t = setTimeout(() => still(ev.at), 15000);
    return () => clearTimeout(t);
  }, [ev?.at]);
  const live = !!ev && ev.at !== start && quiet !== ev.at;
  const spots = useMemo(() => {
    const m = new Map<string, Place>();
    (['blue', 'red'] as Side[]).forEach((side) =>
      five(side).forEach((s, i) => {
        const t = TILT[i + (side === 'red' ? 5 : 0)]!;
        if (tall) {
          const rh = Math.max(34, h * 0.06),
            W = (w - 22) / 2;
          m.set(s.id, {
            x: side === 'blue' ? 8 : 14 + W,
            y: h - (5 - i) * (rh + 5) - 6,
            w: W,
            h: rh,
            tilt: 0,
          });
          return;
        }
        const zw = w * 0.318,
          ph = Math.min(h * 0.316, (zw * 0.46) / SHAPE),
          pw = ph * SHAPE,
          gx = (zw - pw * 2) / 3,
          gy = (h - ph * 3) / 4,
          c = i % 2,
          r = Math.floor(i / 2),
          x = gx + c * (pw + gx) + (r % 2 ? 4 : -2);
        m.set(s.id, {
          x: side === 'blue' ? x : w - x - pw,
          y: gy + r * (ph + gy) + (c ? 5 : 0),
          w: pw,
          h: ph,
          tilt: t,
        });
      }),
    );
    return m;
  }, [w, h, tall]);
  const low = tall ? 5 * (Math.max(34, h * 0.06) + 5) + 16 : 0,
    foot = tall ? 50 : 64,
    room = h - low - foot,
    C: Place = tall
      ? { w: Math.min(w * 0.92, room * 0.98), h: room - 14, x: 0, y: 8, tilt: 0 }
      : { w: Math.min(w * 0.342, h * 0.7), h: h - foot - 22, x: 0, y: 12, tilt: -0.8 };
  C.x = (w - C.w) / 2;
  if (!ok || !font)
    return (
      <Bake className="tn-under" w={w} h={h} need={[WALL]} on={[]} draw={(g) => wall(g, w, h, 1.35, 0.04)} />
    );
  const crowd: Place = { x: w * 0.5 - 30, y: h + 40, w: 60, h: 60, tilt: 0 },
    from = live ? (spots.get(ev!.by) ?? crowd) : null,
    by = live ? seatOf(ev!.by) : null,
    inIt = live && spots.has(ev!.by),
    hits = (side: Side) => five(side).reduce((q, s) => q + (n.hits[s.id] ?? 0), 0);
  // who hit whom, in one line; two long names take two lines, never smaller letters than 16
  const times = !live ? '' : ev!.hits === 1 ? 'once' : ev!.hits === 2 ? 'twice' : `${ev!.hits} times`,
    news = !by
      ? ''
      : ev!.by === ev!.to
        ? `${isMe(by.id) ? 'You threw at yourself' : `${by.name}: my own fault`}, ${ev!.hits} hit${ev!.hits === 1 ? '' : 's'}`
        : `${isMe(by.id) ? 'You hit' : `${by.name}${!inIt ? ' in the stands hit' : tall ? ' hit' : ' went down and hit'}`} ${isMe(ev!.to) ? 'you' : seatOf(ev!.to).name} ${times}`;
  const fw = tall ? w - 24 : Math.min(760, w * 0.395),
    px = Math.max(
      16,
      Math.min(tall ? 17 : w < 1700 ? 21 : h < 960 ? 24 : 28, (fw - 40) / (news.length * 0.58)),
    ),
    two = news.length * 16 * 0.58 > fw - 40;
  return (
    <div className="tn-fill tn-on">
      <Bake
        className="tn-under"
        w={w}
        h={h}
        need={[WALL]}
        on={[]}
        draw={(g) => wall(g, w, h, tall ? 1.1 : 1.35, 0.04)}
      />
      {seats.map((s, i) => {
        const p = spots.get(s.id)!,
          throws = live && ev!.by === s.id,
          wait = live && ev!.to === s.id ? 700 : 0;
        return (
          <div
            key={s.id}
            className={cx('tn-spot', !tall ? 'tn-paste' : s.side === 'blue' ? 'tn-in-left' : 'tn-in-right')}
            style={css({
              left: p.x,
              top: p.y,
              width: p.w,
              height: p.h,
              rotate: p.tilt + 'deg',
              zIndex: throws ? 6 : 1,
              '--d': (i % 5) * 0.06 + (i > 4 ? 0.12 : 0) + 's',
            })}
          >
            {tall ? (
              <Name
                s={s}
                w={p.w}
                h={p.h}
                hits={n.hits[s.id] ?? 0}
                wait={wait}
                lead={lead.hits > 0 && lead.seat.id === s.id}
                seed={i}
              />
            ) : (
              <Small
                s={s}
                n={n}
                w={p.w}
                ok={shot}
                by={throws ? ev!.at : 0}
                wait={wait}
                lead={lead.hits > 0 && lead.seat.id === s.id}
              />
            )}
          </div>
        );
      })}
      {!tall &&
        (['blue', 'red'] as Side[]).map((side) => {
          const l = five(side),
            p = spots.get(l[4]!.id)!,
            a = spots.get(l[1]!.id)!;
          return (
            <div
              key={side}
              className="tn-spot tn-paste"
              style={css({
                left: a.x,
                top: p.y + 4,
                width: p.w,
                height: p.h,
                rotate: (side === 'blue' ? 2 : -2) + 'deg',
                '--d': '.5s',
              })}
            >
              <Total n={hits(side)} side={side} w={p.w} h={p.h} />
            </div>
          );
        })}
      {live ? (
        <Hit
          key="hit"
          n={n}
          ev={ev!}
          C={C}
          w={w}
          tall={tall}
          from={from!}
          ok={shot}
          most={lead.seat.id === ev!.to}
        />
      ) : (
        <Stake key="stake" C={C} tall={tall} />
      )}
      <div className="tn-on-foot" style={{ bottom: low, height: foot }}>
        {by ? (
          <Scrap
            key={ev!.at}
            className={from!.x < w / 2 ? 'tn-from-left' : 'tn-from-right'}
            tone="ink"
            seed={5}
            w={fw}
            h={two ? Math.max(foot - 12, 50) : foot - 12}
            tilt={tall ? 0 : -0.8}
          >
            <p className="tn-stake tn-wrap" style={{ fontSize: px, maxWidth: fw - 34 }}>
              {news}
            </p>
          </Scrap>
        ) : (
          <Scrap
            key="how"
            className="tn-pop"
            tone="ink"
            seed={6}
            w={fw}
            h={foot - 12}
            tilt={tall ? 0 : -0.6}
            style={css({ '--d': '1s' })}
          >
            <p className="tn-stake">
              {PLAYING ? 'You went down?' : tall ? 'Not playing?' : 'You sit this one out?'}{' '}
              <button type="button" onClick={onCorner}>
                Throw something
              </button>
            </p>
          </Scrap>
        )}
      </div>
    </div>
  );
}

/** What the two corners took so far. Before the first hit it only says which corner this is. */
function Total({ n, side, w, h }: { n: number; side: Side; w: number; h: number }) {
  const f = useFont('BLUE RED CORNER HITS 0123456789');
  return (
    <Bake
      w={w + 40}
      h={h + 40}
      need={[WEAR]}
      on={[n, f]}
      style={{ left: -20, top: -20 }}
      label={n ? `The ${side} corner took ${n} hits` : `The ${side} corner`}
      draw={(g) => {
        scrap(g, w + 40, h + 40, { seed: side === 'blue' ? 6 : 9, tone: side, m: 20 });
        const W = w + 40,
          H = h + 40,
          x = 20 + w * 0.08,
          k = w * 0.84;
        if (n) {
          bigSheet(g, W, H, String(n), { x, y: 20 + h * 0.12, w: k, cap: h * 0.46 });
          g.fillStyle = INK;
          setLine(g, n === 1 ? 'HIT' : 'HITS', x, 20 + h * 0.68, k, h * 0.18);
        } else {
          bigSheet(g, W, H, side.toUpperCase(), { x, y: 20 + h * 0.2, w: k, cap: h * 0.3 });
          g.fillStyle = INK;
          setLine(g, 'CORNER', x, 20 + h * 0.58, k, h * 0.17);
        }
      }}
    />
  );
}
/** The number on somebody's poster. */
const Badge = ({ n, lead, d }: { n: number; lead: boolean; d: number }) => {
  const f = useFont('0123456789');
  return (
    <Bake
      w={d}
      h={d}
      on={[n, lead, f]}
      draw={(g) => {
        g.fillStyle = lead ? GOLD : '#fffdf6';
        g.shadowColor = 'rgba(0,0,0,.5)';
        g.shadowBlur = 6;
        g.shadowOffsetY = 3;
        g.beginPath();
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * 6.283,
            q = d * (i % 2 ? 0.38 : 0.46);
          g.lineTo(d / 2 + Math.cos(a) * q, d / 2 + Math.sin(a) * q);
        }
        g.closePath();
        g.fill();
        g.shadowColor = 'transparent';
        g.fillStyle = INK;
        setLine(g, String(n), d * 0.2, d * 0.32, d * 0.6, d * 0.36, 0.7);
      }}
    />
  );
};
/** A number that waits until the thing has landed. */
function useLater(v: number, wait: number) {
  const [x, set] = useState(v);
  useEffect(() => {
    if (v === x) return;
    const t = setTimeout(() => set(v), wait);
    return () => clearTimeout(t);
  }, [v]);
  return x;
}

/** One of the ten on the wall, with everything that hit them. */
function Small({
  s,
  n,
  w,
  ok,
  by,
  wait,
  lead,
}: {
  s: Seat;
  n: Night;
  w: number;
  ok: boolean;
  by: number;
  wait: number;
  lead: boolean;
}) {
  const all = marksOn(n, s.id),
    hits = useLater(n.hits[s.id] ?? 0, wait),
    k = useLater(all.length, wait),
    ref = useRef<HTMLDivElement>(null),
    d = w * 0.42,
    Z = Math.max(36, Math.min(58, w * 0.28));
  useEffect(() => {
    if (by && !calm())
      ref.current?.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(6%) scale(.93) rotate(-3deg)', offset: 0.18 },
          { transform: 'scale(1.16) rotate(2deg)', offset: 0.4 },
          { transform: 'scale(1.16) rotate(2deg)', offset: 0.86 },
          { transform: 'none' },
        ],
        { duration: 1500, easing: 'ease-out' },
      );
  }, [by]);
  return (
    <div ref={ref} className="tn-fill">
      <Shot
        seat={s}
        marks={all.slice(0, k)}
        hits={hits}
        w={w}
        ok={ok}
        label={`${s.name}${isDom(s) ? `, ${theDom(s.lane)}` : ''}${hits ? `, hit ${hits} times` : ''}`}
      />
      {ok && isDom(s) && <Dom lane={s.lane} word size={Z} x={-Z * 0.14} y={(w / SHAPE) * 0.79 - Z * 0.86} />}
      {isMe(s.id) && (
        <span
          className="tn-you box"
          style={{ top: w * 0.035, left: w * 0.03, minWidth: w * 0.66, textAlign: 'center', rotate: '0deg' }}
        >
          You
        </span>
      )}
      {hits > 0 && (
        <div
          className="tn-spot"
          style={{ left: w - d * 0.8, top: -d * 0.22, width: d, height: d, rotate: '7deg' }}
        >
          <Badge n={hits} lead={lead} d={d} />
        </div>
      )}
    </div>
  );
}
/** On the phone one line for everybody: the face, a name that can be read, the hits. The two of a lane stand side by side. */
function Name({
  s,
  w,
  h,
  hits,
  wait,
  lead,
  seed,
}: {
  s: Seat;
  w: number;
  h: number;
  hits: number;
  wait: number;
  lead: boolean;
  seed: number;
}) {
  const x = useLater(hits, wait),
    me = isMe(s.id),
    f = useFont(s.name.toUpperCase() + 'YOU'),
    L = s.side === 'blue',
    file = cutFile(s.champ),
    here = useReady([file]),
    d = h * 1.12,
    belt = s.id === HOLDER.id,
    dom = isDom(s);
  return (
    <>
      <Bake
        w={w + 52}
        h={h + 48}
        need={[WEAR]}
        on={[f, here, x > 0]}
        style={{ left: -26, top: -24 }}
        label={`${s.name}${belt ? ', has the belt' : ''}${dom ? `, ${theDom(s.lane)}` : ''}${x ? `, hit ${x} times` : ''}`}
        draw={(g) => {
          strip(g, s.side, w + 52, h + 48, 20 + seed);
          const fw = h * 1.15,
            fx = L ? 26 : 26 + w - fw;
          g.save();
          g.beginPath();
          g.rect(fx, 25, fw, h - 2);
          g.clip();
          g.translate(fx, 25);
          sheet(g, s.side, fw, h, { n: 14, step: 5, fold: 0, wear: 0.2 });
          const p = stand(s.champ, s.side, fw, h, [fw * 0.5, h * 0.5], h * 0.36, h);
          if (p) cutout(g, s.champ, p, { lift: 3 });
          g.restore();
          g.fillStyle = INK;
          const pad = 8,
            take = x ? d * (L ? 1.12 : 0.78) : 0,
            x0 = L ? fx + fw + pad : 26 + pad + 8 + take,
            room = w - fw - pad * 2 - 14 - take;
          if (me) {
            g.fillStyle = '#e4002e';
            g.fillRect(x0 - 3, 24 + h * 0.16, h * 1.9, h * 0.68);
            g.fillStyle = '#fffdf6';
            setLine(g, 'YOU', x0 + h * 0.2, 24 + h * 0.31, h * 1.45, h * 0.38);
          } else
            setLine(
              g,
              s.name.toUpperCase(),
              x0,
              24 + h * 0.31,
              Math.min(room, Math.max(40, [...s.name].length * h * 0.4)),
              h * 0.38,
            );
        }}
      />
      {dom && <Dom lane={s.lane} size={18} x={L ? h * 1.15 + 4 : w - h * 1.15 - 22} y={-10} />}
      {x > 0 && (
        <div
          className="tn-spot"
          style={{ left: L ? w - d * 1.24 : -d * 0.1, top: -h * 0.07, width: d, height: d }}
        >
          <Badge n={x} lead={lead} d={d} />
        </div>
      )}
    </>
  );
}

const HALF: Record<Side, [number, string][]> = {
  blue: [
    [0, '#1d5dff'],
    [0.45, '#19a9ff'],
    [1, '#19e3ff'],
  ],
  red: [
    [0, '#ff3d1c'],
    [0.45, '#ff8a1c'],
    [1, '#ffd21a'],
  ],
};
/** What this round is about, on one sheet: the round, the clock, the two who fight for the belt and what each result does with it. */
function Stake({ C, tall }: { C: Place; tall: boolean }) {
  const o = LOOSE ? null : against(HOLDER.id),
    L = LOOSE ? null : HOLDER.side === 'blue' ? HOLDER : o,
    R = LOOSE ? null : HOLDER.side === 'red' ? HOLDER : o,
    tiny = tall && C.h < 320,
    clock = useClock(tall, tiny),
    top = `ROUND ${demo.round.inNight}`,
    two = [L, R].filter((s): s is Seat => !!s),
    here = useReady([...two.map((s) => cutFile(s.champ)), WEAR]),
    f = useFont(top + two.map((s) => s.name.toUpperCase()).join('')),
    { w, h } = C;
  const cap = h * 0.125,
    y1 = h * (tall ? 0.265 : 0.262),
    bh = h * (tall ? 0.36 : 0.4),
    bw = w * 0.9,
    bx = w * 0.05,
    lone = two.length === 1,
    gold = lone ? Math.min(w * 0.5, bh * 1.1) : Math.min(w * 0.5, bh * 0.92),
    nh = Math.max(26, h * 0.07),
    says = stake(),
    t = titleSay()?.say,
    long = (x: string) => x.length * (tall ? 8.1 : 8.8) > w * 0.86,
    more = t ? (t.find((x) => !long(x)) ?? t[t.length - 1]!) : o ? met(HOLDER.id, o.id, tall) : null,
    fits = !tall || (!tiny && !long(more ?? '')),
    dom = two.find((s) => isDom(s)),
    dz = Math.max(38, Math.min(58, bh * 0.2)),
    dx = dom ? inward(dom) * (lone ? bw - 16 : bw / 2 - 16) : 0; // whoever plays reads here what the round does to the title of their own lane. On the phone one line more is all there is room for
  if (!here || !f) return null;
  return (
    <div
      className="tn-spot tn-paste tn-sheet"
      style={css({
        left: C.x,
        top: C.y,
        width: w,
        height: h,
        rotate: C.tilt + 'deg',
        zIndex: 4,
        '--d': '.4s',
      })}
    >
      <Bake
        w={w + 60}
        h={h + 60}
        need={[WEAR]}
        on={[f, here, top]}
        style={{ left: -30, top: -30 }}
        label={`Round ${demo.round.inNight} is being played`}
        draw={(g) => {
          scrap(g, w + 60, h + 60, { seed: 4, tone: 'gold', m: 30, rough: 0.6, lift: 14 });
          g.save();
          g.translate(30, 30);
          bigSheet(g, w, h, top, { x: w * 0.05, y: h * 0.035, w: w * 0.9, cap });
          const half = (s: Seat | null, side: Side) => {
            const x = side === 'blue' ? bx : bx + bw / 2;
            g.save();
            g.beginPath();
            g.rect(x, y1, bw / 2, bh);
            g.clip();
            g.translate(x, y1);
            sheet(g, side, bw / 2, bh, {
              stops: HALF[side],
              x: bw / 4,
              y: bh * 0.4,
              n: 18,
              step: 6,
              fold: 0,
              wear: 0.25,
            });
            if (s) {
              const p = stand(
                s.champ,
                side,
                bw / 2,
                bh,
                [bw * (side === 'blue' ? 0.25 : 0.25), bh * 0.4],
                bh * 0.235,
                bh,
              );
              if (p) cutout(g, s.champ, p, { lift: 6 });
            }
            g.restore();
          };
          if (LOOSE) {
            g.save();
            g.beginPath();
            g.rect(bx, y1, bw, bh);
            g.clip();
            g.translate(bx, y1);
            sheet(g, 'red', bw, bh, { x: bw / 2, y: bh / 2, n: 26, step: 6, fold: 0, wear: 0.25 });
            g.restore();
          } else if (lone) {
            const s = two[0]!;
            g.save();
            g.beginPath();
            g.rect(bx, y1, bw, bh);
            g.clip();
            g.translate(bx, y1);
            sheet(g, s.side, bw, bh, {
              stops: HALF[s.side],
              x: bw * 0.3,
              y: bh * 0.42,
              n: 24,
              step: 6,
              fold: 0,
              wear: 0.25,
            });
            const at = s.side === 'blue' ? 0.3 : 0.7,
              p = stand(s.champ, s.side, bw, bh, [bw * at, bh * 0.4], bh * 0.24, bh);
            if (p) cutout(g, s.champ, p, { lift: 6 });
            g.restore();
          } else {
            half(L, 'blue');
            half(R, 'red');
          }
          g.fillStyle = INK;
          g.fillRect(bx, y1, bw, 4);
          g.fillRect(bx, y1 + bh - 4, bw, 4);
          if (two.length === 2) g.fillRect(w / 2 - 2, y1, 4, bh);
          two.forEach((s) => {
            const l = s.side === 'blue',
              x = l || lone ? bx : bx + bw / 2,
              W = lone ? bw : bw / 2;
            g.fillStyle = l ? '#19e3ff' : '#fff1b8';
            g.fillRect(x, y1 + bh - 2, W, nh);
            g.fillStyle = INK;
            setLine(g, s.name.toUpperCase(), x + 8, y1 + bh - 2 + nh * 0.2, W - 16, nh * 0.58);
          });
          g.restore();
        }}
      />
      <p className="tn-clock" style={{ top: h * (tall ? 0.175 : 0.172) }}>
        {clock}
      </p>
      <Belt
        r={demo.belt.before}
        w={LOOSE ? bh * 1.3 : gold}
        style={{
          left:
            (lone ? bx + bw * (two[0]!.side === 'blue' ? 0.7 : 0.3) : w / 2) - (LOOSE ? bh * 1.3 : gold) / 2,
          top: LOOSE ? y1 + bh / 2 - (bh * 1.3) / 5.2 : y1 + bh * (lone ? 0.52 : 0.72) - gold / 5.2,
        }}
      />
      {dom && (
        <Dom
          lane={dom.lane}
          word
          say
          size={dz}
          x={dom.side === 'red' ? bx + bw - dz - 4 - dx : bx + 4 + dx}
          y={y1 + bh + 3 - dz}
        />
      )}
      <p className="tn-what" style={{ top: y1 + bh + nh + h * 0.03 }}>
        {says}
        {more && fits && <span>{more}</span>}
      </p>
    </div>
  );
}

/** Whoever is being hit right now hangs in the middle, as big as the wall allows. */
function Hit({
  n,
  ev,
  C,
  w,
  tall,
  from,
  ok,
  most,
}: {
  n: Night;
  ev: Thrown;
  C: Place;
  w: number;
  tall: boolean;
  from: Place;
  ok: boolean;
  most: boolean;
}) {
  const s = seatOf(ev.to),
    total = n.hits[s.id] ?? ev.hits,
    before = Math.max(0, total - ev.hits),
    all = marksOn(n, s.id),
    W = Math.min(C.w, C.h * SHAPE),
    H = W / SHAPE,
    X = (w - W) / 2,
    Y = C.y + (C.h - H) / 2,
    [num, setNum] = useState(before),
    T0 = 560,
    STEP = 95,
    pic = useRef<HTMLCanvasElement>(null),
    kick = useRef<HTMLDivElement>(null);
  // what hung there when this throw began: the marks after that are the ones that fly now
  const mem = useRef({ id: '', at: 0, len: 0, same: false, fresh: [] as Mark[] }).current;
  if (mem.at !== ev.at) {
    mem.same = mem.id === s.id;
    const had = mem.same ? mem.len : Math.max(0, all.length - Math.min(12, ev.hits));
    mem.fresh = all.slice(had).slice(-12);
    mem.len = all.length;
    mem.id = s.id;
    mem.at = ev.at;
  }
  const { fresh, same } = mem,
    t0 = same ? 260 : T0,
    k = Math.max(1, fresh.length);
  useEffect(() => {
    const c = pic.current;
    if (!c || !ok) return;
    const after = document.createElement('canvas');
    if (calm()) {
      paintShot(c, s, all, total, W);
      setNum(total);
      return;
    }
    if (!same) paintShot(c, s, all.slice(0, all.length - fresh.length), before, W);
    setNum(before);
    const t: number[] = [];
    t.push(window.setTimeout(() => paintShot(after, s, all, total, W), Math.min(200, t0)));
    fresh.forEach((m, i) =>
      t.push(
        window.setTimeout(
          () => {
            if (after.width > 1) lands(c, after, m, W);
            setNum(before + Math.round(((i + 1) / k) * ev.hits));
            kick.current?.animate(
              [
                { transform: 'none' },
                { transform: `rotate(${i % 2 ? 0.9 : -0.9}deg) scale(.985)` },
                { transform: 'none' },
              ],
              { duration: 110 },
            );
          },
          t0 + 400 + i * STEP,
        ),
      ),
    );
    t.push(
      window.setTimeout(
        () => {
          allOf(c, after);
          setNum(total);
        },
        t0 + 420 + k * STEP,
      ),
    );
    return () => t.forEach(clearTimeout);
  }, [ev.at, ok, W]);
  const knock = useKnock<HTMLDivElement>([ev.at], same ? t0 + 400 : 230, 0.8, true),
    f = useFont('0123456789'),
    nw = tall ? W * 0.44 : W * 0.46,
    nh = nw * 0.72,
    size = tall ? 38 : 66;
  return (
    <div ref={knock} className="tn-fill" style={{ zIndex: 4, pointerEvents: 'none' }}>
      <div
        key={s.id}
        className="tn-spot tn-paste"
        style={css({ left: X, top: Y, width: W, height: H, rotate: '-1.2deg' })}
      >
        <div ref={kick} className="tn-fill">
          <canvas
            ref={pic}
            style={shotStyle(W)}
            role="img"
            aria-label={`${s.name}, hit ${total} times this round`}
          />
        </div>
      </div>
      {!calm() &&
        fresh.map((m, j) => {
          const q = unpack(m),
            x1 = X + q.x * W,
            y1 = Y + q.y * H,
            x0 = from.x + from.w / 2,
            y0 = from.y + from.h * 0.45;
          return (
            <span
              key={ev.at + 'f' + j}
              className="tn-fly"
              style={css({
                '--x0': x0 - size / 2 + 'px',
                '--y0': y0 - size / 2 + 'px',
                '--x1': x1 - size / 2 + 'px',
                '--y1': y1 - size / 2 + 'px',
                '--d': (t0 + j * STEP) / 1000 + 's',
              })}
            >
              <i
                style={css({
                  '--arc': -(60 + ((j * 37) % 90)) * (tall ? 0.6 : 1) + 'px',
                  '--d': (t0 + j * STEP) / 1000 + 's',
                })}
              >
                <Thing m={m} size={size} />
              </i>
            </span>
          );
        })}
      <div
        className="tn-spot"
        style={{
          left: X + W - nw * (tall ? 0.8 : 0.72),
          top: Y + H * 0.56,
          width: nw,
          height: nh,
          rotate: '4deg',
        }}
      >
        <Bake
          w={nw + 40}
          h={nh + 40}
          need={[WEAR]}
          on={[num, most, f]}
          style={{ left: -20, top: -20 }}
          label={`${num} hits`}
          draw={(g) => {
            scrap(g, nw + 40, nh + 40, { seed: 14, tone: most ? 'gold' : 'paper', m: 20, rough: 0.55 });
            bigSheet(g, nw + 40, nh + 40, String(num), {
              x: 20 + nw * 0.08,
              y: 20 + nh * 0.09,
              w: nw * 0.84,
              cap: nh * 0.55,
            });
            bigSheet(g, nw + 40, nh + 40, most ? 'MOST HIT' : num === 1 ? 'HIT' : 'HITS', {
              x: 20 + nw * 0.1,
              y: 20 + nh * 0.73,
              w: nw * 0.8,
              cap: nh * 0.16,
            });
          }}
        />
      </div>
    </div>
  );
}
