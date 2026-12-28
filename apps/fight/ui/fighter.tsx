// A cut-out fighter, placed by their face: every head on a poster has the size and the place we ask for.
import type { CSSProperties } from 'react';
import { cx, type Side } from './kit';
import { Bake, ready, type G } from './paint';
import { DIR, META } from './meta';
/** A painting is never blown up further than this, a small sharp figure beats a big blurred one. */
const SHARP = 1.5;
/** Blue looks right, red looks left: the two always look at each other. Never shows the straight edge where the painting ended. */
export function place(
  key: string,
  side: Side,
  w: number,
  h: number,
  at: [number, number],
  r: number,
  floor = h,
  ceil = 0,
) {
  const m = META[key];
  if (!m) return null;
  const want = side === 'blue' ? 'right' : 'left',
    flip = m.facing !== 'front' && m.facing !== want;
  const cut = (m.cut ?? '').replace(/[lr]/g, (c) => (flip ? (c === 'l' ? 'r' : 'l') : c));
  let k = Math.min(r / m.face[2], SHARP);
  const fx = flip ? m.w - m.face[0] : m.face[0],
    fy = m.face[1];
  let x = at[0] - fx * k,
    y = at[1] - fy * k;
  const grow = (n: number) => {
    if (n > k) {
      const g = Math.min(n, k * 1.45);
      x = at[0] - fx * g;
      y = at[1] - fy * g;
      k = g;
    }
  };
  if (cut.includes('b') && y + m.h * k < floor) grow((floor - at[1]) / (m.h - fy));
  if (cut.includes('t') && y > ceil) grow((at[1] - ceil) / fy);
  if (cut.includes('l') && x > 0) {
    grow(at[0] / fx);
    if (x > 0) x = 0;
  }
  if (cut.includes('r') && x + m.w * k < w) {
    grow((w - at[0]) / (m.w - fx));
    if (x + m.w * k < w) x = w - m.w * k;
  }
  if (cut.includes('b') && y + m.h * k < floor) y = floor - m.h * k;
  if (cut.includes('t') && y > ceil) y = ceil;
  return { flip, k, x, y, w: m.w * k, h: m.h * k };
}
/** Drawn once, already turned the right way round, so it can be moved, slammed and scaled freely. */
export function Fighter({
  champ,
  side,
  w,
  h,
  at,
  r,
  floor,
  ceil,
  clip,
  className,
  style,
  label,
}: {
  champ: string;
  side: Side;
  w: number;
  h: number;
  at: [number, number];
  r: number;
  floor?: number;
  ceil?: number /** they stay inside this shape */;
  clip?: [number, number][];
  className?: string;
  style?: CSSProperties;
  label?: string;
}) {
  const p = place(champ, side, w, h, at, r, floor, ceil);
  if (!p) return null;
  const file = cutFile(champ, p.w);
  // only the part inside the frame, with some air for movement
  const air = 60,
    x0 = Math.max(p.x, -air),
    y0 = Math.max(p.y, -air),
    x1 = Math.min(p.x + p.w, w + air),
    y1 = Math.min(p.y + p.h, h + air);
  if (x1 <= x0 || y1 <= y0) return null;
  return (
    <Bake
      label={label}
      className={cx('fighter', className)}
      w={x1 - x0}
      h={y1 - y0}
      need={[file]}
      on={[file, p.x, p.y, p.w, p.flip, !!clip]}
      style={{
        ...style,
        position: 'absolute',
        left: x0,
        top: y0,
        transformOrigin: `${at[0] - x0}px ${at[1] - y0}px`,
      }}
      draw={(g) => {
        if (clip) {
          g.beginPath();
          clip.forEach(([x, y], i) => (i ? g.lineTo(x - x0, y - y0) : g.moveTo(x - x0, y - y0)));
          g.closePath();
          g.clip();
        }
        stamp(g, champ, { ...p, x: p.x - x0, y: p.y - y0 }, file);
      }}
    />
  );
}
/** The light copy only where they are drawn smaller than it, so nobody ever sees a blown-up picture. `w` = the width they are drawn at. */
export const cutFile = (champ: string, w = 9999) => {
  const m = META[champ];
  return `${DIR}${champ}${m && w * Math.min(2, globalThis.devicePixelRatio || 1) <= 420 * Math.min(1, m.w / m.h) ? '.s' : ''}.webp`;
};
/** Puts a fighter that was placed with `place` into your own drawing. */
export function stamp(
  g: G,
  champ: string,
  p: NonNullable<ReturnType<typeof place>>,
  file = cutFile(champ, p.w),
) {
  const i = ready(file) ?? ready(cutFile(champ));
  if (!i) return;
  g.save();
  g.imageSmoothingQuality = 'high';
  if (p.flip) {
    g.translate(p.x + p.w, p.y);
    g.scale(-1, 1);
    g.drawImage(i, 0, 0, p.w, p.h);
  } else g.drawImage(i, p.x, p.y, p.w, p.h);
  g.restore();
}
