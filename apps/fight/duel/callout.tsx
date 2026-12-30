// Calling somebody out in two taps: the person and the card, in either order. The second tap sends it. One sheet of paper
// with the faces above, a black band across it that says who is chosen and what is still missing, and a hand of five cards below.
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  DUEL_CARDS,
  type DuelBoard,
  type DuelCard,
  type DuelView,
  missing,
  serverNow,
  useDuel,
} from '../data/duel';
import { rivals } from '../data/facts';
import { calm, Fit, find, Name, shout, WALL } from '../pages/fighters-kit';
import { bust, cutline, cutout, photo, type Placed, plain, scrap, type Tone } from '../pages/tonight-press';
import { sound } from '../sound/sound';
import { Face, nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, type Side, torn, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, type G, sheet, trace } from '../ui/paint';
import { CardArt, champOf, Crown, crownSpot, paintCrown, Stamp, usePress } from './kit';
import { CARDS, called, duelAt, left, over, RULE, standing } from './words';
import './callout.css';

/* ------------------------------------------------------------------ paper */

/** Paper as big as what is on it, torn on all sides, or cut straight where `clean` says so. `under`: an older sheet looks
 *  out from below it, a little crooked. */
export function Paper({
  tone = 'paper',
  seed = 1,
  clean,
  rough = 0.5,
  lift,
  under,
  taped,
  className,
  style,
  children,
}: {
  tone?: Tone;
  seed?: number;
  clean?: string;
  rough?: number;
  lift?: number;
  under?: Tone;
  taped?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    m = 24,
    M = 44;
  return (
    <div ref={ref} className={cx('dl-paper', className)} style={style}>
      {w > 0 && h > 0 && (
        <>
          {under && (
            <Bake
              w={w + M * 2}
              h={h + M * 2}
              on={[under, seed]}
              style={{ left: -M, top: -M }}
              draw={(g, W, H) => {
                g.translate(W / 2, H / 2);
                g.rotate(0.018);
                g.translate(-W / 2, -H / 2);
                scrap(g, W, H, { seed: seed + 9, tone: under, m: M - 5, rough: 0.8 });
              }}
            />
          )}
          <Bake
            w={w + m * 2}
            h={h + m * 2}
            on={[tone, seed, clean, rough, lift]}
            style={{ left: -m, top: -m }}
            draw={(g, W, H) => scrap(g, W, H, { seed, tone, m, rough, clean, lift })}
          />
          {taped && (
            <>
              <Strap x={16} y={8} turn={-0.7} />
              <Strap x={w - 18} y={6} turn={0.62} />
            </>
          )}
        </>
      )}
      <div className="dl-paper-in">{children}</div>
    </div>
  );
}
/** A piece of sticky tape over a corner, torn off at both ends. */
const Strap = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <Bake w={130} h={130} on={[turn]} style={{ left: x - 65, top: y - 65 }} draw={(g) => strap(g, turn)} />
);
function strap(g: G, turn: number): void {
  const d = g.getTransform().a || 1,
    end = (x: number, s: number) =>
      Array.from({ length: 9 }, (_, i): [number, number] => [x + (i % 2 ? s : 0), -15 + i * 3.75]);
  g.translate(65, 65);
  g.rotate(turn);
  g.save();
  g.shadowColor = 'rgba(20,4,0,.4)';
  g.shadowBlur = 5 * d;
  g.shadowOffsetY = 2 * d;
  g.fillStyle = 'rgba(244,224,160,.92)';
  g.beginPath();
  trace(g, [...end(-52, 3), ...end(52, -3).reverse()]);
  g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.fillRect(-48, -11, 96, 5);
  g.fillStyle = 'rgba(120,80,10,.12)';
  g.fillRect(-48, 6, 96, 6);
}
/** A small scrap behind something that is chosen, or behind the one tile that is not a face. */
const Under = ({ w, h, tone, seed }: { w: number; h: number; tone: Tone; seed: number }) => (
  <Bake
    w={w + 24}
    h={h + 24}
    on={[tone, seed]}
    style={{ left: -12, top: -12 }}
    draw={(g, W, H) => scrap(g, W, H, { seed, tone, m: 12, rough: 0.3, fibre: 2, lift: 6 })}
  />
);

/* ------------------------------------------------------------------ people on a sheet */

type Pt = [number, number];
/** The part of a sheet somebody has to fill. */
export interface Room {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
type Ends = Record<'t' | 'r' | 'b' | 'l', boolean>;
const known = new Map<string, Ends>();
/** Where a painting was cut off: there somebody has a straight edge and no outline of their own. The list that comes with the
 *  paintings leaves the small ones out (a hat, an elbow), so it is read off the scissors' line: where somebody goes on beyond
 *  the painting, that line runs along outside of it. */
export function endsOf(champ: string): Ends {
  const hit = known.get(champ);
  if (hit) return hit;
  const m = META[champ],
    { polys } = cutline(champ),
    long = { t: 0, r: 0, b: 0, l: 0 };
  if (m && polys.length) {
    const k = 250 / Math.max(m.w, m.h),
      W = m.w * k,
      H = m.h * k;
    for (const line of polys)
      line.forEach(([u, v], i) => {
        const [p, q] = line[(i + 1) % line.length] ?? [u, v],
          x = Math.abs(p - u) * W,
          y = Math.abs(q - v) * H;
        if (Math.max(v, q) * H < -2) long.t += x;
        if (Math.min(v, q) * H > H + 2) long.b += x;
        if (Math.max(u, p) * W < -2) long.l += y;
        if (Math.min(u, p) * W > W + 2) long.r += y;
      });
  }
  const is = (c: keyof Ends) => (polys.length ? long[c] > 6 : !!m?.cut?.includes(c)),
    ends: Ends = { t: is('t'), r: is('r'), b: is('b'), l: is('l') };
  if (polys.length) known.set(champ, ends);
  return ends;
}
/** Where they stand with their face at `at`. Every side on which their painting was cut off reaches the edge of the room. */
export function standIn(
  champ: string,
  side: Side,
  { x0, y0, x1, y1 }: Room,
  [x, y]: Pt,
  r: number,
): (Placed & { ends: Ends }) | null {
  const m = META[champ];
  if (!m) return null;
  const flip = m.facing !== 'front' && m.facing !== (side === 'blue' ? 'right' : 'left'),
    e = endsOf(champ),
    ends = flip ? { ...e, l: e.r, r: e.l } : e,
    fx = flip ? m.w - m.face[0] : m.face[0],
    fy = m.face[1],
    small = r / m.face[2],
    least = Math.max(
      ends.l ? (x - x0) / fx : 0,
      ends.r ? (x1 - x) / (m.w - fx) : 0,
      ends.t ? (y - y0) / fy : 0,
      ends.b ? (y1 - y) / (m.h - fy) : 0,
      ends.l && ends.r ? (x1 - x0) / m.w : 0,
      ends.t && ends.b ? (y1 - y0) / m.h : 0,
    ),
    k = Math.max(small, Math.min(small * 1.55, least)),
    w = m.w * k,
    h = m.h * k;
  let X = x - fx * k,
    Y = y - fy * k;
  const left = () => {
      if (ends.l && X > x0) X = x0;
    },
    right = () => {
      if (ends.r && X + w < x1) X = x1 - w;
    };
  // where both cannot be had, the outer edge counts
  if (side === 'blue') {
    right();
    left();
  } else {
    left();
    right();
  }
  if (ends.t && Y > y0) Y = y0;
  if (ends.b && Y + h < y1) Y = y1 - h;
  return { flip, k, x: X, y: Y, w, h, ends };
}
/** Where a painting stops before the sheet does, or goes on further than there is room above it, it is torn off like a page out
 *  of a magazine, never cut dead straight. */
export function tornOff(
  p: Placed & { ends: Ends },
  { x0, y0, x1, y1 }: Room,
  air: number,
  seed: number,
): Pt[] | undefined {
  const { ends } = p,
    l = ends.l ? p.x > x0 + 1 : p.x < x0 - air,
    r = ends.r ? p.x + p.w < x1 - 1 : p.x + p.w > x1 + air,
    t = ends.t ? p.y > y0 + 1 : p.y < y0 - air,
    b = ends.b && p.y + p.h < y1 - 1;
  if (!(l || r || t || b)) return undefined;
  const rim = Math.max(p.w, p.h) * 0.014,
    far = 90,
    L = l ? (ends.l ? p.x + rim : x0 - air + 5) : p.x - far,
    R = r ? (ends.r ? p.x + p.w - rim : x1 + air - 5) : p.x + p.w + far,
    T = t ? (ends.t ? p.y + rim : y0 - air + 5) : p.y - far,
    B = b ? p.y + p.h - rim : p.y + p.h + far;
  return [
    ...torn(L, T, R, T, seed, 0.6),
    ...torn(R, T, R, B, seed + 1, 0.6),
    ...torn(R, B, L, B, seed + 2, 0.6),
    ...torn(L, B, L, T, seed + 3, 0.6),
  ];
}
/** Puts them on a sheet, cut out with scissors. They stand out over its edges, by `air`, only where they end by themselves. */
export function put(
  g: G,
  champ: string,
  side: Side,
  room: Room,
  at: Pt,
  r: number,
  { air = 0, lift = Math.max(5, r * 0.14), seed = 5 }: { air?: number; lift?: number; seed?: number } = {},
): Placed | null {
  // a champion nobody has cut out yet: head and shoulders out of Riot's picture
  const riot = photo(champ) ? plain(champ, at, r) : null,
    own = riot ? null : standIn(champ, side, room, at, r),
    p = riot ?? own;
  if (!p) return null;
  const crop = own ? tornOff(own, room, air, seed) : bust(at, r, 7, 1.9, 2),
    ends: Ends = own?.ends ?? { t: false, r: false, b: true, l: false },
    x0 = room.x0 - (ends.l ? 0 : air),
    y0 = room.y0 - (ends.t ? 0 : air),
    x1 = room.x1 + (ends.r ? 0 : air);
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, room.y1 - y0);
  g.clip();
  cutout(g, champ, p, { lift, crop });
  g.restore();
  return p;
}
/** A sheet in the colour of one of the two, torn on all four sides. The light comes from `light`, behind their head. */
export function colour(g: G, side: Side, { x0, y0, x1, y1 }: Room, light: Pt, seed: number): void {
  const d = g.getTransform().a || 1,
    line = (o: number, n: number): Pt[] => [
      ...torn(x0 - o, y0 - o, x1 + o, y0 - o, n, 0.5),
      ...torn(x1 + o, y0 - o, x1 + o, y1 + o, n + 1, 0.5),
      ...torn(x1 + o, y1 + o, x0 - o, y1 + o, n + 2, 0.5),
      ...torn(x0 - o, y1 + o, x0 - o, y0 - o, n + 3, 0.5),
    ],
    w = x1 - x0,
    h = y1 - y0;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)';
  g.shadowBlur = 12 * d;
  g.shadowOffsetY = 5 * d;
  g.fillStyle = '#fffdf6';
  g.beginPath();
  trace(g, line(5, seed));
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, line(0, seed + 4));
  g.clip();
  g.translate(x0 - 8, y0 - 8);
  sheet(g, side, w + 16, h + 16, {
    x: light[0] - x0 + 8,
    y: light[1] - y0 + 8,
    n: 22,
    step: Math.max(6, h / 44),
    fold: 0.25,
  });
  g.restore();
}

/* ------------------------------------------------------------------ who can be called out */

/** `null` is anybody, `undefined` is nobody yet. */
type Who = string | null | undefined;
export interface Foe {
  who: string;
  name: string;
  champ: string;
  /** Yours and theirs, when you have met. */
  score: [number, number] | null;
}
/** How often somebody stood across from you in lane, so that the faces you know are there before the first duel too. */
const inLane = (me: string | null): Map<string, number> => {
  try {
    return new Map(me === null ? [] : rivals(me).map((r) => [r.player, r.tally.games]));
  } catch {
    return new Map();
  }
};
/** The ones you have a score with, the most games first. Then whoever you met most in lane, then whoever plays most here. */
export function foesOf(board: DuelBoard): Foe[] {
  const met = new Map<string, [number, number]>();
  for (const { x, y, won } of board.pairs) {
    if (x === board.me) met.set(y, [won.x, won.y]);
    if (y === board.me) met.set(x, [won.y, won.x]);
  }
  const lane = inLane(board.me),
    fought = new Map(WALL.map((p) => [p.id, p.fought])),
    order = (who: string) => {
      const s = met.get(who);
      return (s ? 1e8 * (s[0] + s[1]) : 0) + 1e4 * (lane.get(who) ?? 0) + (fought.get(who) ?? 0);
    };
  return Object.entries(board.people)
    .filter(([who]) => who !== board.me)
    .sort(([x, p], [y, q]) => order(y) - order(x) || p.name.localeCompare(q.name))
    .map(([who, { name }]) => ({ who, name, champ: champOf(board, who), score: met.get(who) ?? null }));
}
/** The duel the two of you have open, or your own call to anybody. */
const openWith = (board: DuelBoard, who: Who): DuelView | null =>
  who === undefined || board.me === null
    ? null
    : (board.open
        .flatMap((id) => board.duels[id] ?? [])
        .find((d) =>
          who === null
            ? d.a === board.me && d.b === null
            : (d.a === board.me && d.b === who) || (d.b === board.me && d.a === who),
        ) ?? null);
const letters = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/* ------------------------------------------------------------------ the sheet */

export interface CallOutProps {
  /** Already chosen: somebody's card asks only for the card. */
  to?: string;
  /** Open with the crown at stake. */
  crown?: boolean;
  className?: string;
  /** A button somewhere else on the page chooses for you. Another `no` is another press. */
  ask?: { who?: string | null; crown: boolean; no: number };
}

export function CallOut({ to, crown = false, className, ask }: CallOutProps) {
  const board = useDuel();
  return board ? (
    <Sheet key={to ?? ''} board={board} to={to} stake={crown} className={className} ask={ask} />
  ) : null;
}

/** The height of the window, in steps, so that nothing is painted again for a few pixels. */
export const useTall = (): number =>
  useSyncExternalStore(
    (f) => {
      addEventListener('resize', f);
      return () => removeEventListener('resize', f);
    },
    () => Math.round(innerHeight / 24) * 24,
  );
/** What the parts of the sheet need to know about its size. `k`: how big everything is, so that the faces, the band and the
 *  cards stand on one screen together. */
interface Size {
  w: number;
  inner: number;
  pad: number;
  slim: boolean;
  k: number;
}
const sizeOf = (w: number, tall: number): Size => {
  const slim = w < 500,
    k = slim ? 1 : Math.min(1.34, Math.max(0.78, Math.min(w / 750, (tall - 60) / 830))),
    pad = slim ? 18 : Math.round(28 * k);
  return { w, slim, k, pad, inner: w - pad * 2 };
};
/** On a phone the faces and the cards do not fit on one screen: the press on the one brings the other. */
const bring = (at: RefObject<HTMLElement | null>) => {
  if (innerWidth < 1000) at.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
};

interface Gone {
  id: string;
  who: string | null;
  card: DuelCard;
  crown: boolean;
}
function Sheet({
  board,
  to,
  stake,
  className,
  ask,
}: {
  board: DuelBoard;
  to: string | undefined;
  stake: boolean;
  className: string | undefined;
  ask: CallOutProps['ask'];
}) {
  const [who, setWho] = useState<Who>(to),
    [card, setCard] = useState<DuelCard | null>(null),
    [crown, setCrown] = useState(stake),
    [sent, setSent] = useState<Gone | null>(null),
    // the no of the server stays until something else is chosen
    [heard, hear] = useState(false),
    { press, busy, said } = usePress(),
    [ref, { w }] = useBox<HTMLDivElement>(),
    s = sizeOf(w, useTall()),
    head = useRef<HTMLHeadingElement>(null),
    band = useRef<HTMLDivElement>(null),
    need = missing(),
    king = board.king?.who ?? null,
    foes = useMemo(() => foesOf(board), [board]);
  // a button beside the sheet chose for you
  const no = ask?.no ?? 0;
  useEffect(() => {
    if (!no || !ask) return;
    setSent(null);
    setCard(null);
    setWho(ask.who);
    setCrown(ask.crown);
    hear(true);
  }, [no]);

  const mayCrown = (x: Who) =>
      !board.crownDuel && !board.crownFrom && king !== board.me && (king === null || king === x),
    clash = openWith(board, who);
  const send = async (x: string | null, c: DuelCard, from: Element) => {
    const stakes = crown && mayCrown(x);
    hear(false);
    const id = await press({ do: 'callout', b: x, card: c, crown: stakes }, from);
    if (id === null) {
      setCard(null);
      return;
    }
    sound.play('set');
    setSent({ id, who: x, card: c, crown: stakes });
  };
  /** Nobody is signed in: the first tap goes there. */
  const first = (from: Element) => {
    if (need) void press({ do: 'callout', b: null, card: 'classic', crown: false }, from);
    return need !== null;
  };
  const pickWho = (x: string | null, from: Element) => {
    if (busy || first(from)) return;
    hear(true);
    const back = x === who;
    setWho(back ? undefined : x);
    if (back) return;
    if (card && !openWith(board, x)) void send(x, card, from);
    else bring(band);
  };
  const pickCard = (c: DuelCard, from: Element) => {
    if (busy || first(from)) return;
    hear(true);
    const back = c === card && who === undefined;
    setCard(back ? null : c);
    if (who !== undefined) void send(who, c, from);
    else if (!back) bring(head);
  };

  return (
    <div
      ref={ref}
      className={cx('dl', s.slim && 'slim', className)}
      style={{ '--k': s.k, '--pad': `${s.pad}px` } as CSSProperties}
    >
      {w > 0 &&
        (sent ? (
          <Sent
            board={board}
            sent={sent}
            s={s}
            alone={!!to}
            again={() => {
              setSent(null);
              setCard(null);
              setWho(to);
              setCrown(false);
              requestAnimationFrame(() => head.current?.focus());
            }}
          />
        ) : (
          <Paper className="dl-sheet" seed={23} rough={0.42} under="gold" taped>
            <h2 ref={head} tabIndex={-1} className="dl-head">
              <Fit w={s.inner} size={s.slim ? 60 : 78 * s.k} min={56}>
                {to ? 'PICK A CARD' : 'CALL SOMEBODY OUT'}
              </Fit>
            </h2>
            {s.slim && !to && !need && (
              <p className="dl-how">Tap who, then tap a card. The second tap sends it.</p>
            )}
            {!to && <People foes={foes} who={who} pick={pickWho} s={s} />}
            <Band
              at={band}
              board={board}
              who={who}
              card={card}
              need={need}
              busy={busy}
              said={heard ? null : said}
              clash={clash !== null}
              crown={crown && mayCrown(who)}
              turn={mayCrown(who) && !clash ? () => setCrown(!crown) : null}
              s={s}
            />
            {clash ? (
              <div className="dl-clash">
                <p>
                  {clash.b === null
                    ? 'You already have a call open for anybody.'
                    : `You and ${called(board, who ?? null)} already have a duel open.`}
                </p>
                <p>{clash.b !== null && standing(board, clash)}</p>
                <a className="btn gold" href={duelAt(clash.id)}>
                  Go to that duel
                </a>
              </div>
            ) : (
              <Hand card={card} pick={pickCard} busy={busy} s={s} />
            )}
            <p className="dl-rule">{RULE}</p>
          </Paper>
        ))}
    </div>
  );
}

/* ------------------------------------------------------------------ the faces */

/** How many stand side by side, and how much room one has. "Anybody" takes two places, and what is left at the end leads to
 *  the others, so that the first rows are always full. */
const facesIn = ({ slim, inner, k }: Size) => {
  // the longest names stay whole from about 78 px on
  const gap = slim ? 6 : 8,
    cols = slim ? 4 : Math.max(5, Math.min(8, Math.floor((inner + gap) / (78 + gap)))),
    cell = Math.floor((inner - gap * (cols - 1)) / cols),
    end = cols === 4 || cols === 8 ? 2 : 1,
    pic = Math.min(cell - 14, slim ? 56 : Math.round(62 * k)),
    name = Math.max(32, Math.round(32 * k));
  return { cols, gap, cell, end, pic, name, h: pic + name + 22, first: cols * (slim ? 4 : 2) - 2 - end };
};
function People({
  foes,
  who,
  pick,
  s,
}: {
  foes: Foe[];
  who: Who;
  pick: (who: string | null, from: Element) => void;
  s: Size;
}) {
  const [all, open] = useState(false),
    [q, type] = useState(''),
    field = useId(),
    box = useRef<HTMLInputElement>(null),
    { cols, gap, cell, end, pic, name, h, first } = facesIn(s),
    few = foes.length <= first + end ? foes.length : first;
  // whoever is chosen stays among the first ones, also when they came from further down
  const near = useMemo(() => {
    const top = foes.slice(0, few),
      one = foes.find((f) => f.who === who);
    return one && !top.includes(one) ? [...top.slice(0, -1), one] : top;
  }, [foes, who, few]);
  const list = useMemo(() => {
    const k = letters(q);
    if (!all) return near;
    if (!k) return foes;
    const known = new Set((find(q) ?? []).map((p) => p.id));
    return foes.filter((f) => known.has(f.who) || letters(f.name).includes(k));
  }, [all, q, foes, near]);
  useEffect(() => {
    if (!all) return;
    box.current?.focus({ preventScroll: true });
    // also when the button stood high up on the screen: under the bar nobody sees what they type
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [all]);
  const shut = () => {
    open(false);
    type('');
  };
  const tap = (x: string | null, from: Element) => {
    pick(x, from);
    shut();
  };
  return (
    <div className="dl-who">
      {all && (
        <div className="dl-find">
          <label htmlFor={field}>Find a name</label>
          <input
            ref={box}
            id={field}
            type="search"
            value={q}
            onChange={(e) => type(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="dl-less" onClick={shut}>
            Show fewer
          </button>
        </div>
      )}
      <ul
        className={cx('dl-faces', all && 'all')}
        aria-label="Whom do you call out?"
        style={{ '--n': cols, gap, ...(all && { height: h * 3 + gap * 2 - 24 }) } as CSSProperties}
      >
        {!q && (
          <li className="two">
            <button
              type="button"
              className="dl-any"
              style={{ height: h }}
              aria-pressed={who === null}
              onClick={(e) => tap(null, e.currentTarget)}
            >
              <Under w={cell * 2 + gap} h={h} tone={who === null ? 'gold' : 'ink'} seed={71} />
              <b>
                <Fit w={cell * 2 + gap - 26} size={(s.slim ? 34 : 38) * s.k} min={56}>
                  ANYBODY
                </Fit>
              </b>
              <span>The first one who takes it plays.</span>
            </button>
          </li>
        )}
        {list.map((f, i) => (
          <li key={f.who}>
            <button
              type="button"
              className="dl-face"
              style={{ height: h }}
              aria-pressed={who === f.who}
              aria-label={f.score ? `${f.name}, ${f.score[0]} to ${f.score[1]} between you` : f.name}
              onClick={(e) => tap(f.who, e.currentTarget)}
            >
              {who === f.who && <Under w={cell} h={h} tone="gold" seed={74 + (i % 5)} />}
              <span className="dl-pic" style={{ '--t': `${(((i * 7) % 5) - 2) * 1.1}deg` } as CSSProperties}>
                <Face champ={f.champ} size={pic} />
                {f.score && (
                  <i>
                    {f.score[0]}:{f.score[1]}
                  </i>
                )}
              </span>
              <span className="dl-name" style={{ height: name }}>
                <Name w={cell - (f.name.includes(' ') ? 5 : 0)} h={name} least={14}>
                  {f.name}
                </Name>
              </span>
            </button>
          </li>
        ))}
        {all && !list.length && <li className="dl-none">Nobody in this group is called that.</li>}
        {!all && foes.length > few && (
          <li className={end === 2 ? 'two' : undefined}>
            <button type="button" className="dl-more" style={{ height: h }} onClick={() => open(true)}>
              {end === 2 ? `Everybody else (${foes.length - few})` : `${foes.length - few} more`}
            </button>
          </li>
        )}
      </ul>
      <span className="only-read" aria-live="polite">
        {all && q ? `${list.length} found` : ''}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ the band: who, what, and what is missing */

function Band({
  at,
  board,
  who,
  card,
  need,
  busy,
  said,
  clash,
  crown,
  turn,
  s,
}: {
  at: RefObject<HTMLDivElement | null>;
  board: DuelBoard;
  who: Who;
  card: DuelCard | null;
  need: ReturnType<typeof missing>;
  busy: boolean;
  said: string | null;
  clash: boolean;
  crown: boolean;
  /** `null`: the crown cannot be won here. */
  turn: (() => void) | null;
  s: Size;
}) {
  const asleep = !!who && board.people[who]?.signedIn === false,
    pic = Math.round((s.slim ? 56 : 64) * s.k),
    has = !!who || !!card,
    low = s.slim || s.inner < 560,
    room = s.inner - (has ? pic + 16 : 0) - (turn && !low ? 264 : 0);
  const next =
    need === 'signin'
      ? 'You are not signed in. The first tap takes you to Discord.'
      : need === 'who'
        ? 'Say who you are first. The first tap asks you.'
        : busy
          ? 'Sending it.'
          : clash
            ? 'One at a time.'
            : who !== undefined
              ? asleep
                ? 'They have to sign in first. Now pick a card.'
                : 'Now pick a card. That sends it.'
              : card
                ? 'Now pick who. That sends it.'
                : 'Two taps. The second one sends it.';
  return (
    <div ref={at} className="dl-at">
      <Paper
        tone={said ? 'hot' : 'ink'}
        seed={31}
        rough={0.5}
        className={cx('dl-band', said && 'no', low && 'low')}
      >
        {who ? (
          <Face champ={champOf(board, who)} size={pic} now className="dl-band-pic" />
        ) : (
          card && <CardArt card={card} w={pic} h={pic} className="dl-band-pic" />
        )}
        <div className="dl-band-say">
          <strong>
            <Fit w={room} size={(s.slim ? 38 : 48) * s.k} min={56}>
              {shout(
                who === undefined ? (card ? CARDS[card].name : 'Who, and which card?') : called(board, who),
              )}
            </Fit>
          </strong>
          <p role={said ? 'alert' : 'status'}>{said ?? next}</p>
        </div>
        {turn && (
          <button type="button" role="switch" aria-checked={crown} className="dl-crown" onClick={turn}>
            <Crown w={40} tilt={-8} className="dl-crown-pic" />
            <span className="dl-crown-say">
              <b>For the crown,</b> <b>best of three</b>
            </span>
            <i aria-hidden="true" />
          </button>
        )}
      </Paper>
    </div>
  );
}

/* ------------------------------------------------------------------ a hand of five cards */

const TILT = [-3.4, -1.5, 0.4, 1.9, 3.6],
  DROP = [9, 2, 0, 3, 11];
function Hand({
  card,
  pick,
  busy,
  s,
}: {
  card: DuelCard | null;
  pick: (card: DuelCard, from: Element) => void;
  busy: boolean;
  s: Size;
}) {
  const row = !s.slim,
    // in a row they stand out over both edges of the sheet
    all = row ? s.w + 20 : s.inner,
    gap = row ? Math.round(8 * s.k) : 10,
    cw = Math.floor(row ? (all - gap * 4) / 5 : (all - gap) / 2),
    pic = cw - 14;
  return (
    <div
      className={cx('dl-hand', row ? 'row' : 'pair')}
      role="group"
      aria-label="Which card?"
      style={{ gap }}
    >
      {DUEL_CARDS.map((c, i) => {
        const wide = !row && i === 4;
        return (
          <button
            key={c}
            type="button"
            className={cx('dl-card', wide && 'wide')}
            aria-pressed={card === c}
            aria-disabled={busy || undefined}
            aria-label={`${CARDS[c].name}. ${CARDS[c].rule}`}
            style={
              {
                '--t': `${row ? TILT[i] : i % 2 ? 0.8 : -0.8}deg`,
                '--y': `${row ? (DROP[i] ?? 0) * s.k : 0}px`,
                ...(row && { width: cw }),
              } as CSSProperties
            }
            onClick={(e) => pick(c, e.currentTarget)}
          >
            <CardArt
              card={c}
              w={wide ? Math.round(all * 0.4) : pic}
              h={row ? Math.round(pic * 0.94) : wide ? 116 : Math.round(pic * 0.74)}
            />
            <span className="dl-card-say">
              <Fit
                w={wide ? Math.round(all * 0.6) - 34 : pic - 4}
                size={row ? 27 * s.k : 26}
                min={50}
                max={118}
              >
                {shout(CARDS[c].name)}
              </Fit>
              <span>{CARDS[c].rule}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ sent */

function Sent({
  board,
  sent,
  s,
  again,
  alone,
}: {
  board: DuelBoard;
  sent: Gone;
  s: Size;
  again: () => void;
  alone: boolean;
}) {
  const view = board.duels[sent.id],
    who = view?.b ?? sent.who,
    name = called(board, who),
    step = view?.step ?? 'called',
    head = useRef<HTMLHeadingElement>(null);
  // the sheet is another one now: whoever reads with keys goes on at its headline, and on a phone it comes back into view
  useEffect(() => {
    const e = head.current;
    if (!e) return;
    e.focus({ preventScroll: true });
    const { top } = e.getBoundingClientRect();
    if (top < 60 || top > innerHeight - 200) e.scrollIntoView({ block: 'start' });
  }, []);
  // the sheet says what is true now: the call, then the yes, or that it came to nothing
  const asked = step === 'called',
    off = view?.off ?? null,
    [big, under] = asked
      ? who === null
        ? ['Who wants it?', 'It is open to anybody']
        : [name, 'Has been called out']
      : off
        ? [
            who === null ? 'Nobody took it' : name,
            off.why === 'refused' ? 'Chickened out' : 'The duel is off',
          ]
        : [name, sent.who === null ? 'Takes it' : 'Said yes'],
    say = asked
      ? who === null
        ? 'Everybody sees it now. The first one who takes it plays.'
        : board.people[who]?.signedIn === false
          ? `${name} has 48 hours to answer, and has to sign in here first. Tell them.`
          : `${name} has ${view?.until ? left(view.until - serverNow()) : '48 hours'} to answer.`
      : !view || off?.why === 'refused'
        ? 'The duel is off.'
        : off
          ? over(board, view)
          : step === 'pick'
            ? 'Now pick your champion.'
            : step === 'play'
              ? 'The champion is drawn. Go and play.'
              : standing(board, view);
  const { slim, inner, pad, k } = s,
    // your own picture when you called nobody by name
    champ = champOf(board, who ?? board.me),
    H = slim ? 214 : Math.round(300 * k),
    up = slim ? 14 : Math.round(22 * k),
    out = slim ? 8 : 20,
    W = inner + (pad + out) * 2,
    cw = slim ? 112 : Math.round(166 * k),
    sw = slim ? 150 : Math.round(248 * k),
    wears = sent.crown && who !== null && who === board.king?.who;
  return (
    <Paper className="dl-sheet dl-sent" seed={23} rough={0.42} under="gold" taped>
      <h2 ref={head} tabIndex={-1} className="dl-head">
        <Fit w={inner} size={slim ? 70 : 120 * k} min={56}>
          {shout(big ?? name)}
        </Fit>
        <Fit className="dl-red" w={inner} size={slim ? 42 : 58 * k} min={56} style={{ marginTop: 10 }}>
          {shout(under ?? '')}
        </Fit>
      </h2>
      <div className="dl-sent-pic" style={{ height: H, margin: `${up}px ${-pad}px 0` }}>
        <Bake
          w={W + 20}
          h={H + up + 20}
          style={{ left: -out - 10, top: -up }}
          need={[cutFile(champ)]}
          on={[champ, who === null, wears]}
          label={`${called(board, who ?? board.me)} as ${nameOf(champ)}`}
          draw={(g) => {
            g.translate(10, up);
            const room = { x0: 6, y0: 6, x1: W - 6, y1: H - 6 },
              at: [number, number] = [W * (slim ? 0.7 : 0.68), H * (wears ? 0.6 : 0.44)];
            colour(g, who === null ? 'blue' : 'red', room, at, 91);
            const p = put(g, champ, 'red', room, at, H * (wears ? 0.17 : 0.2), { air: up - 6 });
            if (!p || !wears) return;
            // the whole crown or none: over a high head it gets smaller before the edge of the picture cuts it
            const c = crownSpot(champ, p),
              fits = Math.min(c.w, (c.y + up - 4) / 0.87);
            if (fits > c.w * 0.55) paintCrown(g, c.x, c.y, fits, 8);
          }}
        />
        <span className="dl-sent-card" style={{ left: pad }}>
          <CardArt card={sent.card} w={cw} h={Math.round(cw * 1.02)} />
          <Fit w={cw} size={slim ? 24 : 32 * k} min={50} max={118}>
            {shout(CARDS[sent.card].name)}
          </Fit>
        </span>
      </div>
      <div className="dl-sent-end">
        <p role="status" className="dl-sent-say">
          {!asked && (
            <span className="only-read">
              {big} {under}.{' '}
            </span>
          )}
          {say}
          {sent.crown && !off && ' It is for the crown, best of three.'}
        </p>
        {asked && (
          <Stamp className="dl-land" w={sw} h={Math.round(sw * 0.38)} tilt={-7}>
            SENT
          </Stamp>
        )}
      </div>
      <div className="dl-sent-do">
        <a className="btn gold" href={duelAt(sent.id)}>
          {step === 'pick' ? 'Pick your champion' : 'See the duel'}
        </a>
        <button type="button" className="btn" onClick={again}>
          {alone ? 'Send another card' : 'Call somebody else'}
        </button>
      </div>
    </Paper>
  );
}
