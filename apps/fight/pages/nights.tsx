// Nights: a street wall, one poster for each fight night, newest first, a calendar at the head of every month. The rail on top
// jumps to a month or to one person's nights. Open a poster and the whole night is there, round by round.
// Everything is counted from the rounds; the wall grows by itself.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { asset, cx, Line, rnd, torn, type Side } from '../ui/kit';
import { Face } from '../ui/face';
import { askWho } from '../ui/who';
import { blend, dotInk, dots, rays, trace, type G } from '../ui/paint';
import { useNight } from '../night';
import { MINE } from '../data/me';
import { DomMark, small } from '../ui/dom';
import { movedIn } from '../data/doms';
import {
  beltIn,
  day,
  demo,
  fightsOf,
  LIVE,
  nights,
  player,
  score,
  signed,
  tookIt,
  type Entry,
  type Night,
  type Round,
} from '../data/facts';
import {
  before,
  beltLine,
  beside,
  billNeeds,
  billOf,
  days,
  INKS,
  leftover,
  poster,
  rounds,
  slip,
  topOf,
  type Bill,
} from './nights-posters';
import {
  cutOf,
  FACES,
  fibre,
  letters,
  mat,
  man,
  narrow,
  Near,
  needs,
  smallFace,
  useWide,
  wide,
} from './nights-press';
import { bestOf, everybody, nightsOf, paper, wallOf, type Cell, type Mine } from './nights-wall';
import './belt.css';
import './nights.css';

const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/** The replay hides how its round ends until it is over. */
const useEarly = () => {
  const p = useNight().phase;
  return !LIVE && (p === 'door' || p === 'teams' || p === 'ready' || p === 'on');
};
const PAINT = ['#8fb7ab', '#d9a441', '#d98b76', '#9dbcd2', '#c9b48a', '#b7a5c9'];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const names = (l: string[]) =>
  l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
const best = (n: Night) => [topOf(n), ...(n.star ? n.tied : [])];
/** "Thu 24 Dec" */
const shortDay = (date: string) => `${day(date, 'full').slice(0, 3)} ${day(date, 'short')}`;
const monthName = (key: string) => day(key + '-01').split(' ')[1]!;
/** Evenings run until six in the morning in Cairo: at two at night it is still the evening before. */
const evening = (back = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(Date.now() - 6 * 36e5 - back * 864e5);
const when = (date: string) =>
  date === evening() ? 'Tonight' : date === evening(1) ? 'Last night' : 'The last one';
const someone = (x: string): string | null => {
  try {
    return player(x).id;
  } catch {
    return null;
  }
};
const told = (n: Night) =>
  `${day(n.date, 'full')}. ${names(best(n).map((s) => s.name))} gained the most. ${rounds(n.rounds.length)}. ${beltLine(n)}.`;

/* ------------------------------------------------------------------ the wall */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Spot extends Box {
  key: string;
  b: Bill | null;
  tilt: number;
  seed: number;
}
interface Grid {
  spots: Spot[];
  H: number;
  head: Box | null;
  cal: Box | null;
}
interface Storey {
  key: string;
  tone: string;
  list: Night[];
  flow: ('head' | 'cal' | Grid)[];
  side: boolean;
  gap: { days: number; who: string } | null;
}
/** How a night looked on the wall, so that it looks the same when it is opened. */
const looks = new Map<number, Pick<Bill, 'way' | 'ink'>>();
function wall(page: number, list: { b: Bill; n: Night }[], whole: boolean): Storey[] {
  const phone = page < 760,
    cols = Math.max(2, Math.round((page - 40) / 330)),
    side = phone ? 5 : Math.max(20, page * 0.02),
    gap = phone ? -5 : -3,
    cw = (page - side * 2 - gap * (cols - 1)) / cols,
    months = [...new Set(list.map((x) => x.n.date.slice(0, 7)))];
  const grid = (
    bills: Bill[],
    want: (i: number) => number,
    taken: [number, number, number, number][],
    key: string,
    ch: number,
  ): Grid => {
    const box = (c: Box): Box => ({
        x: Math.round(side + c.x * (cw + gap)),
        y: Math.round(c.y * (ch + gap)),
        w: Math.round(c.w * cw + (c.w - 1) * gap),
        h: Math.round(c.h * ch + (c.h - 1) * gap),
      }),
      p = paper(bills.length, cols, want, taken),
      put: { c: Cell; b: Bill }[] = [];
    const touch = (o: Cell, c: Cell) =>
      (o.x + o.w === c.x && o.y < c.y + c.h && c.y < o.y + o.h) ||
      (o.y + o.h === c.y && o.x < c.x + c.w && c.x < o.x + o.w);
    const spots = p.cells.map((c, i): Spot => {
      const r = rnd((c.i < 0 ? i * 31 + 7 : bills[c.i]!.no * 97) + 5),
        b =
          c.i < 0
            ? null
            : beside(
                bills[c.i]!,
                put.filter((o) => touch(o.c, c)).map((o) => o.b),
              );
      if (b) {
        put.push({ c, b });
        if (whole) looks.set(b.no, { way: b.way, ink: b.ink });
      }
      return {
        ...box(c),
        key: b ? String(b.no) : key + '-' + i,
        b,
        tilt: (r() - 0.5) * (c.w > 1 ? 1 : phone ? 1.5 : 2.2),
        seed: Math.floor(r() * 900) + 1,
      };
    });
    return {
      spots,
      H: Math.round(p.rows * (ch + gap)) + (phone ? 16 : 26),
      head: taken.length > 1 ? box({ x: 0, y: 0, w: 2, h: 1 }) : null,
      cal: taken.length ? box({ x: 0, y: taken.length > 1 ? 1 : 0, w: 2, h: 1 }) : null,
    };
  };
  return months.map((key, i) => {
    const mine = list.filter((x) => x.n.date.startsWith(key)),
      bills = mine.map((x) => x.b),
      oldest = mine[mine.length - 1]!.n,
      prev = whole ? nights[oldest.no - 2] : undefined,
      quiet = prev ? days(prev.date, oldest.date) : 0,
      ch = Math.round(cw * (phone ? 1.5 : 1.3)),
      want = (k: number) => (i === 0 && k === 0 ? 3 : bills[k]!.weight);
    const flow: Storey['flow'] =
      cols >= 4
        ? [
            grid(
              bills,
              want,
              i
                ? [[0, 0, 2, 1]]
                : [
                    [0, 0, 2, 1],
                    [0, 1, 2, 1],
                  ],
              key,
              ch,
            ),
          ]
        : i === 0 && cols === 2
          ? [
              'head',
              grid(bills.slice(0, 1), () => 3, [], key + 'a', Math.round(cw * 1.32)),
              'cal',
              ...(bills.length > 1 ? [grid(bills.slice(1), (k) => bills[k + 1]!.weight, [], key, ch)] : []),
            ]
          : [...(i ? [] : (['head'] as const)), 'cal', grid(bills, want, [], key, ch)];
    return {
      key,
      tone: PAINT[i % PAINT.length]!,
      list: mine.map((x) => x.n),
      flow,
      side: cols === 3 && i === 0,
      gap: quiet > 20 && prev ? { days: quiet - 1, who: player(prev.holderOut).name } : null,
    };
  });
}
/** What a poster says, in plain letters: there before its picture is, and when the picture never comes. */
const Words = ({ b }: { b: Bill }) => (
  <span className="nt-words" aria-hidden="true">
    <b>
      {b.num} {b.month}
    </b>
    <strong>{b.star}</strong>
    <span>{b.count}</span>
    <span>{b.short}</span>
  </span>
);
/** A month on one sheet: every fight night is a day you can press, with the champion the best of that night played. */
function Month({
  s,
  who,
  you,
  years,
  w,
  h,
}: {
  s: Storey;
  who: string | null;
  you: boolean;
  years: boolean;
  w: number;
  h?: number;
}) {
  const [y, m] = s.key.split('-').map(Number) as [number, number],
    first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 1) % 7,
    count = new Date(Date.UTC(y, m, 0)).getUTCDate(),
    rows = Math.ceil((first + count) / 7);
  const all = new Map(nights.filter((n) => n.date.startsWith(s.key)).map((n) => [+n.date.slice(8), n])),
    mine = new Map(s.list.map((n) => [n.no, n])),
    games = s.list.reduce(
      (n, x) =>
        n + (who ? x.rounds.filter((r) => r.all.some((e) => e.player === who)).length : x.rounds.length),
      0,
    );
  const inner = w - (w < 500 ? 38 : 58),
    cell = Math.floor(inner / 7),
    tall = h
      ? Math.max(38, Math.floor((h - 18 - (w < 500 ? 124 : 140)) / rows))
      : Math.round(Math.min(58, cell * 0.94)),
    size = Math.min(cell - 4, tall - 4);
  return (
    <section
      className={cx('nt-cal', cell < 84 && 'tight')}
      aria-label={`${monthName(s.key)} ${y}`}
      style={h ? { height: h - 18 } : undefined}
    >
      <h2>
        <b>
          {monthName(s.key)}
          {years ? ` ${y}` : ''}
        </b>
        <small>
          {plural(s.list.length, 'night')}, {rounds(games)}
        </small>
      </h2>
      <div className="nt-week" aria-hidden="true">
        {['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ol style={{ gridAutoRows: tall }}>
        {Array.from({ length: count }, (_, i) => {
          const n = all.get(i + 1),
            start = i ? undefined : { gridColumnStart: first + 1 };
          if (!n)
            return (
              <li key={i} style={start} aria-hidden="true">
                <span>{i + 1}</span>
              </li>
            );
          const own = mine.get(n.no),
            b = own ? billOf(own, who ?? undefined, you) : null;
          return (
            <li key={i} style={start}>
              <a
                className={cx(b?.moved && 'moved', !own && 'away')}
                href={'#nights/' + n.no}
                aria-label={told(own ?? n)}
                title={`${shortDay(n.date)}: ${rounds((own ?? n).rounds.length)}`}
              >
                {b && <Face champ={b.best.champ.key} size={size} />}
                <b>{i + 1}</b>
              </a>
            </li>
          );
        })}
      </ol>
      <p>
        {who
          ? you
            ? 'Gold: you got the belt that night.'
            : 'Gold: got the belt that night.'
          : 'Gold: the belt changed hands that night.'}
      </p>
    </section>
  );
}
/** One person's nights, only what they can be proud of. */
function Theirs({ id, you, list }: { id: string; you: boolean; list: Mine[] }) {
  const p = player(id),
    top = bestOf(id),
    took = list.filter((m) => m.took.length),
    star = list.filter((m) => m.star).length,
    first = took.slice(0, 5);
  return (
    <>
      <h1 className="nt-who">
        <Line size={104} max={125} min={62}>
          {p.name.toUpperCase()}
        </Line>
      </h1>
      <p>
        {you ? 'You were' : `${p.name} was`} there on {list.length} of {nights.length} nights. Each poster
        shows {you ? 'your' : 'their'} best round of that night.
      </p>
      <dl>
        {top && (
          <div>
            <dt>Best evening</dt>
            <dd>
              <a href={'#nights/' + top.night.no}>
                {day(top.night.date)}, {signed(top.gained)} rating
              </a>
            </dd>
          </div>
        )}
        {took.length > 0 && (
          <div>
            <dt>Got the belt</dt>
            <dd>
              {first.map((m) => (
                <a key={m.night.no} href={'#nights/' + m.night.no}>
                  {day(m.night.date, took.length > 1 ? 'short' : 'plain')}
                </a>
              ))}
              {took.length > first.length && (
                <span>and {took.length - first.length} more, gold in the calendars</span>
              )}
            </dd>
          </div>
        )}
        {star > 0 && (
          <div>
            <dt>Fighter of the night</dt>
            <dd>
              <span>{star === 1 ? 'once' : star === 2 ? 'twice' : `${star} times`}</span>
            </dd>
          </div>
        )}
      </dl>
      <p className="nt-ways">
        <a className="nt-chip" href="#nights">
          Everybody’s nights
        </a>
        <a className="nt-chip" href={'#fighters/' + p.id}>
          {you ? 'Your page' : 'Their page'}
        </a>
      </p>
    </>
  );
}
let left: { at: string; y: number } | null = null;
export function Nights({ who }: { who?: string }) {
  const root = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLDivElement>(null),
    [box, size] = useState({ w: 0, h: 0 });
  useWide(root, (w, h) => size((b) => (b.w === w && Math.abs(b.h - h) < 140 ? b : { w, h })));
  const early = useEarly(),
    id = who ? someone(who) : null,
    me = MINE,
    you = !!id && id === me,
    last = nights[nights.length - 1]!,
    [now, see] = useState(''),
    people = useMemo(everybody, []),
    mine = useMemo(() => (id ? nightsOf(id) : []), [id]);
  const storeys = useMemo(() => {
    if (!box.w) return [];
    const list = (id ? mine.map((m) => m.night) : [...nights].reverse())
      .map((n) => (early ? before(n) : n))
      .filter((n) => !id || n.rounds.some((r) => r.all.some((e) => e.player === id)));
    return wall(
      box.w,
      list.map((n) => ({ n, b: billOf(n, id ?? undefined, you) })),
      !id,
    );
  }, [box.w, early, id]);
  const total = nights.reduce((n, x) => n + x.rounds.length, 0) - (early ? 1 : 0),
    years = new Set(nights.map((n) => n.date.slice(0, 4))).size > 1,
    up = !!storeys.length,
    here = id ?? '',
    small = box.w < 760;
  useEffect(() => {
    if (up && left) {
      const { at, y } = left;
      left = null;
      if (at === here) {
        scrollTo(0, y);
        requestAnimationFrame(() => scrollTo(0, y));
      }
    }
  }, [up]);
  // which month is on the screen: its sign on the rail lights up and comes into view
  useEffect(() => {
    const all = [...(root.current?.querySelectorAll('.nt-storey') ?? [])];
    if (!all.length) return;
    const o = new IntersectionObserver(
      (l) =>
        l.forEach((x) => {
          if (x.isIntersecting) see(x.target.id);
        }),
      { rootMargin: '-38% 0px -58% 0px' },
    );
    all.forEach((e) => o.observe(e));
    return () => o.disconnect();
  }, [storeys]);
  useEffect(() => {
    const r = rail.current,
      c = r?.querySelector<HTMLElement>('[aria-current]');
    if (r && c)
      r.scrollTo({
        left: now === 'nt-' + storeys[0]?.key ? 0 : c.offsetLeft - r.clientWidth / 2 + c.clientWidth / 2,
        behavior: calm() ? 'auto' : 'smooth',
      });
  }, [now]);
  const jump = (k: string) =>
    document.getElementById(k)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
  const head = (
    <header className="nt-head" key="head">
      {id ? (
        <Theirs id={id} you={you} list={mine} />
      ) : (
        <>
          <h1>
            <b>{nights.length}</b>
            <span>fight nights</span>
          </h1>
          <p>
            {total} rounds since {day(nights[0]!.date)}
            {years ? ' ' + nights[0]!.date.slice(0, 4) : ''}. The big name on a poster gained the most rating
            that night. The belt goes to whoever beats its holder in lane, or to the MVP when its holder is
            not there.
          </p>
          <a className="nt-latest" href={'#nights/' + last.no}>
            <b>
              {when(last.date)}, {day(last.date, 'full')}
            </b>
            <span>
              {rounds(last.rounds.length - (early ? 1 : 0))}. {beltLine(early ? before(last) : last)}.
            </span>
          </a>
        </>
      )}
      {who && !id && (
        <p className="nt-none" role="status">
          Nobody here is called {who}. These are everybody’s nights.
        </p>
      )}
    </header>
  );
  return (
    <div
      ref={root}
      className="nt"
      onClickCapture={(e) => {
        if ((e.target as Element).closest('a[href^="#"]')) left = { at: here, y: scrollY };
      }}
    >
      <nav className="nt-rail" aria-label="Find a night">
        <div ref={rail}>
          <label className="nt-pick">
            <span>Whose nights?</span>
            <select
              className={id ? undefined : 'all'}
              value={id ?? ''}
              onChange={(e) => {
                location.hash = e.target.value ? wallOf(e.target.value).slice(1) : 'nights';
              }}
            >
              <option value="">{small ? 'Everybody' : 'Everybody’s nights'}</option>
              {me && <option value={me}>{player(me).name} (you)</option>}
              {people
                .filter((p) => p.id !== me)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          {!me ? (
            <button
              type="button"
              className={cx('nt-chip gold', small && 'two')}
              onClick={(e) => askWho(e.currentTarget)}
            >
              Your <small>nights</small>
            </button>
          ) : (
            !you &&
            nightsOf(me).length > 0 && (
              <a className={cx('nt-chip gold', small && 'two')} href={wallOf(me)}>
                Your <small>{plural(nightsOf(me).length, 'night')}</small>
              </a>
            )
          )}
          {storeys.map((s, i) => {
            const y = s.key.slice(0, 4);
            return (
              <span key={s.key} className="nt-sign">
                {years && !(small && i === 0) && y !== storeys[i - 1]?.key.slice(0, 4) && <i>{y}</i>}
                <button
                  type="button"
                  className="nt-chip two"
                  aria-current={now === 'nt-' + s.key ? 'true' : undefined}
                  onClick={() => jump('nt-' + s.key)}
                >
                  {monthName(s.key)} <small>{plural(s.list.length, 'night')}</small>
                </button>
              </span>
            );
          })}
        </div>
      </nav>
      {box.w > 0 && !up && (
        <section className="nt-storey" style={{ '--tone': PAINT[0] } as CSSProperties}>
          <div className="nt-wall nt-bare">
            {head}
            <p className="nt-first">
              {you ? 'Your first poster hangs here after your first round.' : 'No fight night yet.'}
            </p>
          </div>
        </section>
      )}
      {storeys.map((s, i) => {
        const cal = (b?: Box) => (
          <Month
            key="cal"
            s={s}
            who={id}
            you={you}
            years={years}
            w={b?.w ?? (s.side ? box.w / 2 : Math.min(box.w - 10, 620))}
            h={b?.h}
          />
        );
        return (
          <section
            key={s.key}
            id={'nt-' + s.key}
            className="nt-storey"
            style={{ '--tone': s.tone } as CSSProperties}
            aria-label={monthName(s.key)}
          >
            <div className="nt-wall">
              {s.side && (
                <div className="nt-pair">
                  {head}
                  {cal()}
                </div>
              )}
              {s.flow.map((f, j) =>
                f === 'head' ? (
                  s.side ? null : (
                    head
                  )
                ) : f === 'cal' ? (
                  s.side ? null : (
                    cal()
                  )
                ) : (
                  <div key={j} className="nt-grid" style={{ height: f.H }}>
                    {f.head && (
                      <div
                        className="nt-at"
                        style={{ left: f.head.x, top: f.head.y, width: f.head.w, height: f.head.h }}
                      >
                        {head}
                      </div>
                    )}
                    {f.cal && (
                      <div
                        className="nt-at"
                        style={{ left: f.cal.x, top: f.cal.y, width: f.cal.w, height: f.cal.h }}
                      >
                        {cal(f.cal)}
                      </div>
                    )}
                    <ul>
                      {f.spots.map((p) => (
                        <li key={p.key} style={{ left: p.x, top: p.y, width: p.w, height: p.h }}>
                          {p.b ? (
                            <a
                              className="nt-post"
                              href={'#nights/' + p.b.no}
                              style={
                                {
                                  rotate: `${p.tilt}deg`,
                                  '--sheet': `linear-gradient(180deg,${INKS[p.b.ink].stops.map(([a, k]) => `${k} ${a * 100}%`).join(',')})`,
                                } as CSSProperties
                              }
                              aria-label={told(p.b.night)}
                            >
                              <Words b={p.b} />
                              <Near
                                w={p.w}
                                h={p.h}
                                need={billNeeds(p.b, p.w)}
                                on={[p.b]}
                                ahead={700}
                                draw={(g, w, h) => poster(g, w, h, p.b!)}
                              />
                            </a>
                          ) : i === 0 && !id ? (
                            <a className="nt-next" href="#tonight" style={{ rotate: `${p.tilt}deg` }}>
                              <b>The next fight night goes here</b>
                            </a>
                          ) : (
                            <Near
                              w={p.w}
                              h={p.h}
                              need={[mat('wrinkle')]}
                              on={[p.seed]}
                              draw={(g, w, h) => leftover(g, w, h, p.seed)}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              )}
            </div>
            {s.gap && (
              <div className="nt-gap">
                <p>
                  <b>{s.gap.days} days</b>
                  <span>without a fight. {s.gap.who} had the belt the whole time.</span>
                </p>
              </div>
            )}
          </section>
        );
      })}
      {up && (
        <p className="nt-end">
          {id ? (
            <a href="#nights">Everybody’s nights</a>
          ) : (
            `Before ${day(nights[0]!.date)} this wall was empty.`
          )}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one night */
const worst = (e: Entry) => e.k + e.a * 0.6 - e.d * 0.7;
interface Deal {
  win: Side;
  hero: Entry;
  heroTag: string;
  rest: Entry;
  restTag: string | null;
}
const deal = (r: Round): Deal => {
  const lose = r.winner === 'blue' ? r.red : r.blue,
    rest = r.ace ?? [...lose].sort((a, b) => worst(b) - worst(a))[0]!;
  return {
    win: r.winner,
    hero: r.best,
    heroTag: r.mvp ? 'MVP' : 'BEST',
    rest,
    restTag: r.ace ? 'ACE' : null,
  };
};
interface Cut {
  W: number;
  H: number;
  phone: boolean;
  /** A tablet or a small laptop: beside its numbers a long name would have letters too small to read, so they go under it, as on a phone. */
  tight: boolean;
  x0: number;
  x1: number;
  top: number;
  row: number;
  half: number;
}
const cutFor = (page: number, r: Round): Cut => {
  const phone = page < 860,
    W = page,
    n = Math.max(r.blue.length, r.red.length),
    top = phone ? 384 : 200,
    row = phone ? 92 : 84;
  return {
    W,
    H: top + n * row + (phone ? 24 : 38),
    phone,
    tight: !phone && page < 1340,
    x0: phone ? 0 : W * 0.2,
    x1: phone ? W : W * 0.8,
    top,
    row,
    half: phone ? 0 : 46,
  };
};
function portrait(
  g: G,
  e: Entry,
  side: Side,
  x: number,
  y: number,
  w: number,
  h: number,
  at: [number, number],
  r: number,
  floor: number,
) {
  if (cutOf(e.champ.key)) {
    man(g, e.champ.key, side, x, y, w, h, at, r, floor, false);
    return;
  }
  const s = Math.min(w * 0.72, h * 0.56, 112),
    S = g.getTransform().a || 1;
  g.save();
  g.translate(x + w * at[0], y + h * at[1]);
  g.rotate(side === 'blue' ? -0.06 : 0.06);
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 12 * S;
  g.shadowOffsetY = 6 * S;
  g.fillStyle = '#fffdf6';
  g.fillRect(-s / 2 - 8, -s / 2 - 8, s + 16, s + 28);
  g.shadowColor = 'transparent';
  g.fillStyle = '#151213';
  g.fillRect(-s / 2, -s / 2, s, s);
  smallFace(g, e.champ.key, -s / 2, -s / 2, s, side === 'red');
  g.restore();
}
/** The torn sheet under one round: the winner's ink takes more of it. */
function banner(g: G, c: Cut, r: Round, rows: Row[]) {
  const { W, H, phone } = c,
    d = deal(r),
    S = g.getTransform().a || 1,
    lean = d.win === 'blue' ? 1 : -1,
    a = W * (0.5 + lean * 0.075),
    b = W * (0.5 + lean * 0.02),
    air = 12,
    seed = r.no * 13;
  const edge = [
    ...torn(-20, air, W + 20, air, seed + 1, 0.8),
    ...torn(W + 20, H - air, -20, H - air, seed + 2, 0.8),
  ];
  g.save();
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 16 * S;
  g.shadowOffsetY = 6 * S;
  g.fillStyle = '#fffaf0';
  g.beginPath();
  trace(g, edge);
  g.fill();
  g.restore();
  g.beginPath();
  trace(g, [
    ...torn(-20, air + 5, W + 20, air + 5, seed + 3, 0.8),
    ...torn(W + 20, H - air - 6, -20, H - air - 6, seed + 4, 0.8),
  ]);
  g.clip();
  const half = (side: Side) => {
    g.save();
    if (side === 'blue') {
      g.beginPath();
      trace(g, [[-30, -30], ...torn(a, -10, b, H + 10, seed + 5, 1.1), [-30, H + 30]]);
      g.save();
      g.shadowColor = 'rgba(0,0,0,.6)';
      g.shadowBlur = 14 * S;
      g.shadowOffsetX = 5 * S;
      g.fillStyle = '#fffaf0';
      g.fill();
      g.restore();
      g.beginPath();
      trace(g, [[-30, -30], ...torn(a - 7, -10, b - 7, H + 10, seed + 6, 1.1), [-30, H + 30]]);
      g.clip();
    }
    blend(g, side, 0, 0, W, H);
    const x = side === 'blue' ? W * (phone ? 0.24 : 0.12) : W * (phone ? 0.76 : 0.88),
      y = phone ? 220 : H * 0.42;
    rays(g, side, x, y, W, 24, 0.12);
    dots(g, 0, 0, W, H, phone ? 9 : 13, dotInk[side], 0.45, 1.45);
    if (d.win !== side) {
      g.fillStyle = 'rgba(13,11,12,.42)';
      g.fillRect(0, 0, W, H);
    }
    const e = d.win === side ? d.hero : d.rest;
    if (phone)
      portrait(
        g,
        e,
        side,
        side === 'blue' ? 0 : W * 0.5,
        112,
        W * 0.5,
        c.top - 112,
        [0.5, 0.42],
        40,
        c.top - 112 + 60,
      );
    else
      portrait(
        g,
        e,
        side,
        side === 'blue' ? 0 : W * 0.75,
        0,
        W * 0.25,
        H,
        [0.46, 0.36],
        Math.min(74, W * 0.05),
        H,
      );
    g.restore();
  };
  half('red');
  half('blue');
  fibre(g, W, H);
  // the strips under the fights
  const each = (e: Entry | undefined, side: Side, i: number) => {
    if (!e) return;
    const y = c.top + i * c.row,
      h = c.row - (phone ? 8 : 12),
      mid = W / 2,
      x = side === 'blue' ? c.x0 : mid + c.half,
      w = mid - c.half - c.x0,
      won = d.win === side;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.4)';
    g.shadowBlur = 7 * S;
    g.shadowOffsetY = 3 * S;
    g.fillStyle = won ? '#fffdf6' : '#e6dcc8';
    g.beginPath();
    trace(g, [
      ...torn(x, y, x + w, y, seed + i * 7 + (side === 'blue' ? 0 : 3), 0.35),
      ...torn(x + w, y + h, x, y + h, seed + i * 5 + (side === 'blue' ? 1 : 4), 0.35),
    ]);
    g.fill();
    g.restore();
  };
  rows.forEach((x, i) => {
    each(x.blue, 'blue', i);
    each(x.red, 'red', i);
  });
  // who stands there
  const tag = (e: Entry, t: string | null, side: Side) => {
    if (!t) return;
    const w = phone ? W * 0.45 : W * 0.18,
      x = side === 'blue' ? (phone ? 8 : 14) : W - w - (phone ? 8 : 14),
      y = phone ? c.top - 50 : H - 92;
    slip(
      g,
      `${t} ${e.name}`.toUpperCase(),
      x,
      y,
      w,
      phone ? 36 : 50,
      seed + 9,
      d.win === side ? (['#ffc629', '#ffe07a'] as const) : (['#fffdf6', '#ffffff'] as const),
      { tilt: side === 'blue' ? -1.5 : 1.5 },
    );
  };
  tag(d.hero, d.heroTag, d.win);
  tag(d.rest, d.restTag, d.win === 'blue' ? 'red' : 'blue');
  g.restore();
}
/** The rows of a round: first the lanes that are known in both corners, Top to Support, then everybody else. Those only share a row: who they met is not known. */
interface Row {
  lane: string;
  blue?: Entry;
  red?: Entry;
}
function rowsOf(r: Round): Row[] {
  const known: Row[] = fightsOf(r),
    left = (side: Side) => r[side].filter((e) => !known.some((x) => x[side]?.player === e.player)),
    b = left('blue'),
    d = left('red');
  return [
    ...known,
    ...Array.from(
      { length: Math.max(b.length, d.length) },
      (_, i): Row => ({ lane: '', blue: b[i], red: d[i] }),
    ),
  ];
}
/** The strip of one fighter, `w` wide. A long name gets narrower letters, then smaller ones. Nothing is ever cut, and no name breaks. */
function Fighter({
  e,
  side,
  size,
  w,
  phone,
  tight,
}: {
  e: Entry | undefined;
  side: Side;
  size: number;
  w: number;
  phone: boolean;
  tight: boolean;
}) {
  if (!e) return <span />;
  return (
    <a className={cx('nt-f', side, e.player === MINE && 'me')} href={'#fighters/' + e.player}>
      <span className="nt-pic">
        <Face champ={e.champ.key} size={size} />
        {e.mark && <em>{e.mark}</em>}
      </span>
      <b
        style={narrow(
          e.name,
          phone ? 18 : 21,
          phone
            ? w - size - 18
            : tight
              ? w - size - 34
              : w -
                size -
                45 -
                wide(score(e), 18, 750) -
                (e.change === null ? 0 : 14 + Math.max(43, wide(signed(e.change), 25, 900))),
          87.5,
        )}
      >
        {e.name}
      </b>
      <span className="nt-did">
        <i>{score(e)}</i>{' '}
        {e.change !== null && (
          <strong className={e.change < 0 ? 'down' : undefined}>{signed(e.change)}</strong>
        )}
      </span>
      <span className="nt-champ">{e.champ.name}</span>
    </a>
  );
}
/** What the belt did in one round: a sentence, and who took it. */
const beltOf = (r: Round) => {
  const step = beltIn(r),
    held = r.all.some((e) => e.player === step.before),
    kept = step.result === 'defended';
  return {
    took: kept ? null : step.reign.name,
    how: step.result === 'lane' ? 'took' : 'got',
    line: kept ? `${player(step.after).name} ${held ? 'kept' : 'still had'} the belt.` : tookIt(step.reign),
  };
};
/** The titles of the lanes that changed hands in one round, as one sentence without its full stop. Empty when none did. `at`: whoever wants to read more goes there. */
const domsOf = (r: Round) => {
  const moved = movedIn(r.no),
    got = moved.flatMap(({ lane, to }) => (to ? [{ lane, name: to.name }] : [])),
    gone = moved.filter((m) => !m.to).map((m) => `the ${small(m.lane)}`);
  const now =
      got.length > 1
        ? `New dominators: ${names(got.map((x) => `${x.name} in ${small(x.lane)}`))}`
        : got[0]
          ? `New ${small(got[0].lane)} dominator: ${got[0].name}`
          : '',
    none = gone.length ? `obody has ${names(gone).replace(' and ', ' or ')} title any more` : '';
  return {
    say: now && none ? `${now}, and n${none}` : now || (none && 'N' + none),
    at: '#lanes' + (moved.length === 1 ? '/' + moved[0]!.lane.toLowerCase() : ''),
  };
};
const winner = (r: Round) => {
  const w = r.winner,
    l = w === 'blue' ? 'red' : 'blue';
  return `${w === 'blue' ? 'Blue' : 'Red'} won, ${r.kills[w]} to ${r.kills[l]} kills`;
};
const odd = (r: Round) =>
  r.state === 'rated' ? '' : r.state === 'voided' ? ', does not count' : ', no rating';
function RoundCard({
  r,
  page,
  asked,
  legend,
}: {
  r: Round;
  page: number;
  asked: boolean /** says once what the arrows in the lanes are */;
  legend: boolean;
}) {
  const c = cutFor(page, r),
    rows = useMemo(() => rowsOf(r), [r]),
    some = !!rows[0]?.lane,
    d = deal(r),
    belt = beltOf(r),
    doms = domsOf(r),
    face = c.phone ? 56 : 64,
    half = c.W / 2 - c.half - c.x0;
  return (
    <section
      id={'nt-r' + r.inNight}
      className={cx('nt-round', asked && 'asked')}
      aria-label={`Round ${r.inNight}`}
    >
      <div className="nt-sheet" style={{ height: c.H }}>
        <Near
          w={c.W}
          h={c.H}
          need={[
            'ui/tex/paper.webp',
            'ui/tex/speck.webp',
            FACES,
            ...needs(d.hero.champ.key, 700),
            ...needs(d.rest.champ.key, 700),
          ]}
          on={[r, page]}
          draw={(g) => banner(g, c, r, rows)}
        />
        <div className="nt-round-top">
          <p className={cx('nt-kills blue', d.win === 'blue' && 'won')}>
            <b>{r.kills.blue}</b>
            <span>{d.win === 'blue' ? 'Blue won' : 'Blue'}</span>
          </p>
          <h2>
            Round {r.inNight}
            <small>
              {r.minutes} minutes{odd(r)}
            </small>
          </h2>
          <p className={cx('nt-kills red', d.win === 'red' && 'won')}>
            <b>{r.kills.red}</b>
            <span>{d.win === 'red' ? 'Red won' : 'Red'}</span>
          </p>
        </div>
        <ol
          className={cx('nt-fights', c.tight && 'tight')}
          style={{ top: c.top, left: c.x0, width: c.x1 - c.x0 }}
        >
          {rows.map((x, i) => (
            <li key={i} style={{ height: c.row }}>
              <Fighter e={x.blue} side="blue" size={face} w={half} phone={c.phone} tight={c.tight} />
              <span className={cx('nt-lane', !x.lane && 'no')}>
                {x.lane
                  ? `${x.lane}${x.blue?.guess || x.red?.guess ? '?' : ''}`
                  : some
                    ? 'Lane not known'
                    : ''}
                {x.lane && x.blue && x.blue.duel !== 0 && (
                  <i
                    className={cx('nt-better', x.blue.duel > 0 ? 'blue' : 'red')}
                    role="img"
                    aria-label={`${(x.blue.duel > 0 ? x.blue : x.red!).name} played better`}
                    title={`${(x.blue.duel > 0 ? x.blue : x.red!).name} played better`}
                  />
                )}
              </span>
              <Fighter e={x.red} side="red" size={face} w={half} phone={c.phone} tight={c.tight} />
            </li>
          ))}
        </ol>
      </div>
      <p
        className={cx('nt-strap', belt.took && 'took')}
        style={{ '--leather': `url(${asset(mat('leather'))})` } as CSSProperties}
      >
        <span>
          {belt.took ? (
            <>
              <b>{belt.took} has the belt.</b> {belt.line}
            </>
          ) : (
            belt.line
          )}
        </span>
      </p>
      {doms.say && (
        <a className="nt-dom" href={doms.at}>
          <DomMark size={34} />
          <span>{doms.say}.</span>
        </a>
      )}
      {legend && r.blue.some((e) => e.duel) && (
        <p className="nt-key">
          <i className="nt-better red" />
          The arrow points at whoever played better in that lane, by the site’s own score.
        </p>
      )}
      {r.all.some((e) => e.guess) && (
        <p className="nt-key">
          League never saved the lanes with a question mark. They are our guess, and nobody wins or loses
          anything by them.
        </p>
      )}
      <p className="nt-more">
        <a href={`/g/customs/games/${r.id}?full=1`}>Every number of round {r.inNight}</a>
        {LIVE?.admin && (
          <a href={`/g/customs/games/${r.id}?host=1`}>
            {r.state === 'voided' ? 'Host: put this round back' : 'Host: take this round out'}
          </a>
        )}
      </p>
    </section>
  );
}
/** Everybody who fought that night, and what they played in each round. */
function Everybody({ n, w }: { n: Night; w: number }) {
  const phone = w <= 760,
    many = n.rounds.length > (phone ? 2 : 4),
    mid = (lo: number, x: number, hi: number) => Math.min(hi, Math.max(lo, x)),
    inner = w - 2 * (mid(8, w * 0.03, 48) + (phone ? 12 : mid(14, w * 0.024, 36))),
    cols = Math.max(1, Math.floor((inner + 44) / 564)),
    li = (inner - 44 * (cols - 1)) / cols,
    room = phone && many ? li - 62 : li - 38 * n.rounds.length - (phone ? 60 : 74);
  return (
    <section className={cx('nt-all', many && 'many')} aria-label="Everybody that night">
      <h2>Everybody that night</h2>
      <p>What each one played, round by round. A gold line under a face: that round was won.</p>
      <ul>
        {n.scores.map((s) => (
          <li key={s.player} className={s.player === MINE ? 'me' : undefined}>
            <a style={narrow(s.name, 19, room, 87.5)} href={'#fighters/' + s.player}>
              {s.name}
            </a>
            <b className={s.gained < 0 ? 'down' : undefined}>{signed(s.gained)}</b>
            <span>
              {n.rounds.map((r) => {
                const e = r.all.find((x) => x.player === s.player),
                  say = e
                    ? `Round ${r.inNight}: ${e.champ.name}, ${score(e)}, ${e.won ? 'won' : 'lost'}`
                    : `Not in round ${r.inNight}`;
                return (
                  <i key={r.no} className={e ? (e.won ? 'won' : undefined) : 'out'} title={say}>
                    {e && <Face champ={e.champ.key} size={34} label={say} />}
                  </i>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
function One({ whole, round }: { whole: Night; round?: string }) {
  const root = useRef<HTMLDivElement>(null),
    [box, size] = useState({ w: 0, h: 0 });
  useWide(root, (w, h) => size((b) => (b.w === w && Math.abs(b.h - h) < 140 ? b : { w, h })));
  const early = useEarly(),
    [, lettered] = useState(false),
    n = useMemo(() => (early ? before(whole) : whole), [whole, early]),
    bill = useMemo(() => ({ ...billOf(n), ...looks.get(n.no) }), [n]),
    hidden = whole.rounds.length - n.rounds.length,
    up = box.w > 0;
  const phone = box.w < 860,
    pw = phone ? Math.min(206, Math.round(box.w * 0.47)) : Math.min(560, Math.round(box.w * 0.36)),
    ph = Math.round(pw * (phone ? 1.5 : 1.32)),
    months = [...new Set([...nights].reverse().map((x) => x.date.slice(0, 7)))],
    tone = PAINT[Math.max(0, months.indexOf(whole.date.slice(0, 7))) % PAINT.length]!;
  const prev = nights[whole.no - 2],
    next = nights[whole.no],
    [week, num, month] = day(n.date, 'full').split(' ') as [string, string, string],
    stars = best(n),
    year = new Set(nights.map((x) => x.date.slice(0, 4))).size > 1 ? ' ' + n.date.slice(0, 4) : '';
  useEffect(() => {
    void letters().then(() => lettered(true));
  }, []);
  const go = (to: number) =>
    root.current
      ?.querySelector('#nt-r' + to)
      ?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  useEffect(() => {
    if (up && round) {
      const e = root.current?.querySelector('.nt-round.asked');
      e?.scrollIntoView();
      requestAnimationFrame(() => e?.scrollIntoView());
    }
  }, [up, round]);
  const steps = (where: string) => (
    <nav className="nt-steps" aria-label={where}>
      {prev ? (
        <a href={'#nights/' + prev.no}>
          <small>Night before</small>
          {shortDay(prev.date)}
        </a>
      ) : (
        <span />
      )}
      <a className="all" href="#nights">
        All nights
      </a>
      {next ? (
        <a href={'#nights/' + next.no}>
          <small>Night after</small>
          {shortDay(next.date)}
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
  return (
    <div ref={root} className="nt nt-one" key={whole.no}>
      {up && (
        <>
          <section className="nt-storey nt-open" style={{ '--tone': tone } as CSSProperties}>
            <div className="nt-wall">
              {steps('Other nights')}
              <div className="nt-top">
                <h1>
                  <span>{week}</span>
                  <b>{num}</b>
                  <span>
                    {month}
                    {year}
                  </span>
                </h1>
                <div className="nt-pasted slam" style={{ width: pw, height: ph }}>
                  <Words b={bill} />
                  <Near
                    w={pw}
                    h={ph}
                    need={billNeeds(bill, pw)}
                    on={[bill, pw]}
                    draw={(g, w, h) => poster(g, w, h, bill, 0)}
                  />
                </div>
                <div className="nt-tell">
                  <p className="nt-lead">
                    {rounds(n.rounds.length)}, {n.minutes} minutes. {beltLine(n)}.
                  </p>
                  <p className="nt-star">
                    <span>{stars.length > 1 ? 'Fighters of the night' : 'Fighter of the night'}</span>
                    {stars.map((s) => (
                      <a key={s.player} href={'#fighters/' + s.player}>
                        {s.name}
                      </a>
                    ))}
                    {topOf(n).gained > 0 && <b>{signed(topOf(n).gained)} rating</b>}
                  </p>
                  <ol className="nt-tickets">
                    {n.rounds.map((r) => {
                      const b = beltOf(r),
                        l = domsOf(r).say;
                      return (
                        <li key={r.no}>
                          <button
                            type="button"
                            className={cx(r.winner, r.id === round && 'asked')}
                            onClick={() => go(r.inNight)}
                          >
                            <Face champ={r.best.champ.key} size={48} />
                            <b>Round {r.inNight}</b>
                            <strong>{winner(r)}</strong>
                            <span>
                              Best: {r.best.name}, {r.best.champ.name} {score(r.best)}
                            </span>
                            {b.took && (
                              <em>
                                {b.took} {b.how} the belt
                              </em>
                            )}
                            {l && (
                              <em className="dom">
                                <DomMark size={20} />
                                {l}
                              </em>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                  {hidden > 0 && <p className="nt-now">Round {demo.round.inNight} is not over yet.</p>}
                </div>
              </div>
            </div>
          </section>
          <div className="nt-rounds">
            {n.rounds.map((r, i) => (
              <RoundCard
                key={r.no}
                r={r}
                page={box.w}
                asked={r.id === round}
                legend={r.id === round || (!round && !i)}
              />
            ))}
          </div>
          <Everybody n={n} w={box.w} />
          {steps('More nights')}
        </>
      )}
    </div>
  );
}
/** `#nights/46` or `#nights/2026-12-24` is a night, `#nights/TopGap` is that person's wall. `round`: the id of one game, old links open the night on it. */
export function NightPage({ no, round }: { no: number; round?: string }) {
  let to = location.hash.split('/')[1] ?? '';
  try {
    to = decodeURIComponent(to);
  } catch {
    /* not a name */
  }
  const found = nights.find((x) => x.no === no) ?? nights.find((x) => x.date === to);
  return found ? <One whole={found} round={round} /> : <Nights who={Number.isNaN(no) ? to : undefined} />;
}
