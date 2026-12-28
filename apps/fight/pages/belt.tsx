// The belt. First look: what it is, who has it, how you get it, your own times with it. Then its strap: one gold plate for
// every time it changed hands, newest on top. Names and months show only their plates; a pressed plate tells its round.
// Everything is counted from the rounds, so a new holder brings their own plate, name, champion and numbers.
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { asset, cx } from '../ui/kit';
import { useKept } from '../ui/kept';
import { sound } from '../sound/sound';
import { useNight } from '../night';
import { LIVE, reigns, rounds, type Reign } from '../data/facts';
import { picture, ready } from '../ui/paint';
import { askWho, ThatIsYou } from '../ui/who';
import spots from '../art/belt/plate.json';
import { engrave, small } from './belt-gold';
import {
  floor,
  floorPaint,
  INK,
  lay,
  month,
  over,
  PAD,
  paintPlate,
  plate,
  plateFirst,
  plateNeeds,
  SIZE,
  strapNeeds,
  tile,
  type Line,
  type Slot,
} from './belt-strap';
import { line as letters, mat, Near, useWide } from './nights-press';
import {
  card,
  has,
  isYou,
  monthOf,
  rightNow,
  rule,
  some,
  spoken,
  story,
  tight,
  times,
  when,
  yours,
  YOU,
} from './belt-words';
import { Card } from './belt-card';
import { Records } from './belt-records';
import './belt.css';
import './nights.css';
const TILE = 480,
  AT_ONCE = 24,
  calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ------------------------------------------------------------------ the address: #belt, #belt/<person>, #belt/month/2026-12, #belt/plate/57 */
interface View {
  who: string | null;
  month: string | null;
  plate: number | null;
}
/** A person, a month and an open plate are one step of the browser's Back each. What a step looked like when it was left is
 *  kept in its own history entry, so Back finds the same names, the same plates and the same place. */
interface Step extends View {
  more: number /** "All names" was pressed. */;
  all: boolean;
  y: number /** The address under this one, when it is ours too: there is something to go back to. */;
  under: string /** The page moved by itself to show the plate: from here to there. */;
  moved: [number, number] | null;
}
const BELT = /#belt(\/|$)/,
  address = (v: View) =>
    '#belt' +
    (v.plate
      ? `/plate/${v.plate}`
      : v.who
        ? '/' + encodeURIComponent(v.who)
        : v.month
          ? '/month/' + v.month
          : '');
const read = (): View => {
  const [, a = '', b = ''] = location.hash.slice(1).split('/'),
    none = { who: null, month: null, plate: null };
  if (a === 'plate') return { ...none, plate: +b || null };
  if (a === 'month') return { ...none, month: b || null };
  let id: string | null = null;
  try {
    id = a ? (card(decodeURIComponent(a))?.id ?? null) : null;
  } catch {
    /* an address somebody cut in half */
  }
  return { ...none, who: id };
};
/** The step this history entry was left at. `null`: somebody comes by a link. */
const asLeft = (): Step | null => {
  const s = (history.state as { belt?: Step } | null)?.belt;
  return s && address(s) === location.hash ? s : null;
};
const put = (s: Step, push = false) => {
  try {
    if (push) history.pushState({ belt: s }, '', address(s));
    else history.replaceState({ ...(history.state as object | null), belt: s }, '', address(s));
    history.scrollRestoration = 'manual';
  } catch {
    /* a browser that counts our steps: Back still works, only less exactly */
  }
};
// in braces: scrollTo gives a Promise in new Chrome, and an effect that hands one back takes the whole site down when it ends
const jump = (y: number): void => {
  scrollTo({ top: Math.max(0, y), behavior: 'instant' as ScrollBehavior });
};
/** The page that is up, and what it does when the address changes inside it. The shell starts a page again at its top for every address. This page does not, so it has to hear of it first: the window calls its listeners in the order they came, and this file is read before the shell listens. */
let inside: (() => void) | null = null;
const G = globalThis as { __BELT?: (e: HashChangeEvent) => void };
if (G.__BELT) removeEventListener('hashchange', G.__BELT);
G.__BELT = (e) => {
  if (inside && BELT.test(e.oldURL) && BELT.test(e.newURL)) {
    e.stopImmediatePropagation();
    inside();
  }
};
addEventListener('hashchange', G.__BELT);

/* ------------------------------------------------------------------ the strap */
/** The same strap, drawn by the browser itself: there is leather under the plates from the first moment. */
const Under = memo(function Under({ line }: { line: Line }) {
  const d = useMemo(() => {
    let p = '';
    for (let i = 0; i < line.py.length && line.py[i]! <= line.end; i += 14)
      p += `${p ? 'L' : 'M'}${line.px[i]!.toFixed(1)} ${line.py[i]!.toFixed(1)}`;
    return p;
  }, [line]);
  return (
    <svg className="bl-under" aria-hidden="true" width={line.page} height={line.H}>
      <path d={d} fill="none" stroke="#1b1819" strokeWidth={line.W - 5} />
      <path d={d} fill="none" stroke="#262223" strokeWidth={line.W - 40} />
    </svg>
  );
});
const Plate = memo(function Plate({ s, on, press }: { s: Slot; on: boolean; press: (no: number) => void }) {
  const up = over(s),
    w = Math.round(s.w + PAD * 2),
    h = Math.round(s.h + PAD * 2 + up),
    all = plateNeeds(s),
    [fine, set] = useState(() => all.every((p) => ready(p))),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // whole from the first moment: while the painting of the champion is still on its way the small face stands in the window, with everything else in its place
  const more = () => {
    if (!fine) void Promise.allSettled(all.map(picture)).then(() => live.current && set(true));
  };
  return (
    <li
      className={cx(on && 'on')}
      style={{ left: s.x - s.w / 2, top: s.y - s.h / 2, width: s.w, height: s.h, rotate: `${s.a}rad` }}
    >
      <Near
        w={w}
        h={h}
        ahead={1500}
        style={{ left: -PAD, top: -PAD - up }}
        need={plateFirst(s)}
        on={[s.r.no, s.r.kept, s.k, s.kind, s.now, on, fine]}
        draw={(g) => paintPlate(g, s, !all.every((p) => ready(p)), on)}
        onReady={more}
      />
      <button
        type="button"
        id={`plate-${s.r.no}`}
        aria-label={spoken(s.r)}
        aria-expanded={on}
        onClick={() => press(s.r.no)}
      />
    </li>
  );
});
function Strap({ line, open, press }: { line: Line; open: number | null; press: (no: number) => void }) {
  const n = Math.ceil(line.H / TILE),
    mw = Math.min(190, Math.round((line.page - line.W) * 0.26));
  return (
    <>
      {line.words.map((w) => (
        <Near
          key={line.key + w.text + w.y}
          className="bl-month"
          w={mw}
          h={Math.round(w.long)}
          style={{ left: line.page - mw - 26, top: w.y }}
          need={['ui/tex/speck.webp']}
          on={[w.long]}
          draw={(g, a, b) => month(g, a, b, w)}
        />
      ))}
      <Under line={line} />
      {Array.from({ length: n }, (_, i) => {
        const y = i * TILE,
          h = Math.min(TILE, Math.ceil(line.H) - y),
          tip = !!line.tip && y + h > line.end - 330;
        return (
          <Near
            key={`${line.page}/${line.key}/${i}`}
            className="bl-tile"
            w={line.page}
            h={h}
            ahead={1200}
            style={{ top: y }}
            need={strapNeeds(tip)}
            on={[line]}
            draw={(g) => tile(g, line, y, h)}
          />
        );
      })}
      <i className="bl-slit" style={{ width: line.W + 26, left: line.px[30]! - line.W / 2 - 13 }} />
      {!line.tip && (
        <i
          className="bl-slit low"
          style={{
            width: line.W + 26,
            left: line.px[Math.min(line.px.length - 1, Math.round((line.H + 60) / 2))]! - line.W / 2 - 13,
          }}
        />
      )}
      <ol>
        {line.slots.map((s) => (
          <Plate key={s.r.no} s={s} on={open === s.r.no} press={press} />
        ))}
      </ol>
    </>
  );
}

/* ------------------------------------------------------------------ the first look */
const FRONT = 'art/belt/front.webp';
/** The belt on the ring floor, the holder's name painted on the canvas above it and engraved on the plate. Beside it: who, how, you. */
function Hero({
  r,
  list,
  w,
  h,
  live,
  onMine,
  onAll,
}: {
  r: Reign;
  list: Reign[];
  w: number;
  h: number;
  live: string | null;
  onMine: () => void;
  onAll: () => void;
}) {
  const phone = w < 760,
    beside = w >= 1240,
    at = spots.front,
    ratio = at.h / at.w,
    see = h - 60,
    cap = Math.round(phone ? Math.min(92, w * 0.22) : Math.min(beside ? 236 : 150, h * 0.19)),
    y0 = phone ? 18 : 28,
    top = y0 + cap * (phone ? 0.84 : 0.8),
    room = Math.max(540, see - 62);
  const bw = Math.round(
      phone
        ? Math.min(w * 1.06, (h * 0.31) / ratio)
        : beside
          ? Math.min(w * 0.49, w - 2 * 366, (room - top - 24) / ratio)
          : Math.min(w * 0.66, Math.max(300, see * 0.52) / ratio),
    ),
    bh = bw * ratio,
    H = Math.round(beside ? Math.max(room, top + bh + 24) : top + bh + 44),
    x = (w - bw) / 2,
    k = bw / at.w,
    c = at.corners as number[][];
  const a = has(r),
    b = rule(r),
    y = yours(r, list),
    mine = YOU ? list.filter((q) => q.player === YOU).length : 0;
  const one = (
      <div className="bl-has">
        <h1 className={tight(a.head, phone ? 15 : 12)}>{a.head}</h1>
        <p>{a.text}</p>
      </div>
    ),
    two = (
      <div className="bl-how">
        <h2>{b.head}</h2>
        <p className="bl-big">{b.text}</p>
        <p>{b.more}</p>
      </div>
    );
  const you = (
    <div className="bl-you">
      {y ? (
        <>
          <h2>{y.head}</h2>
          <p>{y.text}</p>
          {mine > 0 ? (
            <button type="button" className="btn" onClick={onMine}>
              {mine === 1 ? 'Show my plate' : `Show my ${mine} plates`}
            </button>
          ) : (
            <a className="btn" href={`#tape/${encodeURIComponent(YOU!)}/${encodeURIComponent(r.player)}`}>
              <span>You against {r.name}</span>
            </a>
          )}
          <ThatIsYou />
        </>
      ) : (
        <>
          <h2>And you?</h2>
          <p>Say who you are and see your own times with it.</p>
          <button type="button" className="btn" onClick={(e) => askWho(e.currentTarget)}>
            Find my name
          </button>
        </>
      )}
    </div>
  );
  const now = live && (
      <p className="bl-now" role="status">
        {live}
      </p>
    ),
    all = (
      <button type="button" className="bl-down" onClick={onAll}>
        See everybody who had it
      </button>
    );
  return (
    <section
      className={cx('bl-hero', beside && 'beside')}
      style={
        { '--belt': bw + 'px', '--top': Math.round(y0 + cap + 18) + 'px', '--h': H + 'px' } as CSSProperties
      }
      aria-label="The belt"
    >
      <img className="bl-first" src={asset(FRONT)} alt="" style={{ left: x, top, width: bw, height: bh }} />
      <Near
        w={w}
        h={H}
        need={[mat('mat'), 'ui/tex/speck.webp', FRONT]}
        on={[r.no, r.name]}
        draw={(g, W, HH) => {
          const S = g.getTransform().a || 1,
            im = ready(FRONT);
          floor(g, W, HH, 0);
          floorPaint(g, W, y0 + cap + 30, 0, INK[r.entry.side], (q) => {
            const m = phone ? 12 : 56;
            letters(q, r.name.toUpperCase(), m, y0, W - m * 2, cap, { pull: 1.3, align: 'center' });
          });
          g.save();
          g.shadowColor = 'rgba(46,24,8,.62)';
          g.shadowBlur = 26 * S;
          g.shadowOffsetX = 5 * S;
          g.shadowOffsetY = 15 * S;
          if (im) g.drawImage(im, x, top, bw, bh);
          else {
            const pk = (bh * 0.9) / SIZE.crown[1],
              p = plate(
                {
                  r,
                  kind: 'crown',
                  k: pk,
                  w: SIZE.crown[0] * pk,
                  h: SIZE.crown[1] * pk,
                  x: 0,
                  y: 0,
                  a: 0,
                  now: true,
                },
                S,
              );
            g.drawImage(p, W / 2 - p.width / S / 2, top, p.width / S, p.height / S);
          }
          g.restore();
          if (im) {
            const ph = (c[3]![1]! - c[0]![1]!) * k,
              pw = (c[1]![0]! - c[0]![0]!) * k,
              q = ph * 0.6;
            g.save();
            g.beginPath();
            g.rect(x + c[0]![0]! * k, top + c[0]![1]! * k, pw, ph);
            g.clip();
            const mx = x + ((c[0]![0]! + c[1]![0]!) / 2) * k,
              my = top + ((c[0]![1]! + c[3]![1]!) / 2) * k;
            if (r.name.length > 11)
              small(g, r.name, mx, my + q * 0.42, q * 1.16, { align: 'center', max: pw * 0.92, weight: 850 });
            else engrave(g, r.name.toUpperCase(), mx, my - q / 2, pw * 0.92, q, { align: 'center' });
            g.restore();
          }
        }}
      />
      {beside ? (
        <>
          <div className="bl-col">
            {one}
            {you}
          </div>
          <div className="bl-col right">
            {now}
            {two}
            {all}
          </div>
        </>
      ) : (
        <div className="bl-text">
          {now}
          {one}
          {two}
          {you}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ beside the strap: everybody, every month */
const Chip = ({
  on,
  me,
  press,
  children,
  n,
}: {
  on: boolean;
  me?: boolean;
  press: () => void;
  children: ReactNode;
  n: number;
}) => (
  <button type="button" className={cx(me && 'me')} aria-pressed={on} onClick={press}>
    <span>{children}</span>
    <b>{n}</b>
  </button>
);
function Index({
  list,
  view,
  first,
  set,
  all,
  open,
}: {
  list: Reign[];
  view: View /** how many names before "All names" */;
  first: number;
  set: (v: Partial<View>) => void;
  all: boolean;
  open: (all: boolean) => void;
}) {
  const [q, find] = useKept('belt.q', '');
  const men = useMemo(() => {
    const m = new Map<string, { id: string; name: string; n: number }>();
    for (const r of list) {
      const x = m.get(r.player);
      if (x) x.n++;
      else m.set(r.player, { id: r.player, name: r.name, n: 1 });
    }
    return [...m.values()].sort((a, b) => Number(isYou(b.id)) - Number(isYou(a.id)) || b.n - a.n);
  }, [list]);
  const months = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of list) m.set(r.date.slice(0, 7), (m.get(r.date.slice(0, 7)) ?? 0) + 1);
    return [...m];
  }, [list]);
  const mine = view.who ? list.filter((r) => r.player === view.who) : null,
    back = (
      <button type="button" className="btn gold" onClick={() => set({ who: null, month: null })}>
        Show everybody
      </button>
    ),
    k = q.trim().toLowerCase(),
    few = men.length <= first + 2,
    names = k ? men.filter((m) => m.name.toLowerCase().includes(k)) : all || few ? men : men.slice(0, first);
  if (mine?.length) {
    const s = story(mine),
      id = mine[0]!.player;
    return (
      <div className="bl-index">
        <h2 className={tight(s.head, 11)}>{s.head}</h2>
        {s.lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
        <div className="bl-go">
          {back}
          <a className="btn" href={`#fighters/${encodeURIComponent(id)}`}>
            {isYou(id) ? 'Your page' : mine[0]!.name.length < 13 ? `${mine[0]!.name}'s page` : 'Their page'}
          </a>
        </div>
      </div>
    );
  }
  if (view.month) {
    const m = list.filter((r) => r.date.startsWith(view.month!)),
      who = new Set(m.map((r) => r.player)).size;
    return (
      <div className="bl-index">
        <h2>{monthOf(view.month)}</h2>
        <p>
          {m.length
            ? `It was won ${m.length === 1 ? 'once' : `${m.length} times`}. ${some(who, 'person', 'people')} had it that month.`
            : 'Nobody new had it that month.'}
        </p>
        <div className="bl-go">{back}</div>
      </div>
    );
  }
  return (
    <div className="bl-index">
      <h2>{some(men.length, 'person has', 'people have')} had it</h2>
      <p>
        {list.length > 1
          ? `It was won ${times(list.length)} in ${some(list[0]!.lostRound ?? rounds.length, 'round')}.`
          : 'It has not changed hands yet.'}{' '}
        Each gold plate is one time somebody got it, the newest on top. A red stone{' '}
        <img src={asset(mat('ruby'))} alt="" /> is a round it was kept. Press a plate to see how it went.
      </p>
      <h3 id="bl-n">Whose plates?</h3>
      {all && men.length > 30 && (
        <input
          type="search"
          value={q}
          onChange={(e) => find(e.target.value)}
          placeholder="Find a name"
          aria-label="Find a name"
          autoComplete="off"
          spellCheck={false}
        />
      )}
      <div className="bl-names" role="group" aria-labelledby="bl-n">
        {names.map((m) => (
          <Chip key={m.id} on={false} me={isYou(m.id)} n={m.n} press={() => set({ who: m.id, month: null })}>
            {isYou(m.id) ? 'You' : m.name}
          </Chip>
        ))}
        {!all && !few && (
          <button type="button" className="more" onClick={() => open(true)}>
            All {men.length} names
          </button>
        )}
        {!names.length && <p>Nobody with that name had it yet.</p>}
      </div>
      {months.length > 1 && (
        <>
          <h3 id="bl-m">Which month?</h3>
          <div className="bl-names" role="group" aria-labelledby="bl-m">
            {(all ? months : months.slice(0, 6)).map(([m, n]) => (
              <Chip key={m} on={false} n={n} press={() => set({ month: m, who: null })}>
                {monthOf(m)}
              </Chip>
            ))}
            {!all && months.length > 6 && (
              <button type="button" className="more" onClick={() => open(true)}>
                All months
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function Belt() {
  const root = useRef<HTMLDivElement>(null),
    [box, size] = useState({ w: 0, h: 0 });
  useWide(root, (w, h) => size((b) => (b.w === w && Math.abs(b.h - h) < 120 ? b : { w, h })));
  const { phase, here } = useNight(),
    early = !LIVE && (phase === 'door' || phase === 'teams' || phase === 'ready' || phase === 'on');
  /** Newest first. In the replay the round that is still running has not given the belt to anybody. */
  const list = useMemo(() => {
      const l = reigns.slice(0, early ? -1 : undefined),
        z = l[l.length - 1];
      if (early && z)
        l[l.length - 1] = {
          ...z,
          lostRound: null,
          lostDate: null,
          lostTo: null,
          lostToName: null,
          days: null,
        };
      return l.reverse();
    }, [early]),
    now = list[0];
  const [start] = useState(asLeft),
    [swap] = useState(() => !!(globalThis as { __OLD?: unknown }).__OLD),
    [view, setView] = useState<View>(() =>
      start ? { who: start.who, month: start.month, plate: start.plate } : read(),
    ),
    [all, setAll] = useState(start?.all ?? false),
    [more, setMore] = useState(() => {
      if (start) return start.more;
      const p = view.plate ? list.findIndex((r) => r.no === view.plate) : -1;
      return Math.max(AT_ONCE, Math.ceil((p + 1) / AT_ONCE) * AT_ONCE);
    });
  const rows = useMemo(
      () =>
        view.who
          ? list.filter((r) => r.player === view.who)
          : view.month
            ? list.filter((r) => r.date.startsWith(view.month!))
            : list,
      [list, view.who, view.month],
    ),
    some_ = rows.length > 0 ? rows : list,
    shown = useMemo(() => (some_ === list ? list.slice(0, more) : some_), [some_, list, more]);
  const wide = box.w >= 1000,
    side = wide ? Math.round(Math.min(640, Math.max(Math.min(404, box.w * 0.34), box.w * 0.29))) : 0,
    page = box.w - side,
    open = view.plate ? some_.findIndex((r) => r.no === view.plate) : -1;
  const line = useMemo(() => {
    if (!box.w || !now) return null;
    const last = shown[shown.length - 1]!,
      n = shown.length,
      f = rounds[0]!;
    const tip =
      view.who && some_ !== list
        ? {
            head: isYou(view.who) ? 'You' : last.name,
            text: n === 1 ? `Once, ${when(last.date)}` : `${n} times since ${when(last.date)}`,
          }
        : view.month && some_ !== list
          ? { head: monthOf(view.month), text: `It changed hands ${n === 1 ? 'once' : `${n} times`}` }
          : last.no === 1
            ? { head: 'It started here', text: `${when(f.date)}, the first round on this site` }
            : null;
    return lay(shown, {
      page,
      now: now.no,
      notes: !!view.who && some_ !== list,
      tip,
      date: when,
      month: monthOf,
      key: `${view.who ?? view.month ?? ''}/${n}`,
    });
  }, [box.w, page, shown, now]);
  const strap = useRef<HTMLDivElement>(null),
    sect = useRef<HTMLElement>(null),
    sheet = useRef<HTMLDivElement>(null);
  /** This step, and where the page has to be once it is drawn ('strap': where the plates begin). `still`: it is there already. `first`: a plate was just opened. `going`: Back was asked for and is on its way. */
  const at = useRef<Step>(null!),
    to = useRef<number | 'strap' | null>(
      swap ? null : start ? start.y : view.plate ? null : view.who || view.month ? 'strap' : null,
    ),
    still = useRef(!!start?.plate),
    first = useRef(false),
    going = useRef(0);
  at.current ??= start ?? { ...view, more, all, y: 0, under: '', moved: null };
  /** Where this step is being left, or looked at. */
  const save = () => {
    if (address(at.current) === location.hash) {
      at.current = { ...at.current, more, all, y: Math.round(scrollY) };
      put(at.current);
    }
  };
  const show = (s: Step) => {
    at.current = s;
    setView({ who: s.who, month: s.month, plate: s.plate });
    setMore(s.more);
    setAll(s.all);
  };
  /** One step on: Back brings the page as it is now. */
  const forth = (v: Partial<View>, go: typeof to.current) => {
    save();
    const s: Step = {
      ...at.current,
      who: null,
      month: null,
      plate: null,
      ...v,
      under: address(at.current),
      moved: null,
    };
    put(s, true);
    to.current = go;
    show(s);
  };
  /** The same step, another plate or none. */
  const turn = (plate: number | null, n = more) => {
    save();
    const s = { ...at.current, plate, more: n, moved: null };
    put(s);
    show(s);
  };
  const back = () => {
    if (going.current) return;
    going.current = window.setTimeout(() => {
      going.current = 0;
    }, 700);
    history.back();
  };
  const focus = (no: number | null) =>
    requestAnimationFrame(() => document.getElementById(`plate-${no}`)?.focus({ preventScroll: true }));
  /** The address changed: Back, Forward, or a link inside this page. */
  const sync = () => {
    clearTimeout(going.current);
    going.current = 0;
    const old = at.current;
    if (!BELT.test(location.hash) || address(old) === location.hash) return;
    const was = asLeft(),
      s: Step = was ?? {
        ...read(),
        more: Math.max(more, AT_ONCE),
        all,
        y: 0,
        under: address(old),
        moved: null,
      };
    // a plate closes: the page stays where it is, or goes back the way it had moved by itself
    if (was && old.plate && !s.plate && old.who === s.who && old.month === s.month) {
      to.current = old.moved && Math.abs(scrollY - old.moved[1]) < 8 ? old.moved[0] : null;
      s.more = Math.max(s.more, more);
      s.all = all;
      focus(old.plate);
    } else to.current = was ? was.y : s.plate ? null : s.who || s.month ? 'strap' : 0;
    if (s.plate) {
      const i = list.findIndex((r) => r.no === s.plate);
      s.more = Math.max(s.more, Math.ceil((i + 1) / AT_ONCE) * AT_ONCE);
    }
    still.current = !!was && !!s.plate;
    first.current = !was && !!s.plate;
    put(s);
    show(s);
  };
  const now_ = useRef({ save, sync });
  now_.current = { save, sync };
  useLayoutEffect(() => {
    put(at.current);
    let t = 0;
    const pop = () => now_.current.sync(),
      here = () => now_.current.save(),
      roll = () => {
        clearTimeout(t);
        t = window.setTimeout(here, 300);
      };
    inside = pop;
    addEventListener('popstate', pop);
    addEventListener('scroll', roll, { passive: true });
    addEventListener('click', here, true);
    addEventListener('pagehide', here);
    return () => {
      clearTimeout(t);
      if (inside === pop) inside = null;
      removeEventListener('popstate', pop);
      removeEventListener('scroll', roll);
      removeEventListener('click', here, true);
      removeEventListener('pagehide', here);
      if (!BELT.test(location.hash)) history.scrollRestoration = 'auto';
    };
  }, []);
  useLayoutEffect(() => {
    const y = to.current,
      e = sect.current;
    if (!line || !e || y === null) return;
    to.current = null;
    if (y !== 'strap') {
      jump(y);
      return;
    }
    const top = e.getBoundingClientRect().top + scrollY - 60;
    if (scrollY > top || scrollY < top - innerHeight * 0.3) jump(top);
  }, [view, more, all, line]);
  /** Only these plates. The strap starts again at its top, so that is where you look. */
  const only = (p: Partial<View>) => {
    sound.unlock();
    if (!p.who && !p.month && at.current.under === '#belt') back();
    else forth(p, 'strap');
  };
  const press = useRef((_: number) => {});
  press.current = (no) => {
    sound.unlock();
    if (view.plate === no) return close();
    if (view.plate) turn(no);
    else {
      first.current = true;
      forth({ who: view.who, month: view.month, plate: no }, null);
    }
  };
  const [tap] = useState(() => (no: number) => press.current(no));
  const close = () => {
    if (at.current.under) back();
    else {
      const no = view.plate;
      turn(null);
      focus(no);
    }
  };
  const step = (by: number) => {
    const i = open + by,
      r = some_[i];
    if (!r) return;
    turn(r.no, some_ === list && i >= more ? more + AT_ONCE : more);
  };
  // the plate that is open stays in sight, on a phone above its own story
  useEffect(() => {
    if (open < 0 || !line) return;
    const new_ = first.current;
    first.current = false;
    if (still.current) {
      still.current = false;
      return;
    }
    const e = document.getElementById(`plate-${view.plate}`);
    if (!e) return;
    const b = e.getBoundingClientRect(),
      roof = 60,
      end = wide ? innerHeight : (sheet.current?.getBoundingClientRect().top ?? innerHeight),
      mid = (b.top + b.bottom) / 2;
    if (b.top > roof + 10 && b.bottom < end - 10) return;
    const y = Math.round(
      Math.min(
        document.documentElement.scrollHeight - innerHeight,
        Math.max(0, scrollY + mid - (roof + end) / 2),
      ),
    );
    if (new_ && at.current.under) {
      at.current = { ...at.current, moved: [Math.round(scrollY), y] };
      put(at.current);
    }
    if (!at.current.under || calm() || Math.abs(y - scrollY) > 1800) jump(y);
    else scrollTo({ top: y, behavior: 'smooth' });
  }, [view.plate, line, wide]);
  useEffect(() => {
    for (const s of [
      'leather',
      'ruby',
      ...(box.w < 1000 && box.w - side < 700
        ? ['bars', 'wings', 'crown']
        : ['bar', 'wing', 'shield', 'crown']),
    ] as const)
      void picture(mat(s as 'ruby')).catch(() => {});
  }, [box.w > 0]);
  if (!now)
    return (
      <div className="bl bl-none">
        <h1>Nobody has the belt yet</h1>
        <p>There is one belt for all of us. The best player of the side that wins the first round gets it.</p>
      </div>
    );
  const r = open >= 0 ? some_[open]! : null,
    left = list.length - more,
    times_ = r && !view.who ? list.filter((q) => q.player === r.player).length : 0,
    told = r && (
      <Card
        r={r}
        i={open}
        n={some_.length}
        all={times_}
        onStep={step}
        onClose={close}
        onAll={(id) => only({ who: id })}
      />
    );
  const go = () =>
    scrollTo({
      top: (sect.current?.getBoundingClientRect().top ?? 0) + scrollY - 60,
      behavior: calm() ? 'auto' : 'smooth',
    });
  return (
    <div ref={root} className={cx('bl', wide && 'wide')}>
      {line && (
        <>
          <Hero
            r={now}
            list={list}
            w={box.w}
            h={box.h}
            live={rightNow(phase, here, now)}
            onMine={() => only({ who: YOU })}
            onAll={go}
          />
          <section
            ref={sect}
            className="bl-line"
            style={wide ? { gridTemplateColumns: `${side}px 1fr` } : undefined}
            aria-label="Everybody who had the belt"
          >
            <div className="bl-side">
              <div className="bl-stick">
                {wide && told}
                <div hidden={wide && !!told}>
                  <Index
                    list={list}
                    view={view}
                    first={wide ? Math.max(8, Math.round(((box.h - 640) / 51) * 2.1)) : 6}
                    set={only}
                    all={all}
                    open={setAll}
                  />
                </div>
              </div>
            </div>
            <div className="bl-lay">
              <div ref={strap} className="bl-strap" style={{ height: line.H }}>
                <Strap line={line} open={r?.no ?? null} press={tap} />
              </div>
              {some_ === list && left > 0 && (
                <p className="bl-older">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setMore((m) => m + AT_ONCE);
                    }}
                  >
                    {left > AT_ONCE
                      ? `Show ${AT_ONCE} older plates`
                      : `Show the ${left === 1 ? 'oldest plate' : `last ${left} plates`}`}
                  </button>
                  <span>
                    {shown.length} of {list.length} plates
                  </span>
                </p>
              )}
            </div>
          </section>
          <Records list={list} page={box.w} />
          {!wide && told && (
            <div ref={sheet} className="bl-sheet">
              {told}
            </div>
          )}
        </>
      )}
    </div>
  );
}
