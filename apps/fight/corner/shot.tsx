// Somebody's face on a sheet of any shape, with everything that ever hit them. Printed once; what comes later is stamped on top.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react';
import { BLIND, type Seat } from '../night';
import { cx } from '../ui/kit';
import type { G } from '../ui/paint';
import {
  addMarks,
  printCard,
  stampAll,
  unpack,
  type Frame,
  type Mark,
  type Poster,
  type Target,
} from './booth';
import { boothReady } from './still';
import { viewOf } from './bits';

export const targetOf = (s: Seat, marks: Mark[], hits: number): Target => ({
  id: s.id,
  name: s.name,
  champ: s.champ,
  side: s.side,
  marks,
  hits,
  ...(BLIND ? { tone: 'paper' as const } : {}),
});
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Where things are on the sheet: the place of a mark, and the whole poster this is a part of. */
export interface Spot {
  at(m: Mark): [number, number];
  whole: Rect;
}
export function Shot({
  seat,
  marks,
  hits,
  frame,
  on,
  over,
  spot,
  shadow,
  className,
  style,
}: {
  seat: Seat;
  marks: Mark[];
  hits: number;
  frame: Frame /** printed anew when this changes */;
  on: string /** the name and the number: on top of everything that sticks there */;
  over?: (g: G, w: number, h: number) => void;
  spot?: MutableRefObject<Map<string, Spot>>;
  shadow?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    kept = useRef<{ key: string; P: Poster; n: number } | null>(null),
    [ok, set] = useState(0),
    { w, h } = frame;
  useEffect(() => {
    let live = true;
    void boothReady([seat.champ]).then(() => live && set((x) => x + 1));
    return () => {
      live = false;
    };
  }, [seat.champ]);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || w < 8 || h < 8) return;
    const d = Math.min(2, viewOf(c).devicePixelRatio || 1),
      key = [seat.id, seat.champ, w, h, d, on, !ok].join('|');
    let k = kept.current;
    if (!k || k.key !== key || marks.length < k.n) {
      const P = printCard(targetOf(seat, marks, hits), d, ok ? frame : { ...frame, bare: true });
      if (ok) stampAll(P, marks, hits);
      k = kept.current = { key, P, n: marks.length };
    } else if (ok && marks.length > k.n) {
      const fresh = marks.slice(k.n);
      addMarks(k.P, fresh, Math.max(0, hits - fresh.length));
      k.n = marks.length;
    }
    const P = k.P,
      a = P.air;
    c.width = P.live.width;
    c.height = P.live.height;
    const g = c.getContext('2d')!;
    if (shadow) {
      g.shadowColor = 'rgba(0,0,0,.6)';
      g.shadowBlur = 10 * d;
      g.shadowOffsetY = 5 * d;
    }
    g.drawImage(P.live, 0, 0);
    g.shadowColor = 'transparent';
    g.setTransform(d, 0, 0, d, a * d, a * d);
    over?.(g, w, h);
    spot?.current.set(seat.id, {
      at: (m) => {
        const u = unpack(m);
        return [(P.ox ?? 0) + u.x * P.W, (P.oy ?? 0) + u.y * P.H];
      },
      whole: { x: P.ox ?? 0, y: P.oy ?? 0, w: P.W, h: P.H },
    });
  }, [ok, w, h, marks.length, hits, on, seat.champ]);
  return (
    <canvas
      ref={ref}
      className={cx('cr-shot', className)}
      style={{ ...style, left: -14, top: -14, width: w + 28, height: h + 28 }}
      aria-hidden
    />
  );
}
