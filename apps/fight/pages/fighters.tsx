// The fighters. Nobody known yet: the wall asks which one you are, and a press on your name is the answer, once. One person stands huge on the blue paper, everybody hangs on the wall beside them: the better somebody
// is, the bigger their picture. Moving over the wall (mouse, arrows, thumb) swaps them in the same instant. Pick somebody and
// the next one you touch stands against them; press that one and the tale of the tape opens.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cx, type Side } from '../ui/kit';
import { DomMark } from '../ui/dom';
import { useKept } from '../ui/kept';
import { Bake, picture, ready, sheet } from '../ui/paint';
import { become, choose, TAPPED } from '../data/me';
import { go } from '../ui/shell';
import { askWho } from '../ui/who';
import { holder, player, rivals, type Look, type Player } from '../data/facts';
import {
  AIR,
  artFile,
  As,
  askFirst,
  bust,
  bustFile,
  Called,
  calm,
  canvas,
  chosen,
  domOf,
  dprOf,
  faceOf,
  faceTo,
  facing,
  firstRival,
  find,
  Fit,
  Men,
  meNow,
  metOf,
  nowAs,
  nth,
  opening,
  pageOf,
  Pasted,
  Points,
  printed,
  putBust,
  roundSay,
  shot,
  shout,
  standing,
  tallyOf,
  tapeOf,
  tear,
  times,
  usePictures,
  usOf,
  useStage,
  WALL,
  whose,
  type Cell,
  type Facing,
  type Pt,
  type Row,
  type Spot,
} from './fighters-kit';
import './fighters.css';
import { sound } from '../sound/sound';
import { tick } from '../sound/hands';
export { FighterPage } from './fighters-page';
export { Tape } from './fighters-tape';

/* ------------------------------------------------------------------ where everything hangs */

const ANY = '?'; // whoever comes
type Sort = 'place' | 'name' | 'met';
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Everything on the wall is measured from the upper left corner of the part that rolls. */
interface Plan {
  tall: boolean;
  W: number;
  H: number /** the blue paper */;
  A: number;
  B: number;
  edge: Pt[];
  rows: Row[];
  cells: Cell[];
  head: Box | null;
  tools: Box;
  roll: Box & { full: number };
  labels: { y: number; text: string }[];
}

/** `n` people in rows of at most `most`, the rows as even as they get. */
const share = (n: number, most: number) => {
  if (n < 1) return [];
  const k = Math.ceil(n / most);
  return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
};
const BAR = 62,
  TOOLS = 46,
  within = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** However many people there are: names stay readable, and what has no room rolls. By place the first four are big, then five, then everybody else; whoever has under ten rounds hangs below. */
function planOf(
  W: number,
  H: number,
  ids: string[],
  by: { sort: Sort; found: boolean; finding: boolean; note?: string },
): Plan {
  const tall = H > W * 1.05 || W < 760,
    B = tall ? (by.finding ? 0 : Math.round(Math.max(316, H * 0.47))) : H,
    top = W * 0.532,
    bot = W * 0.486,
    left = tall ? 0 : Math.round(top + Math.max(14, W * 0.011)),
    right = tall ? 0 : Math.max(12, W * 0.01);
  const head: Box | null = tall ? null : { x: left, y: H * 0.034, w: W - left - right, h: H * 0.07 },
    tools: Box = tall
      ? { x: 6, y: B + 7, w: W - 12, h: TOOLS }
      : { x: left, y: head!.y + head!.h + H * 0.016, w: head!.w, h: TOOLS },
    ry = tools.y + TOOLS + (tall ? 0 : 4),
    roll = { x: left, y: ry, w: W - left, h: H - ry - (tall && !by.finding ? BAR : 0) };
  const pad = tall ? 5 : 0,
    w = roll.w - pad * 2 - (tall ? 0 : right + 6),
    most = tall ? Math.max(4, Math.floor(w / 95)) : within(Math.floor(w / 96), 5, 7),
    gap = tall ? 14 : 12,
    ranked = by.sort === 'place' && !by.found,
    K = ranked ? ids.filter((id) => player(id).rank !== null).length : 0;
  const bill = ranked
      ? [
          Math.min(4, K),
          ...(tall ? share(K - 4, most) : [Math.min(5, Math.max(0, K - 4)), ...share(K - 9, most)]),
        ].filter((n) => n > 0)
      : [],
    groups = [...bill, ...share(ids.length - K, by.found ? Math.max(4, most) : most)];
  const wide = groups.map((c, i) =>
      Math.min(
        w / c,
        by.found ? Math.max(tall ? 118 : 150, w / 4) : ranked && !i && K ? w / 3 : w / (tall ? most : 5),
      ),
    ),
    name = wide.map((cw) => (tall ? 38 : Math.round(within(cw * 0.27, 38, 46)))),
    face = wide.map((cw, i) => cw * (tall ? 0.74 : ranked && i < 2 ? 0.62 : 0.66)),
    sum = (l: number[]) => l.reduce((a, b) => a + b, 0),
    n = bill.length;
  // the Board is seen whole if that goes without tiny faces, else nobody shrinks and it rolls; when everything fits there is room to grow
  const fits = (k: number) => (k < 0.72 ? 1 : Math.min(1, k));
  const seen = roll.h - 26,
    all = sum(face),
    lines = sum(name) + groups.length * gap + 40,
    grow = tall
      ? 1
      : all + lines < seen
        ? Math.min(1.3, (seen - lines) / all)
        : n
          ? fits((seen - sum(name.slice(0, n)) - n * gap) / sum(face.slice(0, n)))
          : 1;
  const rows: Row[] = [],
    labels: Plan['labels'] = [];
  let y = tall ? 16 : 24,
    i = 0;
  if (by.note) {
    labels.push({ y: 6, text: by.note });
    y += tall ? 40 : 48;
  }
  groups.forEach((c, r) => {
    if (ranked && r === n) {
      labels.push({ y: y + (r ? 4 : -10), text: 'Under ten rated rounds. Ten, and you are on the Board.' });
      y += r ? 50 : 34;
    }
    const cw = wide[r]!,
      h = face[r]! * grow,
      from = pad + (by.found || (ranked && r >= n) ? 0 : (w - cw * c) / 2);
    rows.push({
      x: from,
      y,
      w: cw * c,
      h,
      name: name[r]!,
      plain: by.found ? cw < 150 : !ranked || r > 1 || tall,
      cells: ids
        .slice(i, i + c)
        .map((id, k) => ({ id, n: i + k, x: from + k * cw, y, w: cw, h, name: name[r]! })),
    });
    i += c;
    y += h + name[r]! + gap;
  });
  return {
    tall,
    W,
    H,
    A: tall ? W : top + (bot - top) * 0.4,
    B,
    edge: tall
      ? [
          [-12, B - 5],
          [W + 12, B - 13],
        ]
      : [
          [top, -12],
          [bot, H + 12],
        ],
    rows,
    cells: rows.flatMap((r) => r.cells),
    head,
    tools,
    roll: { ...roll, full: y + 8 },
    labels,
  };
}
/** Where the names are pasted. The paintings stand behind these strips, so nobody's face slips under one. */
const billOf = ({ tall, H, B }: Plan) => {
  const nh = tall ? B * 0.18 : H * 0.155,
    ha = tall ? 34 : H * 0.06,
    h2 = tall ? 36 : H * 0.06,
    h3 = tall ? 0 : H * 0.052,
    dy = tall ? 10 : H * 0.011;
  return { nh, ha, h2, h3, dy, y: tall ? B - nh - ha - h2 - 39 : H - nh - ha - h2 - h3 - dy - 94 };
};
const twoOf = ({ tall, H, B }: Plan) => {
  const nh = tall ? B * 0.145 : H * 0.115;
  return { nh, y: tall ? B - nh - 34 : H * 0.735 };
};
/** Where the big ones stand: alone in the middle, or two of them over a tear that runs from corner to corner. */
function spots(p: Plan, two: boolean): [Spot, Spot | null] {
  const { A, B, tall, W } = p,
    w = tall ? W : W * 0.59,
    h = B + (tall ? 20 : 0),
    k = tall ? B / 640 : B / 778;
  if (!two)
    return [
      {
        side: 'blue',
        w,
        h,
        at: tall ? [A * 0.56, B * 0.33] : [A * 0.6, B * 0.335],
        r: tall ? B * 0.17 : Math.min(B * 0.16, A * 0.175),
        most: 0.96 * k,
        floor: billOf(p).y + billOf(p).nh * 0.7,
        clear: billOf(p).y,
      },
      null,
    ];
  const r = tall ? Math.min(B * 0.14, A * 0.15) : Math.min(B * 0.14, A * 0.155),
    { y, nh } = twoOf(p);
  return [
    { side: 'blue', w, h, at: [A * 0.27, B * (tall ? 0.28 : 0.27)], r, most: 0.8 * k, floor: y + nh * 0.7 },
    {
      side: 'red',
      w,
      h,
      at: [A * (tall ? 0.71 : 0.72), B * (tall ? 0.4 : 0.43)],
      r,
      most: 0.8 * k,
      floor: y + nh * 0.4,
      on: redPaper(p),
    },
  ];
}
/** The second one's paper: torn from corner to corner. */
const papers = new WeakMap<Plan, { line: Pt[]; core: Pt[] }>();
const redTear = (p: Plan) => {
  let t = papers.get(p);
  if (!t) {
    const w = p.tall ? p.W : p.W * 0.59,
      h = p.tall ? p.B + 20 : p.H,
      e: Pt[] = [
        [p.A * 0.72, -14],
        [p.A * 0.53, h * 0.4],
        [p.A * 0.2, h + 14],
      ],
      rest: Pt[] = [
        [w + 60, h + 20],
        [w + 60, -20],
      ];
    t = {
      line: [...tear(e, 91, 0.8), ...rest],
      core: [
        ...tear(
          e.map(([x, y]) => [x - 10, y - 4] as Pt),
          97,
          0.9,
        ),
        ...rest,
      ],
    };
    papers.set(p, t);
  }
  return t;
};
const redPaper = (p: Plan) => redTear(p).line;

/* ------------------------------------------------------------------ the pieces */

/** They land on the paper: their shadow runs in from far while they come down, then they sit. */
const land = (e: HTMLElement, from: number, ms = 240) =>
  e.animate(
    [{ transform: `scale(${from})` }, { transform: 'scale(.982)', offset: 0.6 }, { transform: 'none' }],
    { duration: ms, easing: 'cubic-bezier(.2,.75,.25,1)' },
  );
function Man({
  who,
  as: key,
  spot,
  label,
}: {
  who: string /** the champion */;
  as: string;
  spot: Spot;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null),
    ok = usePictures([artFile(key)]);
  useLayoutEffect(() => {
    const e = host.current!,
      s = shot(key, spot);
    if (!s) {
      e.replaceChildren();
      return;
    }
    e.replaceChildren(s.shade, s.man);
    if (calm()) return;
    const side = spot.side === 'blue' ? 1 : -1;
    land(s.man, 1.15);
    s.shade.animate(
      [
        { transform: `translate(${90 * side}px,64px) scale(1.2)`, opacity: 0.25 },
        { transform: `translate(${6 * side}px,5px)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${11 * side}px,9px)` },
      ],
      { duration: 240, easing: 'cubic-bezier(.2,.75,.25,1)' },
    );
  }, [who, key, ok, spot]);
  return <div ref={host} className={cx('ft-man', spot.side)} role="img" aria-label={label} />;
}

const EDGE = 5,
  GOLD = '#ffc629',
  zoomOf = (p: Plan) => (p.tall ? 1.14 : 1);
/** Whoever you point at steps out of the row: the same picture, a little bigger, with a coloured edge. Nothing else about it changes. */
function Cursor({
  cell,
  champ: key,
  side,
  tag,
  still,
  plain,
  zoom,
}: {
  cell: Cell /** whom they hang there as */;
  champ: string;
  plain?: boolean;
  side: Side;
  zoom: number /** first or second, when there are two */;
  tag?: string;
  still?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    { x, y, w, h } = cell,
    ok = usePictures([bustFile(key, w, h, zoom)]),
    at = (k: number) => `translate(${x}px,${y}px) scale(${k})`,
    edge = !tag ? GOLD : side === 'blue' ? '#19e3ff' : '#ff5a36';
  useLayoutEffect(() => {
    const e = host.current!,
      d = dprOf(),
      mx = w * AIR.x + 2,
      my = h * AIR.t + 2,
      c = canvas((w + mx * 2) * d, (h + my) * d),
      g = c.getContext('2d')!;
    g.scale(d, d);
    putBust(g, bust(key, 'blue', w, h, d, edge, EDGE, zoom), mx, my, w, h);
    c.style.cssText = `width:${w + mx * 2}px;height:${h + my}px;margin:${-my}px 0 0 ${-mx}px`;
    e.replaceChildren(c);
    if (!calm() && !still)
      e.animate([{ transform: at(1) }, { transform: at(1.1), offset: 0.55 }, { transform: at(1.06) }], {
        duration: 170,
        easing: 'ease-out',
      });
  }, [cell, key, edge, ok]);
  return (
    <div className="ft-cursor" aria-hidden="true">
      <div
        ref={host}
        className="ft-chip"
        style={{ transform: at(1.06), transformOrigin: `${w / 2}px ${h}px` }}
      />
      {tag && (
        <b className={cx('ft-tag', side)} style={{ transform: `translate(${x + 2}px,${y - 4}px)` }}>
          {tag}
        </b>
      )}
      {cell.name > 0 && (
        <span
          className={cx('ft-name', side)}
          style={{ left: cell.x + 2, top: cell.y + cell.h + 1, width: cell.w - 4, height: cell.name - 2 }}
        >
          <Called id={cell.id} w={cell.w - 12} h={cell.name - 2} poster={!plain} />
        </span>
      )}
    </div>
  );
}

/** The paper of the wall. Painted once, like the rows on it: nothing of it changes while you move over it. */
const Ground = memo(function Ground({ plan }: { plan: Plan }) {
  const { W, H, edge, tall } = plan,
    x0 = tall ? 0 : Math.floor(Math.min(edge[0]![0], edge[1]![0]) - 40),
    y0 = tall ? Math.floor(plan.B - 40) : 0,
    w = W - x0,
    h = H - y0,
    off = (p: Pt[]): Pt[] => p.map(([x, y]) => [x - x0, y - y0]);
  const rest: Pt[] = tall
    ? [
        [W + 20, H + 20],
        [-20, H + 20],
      ]
    : [
        [W + 20, H + 20],
        [W + 20, -20],
      ];
  return (
    <Bake
      className="ft-ground"
      w={w}
      h={h}
      style={{ left: x0, top: y0 }}
      on={[W, H, plan.B]}
      draw={(g) => {
        const line = tear(edge, 41, 0.75),
          core = tear(
            edge.map(([x, y]) => (tall ? [x, y - 7] : [x - 9, y]) as Pt),
            47,
            0.85,
          );
        printed(g, 'red', w, h, {
          shape: off([...line, ...rest]),
          core: off([...core, ...rest]),
          stops: [
            [0, '#ffd21a'],
            [0.3, '#ffab17'],
            [0.7, '#ff6a1a'],
            [1, '#f1321f'],
          ],
          sun: [w * 0.62, tall ? h * 0.2 : h * 0.1],
          n: 30,
          step: tall ? 7 : 11,
          dots: [0.3, 1.5],
          ink: '#c21a12',
          fold: 0.35,
        });
      }}
    />
  );
});
const Rows = memo(function Rows({ plan, one }: { plan: Plan; one: string | null }) {
  return (
    <>
      {plan.rows.map((r, i) => (
        <Men key={i} row={r} i={Math.min(i, 5)} tall={plan.tall} mark={holder.player} one={one} />
      ))}
    </>
  );
});
/* ------------------------------------------------------------------ the page */

/** The big pictures that belong to somebody on the wall: their own, or the two of them when somebody is chosen. */
const bigOf = (id: string, one: string | null): string[] => {
  const f = one && one !== id ? facing(one, id) : null;
  return f ? [f.theirs.key, f.mine.key] : [faceOf(id)];
};
/** The big picture of whoever the mouse is on may still be on its way. Until it is here the poster keeps the one before, name and all: never an empty sheet, never a name beside somebody else's champion. With two of them both wait for both. A picture that is slow or does not come is waited for no longer than `most`. `one` = whoever already stands on the other side. */
function usePosted(id: string, one: string | null, most = 700) {
  const files = bigOf(id, one).map(artFile),
    key = files.join(),
    here = files.every((f) => ready(f)),
    held = useRef(id),
    [, again] = useState(0);
  if (here) held.current = id;
  useEffect(() => {
    if (here) return;
    let live = true;
    const show = () => {
        if (live) {
          live = false;
          held.current = id;
          again((n) => n + 1);
        }
      },
      t = setTimeout(show, most);
    void Promise.allSettled(files.map(picture)).then(show);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [id, key, here]);
  return here || held.current === one ? id : held.current;
}
/** How the wall was left: sorted like this, rolled this far. Whoever comes back finds it like that. */
const left: { sort: Sort; at: number } = { sort: 'place', at: 0 };
/** "Just looking": the wall does not ask again before the tab is closed. */
const box = globalThis as { __LOOK?: boolean };
export function Fighters() {
  const [ref, { w: W, h: H }] = useStage<HTMLDivElement>(),
    [{ one, at }, set] = useState(() => {
      opening('wall');
      return chosen.now;
    }),
    now = useRef(chosen.now),
    wheel = useRef(0),
    keys = useRef(false);
  const [q, ask] = useKept('ft.q', ''),
    [sort, order] = useState(left.sort),
    [typing, type] = useState(false),
    field = useRef<HTMLInputElement>(null),
    [looking, look] = useState(!!box.__LOOK),
    asking = askFirst() && !looking && !one,
    asks = useRef(asking),
    me = meNow()?.id ?? null,
    who = one ?? me,
    by = sort === 'met' && !who ? 'place' : sort;
  const hits = useMemo(() => find(q), [q]),
    met = by === 'met' && who ? metOf(who) : null,
    small = W < 760 || H > W * 1.05,
    finding = small && typing;
  const ids = useMemo(
    () =>
      (
        hits ??
        (by === 'name'
          ? [...WALL].sort((a, b) =>
              a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }),
            )
          : met
            ? WALL.filter((p) => p.id !== who).sort((a, b) => (met.get(b.id) ?? 0) - (met.get(a.id) ?? 0))
            : WALL)
      ).map((p) => p.id),
    [hits, by, met],
  );
  asks.current = asking;
  const note = asking
      ? hits
        ? undefined
        : small
          ? 'Which one are you? Press your name, once.'
          : 'Press your name, once. No account needed.'
      : met && !hits
        ? who === me
          ? 'How many rounds you were both in'
          : `How many rounds ${player(who!).name} was in with them`
        : undefined,
    plan = useMemo(
      () => (W ? planOf(W, H, ids, { sort: by, found: !!hits, finding, note }) : null),
      [W, H, ids, by, finding, note],
    );
  const change = useCallback((n: typeof chosen.now) => {
    chosen.now = now.current = n;
    set(n);
  }, []);
  const land1 = useCallback(
    (id: string) => {
      const s = now.current;
      if (id === s.at || id === s.one || id === ANY) return;
      change({ ...s, at: id });
    },
    [change],
  );
  /** The wall asked who you are: a press is the answer. Else it opens their page, your own one when it is you. When somebody is chosen already, it opens the two of them. */
  const pick = useCallback((id: string) => {
    sound.unlock();
    const s = now.current;
    if (id === ANY) {
      spin();
      return;
    }
    if (asks.current) {
      sound.play('set');
      become(id);
      return;
    }
    if (!s.one || id === s.one) {
      go(id === meNow()?.id ? 'you' : pageOf(player(id).name).slice(1));
    } else go(tapeOf(player(s.one).name, player(id).name).slice(1));
  }, []);
  const lock = useCallback(
    (id: string) => {
      sound.unlock();
      const foe = firstRival(id);
      change({ one: id, at: foe });
      ask('');
      requestAnimationFrame(() => shown.current(foe));
    },
    [change],
  );
  const free = useCallback(() => {
    const s = now.current;
    if (s.one) {
      change({ one: null, at: s.one });
      requestAnimationFrame(() => shown.current(s.one!));
    }
  }, [change]);
  /** Whoever comes: the wall runs, slows down, lands. */
  const spin = useCallback(() => {
    clearTimeout(wheel.current);
    const n = 15;
    let i = 0;
    const step = () => {
      let id = now.current.at;
      while (id === now.current.at || id === now.current.one)
        id = WALL[Math.floor(Math.random() * WALL.length)]!.id;
      i += 1;
      land1(id);
      tick(n - i);
      if (i < n) wheel.current = window.setTimeout(step, 46 + (i / n) ** 3 * 290);
      else shown.current(id);
    };
    calm() ? ((i = n - 1), step()) : step();
  }, [land1]);
  useEffect(() => () => clearTimeout(wheel.current), []);
  // a name is typed: the first one who fits stands there at once
  useEffect(() => {
    if (hits?.length && !hits.some((p) => p.id === now.current.at)) {
      const f = hits.find((p) => p.id !== now.current.one);
      if (f) land1(f.id);
    }
    roll.current?.scrollTo({ top: 0 });
  }, [hits]);

  const cells = plan?.cells ?? [],
    cellOf = (id: string) => cells.find((c) => c.id === id),
    plainOf = (id: string) => plan?.rows.find((r) => r.cells.some((c) => c.id === id))?.plain;
  // letters go into the search field and arrows over the wall from the first moment, wherever the focus is
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      keys.current = true;
      if (!plan || e.altKey || e.ctrlKey || e.metaKey) return;
      const typed = e.target === field.current,
        dir = (
          { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
            string,
            Pt
          >
        )[e.key];
      if (dir && !(typed && dir[0])) {
        const all = plan.cells,
          c = all.find((x) => x.id === now.current.at) ?? all[0];
        if (!c) return;
        e.preventDefault();
        clearTimeout(wheel.current);
        let next = dir[0]
          ? all[(c.n + dir[0] + all.length) % all.length]!
          : below(plan, c, dir[1], now.current.one);
        if (next.id === now.current.one) next = all[(next.n + (dir[0] || dir[1]) + all.length) % all.length]!;
        land1(next.id);
        shown.current(next.id);
        if (document.activeElement?.hasAttribute('data-man'))
          document.querySelector<HTMLElement>(`[data-man="${next.id}"]`)?.focus({ preventScroll: true });
      } else if (e.key === 'Escape') {
        if (q) ask('');
        else free();
      } else if (
        e.key === 'Enter' &&
        (typed ? plan.cells.length > 0 : document.activeElement === document.body || !document.activeElement)
      ) {
        e.preventDefault();
        field.current?.blur();
        pick(now.current.at);
      } else if (
        !typed &&
        e.key.length === 1 &&
        /[\p{L}\p{N}]/u.test(e.key) &&
        !(e.target as Element).closest?.('input,textarea,select')
      )
        field.current?.focus({ preventScroll: true });
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [plan, land1, pick, free, q]);

  // whoever stands there big walks over to the next page as that champion
  useLayoutEffect(() => {
    const k = bigOf(at, one);
    standing([at, k[0]!], ...(one ? [[one, k[1]!] as [string, string]] : []));
  }, [one, at]);
  // what comes next is painted while nothing happens, so the next step costs nothing: the neighbours, as the ones they hang there as. Two of them are two pictures, so then it is fewer neighbours
  const spot = useMemo(
    () => (plan ? spots(plan, !!one) : null),
    [plan?.A, plan?.B, plan?.tall, plan?.W, plan?.H, !!one],
  );
  useEffect(() => {
    if (!plan || !spot || finding) return;
    const c = cellOf(at);
    if (!c) return;
    const near = [
        c,
        ...plan.cells
          .filter((x) => x.id !== one && x.id !== at)
          .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))
          .slice(0, one ? (dprOf() > 1 ? 3 : 6) : dprOf() > 1 ? 5 : 8),
      ],
      jobs = near.flatMap((x, n) =>
        bigOf(x.id, one).map((key, k) => ({ x, n, key, on: one && !k ? spot[1]! : spot[0] })),
      );
    let i = 0,
      id = 0,
      live = true;
    const idle = (f: () => void) =>
        'requestIdleCallback' in window
          ? requestIdleCallback(f, { timeout: 400 })
          : (setTimeout(f, 40) as unknown as number),
      stop = (n: number) => ('cancelIdleCallback' in window ? cancelIdleCallback(n) : clearTimeout(n));
    const work = () => {
      const job = jobs[i++];
      if (!job || !live) return;
      const { x, n, key, on } = job,
        file = artFile(key);
      const paint = () => {
        if (!live) return;
        shot(key, on);
        if (!one) bust(key, 'blue', x.w, x.h, dprOf(), GOLD, EDGE, zoomOf(plan));
        id = idle(work);
      };
      if (ready(file)) paint();
      else if (n < 5)
        void picture(file)
          .catch(() => {})
          .then(() => {
            if (live) id = idle(paint);
          });
      else id = idle(work); // pictures that are not here yet are only fetched for the nearest ones
    };
    id = idle(work);
    return () => {
      live = false;
      stop(id);
    };
  }, [plan, spot, at, one, finding]);
  // with a mouse everybody in sight is one move away: their pictures are fetched ahead, two at a time, and painted when it comes to them. Not on a phone, not for somebody who saves data.
  useEffect(() => {
    if (
      !plan ||
      plan.tall ||
      !matchMedia('(hover:hover) and (pointer:fine)').matches ||
      (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    )
      return;
    let live = true;
    const files = [
        ...new Set(
          plan.cells
            .filter((c) => c.id !== one && c.y + c.h * 0.6 < plan.roll.h)
            .flatMap((c) => bigOf(c.id, one))
            .map(artFile),
        ),
      ],
      next = () => {
        let f = files.shift();
        while (f && ready(f)) f = files.shift();
        if (f && live)
          void picture(f)
            .catch(() => {})
            .then(next);
      },
      t = setTimeout(() => {
        next();
        next();
      }, 900);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [plan, one]);
  // the wall rolls to whoever the arrows, the chance or a rivalry chose; it never moves under a finger
  const roll = useRef<HTMLDivElement>(null),
    shown = useRef<(id: string) => void>(() => {}),
    rolls = useRef(0);
  shown.current = (id) => {
    const e = roll.current,
      c = cellOf(id);
    if (!e || !c || (c.y - 14 >= e.scrollTop && c.y + c.h + c.name <= e.scrollTop + e.clientHeight)) return;
    e.scrollTo({ top: c.y - (e.clientHeight - c.h - c.name) / 2, behavior: calm() ? 'auto' : 'smooth' });
  };
  useLayoutEffect(() => {
    if (plan && roll.current && left.at) roll.current.scrollTop = left.at;
  }, [!!plan]);
  const press = useRef({ was: '', touch: false }),
    trail = useRef({ x: 0, y: 0, t: 0, wait: 0 }),
    tall = !!plan?.tall,
    under = (e: React.PointerEvent) => (e.target as Element).closest<HTMLElement>('[data-man]')?.dataset.man;
  // a mouse lands by moving, a thumb by a tap (until it lets go it may want to roll). On the way out to the buttons on the left a mouse crosses other faces: while it runs that way nobody else lands.
  const ears = {
    onPointerDown: (e: React.PointerEvent) => {
      sound.unlock();
      keys.current = false;
      press.current = { was: now.current.at, touch: e.pointerType !== 'mouse' };
      const id = under(e);
      if (id && !press.current.touch) land1(id);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const t = trail.current,
        dx = e.clientX - t.x,
        dy = e.clientY - t.y,
        dt = e.timeStamp - t.t,
        out = !tall && dt < 90 && dx < 0 && -dx > Math.abs(dy) * 1.2 && -dx > dt * 0.4;
      t.x = e.clientX;
      t.y = e.clientY;
      t.t = e.timeStamp;
      clearTimeout(t.wait);
      const id = under(e);
      if (!id || performance.now() - rolls.current < 160) return;
      clearTimeout(wheel.current);
      if (out) t.wait = window.setTimeout(() => land1(id), 140);
      else land1(id);
    },
    onPointerLeave: () => clearTimeout(trail.current.wait),
    onScroll: () => {
      rolls.current = performance.now();
      left.at = roll.current?.scrollTop ?? 0;
    },
  };
  const big = usePosted(at, one),
    a = player(one ?? big),
    b = one ? player(big) : null,
    two = one ? facing(one, big) : null,
    as = nowAs(a.id),
    tally = useMemo(() => new Map(one ? rivals(one).map((r) => [r.player, r.tally]) : []), [one]),
    between = b ? tally.get(b.id) : undefined,
    sorted = (s: Sort) => {
      sound.unlock();
      left.sort = s;
      left.at = 0;
      order(s);
      ask('');
      roll.current?.scrollTo({ top: 0 });
    };
  return (
    <div ref={ref} className={cx('ft-select', tall && 'tall', one && 'two')}>
      {plan && spot && (
        <>
          <Bake
            w={tall ? W : W * 0.6}
            h={tall ? plan.B + 20 : H}
            on={[W, H, plan.B, !!one]}
            draw={(g, w, h) =>
              sheet(g, 'blue', w, h, {
                x: spot[0].at[0],
                y: spot[0].at[1],
                n: 28,
                step: tall ? 7 : 11,
                dots: [0.42, 1.2],
                fold: 0.4,
              })
            }
          />
          {!finding && (
            <>
              <div className="ft-hold" style={{ width: spot[0].w, height: spot[0].h }}>
                <Man
                  key={one ? 'l' : 'c'}
                  who={a.id}
                  as={two?.mine.key ?? as.champ.key}
                  spot={spot[0]}
                  label={`${a.name} as ${(two?.mine ?? as.champ).name}`}
                />
              </div>
              {!one && <Place p={a} plan={plan} />}
              {b && two && spot[1] && (
                <div className="ft-hold ft-red from-right" style={{ width: spot[1].w, height: spot[1].h }}>
                  <Halfway plan={plan} sun={spot[1].at} />
                  <Man
                    who={b.id}
                    as={two.theirs.key}
                    spot={spot[1]}
                    label={`${b.name} as ${two.theirs.name}`}
                  />
                </div>
              )}
              {b && two ? (
                <Two
                  a={a}
                  b={b}
                  f={two}
                  plan={plan}
                  won={between?.won ?? 0}
                  lost={between?.lost ?? 0}
                  free={free}
                />
              ) : (
                <Bill p={a} on={at} as={as} plan={plan} me={me} lock={lock} asking={asking} />
              )}
            </>
          )}
          <Ground plan={plan} />
          {plan.head && (
            <h1
              className="ft-head"
              style={{ left: plan.head.x, top: plan.head.y }}
              key={one ? 2 : asking ? 3 : 1}
            >
              <Fit w={plan.head.w} size={plan.head.h / 0.74}>
                {one ? 'AGAINST WHO?' : asking ? 'WHICH ONE ARE YOU?' : 'THE FIGHTERS'}
              </Fit>
            </h1>
          )}
          <div
            className="ft-tools"
            style={{ left: plan.tools.x, top: plan.tools.y, width: plan.tools.w, height: TOOLS }}
          >
            <label className="ft-find">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M10 3a7 7 0 1 0 4.4 12.5l5 5 1.6-1.6-5-5A7 7 0 0 0 10 3Zm0 2.3a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400Z"
                  fill="currentColor"
                />
              </svg>
              <input
                ref={field}
                type="text"
                inputMode="search"
                enterKeyHint="go"
                value={q}
                placeholder={asking ? 'Find your name' : 'Find a name'}
                aria-label={asking ? 'Find your name' : 'Find a name'}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => ask(e.target.value)}
                onFocus={() => type(true)}
                onBlur={() => type(false)}
              />
              {q && (
                <button
                  aria-label="Clear the search"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    ask('');
                    field.current?.focus();
                  }}
                >
                  ×
                </button>
              )}
            </label>
            {asking ? (
              <div className="ft-sort">
                <button
                  type="button"
                  onClick={() => {
                    sound.unlock();
                    box.__LOOK = true;
                    look(true);
                  }}
                >
                  Just looking
                </button>
              </div>
            ) : (
              <div className="ft-sort" role="group" aria-label="Sort the wall">
                {(
                  [
                    ['place', tall ? 'Place' : 'By place'],
                    ['name', tall ? 'Name' : 'By name'],
                    ...(who || askFirst() ? [['met', tall ? 'Met' : 'Most met']] : []),
                  ] as [Sort, string][]
                ).map(([s, text]) => (
                  <button
                    key={s}
                    aria-pressed={by === s && !hits}
                    title={s === 'met' ? 'Whoever you met most often first' : undefined}
                    onClick={(e) => (s === 'met' && !who ? askWho(e.currentTarget) : sorted(s))}
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
            {!tall && !asking && (
              <button
                className="ft-any"
                title="Anybody"
                aria-label="Anybody: let the wall choose"
                onClick={() => pick(ANY)}
              >
                ?
              </button>
            )}
          </div>
          <div
            ref={roll}
            className={cx('ft-roll', !tall && 'wide')}
            style={{ left: plan.roll.x, top: plan.roll.y, width: plan.roll.w, height: plan.roll.h }}
            {...ears}
          >
            <div style={{ position: 'relative', height: plan.roll.full }}>
              <Rows plan={plan} one={one} />
              {plan.labels.map((l) => (
                <p key={l.text} className="ft-under" style={{ top: l.y }}>
                  <span>{l.text}</span>
                </p>
              ))}
              {hits && !hits.length && <p className="ft-none">Nobody here is called that.</p>}
              {cells.map((c) => {
                const p = player(c.id),
                  t = tally.get(p.id),
                  n = met?.get(p.id);
                return (
                  <button
                    key={c.id}
                    data-man={c.id}
                    className="ft-spot"
                    tabIndex={c.id === at ? 0 : -1}
                    style={{ left: c.x, top: c.y, width: c.w, height: c.h + c.name }}
                    aria-label={`${p.name}, ${p.rank ? nth(p.rank) + ' on the Board' : p.games + ' of ten rated rounds'}${domOf(p.id) && `, ${domOf(p.id, true)}`}`}
                    onFocus={() => keys.current && land1(c.id)}
                    onClick={(e) => {
                      if (e.detail && press.current.touch && press.current.was !== c.id) {
                        land1(c.id);
                        field.current?.blur();
                        return;
                      }
                      pick(c.id);
                    }}
                  >
                    {met && !hits ? (
                      <i className="ft-tally">{n ?? 0}</i>
                    ) : (
                      t && (
                        <i className={cx('ft-tally', t.won > t.lost ? 'up' : t.won < t.lost && 'down')}>
                          {t.won}:{t.lost}
                        </i>
                      )
                    )}
                  </button>
                );
              })}
              {one && two && cellOf(one) && (
                <Cursor
                  cell={cellOf(one)!}
                  champ={two.mine.key}
                  zoom={zoomOf(plan)}
                  side="blue"
                  tag="1"
                  still
                  plain={plainOf(one)}
                />
              )}
              {cellOf(at) && (
                <Cursor
                  cell={cellOf(at)!}
                  champ={faceTo(at, one)}
                  zoom={zoomOf(plan)}
                  side={one ? 'red' : 'blue'}
                  tag={one ? '2' : undefined}
                  plain={plainOf(at)}
                />
              )}
              {me && !one && cellOf(me) && (
                <b
                  className="ft-tag you"
                  style={{
                    transform: `translate(${cellOf(me)!.x + 3}px,${cellOf(me)!.y + cellOf(me)!.h - (domOf(me) ? 25 : 17)}px)`,
                  }}
                >
                  YOU
                </b>
              )}
            </div>
          </div>
          {tall && !finding && (
            <div className="ft-bar" style={{ top: plan.roll.y + plan.roll.h, height: BAR }}>
              {b ? (
                <>
                  <button className="ft-act" onClick={() => pick(b.id)}>
                    Compare the two
                  </button>
                  <button onClick={free}>Back</button>
                </>
              ) : asking ? (
                <>
                  <button className="ft-act" onClick={() => pick(at)}>
                    That’s me
                  </button>
                  <a href={pageOf(player(at).name)}>Just look</a>
                </>
              ) : (
                <>
                  <button className="ft-act" onClick={() => pick(a.id)}>
                    {a.id === me
                      ? 'Your page'
                      : a.name.length > 14
                        ? 'Open their page'
                        : `${whose(a.name)} page`}
                  </button>
                  {me === a.id ? (
                    <button onClick={() => lock(a.id)}>Choose a rival</button>
                  ) : me ? (
                    <a href={tapeOf(player(me).name, a.name)}>Against you</a>
                  ) : askFirst() ? (
                    <button onClick={(e) => askWho(e.currentTarget)}>Against you</button>
                  ) : (
                    <button onClick={() => lock(a.id)}>Against who</button>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
/** The nearest one in the next row, up or down. */
function below(plan: Plan, c: Cell, dir: number, not: string | null): Cell {
  const at = plan.rows.findIndex((r) => r.cells.includes(c)),
    n = plan.rows.length,
    row = plan.rows[(at + dir + n) % n]!,
    m = c.x + c.w / 2;
  return [...row.cells]
    .filter((x) => x.id !== not)
    .sort((a, b) => Math.abs(a.x + a.w / 2 - m) - Math.abs(b.x + b.w / 2 - m))[0]!;
}

const Halfway = memo(function Halfway({ plan, sun }: { plan: Plan; sun: Pt }) {
  const w = plan.tall ? plan.W : plan.W * 0.59,
    h = plan.tall ? plan.B + 20 : plan.H,
    t = redTear(plan);
  return (
    <Bake
      w={w}
      h={h}
      on={[plan]}
      draw={(g) =>
        printed(g, 'red', w, h, {
          shape: t.line,
          core: t.core,
          stops: [
            [0, '#e4002e'],
            [0.4, '#ff3d1c'],
            [0.75, '#ff8a1c'],
            [1, '#ffd21a'],
          ],
          sun,
          n: 28,
          step: plan.tall ? 7 : 11,
          dots: [0.42, 1.2],
          fold: 0.35,
        })
      }
    />
  );
});

/** The place on the Board, in front of the picture and beside the face. Under ten rated rounds: how many of the ten, and it says so. */
function Place({ p, plan }: { p: Player; plan: Plan }) {
  const h = plan.tall ? plan.B * 0.24 : plan.H * 0.3,
    w = plan.A * (p.rank ? 0.33 : 0.42),
    t = p.rank ? String(p.rank) : `${p.games}/10`;
  return (
    <div
      className="ft-place"
      key={p.id}
      style={{ left: plan.A * 0.03, top: plan.tall ? 14 : plan.H * 0.045 }}
      aria-hidden="true"
    >
      <Fit w={w} size={h / 0.74} max={p.rank ? 105 : 80}>
        {t}
      </Fit>
      {!p.rank && !plan.tall && <span className="ft-small">rated rounds</span>}
    </div>
  );
}
/** The bill under the face: the name, as whom they stand there, how good they are, the belt, how the two of you stand. Then where to go. */
function Bill({
  p,
  on,
  as,
  plan,
  me,
  lock,
  asking,
}: {
  p: Player /** marked on the wall: the one a press means */;
  on: string;
  as: Look;
  plan: Plan;
  me: string | null;
  lock: (id: string) => void /** nobody told us who is looking */;
  asking: boolean;
}) {
  const { tall, W, H, B } = plan,
    edge = (y: number) => plan.edge[0]![0] + ((plan.edge[1]![0] - plan.edge[0]![0]) * y) / H,
    { nh, ha, h2, h3, dy, y } = billOf(plan),
    w = tall ? W + 14 : edge(y + nh) + 22,
    ref = useRef<HTMLDivElement>(null);
  const has = p.belt.has,
    belt = has ? 'Has the belt' : p.belt.times ? `Had the belt ${times(p.belt.times)}` : '',
    us = useMemo(() => usOf(p.id), [p.id]),
    more = 10 - p.games,
    all = tallyOf(p.id),
    record = `WON ${all.won}, LOST ${all.lost}`,
    nums = p.rank
      ? `${tall ? '' : shout(nth(p.rank)) + '   '}RATING ${p.rating}   ${record}`
      : `${more} MORE RATED ROUND${more === 1 ? '' : 'S'} FOR A PLACE   ${record}`;
  useLayoutEffect(() => {
    if (!calm())
      ref.current?.animate(
        [
          { transform: 'translateY(-16px) scale(1.07) rotate(-1.2deg)' },
          { transform: 'translateY(2px) scale(.99)', offset: 0.55 },
          { transform: 'none' },
        ],
        { duration: 230, easing: 'cubic-bezier(.2,.75,.25,1)' },
      );
  }, [p.id]);
  // the best of a lane: that comes first in the last row, and beside it there is room for one thing more
  const dom = useMemo(() => domOf(p.id), [p.id]),
    y3 = y + nh + dy + ha + h2 + 13,
    two = dom ? has || us || belt : belt && us,
    half = dom ? w * (two ? 0.5 : 0.62) : has && me !== p.id ? w * 0.93 : two ? w * 0.45 : w * 0.62;
  /** On a phone these lie on the picture, over the strip with the name: as many as there is room for. */
  const small: [string, number, string?][] = [
    ...(p.rank ? [] : [['rated rounds', 29] as [string, number]]),
    ...(dom
      ? ([
          [dom, 46, 'dom'],
          ...(has ? [[belt, 29, 'gold']] : []),
          ...(us ? [[us, 29, 'blue']] : []),
          ...(belt && !has ? [[belt, 29]] : []),
        ] as [string, number, string?][])
      : ([...(belt ? [[belt, 29, has ? 'gold' : undefined]] : []), ...(us ? [[us, 29, 'blue']] : [])] as [
          string,
          number,
          string?,
        ][])),
  ];
  let left = y - B * 0.29 - 2;
  return (
    <>
      <div ref={ref} className="ft-bill">
        <As
          who={p.id}
          as={as}
          full
          x={-14}
          y={y + nh + dy}
          h={ha}
          max={tall ? W * 0.96 : w * 0.94}
          seed={31}
          tilt={-0.6}
        />
        <Pasted
          x={-14}
          y={y + nh + dy + ha + 6}
          w={tall ? W * 0.96 : w * 0.93}
          h={h2}
          tone="paper"
          seed={13}
          tilt={0.4}
          fill={0.6}
        >
          {nums}
        </Pasted>
        {!tall && dom && (
          <Pasted
            x={-14}
            y={y3}
            w={half}
            h={h3}
            tone="ink"
            seed={19}
            tilt={-0.7}
            fill={0.58}
            sign={Math.round(h3 * 0.9)}
          >
            {shout(dom)}
          </Pasted>
        )}
        {!tall && dom && two && (
          <Pasted
            x={half + 2}
            y={y3 + 3}
            w={w - half - 44}
            h={h3}
            tone={has ? 'gold' : us ? 'blue' : 'ink'}
            seed={27}
            tilt={0.5}
            fill={0.58}
          >
            {shout(has ? belt : us || belt)}
          </Pasted>
        )}
        {!tall && !dom && belt && (
          <Pasted
            x={-14}
            y={y3}
            w={half}
            h={h3}
            tone={has ? 'gold' : 'ink'}
            seed={19}
            tilt={-0.7}
            fill={0.58}
          >
            {shout(has && me !== p.id ? 'Has the belt. Win in lane and it is yours' : belt)}
          </Pasted>
        )}
        {!tall && !dom && us && !has && (
          <Pasted
            x={belt ? half + 2 : -14}
            y={y3 + (belt ? 3 : 0)}
            w={belt ? w - half - 44 : half}
            h={h3}
            tone="blue"
            seed={27}
            tilt={0.5}
            fill={0.58}
          >
            {shout(us)}
          </Pasted>
        )}
        <Pasted x={-14} y={y} w={w} h={nh} tone="blue" seed={7} tilt={-1.3} fill={0.72}>
          {shout(p.name)}
        </Pasted>
        {tall && (
          <div className="ft-smalls" style={{ top: B * 0.29 }}>
            {small
              .filter(([, h]) => {
                left -= h;
                const fits = left >= 0 || !dom;
                left -= 4;
                return fits;
              })
              .map(([t, , c]) => (
                <span key={t} className={cx('ft-small', c)}>
                  {c === 'dom' ? (
                    <>
                      <DomMark size={32} />
                      <span>
                        {t.replace(/ dominator$/, '')}
                        <br />
                        dominator
                      </span>
                    </>
                  ) : (
                    t
                  )}
                </span>
              ))}
          </div>
        )}
      </div>
      {!tall && asking && (
        <div className="ft-do" style={{ bottom: 16, left: 22 }}>
          <button
            className="btn gold"
            onClick={() => {
              sound.unlock();
              sound.play('set');
              become(on);
            }}
          >
            That’s me
          </button>
          <a className="btn" href={pageOf(player(on).name)}>
            Just look at this page
          </a>
        </div>
      )}
      {!tall && !asking && (
        <div className="ft-do" style={{ bottom: 16, left: 22 }}>
          <a className="btn gold" href={p.id === me ? '#you' : pageOf(p.name)}>
            {p.id === me ? 'Your page' : `${whose(p.name)} page`}
          </a>
          {me
            ? me !== p.id && (
                <a className="btn" href={tapeOf(player(me).name, p.name)}>
                  Against you
                </a>
              )
            : askFirst() && (
                <button className="btn" onClick={(e) => askWho(e.currentTarget)}>
                  Against you
                </button>
              )}
          <button className="btn" onClick={() => lock(p.id)}>
            {p.id === me ? 'Choose a rival' : 'Against somebody else'}
          </button>
          {p.id === me && TAPPED && (
            <button className="btn" onClick={() => choose(null)}>
              Not you?
            </button>
          )}
        </div>
      )}
    </>
  );
}
/** Two names, whom they stood there as the last time, what is between them, and the way to the tape. */
function Two({
  a,
  b,
  f,
  plan,
  won,
  lost,
  free,
}: {
  a: Player;
  b: Player;
  f: Facing;
  plan: Plan;
  won: number;
  lost: number;
  free: () => void;
}) {
  const { tall, W, H } = plan,
    A = tall ? W : plan.edge[1]![0] + 8,
    { nh, y } = twoOf(plan),
    w = A * 0.5,
    t = tall ? 46 : H * 0.115,
    ha = tall ? 28 : H * 0.054,
    ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!calm())
      ref.current?.animate(
        [
          { transform: 'translateY(-14px) scale(1.1) rotate(1.4deg)' },
          { transform: 'scale(.99)', offset: 0.55 },
          { transform: 'none' },
        ],
        { duration: 230, easing: 'cubic-bezier(.2,.75,.25,1)' },
      );
  }, [b.id]);
  return (
    <>
      <As who={a.id} as={f.mine} x={-12} y={y - ha - 2} h={ha} max={w * 0.9} seed={37} tilt={-2} />
      <As
        who={b.id}
        as={f.theirs}
        right
        x={A * (tall ? 1.015 : 0.99)}
        y={y - nh * 0.3 - ha - 4}
        h={ha}
        max={A * 0.42}
        seed={41}
        tilt={1.4}
      />
      <Pasted x={-12} y={y} w={w} h={nh} tone="blue" seed={23} tilt={-1.6} fill={0.7} className="slam">
        {shout(a.name)}
      </Pasted>
      <div ref={ref} className="ft-bill">
        <Pasted
          x={A * 0.525}
          y={y - nh * 0.3}
          w={A * (tall ? 0.49 : 0.47)}
          h={nh}
          tone="red"
          seed={29}
          tilt={1.2}
          fill={0.7}
        >
          {shout(b.name)}
        </Pasted>
      </div>
      {won + lost > 0 ? (
        <Points
          key={b.id}
          a={won}
          b={lost}
          size={t}
          note="in lane"
          from={roundSay(f)}
          style={{ left: A * (tall ? 0.6 : 0.69), top: tall ? 12 : H * 0.03 }}
        />
      ) : (
        <div
          className="ft-score"
          key={b.id}
          style={{ left: A * (tall ? 0.34 : 0.69), top: tall ? 12 : H * 0.03 }}
        >
          <em className="alone">Never met in lane{f.from && <i>{roundSay(f)}</i>}</em>
        </div>
      )}
      {!tall && (
        <div className="ft-do" style={{ bottom: 16, left: 22 }}>
          <button
            className="btn gold"
            onClick={() => {
              sound.unlock();
              go(tapeOf(a.name, b.name).slice(1));
            }}
          >
            Compare the two
          </button>
          <button className="btn" onClick={free}>
            Back
          </button>
        </div>
      )}
    </>
  );
}
