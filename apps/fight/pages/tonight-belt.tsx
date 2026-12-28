// The belt, wherever it hangs, lands or changes hands: the gold plate the belt page casts (their reign on it), on a leather strap.
import type { CSSProperties } from 'react';
import { cx } from '../ui/kit';
import { Bake } from '../ui/paint';
import type { Reign } from '../data/facts';
import { belt, BELT, BELT_RATIO, beltFile } from '../ui/title';
import { useReady } from './tonight-press';
const needs = () => [BELT.small, BELT.front];
export const useBelt = () => useReady(needs());
/** `w` = the strap from end to end, `big` = how tall the plate stands over the box (box = w / 2.6). */
export function Belt({
  r,
  w,
  big = 1.2,
  className,
  style,
}: {
  r: Reign;
  w: number;
  big?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const h = w / 2.6,
    pw = w * big * 0.74,
    ph = pw / BELT_RATIO,
    m = 46,
    shot = beltFile(pw);
  return (
    <div className={cx('tn-belt', className)} style={{ ...style, width: w, height: h }}>
      <Bake
        w={pw + m * 2}
        h={ph + m * 2}
        need={[BELT[shot]]}
        on={[r.no, big, shot]}
        label={`The belt. ${r.name} on the plate.`}
        style={{ left: w / 2 - pw / 2 - m, top: h / 2 - ph / 2 - m }}
        draw={(g) => {
          const S = g.getTransform().a || 1;
          g.save();
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 18 * S;
          g.shadowOffsetY = 10 * S;
          belt(g, m, m, pw, undefined, shot);
          g.restore();
          belt(g, m, m, pw, r.name, shot);
        }}
      />
    </div>
  );
}
/** It hangs from the ceiling on two chains, swings when it drops in, then hangs still. x, y = the middle of the belt. */
export function Hanging({ r, x, y, w }: { r: Reign; x: number; y: number; w: number }) {
  const h = w / 2.6,
    up = y - h / 2 + 40,
    cw = w * 0.86;
  return (
    <div className="tn-hang" style={{ left: x - w / 2, top: 0, width: w, height: y + h / 2 }}>
      <div className="tn-swing">
        <Bake
          w={w}
          h={up + 14}
          on={[]}
          draw={(g) => {
            for (const s of [-1, 1]) {
              const x0 = w / 2 + (s * cw) / 2,
                x1 = w / 2 + s * cw * 0.3,
                n = Math.round(up / 11),
                a = Math.atan2(x0 - x1, up);
              for (let i = 0; i < n; i++) {
                const t = i / n;
                g.save();
                g.translate(x1 + (x0 - x1) * t, up * t + 4);
                g.rotate(-a);
                const l = g.createLinearGradient(-5, 0, 5, 0);
                l.addColorStop(0, '#6f6a66');
                l.addColorStop(0.4, '#f4f1ea');
                l.addColorStop(1, '#4a4644');
                g.strokeStyle = l;
                g.lineWidth = 3;
                g.beginPath();
                if (i % 2) g.ellipse(0, 0, 1.4, 7, 0, 0, 6.3);
                else g.ellipse(0, 0, 4.4, 7.5, 0, 0, 6.3);
                g.stroke();
                g.restore();
              }
            }
          }}
        />
        <Belt r={r} w={w} big={1.5} style={{ left: 0, top: y - h / 2 }} />
      </div>
    </div>
  );
}
