// The pieces every scene of the Corner is built from. Everything printed is painted once (ui/paint) and then only moved.
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { night, standsAs, type Night } from '../night';
import { cx, rnd, torn, type Side } from '../ui/kit';
import { Bake, dots, paper, ready, sheet, specks, trace, type G } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { Strip } from '../ui/faceoff';

import { sound, type PlayOptions, type SoundName } from '../sound/sound';

export interface Size {
  w: number;
  h: number;
}
export const WALL = 'corner/tex/wall.webp',
  PASTE = 'corner/tex/paste.webp';

/* ------------------------------------------------------------------ time */

/** The window an element really lives in. The small window has its own clock: the page behind it may be asleep. */
export const viewOf = (e: Element | null | undefined): Window & typeof globalThis =>
  (e?.ownerDocument.defaultView ?? window) as Window & typeof globalThis;
export const calm = (e?: Element | null) => viewOf(e).matchMedia('(prefers-reduced-motion:reduce)').matches;

/** The evening as this scene saw it. When the next scene is slammed over it, it stays as it was. */
export function useMoment(): Night {
  const own = useRef<Night | null>(null);
  own.current ??= night.get();
  return useSyncExternalStore(night.sub, () => {
    const s = night.get();
    if (s.since === own.current!.since) own.current = s;
    return own.current!;
  });
}
/** Counts the beats of a scene: 0 at once, 1 after the first time, and so on. Starts again when `on` changes. */
export function useBeats(ref: RefObject<Element | null>, times: number[], on: unknown = 0): number {
  const [n, set] = useState(0),
    last = useRef(on);
  useEffect(() => {
    if (last.current !== on) {
      last.current = on;
      set(0);
    }
    if (calm(ref.current)) {
      set(times.length);
      return;
    }
    const v = viewOf(ref.current),
      t = times.map((ms, i) => v.setTimeout(() => set(i + 1), ms / night.speed));
    return () => t.forEach((x) => v.clearTimeout(x));
  }, [on, times.join()]);
  return last.current === on ? n : 0;
}
/** Runs once per value, on the picture where the thing lands. */
export function useHear(on: unknown, f: () => void) {
  const was = useRef<unknown>(undefined);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    f();
  }, [on]);
}
export const hear = (name: SoundName, o?: PlayOptions) => void sound.play(name, o);

/* ----------------------------------------------------------------- people */

/** A fighter on a sheet that starts at x0, y0. Where their painting was cut off stays out of sight, whatever part of the window the sheet covers. */
export function placeIn(
  champ: string,
  side: Side,
  [x0, y0, w, h]: [number, number, number, number],
  at: [number, number],
  r: number,
) {
  const p = place(champ, side, w, h, [at[0] - x0, at[1] - y0], r, h);
  return p && { ...p, x: p.x + x0, y: p.y + y0 };
}
/** What hangs on the wall before anybody picked: one of the champions they really played, another one every round. */
export const poster = (id: string) => standsAs(id).key;
export const shout = (name: string) => name.toUpperCase();
/** A blend that belongs to nobody yet (paper) and one that belongs to the holder (gold). */
export type Tone = Side | 'paper' | 'gold';
const STOCK: Record<'paper' | 'gold', { stops: [number, string][]; beam: string; dot: string }> = {
  paper: {
    stops: [
      [0, '#fff8e6'],
      [0.55, '#f7e9c8'],
      [1, '#eccf93'],
    ],
    beam: 'rgba(13,11,12,.085)',
    dot: '#6b4a22',
  },
  gold: {
    stops: [
      [0, '#ffe78a'],
      [0.42, '#ffc629'],
      [1, '#ff8a00'],
    ],
    beam: 'rgba(255,255,255,.42)',
    dot: '#8a3d00',
  },
};
export function beams(g: G, x: number, y: number, R: number, color: string, n = 22, spin = 0.1) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.28319,
      b = a + Math.PI / n;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R);
    g.closePath();
  }
  g.fill();
}
export function cover(
  g: G,
  file: string,
  x: number,
  y: number,
  w: number,
  h: number,
  a = 1,
  op: GlobalCompositeOperation = 'source-over',
  fy = 0.5,
) {
  const i = ready(file);
  if (!i) return;
  const k = Math.max(w / i.width, h / i.height);
  g.save();
  g.globalAlpha = a;
  g.globalCompositeOperation = op;
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.drawImage(i, x + (w - i.width * k) / 2, y + (h - i.height * k) * fy, i.width * k, i.height * k);
  g.restore();
}
/** Printed paper of any tone, filling 0,0,w,h. */
export function stock(
  g: G,
  tone: Tone,
  w: number,
  h: number,
  x: number,
  y: number,
  o: { step?: number; n?: number; dots?: [number, number] | null } = {},
) {
  if (tone === 'blue' || tone === 'red') {
    sheet(g, tone, w, h, {
      x,
      y,
      n: o.n ?? 20,
      step: o.step ?? Math.max(5, w / 34),
      dots: o.dots === undefined ? [0.42, 1.3] : o.dots,
      fold: 0,
      wear: 0.24,
    });
    return;
  }
  const s = STOCK[tone],
    l = g.createLinearGradient(0, 0, 0, h);
  s.stops.forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  beams(g, x, y, Math.hypot(w, h), s.beam, o.n ?? 20);
  if (o.dots !== null) dots(g, 0, 0, w, h, o.step ?? Math.max(5, w / 34), s.dot, ...(o.dots ?? [0.5, 1.5]));
  paper(g, w, h);
  specks(g, w, h, 0.22);
}
/** The outline of a sheet somebody cut and pasted in a hurry. */
export function outline(
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  rough = 0.16,
): [number, number][] {
  const r = rnd(seed),
    j = () => (r() - 0.5) * Math.min(w, h) * 0.035,
    a: [number, number] = [x + j(), y + j()],
    b: [number, number] = [x + w + j(), y + j()],
    c: [number, number] = [x + w + j(), y + h + j()],
    d: [number, number] = [x + j(), y + h + j()];
  return [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ].flatMap(([p, q], i) => torn(p![0], p![1], q![0], q![1], seed * 7 + i, rough));
}
export const PAD = 16;
/** One pasted bill: white margin, print, wet creases, the figure on top. Drawn with PAD px of room for its shadow. */
export function bill(
  g: G,
  o: {
    tone: Tone;
    champ: string;
    side: Side;
    w: number;
    h: number;
    at?: [number, number];
    face?: number;
    floor?: number;
    seed: number;
    margin?: number;
    rough?: number;
    shadow?: number;
  },
) {
  const { w, h, seed } = o,
    at = o.at ?? [0.5, 0.4],
    d = g.getTransform().a || 1,
    m = o.margin ?? Math.max(2.5, w * 0.022),
    edge = outline(PAD, PAD, w, h, seed, o.rough);
  g.save();
  g.shadowColor = `rgba(0,0,0,${o.shadow ?? 0.55})`;
  g.shadowBlur = 11 * d;
  g.shadowOffsetY = 5 * d;
  g.fillStyle = '#fffdf6';
  g.beginPath();
  trace(g, edge);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, edge);
  g.clip();
  g.beginPath();
  g.rect(PAD + m, PAD + m, w - 2 * m, h - 2 * m);
  g.clip();
  g.translate(PAD, PAD);
  stock(g, o.tone, w, h, w * at[0], h * at[1]);
  cover(g, PASTE, 0, 0, w, h, 0.62, 'hard-light', rnd(seed)());
  const p = place(
    o.champ,
    o.side,
    w,
    h,
    [w * at[0], h * at[1]],
    Math.min(w, h * 0.8) * (o.face ?? 0.3),
    o.floor ?? h,
  );
  if (p) stamp(g, o.champ, p);
  g.restore();
}
/** A pasted bill with a name. The whole thing moves as one picture. */
export function Bill({
  tone,
  champ,
  side,
  name,
  nameAt,
  w,
  h,
  seed = 1,
  at,
  face,
  strip = 0.2,
  margin,
  rough,
  className,
  style,
  children,
  label,
}: {
  tone: Tone;
  champ: string;
  side?: Side;
  name?: string /** left and width of the name, so that it stays inside the window */;
  nameAt?: [number, number];
  w: number;
  h: number;
  seed?: number;
  at?: [number, number];
  face?: number;
  strip?: number;
  margin?: number;
  rough?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  label?: string;
}) {
  const s: Side = side ?? (tone === 'red' ? 'red' : 'blue'),
    sh = h * strip;
  return (
    <div className={cx('cr-bill', className)} style={{ ...style, width: w, height: h }}>
      <Bake
        label={label}
        w={w + PAD * 2}
        h={h + PAD * 2}
        need={[cutFile(champ), PASTE]}
        on={[tone, champ, s, seed, face, at?.join()]}
        style={{ left: -PAD, top: -PAD }}
        draw={(g) =>
          bill(g, {
            tone,
            champ,
            side: s,
            w,
            h,
            at,
            face,
            seed,
            margin,
            rough,
            floor: name ? h - sh * 0.5 : h,
          })
        }
      />
      {name && (
        <Strip
          side={s}
          tone={tone === 'paper' || tone === 'gold' ? 'ink' : undefined}
          name={shout(name)}
          x={nameAt?.[0] ?? -3}
          y={h - sh * 1.02}
          w={nameAt?.[1] ?? w + 6}
          h={sh}
          seed={seed * 3 + 1}
          tilt={-1.6}
        />
      )}
      {children}
    </div>
  );
}
/** The street wall behind the bills. */
export const Wall = ({ w, h, dim = 0, fy = 0.5 }: Size & { dim?: number; fy?: number }) => (
  <Bake
    className="fill"
    w={w}
    h={h}
    need={[WALL]}
    on={[dim, fy]}
    draw={(g) => {
      cover(g, WALL, 0, 0, w, h, 1, 'source-over', fy);
      if (dim) {
        g.fillStyle = `rgba(13,11,12,${dim})`;
        g.fillRect(0, 0, w, h);
      }
    }}
  />
);
