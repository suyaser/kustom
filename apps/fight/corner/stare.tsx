// You below, them above, a torn edge between you. Same drawing for the draw, the staredown, the dark and the belt.
import type { ReactNode } from 'react';
import type { Seat } from '../night';
import { cx, torn, type Side } from '../ui/kit';
import { Bake, sheet, strip as stripPaper, trace, type G } from '../ui/paint';
import { cutFile, stamp } from '../ui/fighter';
import { Strip } from '../ui/faceoff';
import { placeIn, shout, type Size } from './bits';

export interface Half {
  seat: Seat;
  champ: string;
}
export const FOOT = (h: number) => Math.round(Math.max(58, Math.min(76, h * 0.108)));
/** Where everything sits. h is the height of the picture without the commentator's strip. */
export function plan(w: number, h: number) {
  const S = Math.min(w, h),
    nh = Math.min(h * 0.128, w * 0.2),
    r = Math.min(w * 0.205, h * 0.122);
  const line = torn(-20, h * 0.545, w + 20, h * 0.462, 5, S / 700 + 0.35),
    core = torn(-20, h * 0.545 - 9, w + 20, h * 0.462 - 8, 9, S / 640 + 0.35),
    rest: [number, number][] = [
      [w + 20, h + 20],
      [-20, h + 20],
    ];
  return {
    S,
    nh,
    r,
    line,
    core,
    rest,
    top: [w * 0.34, h * 0.205] as [number, number],
    low: [w * 0.62, h * 0.675] as [number, number],
    topStrip: { x: -8, y: h * 0.4, w: w * 0.8, h: nh, tilt: -3 },
    lowStrip: { x: w * 0.12, y: h - nh - h * 0.03, w: w * 0.9, h: nh, tilt: -2 },
    step: Math.max(8, S / 70),
  };
}
export function topHalf(g: G, w: number, h: number, m: Half) {
  const p = plan(w, h);
  sheet(g, m.seat.side, w, h * 0.6, { x: p.top[0], y: p.top[1], step: p.step, fold: 0, dots: [0.5, 1.5] });
  const f = placeIn(m.champ, 'blue', [0, 0, w, h * 0.55], p.top, p.r);
  if (f) stamp(g, m.champ, f);
}
export function lowHalf(g: G, w: number, h: number, m: Half, full = h) {
  const p = plan(w, h),
    d = g.getTransform().a || 1;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 10 * d;
  g.shadowOffsetY = -3 * d;
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, [...p.core, [w + 20, full + 20], [-20, full + 20]]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [...p.line, [w + 20, full + 20], [-20, full + 20]]);
  g.clip();
  sheet(g, m.seat.side, w, full, { x: p.low[0], y: p.low[1], step: p.step, fold: 0 });
  const f = placeIn(m.champ, 'red', [0, h * 0.5, w, h * 0.44], p.low, p.r);
  if (f) stamp(g, m.champ, f);
  g.restore();
}
export const TopHalf = ({ w, h, m, className }: Size & { m: Half; className?: string }) => (
  <Bake
    className={cx('fill', className)}
    w={w}
    h={h * 0.6}
    need={[cutFile(m.champ)]}
    on={[m.champ, m.seat.id]}
    draw={(g) => topHalf(g, w, h, m)}
    label={`${m.seat.name}, ${m.seat.side} corner`}
  />
);
export const LowHalf = ({
  w,
  h,
  m,
  className,
  full = h,
}: Size & { m: Half; className?: string; full?: number }) => (
  <Bake
    className={cx('fill', className)}
    w={w}
    h={full}
    need={[cutFile(m.champ)]}
    on={[m.champ, m.seat.id]}
    draw={(g) => lowHalf(g, w, h, m, full)}
    label={`${m.seat.name}, ${m.seat.side} corner`}
  />
);
export const TopName = ({
  w,
  h,
  side,
  name,
  className,
}: Size & { side: Side; name: string; className?: string }) => {
  const s = plan(w, h).topStrip;
  return (
    <Strip
      side={side}
      name={shout(name)}
      x={s.x}
      y={s.y}
      w={s.w}
      h={s.h}
      seed={26}
      tilt={s.tilt}
      className={className}
    />
  );
};
export const LowName = ({
  w,
  h,
  side,
  name,
  className,
}: Size & { side: Side; name: string; className?: string }) => {
  const s = plan(w, h).lowStrip;
  return (
    <Strip
      side={side}
      name={shout(name)}
      x={s.x}
      y={s.y}
      w={s.w}
      h={s.h}
      seed={36}
      tilt={s.tilt}
      className={className}
    />
  );
};
/** The commentator: one strip of ink along the bottom, two short lines, always in the same place. */
export function Foot({
  w,
  h,
  big,
  small,
  action,
}: Size & { big: string; small?: string; action?: ReactNode }) {
  const f = FOOT(h);
  return (
    <div className="cr-foot" style={{ height: f }} aria-live="polite">
      <Bake
        w={w + 40}
        h={f + 40}
        on={[]}
        style={{ left: -20, top: -14 }}
        draw={(g) => {
          g.beginPath();
          trace(g, [...torn(-5, 12, w + 45, 12, 77, 0.5), [w + 45, f + 60], [-5, f + 60]]);
          g.fillStyle = '#fff';
          g.fill();
          g.beginPath();
          trace(g, [...torn(-5, 17, w + 45, 17, 78, 0.5), [w + 45, f + 60], [-5, f + 60]]);
          g.fillStyle = '#0d0b0c';
          g.fill();
        }}
      />
      <b key={'b' + big}>{big}</b>
      {small && <span key={'s' + small}>{small}</span>}
      {action}
    </div>
  );
}
void stripPaper;
