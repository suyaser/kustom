// One duel, from the call-out to the result: one poster on the wall that changes with it. Blue has called, red was called.
// Everything is painted once and lies on the stage in pieces. When the duel moves on, the same pieces go to their next
// place, so one picture turns into the next. Whoever has it open while both lock sees the cards turn and the poster slam in.
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  DUEL_UNDO_MS,
  DUEL_WAYS,
  type DuelBoard,
  type DuelBody,
  type DuelGame,
  type DuelPlayedCard,
  type DuelSide,
  type DuelView,
  type DuelWay,
  missing,
  serverNow,
  useDuel,
  useServerNow,
} from '../data/duel';
import { LIVE } from '../data/facts';
import { signIn } from '../live';
import { PLAYING, useNight } from '../night';
import {
  calm,
  FACES,
  Fit,
  faceFile,
  Name,
  Pasted,
  type Pt,
  printed,
  shout,
  snapshot,
  tear,
  usePictures,
  useStage,
  useType,
  whose,
} from '../pages/fighters-kit';
import { Burst, heard, useKnock } from '../pages/tonight-kit';
import { bust, Cut, photo, scrap, setLine, within } from '../pages/tonight-press';
import { once } from '../sound/evening';
import { tick } from '../sound/hands';
import { nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, fit, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, DEEP } from '../ui/paint';
import { askWho } from '../ui/who';
import { Ribbon, WhoWins } from './calls';
import { Choose, Front, INKS, playedBy } from './champs';
import { CupArt } from './cup-kit';
import { cupAt, roundIn } from './cup-words';
import {
  CardArt,
  CardBack,
  champOf,
  crownSpot,
  Left,
  paintCrown,
  Stamp,
  usePress,
  WHEEL,
  Wheel,
} from './kit';
import {
  after,
  cupOf,
  cupWon,
  ending,
  isFinal,
  mostOf,
  needsOf,
  roundOf,
  spare,
  through,
  winnerOf,
} from './match';
import {
  BY,
  CARDS,
  cardOf,
  clock,
  DUEL_FRONT,
  duelAt,
  headline,
  headlineText,
  movedSay,
  nameIn,
  other,
  over,
  RULE,
  rankName,
  sideOf,
  standing,
  WAYS,
  whoIs,
} from './words';
import './page.css';

const SIDES: DuelSide[] = ['a', 'b'],
  RED = '#e4002e',
  HOW = 'Make a custom game in League, one against one, and play mid.';
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const list = (view: DuelView) => view.games[view.games.length - 1];

/* ------------------------------------------------------------------ what just happened */

/** What is shown while somebody watches: the wheel turns, the cards turn, they cross over (Enemy's Choice), the poster slams in, the loser's half falls down. */
type Act = 'spin' | 'turn' | 'cross' | 'slam' | 'fall';
const LASTS: Record<Act, number> = { spin: 3500, turn: 900, cross: 560, slam: 1000, fall: 900 };

function actsOf(was: DuelView, now: DuelView): Act[] {
  if (now.step === 'done') return was.step === 'done' ? [] : ['fall'];
  if (now.step === 'off') return was.step !== 'off' && cupWon(now) ? ['fall'] : [];
  const acts: Act[] = [];
  if (was.step === 'called' && now.card === 'spin' && now.plays) acts.push('spin');
  if (now.step === 'play' && now.picks && (!was.picks || was.games.length !== now.games.length)) {
    acts.push('turn');
    if (now.plays === 'choice') acts.push('cross');
    acts.push('slam');
  }
  return acts;
}
/** Is the page in front of somebody? What happened behind another window is shown when they come back. */
function useShown(): boolean {
  const [on, set] = useState(() => !document.hidden);
  useEffect(() => {
    const f = () => set(!document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  return on;
}
/** `run`: it is on right now. Otherwise it waits for somebody to look. */
function useActs(view: DuelView, still: boolean): { act: Act | null; run: boolean } {
  const [was, keep] = useState(view),
    [acts, queue] = useState<Act[]>([]),
    shown = useShown(),
    [act] = acts;
  if (was !== view) {
    keep(view);
    const next = still ? [] : actsOf(was, view);
    if (next.length > 0) queue(next);
  }
  useEffect(() => {
    if (!act || !shown) return;
    const t = setTimeout(() => queue((l) => l.slice(1)), LASTS[act]);
    return () => clearTimeout(t);
  }, [act, shown]);
  return { act: act ?? null, run: act !== undefined && shown };
}
/** Everything stands: for whoever asked for calm, and while they are playing a round. */
function useStill(): boolean {
  const { phase } = useNight(),
    [less, set] = useState(calm);
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)'),
      f = () => set(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return less || (LIVE !== null && phase === 'on' && PLAYING);
}
function useOffline(): boolean {
  const [off, set] = useState(() => !navigator.onLine);
  useEffect(() => {
    const f = () => set(!navigator.onLine);
    addEventListener('online', f);
    addEventListener('offline', f);
    return () => {
      removeEventListener('online', f);
      removeEventListener('offline', f);
    };
  }, []);
  return off;
}

/* ------------------------------------------------------------------ where everything lies */

type Look = 'call' | 'wheel' | 'cards' | 'poster' | 'won' | 'off';
interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}
interface Half {
  /** The four corners of their sheet: left above, right above, right below, left below. */
  quad: Pt[];
  face: Pt;
  r: number;
  floor: number;
  /** Where the scissors go at the latest. */
  crop: Pt[];
  name: Spot;
}
/** What a match of a tournament needs room for: how it stands, and the cup itself when somebody has won it. */
interface Match {
  score: boolean;
  won: boolean;
}
interface Plan {
  tall: boolean;
  half: Record<DuelSide, Half>;
  /** The secret cards. */
  slot: Record<DuelSide, Spot>;
  /** The card that is played. */
  card: Spot | null;
  /** VS, or the score. */
  mid: Spot;
  /** The words between the two names, their middle. */
  verb: Pt;
  /** Where somebody picks, and where the wheel turns. */
  desk: Spot;
  /** The headline of a result, the loser's old poster, the stamp. */
  loud: Spot;
  lost: Spot;
  how: Spot;
  /** The paper cup, in the final. */
  cup?: Spot;
}
const spot = (x: number, y: number, w: number, h: number, tilt = 0): Spot => ({ x, y, w, h, tilt });

/** `W`, `H`: the stage. One above the other when it is higher than wide, else side by side. */
function plan(
  look: Look,
  W: number,
  H: number,
  desk: boolean,
  won: DuelSide | null,
  three = false,
  king = false,
  cup: Match | null = null,
): Plan {
  const tall = H > W * 0.95;
  // on a phone the two cards go up to the edge while somebody picks, and the champions get the rest
  if (look === 'cards' && desk && tall) {
    // in a tournament the name of the round hangs over them
    const low = cup ? 12 : 0,
      top = clamp(H * 0.27, 138, 230) + low,
      up = flat(W, top, clamp(top * 0.2, 30, 42)),
      ch = top - 36 - low,
      cw = Math.round(ch * 0.7);
    return {
      ...up,
      tall: true,
      // next to the way back, which hangs in the left corner
      slot: { a: spot(W * 0.5 - cw - 8, 32 + low, cw, ch, -3), b: spot(W * 0.5 + 12, 30 + low, cw, ch, 3) },
      card: spot(W - ch * 0.58 - 10, 12, ch * 0.58, ch * 0.78, 4),
      desk: spot(0, top - 4, W, H - top + 4),
    };
  }
  if (look === 'won' && won) return result(W, H, tall, won, king, cup);
  return tall ? stacked(W, H) : flat(W, H, clamp(H * 0.13, 40, 100), look === 'cards' && desk, three);
}

/** How wide the paper in the middle is, where somebody picks. */
const deskWide = (W: number, three: boolean): number =>
  clamp(W * (three ? 0.56 : 0.45), 380, three ? 940 : 760);

function flat(W: number, H: number, y0: number, desk = false, three = false): Plan {
  const small = H < 300,
    nh = small ? clamp(H * 0.2, 30, 44) : clamp(H * 0.165, 54, 122),
    y1 = H - nh * (small ? 0.4 : 0.62),
    t = W * 0.54,
    l = W * 0.46,
    face = y0 + (y1 - y0) * 0.41,
    r = Math.min((y1 - y0) * 0.235, W * 0.108),
    // three big cards want more room than a list of faces. What it leaves on its two sides is for the two, whole
    dw = deskWide(W, three),
    free = (W - dw) / 2,
    nw = desk ? free + 3 : W * 0.506;
  // the card that is played hangs in the middle, over the tear
  const room = H - nh - 24,
    cw = Math.min(W * 0.155, room * 0.6, 250),
    sh = Math.min(desk ? free * 1.03 : W * 0.31, (H - nh * 0.7 - 60) * (desk ? 0.88 : 0.94)),
    sw = Math.round(sh * 0.7),
    sx = desk ? free * 0.5 : W * 0.255;
  return {
    tall: false,
    half: {
      a: {
        quad: [
          [-40, y0 + 10],
          [t, y0],
          [l, y1],
          [-40, y1 + 8],
        ],
        face: [W * 0.262, face],
        r,
        floor: y1,
        crop: [
          [-90, -200],
          [t + W * 0.02, -200],
          [l + W * 0.05, y1 - 5],
          [-90, y1 - 1],
        ],
        name: spot(-12, H - nh - (small ? 0 : 8), nw + 12, nh, small ? -1 : -1.3),
      },
      b: {
        quad: [
          [t - 4, y0 - 8],
          [W + 40, y0 + 8],
          [W + 40, y1 - 4],
          [l - 4, y1 + 6],
        ],
        face: [W * 0.738, face],
        r,
        floor: y1,
        crop: [
          [t - W * 0.045, -200],
          [W + 90, -200],
          [W + 90, y1 - 8],
          [l - W * 0.045, y1 - 2],
        ],
        name: spot(W - nw, H - nh - (small ? 2 : 16), nw + 12, nh, small ? 0.8 : 1.1),
      },
    },
    slot: {
      a: spot(sx - sw / 2, 52, sw, sh, desk ? -3 : -4),
      b: spot(W - sx - sw / 2, 44, sw, sh, desk ? 2.6 : 3.4),
    },
    card: desk ? null : spot(W / 2 - cw / 2, 18, cw, cw * 1.46, 2),
    mid: spot(W / 2 - W * 0.064, y0 + (y1 - y0) * 0.24, W * 0.128, W * 0.094, -5),
    verb: [W / 2, H - nh - 32],
    desk: spot((W - dw) / 2, 12, dw, H - 14),
    loud: spot(0, 0, 0, 0),
    lost: spot(0, 0, 0, 0),
    how: spot(0, 0, 0, 0),
  };
}

function stacked(W: number, H: number): Plan {
  const nh = clamp(H * 0.115, 44, 96),
    y0 = clamp(H * 0.1, 40, 92),
    y1 = H - nh * 0.6,
    m = (y0 + y1) / 2,
    s = Math.min((y1 - y0) * 0.04, W * 0.05),
    half = m - y0,
    r = Math.min(half * 0.25, W * 0.16),
    cw = clamp(W * 0.26, 76, 190),
    sh = half * 0.9,
    sw = Math.round(sh * 0.7);
  return {
    tall: true,
    half: {
      a: {
        quad: [
          [-40, y0 + 6],
          [W + 40, y0 - 4],
          [W + 40, m - s],
          [-40, m + s],
        ],
        face: [W * 0.35, y0 + half * 0.42],
        r,
        floor: m + s,
        crop: [
          [-90, -200],
          [W + 90, -200],
          [W + 90, m - s],
          [-90, m + s],
        ],
        name: spot(-10, m + s - nh * 0.96, W * 0.72 + 10, nh, -2.6),
      },
      b: {
        quad: [
          [-40, m + s - 4],
          [W + 40, m - s - 4],
          [W + 40, y1 + 4],
          [-40, y1 - 4],
        ],
        face: [W * 0.655, m + half * 0.5],
        r,
        floor: y1,
        crop: [
          [-90, m + s - half * 0.16],
          [W + 90, m - s - half * 0.16],
          [W + 90, y1 - 3],
          [-90, y1 - 10],
        ],
        name: spot(W * 0.2, H - nh - 5, W * 0.8 + 10, nh, -1.8),
      },
    },
    slot: {
      a: spot(W * 0.3 - sw / 2, y0 + half * 0.02, sw, sh, -4),
      b: spot(W * 0.7 - sw / 2, m + half * 0.06, sw, sh, 3.4),
    },
    card: spot(W - cw - 12, 8, cw, cw * 1.36, 4),
    mid: spot(W * 0.74, m - s - W * 0.12, W * 0.22, W * 0.155, -5),
    verb: [W * 0.855, m - s - nh * 0.16],
    desk: spot(W * 0.5 - Math.min(W * 0.42, H * 0.3), H * 0.16, Math.min(W * 0.84, H * 0.6), H * 0.68),
    loud: spot(0, 0, 0, 0),
    lost: spot(0, 0, 0, 0),
    how: spot(0, 0, 0, 0),
  };
}

/** The winner takes the wall: their sheet grows over it, the headline stands next to them and the loser is a small grey poster. */
function result(W: number, H: number, tall: boolean, won: DuelSide, king: boolean, cup: Match | null): Plan {
  const base = tall ? stacked(W, H) : flat(W, H, clamp(H * 0.13, 40, 100)),
    a = won === 'a',
    // everything is worked out for a winner on the left
    x = (u: number, w = 0) => (a ? u : W - u - w),
    turn = (q: Pt[]): Pt[] => {
      if (a) return q;
      const [p0, p1, p2, p3] = q.map(([u, v]): Pt => [W - u, v]);
      return p0 && p1 && p2 && p3 ? [p1, p0, p3, p2] : q;
    };
  if (!tall) {
    const nh = clamp(H * 0.165, 54, 122),
      top = clamp(H * 0.09, 30, 70),
      y1 = H - nh * 0.62,
      lw = Math.min(W * 0.13, H * 0.27),
      hw = Math.min(W * 0.24, 330),
      // the headline of a winner on the right begins under the name of the round
      under = cup && !a ? strips(W).foot - 56 : 0,
      s = Math.min(H * 0.52, W * 0.26);
    return {
      ...base,
      half: {
        ...base.half,
        [won]: {
          quad: turn([
            [-40, top + 6],
            [W * 0.585, top - 6],
            [W * 0.525, y1 + 4],
            [-40, y1 + 12],
          ]),
          // with the crown on their head they stand lower
          face: [x(W * (cup?.won ? 0.225 : 0.285)), top + (y1 - top) * (king ? 0.55 : 0.44)],
          r: Math.min((y1 - top) * (king ? 0.24 : 0.27), W * 0.125),
          floor: y1,
          crop: turn([
            [-90, -200],
            [W * 0.62, -200],
            [W * 0.56, y1 - 4],
            [-90, y1 - 2],
          ]),
          name: spot(a ? -12 : W * 0.5, H - nh - 8, W * 0.5 + 12, nh, a ? -1.3 : 1.2),
        },
      },
      mid: spot(x(W * 0.655, W * 0.17), H - W * 0.125 - 8, W * 0.17, W * 0.12, -4),
      loud: spot(
        x(W * 0.612, W * 0.362),
        (a ? 26 : 62) + under,
        W * 0.362,
        H - lw * 1.36 - (a ? 58 : 94) - under,
      ),
      lost: spot(x(W * 0.968 - lw, lw), H - lw * 1.36 - 4, lw, lw * 1.36, a ? 4 : -4),
      ...(cup?.won
        ? {
            how: spot(x(W * 0.59 - hw * 0.8, hw * 0.8), top + 6, hw * 0.8, hw * 0.22, a ? 5 : -5),
            cup: spot(x(W * 0.475 - s / 2, s), H - nh - 4 - s * 0.97, s, s, a ? 6 : -6),
          }
        : {
            how: spot(x(W * 0.57 - hw * 0.62, hw), H * (king ? 0.62 : 0.6), hw, hw * 0.27, a ? -7 : 6),
          }),
    };
  }
  const nh = clamp(H * 0.115, 42, 92),
    top = clamp(H * 0.09, 40, 88),
    m = H * 0.5,
    lw = clamp(W * 0.2, 66, 150),
    hw = Math.min(W * 0.42, 260),
    // a duel for the crown: the score wants room next to the name, and the crown stands clear of the way back
    wide = king || cup?.score ? 0.74 : 0.84,
    line = m - nh * 0.62,
    // the cup stands on the score, and that lies higher than the name on a tablet
    foot = Math.min(line, m - nh * 0.14 - W * 0.085 - 4),
    s = clamp(foot - lw * 1.34, 92, W * 0.46);
  return {
    ...base,
    half: {
      ...base.half,
      [won]: {
        quad: turn([
          [-40, top + 4],
          [W + 40, top - 6],
          [W + 40, m - 8],
          [-40, m + 6],
        ]),
        face: [x(W * (king ? (a ? 0.47 : 0.33) : 0.37)), top + (m - top) * (king ? 0.56 : 0.44)],
        r: Math.min((m - top) * (king ? 0.24 : 0.27), W * 0.17),
        floor: m,
        crop: turn([
          [-90, -200],
          [W + 90, -200],
          [W + 90, m - 12],
          [-90, m + 2],
        ]),
        name: spot(a ? -10 : W * (1 - wide), m - nh * 0.62, W * wide + 10, nh, a ? -2.2 : 1.6),
      },
    },
    // the score lies at the end of the name, on the same line
    mid: spot(x(W * 0.725, W * 0.255), m - nh * 0.14 - W * 0.085, W * 0.255, W * 0.17, a ? -5 : 4),
    loud: spot(16, m + nh * 0.52, W - 32, H - m - nh * 0.52 - 4),
    // on the left the round hangs in the corner
    lost: spot(
      a ? W - lw - 12 : cup ? 12 : Math.max(104, W * 0.2),
      cup && !a ? strips(W).foot - 4 : 10,
      lw,
      lw * 1.34,
      a ? 5 : -5,
    ),
    ...(cup?.won
      ? {
          how: spot(x(W * 0.17, hw * 0.92), line - hw * 0.25 - 4, hw * 0.92, hw * 0.25, a ? -5 : 5),
          // on the left it stands beside the poster of the one who lost
          cup: a
            ? spot(W - s + 2, foot - s * 0.92, s, s, 6)
            : spot(12 + lw * 0.86, foot - W * 0.25 * 0.92, W * 0.25, W * 0.25, -4),
        }
      : cup && !a
        ? // that poster hangs where the stamp would be, so the stamp goes under the chin of the winner
          { how: spot(W * 0.83 - hw * 0.92, line - hw * 0.25 - 4, hw * 0.92, hw * 0.25, 5) }
        : { how: spot(x(W - hw - 8, hw), m - nh * 0.62 - hw * 0.27 - 10, hw, hw * 0.27, a ? -6 : 5) }),
  };
}

/* ------------------------------------------------------------------ pieces of paper that go from place to place */

/** One piece on the wall. When `on` changes it goes from where it lay to where it lies now, in the size it had. A window that is resized moves nothing. */
function Piece({
  at,
  on,
  still,
  ms = 440,
  className,
  style,
  children,
}: {
  at: Spot;
  on: string;
  still: boolean;
  ms?: number;
  className?: string | undefined;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    now = useRef(at),
    was = useRef(on),
    from = useRef<{ since: number; at: Spot } | null>(null),
    { x, y, w, h, tilt } = at,
    lies = `rotate(${tilt}deg)`;
  useLayoutEffect(() => {
    const old = now.current;
    now.current = { x, y, w, h, tilt };
    if (was.current !== on) {
      was.current = on;
      from.current = { since: performance.now(), at: old };
    }
    const f = from.current,
      e = ref.current;
    if (!f || !e || still) return;
    // the stage may get its new height a moment after the step has changed: it still starts from the old place
    const gone = performance.now() - f.since,
      o = f.at;
    if (gone > 250 || (o.x === x && o.y === y && o.w === w && o.h === h && o.tilt === tilt)) return;
    const a = e.animate(
      [
        {
          transform: `translate(${o.x + o.w / 2 - x - w / 2}px,${o.y + o.h / 2 - y - h / 2}px) rotate(${o.tilt}deg) scale(${o.w / w},${o.h / h})`,
        },
        { transform: `rotate(${tilt}deg)` },
      ],
      { duration: ms, easing: 'cubic-bezier(.3,0,.2,1)' },
    );
    a.currentTime = gone;
    return () => a.cancel();
  }, [x, y, w, h, tilt, on, still, ms]);
  return (
    <div
      ref={ref}
      className={cx('dp-piece', className)}
      style={{ ...style, left: x, top: y, width: w, height: h, transform: lies }}
    >
      {children}
    </div>
  );
}

const edges = (quad: Pt[]) => {
  const xs = quad.map((p) => p[0]),
    ys = quad.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return spot(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
};
/** One corner's printed paper, torn on all four sides. `grey`: the colour has gone out of it. */
function Sheet({
  side,
  half,
  grey,
  gold,
  className,
}: {
  side: DuelSide;
  half: Half;
  grey?: boolean;
  /** Whoever has won a tournament stands before gold. */
  gold?: boolean;
  className?: string;
}) {
  const { x, y, w, h } = edges(half.quad),
    m = 30,
    W = w + m * 2,
    H = h + m * 2,
    at = (o: number): Pt[] => {
      const p = half.quad.map(
        ([u, v], i): Pt => [
          u - x + m + (i === 0 || i === 3 ? -o : o),
          v - y + m + (i < 2 ? -o : o) * (o ? 1 : 0),
        ],
      );
      return p[0] ? [...p, p[0]] : p;
    },
    rough = clamp(Math.min(w, h) / 560, 0.4, 1);
  return (
    <Bake
      className={className}
      w={W}
      h={H}
      on={[side, grey, gold, ...half.quad.flat().map(Math.round)]}
      style={{ left: x - m, top: y - m }}
      draw={(g) =>
        printed(g, gold ? 'red' : INKS[side], W, H, {
          core: tear(at(7 * rough + 2), side === 'a' ? 5 : 9, rough),
          shape: tear(at(0), side === 'a' ? 12 : 16, rough),
          stops: grey
            ? [
                [0, '#77716c'],
                [0.5, '#a39d95'],
                [1, '#cfc9be'],
              ]
            : gold
              ? [
                  [0, '#ffef9a'],
                  [0.5, '#ffc93a'],
                  [1, '#ff9a1a'],
                ]
              : DEEP[INKS[side]],
          sun: [half.face[0] - x + m, half.face[1] - y + m],
          n: 24,
          step: Math.max(6, Math.min(w, h) / 58),
          ...(grey ? { ink: '#3c3836' } : gold ? { ink: '#e2600c' } : {}),
          wear: 0.35,
          fold: 0.4,
        })
      }
    />
  );
}
/** Paintings with holes beside the face: the scissors stay this close to it, or the holes are white patches. */
const CLOSE: Record<string, number> = { Ezreal: 1.66 };
/** The figure for that half, and the scissors' line for it. A picture nobody has cut out yet is cut to head and shoulders. */
function figure(champ: string, half: Half, side: DuelSide) {
  const { face, r } = half,
    near = CLOSE[champ],
    crop = near
      ? half.crop.map(([x, y], i): Pt => {
          const wide = r * (i < 2 ? near + 0.12 : near - 0.2);
          return [side === 'a' ? Math.min(x, face[0] + wide) : Math.max(x, face[0] - wide), y];
        })
      : half.crop;
  return { champ, at: face, r, floor: half.floor, crop: photo(champ) ? bust(face, r, 5) : crop };
}

/** A secret card. It turns over when somebody may see what is on it. */
function Flip({
  champ,
  side,
  w,
  h,
  wait = 0,
  still,
}: {
  champ: string | null;
  side: DuelSide;
  w: number;
  h: number;
  wait?: number;
  still: boolean;
}) {
  const [up, set] = useState(still && champ !== null),
    last = useRef(champ);
  if (champ) last.current = champ;
  useEffect(() => {
    const t = setTimeout(() => set(champ !== null), champ ? wait : 0);
    return () => clearTimeout(t);
  }, [champ, wait]);
  return (
    <span className={cx('dp-flip', up && 'up')}>
      <span className="dp-flip-back">
        <CardBack w={w} h={h} label={champ ? '' : 'A secret pick'} />
      </span>
      <span className="dp-flip-front">
        {last.current && <Front champ={last.current} side={side} w={w} h={h} label={nameOf(last.current)} />}
      </span>
    </span>
  );
}

/** Their name on a strip of their colour. It leads to their duel card. */
function Plate({
  board,
  view,
  side,
  at,
  on,
  W,
  still,
  you,
  hit,
  near,
}: {
  board: DuelBoard;
  view: DuelView;
  side: DuelSide;
  at: Spot;
  on: string;
  W: number;
  still: boolean;
  you: boolean;
  hit: boolean;
  /** The tag "You" hangs at the inner end: at the outer one lies the card that is played. */
  near: boolean;
}) {
  const who = whoIs(view, side),
    name = nameIn(board, view, side),
    { w, h } = at,
    pad = Math.max(8, h * 0.16),
    l = Math.max(0, -at.x) + pad,
    // the yellow strip lies a little over the end of the blue one
    r = Math.max(side === 'a' && w < W * 0.6 ? W * 0.014 : 0, at.x + w - W) + pad,
    body = (
      <>
        <Ribbon side={side} w={w} h={h} seed={side === 'a' ? 21 : 34} />
        <span className="dp-plate-in" style={{ left: l, right: r }}>
          <Fit w={w - l - r} size={(h * 0.72) / 0.74}>
            {shout(name)}
          </Fit>
        </span>
        {you && (
          <span className="dp-you" style={side === 'a' || near ? { left: l } : { right: r }}>
            You
          </span>
        )}
      </>
    );
  return (
    <Piece at={at} on={on} still={still} className={cx('dp-name', side)}>
      {who ? (
        <a
          className={cx('dp-plate', side, hit && 'hit')}
          href={cardOf(who)}
          aria-label={`${name}, duel card`}
        >
          {body}
        </a>
      ) : (
        <span className={cx('dp-plate', side, hit && 'hit')}>{body}</span>
      )}
    </Piece>
  );
}

/** VS, or how it stands in a duel for the crown: letters on a black scrap. */
function Middle({
  text,
  at,
  on,
  still,
  land,
}: {
  text: string;
  at: Spot;
  on: string;
  still: boolean;
  land: boolean;
}) {
  const { w, h } = at;
  return (
    <Piece at={at} on={on} still={still} className="dp-mid">
      <span className={cx('dp-vs', land && 'land')}>
        <Bake
          w={w + 40}
          h={h + 40}
          on={[]}
          style={{ left: -20, top: -20 }}
          draw={(g) => scrap(g, w + 40, h + 40, { seed: 8, tone: 'ink', rough: clamp(w / 260, 0.25, 0.7) })}
        />
        <Fit w={w * 0.76} size={(h * 0.6) / 0.74} max={120}>
          {text}
        </Fit>
      </span>
    </Piece>
  );
}

/** The card that is played: its picture, its name, and where there is room what it means. */
function Played({ view, at, on, still }: { view: DuelView; at: Spot; on: string; still: boolean }) {
  const card = view.plays ?? view.card,
    { name, rule } = CARDS[card],
    { w } = at,
    big = w >= 150,
    // a small card has its two words one below the other
    lines = big ? [name] : name.split(' '),
    m = Math.max(4, w * 0.035),
    iw = w - m * 2;
  return (
    <Piece at={at} on={on} still={still} className="dp-card">
      <div className="dp-card-in" style={{ padding: m }}>
        <CardArt card={card} w={iw} h={Math.round(iw * (big ? 0.92 : lines.length > 1 ? 0.84 : 1.02))} />
        <div className="dp-card-name">
          {lines.map((line) => (
            <Fit key={line} w={iw - m} size={(big ? w * 0.13 : Math.max(12.5, w * 0.14)) / 0.74} max={108}>
              {shout(line)}
            </Fit>
          ))}
        </div>
        {big && <p>{rule}</p>}
      </div>
      {view.crown && big && <span className="dp-for">For the crown</span>}
    </Piece>
  );
}

/** The wheel of Spin: it turns once and stops on what the server drew. */
function Turning({ plays, at, run }: { plays: DuelPlayedCard; at: Spot; run: boolean }) {
  const ref = useRef<HTMLSpanElement>(null),
    size = Math.floor(Math.min(at.w, at.h * 0.8)),
    i = WHEEL.indexOf(plays),
    [stopped, stop] = useState(false);
  useEffect(() => {
    const e = ref.current;
    if (!e || !run) return;
    const all = 360 * 5 - 90 * i,
      ms = 2500,
      a = e.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${all}deg)` }], {
        duration: ms,
        easing: 'cubic-bezier(.1,.55,.2,1)',
        fill: 'forwards',
      });
    // a tick whenever the edge of a field runs under the pointer
    const edge = Array.from({ length: Math.floor((all + 45) / 90) }, (_, n) => (n * 90 + 45) / all),
      t = edge
        .slice(-6)
        .map((part, n, l) =>
          setTimeout(() => heard() && tick(l.length - n), ms * when(part, 0.1, 0.55, 0.2, 1)),
        );
    t.push(
      setTimeout(() => {
        stop(true);
        if (heard()) tick(0);
      }, ms),
    );
    return () => {
      a.cancel();
      t.forEach(clearTimeout);
    };
  }, [run, i]);
  return (
    <div className="dp-turning" style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
      <span className="dp-wheel" style={{ width: size, height: size }}>
        <span ref={ref} className="dp-wheel-in">
          <Wheel size={size} />
        </span>
        <Bake
          w={size * 0.16}
          h={size * 0.17}
          on={[]}
          style={{ left: size * 0.42, top: -size * 0.06 }}
          draw={(g, w, h) => {
            g.shadowColor = 'rgba(0,0,0,.5)';
            g.shadowBlur = 8 * (g.getTransform().a || 1);
            for (const [o, c] of [
              [0, '#fffdf6'],
              [w * 0.09, RED],
            ] as const) {
              g.fillStyle = c;
              g.beginPath();
              g.moveTo(w * 0.1 + o * 1.3, h * 0.08 + o * 0.7);
              g.lineTo(w * 0.9 - o * 1.3, h * 0.08 + o * 0.7);
              g.lineTo(w * 0.5, h * 0.92 - o * 1.5);
              g.fill();
              g.shadowColor = 'transparent';
            }
          }}
        />
      </span>
      <span className={cx('dp-landed', stopped && 'on')}>
        <Fit w={at.w * 0.9} size={Math.min(at.w * 0.15, 74)} max={116}>
          {shout(CARDS[plays].name)}
        </Fit>
      </span>
    </div>
  );
}
/** At which part of its time a movement with this easing is `part` of its way. */
function when(part: number, x1: number, y1: number, x2: number, y2: number): number {
  const of = (u: number, p: number, q: number) => 3 * (1 - u) ** 2 * u * p + 3 * (1 - u) * u * u * q + u ** 3;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 20; i++) {
    const u = (lo + hi) / 2;
    if (of(u, y1, y2) < part) lo = u;
    else hi = u;
  }
  return of(lo, x1, x2);
}

function photoSize(W: number, H: number) {
  const s = clamp(Math.min(W * 0.07, H * 0.15), 44, 96),
    b = Math.max(4, s * 0.06);
  return { s, b, w: s + b * 2, h: s + b + 30 };
}
/** What they have won in a duel for the crown, pinned up on their side: a photo of their champion for every game. */
function Won({
  view,
  side,
  W,
  H,
  tall,
  stack,
  room,
}: {
  view: DuelView;
  side: DuelSide;
  W: number;
  H: number;
  tall: boolean;
  /** One below the other: on the result the crown is as wide as the wall lets it be. */
  stack: boolean;
  /** How high the pile of them may be. A match over five games has more than a duel for the crown. */
  room?: number | undefined;
}) {
  const games = view.games
      .map((game, i) => ({ ...game, no: i + 1 }))
      .filter((game): game is DuelGame & { no: number } => game.won === side && game.picks !== null),
    ahead = view.cup?.lead === side,
    n = games.length + (ahead ? 1 : 0);
  if (n === 0) return null;
  const size = photoSize(W, H),
    // on a phone they hang one below the other, without the line that says how
    bare = tall || (view.cup !== null && size.w < 74),
    under = bare ? size.b : size.h - size.s - size.b,
    s = room === undefined ? size.s : Math.floor(Math.min(size.s, (room - 7 * (n - 1)) / n - size.b - under)),
    { b } = size,
    w = s + b * 2,
    h = s + b + under;
  const all: (DuelGame & { no: number })[] = ahead
    ? [{ no: 0, won: side, way: 'gaveup', by: 'players', picks: null, seconds: null }, ...games]
    : games;
  return all.map((game, i) => {
    const champ = game.picks?.[side] ?? 'New',
      edge = tall ? 12 : 22,
      at = stack
        ? {
            left: side === 'a' ? edge : undefined,
            right: side === 'b' ? edge : undefined,
            top: i * (h + 7),
          }
        : {
            left: side === 'a' ? 22 + i * (w + 12) : undefined,
            right: side === 'b' ? 22 + i * (w + 12) : undefined,
          };
    return (
      <span
        key={game.no}
        className={cx('dp-photo', side)}
        style={{ ...at, width: w, height: h, rotate: `${[-4, 3, -2][i] ?? 0}deg` }}
        role="img"
        aria-label={
          game.no === 0
            ? 'One game up from the start, because they came here unbeaten'
            : `Game ${game.no}: won ${BY[game.way]} with ${nameOf(champ)}`
        }
      >
        <Bake
          w={w + 20}
          h={h + 20}
          need={[faceFile(champ), FACES]}
          on={[champ, game.no === 0]}
          style={{ left: -10, top: -10 }}
          draw={(g) => {
            const d = g.getTransform().a || 1;
            g.save();
            g.shadowColor = 'rgba(0,0,0,.5)';
            g.shadowBlur = 8 * d;
            g.shadowOffsetY = 4 * d;
            g.fillStyle = '#fffdf6';
            g.fillRect(10, 10, w, h);
            g.restore();
            if (game.no) return snapshot(g, champ, 10 + w / 2, 10 + b + s / 2, s, 0, 0);
            // the game nobody had to play
            g.fillStyle = '#ffc629';
            g.fillRect(10 + b, 10 + b, s, s);
            g.fillStyle = '#0d0b0c';
            setLine(g, '+1', 10 + b + s * 0.14, 10 + b + s * 0.26, s * 0.72, s * 0.5);
          }}
        />
        {!bare && (
          <b>
            {game.no === 0
              ? 'Unbeaten'
              : game.seconds
                ? clock(game.seconds)
                : game.way === 'gaveup'
                  ? 'Won'
                  : WAYS[game.way]}
          </b>
        )}
      </span>
    );
  });
}

/* ------------------------------------------------------------------ the stage */

/** Whom the two stand there as before they have picked. Never the same painting twice. */
function people(board: DuelBoard, view: DuelView): Record<DuelSide, string> {
  const a = champOf(board, view.a),
    b = champOf(board, view.b);
  if (a !== b || view.b === null) return { a, b };
  return { a, b: playedBy(board, view.b).find((champ) => champ !== a && META[champ]) ?? b };
}
const OFF: Record<string, string> = {
  refused: 'CHICKENED OUT',
  withdrawn: 'TAKEN BACK',
  late: 'TOO LATE',
  left: 'WALKED OUT',
  host: 'CALLED OFF',
};
/** The same in a tournament, when it was neither of the two alone. */
const NOBODY: Record<string, string> = { late: 'NOBODY CAME', left: 'BOTH GAVE UP', host: 'NEVER SETTLED' };

/** How big the two strips are that say which match it is, where the lower one hangs and where they end. */
function strips(W: number) {
  const phone = W < 620,
    top = phone ? 4 : 9,
    h1 = phone ? 40 : clamp(W * 0.042, 44, 74),
    h2 = phone ? 32 : clamp(W * 0.027, 34, 46),
    // the upper one hangs askew and its edge is torn: however long the name of the round is, it never bites into the letters below
    low = top + h1 + (phone ? 8.5 : 12.5) + W * 0.004;
  return { phone, top, h1, h2, low, foot: low + h2 + (phone ? 3 : 8) };
}
/** Where the cup stands while the two still fight for it: between them, and never over a face. */
function cupAtStake(look: Look, p: Plan, W: number, H: number, picking: boolean): Spot | null {
  const { a } = p.half;
  if (look === 'poster') {
    const s = p.tall ? clamp(H * 0.27, 84, 140) : clamp(p.mid.y + 4, 74, 270);
    return p.tall ? spot(W - s + 4, 0, s, s, 5) : spot(W / 2 - s / 2, 3, s, s, 3);
  }
  if (look !== 'cards') return null;
  if (picking) return p.tall ? null : spot(p.desk.x + p.desk.w - 92, -8, 132, 132, 8);
  const low = p.card ? p.card.y + p.card.h : H * 0.4,
    s = clamp(a.name.y + (p.tall ? a.name.h * 0.5 : 6) - low, 80, p.tall ? 150 : 240);
  return spot(p.tall ? W * 0.78 - s / 2 : W / 2 - s / 2, low, s, s, 4);
}

function Scene({
  board,
  view,
  me,
  act,
  run,
  still,
  chosen,
  choose,
  w: W,
  h: H,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide | null;
  act: Act | null;
  run: boolean;
  still: boolean;
  chosen: string | null;
  choose: (champ: string) => void;
  w: number;
  h: number;
}) {
  const cup = view.cup,
    // a final nobody had to play has a winner all the same
    won = winnerOf(view),
    goes = cup && view.step === 'off' ? through(board, view) : undefined;
  const look: Look =
      act === 'spin'
        ? 'wheel'
        : act === 'turn' || act === 'cross'
          ? 'cards'
          : view.step === 'called'
            ? 'call'
            : view.step === 'pick'
              ? 'cards'
              : view.step === 'off' && !won
                ? 'off'
                : (view.step === 'done' || won) && !(act === 'fall' && !run)
                  ? 'won'
                  : 'poster',
    picking = look === 'cards' && act === null && view.does.includes('lock') && me !== null,
    slam = act === 'slam' && run,
    fall = act === 'fall' && run,
    crown = crownAt(view),
    score = needsOf(view) > 1 && view.score.a + view.score.b > 0,
    match: Match | null = cup && { score, won: cupWon(view) !== null },
    p = under(
      plan(look, W, H, picking, won, view.offer !== null, view.crown, match),
      crown === 'b' && look !== 'won',
    ),
    cards = slam ? plan('cards', W, H, false, null) : p,
    on = `${look}${picking}${act === 'cross'}`,
    who = people(board, view),
    choice = view.plays === 'choice',
    champs = view.picks ?? (won ? (list(view)?.picks ?? null) : null) ?? who,
    stands = look === 'call' || (look === 'off' && !view.picks) ? who : champs,
    files = SIDES.map((side) => cutFile(stands[side])),
    there = usePictures(files),
    turned = act === 'turn' || act === 'cross' || slam;

  // whose fault it was that nothing came of it: their half hangs down and has lost its colour
  const blame = look === 'off' ? (view.off?.by ?? null) : null,
    // in a tournament it is whoever does not go through, and that can be both
    out = (side: DuelSide) => (cup ? look === 'off' && goes !== undefined && goes !== side : blame === side),
    figures = look === 'call' || look === 'poster' || look === 'off' || look === 'won',
    shown = look === 'won' && won && !fall ? [won] : SIDES,
    pinned = (side: DuelSide) =>
      photosAt(p, side, look, W, H, picking, cup && side === 'a' ? strips(W).foot : 0),
    trophy =
      !cup || !isFinal(view) || p.cup || act === 'turn' || act === 'cross'
        ? null
        : cupAtStake(look, p, W, H, picking);

  const spotOf = (side: DuelSide) => {
    const half = p.half[side];
    if (!figures) {
      const s = p.slot[side];
      return picking && p.tall
        ? { x: s.x + s.w / 2, y: s.y + s.h * 0.17, w: s.w * 0.56 }
        : { x: s.x + s.w / 2, y: s.y + s.h * 0.23, w: s.w * 0.5 };
    }
    const f = figure(stands[side], half, side),
      placed = within(f.champ, INKS[side], W, H, f.at, f.r, f.floor, f.crop);
    if (!placed) return { x: half.face[0], y: half.face[1] - half.r, w: half.r * 2 };
    // A head that is too near the upper edge: the crown keeps its size and sits lower, down to the brow, and what is
    // still missing the figure goes down with it. On a phone the edge is the name of the one above.
    const c = crownSpot(f.champ, placed),
      up = p.half.a.name,
      roof = p.tall && side === 'b' && look !== 'won' ? up.y + up.h * 0.88 : 0,
      need = roof + 8 + c.w * 0.94,
      brow = Math.max(c.y, placed.y + (META[f.champ]?.face[1] ?? 0) * placed.k - c.w * 0.36),
      drop = clamp(need - brow, 0, p.tall ? half.r * 0.5 : H * 0.24);
    return { x: c.x, y: Math.max(c.y, Math.min(need, brow + drop)), w: c.w, drop, roof };
  };
  const high =
    !crown || look === 'wheel'
      ? null
      : crown === 'mid'
        ? look === 'call' || (look === 'cards' && !picking)
          ? p.card && { x: p.card.x + p.card.w / 2, y: p.card.y + p.card.w * 0.16, w: p.card.w * 0.86 }
          : picking
            ? null
            : { x: p.mid.x + p.mid.w / 2, y: p.mid.y + p.mid.h * 0.1, w: p.mid.w * 0.8 }
        : spotOf(crown);
  // whole at the upper edge of the stage, too: it is as wide as it has height
  const roof = high && 'roof' in high ? (high.roof ?? 0) : 0,
    wears = high && { ...high, w: Math.min(high.w, Math.max(24, (high.y - roof - 6) / 0.92)) },
    drop = high && 'drop' in high ? (high.drop ?? 0) : 0;

  return (
    <>
      {(look === 'cards' || look === 'wheel' || slam) &&
        SIDES.map((side) => (
          <Piece
            key={`sheet-${side}`}
            at={edges(cards.half[side].quad)}
            on={on}
            still={still}
            className="dp-half"
          >
            <Sheet side={side} half={moved(cards.half[side])} />
          </Piece>
        ))}
      {(look === 'cards' || slam) &&
        SIDES.map((side) => {
          const mine = me === side,
            at = act === 'cross' ? cards.slot[other(side)] : cards.slot[side],
            // Enemy's Choice: on their card lies what the other one has to play, until the cards cross over
            holds = turned && view.picks ? view.picks[choice ? other(side) : side] : null,
            champ = holds ?? (mine && !view.locked[side] ? chosen : null);
          return (
            <Piece key={`slot-${side}`} at={at} on={on} still={still} ms={480} className="dp-slot">
              <span className="dp-slot-in" key={view.games.length}>
                <Flip
                  champ={champ}
                  side={choice ? other(side) : side}
                  w={at.w}
                  h={at.h}
                  wait={turned ? 260 : 0}
                  still={still}
                />
                {view.locked[side] && !turned && (
                  <Stamp className="dp-locked" w={at.w * 0.94} h={at.w * 0.3} tilt={side === 'a' ? -9 : 7}>
                    LOCKED
                  </Stamp>
                )}
                {choice && champ && at.w > 100 && (
                  <span className="dp-to">For {nameIn(board, view, other(side))}</span>
                )}
              </span>
            </Piece>
          );
        })}
      {figures &&
        SIDES.filter((side) => shown.includes(side) || fall).map((side) => {
          const gone = look === 'won' && side !== won,
            half = gone ? plan('poster', W, H, false, null).half[side] : p.half[side],
            box = edges(half.quad),
            grey = out(side),
            f = figure(stands[side], half, side);
          return (
            <Piece
              key={`half-${side}`}
              at={grey ? { ...box, y: box.y + H * 0.03, tilt: side === 'a' ? -3.4 : 3.2 } : box}
              on={gone ? 'gone' : on}
              still={still || slam}
              ms={520}
              className={cx('dp-half', side, slam && 'crash', gone && 'falls', look === 'off' && 'off')}
            >
              <div className="dp-in" style={{ left: -box.x, top: -box.y, width: W, height: H }}>
                <Sheet side={side} half={half} grey={grey} gold={p.cup !== undefined && side === won} />
                <Cut
                  {...f}
                  side={INKS[side]}
                  w={W}
                  h={H}
                  lift={Math.max(8, half.r * 0.12)}
                  air={70 + (crown === side ? drop : 0)}
                  style={crown === side && drop > 0 ? { translate: `0 ${drop}px` } : undefined}
                  className={grey ? 'dp-grey' : undefined}
                  label={stands[side] === 'New' ? 'Nobody knows yet' : nameOf(stands[side])}
                />
              </div>
            </Piece>
          );
        })}
      {score &&
        (look === 'poster' || look === 'won' || (look === 'cards' && !(picking && p.tall))) &&
        shown.map((side) => (
          <div key={`won-${side}`} className="dp-photos" style={pinned(side)}>
            <Won
              view={view}
              side={side}
              W={W}
              H={H}
              tall={p.tall}
              stack={p.tall || look === 'won' || (cup !== null && look === 'cards' && !picking)}
              room={cup && !picking ? p.half[side].name.y - Number(pinned(side).top) - 8 : undefined}
            />
          </div>
        ))}
      {SIDES.filter((side) => look !== 'won' || side === won).map((side) => (
        <Plate
          key={`name-${side}`}
          board={board}
          view={view}
          side={side}
          at={p.half[side].name}
          on={on}
          W={W}
          still={still}
          you={me === side}
          hit={slam}
          near={picking && p.tall}
        />
      ))}
      {(look === 'call' || (look === 'cards' && !turned)) && p.card && (
        <Played view={view} at={p.card} on={on} still={still} />
      )}
      {look === 'wheel' && view.plays && <Turning plays={view.plays} at={p.desk} run={run} />}
      {(look === 'poster' || (look === 'won' && score)) && (
        <Middle
          text={
            !score
              ? 'VS'
              : look === 'won' && won === 'b'
                ? `${view.score.b}:${view.score.a}`
                : `${view.score.a}:${view.score.b}`
          }
          at={p.mid}
          on={on}
          still={still}
          land={slam}
        />
      )}
      {look === 'call' && (
        <span className="dp-verb" style={{ left: p.verb[0], top: p.verb[1] }} aria-hidden>
          {view.revenge ? 'wants revenge on' : 'calls out'}
        </span>
      )}
      {picking && me && (
        <Desk board={board} view={view} me={me} at={p.desk} chosen={chosen} choose={choose} tall={p.tall} />
      )}
      {trophy && (
        <Piece
          at={trophy}
          on={on}
          still={still}
          className={cx('dp-cup-art', look === 'cards' && 'dp-cup-over')}
        >
          <CupArt size={trophy.w} no={cup?.cup} tilt={0} label={`The cup of ${cupOf(view)}`} />
        </Piece>
      )}
      {look === 'won' && won && <Result board={board} view={view} won={won} p={p} champ={champs} />}
      {look === 'poster' && !slam && <Claims view={view} p={p} W={W} H={H} />}
      {look === 'off' &&
        (cup ? (
          <OffStamps view={view} goes={goes} p={p} W={W} H={H} />
        ) : (
          <OffStamp view={view} p={p} W={W} H={H} />
        ))}
      {look === 'won' && p.cup && won && (
        <span
          className="dp-cup-won"
          style={{ left: p.cup.x, top: p.cup.y, width: p.cup.w, height: p.cup.h, rotate: `${p.cup.tilt}deg` }}
        >
          <CupArt
            size={p.cup.w}
            no={cup?.cup}
            tilt={0}
            label={`${cupOf(view)}, won by ${nameIn(board, view, won)}`}
          />
        </span>
      )}
      {fall && p.cup && (
        <Burst
          x={p.cup.x + p.cup.w / 2}
          y={p.cup.y + p.cup.h * 0.4}
          n={46}
          seed={cup?.cup ?? 1}
          tones={['#ffc629', '#fffdf6', '#e4002e', '#ffe680', '#1673ff']}
          far={Math.min(W, 1100) * 0.46}
          d={0.1}
          big={p.tall ? 1 : 1.5}
        />
      )}
      {wears && there && (
        <Piece
          at={{
            x: wears.x - wears.w * 0.75,
            y: wears.y - wears.w * 1.008,
            w: wears.w * 1.5,
            h: wears.w * 1.5,
            tilt: 0,
          }}
          on={on}
          still={still}
          ms={look === 'won' ? 820 : 480}
          className={cx('dp-crown', crown === 'mid' && 'top')}
        >
          <Bake
            label="The crown"
            w={wears.w * 1.5}
            h={wears.w * 1.5}
            on={[crown]}
            draw={(g, w) => paintCrown(g, w / 2, (w / 1.5) * 1.008, w / 1.5, crown === 'b' ? 8 : -8)}
          />
        </Piece>
      )}
      {slam && (
        <Burst
          x={p.tall ? W * 0.5 : W * 0.5}
          y={H * 0.45}
          n={22}
          seed={view.games.length + 3}
          far={Math.min(W, 900) * 0.3}
          d={0.19}
          big={p.tall ? 0.9 : 1.4}
        />
      )}
    </>
  );
}
/** On a phone the king below stands lower and a little smaller: the crown has to fit under the other one's name. */
function under(p: Plan, king: boolean): Plan {
  if (!king || !p.tall) return p;
  const { b } = p.half;
  return {
    ...p,
    half: { ...p.half, b: { ...b, face: [b.face[0], b.face[1] + b.r * 0.62], r: b.r * 0.8 } },
  };
}
/** A sheet inside a piece starts at the piece's own corner. */
const moved = (half: Half): Half => {
  const { x, y } = edges(half.quad);
  return {
    ...half,
    quad: half.quad.map(([u, v]): Pt => [u - x, v - y]),
    face: [half.face[0] - x, half.face[1] - y],
  };
};
/** On whose head the crown is: the king's until it is lost, and in the middle while nobody has it. */
function crownAt(view: DuelView): DuelSide | 'mid' | null {
  if (!view.crown) return null;
  return view.won ?? view.king ?? 'mid';
}
const photosAt = (
  p: Plan,
  side: DuelSide,
  look: Look,
  W: number,
  H: number,
  picking: boolean,
  /** The name of the round hangs in that corner: they begin below it. */
  low = 0,
): CSSProperties => {
  // beside the champions to pick from they hang over the lower edge of the secret cards
  if (picking) return { left: 68, right: 68, top: p.half[side].name.y - photoSize(W, H).h - 10 };
  if (!p.tall) return { left: 0, right: 0, top: look === 'cards' ? H * 0.42 : Math.max(H * 0.17, low) };
  const { quad } = p.half[side];
  return { left: 0, right: 0, top: Math.max(low, (quad[0]?.[1] ?? 0) + (side === 'a' ? 26 : 34)) };
};

/** How it stands in a duel for the crown, for the one of the two who picks: "You won the first one with Zed." */
function soFar(board: DuelBoard, view: DuelView, me: DuelSide): string {
  const name = (side: DuelSide) => (side === me ? 'You' : nameIn(board, view, side)),
    [one, two] = view.games,
    won = (game: DuelGame | undefined) => (game?.won ? game.won : null),
    first = won(one),
    second = won(two);
  if (first && second && first !== second) return 'It stands 1:1, so this one decides.';
  if (!first || !one) return '';
  const champ = one.picks?.[first];
  return `${name(first)} won the first one${champ ? ` with ${nameOf(champ)}` : ''}.`;
}

/** The same in a tournament, where a match can go over five games and somebody can be one up before the first. */
function tally(board: DuelBoard, view: DuelView, me: DuelSide): string {
  const [mine, theirs] = [view.score[me], view.score[other(me)]],
    them = nameIn(board, view, other(me)),
    last = needsOf(view) - 1;
  if (mine === last && theirs === last) return `It stands ${mine}:${theirs}, so this one decides.`;
  if (view.games.length === 0 && mine + theirs === 0)
    return `${needsOf(view) === 2 ? 'Two' : 'Three'} wins, and ${isFinal(view) ? 'the cup is yours' : 'you are through'}.`;
  const so =
    view.games.length === 0
      ? mine > theirs
        ? 'You came here unbeaten, so you start one game up.'
        : `${them} came here unbeaten and starts one game up.`
      : mine === theirs
        ? `It stands ${mine}:${mine}.`
        : mine > theirs
          ? `You lead ${mine}:${theirs}.`
          : `${them} leads ${theirs}:${mine}.`;
  if (mine === last)
    return `${so} One more win, and ${isFinal(view) ? 'the cup is yours' : 'you are through'}.`;
  return theirs === last ? `${so} You have to win this one.` : so;
}

/** Where somebody picks: the paper with the search and the faces, or the three cards of Roulette. */
function Desk({
  board,
  view,
  me,
  at,
  chosen,
  choose,
  tall,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide;
  at: Spot;
  chosen: string | null;
  choose: (champ: string) => void;
  tall: boolean;
}) {
  const { x, y, w, h } = at,
    them = nameIn(board, view, other(me)),
    choice = view.plays === 'choice',
    card = CARDS[view.plays ?? view.card],
    pad = tall ? 14 : 28,
    // on a phone the paper goes over both sides of the screen
    side = tall ? 34 : 20,
    title = choice ? `Pick what ${them} has to play` : view.offer ? 'Pick one of these' : 'Pick in secret',
    long = view.cup !== null && needsOf(view) > 1,
    // on a wide screen the cup of the final stands on the corner of the paper
    air = !tall && isFinal(view) ? 78 : 0,
    rule = choice ? `${them} picks one for you.` : view.offer ? 'The site gave you these three.' : card.rule;
  return (
    <section className={cx('dp-desk', tall && 'tall')} style={{ left: x, top: y, width: w, height: h }}>
      <Bake
        w={w + side * 2}
        h={h + 40}
        on={[tall]}
        style={{ left: -side, top: -20 }}
        draw={(g) => scrap(g, w + side * 2, h + 40, { seed: 14, rough: 0.42, clean: tall ? 'lr' : '' })}
      />
      <div className="dp-desk-in" style={{ padding: `${tall ? 14 : 26}px ${pad}px ${tall ? 6 : 20}px` }}>
        <header>
          <Fit as="h2" w={w - pad * 2 - air} size={(tall ? 27 : Math.min(46, w * 0.074)) / 0.74} max={112}>
            {shout(title)}
          </Fit>
          <p style={air ? { paddingRight: air } : undefined}>
            <b>{view.games.length > 0 ? `Game ${view.games.length + 1} of ${mostOf(view)}` : card.name}.</b>{' '}
            {long
              ? `${view.games.length > 0 ? '' : `${rule} `}${tally(board, view, me)}`
              : view.games.length > 0
                ? soFar(board, view, me)
                : rule}
          </p>
        </header>
        <Choose board={board} view={view} side={me} chosen={chosen} choose={choose} />
      </div>
    </section>
  );
}

/** It is decided: the headline as big as it goes, how it was won, what changed hands, and the loser's old poster. */
function Result({
  board,
  view,
  won,
  p,
  champ,
}: {
  board: DuelBoard;
  view: DuelView;
  won: DuelSide;
  p: Plan;
  champ: Record<DuelSide, string>;
}) {
  const lost = other(won),
    last = list(view),
    way = last?.way ?? 'blood',
    // the cup first, whatever else came with it
    moves = [...(view.outcome?.moved ?? [])].sort((x, y) => +(y.what === 'cup') - +(x.what === 'cup')),
    up = view.outcome?.up,
    news = [
      ...moves.map((move) => ({
        say: movedSay(board, move),
        from:
          move.what !== 'cup' && move.from && move.from !== move.to
            ? board.people[move.from]?.name
            : undefined,
      })),
      ...(up && view.outcome
        ? [{ say: `New rank: ${rankName(view.outcome.ranks[won])}`, from: undefined }]
        : []),
    ].slice(0, p.tall ? 1 : 2),
    each = p.tall ? 40 : 50,
    lines = news.length * (each + 8),
    { loud } = p,
    from = whoIs(view, lost);
  return (
    <>
      <div className="dp-loud" style={{ left: loud.x, top: loud.y, width: loud.w, height: loud.h }}>
        <Loud
          parts={said(board, view, won)}
          w={loud.w}
          h={loud.h - lines - (lines ? 8 : 0)}
          names={{ a: nameIn(board, view, 'a'), b: nameIn(board, view, 'b') }}
        />
        {news.map(({ say, from: whom }, i) => (
          <p key={say} className="dp-news" style={{ height: each, rotate: `${i % 2 ? 0.7 : -0.8}deg` }}>
            <Fit w={loud.w - 26} size={(each * 0.5) / 0.74} max={112}>
              {shout(whom ? `${say}, not ${whom}` : say)}
            </Fit>
          </p>
        ))}
      </div>
      <a
        className="dp-lost"
        href={from ? cardOf(from) : DUEL_FRONT}
        aria-label={`${nameIn(board, view, lost)}, duel card`}
        style={{
          left: p.lost.x,
          top: p.lost.y,
          width: p.lost.w,
          height: p.lost.h,
          rotate: `${p.lost.tilt}deg`,
        }}
      >
        <Front
          champ={champ[lost]}
          side={lost}
          w={p.lost.w}
          h={p.lost.h}
          title={nameIn(board, view, lost)}
          grey
        />
      </a>
      <Stamp
        className="dp-how"
        w={p.how.w}
        h={p.how.h}
        tilt={p.how.tilt}
        style={{ left: p.how.x, top: p.how.y }}
      >
        {view.won !== won
          ? view.off?.why === 'late'
            ? 'TOO LATE'
            : view.off?.why === 'left'
              ? 'GAVE UP'
              : 'A HOST DECIDED'
          : way !== 'gaveup'
            ? shout(WAYS[way])
            : view.cup
              ? 'GAVE UP'
              : 'WALKED OUT'}
      </Stamp>
    </>
  );
}
/** The headline of a duel. A final nobody had to play has nobody who won the duel, only somebody who won the cup. */
const said = (board: DuelBoard, view: DuelView, won: DuelSide) =>
  headline(board, view.won === won ? view : { ...view, won });

/** The headline as big as its room lets it be, the two names in the colours of their corners. */
function Loud({
  parts,
  w,
  h,
  names,
}: {
  parts: { text: string; strong: boolean }[];
  w: number;
  h: number;
  names: Record<DuelSide, string>;
}) {
  const ref = useRef<HTMLParagraphElement>(null),
    type = useType(),
    text = parts.map((part) => part.text).join('');
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e || h < 20) return;
    let lo = 16,
      hi = 132;
    for (let i = 0; i < 10; i++) {
      const size = (lo + hi) / 2;
      e.style.fontSize = `${size}px`;
      if (e.offsetHeight <= h && e.scrollWidth <= w + 1) lo = size;
      else hi = size;
    }
    e.style.fontSize = `${lo}px`;
  }, [text, w, h, type]);
  return (
    <p ref={ref} className="dp-says" style={{ width: w }}>
      {parts.map((part, i) =>
        part.strong ? (
          <b key={i} className={part.text === names.a ? 'a' : 'b'}>
            {part.text}
          </b>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}

/** What one of them says, in black ink on the half of the one who is said to have won: nothing is decided yet. And the no of the other one. */
function Claims({ view, p, W, H }: { view: DuelView; p: Plan; W: number; H: number }) {
  const { said, step } = view;
  if (!said) return null;
  const w = p.tall ? Math.min(W * 0.4, 230) : Math.min(W * 0.2, 290),
    at = (side: DuelSide, wide: number) => {
      const { x, w: long } = edges(p.half[side].quad),
        a = side === 'a';
      return p.tall
        ? { left: a ? W * 0.62 - wide / 2 : 12, top: p.half[side].face[1] + p.half[side].r * 0.2 }
        : { left: a ? Math.max(0, x) + 22 : x + long - 40 - wide - 22, top: H * 0.6 - wide * 0.14 };
    },
    no = other(said.by);
  return (
    <>
      <Stamp
        className="dp-how"
        w={w}
        h={w * 0.28}
        tilt={said.won === 'a' ? -7 : 6}
        tone="#0d0b0c"
        style={at(said.won, w)}
      >
        {`${shout(WAYS[said.way])}?`}
      </Stamp>
      {step !== 'said' && (
        <Stamp
          className="dp-how dp-no"
          w={w * 0.5}
          h={w * 0.28}
          tilt={no === 'a' ? 8 : -9}
          style={at(no, w * 0.5)}
        >
          NO
        </Stamp>
      )}
    </>
  );
}

/** Over without a winner: the stamp says why, on the half of whoever it was. */
function OffStamp({ view, p, W, H }: { view: DuelView; p: Plan; W: number; H: number }) {
  const by = view.off?.by ?? null,
    half = by ? edges(p.half[by].quad) : null,
    w = Math.min(p.tall ? W * 0.76 : W * 0.38, 520),
    h = w * 0.25,
    x = half ? clamp(half.x + half.w / 2, w * 0.56, W - w * 0.56) : W / 2,
    y = half ? half.y + half.h * (p.tall ? 0.48 : 0.6) : p.tall ? p.half.a.name.y - h * 0.64 : H * 0.46;
  return (
    <Stamp
      className="dp-how"
      w={w}
      h={h}
      tilt={by === 'b' ? 7 : -8}
      style={{ left: x - w / 2, top: y - h / 2 }}
    >
      {view.off ? (OFF[view.off.why] ?? 'CALLED OFF') : 'CALLED OFF'}
    </Stamp>
  );
}

/** A match that was decided without a game: who is out, and who is through. */
function OffStamps({
  view,
  goes,
  p,
  W,
  H,
}: {
  view: DuelView;
  goes: DuelSide | null | undefined;
  p: Plan;
  W: number;
  H: number;
}) {
  const why = view.off?.why ?? 'host',
    w = Math.min(p.tall ? W * (goes ? 0.47 : 0.62) : W * 0.32, 440),
    h = w * 0.25,
    // on the chest of whom it is about, on a phone beside their face. For both of them it lies in the middle
    at = (side: DuelSide | null): CSSProperties => {
      const half = side && edges(p.half[side].quad),
        x = !half
          ? W / 2
          : p.tall
            ? W * (side === 'a' ? 0.74 : 0.26)
            : clamp(half.x + half.w / 2, w * 0.56, W - w * 0.56),
        y = half ? half.y + half.h * (p.tall ? 0.52 : 0.7) : p.tall ? p.half.a.name.y - h * 0.64 : H * 0.46;
      return { left: x - w / 2, top: y - h / 2 };
    };
  if (!goes)
    return (
      <Stamp className="dp-how" w={w} h={h} tilt={-8} style={at(null)}>
        {goes === undefined ? 'CALLED OFF' : (NOBODY[why] ?? 'NOBODY')}
      </Stamp>
    );
  return (
    <>
      {why !== 'host' && (
        <Stamp className="dp-how" w={w} h={h} tilt={goes === 'a' ? 7 : -8} style={at(other(goes))}>
          {why === 'left' ? 'GAVE UP' : 'TOO LATE'}
        </Stamp>
      )}
      <Stamp className="dp-how" w={w} h={h} tilt={goes === 'a' ? -6 : 5} tone="#0d0b0c" style={at(goes)}>
        THROUGH
      </Stamp>
    </>
  );
}

/* ------------------------------------------------------------------ which match it is */

/** Two strips in the corner: the round, and the tournament it belongs to. They lead back to the bracket. */
function Round({
  board,
  view,
  W,
  most,
  small,
}: {
  board: DuelBoard;
  view: DuelView;
  W: number;
  /** As far as they may go into the wall. */
  most: number;
  /** On a phone, while somebody picks, there is room for one. */
  small: boolean;
}) {
  useType();
  const cup = view.cup;
  if (!cup || !W) return null;
  const { phone, top, h1, h2, low } = strips(W),
    pad = phone ? 13 : 24,
    line = (text: string, h: number, most: number) => {
      const size = (h * 0.6) / 0.74;
      return { text, size, w: Math.min(most - pad * 2, size / fit(document, text, 1, 1e4, 108, 108).size) };
    },
    round = line(shout(cup.name), h1, most),
    name = line(shout(cupOf(view)), h2, most * 0.9),
    wide = (w: number) => Math.round(w + pad * 2 + 14);
  return (
    <a
      className="dp-round"
      href={board.cups[cup.id] ? cupAt(cup.id) : DUEL_FRONT}
      aria-label={`${cup.name}, ${cupOf(view)}. To the bracket`}
      style={{ width: wide(Math.max(round.w, small ? 0 : name.w)) - 14, height: small ? top + h1 : low + h2 }}
    >
      {!small && (
        <Pasted
          className="dp-round-cup"
          x={-14}
          y={low}
          w={wide(name.w)}
          h={h2}
          tone="paper"
          seed={37}
          tilt={0.7}
          node={
            <Fit w={name.w} size={name.size}>
              {name.text}
            </Fit>
          }
        />
      )}
      <Pasted
        className="dp-round-name"
        x={-14}
        y={top}
        w={wide(round.w)}
        h={h1}
        tone={isFinal(view) ? 'gold' : 'ink'}
        seed={12}
        tilt={-1.2}
        node={
          <Fit w={round.w} size={round.size}>
            {round.text}
          </Fit>
        }
      />
    </a>
  );
}

/* ------------------------------------------------------------------ the counter: what somebody can press */

type Push = (body: DuelBody, from?: Element | null) => void;

/** A bar that runs out: five seconds to take back what they said. */
function Undo({
  until,
  busy,
  push,
  id,
  still,
}: {
  until: number;
  busy: boolean;
  push: Push;
  id: string;
  still: boolean;
}) {
  const now = useServerNow(250),
    ms = Math.max(0, until - now),
    [run] = useState(() => Math.min(DUEL_UNDO_MS, Math.max(0, until - serverNow())));
  return (
    <button
      type="button"
      className="btn gold dp-undo"
      disabled={busy || ms === 0}
      onClick={(e) => push({ do: 'undo', id }, e.currentTarget)}
    >
      {!still && (
        <i
          style={
            {
              '--ms': `${run}ms`,
              '--from': run / DUEL_UNDO_MS,
            } as CSSProperties
          }
        />
      )}
      <span>Undo{ms > 0 ? ` (${Math.ceil(ms / 1000)})` : ''}</span>
    </button>
  );
}

/** Under each player the three ways to win. One tap says who won and how. */
function Ways({
  board,
  view,
  me,
  busy,
  tap,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide | null;
  busy: boolean;
  tap: (won: DuelSide, way: DuelWay, from: Element) => void;
}) {
  return SIDES.map((side) => (
    <Trio
      key={side}
      side={side}
      name={me === side ? 'You' : nameIn(board, view, side)}
      busy={busy}
      tap={tap}
    />
  ));
}
function Trio({
  side,
  name,
  busy,
  tap,
}: {
  side: DuelSide;
  name: string;
  busy: boolean;
  tap: (won: DuelSide, way: DuelWay, from: Element) => void;
}) {
  const [ref, { w }] = useBox<HTMLParagraphElement>();
  return (
    <div className={cx('dp-ways', side)} role="group" aria-label={`${name} won by`}>
      <p ref={ref}>
        {w > 0 && (
          <Name w={w - 62} h={30} flat>
            {name}
          </Name>
        )}{' '}
        won by
      </p>
      <div>
        {DUEL_WAYS.map((way, i) => (
          <Way
            key={way}
            side={side}
            seed={i + (side === 'a' ? 1 : 5)}
            label={`${name} won by ${WAYS[way]}`}
            busy={busy}
            onPress={(from) => tap(side, way, from)}
          >
            {WAYS[way]}
          </Way>
        ))}
      </div>
    </div>
  );
}
function Way({
  side,
  seed,
  label,
  busy,
  onPress,
  children,
}: {
  side: DuelSide;
  seed: number;
  label: string;
  busy: boolean;
  onPress: (from: Element) => void;
  children: string;
}) {
  const [ref, { w, h }] = useBox<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      className="dp-way"
      disabled={busy}
      aria-label={label}
      onClick={(e) => onPress(e.currentTarget)}
    >
      {w > 0 && <Ribbon side={side} w={w} h={h - 10} top={5} seed={seed * 7 + 3} />}
      <span>{children}</span>
    </button>
  );
}

/** Leaving ends the duel for both, so it asks once. */
function Leave({
  board,
  view,
  me,
  busy,
  push,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide;
  busy: boolean;
  push: Push;
}) {
  const [asked, ask] = useState(false),
    yes = useRef<HTMLButtonElement>(null),
    first = useRef(true),
    since = useRef(0);
  useEffect(() => {
    if (first.current) first.current = false;
    else if (asked) {
      yes.current?.focus({ preventScroll: true });
      yes.current?.parentElement?.scrollIntoView({ block: 'nearest' });
    }
  }, [asked]);
  const them = nameIn(board, view, other(me)),
    // nobody calls off a match of a tournament: the other one goes through
    quit = view.cup !== null,
    leave = (label: string) => (
      <button
        ref={yes}
        type="button"
        className="btn"
        disabled={busy}
        onClick={(e) => {
          // the second half of a double click is no answer to a question nobody has read yet
          if (performance.now() - since.current > 500) push({ do: 'leave', id: view.id }, e.currentTarget);
        }}
      >
        {label}
      </button>
    );
  if (view.quits)
    return (
      <div className="dp-leave" role="group" aria-label="Call the duel off">
        <p>
          {view.quits === me
            ? `You want to call it off. It is off as soon as ${them} wants that too.`
            : `${them} wants to call it off. Then nobody wins.`}
        </p>
        {view.quits !== me && leave('Call it off')}
      </div>
    );
  if (!asked)
    return (
      <button
        type="button"
        className="dp-quiet"
        onClick={() => {
          since.current = performance.now();
          ask(true);
        }}
      >
        {quit ? 'Give up' : view.leaving === 'both' ? 'Call the duel off' : 'Leave the duel'}
      </button>
    );
  return (
    <div className="dp-leave" data-asks role="group" aria-label={quit ? 'Give up' : 'Leave the duel'}>
      <p>
        {quit
          ? `If you give up now, ${them} ${isFinal(view) ? 'wins the cup' : 'goes through'}${
              isFinal(view)
                ? ''
                : spare(board, view)
                  ? '. You still have your second life'
                  : ' and you are out'
            }.`
          : view.leaving === 'lost'
            ? `If you leave now, ${them} wins.`
            : view.leaving === 'both'
              ? `You can have played it by now, so ${them} has to want that too.`
              : 'If you leave now, it is off and nobody wins.'}
      </p>
      {leave(quit ? 'Give up' : view.leaving === 'both' ? 'Call it off' : 'Leave')}
      <button type="button" className="btn" onClick={() => ask(false)}>
        Stay
      </button>
    </div>
  );
}

/** "Rano says they won by first blood", for whoever it is about. */
function claim(board: DuelBoard, view: DuelView, me: DuelSide | null): string {
  const { said } = view;
  if (!said) return '';
  const by = nameIn(board, view, said.by),
    how = BY[said.way];
  if (me === said.by)
    return said.won === me
      ? `You said you won ${how}.`
      : `You said ${nameIn(board, view, said.won)} won ${how}.`;
  if (said.by === said.won) return `${by} says they won ${how}.`;
  return me ? `${by} says you won ${how}.` : `${by} says ${nameIn(board, view, said.won)} won ${how}.`;
}

function Counter({
  board,
  view,
  me,
  act,
  chosen,
  still,
  push,
  busy,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide | null;
  act: Act | null;
  chosen: string | null;
  still: boolean;
  push: Push;
  busy: boolean;
}) {
  const { id, step, does } = view,
    can = (x: DuelView['does'][number]) => does.includes(x),
    A = nameIn(board, view, 'a'),
    B = nameIn(board, view, 'b'),
    them = me ? nameIn(board, view, other(me)) : '',
    go = (label: string, body: DuelBody, gold = false) => (
      <button
        type="button"
        className={cx('btn', gold && 'gold')}
        disabled={busy}
        aria-busy={busy}
        onClick={(e) => push(body, e.currentTarget)}
      >
        {label}
      </button>
    ),
    leave = me && (can('leave') || view.quits === me) && (
      <Leave board={board} view={view} me={me} busy={busy} push={push} />
    ),
    until = view.until && <Left until={view.until} />,
    { cup } = view,
    final = isFinal(view),
    // the clock has asked for a host: they never said who won, or the next game never began
    silent = view.picks ? 'Nobody said in time who won.' : 'The next game never began.';

  if (act === 'spin') return <Talk big="What are you two going to play?" small="The wheel says it." />;
  if (act === 'turn' || act === 'cross')
    return <Talk big="Both have locked" small="Now the cards turn over." />;

  switch (step) {
    case 'called': {
      if (can('accept') && me)
        return (
          <Talk
            big="Do you take it?"
            small={
              <>
                {until} left to answer. {view.crown && 'For the crown, best of three. '}
                {RULE}
              </>
            }
          >
            {go('Accept', { do: 'accept', id }, true)}
            {go('Chicken out', { do: 'refuse', id })}
          </Talk>
        );
      if (can('withdraw')) {
        const away = view.b !== null && board.people[view.b]?.signedIn === false;
        return (
          <Talk
            big={view.b === null ? 'Anybody can take it' : `Waiting for ${B}`}
            small={
              <>
                {until} left{view.b === null ? '. The first one who takes it plays.' : ' to answer.'}
                {view.crown && ' For the crown, best of three.'}
                {away && ` ${B} has never signed in here, so tell them.`}
              </>
            }
          >
            {go('Take it back', { do: 'withdraw', id })}
          </Talk>
        );
      }
      if (view.b === null) {
        const need = board.me === null ? missing() : null;
        return (
          <Talk
            big="Anybody can take it"
            small={
              <>
                {until} left. {view.crown && 'For the crown, best of three. '}
                {RULE}
              </>
            }
          >
            {can('accept') && go('Accept', { do: 'accept', id }, true)}
            {need && (
              <button
                type="button"
                className="btn gold"
                onClick={(e) => (need === 'signin' ? signIn() : askWho(e.currentTarget))}
              >
                {need === 'signin' ? 'Sign in to take it' : 'Say who you are to take it'}
              </button>
            )}
          </Talk>
        );
      }
      return (
        <Talk
          big="No answer yet"
          small={
            <>
              {B} has {until} left.
            </>
          }
        >
          <WhoWins board={board} view={view} className="dp-calls" />
        </Talk>
      );
    }
    case 'pick': {
      const choice = view.plays === 'choice',
        spun = view.card === 'spin' && view.plays ? `Spin landed on ${CARDS[view.plays].name}. ` : '';
      if (can('lock') && me)
        return (
          <Talk
            big={
              chosen
                ? nameOf(chosen)
                : view.locked[other(me)]
                  ? `${them} has locked`
                  : choice
                    ? `What does ${them} play?`
                    : 'Nobody sees it yet'
            }
            small={
              cup ? (
                <>
                  {!chosen && spun}
                  {chosen ? 'Lock it' : 'Tap a champion and lock'} within {until}, or{' '}
                  {view.locked[other(me)]
                    ? `${them} ${final ? 'wins the cup' : 'goes through'}`
                    : 'you lose the match'}
                  .
                </>
              ) : chosen ? (
                choice ? (
                  `${them} finds out when both have locked.`
                ) : (
                  `${them} sees it when both have locked.`
                )
              ) : (
                `${spun}${view.locked[other(me)] ? 'Only you are missing. ' : ''}Tap a champion, then lock.`
              )
            }
          >
            {chosen ? go(`Lock ${nameOf(chosen)}`, { do: 'lock', id, champ: chosen }, true) : null}
            {leave}
          </Talk>
        );
      if (me)
        return (
          <Talk
            big={`Waiting for ${them}`}
            small={
              <>
                {view.mine &&
                  (choice ? `${them} has to play ${nameOf(view.mine)}. ` : `You have ${nameOf(view.mine)}. `)}
                {until} left for them.
                {cup && (final ? ' After that the cup is yours.' : ' After that you go through.')}
              </>
            }
          >
            {leave}
          </Talk>
        );
      return (
        <Talk
          big={standing(board, view)}
          small={
            <>
              {spun}
              {until} left.{cup && ' Whoever has not locked by then loses the match.'}
            </>
          }
        >
          <WhoWins board={board} view={view} className="dp-calls" />
        </Talk>
      );
    }
    case 'play':
      if (can('say') && me)
        return (
          <div className="dp-play">
            <Ways
              board={board}
              view={view}
              me={me}
              busy={busy}
              tap={(won, way, from) => push({ do: 'say', id, won, way }, from)}
            />
            <div className="dp-rule">
              <p>
                <b>{RULE}</b>{' '}
                {cup && until ? (
                  <>Make a custom game in League, one against one, and say within {until} who won.</>
                ) : (
                  HOW
                )}
              </p>
              {leave}
            </div>
          </div>
        );
      return (
        <Talk big={cup ? `${upper(roundIn(cup.name))} is on` : 'The duel is on'} small={RULE}>
          <WhoWins board={board} view={view} className="dp-calls" />
        </Talk>
      );
    case 'said':
      if (can('undo') && view.said) {
        const mine = view.said.won === me;
        return (
          <Talk
            big={claim(board, view, me)}
            small={
              mine ? (
                <>
                  Waiting for {whose(them)} yes. No answer in {until}, and{' '}
                  {cup ? 'it counts' : 'a host decides'}.
                </>
              ) : (
                'It counts in a moment.'
              )
            }
          >
            {mine
              ? go('Undo', { do: 'undo', id })
              : view.until && <Undo until={view.until} busy={busy} push={push} id={id} still={still} />}
          </Talk>
        );
      }
      if (can('answer'))
        return (
          <Talk
            big={`${claim(board, view, me)} Right?`}
            small={
              <>
                No answer in {until}, and {cup ? 'it counts' : 'a host decides'}.
              </>
            }
          >
            {go('Yes', { do: 'answer', id, right: true }, true)}
            {go('No', { do: 'answer', id, right: false })}
          </Talk>
        );
      return (
        <Talk
          big={view.said ? claim(board, view, me) : 'The result is in'}
          small={
            me
              ? 'It counts in a moment.'
              : cup
                ? 'It counts unless the other one says no.'
                : 'It counts when both agree.'
          }
        >
          {!me && <WhoWins board={board} view={view} className="dp-calls" />}
        </Talk>
      );
    case 'split': {
      const want = view.again.filter((side) => side !== me).map((side) => nameIn(board, view, side));
      if (me)
        return (
          <Talk
            big={
              view.again.includes(me)
                ? `Waiting for ${them}`
                : want.length > 0
                  ? `${want[0]} wants to play it again`
                  : 'You two do not agree'
            }
            small={
              <>
                {view.again.includes(me)
                  ? 'You want to play it again. It needs both.'
                  : `${claim(board, view, me)} ${view.said?.by === me ? `${them} says no.` : 'You say no.'} Playing again needs both.`}
                {cup && until && <> After {until} a host decides.</>}
              </>
            }
          >
            {can('again') && go('Play it again', { do: 'again', id }, true)}
            {can('ask') && go('Ask a host', { do: 'ask', id })}
          </Talk>
        );
      return (
        <Talk
          big="They do not agree on who won"
          small={
            want.length > 0
              ? `${want.join(' and ')} wants to play it again.`
              : 'They play it again, or a host decides.'
          }
        >
          <WhoWins board={board} view={view} className="dp-calls" />
        </Talk>
      );
    }
    case 'host':
      if (can('decide'))
        return (
          <div className="dp-play">
            <Ways
              board={board}
              view={view}
              me={null}
              busy={busy}
              tap={(won, way, from) => push({ do: 'decide', id, won, way }, from)}
            />
            <div className="dp-rule">
              <p>
                <b>You decide this one.</b> {cup && !view.said ? silent : claim(board, view, null)}{' '}
                {view.said && `${nameIn(board, view, other(view.said.by))} says no.`}
                {cup && until && (
                  <>
                    {' '}
                    If no host does within {until}, nobody {final ? 'wins the cup' : 'goes through'}.
                  </>
                )}
              </p>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={(e) => push({ do: 'decide', id, won: null, way: 'blood' }, e.currentTarget)}
              >
                {cup ? (final ? 'Nobody wins the cup' : 'Neither goes through') : 'Nobody won, call it off'}
              </button>
            </div>
          </div>
        );
      return (
        <Talk
          big={
            me && view.again.includes(other(me))
              ? `${them} wants to play it again`
              : cup
                ? `A host decides who ${final ? 'wins the cup' : 'goes through'}`
                : 'A host decides who won'
          }
          small={
            <>
              {me
                ? view.again.includes(me)
                  ? `Or you play it again, as soon as ${them} wants that too.`
                  : cup && !view.said
                    ? silent
                    : `${claim(board, view, me)} ${view.said ? (view.said.by === me ? `${them} says no.` : 'You say no.') : ''}`
                : cup && !view.said
                  ? 'They did not settle it themselves.'
                  : `${A} and ${B} do not agree.`}
              {cup && until && (
                <>
                  {' '}
                  No word in {until}, and{' '}
                  {final ? 'nobody wins the cup' : `neither of ${me ? 'you' : 'them'} goes through`}.
                </>
              )}
            </>
          }
        >
          {me && can('again') && go('Play it again', { do: 'again', id })}
          {!me && <WhoWins board={board} view={view} className="dp-calls" />}
        </Talk>
      );
    case 'done':
      if (cup) return <MatchOver board={board} view={view} me={me} />;
      return <Ended board={board} view={view} me={me} go={go} />;
    default:
      if (cup) return <MatchOver board={board} view={view} me={me} />;
      return (
        <Talk
          big={over(board, view) || 'This duel is off. Nobody won it.'}
          small="It does not count for anybody."
        >
          <Next board={board} view={view} me={me} />
        </Talk>
      );
  }
}
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** What there is to say, and next to it what there is to press. */
const Talk = ({ big, small, children }: { big: ReactNode; small?: ReactNode; children?: ReactNode }) => (
  <>
    <div className="dp-say">
      <p className="dp-big">{big}</p>
      {small && <p className="dp-small">{small}</p>}
    </div>
    <div className="dp-do">{children}</div>
  </>
);
/** The way on after a duel: to the card of the other one, where the next call-out is. */
function Next({ board, view, me }: { board: DuelBoard; view: DuelView; me: DuelSide | null }) {
  const side: DuelSide = me ? other(me) : (view.won ?? 'a'),
    who = whoIs(view, side);
  if (!who || who === board.me)
    return (
      <a className="btn gold" href={DUEL_FRONT}>
        Call somebody out
      </a>
    );
  return (
    <a className="btn gold" href={cardOf(who)}>
      {me ? 'Call them out again' : `Call out ${nameIn(board, view, side)}`}
    </a>
  );
}

/** What it was worth on the ladder. */
function Points({ board, view, won }: { board: DuelBoard; view: DuelView; won: DuelSide }) {
  const { outcome } = view;
  if (!outcome) return null;
  return (
    <>
      <ul className="dp-points">
        {[won, other(won)].map((side) => (
          <li key={side} className={side}>
            <b>
              {side === won ? '+' : '−'}
              {outcome.change}
            </b>
            <span>
              {nameIn(board, view, side)}
              <i>{outcome.points[side]} points</i>
            </span>
          </li>
        ))}
      </ul>
      {outcome.part < 1 && (
        <p className="dp-small">
          {outcome.part === 0
            ? 'No points for a third win over the same person on one day.'
            : 'Half the points for a second win over the same person on one day.'}
        </p>
      )}
    </>
  );
}

/** A match of a tournament is over: what comes next, what it was worth, and the way back to the bracket. */
function MatchOver({ board, view, me }: { board: DuelBoard; view: DuelView; me: DuelSide | null }) {
  const { big, small, go } = after(board, view, me),
    // without a game it says first how that came
    how = view.step === 'off' ? ending(board, view, me) : '',
    cup = view.cup && board.cups[view.cup.id];
  return (
    <>
      <div className="dp-say">
        <p className="dp-big">{how || big || over(board, view)}</p>
        {how
          ? (big || small) && (
              <p className="dp-small">{[big && `${big}.`, small].filter(Boolean).join(' ')}</p>
            )
          : small && <p className="dp-small">{small}</p>}
        {view.won && (
          <div className="dp-worth">
            <Points board={board} view={view} won={view.won} />
            <WhoWins board={board} view={view} />
          </div>
        )}
      </div>
      <div className="dp-do">
        {go && (
          <a className="btn gold" href={go.href}>
            {go.say}
          </a>
        )}
        <a className={cx('btn', !go && 'gold')} href={cup ? cupAt(cup.id) : DUEL_FRONT}>
          {cup ? 'The bracket' : 'All duels'}
        </a>
      </div>
    </>
  );
}

function Ended({
  board,
  view,
  me,
  go,
}: {
  board: DuelBoard;
  view: DuelView;
  me: DuelSide | null;
  go: (label: string, body: DuelBody, gold?: boolean) => ReactNode;
}) {
  const { won } = view,
    back = Object.values(board.duels).find((duel) => duel.revenge === view.id);
  if (!won) return null;
  return (
    <>
      <div className="dp-say">
        <Points board={board} view={view} won={won} />
        <WhoWins board={board} view={view} />
      </div>
      <div className="dp-do">
        {view.does.includes('revenge') && view.revengeUntil ? (
          <div className="dp-back-at">
            {go('Revenge', { do: 'revenge', id: view.id }, true)}
            <p>
              <Left until={view.revengeUntil} /> left. The same card again.
            </p>
          </div>
        ) : back ? (
          <a className="btn gold" href={duelAt(back.id)}>
            See the revenge
          </a>
        ) : (
          <Next board={board} view={view} me={me} />
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ the page */

/** The two names and what is between them, in one sentence. */
function title(board: DuelBoard, view: DuelView): string {
  const a = nameIn(board, view, 'a'),
    b = nameIn(board, view, 'b');
  if (view.cup) {
    const won = winnerOf(view);
    if (view.step === 'off' && !won) return ending(board, view, sideOf(view, board.me));
    if (won) return headlineText(board, { ...view, won }) || over(board, view);
    return `${roundOf(view)}: ${a} against ${b}`;
  }
  if (view.step === 'done') return headlineText(board, view) || over(board, view);
  if (view.step === 'off') return over(board, view) || `${a} against ${b}`;
  if (view.step !== 'called') return `${a} against ${b}${view.crown ? ', for the crown' : ''}`;
  if (view.b === null) return `${a} calls out anybody`;
  return `${a} ${view.revenge ? 'wants revenge on' : 'calls out'} ${b}${view.crown ? ' for the crown' : ''}`;
}
/** What changed, for whoever cannot see it change. */
function tell(board: DuelBoard, view: DuelView): string {
  const a = nameIn(board, view, 'a'),
    b = nameIn(board, view, 'b');
  if (view.step === 'play' && view.picks)
    return `Both have locked. ${a} plays ${nameOf(view.picks.a)}, ${b} plays ${nameOf(view.picks.b)}. The ${view.cup ? 'match' : 'duel'} is on.`;
  if (view.cup && (view.step === 'done' || view.step === 'off')) {
    const me = sideOf(view, board.me),
      { big, small } = after(board, view, me);
    return [view.step === 'off' ? ending(board, view, me) : over(board, view), big && `${big}.`, small]
      .filter(Boolean)
      .join(' ');
  }
  if (view.step === 'done') return `${over(board, view)} ${headlineText(board, view)}`;
  return standing(board, view);
}

function Duel({ board, view }: { board: DuelBoard; view: DuelView }) {
  const me = sideOf(view, board.me),
    still = useStill(),
    offline = useOffline(),
    { act, run } = useActs(view, still),
    { press, busy, said } = usePress(),
    [chosen, set] = useState<{ no: number; champ: string } | null>(null),
    [ref, { w, h }] = useStage<HTMLDivElement>(),
    band = useRef<HTMLDivElement>(null),
    knock = useKnock<HTMLDivElement>([act, run], 185, 1, act === 'slam' && run),
    slow = useSlow(busy),
    pick = chosen?.no === view.games.length && view.does.includes('lock') ? chosen.champ : null,
    picks = view.step === 'pick' && act === null && view.does.includes('lock'),
    choose = useCallback((champ: string) => set({ no: view.games.length, champ }), [view.games.length]);

  const push: Push = (body, from) =>
    void press(body, from).then((id) => {
      if (body.do === 'revenge' && id) location.hash = duelAt(id);
      // the button that was pressed is gone: go on where the next ones are
      requestAnimationFrame(() => {
        if (id && (document.activeElement === document.body || !document.activeElement))
          band.current?.focus({ preventScroll: true });
      });
    });

  // heard only by whoever sees it happen
  const { a: la, b: lb } = view.locked,
    locks = useRef({ no: view.games.length, la, lb });
  useEffect(() => {
    const was = locks.current,
      no = view.games.length;
    locks.current = { no, la, lb };
    if (was.no === no && view.step === 'pick' && ((la && !was.la) || (lb && !was.lb)) && heard())
      once(`duel ${view.id} ${no} ${la ? 'a' : ''}${lb ? 'b' : ''}`, 'lane');
  }, [la, lb, view.games.length, view.step, view.id]);
  useEffect(() => {
    if (!run || (act !== 'slam' && act !== 'fall')) return;
    const t = setTimeout(
      () => {
        if (!heard()) return;
        if (act === 'slam')
          once(`duel ${view.id} ${view.games.length} vs`, view.crown || isFinal(view) ? 'gold' : 'call');
        else once(`duel ${view.id} end`, me && me !== winnerOf(view) ? 'end' : 'win');
      },
      act === 'slam' ? 150 : 60,
    );
    return () => clearTimeout(t);
  }, [act, run]);

  // What is new plays at the top. The question about leaving can have moved the page a little.
  const scene = `${view.step} ${view.games.length}`,
    before = useRef(scene);
  useEffect(() => {
    if (before.current === scene) return;
    before.current = scene;
    if (scrollY > 0) scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }, [scene]);

  return (
    <div
      className={cx(
        'dk-wall dp',
        still && 'still',
        `is-${view.step}`,
        !me && 'out',
        me && view.locked[me] && 'locked',
      )}
    >
      <h1 className="dp-h1">{title(board, view)}</h1>
      <p className="dp-h1" role="status">
        {act === 'spin' || act === 'turn' || act === 'cross' ? '' : tell(board, view)}
      </p>
      <div className="dp-first">
        {view.cup ? (
          <Round
            board={board}
            view={view}
            W={w}
            most={
              picks && h <= w * 0.95
                ? (w - deskWide(w, view.offer !== null)) / 2 - 22
                : w * (w < 620 ? 0.47 : 0.36)
            }
            small={picks && h > w * 0.95}
          />
        ) : (
          <a className="dp-back" href={DUEL_FRONT}>
            All duels
          </a>
        )}
        <div ref={ref} className="dp-stage">
          <div ref={knock} className="dp-knock">
            {w > 0 && h > 0 && (
              <Scene
                board={board}
                view={view}
                me={me}
                act={act}
                run={run}
                still={still}
                chosen={pick}
                choose={choose}
                w={w}
                h={h}
              />
            )}
          </div>
        </div>
        <Band>
          <div ref={band} className="dp-band-in" tabIndex={-1}>
            <Counter
              board={board}
              view={view}
              me={me}
              act={act}
              chosen={pick}
              still={still}
              push={push}
              busy={busy}
            />
          </div>
          <p className="dp-said" role="alert">
            {said}
          </p>
          {slow && <p className="dp-said">One moment.</p>}
          {offline && <p className="dp-said">No connection. What you see here may be old.</p>}
        </Band>
      </div>
    </div>
  );
}
/** The torn paper along the lower edge. Everything there is to press lies on it, always at the same place. */
function Band({ children }: { children: ReactNode }) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  return (
    <div ref={ref} className="dp-band">
      {w > 0 && (
        <Bake
          w={w + 80}
          h={h + 60}
          on={[]}
          style={{ left: -40, top: -20 }}
          draw={(g) => scrap(g, w + 80, h + 60, { seed: 27, rough: 0.55, m: 20 })}
        />
      )}
      {children}
    </div>
  );
}
/** A press that takes longer than a moment says so. */
function useSlow(busy: boolean): boolean {
  const [slow, set] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => set(true), 900);
    return () => {
      clearTimeout(t);
      set(false);
    };
  }, [busy]);
  return slow;
}

/** Nothing here, or nothing any more. */
const Nothing = ({ children }: { children: string }) => (
  <div className="dk-wall dp dp-nothing">
    <h1>{children}</h1>
    <a className="btn gold" href={DUEL_FRONT}>
      All duels
    </a>
  </div>
);

export function DuelPage({ id }: { id: string }) {
  const board = useDuel(),
    view = board?.duels[id],
    [last, keep] = useState<{ board: DuelBoard; view: DuelView } | null>(null);
  if (board && view && last?.view !== view) keep({ board, view });
  if (!board) return <Nothing>The Rift Duel is closed right now.</Nothing>;
  if (view) return <Duel board={board} view={view} />;
  if (!last || last.view.step === 'done' || last.view.step === 'off')
    return <Nothing>This duel is not here any more.</Nothing>;
  // A duel that came to nothing leaves the board. For the two of them only a call that was taken back does that.
  const side = sideOf(last.view, board.me);
  return (
    <Duel
      board={board}
      view={{
        ...last.view,
        step: 'off',
        does: [],
        callsUntil: null,
        until: null,
        off: side && last.view.step === 'called' ? { why: 'withdrawn', by: 'a' } : null,
      }}
    />
  );
}
