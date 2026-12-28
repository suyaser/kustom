// The top of the Picks page. Nobody asked anything yet: the last ones standing, cut out of their paintings, and how many they are,
// carved around their heads. Somebody types a name: the same wall answers OPEN or GONE in letters you can read from the sofa.
import { small } from '../ui/dom';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx, rnd, type Side } from '../ui/kit';
import { Bake, dots, folds, paper, picture, specks, type G } from '../ui/paint';
import { cutFile, place } from '../ui/fighter';
import { Face } from '../ui/face';
import { sound } from '../sound/sound';
import { tick } from '../sound/hands';
import { useKept } from '../ui/kept';
import { day, LANES, LIVE, rounds, score, type Entry, type Lane, type Round } from '../data/facts';
import { MINE } from '../data/me';
import { listSay } from '../data/laps';
import {
  count,
  laneNow,
  narrow,
  ofTonight,
  own,
  results,
  spin,
  type Own,
  type Pick,
  type Pool,
} from '../data/pool';
import {
  Carved,
  cutout,
  lid,
  roof,
  scrap,
  stand,
  sun,
  useFont,
  useReady,
  WEARS,
  type Placed,
} from './tonight-press';
import { Burst, heard, useKnock } from './tonight-kit';
import { calm, Pasted, shout, useRestless, useStage } from './fighters-kit';

type P = [number, number];
export const hear = (...a: Parameters<typeof sound.play>) => {
  if (heard()) sound.play(...a);
};
const css = (o: Record<string, string | number>) => o as CSSProperties;

/* ------------------------------------------------------------------ the wall behind it */

type Ground = 'open' | 'gone' | 'none' | 'all';
const STOPS: Record<Ground, [number, string][]> = {
    all: [
      [0, '#ffe021'],
      [0.26, '#ffb51a'],
      [0.52, '#ff6a1c'],
      [0.8, '#f0222c'],
      [1, '#b8002a'],
    ],
    open: [
      [0, '#3ff0ff'],
      [0.3, '#19c8ff'],
      [0.55, '#1673ff'],
      [0.8, '#1b3fe0'],
      [1, '#1b1fae'],
    ],
    gone: [
      [0, '#f3eddd'],
      [0.4, '#d2cbbb'],
      [0.75, '#948d80'],
      [1, '#4c4741'],
    ],
    none: [
      [0, '#ffe021'],
      [0.3, '#ffc018'],
      [0.6, '#ff9a1c'],
      [1, '#f2601c'],
    ],
  },
  RAY: Record<Ground, string> = {
    all: 'rgba(232,24,36,.4)',
    open: 'rgba(16,40,220,.42)',
    gone: 'rgba(13,11,12,.13)',
    none: 'rgba(236,60,20,.34)',
  },
  DOT: Record<Ground, string> = { all: '#7a0020', open: '#0a0f86', gone: '#0d0b0c', none: '#8a1a00' };
function ground(g: G, w: number, h: number, k: Ground, x: number, y: number) {
  const sheet = (c: Ground) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    STOPS[c].forEach(([a, b]) => l.addColorStop(a, b));
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
    sun(g, x, y, Math.hypot(w, h), 22, RAY[c]);
    dots(g, 0, 0, w, h, Math.max(6, Math.min(w, h * 1.4) / 86), DOT[c], 0.5, 1.25);
  };
  // everybody is open: both corners can pick whoever they want, so both hang here, glued together in the middle
  if (k === 'all') {
    sheet('open');
    const q = rnd(61),
      n = 16,
      lean = Math.min(w * 0.05, 60),
      edge = (o: number) =>
        Array.from(
          { length: n + 1 },
          (_, i): P => [x + lean - (2 * lean * i) / n + o + (q() - 0.5) * 9, (h * i) / n],
        ),
      side = (l: P[]) => {
        g.beginPath();
        l.forEach(([a, b]) => g.lineTo(a, b));
        g.lineTo(w + 9, h + 9);
        g.lineTo(w + 9, -9);
        g.closePath();
      };
    g.save();
    g.shadowColor = 'rgba(10,8,30,.55)';
    g.shadowBlur = 16;
    g.shadowOffsetX = -5;
    g.fillStyle = '#fffdf6';
    side(edge(-7));
    g.fill();
    g.restore();
    g.save();
    side(edge(2));
    g.clip();
    sheet('all');
    g.restore();
  } else sheet(k);
  paper(g, w, h);
  specks(g, w, h, 0.3);
  folds(g, w, h, 0.4);
}

/** The kit's `place` without its rules for the edges of a poster: head and shoulders are cut out anyway. */
const put = (key: string, side: Side, [x, y]: P, r: number): Placed | null => {
  const p = place(key, side, -1e6, 0, [x - 1e5, y], r, -1e6, 1e6);
  return p && { ...p, x: p.x + 1e5 };
};
/** The lower edge of letters that end above all these heads. Never steeper than a letter can follow. */
function dip(tops: ((x: number) => number)[], w: number, gap: number, low: number, high: number) {
  const n = 180,
    a = new Float32Array(n + 1).fill(low);
  for (const f of tops) for (let i = 0; i <= n; i++) a[i] = Math.min(a[i]!, f((i / n) * w));
  const most = (0.62 * w) / n;
  for (let i = 1; i <= n; i++) a[i] = Math.min(a[i]!, a[i - 1]! + most);
  for (let i = n - 1; i >= 0; i--) a[i] = Math.min(a[i]!, a[i + 1]! + most);
  const soft = (b: Float32Array, r: number) =>
      b.map((_, i) => {
        let t = 0,
          u = 0;
        for (let j = -r; j <= r; j++) {
          const q = r + 1 - Math.abs(j);
          t += b[Math.min(n, Math.max(0, i + j))]! * q;
          u += q;
        }
        return t / u;
      }),
    s = soft(soft(a, 5), 4),
    e = s.map((v, i) => Math.max(high, Math.min(v, a[i]! + gap) - gap));
  return (x: number) => {
    const t = Math.min(n - 1e-4, Math.max(0, (x / w) * n)),
      i = Math.floor(t);
    return e[i]! + (e[i + 1]! - e[i]!) * (t - i);
  };
}
/** The point of a sword that would hang loose next to the head: from here to there, in degrees, the scissors go closer. */
const BITE: Record<string, [number, number, number]> = { MasterYi: [40, 100, 0.68] };
/** Head and shoulders, cut out by hand: an arch of short straight cuts, open below. */
const arch = ([x, y]: P, r: number, seed: number, side: Side, champ: string, wide = 2.35, up = 2.6): P[] => {
  const q = rnd(seed),
    n = 11,
    bite = BITE[champ];
  return [
    [x - r * wide * 1.08, y + r * 14],
    ...Array.from({ length: n }, (_, i): P => {
      const a = Math.PI * (1.07 - (1.14 * i) / (n - 1)),
        d = (side === 'blue' ? a : Math.PI - a) * 57.3,
        k = (0.94 + q() * 0.11) * (bite && d > bite[0] && d < bite[1] ? bite[2] : 1);
      return [x + Math.cos(a) * r * wide * k, y - Math.sin(a) * r * up * k];
    }),
    [x + r * wide * 1.08, y + r * 14],
  ];
};
/** Black and white, the way yesterday's paper prints somebody. */
function grey(g: G, draw: (g: G) => void) {
  const T = g.getTransform(),
    layer = () => {
      const c = document.createElement('canvas');
      c.width = g.canvas.width;
      c.height = g.canvas.height;
      const q = c.getContext('2d')!;
      q.setTransform(T);
      return [c, q] as const;
    },
    [a, qa] = layer(),
    [b, qb] = layer();
  draw(qa);
  qb.setTransform(1, 0, 0, 1, 0, 0);
  qb.drawImage(a, 0, 0);
  qb.globalCompositeOperation = 'saturation';
  qb.fillStyle = '#808080';
  qb.fillRect(0, 0, b.width, b.height);
  qb.globalCompositeOperation = 'destination-in';
  qb.drawImage(a, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(b, 0, 0);
  g.restore();
}
/** Somebody nobody has painted yet hangs there as a printed photograph. */
function Photo({ champ, x, y, s, gone }: { champ: string; x: number; y: number; s: number; gone?: boolean }) {
  return (
    <span
      className="pp-photo tn-crash"
      style={{
        animationDelay: '.1s',
        left: x - s / 2 - s * 0.04,
        top: y - s / 2 - s * 0.04,
        padding: s * 0.04,
      }}
    >
      <Face champ={champ} size={s} gone={gone} />
    </span>
  );
}

/* ------------------------------------------------------------------ the last ones standing */

/** One of every lane, others after every round and on every visit. Only whoever has a painting can be cut out. */
let visit = 0;
try {
  visit = (Number(localStorage.getItem('kustom.picks.visit')) || 0) + 1;
  localStorage.setItem('kustom.picks.visit', String(visit % 997));
} catch {
  /* only for now */
}
function standing(open: readonly Pick[], many: number, turn: number, full: boolean): Pick[] {
  const can = open.filter((x) => place(x.champ.key, 'blue', 100, 100, [50, 50], 10)),
    mine = full ? yours(can).slice(0, many * 2 + 2) : [],
    out: Pick[] =
      mine.length > many
        ? Array.from({ length: many }, (_, i) => mine[(turn * 2 + i) % mine.length]!)
        : [...mine];
  if (out.length === many) return out;
  const take = (l: Pick[], salt: number) => {
    const free = l.filter((x) => !out.includes(x));
    if (free.length) out.push(free[(turn * 7 + salt * 3) % free.length]!);
  };
  LANES.forEach((l, i) =>
    take(
      can.filter((x) => x.lanes[0] === l),
      i,
    ),
  );
  for (let i = 0; out.length < Math.min(many, can.length) && i < 20; i++) take(can, i + 5);
  // the best of three on a phone: whoever is the last of a lane comes first
  if (out.length > many) {
    const alone = (x: Pick) => open.filter((y) => y.lanes[0] === x.lanes[0]).length;
    const keep = [...out].sort((a, b) => alone(a) - alone(b)).slice(0, many);
    return out.filter((x) => keep.includes(x));
  }
  return out;
}
/** Of these the ones you played here, most rounds first. */
const yours = (l: readonly Pick[]): Pick[] =>
  own(MINE).flatMap((o) => l.find((x) => x.champ.key === o.champ.key) ?? []);
/** One place in the row: whoever stands there, and until the new one has landed, whoever stood there before. */
interface Slot {
  x: Pick;
  was: Pick | null;
  no: number;
}
function Lineup({
  p,
  w,
  h,
  tall,
  foot,
  down,
  onPick,
}: {
  p: Pool;
  w: number;
  h: number;
  tall: boolean;
  foot: number;
  down: number;
  onPick: (key: string) => void;
}) {
  const open = p.known && p.fearless ? p.open : p.picks,
    n = tall ? 3 : w > 1700 ? 7 : 5,
    [row, set] = useState<Slot[]>([]),
    all = !p.gone.length,
    first = useMemo(() => standing(open, n, visit + rounds.length, all), [open, n]);
  useEffect(() => set(first.map((x) => ({ x, was: null, no: 0 }))), [first]);
  const who = row.length === first.length ? row : first.map((x): Slot => ({ x, was: null, no: 0 })),
    rule = ruled(p),
    word = !p.known
      ? 'NO LIST NOW'
      : rule && p.open.length
        ? tall
          ? String(p.open.length)
          : `${p.open.length} YOU CAN PICK`
        : !p.fearless
          ? 'PICK ANYBODY'
          : !p.open.length
            ? 'NOBODY LEFT'
            : tall
              ? String(p.open.length)
              : all
                ? `ALL ${p.open.length} OPEN`
                : `${p.open.length} STILL STANDING`,
    under =
      !tall || !p.known || !p.open.length
        ? null
        : rule
          ? 'YOU CAN PICK'
          : !p.fearless
            ? null
            : all
              ? 'ALL ARE OPEN'
              : 'STILL STANDING';
  const start = useReady([...first.map((x) => cutFile(x.champ.key)), ...WEARS]),
    font = useFont(word + 'STILLSTANDINGYOUCANPICKALLAREOPEN'),
    [ok, go] = useState(false);
  useEffect(() => {
    if (start && font) go(true);
  }, [start, font]);
  const mid = (who.length - 1) / 2,
    base = tall ? Math.min(w * 0.105, h * 0.092) : Math.min((w / Math.max(1, who.length)) * 0.26, h * 0.115),
    fy = tall ? h * 0.6 : Math.min(h * 0.49, h - foot - base * 2.5),
    inset = tall ? 14 : 22,
    top = (tall ? 16 : 20) + down;
  const cutAs = (x: Pick, i: number) => {
    const d = Math.abs(i - mid),
      r = base * (1.2 - d * (tall ? 0.18 : 0.09)),
      at: P = [
        w * (0.5 + ((i - mid) / who.length) * (tall ? 0.98 : 0.96)),
        fy + base * (d % 2 ? -0.28 : 0.16),
      ],
      side: Side = i <= mid ? 'blue' : 'red';
    return { x, at, r, s: put(x.champ.key, side, at, r), crop: arch(at, r, 40 + i * 7, side, x.champ.key) };
  };
  const spots = useMemo(
      () => (ok && start ? who.map((o, i) => cutAs(o.x, i)) : []),
      [ok, start, who.map((o) => o.x.champ.key).join(), w, h, foot],
    ),
    edge = useMemo(
      () =>
        dip(
          spots.flatMap(({ x, s, crop }) => {
            if (!s) return [];
            const f = roof(x.champ.key, s),
              l = lid(crop);
            return [(q: number) => Math.max(f(q), l(q))];
          }),
          w,
          tall ? 8 : 12,
          h * (tall ? 0.44 : 0.46),
          top + h * (tall ? 0.16 : 0.14),
        ),
      [spots],
    );
  // the next one waits until its picture is here, then it is slammed over whoever stood there
  const turn = useRef(0),
    busy = useRef(false),
    swap = () => {
      const i = [2, 0, 3, 1, 4, 6, 5].filter((k) => k < who.length)[turn.current % who.length]!,
        old = who[i]?.x;
      turn.current += 1;
      if (!ok || busy.current || !old || scrollY > h * 0.6) return false;
      const free = open.filter(
          (x) => place(x.champ.key, 'blue', 100, 100, [50, 50], 10) && !who.some((o) => o.x === x),
        ),
        same = free.filter((x) => x.lanes[0] === old.lanes[0]),
        mine = all ? yours(free).slice(0, 12) : [],
        from = mine.length ? mine : same.length ? same : free.filter((x) => p.left[x.lanes[0]!] > 1),
        next = from[Math.floor(Math.random() * from.length)];
      if (!next || (!mine.length && !same.length && p.left[old.lanes[0]!] < 2)) return false;
      busy.current = true;
      void picture(cutFile(next.champ.key))
        .then(
          () => set(who.map((o, k) => (k === i ? { x: next, was: old, no: o.no + 1 } : { ...o, was: null }))),
          () => {},
        )
        .finally(() => {
          busy.current = false;
        });
      return true;
    };
  useRestless(5200, swap, [ok, row, w, h]);
  const knock = useKnock<HTMLDivElement>([word], 700, 1.3, ok),
    order = who.map((_, i) => i).sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid)),
    sh = tall ? 34 : 42,
    sw = (w / Math.max(1, who.length)) * (tall ? 0.76 : 0.82);
  const figure = (q: ReturnType<typeof cutAs>, key: string, z: number, no: number, old = false) => {
    const { x, at, r, s, crop } = q,
      m = 60,
      x0 = at[0] - r * 2.8 - m,
      y0 = Math.max(-20, at[1] - r * 2.8 - m),
      W = r * 5.6 + m * 2,
      H = h - y0;
    return (
      s && (
        <Bake
          key={key}
          className={old ? undefined : 'tn-crash'}
          w={W}
          h={H}
          need={[cutFile(x.champ.key)]}
          on={[s.x, s.y, s.w]}
          style={css({
            left: x0,
            top: y0,
            transformOrigin: `${at[0] - x0}px ${at[1] - y0}px`,
            animationDelay: no ? '0s' : `${0.42 + z * 0.07}s`,
          })}
          draw={(g) =>
            cutout(
              g,
              x.champ.key,
              { ...s, x: s.x - x0, y: s.y - y0 },
              { crop: crop.map(([a, b]): P => [a - x0, b - y0]), lift: tall ? 8 : 14 },
            )
          }
        />
      )
    );
  };
  return (
    <div ref={knock} className="pp-fill">
      {ok && spots.length === who.length && (
        <>
          <Carved
            key={word}
            text={word}
            w={w - inset * 2}
            h={h}
            top={() => top}
            bottom={(x) => edge(x + inset)}
            on={[spots]}
            className="pp-word"
          />
          {order.map((i, z) => {
            const o = who[i]!;
            return (
              <div
                key={i}
                onAnimationEnd={() =>
                  o.was && set((l) => l.map((y, k) => (k === i ? { ...y, was: null } : y)))
                }
              >
                {o.was && figure(cutAs(o.was, i), 'was' + o.was.champ.key, z, 0, true)}
                {figure(spots[i]!, o.x.champ.key + o.no, z, o.no)}
              </div>
            );
          })}
          {spots.map(({ x, at }, i) => (
            <button
              key={i}
              type="button"
              className="pp-tag"
              style={css({
                left: at[0] - sw / 2,
                top: h - foot - sh - (tall ? (under ? 62 : 12) : 16) - (i % 2 ? 9 : 0),
                width: sw,
                height: Math.max(44, sh),
                rotate: `${[-1.6, 1.1, -0.7, 1.4, -1.1, 0.9, -1.3][i]}deg`,
              })}
              onClick={() => onPick(x.champ.key)}
              aria-label={`${x.champ.name}${x.lanes[0] ? ', ' + x.lanes[0] : ''}. More about it`}
            >
              <Pasted
                key={x.champ.key}
                className="tn-paste"
                style={css({ '--d': who[i]!.no ? '.2s' : `${0.85 + i * 0.07}s` })}
                x={0}
                y={0}
                w={sw}
                h={sh}
                seed={70 + i}
                fill={0.62}
              >
                {shout(x.champ.name)}
              </Pasted>
            </button>
          ))}
          {under && (
            <Pasted
              className="tn-paste"
              style={css({ '--d': '.7s' })}
              x={-6}
              y={h - foot - 48}
              w={w + 12}
              h={48}
              tone="gold"
              seed={31}
              fill={0.66}
            >
              {under}
            </Pasted>
          )}
          {!tall && <Burst x={w / 2} y={h * 0.4} d={0.72} n={16} far={w * 0.22} seed={4} />}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one name, one answer */

export interface Told {
  word: string;
  ground: Ground;
  ink: string;
  short: string;
  lines: ReactNode[] /** who is best with it, for where there is no list of them */;
  best: ReactNode;
  open: boolean;
}
/** "9 won, 4 lost", and for a single round "one round, won". */
export const saidOf = (o: Own) => (o.games === 1 ? `one round, ${o.won ? 'won' : 'lost'}` : results(o));
const inRound = (r: Round) =>
  ofTonight(r) ? `tonight in round ${r.inNight}` : `on ${day(r.date)}, round ${r.inNight}`;
const took = (by: Entry[], name: string) =>
  by.length > 1 ? `${by.map((e) => e.name).join(' and ')} both took ${name}` : `${by[0]!.name} took ${name}`;
/** Everybody who played it here, the best first. */
function masters(key: string) {
  const m = new Map<string, { name: string; won: number; lost: number }>();
  for (const r of rounds)
    for (const e of r.all)
      if (e.champ.key === key) {
        const x = m.get(e.player) ?? { name: e.name, won: 0, lost: 0 };
        if (e.won) x.won += 1;
        else x.lost += 1;
        m.set(e.player, x);
      }
  return [...m.values()].sort((a, b) => b.won - b.lost - (a.won - a.lost) || b.won - a.won);
}
export function tell(x: Pick, p: Pool): Told {
  const c = x.champ.name,
    mine = own(MINE).find((o) => o.champ.key === x.champ.key),
    all = masters(x.champ.key),
    top = all[0],
    you = mine ? (
      <>
        You and {c}: {saidOf(mine)}.
      </>
    ) : MINE ? (
      <>You never played {c} here.</>
    ) : null;
  const best = !all.length ? (
      <>Nobody here ever dared to play {c}.</>
    ) : top && top.won > 1 && top.name !== mine?.last.name ? (
      <>
        Best with it here: <b>{top.name}</b>, {top.won} won, {top.lost} lost.
      </>
    ) : null,
    lines = (first: ReactNode) => [first, you].filter(Boolean);
  const r = x.gone?.round ?? null,
    by = x.gone?.by ?? [],
    who =
      r && by.length ? (
        <>
          <b>{took(by, c)}</b> {inRound(r)}, and {by[0]!.won ? 'won' : 'lost'}. {score(by[0]!)}.{' '}
          <a href={`#nights/${r.night}`}>{ofTonight(r) ? 'See tonight' : 'See that night'}</a>
        </>
      ) : (
        <>Somebody took it. That round is not in our list.</>
      );
  const later = r ? rounds.filter((y) => y.no > r.no && y.all.some((e) => e.champ.key === x.champ.key)) : [],
    end = later[later.length - 1],
    again = end ? (
      <>
        Played {later.length === 1 ? 'once more' : `${later.length} more times`} since, last by{' '}
        {end.all.find((e) => e.champ.key === x.champ.key)!.name}
        {ofTonight(end) ? ' tonight' : ` on ${day(end.date)}`}.
      </>
    ) : (
      <>{p.words.short}</>
    ),
    then =
      mine || again ? (
        <>
          {mine && (
            <>
              You and {c}: {saidOf(mine)}.{' '}
            </>
          )}
          {again}
        </>
      ) : null;
  if (!p.known)
    return {
      best,
      word: 'NOT SURE',
      ground: 'none',
      ink: '#0d0b0c',
      short: `${c}: nobody knows`,
      open: false,
      lines: lines(<>The list could not be read just now, so ask the host about {c}.</>),
    };
  if (!x.open)
    return {
      best: null,
      word: 'GONE',
      ground: 'gone',
      ink: '#e4002e',
      short: `${c} is gone`,
      open: false,
      lines: [who, then].filter(Boolean),
    };
  if (x.barred)
    return {
      best,
      word: 'NOT NOW',
      ground: 'gone',
      ink: '#e4002e',
      short: `${c} is not allowed now`,
      open: false,
      lines: lines(
        <>
          This round has a rule: <b>{p.rule}</b>. After it {c} is open.
        </>,
      ),
    };
  return {
    best,
    word: 'OPEN',
    ground: 'open',
    ink: '#0d0b0c',
    short: `${c} is open`,
    open: true,
    lines: lines(
      x.only ? (
        <>
          Open, but this round only for the <b>{x.only} corner</b>. {p.rule}.
        </>
      ) : !p.fearless ? (
        <>Everything is open now, {c} too.</>
      ) : (
        <>
          Yes, you can play {c}.{p.gone.length ? ` Nobody has taken it ${p.words.when}.` : ''}
        </>
      ),
    ),
  };
}
/** The word is the answer, so nothing may cover it: the scissors go straight along under it, through raised arms and swords. Only the head stands up. */
const under = ([x, y]: P, r: number, w: number, h: number, line: number): P[] => {
  const q = rnd(Math.round(x + y)),
    j = (n: number) => (q() - 0.5) * n,
    up = Math.min(line, y - r * 2.1);
  return [
    [-140, h + 140],
    [-140, line + 26 + j(20)],
    [w * 0.16, line + 8 + j(16)],
    [x - r * 2.5, line + 12 + j(12)],
    [x - r * 1.5, up + r * 0.35],
    [x - r * 0.6, up],
    [x + r * 0.7, up + j(8)],
    [x + r * 1.55, up + r * 0.4],
    [x + r * 2.6, line + 8 + j(12)],
    [w * 0.86, line + 14 + j(16)],
    [w + 140, line + 24 + j(20)],
    [w + 140, h + 140],
  ];
};
function Answer({
  x,
  told,
  w,
  h,
  tall,
  foot,
  down = 0,
}: {
  x: Pick;
  told: Told;
  w: number;
  h: number;
  tall: boolean;
  foot: number;
  down?: number;
}) {
  const champ = x.champ.key,
    file = cutFile(champ),
    can = !!place(champ, 'blue', 10, 10, [5, 5], 3),
    here = useReady(can ? [file, ...WEARS] : WEARS),
    font = useFont('OPENGONT SURW'),
    ok = here && font,
    top = (tall ? 14 : 20) + down,
    inset = tall ? 12 : 24,
    high = h * (tall ? 0.24 : 0.23),
    line = top + high + (tall ? 8 : 12);
  const spot = useMemo(() => {
    if (!ok || !can) return null;
    const r = tall ? Math.min(w * 0.2, h * 0.135) : Math.min(h * 0.135, w * 0.085),
      at: P = [w * 0.5, Math.max(line + r * 1.35, h * (tall ? 0.56 : 0.47))],
      p = stand(champ, 'blue', w, h, at, r, h);
    return p && { at, r, p, crop: under(at, r, w, h, line) };
  }, [ok, champ, w, h]);
  const edge = useMemo(() => {
      if (!spot) return () => h * (tall ? 0.34 : 0.4);
      const f = roof(champ, spot.p),
        l = lid(spot.crop);
      return dip([(q) => Math.max(f(q), l(q))], w, tall ? 7 : 12, h * (tall ? 0.5 : 0.62), top + high * 0.8);
    }, [spot]),
    knock = useKnock<HTMLDivElement>([champ], 330, 1.2, ok),
    s = tall ? w * 0.46 : Math.min(300, h * 0.42);
  return (
    <div ref={knock} className="pp-fill">
      {ok && (
        <>
          <Carved
            key={told.word + champ}
            text={told.word}
            w={w - inset * 2}
            h={h}
            ink={told.ink}
            top={() => top}
            bottom={(q) => edge(q + inset)}
            on={[spot]}
            className="pp-word"
          />
          {spot ? (
            (() => {
              const m = 44,
                a = 70,
                x0 = Math.max(spot.p.x - m, -a),
                y0 = Math.max(spot.p.y - m, -a),
                x1 = Math.min(spot.p.x + spot.p.w + m, w + a),
                y1 = Math.min(spot.p.y + spot.p.h + m, h + a),
                draw = (g: G) =>
                  cutout(
                    g,
                    champ,
                    { ...spot.p, x: spot.p.x - x0, y: spot.p.y - y0 },
                    { crop: spot.crop.map(([a, b]): P => [a - x0, b - y0]), lift: tall ? 8 : 14 },
                  );
              return (
                <Bake
                  key={champ + told.word}
                  className="tn-crash pp-man"
                  label={`${x.champ.name}, ${told.open ? 'open' : 'not open'}`}
                  w={x1 - x0}
                  h={y1 - y0}
                  need={[file]}
                  on={[spot, told.ground]}
                  style={{
                    left: x0,
                    top: y0,
                    transformOrigin: `${spot.at[0] - x0}px ${spot.at[1] - y0}px`,
                    animationDelay: '.1s',
                  }}
                  draw={(g) => (told.ground === 'gone' ? grey(g, draw) : draw(g))}
                />
              );
            })()
          ) : (
            <Photo
              key={champ}
              champ={champ}
              x={w / 2}
              y={tall ? h * 0.62 : h * 0.6 - foot * 0.2}
              s={s}
              gone={told.ground === 'gone'}
            />
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ give me one */

/** The names run past, slower and slower, and one of them stays. */
function Reel({
  list,
  end,
  w,
  h,
  foot,
  tall,
  onEnd,
}: {
  list: Pick[];
  end: Pick;
  w: number;
  h: number;
  foot: number;
  tall: boolean;
  onEnd: () => void;
}) {
  const [i, next] = useState(0),
    steps = 17,
    names = useRef(
      Array.from({ length: steps }, (_, k) =>
        k === steps - 1 ? end : list[Math.floor(Math.random() * list.length)]!,
      ),
    ).current,
    done = useRef(onEnd);
  done.current = onEnd;
  useEffect(() => {
    if (i < steps - 1) tick(steps - 1 - i);
    const t = setTimeout(
      () => {
        if (i >= steps - 1) done.current();
        else next(i + 1);
      },
      i >= steps - 1 ? 260 : 34 + i * i * 0.85,
    );
    return () => clearTimeout(t);
  }, [i]);
  const H = tall ? 92 : Math.min(190, h * 0.27),
    y = (h - foot - H) / 2;
  return (
    <div className="pp-reel" aria-hidden>
      <Pasted x={-8} y={y} w={w + 16} h={H} tone="gold" seed={12} fill={0.7}>
        {shout(names[i]!.champ.name)}
      </Pasted>
    </div>
  );
}

/* ------------------------------------------------------------------ the stage */

/** Sometimes the list only knows that somebody is gone. Then it was the first round since everything was opened in which somebody played it. */
export function filled(p: Pool): Pool {
  const known = p.gone.flatMap((x) => (x.gone!.round ? [x.gone!.round.no] : []));
  if (!known.length || known.length === p.gone.length) return p;
  const from = Math.min(...known);
  const m = new Map<Pick, Pick>(
      p.gone
        .filter((x) => !x.gone!.round)
        .flatMap((x) => {
          const r = rounds.find((y) => y.no >= from && y.all.some((e) => e.champ.key === x.champ.key));
          return r
            ? [
                [
                  x,
                  {
                    ...x,
                    gone: { ...x.gone!, round: r, by: r.all.filter((e) => e.champ.key === x.champ.key) },
                  },
                ] as const,
              ]
            : [];
        }),
    ),
    to = (x: Pick) => m.get(x) ?? x;
  return m.size
    ? {
        ...p,
        picks: p.picks.map(to),
        gone: p.gone
          .map(to)
          .sort(
            (a, b) =>
              (b.gone!.round?.no ?? 0) - (a.gone!.round?.no ?? 0) ||
              a.champ.name.localeCompare(b.champ.name, 'en'),
          ),
      }
    : p;
}
/** A rule of this round that really leaves somebody out ("Mages only"). A mirror match leaves nobody out. */
export const ruled = (p: Pool): string | null =>
  p.known && p.picks.some((x) => x.barred || x.only) ? p.rule : null;
/** Rounds since everything was opened, never fewer than those that hang further down on this page. */
export const since = (p: Pool) =>
  Math.max(p.rounds, new Set(p.gone.map((x) => x.gone!.round).filter(Boolean)).size);
const LEFT = (n: number) => Math.floor(n / 10),
  bare = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Names that begin with it, the ones the group plays most first: one letter is often enough. */
const likely = (l: Pick[], q: string): Pick[] => {
  const at = (x: Pick) => bare(x.champ.name).startsWith(bare(q));
  return [
    ...l
      .filter(at)
      .sort(
        (a, b) =>
          Number(bare(b.champ.name) === bare(q)) - Number(bare(a.champ.name) === bare(q)) ||
          played(b.champ.key) - played(a.champ.key),
      ),
    ...l.filter((x) => !at(x)),
  ];
};
/** What the count means, in plain words. The word fearless explains itself the first time it stands here. */
function Facts({ p }: { p: Pool }) {
  const n = p.open.length,
    more = LEFT(n),
    dry = LANES.filter((l) => p.left[l] < 2),
    low = LANES.reduce((x, y) => (p.left[y] < p.left[x] ? y : x));
  if (!p.known)
    return (
      <>
        <p className="pp-big">The list of champions could not be read just now.</p>
        <p>This page tries again by itself. Until then ask the host what is still open.</p>
      </>
    );
  if (!p.fearless)
    return (
      <>
        <p className="pp-big">Nothing is banned: all {p.picks.length} champions are open.</p>
        <p>
          The group plays Normal now. On Fearless nights a champion somebody picked is gone after that round,
          and this page shows who is left.
        </p>
      </>
    );
  const rule = ruled(p),
    out = p.picks.filter((x) => x.open).length;
  if (rule)
    return (
      <>
        <p className="pp-big">
          Only for this round: {rule}.{' '}
          {n > 1 ? `${n} are open and fit.` : n ? 'One is open and fits.' : 'Nobody who is open fits.'}
        </p>
        <p>
          {n < 10 ? 'A round needs ten, so ask the host. ' : ''}After this round{' '}
          {out === p.picks.length ? 'everything is' : `the ${out} that are left are`} open again for
          everybody.
        </p>
      </>
    );
  const thin =
    n > 9 && dry.length === 1
      ? ` ${dry[0]} runs out first: ${p.left[dry[0]!] || 'none'} left, a round needs two.`
      : '';
  // which fearless round it is, and the way to everything about it. A new list starts with everybody: say so gladly
  const [which, since] = listSay(p),
    lap = (
      <>
        {' '}
        {which === 'This list' ? which : <a href="#lanes/fearless">{which}</a>}
        {since}
      </>
    );
  if (!p.gone.length)
    return (
      <>
        <p className="pp-big">Nobody is gone yet. Pick who you want.</p>
        <p>
          {p.words.rule}
          {lap}
        </p>
      </>
    );
  return (
    <>
      <p className="pp-big">
        {!n
          ? 'Everybody is gone. A host has to start the list over.'
          : `${p.gone.length} ${p.gone.length === 1 ? 'is' : 'are'} gone. ${more > 1 ? `Fewest left: ${p.left[low]} for ${small(low)}.` : more === 1 ? 'The rest is enough for one more round.' : 'The rest is not enough for another round.'}`}
      </p>
      <p>
        {p.words.rule}
        {lap}
        {thin}
      </p>
    </>
  );
}
/** The list they play by and the site's own one, as long as nobody started it over there. That is for a host, who can. Whoever looks at the other one always finds back. */
function Other({ p }: { p: Pool }) {
  const o = p.other;
  if (!o || !p.known || (o.to === 'site' && !LIVE?.admin)) return null;
  const text =
    o.to === 'site'
      ? `The site’s own list was never started over, so it still counts ${o.when}: ${o.gone} gone.`
      : `You see the site’s own list, ${p.words.when}. The one you play by counts ${o.when}: ${o.gone || 'nobody'} gone.`;
  return (
    <p className="pp-other">
      {text}{' '}
      <button
        type="button"
        onClick={() => {
          sound.unlock();
          count(o.to);
        }}
      >
        Show that one
      </button>
    </p>
  );
}
export function Stage({
  p,
  ask,
  onAsk,
}: {
  p: Pool /** a champion somebody pressed further down, or that stands in the address */;
  ask: string | null;
  onAsk: (key: string | null) => void;
}) {
  const [pic, { w, h }] = useStage<HTMLDivElement>(),
    tall = w < 760,
    foot = tall ? 0 : Math.round(Math.max(206, Math.min(248, h * 0.27))),
    [q, type] = useKept('pp.q', ''),
    [at, move] = useKept('pp.at', 0),
    [run, setRun] = useState<Pick | null>(null),
    box = useRef<HTMLInputElement>(null);
  const found = useMemo(() => (q.trim() ? likely(narrow(p.picks, null, q), q) : []), [p, q]),
    hit = ask
      ? (p.picks.find((x) => x.champ.key === ask) ?? null)
      : (found[Math.min(at, found.length - 1)] ?? null),
    none = !!q.trim() && !found.length && !ask,
    told = useMemo(() => (hit ? tell(hit, p) : null), [hit, p]);
  // the picture follows a breath later, so typing never waits for it. The words are there at once
  const [seen, show] = useState<Pick | null>(hit);
  useEffect(() => {
    if (hit === seen) return;
    const t = setTimeout(() => show(hit), hit && q ? 130 : 0);
    return () => clearTimeout(t);
  }, [hit]);
  const now = seen && p.picks.find((x) => x.champ.key === seen.champ.key),
    nowTold = useMemo(() => (now ? tell(now, p) : null), [now, p]);
  useEffect(() => {
    if (now && nowTold) hear(nowTold.open ? 'yes' : 'no', { delay: 0.12 });
  }, [now?.champ.key]);
  const clear = () => {
      type('');
      move(0);
      onAsk(null);
    },
    choose = (key: string) => {
      sound.unlock();
      type('');
      move(0);
      onAsk(key);
    };
  // somebody just starts typing, wherever they are on the page: that is a question
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape' && (q || ask)) {
        clear();
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.key.length !== 1 ||
        !/[a-z0-9]/i.test(e.key) ||
        /INPUT|TEXTAREA|SELECT/.test(t.tagName) ||
        document.querySelector('[role=dialog]')
      )
        return;
      box.current?.focus({ preventScroll: true });
      scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [q, ask]);
  const lane = laneNow(),
    forLane = lane.sure ? lane.lane : null,
    pool = p.known ? p.open : p.picks,
    some = forLane && narrow(pool, forLane).length ? narrow(pool, forLane) : pool,
    give = () => {
      sound.unlock();
      const x = spin(some, MINE, hit?.champ.key ?? null);
      if (!x) return;
      box.current?.blur();
      type('');
      move(0);
      if (calm()) onAsk(x.champ.key);
      else {
        onAsk(null);
        setRun(x);
      }
    };
  const down = p.rule && !tall ? 44 : 0,
    ground0: Ground = run
      ? 'open'
      : nowTold
        ? nowTold.ground
        : !p.known
          ? 'none'
          : p.gone.length || ruled(p)
            ? 'open'
            : 'all',
    instead = told && !told.open && hit && p.known ? others(hit, p) : [];
  return (
    <section
      className={cx('pp-stage', told && 'pp-asked')}
      aria-label="Can I play it?"
      style={css({ '--foot': foot + 'px' })}
    >
      <div ref={pic} className="pp-pic">
        {w > 0 && (
          <>
            <Bake
              w={w}
              h={h}
              on={[ground0]}
              draw={(g) => ground(g, w, h, ground0, w * 0.5, h * (tall ? 0.56 : 0.43))}
            />
            {run ? (
              <Reel
                list={some}
                end={run}
                w={w}
                h={h}
                foot={foot}
                tall={tall}
                onEnd={() => {
                  setRun(null);
                  onAsk(run.champ.key);
                }}
              />
            ) : now && nowTold ? (
              <Answer
                key={now.champ.key + nowTold.word}
                x={now}
                told={nowTold}
                w={w}
                h={h}
                tall={tall}
                foot={foot}
                down={down}
              />
            ) : (
              <Lineup p={p} w={w} h={h} tall={tall} foot={foot} down={down} onPick={choose} />
            )}
            {down > 0 && (
              <Pasted
                className="pp-strip"
                x={-6}
                y={-1}
                w={w + 12}
                h={48}
                tone="gold"
                seed={9}
                fill={0.52}
              >{`THIS ROUND: ${p.rule!.toUpperCase()}`}</Pasted>
            )}
            {!tall && (
              <Bake
                className="pp-paper"
                w={w + 60}
                h={foot + 70}
                style={{ left: -30, top: h - foot - 24 }}
                on={[]}
                draw={(g) =>
                  scrap(g, w + 60, foot + 110, {
                    seed: 23,
                    tone: 'ink',
                    m: 20,
                    rough: 0.9,
                    fibre: 5,
                    lift: 16,
                  })
                }
              />
            )}
          </>
        )}
      </div>
      {found.length > 1 && !ask && (
        <ul className="pp-more" aria-label="All that fit">
          {found.slice(0, tall ? 6 : 9).map((x, i) => (
            <li key={x.champ.key}>
              <button
                type="button"
                aria-pressed={x === hit}
                aria-label={`${x.champ.name}, ${x.open && !x.barred ? 'open' : 'gone'}`}
                onClick={() => {
                  move(i);
                  box.current?.focus({ preventScroll: true });
                }}
              >
                <Face champ={x.champ.key} size={tall ? 46 : 52} gone={p.known && (!x.open || x.barred)} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="pp-find"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          box.current?.blur();
        }}
      >
        <label htmlFor="pp-q">Can I play</label>
        <span className={cx('pp-field', !!(q || ask) && 'has')}>
          <input
            ref={box}
            data-anywhere
            id="pp-q"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={ask ? (hit?.champ.name ?? '') : q}
            placeholder={tall ? 'Can I play…' : 'just type a name'}
            onFocus={(e) => {
              if (ask) e.target.select();
            }}
            onChange={(e) => {
              onAsk(null);
              move(0);
              type(e.target.value);
            }}
            onKeyDown={(e) => {
              if (found.length > 1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault();
                move((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
              }
            }}
          />
          {(q || ask) && (
            <button
              type="button"
              className="pp-x"
              onClick={() => {
                clear();
                box.current?.focus({ preventScroll: true });
              }}
            >
              Clear
            </button>
          )}
        </span>
        <button type="button" className="btn gold pp-give" onClick={give} disabled={!pool.length || !!run}>
          {forLane ? (
            tall ? (
              <span className="pp-two-lines">
                Give me one
                <br />
                for {forLane}
              </span>
            ) : (
              `Give me one for ${forLane}`
            )
          ) : hit ? (
            tall ? (
              'Another one'
            ) : (
              'Give me another one'
            )
          ) : (
            'Give me one'
          )}
        </button>
      </form>
      <div className="pp-say" aria-live="polite">
        {told && hit ? (
          <>
            <p className={cx('pp-big', told.open ? 'yes' : 'no')}>{told.short}.</p>
            {told.lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
            {told.best && <p>{told.best}</p>}
            {instead.length > 0 && (
              <div className="pp-instead">
                <span>Open instead{hit.lanes[0] ? ` in ${hit.lanes[0]}` : ''}:</span>
                {instead.map((x) => (
                  <button
                    key={x.champ.key}
                    type="button"
                    title={x.champ.name}
                    aria-label={`${x.champ.name}, open`}
                    onClick={() => choose(x.champ.key)}
                  >
                    <Face champ={x.champ.key} size={44} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : none ? (
          <>
            <p className="pp-big">No champion is called “{q.trim()}”.</p>
            <p>Try the first letters of the name. Short names work too: mf, tf, j4, gp.</p>
          </>
        ) : (
          <>
            <Facts p={p} />
            <div className="pp-last">
              {LIVE?.admin && p.known && (
                <a className="btn pp-host" href="/g/customs/mode">
                  {p.fearless ? 'Host: start a new list' : 'Host: change the mode'}
                </a>
              )}
              <Other p={p} />
            </div>
          </>
        )}
      </div>
      {p.rule && (
        <p className="pp-rule">
          <b>This round:</b> {p.rule}
        </p>
      )}
    </section>
  );
}
/** Open ones of the same lane: your own first, then those the group plays most. */
const often = new Map<string, number>();
for (const r of rounds) for (const e of r.all) often.set(e.champ.key, (often.get(e.champ.key) ?? 0) + 1);
export const played = (key: string) => often.get(key) ?? 0;
export function order(list: readonly Pick[]): Pick[] {
  const mine = new Map(own(MINE).map((o) => [o.champ.key, o])),
    n = (x: Pick) => mine.get(x.champ.key)?.games ?? 0;
  return [...list].sort(
    (a, b) =>
      n(b) - n(a) ||
      played(b.champ.key) - played(a.champ.key) ||
      a.champ.name.localeCompare(b.champ.name, 'en'),
  );
}
function others(x: Pick, p: Pool): Pick[] {
  const l = x.lanes[0] as Lane | undefined,
    main = l ? p.open.filter((y) => y.lanes[0] === l) : [],
    more = l ? p.open.filter((y) => y.lanes[0] !== l && y.lanes.includes(l)) : p.open;
  return [...order(main), ...order(more)].slice(0, 6);
}

/* ------------------------------------------------------------------ the same answer, wherever somebody pressed a face */

export function Closer({
  x,
  p,
  onClose,
  onPick,
}: {
  x: Pick;
  p: Pool;
  onClose: () => void;
  onPick: (key: string) => void;
}) {
  const [box, { w, h }] = useStage<HTMLDivElement>(),
    told = useMemo(() => tell(x, p), [x, p]),
    instead = !told.open && p.known ? others(x, p) : [],
    fans = useMemo(() => masters(x.champ.key), [x.champ.key]),
    ref = useRef<HTMLDivElement>(null),
    shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null,
      over = document.documentElement.style.overflow,
      key = (e: globalThis.KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          shut.current();
        }
        if (e.key === 'Tab') {
          const all = [...ref.current!.querySelectorAll<HTMLElement>('button,a')],
            i = all.indexOf(document.activeElement as HTMLElement);
          if (e.shiftKey ? i <= 0 : i === all.length - 1) {
            e.preventDefault();
            all[e.shiftKey ? all.length - 1 : 0]?.focus();
          }
        }
      };
    document.documentElement.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('.pp-shut')?.focus({ preventScroll: true });
    addEventListener('keydown', key, true);
    return () => {
      document.documentElement.style.overflow = over;
      removeEventListener('keydown', key, true);
      was?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    hear(told.open ? 'yes' : 'no', { delay: 0.12 });
  }, [x.champ.key]);
  return (
    <div
      className="pp-over"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className="pp-closer" role="dialog" aria-modal="true" aria-label={told.short}>
        <div ref={box} className="pp-frame">
          {w > 0 && (
            <>
              <Bake
                w={w}
                h={h}
                on={[told.ground]}
                draw={(g) => ground(g, w, h, told.ground, w / 2, h * 0.5)}
              />
              <Answer key={x.champ.key} x={x} told={told} w={w} h={h} tall foot={0} />
            </>
          )}
        </div>
        <div className="pp-say">
          <p className={cx('pp-big', told.open ? 'yes' : 'no')}>{told.short}.</p>
          {told.lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          {instead.length > 0 && (
            <div className="pp-instead">
              <span>Open instead{x.lanes[0] ? ` in ${x.lanes[0]}` : ''}:</span>
              {instead.map((y) => (
                <button
                  key={y.champ.key}
                  type="button"
                  title={y.champ.name}
                  aria-label={`${y.champ.name}, open`}
                  onClick={() => onPick(y.champ.key)}
                >
                  <Face champ={y.champ.key} size={48} />
                </button>
              ))}
            </div>
          )}
          {fans.length ? (
            <div className="pp-fans">
              <h3>Who plays it here</h3>
              <ul>
                {fans.slice(0, instead.length ? 3 : 5).map((f) => (
                  <li key={f.name}>
                    <a href={`#fighters/${encodeURIComponent(f.name)}`} onClick={onClose}>
                      {f.name}
                    </a>
                    <span>
                      {f.won} won, {f.lost} lost
                    </span>
                  </li>
                ))}
              </ul>
              {fans.length > (instead.length ? 3 : 5) && (
                <p>And {fans.length - (instead.length ? 3 : 5)} more.</p>
              )}
            </div>
          ) : (
            <p>{told.best}</p>
          )}
        </div>
        <button type="button" className="btn pp-shut" onClick={onClose}>
          Back to the list
        </button>
      </div>
    </div>
  );
}
