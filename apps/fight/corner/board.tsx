// The whole list on one sheet: every champion there is. The short list stands on top, because that is the one you can take in with one look, and
// it always says the names: the gone ones first, crossed out, until fewer are open than gone. The open ones stand in colour, lane by lane, yours
// in front. Everything is as large as it can be while all of it is in sight: nobody has to scroll. "Names" prints the whole sheet in words.
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { day, LANES, LIVE, nightDate, type Lane, type Side } from '../data/facts';
import { count, results, type Own, type Pick, type Pool } from '../data/pool';
import { lapsOf, listSay, STOOD } from '../data/laps';
import { MINE } from '../data/me';
import { press } from '../live';
import { Face, SmallFace, smallSheet } from '../ui/face';
import { DomMark } from '../ui/dom';
import { cx, Line } from '../ui/kit';
import { shout } from './bits';
import { across, wide } from './letters';
import './board.css';

const GAP = 2,
  EDGE = 5,
  TAG = 34,
  LINE = 25,
  SPLIT = 4,
  FOOT = 17,
  NAMED = 48,
  SHORT: Record<Lane, string> = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', ADC: 'ADC', Support: 'SUP' };
/** How a list is printed. named: a face over its name. chip: a small face, the name beside it. word: the name alone. face: the face alone. */
type Form = 'named' | 'chip' | 'word' | 'face';
interface Way {
  form: Form /** how large a face, how much of its height stays over the name */;
  a: number;
  k: number /** a row, and all of it */;
  row: number;
  high: number /** side by side. The ones with the name beside run on like words: then these are the rows, list by list */;
  c: number;
  runs: Pick[][][] | null;
}
const TYPE: Record<number, number> = { 30: 16, 26: 15, 22: 14, 20: 14 },
  SLIM = 68,
  type = (a: number) => TYPE[a] ?? 14;
/** Two names nobody says in full. */
const call = (p: Pick) =>
  p.champ.key === 'Nunu' ? 'Nunu' : p.champ.key === 'Renata' ? 'Renata' : p.champ.name;
const brick = (p: Pick, form: Form, a: number) =>
  across(call(p), type(a), SLIM) + (form === 'chip' ? a + 10 : 12);
function run(list: Pick[], R: number, form: Form, a: number): Pick[][] {
  const out: Pick[][] = [];
  let x = Infinity;
  for (const p of list) {
    const b = brick(p, form, a);
    if (x + GAP + b > R) {
      out.push([]);
      x = -GAP;
    }
    out[out.length - 1]!.push(p);
    x += GAP + b;
  }
  return out;
}
/** Every way these lists can be printed, `R` wide. */
function ways(lists: Pick[][], R: number, forms: Form[], most = 86): Way[] {
  const out: Way[] = [],
    size = (c: number) => Math.floor((R + GAP) / c - GAP),
    all = (row: number, rows: number[]) => rows.reduce((s, n) => s + n * (row + GAP) + SPLIT, 0);
  for (const form of forms)
    if (form === 'chip' || form === 'word')
      for (const a of form === 'chip' ? [30, 26, 22, 20] : [22, 20]) {
        const runs = lists.map((l) => run(l, R, form, a)),
          row = form === 'chip' ? a : a - 2;
        out.push({
          form,
          a,
          k: 1,
          row,
          high: all(
            row,
            runs.map((r) => r.length),
          ),
          c: 0,
          runs,
        });
      }
    else
      for (let c = 4; c <= 22; c++) {
        const a = size(c);
        if (form === 'named' ? a > most || a < NAMED : a >= NAMED || a < 19) continue;
        for (const k of form === 'named' ? [0.84, 0.74, 0.64] : [1]) {
          const row = form === 'named' ? Math.round(a * k) + FOOT : a;
          out.push({
            form,
            a,
            k,
            row,
            high: all(
              row,
              lists.map((l) => Math.ceil(l.length / c)),
            ),
            c,
            runs: null,
          });
        }
      }
  return out;
}
/** What a way is worth, in points between these. The names of the short list count most, then how well one sees the faces of the long one: under 30 px every pixel counts, over 34 hardly any. */
const along = (x: number, ...p: [number, number][]) => {
  const i = Math.max(
      1,
      p.findIndex(([q]) => x <= q),
    ),
    n = x > p[p.length - 1]![0] ? p.length - 1 : i,
    [a, u] = p[n - 1]!,
    [b, v] = p[n]!;
  return u + ((Math.max(p[0]![0], Math.min(x, p[p.length - 1]![0])) - a) / (b - a)) * (v - u);
};
const best = (w: Way) =>
  w.form === 'named'
    ? along(w.a, [48, 98], [60, 103], [86, 108]) + (w.k - 0.84) * 30
    : w.form === 'chip'
      ? along(w.a, [20, 84], [22, 90], [26, 94], [30, 98])
      : w.form === 'word'
        ? 70 + w.a * 0.2
        : w.a;
const good = (w: Way) =>
  w.form === 'named'
    ? 104 + w.a * 0.2 + (w.k - 0.84) * 30
    : w.form === 'chip'
      ? 72 + w.a * 0.4
      : w.form === 'word'
        ? 40
        : along(w.a, [19, 20], [22, 60], [26, 80], [30, 95], [34, 99], [47, 108]);
const last = (w: Way) => (w.form === 'face' ? Math.min(w.a, 30) : w.form === 'chip' ? 26 : 14);
interface Cut {
  open: Way;
  shut: Way;
  split: number;
  fits: boolean;
}
/** How the two lists share the sheet, so that everything is in sight. `even`: one lane, all of one kind and with their names. `names`: words wanted. */
function cut(w: number, h: number, lanes: Pick[][], shut: Pick[], even: boolean, names: boolean): Cut {
  const R = w - EDGE * 2 - TAG - GAP,
    n = lanes.reduce((s, l) => s + l.length, 0),
    first = shut.length <= n,
    words: Form[] = ['chip', 'word'],
    forms: Form[] = even ? ['named', 'chip', 'word'] : names ? words : ['named', 'chip', 'word', 'face'];
  const opens = ways(lanes, R, forms),
    shuts = shut.length ? ways([shut], R, forms, first ? 74 : 60) : [],
    none: Way = { form: 'face', a: 30, k: 1, row: 30, high: 0, c: 1, runs: null };
  let hit: Cut | null = null,
    top = -1;
  for (const o of opens)
    for (const s of shuts.length ? shuts : [none]) {
      const used = 6 + o.high + s.high;
      if (used > h || (even && shuts.length && (s.form !== o.form || s.a !== o.a || s.k !== o.k))) continue;
      const v = even
        ? best(o)
        : names
          ? best(o) + best(s)
          : first
            ? good(o) + (shuts.length ? best(s) : 0)
            : best(o) + last(s);
      if (v > top) {
        top = v;
        hit = {
          open: o,
          shut: s,
          split: SPLIT + Math.min(9, Math.floor((h - used) / (lanes.length + 2))),
          fits: true,
        };
      }
    }
  if (hit) return hit; // too small for all of them: then it rolls, the names stay, and no face gets smaller than a thumb can bear
  const pick = (l: Way[], f: (w: Way) => boolean) => l.find(f) ?? l[l.length - 1]!;
  return {
    open: pick(opens, (x) =>
      even || names
        ? x.form === 'chip' && x.a === 26
        : first
          ? x.form === 'face' && x.a <= 34
          : x.form === 'chip' && x.a === 26,
    ),
    shut: shuts.length
      ? pick(shuts, (x) =>
          first || even || names
            ? x.form === 'chip' && x.a === (even ? 26 : 22)
            : x.form === 'face' && x.a <= 30,
        )
      : none,
    split: SPLIT,
    fits: false,
  };
}
/** What everybody calls the ones whose name does not go under a small face, and how wide the whole name is. */
const LONG: Record<string, [number, string]> = {
  Nunu: [81, 'Nunu'],
  Heimerdinger: [70, 'Heimer'],
  Renata: [68, 'Renata'],
  MissFortune: [66, 'MF'],
  TwistedFate: [66, 'TF'],
  Mordekaiser: [65, 'Morde'],
  TahmKench: [63, 'Tahm'],
  Fiddlesticks: [63, 'Fiddle'],
  Tryndamere: [62, 'Trynda'],
  AurelionSol: [62, 'ASol'],
  Cassiopeia: [58, 'Cassio'],
  Gangplank: [56, 'GP'],
};
const slim = (size: number) => size < 56,
  brief = (p: Pick, size: number) => {
    const l = LONG[p.champ.key];
    return l && size < l[0] * (slim(size) ? 0.92 : 1) + 3 ? l[1] : p.champ.name;
  };
/** From here on a face needs its own picture, smaller ones lie together on one sheet. */
const OWN = 49;
const by = (p: Pick) => {
  const g = p.gone,
    e = g?.by[0];
  return !g?.round || !e
    ? 'Gone'
    : `${e.name}, ${g.round.date === nightDate() ? `round ${g.round.inNight} tonight` : day(g.round.date)}`;
};

/** Words instead of faces for the open ones too: whoever wants that wants it tomorrow as well. */
const NAMES = 'kustom-names',
  wish = globalThis as { __NAMES?: boolean },
  wanted = () => {
    try {
      return localStorage.getItem(NAMES) === '1';
    } catch {
      return !!wish.__NAMES;
    }
  };
const want = (on: boolean) => {
  wish.__NAMES = on;
  try {
    if (on) localStorage.setItem(NAMES, '1');
    else localStorage.removeItem(NAMES);
  } catch {
    /* no storage: as long as the page lasts */
  }
};

export interface BoardProps {
  w: number;
  h: number;
  pool: Pool;
  mine: Map<string, Own> /** one lane, with the names: everybody who can go there */;
  only: Lane | null /** the lane you stand in tonight, when it is known */;
  lane: Lane | null;
  side: Side | null /** the round that just ended took them: crossed out in front of you */;
  fresh: Set<string> | null;
  onOpen: (key: string) => void;
  onLane: (l: Lane) => void;
  onRule: () => void;
}
export function Board({ w, h, pool, mine, only, lane, side, fresh, onOpen, onLane, onRule }: BoardProps) {
  const ref = useRef<HTMLDivElement>(null),
    [peek, look] = useState<{ key: string; x: number; y: number; low: boolean } | null>(null),
    [broken, fail] = useState(false),
    [names, say] = useState(wanted),
    told = pool.known,
    line = told && pool.fearless;
  const { lanes, shut } = useMemo(() => {
    const away = (p: Pick) => told && (!p.open || p.barred || (!!p.only && !!side && p.only !== side)),
      all = only ? pool.picks.filter((p) => p.lanes.includes(only)) : pool.picks,
      open = all.filter((p) => !away(p)),
      won = (p: Pick) => {
        const o = mine.get(p.champ.key);
        return o ? o.won * 100 + o.games : -1;
      };
    // yours first, the ones you won most with at the very front, then A to Z
    const sort = (picks: Pick[]) => [...picks].sort((a, b) => won(b) - won(a)),
      rows = [
        ...LANES.filter((l) => !only || l === only).map((l) => ({
          lane: l as Lane | null,
          picks: sort(open.filter((p) => p.lanes[0] === l)),
        })),
        { lane: null, picks: sort(open.filter((p) => (only ? p.lanes[0] !== only : !p.lanes.length))) },
      ].filter((r) => r.picks.length);
    return { lanes: rows, shut: all.filter(away) };
  }, [pool, mine, side, only]);
  const met = wide(pool.picks[0]?.champ.name ?? ''),
    f = useMemo(
      () =>
        cut(
          w,
          h - (line ? LINE : 3),
          lanes.map((r) => r.picks),
          shut,
          !!only,
          names,
        ),
      [w, h, line, lanes, shut, only, names, met],
    );
  const show = (t: EventTarget) => {
    const e = (t as HTMLElement).closest?.<HTMLElement>('[data-c]'),
      box = ref.current;
    if (!e || !box) {
      look(null);
      return;
    }
    if (e.dataset.c === peek?.key) return;
    const a = e.getBoundingClientRect(),
      b = box.getBoundingClientRect(),
      y = a.top - b.top;
    look({
      key: e.dataset.c!,
      x: a.left - b.left + a.width / 2,
      y: y > 50 ? y - 5 : y + a.height + 5,
      low: y <= 50,
    });
  };
  // the arrows go from face to face, whatever row they stand in
  const move = (e: KeyboardEvent) => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key],
      here = (e.target as HTMLElement).closest<HTMLElement>('[data-c]');
    if (!go || !here) return;
    e.preventDefault();
    const r = here.getBoundingClientRect(),
      mid = (q: DOMRect) => [q.left + q.width / 2, q.top + q.height / 2] as const,
      [x, y] = mid(r);
    let best: HTMLElement | null = null,
      near = Infinity;
    for (const o of ref.current!.querySelectorAll<HTMLElement>('[data-c]')) {
      const [a, b] = mid(o.getBoundingClientRect()),
        on = (a - x) * go[0]! + (b - y) * go[1]!,
        off = Math.abs((a - x) * go[1]!) + Math.abs((b - y) * go[0]!);
      if (o === here || on < 4) continue;
      const n = on + off * 4;
      if (n < near) {
        near = n;
        best = o;
      }
    }
    best?.focus();
  };
  const one = (p: Pick, x: Way, gone: boolean, first: boolean) => {
    const o = mine.get(p.champ.key),
      now = gone && fresh?.has(p.champ.key);
    return (
      <button
        key={p.champ.key}
        type="button"
        data-c={p.champ.key}
        tabIndex={first ? 0 : -1}
        className={cx('cb-one', o && 'mine', told && p.only && p.only, now && 'new')}
        style={now ? ({ '--n': [...fresh!].indexOf(p.champ.key) } as CSSProperties) : undefined}
        onClick={() => onOpen(p.champ.key)}
        aria-label={`${p.champ.name}${!told ? '' : gone ? (p.open ? ', not this round' : ', gone') : ', open'}${o ? `, you ${results(o)}` : ''}`}
      >
        {x.form !== 'word' &&
          (x.a >= OWN ? (
            <Face champ={p.champ.key} size={x.a} now />
          ) : (
            <SmallFace champ={p.champ.key} size={x.a} broken={broken} />
          ))}
        {x.form !== 'face' && (
          <span className={x.form === 'named' && slim(x.a) ? 'slim' : undefined}>
            {x.runs ? call(p) : brief(p, x.a)}
          </span>
        )}
      </button>
    );
  };
  const n = shut.length,
    first = n > 0 && n <= lanes.reduce((s, r) => s + r.picks.length, 0),
    p = peek && pool.picks.find((x) => x.champ.key === peek.key),
    o = p && mine.get(p.champ.key);
  /** One list, cut the way it was decided, with its tag on the left. */
  const part = (
    x: Way,
    i: number,
    picks: Pick[],
    gone: boolean,
    tag: (high: number) => ReactNode,
    key: string,
    label: string,
    my?: boolean | null,
  ) => {
    const rows = x.runs?.[i],
      high = (rows ? rows.length : Math.ceil(picks.length / x.c)) * (x.row + GAP) - GAP;
    return (
      <section
        key={key}
        className={cx(
          'cb-lane',
          x.form,
          gone && 'cb-shut',
          gone && (x.form !== 'face' || x.a >= 30) && 'cross',
          my && 'my',
        )}
        style={
          {
            marginBottom: f.split,
            '--up': `${-Math.round((1 - x.k) * 42)}%`,
            '--a': `${x.a}px`,
            '--type': `${type(x.a)}px`,
          } as CSSProperties
        }
        aria-label={label}
      >
        {tag(high)}
        {rows ? (
          <div className="cb-flow">
            {rows.map((r, j) => (
              <div key={j} className={cx('cb-run', j === rows.length - 1 && 'end')} style={{ height: x.row }}>
                {r.map((c, k) => one(c, x, gone, !j && !k))}
              </div>
            ))}
          </div>
        ) : (
          <div className="cb-grid" style={{ gridTemplateColumns: `repeat(${x.c},1fr)`, gridAutoRows: x.row }}>
            {picks.map((c, j) => one(c, x, gone, !j))}
          </div>
        )}
      </section>
    );
  };
  const away =
    n > 0 &&
    part(
      f.shut,
      0,
      shut,
      true,
      (high) => (
        <button
          type="button"
          className={cx('cb-tag gone', high < 38 && 'flat')}
          style={{ width: TAG }}
          onClick={onRule}
          aria-label={`${n} ${pool.rule ? 'not this round' : 'gone'}. The rule.`}
        >
          {high >= 38 && <b>{n}</b>}
          <span>{pool.rule ? 'OUT' : 'GONE'}</span>
        </button>
      ),
      'gone',
      pool.rule ? 'Not this round' : 'Gone',
    );
  return (
    <div
      ref={ref}
      className="cb"
      style={{ minHeight: h }}
      onPointerOver={(e) => {
        if (e.pointerType === 'mouse') show(e.target);
      }}
      onPointerLeave={() => look(null)}
      onFocus={(e) => {
        if ((e.target as HTMLElement).matches(':focus-visible')) show(e.target);
      }}
      onBlur={() => look(null)}
      onKeyDown={move}
    >
      <img src={smallSheet()} alt="" style={{ display: 'none' }} onError={() => fail(true)} />
      {first && away}
      {lanes.map((r, i) =>
        part(
          f.open,
          i,
          r.picks,
          false,
          (high) =>
            r.lane ? (
              <button
                type="button"
                className={cx('cb-tag', high < 38 && 'flat')}
                style={{ width: TAG }}
                onClick={() => onLane(r.lane!)}
                aria-label={`${r.lane}: ${r.picks.length}${told ? ' open' : ''}. ${only ? 'Back to all.' : 'Show them large.'}`}
              >
                {high >= 38 && <b>{r.picks.length}</b>}
                <span>{SHORT[r.lane]}</span>
                {high >= 46 && <i aria-hidden="true">{only ? '‹' : '›'}</i>}
              </button>
            ) : (
              <span className={cx('cb-tag', high < 38 && 'flat')} style={{ width: TAG }}>
                <b>{r.picks.length}</b>
                {only && high >= 38 && <span>ALSO</span>}
              </span>
            ),
          r.lane ?? '-',
          r.lane ?? (only ? `Also ${only}` : 'Any lane'),
          r.lane && r.lane === lane,
        ),
      )}
      {!first && away}
      {line && (
        <div className="cb-foot" style={{ height: LINE - 3 }}>
          <b>
            {w >= 520 && `Fearless ${lapsOf().now.no}. `}
            {!n
              ? 'Nothing is gone yet.'
              : pool.anew
                ? `New list since round ${pool.anew.inNight}.`
                : `Gone ${pool.words.when}.`}
          </b>
          <span>
            {mine.size > 0 ? (
              <>
                <i className={names ? 'full' : undefined} />
                {w < 400 ? 'yours' : 'played by you'}
              </>
            ) : w < 380 ? (
              ''
            ) : (
              'Ten go every round'
            )}
          </span>
          {!only && (
            <button
              type="button"
              aria-pressed={names}
              onClick={() => {
                want(!names);
                say(!names);
                look(null);
              }}
            >
              {names ? 'Faces' : 'Names'}
            </button>
          )}
          <button type="button" onClick={onRule}>
            The rule
          </button>
        </div>
      )}
      {p && (
        <div
          className={cx('cb-peek', !p.open && told && 'gone')}
          style={{
            left: Math.max(76, Math.min(w - 76, peek.x)),
            top: peek.y,
            transform: `translate(-50%,${peek.low ? '0' : '-100%'})`,
          }}
          aria-hidden
        >
          <b>{p.champ.name}</b>
          <span>
            {told && !p.open
              ? by(p)
              : told && p.barred
                ? 'Not this round'
                : o
                  ? `You: ${results(o)}`
                  : told
                    ? 'Open'
                    : ''}
          </span>
        </div>
      )}
    </div>
  );
}

/** The rule in one sentence, the other way of counting, and for a host the way to open all of them again. */
export function Rule({ pool, onClose }: { pool: Pool; onClose: () => void }) {
  const [sure, ask] = useState(false),
    [busy, wait] = useState(false),
    [wrong, say] = useState<string | null>(null),
    group = (globalThis as { __FIGHT?: { env?: { group?: string } } }).__FIGHT?.env?.group,
    host = !!LIVE?.admin && !!group && pool.fearless && pool.known;
  const over = () => {
    wait(true);
    say(null);
    void press({ url: '/api/admin/fearless/reset', body: { groupId: group } }).then((x) => {
      wait(false);
      if (x) say(x);
      else onClose();
    });
  };
  const { now, done } = lapsOf(),
    last = done[done.length - 1],
    me = (id: string, name: string) => (id === MINE ? 'You' : name),
    lead = [now.mvp, ...now.lanes].flatMap((s, i) => (s ? [{ s, lane: i ? LANES[i - 1]! : undefined }] : []));
  return (
    <div className="cp-card-sheet cb-sheet" role="dialog" aria-label="The fearless list">
      <div>
        <Line size={52} min={60} max={120}>
          {shout(pool.fearless ? `Fearless ${now.no}` : 'Normal')}
        </Line>
        <p>
          {pool.fearless
            ? `${pool.words.rule} ${listSay(pool).join('')}`
            : 'Nothing is banned while the group plays Normal.'}
        </p>
        {pool.fearless && lead.length > 0 && (
          <>
            <h4>The best so far</h4>
            <p className="cb-how">
              Everybody started this Fearless at 0. Win and play better than the one opposite you, and you
              take about 8 from them. A lane takes at least {STOOD} rounds in it. The star is the MVP: all
              lanes, at least half of the rounds, and 8 more for every round they were the MVP of.
            </p>
            <ul className="cb-lead">
              {lead.map(({ s, lane }) => (
                <li key={lane ?? 'mvp'} className={cx(s.player === MINE && 'me')}>
                  <DomMark size={34} lane={lane} label={lane ?? 'MVP'} />
                  <b>{me(s.player, s.name)}</b>
                  <em>{s.score}</em>
                </li>
              ))}
            </ul>
          </>
        )}
        {pool.fearless && last?.mvp && (
          <p>
            The MVP of Fearless {last.no}: {me(last.mvp.player, last.mvp.name)}.
          </p>
        )}
        {pool.fearless && pool.known && (
          <p>
            Counted out of the rounds you really played. When a round brings back three champions that were
            gone, a new list has begun.
          </p>
        )}
        {pool.other && (host || pool.other.to === 'played') && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              count(pool.other!.to);
              onClose();
            }}
          >
            {pool.other.to === 'site'
              ? `Count since the last reset: ${pool.other.gone} gone`
              : `Count by your rounds: ${pool.other.gone} gone`}
          </button>
        )}
        {host &&
          (sure ? (
            <div className="cb-sure">
              <b>Open all {pool.picks.length} again, for everybody? It is posted in Discord too.</b>
              <span>
                <button type="button" className="btn red" disabled={busy} onClick={over}>
                  {busy ? 'One moment' : 'Yes, start over'}
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => ask(false)}>
                  No
                </button>
              </span>
            </div>
          ) : (
            <button type="button" className="btn gold" onClick={() => ask(true)}>
              Host: start the list over
            </button>
          ))}
        {wrong && (
          <p role="alert" className="cb-wrong">
            {wrong}
          </p>
        )}
      </div>
      <button type="button" className="btn gold cp-shut" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
