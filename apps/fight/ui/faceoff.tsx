// Two fighters stare at each other over a torn edge, the prize hangs between their eyes, the names are pasted below.
import type { ReactNode } from 'react';
import { cx, Line, torn, useBox, type Side } from './kit';
import { META } from './meta';
import { Fighter } from './fighter';
import { Bake, sheet, strip, trace } from './paint';
import { clash, useSmall } from './clash';
import { place } from './fighter';
export interface Corner {
  name: string;
  champ: string;
  note?: ReactNode;
}
/** A name printed on its own strip of bright paper, torn on the long sides, pasted over the poster. x, y, w, h = the paper itself. */
export function Strip({
  side,
  name,
  x,
  y,
  w,
  h,
  seed,
  note,
  tilt = 0,
  className,
  tone,
  print,
  style,
  end = Infinity,
}: {
  side: Side;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  seed: number;
  note?: ReactNode;
  tilt?: number;
  className?: string;
  tone?: 'paper' | 'ink';
  print?: boolean;
  style?: React.CSSProperties /** the last letter comes no further to the right than this */;
  end?: number;
}) {
  const pad = h * 0.13,
    W = w + 52,
    H = h + 48,
    first = Math.max(w * 0.035, x < 0 ? 7 - x : 0); // it may begin left of the picture, its first letter may not
  return (
    <div
      className={cx('strip', side, tone, className)}
      style={{ ...style, left: x - 26, top: y - 24, width: W, height: H, rotate: tilt + 'deg' }}
    >
      <Bake w={W} h={H} on={[side, seed, tone]} draw={(g) => strip(g, tone ?? side, W, H, seed)} />
      {name && (
        <Line
          size={(h - pad * 2) / 0.74}
          className={cx('strip-name', print && 'print')}
          style={{ left: 26 + first, top: 24, width: Math.min(w * 0.965, end - x) - first, bottom: 24 }}
        >
          {name}
        </Line>
      )}
      {note}
      <i className="pr-speck soft" />
    </div>
  );
}
export function FaceOff({
  blue,
  red,
  prize,
  over,
  seed = 5,
  enter,
}: {
  blue: Corner;
  red: Corner;
  prize?: (w: number, h: number, tall: boolean) => ReactNode;
  over?: (w: number, h: number, tall: boolean) => ReactNode;
  seed?: number;
  enter?: boolean;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    tall = h > w * 1.05,
    S = Math.min(w, h),
    seen = useSmall(red.champ);
  if (!w) return <div ref={ref} className="faceoff" />;
  // side by side: the tear runs down the middle. One above the other: it runs across.
  const line = tall
    ? torn(-20, h * 0.535, w + 20, h * 0.455, seed, S / 700 + 0.35)
    : torn(w * 0.545, -20, w * 0.455, h + 20, seed, S / 900 + 0.35);
  const core = tall
    ? torn(-20, h * 0.535 - 9, w + 20, h * 0.455 - 8, seed + 4, S / 640 + 0.35)
    : torn(w * 0.545 - 10, -20, w * 0.455 - 10, h + 20, seed + 4, S / 820 + 0.35);
  const rest: [number, number][] = tall
    ? [
        [w + 20, h + 20],
        [-20, h + 20],
      ]
    : [
        [w + 20, h + 20],
        [w + 20, -20],
      ];
  const nh = tall ? h * 0.115 : Math.min(h * 0.235, w * 0.15),
    ny = h - nh - (tall ? h * 0.03 : h * 0.045);
  const bf: [number, number] = tall ? [w * 0.36, h * 0.2] : [w * 0.27, h * 0.36],
    rf: [number, number] = tall ? [w * 0.64, h * 0.665] : [w * 0.735, h * 0.36],
    r = tall ? Math.min(w * 0.2, h * 0.115) : Math.min(h * 0.205, w * 0.12);
  const bp = place(blue.champ, 'blue', w, h, bf, r, tall ? h * 0.56 : h),
    ceil = tall ? h * 0.44 : 0,
    own = tall && !!META[red.champ]?.cut?.includes('t'),
    back = own
      ? 1
      : seen
        ? clash(red.champ, 'red', w, h, rf, r, bf, bp ? bp.k * META[blue.champ]!.face[2] * 1.05 : r)
        : 1;
  const clip = [...line, ...rest] as [number, number][],
    step = Math.max(8, S / 70),
    go = (a: string) => (enter ? a : undefined);
  return (
    <div ref={ref} className="faceoff">
      <Bake
        className="fill"
        w={w}
        h={h}
        on={[seed, tall]}
        draw={(g) => sheet(g, 'blue', w, h, { x: bf[0], y: bf[1], step, fold: tall ? 0.25 : 0.45 })}
      />
      <div className={cx('fill', go('from-left'))} style={{ overflow: 'hidden' }}>
        <Fighter
          champ={blue.champ}
          side="blue"
          w={w}
          h={h}
          at={bf}
          r={r}
          floor={tall ? h * 0.56 : h}
          label={`${blue.name}, blue corner`}
        />
      </div>
      <Bake
        className={cx('fill', go(tall ? 'from-right' : 'from-right'))}
        w={w}
        h={h}
        on={[seed, tall]}
        draw={(g) => {
          const d = g.getTransform().a;
          g.save();
          g.shadowColor = 'rgba(0,0,0,.5)';
          g.shadowBlur = 10 * d;
          g.shadowOffsetX = -5 * d;
          g.shadowOffsetY = 3 * d;
          g.fillStyle = '#fff';
          g.beginPath();
          trace(g, [...core, ...rest]);
          g.fill();
          g.restore();
          g.save();
          g.beginPath();
          trace(g, clip);
          g.clip();
          sheet(g, 'red', w, h, { x: rf[0], y: rf[1], step, fold: tall ? 0.25 : 0.45 });
          g.restore();
        }}
      />
      <div className={cx('fill', go('from-right'))} style={{ overflow: 'hidden' }}>
        {seen && (
          <Fighter
            champ={red.champ}
            side="red"
            w={w}
            h={h}
            at={rf}
            r={r * (back || 0.6)}
            ceil={ceil}
            clip={own || !back ? clip : undefined}
            label={`${red.name}, red corner`}
          />
        )}
      </div>
      {tall ? (
        <>
          <Strip
            side="blue"
            name={blue.name}
            x={-8}
            y={h * 0.395}
            w={w * 0.8}
            h={nh}
            seed={seed + 21}
            tilt={-3}
            note={blue.note}
            className={go('slam')}
          />
          <Strip
            side="red"
            name={red.name}
            x={w * 0.14}
            y={ny}
            w={w * 0.88}
            h={nh}
            seed={seed + 31}
            tilt={-2}
            note={red.note}
            end={w - 9}
            className={go('slam')}
          />
        </>
      ) : (
        <>
          <Strip
            side="blue"
            name={blue.name}
            x={-10}
            y={ny}
            w={w * 0.485}
            h={nh}
            seed={seed + 21}
            tilt={-1.6}
            note={blue.note}
            className={go('slam')}
          />
          <Strip
            side="red"
            name={red.name}
            x={w * 0.52}
            y={ny - h * 0.012}
            w={w * 0.488}
            h={nh}
            seed={seed + 31}
            tilt={1.2}
            note={red.note}
            end={w - 9}
            className={go('slam')}
          />
        </>
      )}
      {prize?.(w, h, tall)}
      {over?.(w, h, tall)}
    </div>
  );
}
