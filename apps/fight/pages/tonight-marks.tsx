// What hits a poster on this page: the very picture the small window has, drawn by the same booth, so both always show the same marks.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { asset, cx } from '../ui/kit';
import { picture } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import type { Seat } from '../night';
import { still, unpack, type Mark } from '../corner/booth';
import { boothReady, SHAPE } from '../corner/still';
export { marksOn } from '../corner/marks';
export { SHAPE, unpack };
export type { Mark };

/** True once the booth can draw these champions, and also when it never will: then it draws the letter of the name. */
export function useBooth(champs: string[]) {
  const [ok, set] = useState(false),
    key = [...new Set(champs)].sort().join();
  useEffect(() => {
    let live = true;
    void Promise.allSettled([
      boothReady([...new Set(champs)]),
      ...champs.map((c) => picture(cutFile(c))),
    ]).then(() => live && set(true));
    return () => {
      live = false;
    };
  }, [key]);
  return ok;
}
const AIR = 16;
/** One poster with everything on it, w wide. `shadow`: it hangs on the wall. */
export function paintShot(
  c: HTMLCanvasElement,
  seat: Seat,
  marks: Mark[],
  hits: number,
  w: number,
  shadow = true,
) {
  const h = w / SHAPE,
    d = Math.min(2, c.ownerDocument.defaultView?.devicePixelRatio || 1),
    W = Math.round((w + AIR * 2) * d),
    H = Math.round((h + AIR * 2) * d);
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.imageSmoothingQuality = 'high';
  if (shadow) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 10 * d;
    g.shadowOffsetY = 5 * d;
    g.fillStyle = '#fffdf6';
    g.fillRect(AIR, AIR, w, h);
    g.restore();
  }
  g.save();
  g.translate(AIR, AIR);
  still(g, { id: seat.id, name: seat.name, champ: seat.champ, side: seat.side, hits, marks }, w, h);
  g.restore();
}
export const shotStyle = (w: number): CSSProperties => ({
  position: 'absolute',
  left: -AIR,
  top: -AIR,
  width: w + AIR * 2,
  height: w / SHAPE + AIR * 2,
});
export function Shot({
  seat,
  marks,
  hits,
  w,
  ok,
  label,
  className,
}: {
  seat: Seat;
  marks: Mark[];
  hits: number;
  w: number;
  ok: boolean;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ok && ref.current && w > 4) paintShot(ref.current, seat, marks, hits, w);
  }, [ok, w, seat.id, seat.champ, marks.length, hits]);
  return (
    <canvas
      ref={ref}
      className={cx(className)}
      style={shotStyle(w)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
/** Lets the marks of `after` appear on `on` around one place, as if it had just landed there. */
export function lands(on: HTMLCanvasElement, after: HTMLCanvasElement, m: Mark, w: number) {
  const g = on.getContext('2d')!,
    d = on.width / (w + AIR * 2),
    { x, y } = unpack(m),
    X = (AIR + x * w) * d,
    Y = (AIR + (y * w) / SHAPE) * d,
    r = w * 0.2 * d;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.beginPath();
  g.ellipse(X, Y, r, r * 1.05, 0, 0, 6.3);
  g.clip();
  g.clearRect(X - r, Y - r * 1.1, r * 2, r * 2.2);
  g.drawImage(after, 0, 0);
  g.restore();
}
export const allOf = (on: HTMLCanvasElement, after: HTMLCanvasElement) => {
  const g = on.getContext('2d')!;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, on.width, on.height);
  g.drawImage(after, 0, 0);
  g.restore();
};
const FLIES: Record<string, string> = {
  tomato: 'tomato1',
  egg: 'egg1',
  shebsheb: 'flop1',
  gold: 'flop1',
  chair: 'flop2',
};
/** The thing itself, while it flies. */
export const Thing = ({ m, size }: { m: Mark; size: number }) => (
  <img
    alt=""
    src={asset(`booth/pic/${FLIES[unpack(m).item] ?? 'tomato1'}.webp`)}
    width={size}
    height={size}
    style={{ display: 'block', objectFit: 'contain' }}
  />
);
