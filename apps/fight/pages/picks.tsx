// Picks: can I play it, and what is still open? First the search with one big answer, then what you are good at, then the five
// lanes side by side, who took what in which round, and what everybody else has left.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, tight } from '../ui/kit';
import { Bake, dots, paper, specks } from '../ui/paint';
import { cutFile, place } from '../ui/fighter';
import { Face } from '../ui/face';
import { Poster } from '../ui/poster';
import { sound } from '../sound/sound';
import { tick } from '../sound/hands';
import {
  day,
  entries,
  LANES,
  LIVE,
  nights,
  player,
  players,
  rounds,
  score,
  type Champ,
  type Entry,
  type Lane,
  type Round,
} from '../data/facts';
import { KNOWN, MINE } from '../data/me';
import { laneNow, ofTonight, own, results, spin, usePool, type Pick, type Pool } from '../data/pool';
import { ThatIsYou, WhoAreYou } from '../ui/who';
import { bust, cutout, scrap, setLine, sun, useFont, useReady, wear, WEARS } from './tonight-press';
import { WALL } from './tonight-tex';
import { bigSheet, Flyer, wall } from './tonight-kit';
import { calm, CREAM, INK as DARK, printed, shout, tear, useStage, type Look, type Pt } from './fighters-kit';
import { Closer, order, filled, played, ruled, saidOf, Stage } from './picks-stage';
import { going, useKept } from '../ui/kept';
import './picks.css';

type Show = (key: string) => void;
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`,
  painted = (key: string) => !!place(key, 'blue', 10, 10, [5, 5], 3);
const GOLD: Look = {
  side: 'red',
  stops: [
    [0, '#ffe021'],
    [0.45, '#ffc618'],
    [1, '#ffa81c'],
  ],
  ink: '#d06a00',
  dots: [0.5, 1.15],
  wear: 0.3,
};
const RED: Look = {
  side: 'red',
  stops: [
    [0, '#ffb01c'],
    [0.3, '#ff6a1c'],
    [0.7, '#f0222c'],
    [1, '#c4002c'],
  ],
  ink: '#8c0022',
  dots: [0.25, 1.5],
  wear: 0.3,
};

/* ------------------------------------------------------------------ paper */

/** One part of the page: printed paper from edge to edge, torn along the top, lying over the part before it. */
function Part({
  look,
  seed,
  label,
  className,
  children,
  over,
}: {
  look: Look;
  seed: number;
  label: string;
  className?: string;
  children: ReactNode /** its foot is torn too and hangs over what comes next */;
  over?: boolean;
}) {
  const [ref, { w, h }] = useStage<HTMLElement>(),
    up = 40,
    H = h + up + (over ? 36 : 0),
    top = (o: number, s: number): Pt[] =>
      tear(
        [
          [-14, 30 - o],
          [w * 0.31, 24 - o],
          [w * 0.68, 33 - o],
          [w + 14, 25 - o],
        ],
        s,
        0.8,
      ),
    end = (o: number, s: number): Pt[] =>
      over
        ? tear(
            [
              [w + 14, H - 24 + o],
              [w * 0.62, H - 32 + o],
              [w * 0.27, H - 22 + o],
              [-14, H - 30 + o],
            ],
            s,
            0.8,
          )
        : [
            [w + 14, H + 9],
            [-14, H + 9],
          ];
  return (
    <section ref={ref} className={cx('pp-part', over && 'over', className)} aria-label={label}>
      {w > 0 && (
        <Bake
          w={w}
          h={H}
          style={{ top: -up }}
          on={[seed, look]}
          draw={(g) =>
            printed(g, look.side, w, H, {
              shape: [...top(0, seed), ...end(0, seed + 9)],
              core: [...top(7, seed + 60), ...end(7, seed + 69)],
              stops: look.stops,
              dots: look.dots,
              ink: look.ink,
              wear: look.wear,
              step: w < 760 ? 7 : 11,
            })
          }
        />
      )}
      <div className="pp-part-in">{children}</div>
    </section>
  );
}
/** A line of wood type, printed once: grain, dents and all. */
function Title({
  children: t,
  w,
  cap,
  ink = '#0d0b0c',
}: {
  children: string;
  w: number;
  cap: number;
  ink?: string;
}) {
  const ok = useReady(WEARS),
    font = useFont(t);
  return (
    <h2 className="pp-h" aria-label={t[0] + t.slice(1).toLowerCase()} style={{ width: w, height: cap }}>
      {ok && font && (
        <Bake
          w={w}
          h={cap + 6}
          on={[t, ink]}
          draw={(g) => bigSheet(g, w, cap + 6, t, { x: 0, y: 2, w, cap, ink })}
        />
      )}
    </h2>
  );
}
/** Wood type as long as the words want to be, never longer than the page. */
const long = (t: string, cap: number, most: number) => Math.min(most, t.length * cap * 0.98);
/** Paper torn on all four sides, as high as what is on it. */
function Paper({
  children,
  seed,
  tone = 'paper',
  className,
  tilt = 0,
  rough = 0.42,
}: {
  children: ReactNode;
  seed: number;
  tone?: 'paper' | 'ink' | 'gold';
  className?: string;
  tilt?: number;
  rough?: number;
}) {
  const [ref, { w, h }] = useStage<HTMLDivElement>(),
    m = 20;
  return (
    <div
      ref={ref}
      className={cx('pp-sheet', tone, className)}
      style={{ rotate: tilt ? tilt + 'deg' : undefined }}
    >
      {w > 0 && (
        <Bake
          w={w + m * 2}
          h={h + m * 2}
          style={{ left: -m, top: -m }}
          on={[seed, tone]}
          draw={(g) => scrap(g, w + m * 2, h + m * 2, { seed, tone, m, rough, fibre: 4, lift: 10 })}
        />
      )}
      <div className="pp-sheet-in">{children}</div>
    </div>
  );
}
/** One champion in a row: the face, the name, and what there is to say. Pressing it tells everything. */
function Row({
  x,
  note,
  size = 44,
  on,
  show,
  gone,
}: {
  x: { champ: { key: string; name: string } };
  note?: ReactNode;
  size?: number;
  on?: boolean;
  show: Show;
  gone?: boolean;
}) {
  return (
    <button
      type="button"
      className={cx('pp-row', on && 'on', gone && 'out')}
      onClick={() => show(x.champ.key)}
    >
      <Face champ={x.champ.key} size={size} gone={gone} />
      <span>
        <b className={tight(x.champ.name)}>{x.champ.name}</b>
        {note && <i>{note}</i>}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ yours */

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
/** Who took it and when: "Jiro", "22 December" or "tonight". Or that it was yourself. */
const took2 = (x: Pick | undefined): [string, string] => {
  const g = x?.gone;
  if (!g?.round || !g.by.length) return ['Gone', 'nobody knows when'];
  return [
    g.by.some((e) => e.player === MINE) ? 'You did' : g.by.map((e) => e.name).join(' and '),
    ofTonight(g.round) ? 'tonight' : day(g.round.date),
  ];
};
const taker = (x: Pick | undefined) => took2(x).join(', ');
function Yours({ p, W, show }: { p: Pool; W: number; show: Show }) {
  const tall = W < 760,
    mine = own(MINE),
    by = useMemo(() => new Map(p.picks.map((x) => [x.champ.key, x])), [p]),
    limit = p.known && p.fearless,
    free = mine.filter((o) => {
      const x = by.get(o.champ.key);
      return !p.known || !x || (x.open && !x.barred);
    }),
    shut = limit ? mine.filter((o) => by.get(o.champ.key)?.gone) : [],
    lane = laneNow().lane,
    tw = Math.min(W, 1800) - (tall ? 36 : 96),
    size = tall ? 38 : 66,
    [every, all] = useKept('pp.every', false),
    [more, grow] = useKept('pp.more', false);
  if (!KNOWN) {
    const t = tall ? 'WHAT IS YOURS?' : 'WHICH OF YOURS ARE LEFT?';
    return (
      <Part look={CREAM} seed={11} label="Yours" className="pp-yours" over>
        <Title w={tw} cap={size}>
          {t}
        </Title>
        <WhoAreYou
          className="pp-who"
          head={null}
          text="Press your name, once. Then this page knows what you are good at and what of it is still open."
          first={tall ? 8 : W > 1700 ? 21 : 18}
        />
      </Part>
    );
  }
  const few = !tall && free.length > 0 && free.length < 3 && shut.length > 0,
    best = free.slice(0, tall ? 2 : few ? 2 : W > 1700 ? 6 : 4),
    rest = free.slice(best.length),
    room = tall ? 8 : 15,
    fresh = order(
      (p.known ? p.open : p.picks).filter(
        (x) =>
          !mine.some((o) => o.champ.key === x.champ.key) && (!lane || x.lanes.includes(lane) || !!p.rule),
      ),
    ).slice(0, tall ? 6 : 10),
    some = every ? shut : shut.slice(0, tall ? 6 : few ? 10 : 8);
  const rule = ruled(p),
    sum = plural(mine.length, 'champion');
  const head =
    rule && mine.length
      ? free.length
        ? `${free.length} OF YOURS ${free.length > 1 ? 'FIT' : 'FITS'}`
        : tall
          ? 'NONE OF YOURS'
          : 'NONE OF YOURS FITS'
      : !mine.length
        ? 'YOUR FIRST ROUND'
        : !free.length
          ? tall
            ? 'ALL GONE'
            : 'YOURS ARE ALL GONE'
          : !limit
            ? free.length > 1
              ? 'YOU KNOW THESE BEST'
              : 'YOU KNOW THIS ONE'
            : free.length === mine.length
              ? free.length > 1
                ? 'YOURS ARE ALL OPEN'
                : 'YOURS IS OPEN'
              : tall
                ? `${free.length} OF YOURS LEFT`
                : free.length === 1
                  ? 'ONE OF YOURS IS LEFT'
                  : `${free.length} OF YOURS ARE LEFT`;
  const line =
    rule && mine.length
      ? free.length
        ? `This round has a rule: ${rule}. You played ${sum} here, and ${free.length > 1 ? 'these are open and fit' : 'this one is open and fits'}.`
        : `This round has a rule: ${rule}. You played ${sum} here, and none of them is open and fits. These do:`
      : !mine.length
        ? 'You have not played a round here yet. These are open, and the group plays them most.'
        : !free.length
          ? `You played ${plural(mine.length, 'champion')} here, and every one of them is gone. These are open and new for you.`
          : limit && free.length < mine.length
            ? `You played ${plural(mine.length, 'champion')} here. ${free.length === 1 ? 'This one is still open.' : 'These are still open, the ones you play most first.'}`
            : limit
              ? `You played ${plural(mine.length, 'champion')} here, and ${mine.length === 1 ? 'it is' : 'every one of them is'} open.${mine.length > 1 ? ' The ones you play most come first.' : ''}`
              : `You played ${plural(mine.length, 'champion')} here${p.known ? '' : '. Which of them are open is not known just now'}.`;
  const lost = some.length > 0 && (
    <Paper seed={17} className="pp-lost" tilt={few ? 0.4 : 0}>
      <h3>Who took the others</h3>
      <ul className="pp-tiles">
        {some.map((o) => (
          <li key={o.champ.key}>
            <Row x={o} gone note={taker(by.get(o.champ.key))} show={show} />
          </li>
        ))}
      </ul>
      {shut.length > some.length && (
        <button type="button" className="pp-all" onClick={() => all(true)}>
          All {shut.length} of yours that are gone
        </button>
      )}
    </Paper>
  );
  return (
    <Part look={CREAM} seed={11} label="Yours" className="pp-yours" over>
      <Title w={tw} cap={size}>
        {head}
      </Title>
      <p className="pp-lead">{line}</p>
      <div className={cx('pp-mine', few && 'few')}>
        {best.length > 0 && (
          <div className="pp-best">
            {best.map((o, i) => (
              <Bill key={o.champ.key} champ={o.champ} note={cap(saidOf(o))} i={i} show={show} tall={tall} />
            ))}
          </div>
        )}
        {rest.length > 0 && (
          <ul className="pp-tiles">
            {(more || rest.length <= room + 2 ? rest : rest.slice(0, room)).map((o) => (
              <li key={o.champ.key}>
                <Row x={o} note={tall ? results(o) : cap(saidOf(o))} show={show} />
              </li>
            ))}
          </ul>
        )}
        {!more && rest.length > room + 2 && (
          <button type="button" className="btn pp-older" onClick={() => grow(true)}>
            All {free.length} of yours
          </button>
        )}
        {!free.length && (
          <ul className="pp-tiles">
            {fresh.map((x) => (
              <li key={x.champ.key}>
                <Row x={x} note={`${plural(played(x.champ.key), 'round')} here`} show={show} />
              </li>
            ))}
          </ul>
        )}
        {lost}
      </div>
      <ThatIsYou className="pp-you" />
    </Part>
  );
}
/** One champion as a small fight poster with what there is to say under it. Black and white: gone. */
function Bill({
  champ,
  who,
  note,
  i,
  show,
  tall,
  gone,
}: {
  champ: Champ;
  who?: string;
  note: string;
  i: number;
  show: Show;
  tall: boolean;
  gone?: boolean;
}) {
  return (
    <div className={cx('pp-bill', gone && 'out')}>
      <Poster
        side={i % 2 ? 'red' : 'blue'}
        champ={champ.key}
        name={shout(champ.name)}
        seed={11 + i * 5}
        strip={0.17}
        face={0.27}
        at={[0.5, 0.36]}
        tilt={[-1.1, 0.8, -0.6, 1.2, -0.9, 0.7][i]}
        onClick={() => show(champ.key)}
        label={`${champ.name}. ${who ? who + ', ' : ''}${note}`}
      >
        {!painted(champ.key) && <Face className="pp-inbill" champ={champ.key} size={tall ? 104 : 150} />}
      </Poster>
      <p className="pp-cap">
        {who && <b>{who}</b>}
        {note}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ five lanes, five cards */

const COOL: [number, string][] = [
    [0, '#19e3ff'],
    [0.3, '#19a6ff'],
    [0.64, '#1660ff'],
    [1, '#1519a8'],
  ],
  HOT: [number, string][] = [
    [0, '#ffd21a'],
    [0.28, '#ff9d17'],
    [0.62, '#ff4a1c'],
    [1, '#c8002b'],
  ],
  OLD: [number, string][] = [
    [0, '#e8e1d1'],
    [1, '#8c8579'],
  ];
/** The printed top of a card: the lane, how many are left, and one of them. With one or two left the paper burns. */
function CardTop({
  lane,
  n,
  champ,
  w,
  h,
  i,
}: {
  lane: Lane;
  n: number;
  champ: string | null;
  w: number;
  h: number;
  i: number;
}) {
  const files = champ && painted(champ) ? [cutFile(champ)] : [],
    ok = useReady([...files, ...WEARS]),
    font = useFont('0123456789' + lane.toUpperCase()),
    hot = n < 3,
    dead = !n;
  if (!ok || !font) return <div className="pp-top" style={{ height: h }} />;
  return (
    <div className="pp-top" style={{ height: h }}>
      <Bake
        w={w}
        h={h}
        need={files}
        on={[lane, n, champ]}
        label={`${lane}: ${n} open`}
        draw={(g) => {
          const l = g.createLinearGradient(0, 0, 0, h),
            shade = dead ? '#0d0b0c' : hot ? '#8c0022' : '#0a0f86';
          (dead ? OLD : hot ? HOT : COOL).forEach(([a, c]) => l.addColorStop(a, c));
          g.fillStyle = l;
          g.fillRect(0, 0, w, h);
          sun(
            g,
            w * 0.7,
            h * 0.55,
            w + h,
            18,
            dead ? 'rgba(13,11,12,.12)' : hot ? 'rgba(236,20,40,.42)' : 'rgba(16,40,220,.4)',
            i,
          );
          dots(g, 0, 0, w, h, Math.max(5, w / 40), shade, 0.5, 1.3);
          // the figure first, then the number over its shoulder: nobody has to guess whether that is a 1 or a 4
          const num = String(n),
            two = num.length > 1,
            at: [number, number] = [w * (two ? 0.81 : hot ? 0.7 : 0.74), h * (hot ? 0.6 : 0.62)],
            r = w * (hot ? 0.185 : 0.15);
          if (champ) {
            const s = place(champ, 'red', -1e6, 0, [at[0] - 1e5, at[1]], r, -1e6, 1e6);
            if (s)
              cutout(
                g,
                champ,
                { ...s, x: s.x + 1e5 },
                { crop: bust(at, r, 30 + i * 9, 2.15, 2.3, 12), lift: 8 },
              );
          }
          const d = g.getTransform().a || 1,
            print = (f: (q: CanvasRenderingContext2D) => void) => {
              const c = document.createElement('canvas');
              c.width = w * d;
              c.height = h * d;
              const q = c.getContext('2d')!;
              q.scale(d, d);
              f(q);
              wear(q, w, h, 0.7);
              g.drawImage(c, 0, 0, w, h);
            };
          const nw = w * (two ? (num.length > 2 ? 0.8 : 0.56) : 0.42),
            o = w * 0.02;
          print((q) => {
            q.fillStyle = shade;
            setLine(q, num, w * 0.05 + o, h * 0.29 + o, nw, h * 0.62, 0.5);
          });
          print((q) => {
            q.fillStyle = '#fffdf6';
            setLine(q, num, w * 0.05, h * 0.29, nw, h * 0.62, 0.5);
          });
          print((q) => {
            q.fillStyle = '#0d0b0c';
            setLine(q, lane.toUpperCase(), w * 0.06, h * 0.05, w * 0.88, h * 0.15, 0.6);
          });
          paper(g, w, h, 0.7);
          specks(g, w, h, 0.3);
        }}
      />
      {champ && !files.length && <Face className="pp-topface" champ={champ} size={Math.round(w * 0.42)} />}
    </div>
  );
}
function LaneCard({
  lane,
  p,
  w,
  i,
  show,
  first,
}: {
  lane: Lane;
  p: Pool;
  w: number;
  i: number;
  show: Show;
  first: boolean;
}) {
  const pool = p.known ? p.open : p.picks,
    main = useMemo(() => order(pool.filter((x) => x.lanes[0] === lane)), [pool]),
    also = useMemo(
      () =>
        main.length < 5
          ? order(pool.filter((x) => x.lanes[0] !== lane && x.lanes.includes(lane))).slice(0, 5)
          : [],
      [pool, main],
    ),
    n = main.length,
    [all, open] = useKept(`pp.all.${lane}`, false),
    many = n > 10,
    some = all || !many ? main : main.slice(0, 8),
    mine = useMemo(() => new Map(own(MINE).map((o) => [o.champ.key, o])), []);
  const lead = useMemo(() => {
    const can = main.filter((x) => painted(x.champ.key));
    return (can.length ? can[(rounds.length + i) % can.length]! : (main[0] ?? null))?.champ.key ?? null;
  }, [main]);
  // the marker runs over the names, slower and slower, and stays on one
  const [at, mark] = useState<string | null>(null),
    t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);
  const give = () => {
    sound.unlock();
    const list = [...main, ...also],
      end = spin(list, MINE, at);
    if (!end) return;
    clearTimeout(t.current);
    if (calm()) {
      mark(end.champ.key);
      show(end.champ.key);
      return;
    }
    const on = [...some, ...also],
      stop = Math.max(0, on.indexOf(end)),
      steps = on.length * (on.length < 4 ? 4 : on.length < 8 ? 2 : 1) + stop;
    let k = 0;
    const go = () => {
      const last = k >= steps,
        x = last ? end : on[k % on.length]!;
      mark(x.champ.key);
      if (!last) tick(steps - k);
      if (last) {
        t.current = window.setTimeout(() => show(end.champ.key), 420);
        return;
      }
      k += 1;
      t.current = window.setTimeout(go, 38 + (k / steps) ** 3 * 190);
    };
    go();
  };
  const said =
    !n && ruled(p)
      ? 'Nobody of this lane is open and fits the rule.'
      : !n
        ? also.length
          ? 'Nobody whose lane this is. These were played here too.'
          : 'Nobody is left. Bring somebody from another lane.'
        : n === 1
          ? 'One left, and both corners need one.'
          : n === 2
            ? 'Two left: one for each corner.'
            : null;
  return (
    <Paper
      seed={50 + i * 9}
      className={cx('pp-card', first && 'first')}
      tilt={[-0.5, 0.4, -0.3, 0.5, -0.4][i]}
    >
      <CardTop lane={lane} n={n} champ={lead} w={w - 16} h={Math.round((w - 16) * 1.02)} i={i} />
      {first && <span className="pp-your">Your lane</span>}
      <h3 className="pp-sr">
        {lane}: {n} {p.known ? 'open' : 'champions'}
      </h3>
      {said && p.known && p.fearless && <p className="pp-said">{said}</p>}
      <ul className={cx('pp-list', all && many && 'small')}>
        {some.map((x) => {
          const o = mine.get(x.champ.key);
          return (
            <li key={x.champ.key}>
              <Row
                x={x}
                size={all && many ? 34 : 44}
                on={at === x.champ.key}
                note={o ? `You: ${saidOf(o)}` : undefined}
                show={show}
              />
            </li>
          );
        })}
      </ul>
      {many && (
        <button type="button" className="pp-all" onClick={() => open(!all)}>
          {all ? 'Show fewer' : `Show all ${n}`}
        </button>
      )}
      {also.length > 0 && (
        <>
          <p className="pp-also">{n ? 'Played here too, but usually in another lane:' : ''}</p>
          <ul className="pp-list">
            {also.map((x) => (
              <li key={x.champ.key}>
                <Row x={x} on={at === x.champ.key} note={`Usually ${x.lanes[0]}`} show={show} />
              </li>
            ))}
          </ul>
        </>
      )}
      {n + also.length > 1 && (
        <button type="button" className="btn pp-one" onClick={give}>
          Give me one
        </button>
      )}
    </Paper>
  );
}
function Lanes({ p, W, show }: { p: Pool; W: number; show: Show }) {
  const tall = W < 900,
    wide = Math.min(W, 1800),
    gap = wide > 1500 ? 24 : 16,
    pad = tall ? 18 : Math.max(28, (W - 1800) / 2 + 28),
    cw = tall ? Math.min(300, W * 0.76) : (W - pad * 2 - gap * 4) / 5,
    yours = laneNow().lane,
    turn = tall && yours ? [yours, ...LANES.filter((l) => l !== yours)] : [...LANES],
    row = useRef<HTMLDivElement>(null),
    n = (l: Lane) => (p.known ? p.left[l] : p.picks.filter((x) => x.lanes[0] === l).length);
  const [box, { w, h }] = useStage<HTMLElement>(),
    ready = useReady([WALL]),
    title =
      p.known && p.fearless && p.gone.length
        ? 'WHAT EVERY LANE HAS LEFT'
        : p.known
          ? 'EVERY LANE IS OPEN'
          : 'EVERYBODY, BY LANE',
    cap = tall ? 31 : 50,
    rows =
      !tall || title.length < 12
        ? [title]
        : p.known
          ? p.fearless && p.gone.length
            ? ['WHAT EVERY', 'LANE HAS LEFT']
            : ['EVERY LANE', 'IS OPEN']
          : ['EVERYBODY,', 'BY LANE'],
    tw = Math.round(long(title, cap * 0.76, W - pad * 2 - (tall ? 36 : 60))),
    at = (i: number) =>
      (row.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({
        behavior: calm() ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
  return (
    <section ref={box} className="pp-lanes" aria-label="Lane by lane">
      {w > 0 && ready && <Bake w={w} h={h} on={[]} need={[WALL]} draw={(g) => wall(g, w, h, 1, 0.4)} />}
      <div className="pp-title" style={{ paddingInline: pad }}>
        <Paper seed={7} tone="ink" tilt={-0.6}>
          {rows.map((t) => (
            <Title key={t} w={tw} cap={cap} ink="#fffdf6">
              {t}
            </Title>
          ))}
        </Paper>
      </div>
      {tall && (
        <div className="pp-counts" role="group" aria-label="Go to a lane">
          {turn.map((l, i) => (
            <button
              key={l}
              type="button"
              className={cx(p.known && p.fearless && n(l) < 3 && 'hot')}
              onClick={() => at(i)}
            >
              <b>{n(l)}</b>
              {l}
            </button>
          ))}
        </div>
      )}
      <div ref={row} className={cx('pp-five', tall && 'roll')} style={{ paddingInline: pad, columnGap: gap }}>
        {turn.map((l) => (
          <div key={l} style={{ width: cw }}>
            <LaneCard lane={l} p={p} w={cw} i={LANES.indexOf(l)} show={show} first={l === yours} />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ who took what */

/** Ten in rows, blue and red: who took it, and how it went. */
type Took = (e: Entry, r: Round) => boolean;
function Taken({ r, show, took }: { r: Round; show: Show; took: Took }) {
  const side = (list: Entry[], won: boolean, name: string) => (
    <div className={cx('pp-side', name)}>
      <p>
        <b>{name === 'blue' ? 'Blue corner' : 'Red corner'}</b> {won ? 'won' : 'lost'}
      </p>
      <ul>
        {list.map((e) => (
          <li key={e.player}>
            <button type="button" className="pp-took" onClick={() => show(e.champ.key)}>
              <Face champ={e.champ.key} size={52} gone={!took(e, r)} />
              <span>
                <b>{e.name}</b> {took(e, r) ? 'took' : 'played'} {e.champ.name}
                <i>
                  {score(e)}
                  {e.mark === 'MVP' ? ', MVP' : ''}
                </i>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="pp-round-in">
      {side(r.blue, r.winner === 'blue', 'blue')}
      {side(r.red, r.winner === 'red', 'red')}
    </div>
  );
}
/** The ten of the last round as ten posters, five against five. */
function Ten({ r, w, show, took }: { r: Round; w: number; show: Show; took: Took }) {
  const gap = 16,
    fw = (w - gap * 4) / 5,
    fh = Math.min(fw * 0.98, 300),
    row = (list: Entry[], won: boolean, name: 'blue' | 'red') => (
      <>
        <p className={cx('pp-corner', name)}>
          <b>{name === 'blue' ? 'Blue corner' : 'Red corner'}</b> {won ? 'won' : 'lost'}
        </p>
        <ul style={{ columnGap: gap }}>
          {list.map((e, i) => (
            <li key={e.player} style={{ width: fw }}>
              <button
                type="button"
                className={cx('pp-flyer', !took(e, r) && 'out')}
                onClick={() => show(e.champ.key)}
              >
                <span className="pp-fly" style={{ height: fh }}>
                  <Flyer
                    w={fw}
                    h={fh}
                    champ={e.champ.key}
                    name={e.champ.name}
                    print={name}
                    seed={7 + i * 3 + (name === 'red' ? 40 : 0)}
                    side={name}
                    face={0.27}
                    at={[0.5, 0.42]}
                  />
                  {!painted(e.champ.key) && <Face champ={e.champ.key} size={Math.round(fh * 0.62)} />}
                </span>
                <span className="pp-cap">
                  <b>{e.name}</b>
                  <i>
                    {score(e)}
                    {e.mark === 'MVP' ? ', MVP' : ''}
                  </i>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <div className="pp-tenner">
      {row(r.blue, r.winner === 'blue', 'blue')}
      {row(r.red, r.winner === 'red', 'red')}
    </div>
  );
}
function Story({ p, W, show }: { p: Pool; W: number; show: Show }) {
  const tall = W < 760,
    shut = useMemo(
      () =>
        [...new Set(p.gone.map((x) => x.gone!.round).filter((r): r is Round => !!r))].sort(
          (a, b) => b.no - a.no,
        ),
      [p],
    ),
    before = !shut.length,
    list = before ? [...rounds].reverse().slice(0, 3) : shut,
    [many, more] = useKept('pp.many', 4),
    [up, open] = useKept<number | null>('pp.up', null),
    lost = p.gone.filter((x) => !x.gone!.round),
    head =
      !p.known || !p.fearless
        ? 'THE LAST PICKS'
        : before
          ? tall
            ? 'NOBODY IS GONE'
            : 'NOBODY IS TAKEN YET'
          : 'WHO TOOK WHAT',
    tw = Math.min(W, 1800) - (tall ? 36 : 96),
    cap = tall ? 38 : 66;
  const firsts = useMemo(() => new Map(p.gone.map((x) => [x.champ.key, x.gone!.round])), [p]),
    took: Took = (e, r) => before || firsts.get(e.champ.key) === r,
    some = !before && list.some((r) => r.all.some((e) => !took(e, r)));
  const when = (r: Round) => `${ofTonight(r) ? 'Tonight' : day(r.date)}, round ${r.inNight}`,
    last = list[0],
    see = (r: Round) => (ofTonight(r) ? 'See tonight' : 'See that night');
  if (!last) return null;
  return (
    <Part look={RED} seed={33} label="Who took what" className="pp-story">
      <Title w={long(head, cap, tw)} cap={cap}>
        {head}
      </Title>
      <p className="pp-lead">
        {before
          ? p.known && p.fearless
            ? `After the next round its ten champions hang here, with who took them and how it went. Until then: the rounds before, all of them open again.`
            : 'What people picked in the last rounds. Press one for the whole story.'
          : `Round by round ${p.words.when}.${some ? ' Grey: was gone already before that round.' : ''} Press one for the whole story.`}
      </p>
      <h3 className="pp-when">
        {when(last)}
        <a href={`#nights/${last.night}`}>{see(last)}</a>
      </h3>
      {tall ? (
        <Paper seed={91} className="pp-round">
          <Taken r={last} show={show} took={took} />
        </Paper>
      ) : (
        <Ten r={last} w={tw} show={show} took={took} />
      )}
      <ol className="pp-rounds">
        {list.slice(1, many).map((r, i) => (
          <li key={r.no}>
            <Paper seed={100 + i * 7} className="pp-round">
              <button
                type="button"
                className="pp-fold"
                aria-expanded={up === r.no}
                onClick={() => {
                  sound.unlock();
                  open(up === r.no ? null : r.no);
                }}
              >
                <b>{when(r)}</b>
                <span className="pp-ten" aria-hidden>
                  {r.all.map((e) => (
                    <Face key={e.player} champ={e.champ.key} size={tall ? 29 : 52} gone={!took(e, r)} />
                  ))}
                </span>
                <i>{up === r.no ? 'Close' : 'Who took them'}</i>
              </button>
              {up === r.no && (
                <>
                  <Taken r={r} show={show} took={took} />
                  <p className="pp-see">
                    <a href={`#nights/${r.night}`}>{see(r)}</a>
                  </p>
                </>
              )}
            </Paper>
          </li>
        ))}
      </ol>
      {list.length > many && (
        <button type="button" className="btn pp-older" onClick={() => more(many + 8)}>
          Older rounds ({list.length - many})
        </button>
      )}
      {lost.length > 0 && (
        <p className="pp-also-gone">
          Also gone, in a round that is not in our list: {lost.map((x) => x.champ.name).join(', ')}.
        </p>
      )}
    </Part>
  );
}

/* ------------------------------------------------------------------ everybody else */

const crowd = (() => {
  const m = new Set<string>();
  LIVE?.here.forEach((id) => m.add(id));
  LIVE?.seats?.forEach((s) => m.add(s.id));
  nights[nights.length - 1]?.scores.forEach((s) => m.add(s.player));
  players.forEach((x) => m.add(x.id));
  if (MINE) m.delete(MINE);
  return [...m].filter((id) => {
    try {
      return entries(id).length > 0;
    } catch {
      return false;
    }
  });
})();
function Others({ p, W, show }: { p: Pool; W: number; show: Show }) {
  const tall = W < 760,
    gone = new Set(p.gone.map((x) => x.champ.key)),
    open = useMemo(() => new Set((p.known ? p.open : p.picks).map((x) => x.champ.key)), [p]),
    list = useMemo(
      () =>
        crowd.map((id) => {
          const o = own(id);
          return {
            id,
            name: player(id).name,
            all: o.length,
            free: o.filter((x) => open.has(x.champ.key)),
            shut: o.filter((x) => gone.has(x.champ.key)),
          };
        }),
      [open],
    ),
    by = useMemo(() => new Map(p.picks.map((x) => [x.champ.key, x])), [p]),
    [id, pick] = useKept('pp.who', list[0]?.id ?? ''),
    [every, all] = useKept('pp.names', false),
    who = list.find((x) => x.id === id) ?? list[0],
    first = tall ? 8 : 20,
    box = useRef<HTMLDivElement>(null);
  if (!who) return null;
  const rule = ruled(p),
    limit = p.known && ((p.fearless && p.gone.length > 0) || !!rule),
    most = tall ? 2 : W > 1700 ? 4 : 3,
    best = who.free.slice(0, most),
    rest = who.free.slice(best.length, 26),
    miss = best.length ? [] : who.shut.slice(0, most),
    none = list.filter((x) => !x.free.length).length,
    lines = limit ? ['WHAT THE', 'OTHERS HAVE'] : ['WHAT THE', 'OTHERS PLAY'],
    cw = tall ? W - 36 : Math.min((Math.min(W, 1800) - 96) * 0.36, 620);
  return (
    <Part look={DARK} seed={57} label="What the others have left" className="pp-others">
      <div className="pp-two">
        <div>
          <Title w={cw} cap={tall ? 38 : 56} ink="#fffdf6">
            {lines[0]!}
          </Title>
          <Title w={cw} cap={tall ? 38 : 56} ink="#fffdf6">
            {lines[1]!}
          </Title>
          {limit && (
            <Title w={cw} cap={tall ? 52 : 84} ink="#ffc629">
              LEFT
            </Title>
          )}
          <p className="pp-lead">
            Press a name.{' '}
            {limit
              ? `Good for bans.${none > 1 ? (rule ? ` ${none} people never played one that is open and fits.` : ` ${none} people have nothing left they ever played here.`) : ''}`
              : `What they play most comes first.${p.known ? ' Good for bans.' : ''}`}
          </p>
          <ul className="pp-names">
            {(every ? list : list.slice(0, first)).map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  aria-pressed={x === who}
                  onClick={() => {
                    sound.unlock();
                    pick(x.id);
                    if (tall)
                      box.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
                  }}
                >
                  <b className={x.name.length > 14 ? 'long' : undefined}>{x.name}</b>
                  <i>
                    {limit
                      ? `${x.free.length} of ${x.all}${tall ? ' left' : ''}`
                      : tall
                        ? plural(x.all, 'champion')
                        : plural(x.all, 'champ')}
                  </i>
                </button>
              </li>
            ))}
            {!every && list.length > first && (
              <li>
                <button type="button" className="pp-every" onClick={() => all(true)}>
                  <b>Everybody ({list.length})</b>
                </button>
              </li>
            )}
          </ul>
        </div>
        <div ref={box} className="pp-right">
          <Paper seed={140} className="pp-left" tilt={0.3}>
            <h3>
              {!who.free.length
                ? `${who.name} has nothing ${rule ? 'that fits' : 'left'}`
                : rule
                  ? `${who.name} has ${who.free.length} that ${who.free.length > 1 ? 'fit' : 'fits'}`
                  : limit
                    ? `${who.name} still has ${who.free.length === who.all && who.all > 1 ? 'all ' : ''}${who.free.length}`
                    : `${who.name} plays`}
            </h3>
            <p>
              {rule
                ? `This round: ${rule}. ${who.name} played ${plural(who.all, 'champion')} here.${!who.free.length && miss.length ? ' Who took the best ones:' : ''}`
                : !who.free.length
                  ? `${who.all === 1 ? `The one champion ${who.name} ever played here is gone.` : `All ${who.all} champions ${who.name} ever played here are gone.`} Something new has to do. Who took the best ones:`
                  : limit
                    ? who.free.length === who.all
                      ? `Everything ${who.name} ever played here is open.`
                      : `Out of ${plural(who.all, 'champion')} ${who.name} played here.`
                    : `${plural(who.all, 'champion')} so far.`}{' '}
              <a href={`#fighters/${encodeURIComponent(who.name)}`}>See {who.name}</a>
            </p>
            <div className="pp-best">
              {best.map((o, i) => (
                <Bill key={o.champ.key} champ={o.champ} note={cap(saidOf(o))} i={i} show={show} tall={tall} />
              ))}
              {miss.map((o, i) => (
                <Bill
                  key={o.champ.key}
                  champ={o.champ}
                  who={took2(by.get(o.champ.key))[0]}
                  note={took2(by.get(o.champ.key))[1]}
                  i={i}
                  show={show}
                  tall={tall}
                  gone
                />
              ))}
            </div>
            {rest.length > 0 && (
              <ul className="pp-tiles">
                {rest.map((o) => (
                  <li key={o.champ.key}>
                    <Row x={o} note={cap(saidOf(o))} show={show} />
                  </li>
                ))}
              </ul>
            )}
          </Paper>
        </div>
      </div>
    </Part>
  );
}

/* ------------------------------------------------------------------ who nobody dares to play */

/** Champions nobody here ever played, or only one person, once. */
function Dared({ p, W, show }: { p: Pool; W: number; show: Show }) {
  const tall = W < 760,
    few = useMemo(
      () =>
        p.picks
          .filter((x) => played(x.champ.key) < 2)
          .sort((a, b) => played(a.champ.key) - played(b.champ.key)),
      [p],
    ),
    none = few.filter((x) => !played(x.champ.key)),
    list = (none.length ? none : few).slice(0, 6),
    head = none.length ? 'NOBODY EVER DARED' : tall ? 'DARED ONCE' : 'DARED ONLY ONCE',
    size = tall ? 38 : 66,
    tw = Math.min(W, 1800) - (tall ? 36 : 96);
  if (!list.length) return null;
  const free = (x: Pick) => (!p.known || !p.fearless ? '' : x.open ? 'Still open' : 'Gone now'),
    note = (x: Pick): { who?: string; note: string } => {
      const r = rounds.find((y) => y.all.some((e) => e.champ.key === x.champ.key)),
        e = r?.all.find((y) => y.champ.key === x.champ.key);
      return e && r ? { who: e.name, note: `${day(r.date)}, ${e.won ? 'won' : 'lost'}` } : { note: free(x) };
    };
  return (
    <Part look={GOLD} seed={71} label="Who nobody dares to play" className="pp-dared">
      <Title w={Math.round(long(head, size, tw))} cap={size}>
        {head}
      </Title>
      <p className="pp-lead">
        {none.length
          ? `Not once in ${rounds.length} rounds. Somebody has to be the first.`
          : `${rounds.length} rounds, and only one person ever picked ${list.length > 1 ? 'each of these' : 'this one'}, once.`}
      </p>
      <div className="pp-best">
        {list.slice(0, tall ? 2 : 4).map((x, i) => (
          <Bill
            key={x.champ.key}
            champ={x.champ}
            {...note(x)}
            i={i + 1}
            show={show}
            tall={tall}
            gone={p.known && p.fearless && !x.open}
          />
        ))}
      </div>
    </Part>
  );
}

/* ------------------------------------------------------------------ the page */

const inAddress = () => {
  try {
    return decodeURIComponent(location.hash.split('/')[1] ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  } catch {
    return '';
  }
};
/** What is further down is painted once the stage stands, or as soon as somebody goes there. */
function useCalmStart() {
  const [on, set] = useState(false);
  useEffect(() => {
    const go = () => {
        if (!going.aborted) set(true);
      },
      t = setTimeout(go, 1100);
    addEventListener('scroll', go, { once: true, passive: true });
    return () => {
      clearTimeout(t);
      removeEventListener('scroll', go);
    };
  }, []);
  return on;
}
export function PicksPage() {
  const live = usePool(),
    p = useMemo(() => filled(live), [live]),
    root = useRef<HTMLDivElement>(null),
    [W, wide] = useState(0),
    [ask, onAsk] = useKept<string | null>('pp.ask', () => {
      const k = inAddress();
      return k
        ? (p.picks.find(
            (x) =>
              x.champ.key.toLowerCase() === k || x.champ.name.toLowerCase().replace(/[^a-z0-9]/g, '') === k,
          )?.champ.key ?? null)
        : null;
    }),
    [near, look] = useKept<string | null>('pp.near', null),
    show: Show = (key) => {
      sound.unlock();
      look(key);
    },
    one = near ? (p.picks.find((x) => x.champ.key === near) ?? null) : null,
    on = useCalmStart();
  const head =
    !p.known || !p.fearless
      ? 'Picks'
      : p.gone.length
        ? `${p.open.length} champions are still open`
        : `All ${p.open.length} champions are open`;
  useLayoutEffect(() => {
    const e = root.current!,
      go = () => wide(e.clientWidth);
    go();
    const o = new ResizeObserver(go);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const was = document.title;
    document.title =
      !p.known || !p.fearless
        ? 'Kustom: picks'
        : p.gone.length
          ? `Kustom: ${p.open.length} picks left`
          : `Kustom: all ${p.open.length} open`;
    return () => {
      document.title = was;
    };
  }, [p]);
  return (
    <div ref={root} className="pp">
      {W > 0 && (
        <>
          <h1 className="pp-sr">{head}</h1>
          <Stage p={p} ask={ask} onAsk={onAsk} />
          {on ? (
            <>
              <Yours p={p} W={W} show={show} />
              <Lanes p={p} W={W} show={show} />
              <Story p={p} W={W} show={show} />
              <Others p={p} W={W} show={show} />
              <Dared p={p} W={W} show={show} />
            </>
          ) : (
            <div style={{ height: '100vh' }} />
          )}
          {one && <Closer x={one} p={p} onClose={() => look(null)} onPick={look} />}
        </>
      )}
    </div>
  );
}
