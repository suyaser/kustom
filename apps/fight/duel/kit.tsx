// What the three screens of the Rift Duel and the small window share: the paper crown, the five cards, the stamp, a person's picture.
// Everything is painted once into a finished picture (ui/paint.tsx), so it can be thrown, turned and lifted freely.
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  type DuelBoard,
  type DuelBody,
  type DuelCard,
  type DuelPlayedCard,
  type DuelView,
  missing,
  pressDuel,
  serverNow,
  useServerNow,
} from '../data/duel';
import { looks } from '../data/facts';
import { cx, type Side } from '../ui/kit';
import { Bake, dots, folds, paper, sheet, specks, trace, type G } from '../ui/paint';
import { cutFile, place, stamp as stampChamp } from '../ui/fighter';
import { META } from '../ui/meta';
import { cutout, roof, setLine, stand, sun, wear, WEARS, type Placed } from '../pages/tonight-press';
import { signIn } from '../live';
import { askWho } from '../ui/who';
import { headline, left } from './words';
import './kit.css';

type Pt = [number, number];
const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  GOLD = '#ffc629',
  RED = '#e4002e';

type Look = { className?: string; style?: CSSProperties };
/** A finished picture lies in its own box, so that it can stand in a row, be turned and be placed like any other thing. */
const Box = ({ w, h, className, style, children }: Look & { w: number; h: number; children: ReactNode }) => (
  <span className={cx('dk-box', className)} style={{ ...style, width: w, height: h }}>
    {children}
  </span>
);

/* ------------------------------------------------------------------ the paper crown */

/** Cut out of gold paper with scissors: five points, a red band around the head. In units of its width, the middle of its lower edge at 0, 0. */
const TIPS: Pt[] = [
  [-0.56, -0.5],
  [-0.29, -0.64],
  [0, -0.74],
  [0.29, -0.64],
  [0.56, -0.5],
];
const outline = (o = 0): Pt[] => {
  const p: Pt[] = [[-0.48 - o, 0.02 + o]];
  TIPS.forEach(([x, y], i) => {
    p.push([x + Math.sign(x) * o * 0.6, y - o * 1.5]);
    const next = TIPS[i + 1];
    if (next) p.push([(x + next[0]) / 2, -0.32 - o * 0.2]);
  });
  p.push([0.48 + o, 0.02 + o], [0.25, 0.075 + o], [0, 0.095 + o], [-0.25, 0.075 + o]);
  return p;
};
/** `x`, `y`: where the middle of its lower edge sits. `tilt` in degrees. */
export function paintCrown(g: G, x: number, y: number, w: number, tilt = -7, shadow = true): void {
  const d = g.getTransform().a || 1,
    path = (p: Pt[]) => {
      g.beginPath();
      trace(
        g,
        p.map(([u, v]): Pt => [u * w, v * w]),
      );
    };
  g.save();
  g.translate(x, y);
  g.rotate((tilt * Math.PI) / 180);
  g.save();
  if (shadow) {
    g.shadowColor = 'rgba(20,4,0,.55)';
    g.shadowBlur = w * 0.09 * d;
    g.shadowOffsetX = w * 0.02 * d;
    g.shadowOffsetY = w * 0.05 * d;
  }
  g.fillStyle = PAPER;
  path(outline(0.034));
  g.fill();
  g.restore();
  g.save();
  path(outline());
  g.clip();
  const l = g.createLinearGradient(-w / 2, -w * 0.7, w / 2, w * 0.1);
  l.addColorStop(0, '#ffe680');
  l.addColorStop(0.45, GOLD);
  l.addColorStop(1, '#f29a12');
  g.fillStyle = l;
  g.fillRect(-w, -w, w * 2, w * 2);
  // the light side of every fold
  g.fillStyle = 'rgba(255,250,214,.5)';
  g.beginPath();
  for (const [u, v] of TIPS) {
    g.moveTo(u * w, v * w);
    g.lineTo((u - 0.12) * w, 0);
    g.lineTo(u * w, 0);
  }
  g.fill();
  g.save();
  g.translate(-w, -w * 0.8);
  dots(g, 0, 0, w * 2, w * 0.95, Math.max(3.2, w / 34), '#e2600c', 0.52, 1.25);
  g.restore();
  // the band
  g.fillStyle = RED;
  path([
    [-0.6, -0.15],
    [-0.25, -0.095],
    [0, -0.075],
    [0.25, -0.095],
    [0.6, -0.15],
    [0.6, 0.3],
    [-0.6, 0.3],
  ]);
  g.fill();
  g.fillStyle = PAPER;
  for (const u of [-0.36, -0.18, 0, 0.18, 0.36]) {
    const v = -0.01 - Math.abs(u) * 0.12,
      s = u === 0 ? 0.052 : 0.036;
    path([
      [u, v - s],
      [u + s * 0.8, v],
      [u, v + s],
      [u - s * 0.8, v],
    ]);
    g.fill();
  }
  g.save();
  g.translate(-w, -w);
  paper(g, w * 2, w * 2, 0.6);
  specks(g, w * 2, w * 2, 0.2);
  g.restore();
  g.restore();
  for (const [u, v] of TIPS) {
    g.fillStyle = PAPER;
    g.beginPath();
    g.arc(u * w, v * w, w * 0.062, 0, 6.3);
    g.fill();
    g.fillStyle = RED;
    g.beginPath();
    g.arc(u * w, v * w, w * 0.04, 0, 6.3);
    g.fill();
  }
  g.restore();
}
/** The crown alone, `w` wide. */
export const Crown = ({
  w,
  tilt = -7,
  className,
  style,
  label,
}: {
  w: number;
  tilt?: number;
  className?: string;
  style?: CSSProperties;
  label?: string;
}) => {
  const W = w * 1.5,
    H = w * 1.2;
  return (
    <Box w={W} h={H} className={className} style={style}>
      <Bake w={W} h={H} on={[tilt]} label={label} draw={(g) => paintCrown(g, W / 2, H * 0.84, w, tilt)} />
    </Box>
  );
};
/** The sign of the king, for a line of text or a list. */
export function CrownMark({ size, label, className }: { size: number; label?: string; className?: string }) {
  const pts = (o: number) =>
    outline(o)
      .map(([u, v]) => `${(50 + u * 78).toFixed(1)},${(78 + v * 78).toFixed(1)}`)
      .join(' ');
  return (
    <svg
      className={cx('dk-mark', className)}
      width={size}
      height={size}
      viewBox="0 12 100 78"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <polygon points={pts(0.07)} fill={INK} />
      <polygon points={pts(0)} fill={GOLD} />
    </svg>
  );
}
/** Where the crown sits on a figure that was placed with `stand` or `place`: on the hair, tilted, and never up on a sword they hold over their head. */
export function crownSpot(champ: string, p: Placed): { x: number; y: number; w: number } {
  const [fx, fy, fr] = META[champ]?.face ?? [p.w / 2 / p.k, p.h / 4 / p.k, 60],
    x = p.x + (p.flip ? (META[champ]?.w ?? 0) - fx : fx) * p.k,
    y = p.y + fy * p.k,
    r = fr * p.k,
    top = roof(champ, p),
    // the outline above the face, from ear to ear: the lowest of the high points is the head, not a horn
    line = [-0.5, -0.25, 0, 0.25, 0.5].map((k) => top(x + r * k)).sort((a, b) => b - a),
    head = line[1] ?? y - r * 1.3;
  return { x, y: Math.min(y - r * 0.72, Math.max(y - r * 1.75, head + r * 0.42)), w: r * 2.05 };
}
/** A champion cut out with scissors, the way they stand on the other posters. With `crown` they wear it. */
export function Figure({
  champ,
  side,
  w,
  h,
  at,
  r,
  floor = h,
  crown,
  tilt = -8,
  label,
  className,
  style,
}: {
  champ: string;
  side: Side;
  w: number;
  h: number;
  at: Pt;
  r: number;
  floor?: number;
  crown?: boolean;
  tilt?: number;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const p = stand(champ, side, w, h, at, r, floor);
  if (!p) return null;
  const file = cutFile(champ);
  return (
    <Box w={w} h={h} className={className} style={{ ...style, transformOrigin: `${at[0]}px ${at[1]}px` }}>
      <Bake
        label={label}
        w={w}
        h={h}
        need={[file]}
        on={[file, p.x, p.y, p.w, p.flip, crown, tilt]}
        draw={(g) => {
          cutout(g, champ, p, { lift: Math.max(6, r * 0.14) });
          if (!crown) return;
          const c = crownSpot(champ, p);
          paintCrown(g, c.x, c.y, c.w, side === 'red' ? -tilt : tilt);
        }}
      />
    </Box>
  );
}

/* ------------------------------------------------------------------ the five cards */

/** Who is on which card. Champions everybody recognises, and each one is what the card does. */
const ON: Record<DuelPlayedCard, string[]> = {
  classic: ['Yasuo'],
  mirror: ['Leblanc'],
  roulette: ['TwistedFate', 'Graves', 'Fizz', 'Annie'],
  choice: ['Yuumi'],
};
export const cardFiles = (card: DuelCard): string[] =>
  (card === 'spin' ? [ON.classic[0], ON.mirror[0], ON.choice[0], ON.roulette[0]] : ON[card]).flatMap((c) =>
    c ? [cutFile(c)] : [],
  );
type Stops = [number, string][];
const NIGHT: Stops = [
    [0, '#2b2022'],
    [1, '#0d0b0c'],
  ],
  SUN: Stops = [
    [0, '#ffdc52'],
    [0.45, '#ffc629'],
    [1, '#ff9a1a'],
  ];
const figure = (g: G, champ: string, side: Side, w: number, h: number, at: Pt, r: number, clip?: Pt[]) => {
  const p = place(champ, side, w, h, at, r);
  if (!p) return;
  g.save();
  if (clip) {
    g.beginPath();
    trace(g, clip);
    g.clip();
  }
  stampChamp(g, champ, p, cutFile(champ));
  g.restore();
};
/** The picture of a card, without its name. */
export function paintCard(g: G, card: DuelCard, w: number, h: number): void {
  const s = Math.min(w, h),
    step = Math.max(4, s / 26);
  if (card === 'classic') {
    sheet(g, 'red', w, h, { x: w * 0.52, y: h * 0.4, n: 18, step, fold: 0.25 });
    figure(g, ON.classic[0] ?? '', 'blue', w, h, [w * 0.52, h * 0.36], s * 0.17);
  } else if (card === 'mirror') {
    // one painting, twice: the right half is the left one in the glass
    const champ = ON.mirror[0] ?? '';
    for (const side of ['blue', 'red'] as const) {
      g.save();
      if (side === 'red') {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.beginPath();
      trace(g, [
        [-2, -2],
        [w * 0.5, -2],
        [w * 0.5, h + 2],
        [-2, h + 2],
      ]);
      g.clip();
      sheet(g, side, w, h, { x: w * 0.3, y: h * 0.36, n: 18, step, fold: 0 });
      figure(g, champ, 'blue', w, h, [w * 0.29, h * 0.36], s * 0.165);
      g.restore();
    }
    g.fillStyle = PAPER;
    g.fillRect(w / 2 - Math.max(1.5, w * 0.014), 0, Math.max(3, w * 0.028), h);
  } else if (card === 'roulette') {
    g.fillStyle = grad(g, h, NIGHT);
    g.fillRect(0, 0, w, h);
    sun(g, w / 2, h * 0.95, Math.hypot(w, h), 20, 'rgba(228,0,46,.42)', 0.07);
    dots(g, 0, 0, w, h, step, '#7a0a1e', 0.5, 1.3);
    paper(g, w, h, 0.35);
    const cw = w * 0.5,
      ch = cw * 1.45;
    ON.roulette.slice(1).forEach((champ, i) => {
      g.save();
      g.translate(w / 2, h * 1.02);
      g.rotate((i - 1) * 0.36);
      g.translate(-cw / 2, -h * 0.76 - (i === 1 ? h * 0.05 : 0));
      g.shadowColor = 'rgba(0,0,0,.6)';
      g.shadowBlur = 8 * (g.getTransform().a || 1);
      g.fillStyle = PAPER;
      g.fillRect(0, 0, cw, ch);
      g.shadowColor = 'transparent';
      const m = cw * 0.06;
      g.beginPath();
      g.rect(m, m, cw - m * 2, ch - m * 2);
      g.clip();
      g.translate(m, m);
      sheet(g, i === 1 ? 'red' : 'blue', cw - m * 2, ch - m * 2, { n: 12, dots: null, fold: 0 });
      figure(g, champ, i === 2 ? 'red' : 'blue', cw - m * 2, ch - m * 2, [cw * 0.44, ch * 0.42], cw * 0.24);
      g.restore();
    });
  } else if (card === 'choice') {
    g.fillStyle = grad(g, h, SUN);
    g.fillRect(0, 0, w, h);
    sun(g, w * 0.5, h * 0.42, Math.hypot(w, h), 18, 'rgba(255,250,214,.55)', 0.1);
    dots(g, 0, 0, w, h, step, '#f0560f', 0.5, 1.35);
    paper(g, w, h);
    figure(g, ON.choice[0] ?? '', 'red', w, h, [w * 0.5, h * 0.44], s * 0.24);
  } else {
    g.fillStyle = grad(g, h, NIGHT);
    g.fillRect(0, 0, w, h);
    sun(g, w / 2, h / 2, Math.hypot(w, h), 18, 'rgba(25,120,255,.42)', 0.08);
    paper(g, w, h, 0.35);
    paintWheel(g, w / 2, h * 0.5, s * 0.46);
  }
  specks(g, w, h, 0.22);
  folds(g, w, h, 0.2);
}
const grad = (g: G, h: number, stops: Stops) => {
  const l = g.createLinearGradient(0, 0, 0, h);
  for (const [a, c] of stops) l.addColorStop(a, c);
  return l;
};
/** The order of the wheel, from the top, clockwise. */
export const WHEEL: DuelPlayedCard[] = ['classic', 'mirror', 'choice', 'roulette'];
/** Four fields, one for each card. Field 0 lies around the top, so a turn of `-90 * i` degrees brings field `i` under the pointer. */
export function paintWheel(g: G, x: number, y: number, R: number): void {
  const d = g.getTransform().a || 1;
  g.save();
  g.translate(x, y);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)';
  g.shadowBlur = R * 0.12 * d;
  g.shadowOffsetY = R * 0.05 * d;
  g.fillStyle = PAPER;
  g.beginPath();
  g.arc(0, 0, R, 0, 6.3);
  g.fill();
  g.restore();
  const fill = ['#ff3d1c', '#1673ff', GOLD, INK];
  WHEEL.forEach((card, i) => {
    const champ = card === 'roulette' ? ON.roulette[0] : ON[card][0];
    g.save();
    g.rotate((i * Math.PI) / 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, R * 0.93, -Math.PI * 0.75, -Math.PI * 0.25);
    g.closePath();
    g.fillStyle = fill[i] ?? INK;
    g.fill();
    g.clip();
    if (champ) {
      const box = R * 1.3,
        p = place(champ, 'blue', box, box, [box / 2, box * 0.42], R * 0.21, box, 0);
      if (p) {
        g.translate(-box / 2, -R * 1.02);
        stampChamp(g, champ, p, cutFile(champ));
      }
    }
    g.restore();
  });
  g.strokeStyle = PAPER;
  g.lineWidth = Math.max(2, R * 0.035);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    g.stroke();
  }
  g.fillStyle = PAPER;
  g.beginPath();
  g.arc(0, 0, R * 0.17, 0, 6.3);
  g.fill();
  g.fillStyle = RED;
  g.beginPath();
  g.arc(0, 0, R * 0.11, 0, 6.3);
  g.fill();
  g.restore();
}
/** The wheel alone, `size` wide, so that it can be turned. */
export const Wheel = ({ size, className, style }: Look & { size: number }) => (
  <Box w={size} h={size} className={className} style={style}>
    <Bake
      w={size}
      h={size}
      need={cardFiles('spin')}
      on={[]}
      draw={(g) => paintWheel(g, size / 2, size / 2, size * 0.46)}
    />
  </Box>
);
/** One card's printed picture, `w` by `h`. Its name and what it does stand under it as words. */
export const CardArt = ({
  card,
  w,
  h,
  className,
  style,
}: Look & { card: DuelCard; w: number; h: number }) => (
  <Box w={w} h={h} className={className} style={style}>
    <Bake w={w} h={h} need={cardFiles(card)} on={[card]} draw={(g) => paintCard(g, card, w, h)} />
  </Box>
);
/** A champion nobody may see yet: the back of a card. */
export const CardBack = ({
  w,
  h,
  className,
  style,
  label = 'A secret pick',
}: Look & { w: number; h: number; label?: string }) => (
  <Box w={w} h={h} className={className} style={style}>
    <Bake
      w={w}
      h={h}
      need={WEARS}
      on={[]}
      label={label}
      draw={(g) => {
        const m = Math.max(5, w * 0.045);
        g.fillStyle = PAPER;
        g.fillRect(0, 0, w, h);
        g.save();
        g.beginPath();
        g.rect(m, m, w - m * 2, h - m * 2);
        g.clip();
        g.fillStyle = grad(g, h, NIGHT);
        g.fillRect(0, 0, w, h);
        sun(g, w / 2, h / 2, Math.hypot(w, h), 22, 'rgba(228,0,46,.4)', 0.07);
        dots(g, 0, 0, w, h, Math.max(4, w / 26), '#7a0a1e', 0.5, 1.3);
        g.fillStyle = GOLD;
        setLine(g, '?', w * 0.2, h * 0.24, w * 0.6, h * 0.5);
        g.strokeStyle = GOLD;
        g.lineWidth = Math.max(1.5, w * 0.012);
        g.strokeRect(m * 2, m * 2, w - m * 4, h - m * 4);
        g.restore();
        paper(g, w, h, 0.5);
        specks(g, w, h, 0.3);
        folds(g, w, h, 0.25);
      }}
    />
  </Box>
);

/* ------------------------------------------------------------------ the stamp */

/** Rubber on paper: FIRST BLOOD, LOCKED, CHICKENED OUT. `w` is as long as it may get. */
export function Stamp({
  children,
  w,
  h,
  tone = RED,
  tilt = -8,
  className,
  style,
}: Look & {
  children: string;
  w: number;
  h: number;
  tone?: string;
  tilt?: number;
}) {
  return (
    <Box w={w} h={h} className={className} style={{ ...style, rotate: `${tilt}deg` }}>
      <Bake
        w={w}
        h={h}
        need={WEARS}
        on={[children, tone]}
        label={children}
        draw={(g) => {
          const b = Math.max(3, h * 0.075);
          g.strokeStyle = tone;
          g.fillStyle = tone;
          g.lineWidth = b;
          g.strokeRect(b / 2 + 1, b / 2 + 1, w - b - 2, h - b - 2);
          g.lineWidth = Math.max(1, b * 0.35);
          g.strokeRect(b * 2, b * 2, w - b * 4, h - b * 4);
          setLine(g, children, b * 3.6, h * 0.27, w - b * 7.2, h * 0.46, 0.6);
          wear(g, w, h, 0.85, Math.max(0.5, h / 150));
        }}
      />
    </Box>
  );
}

/* ------------------------------------------------------------------ people and words */

/** Whom somebody is shown as when nobody has picked anything: the champion they do best with in duels, else one they really played here. */
export function champOf(board: DuelBoard, who: string | null): string {
  if (who === null) return 'New';
  const mine = board.people[who]?.champs[0]?.champ;
  if (mine && META[mine]) return mine;
  try {
    return looks(who)[0]?.champ.key ?? 'New';
  } catch {
    return 'New';
  }
}
/** The headline of a result, the two names in it heavier than the rest. */
export function Says({ board, view }: { board: DuelBoard; view: DuelView }): ReactNode {
  const parts = useMemo(() => headline(board, view), [board, view]);
  return parts.map((part, i) =>
    part.strong ? <b key={i}>{part.text}</b> : <Fragment key={i}>{part.text}</Fragment>,
  );
}

/* ------------------------------------------------------------------ pressing and waiting */

/** One press at a time. `busy` while the server answers, `said` its sentence when it says no; `press` gives the id of the
 *  duel, or null. Somebody who is not signed in goes there first, somebody who has not said who they are is asked. */
export function usePress(): {
  press: (body: DuelBody, from?: Element | null) => Promise<string | null>;
  busy: boolean;
  said: string | null;
} {
  const [busy, set] = useState(false),
    [said, say] = useState<string | null>(null),
    going = useRef(false),
    here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const press = async (body: DuelBody, from?: Element | null) => {
    const need = missing();
    if (need === 'signin') signIn();
    else if (need === 'who') askWho(from);
    if (need || going.current) return null;
    going.current = true;
    set(true);
    say(null);
    const got = await pressDuel(body);
    going.current = false;
    if (here.current) {
      set(false);
      if ('error' in got) say(got.error);
    }
    return 'id' in got ? got.id : null;
  };
  return { press, busy, said };
}
/** What is left until then, counting down by itself: "47 hours", "59 minutes", "12 seconds". */
export function Left({ until }: { until: number }): ReactNode {
  const now = useServerNow(until - serverNow() < 180_000 ? 1000 : 20_000);
  return left(until - now);
}
