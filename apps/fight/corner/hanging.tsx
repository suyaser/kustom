// The belt on its cable, straight from the ceiling. It drops, swings out and hangs still.
import { cx } from '../ui/kit';
import { Bake } from '../ui/paint';
import { Belt } from './belt';
import { HOLDER } from '../night';
export function Hanging({
  w,
  h,
  drop,
  x = 0.755,
  y = 0.235,
  size = 0.47,
}: {
  w: number;
  h: number;
  drop?: boolean;
  x?: number;
  y?: number;
  size?: number;
}) {
  const W = w * size,
    L = h * y;
  return (
    <div
      className={cx('cr-cable', drop ? 'cr-drop' : 'cr-swing')}
      style={{ left: w * x - W / 2, width: W, top: 0, height: L + W * 0.5 }}
    >
      <Bake
        w={26}
        h={L + 14}
        on={[L]}
        style={{ left: W / 2 - 13 }}
        draw={(g) => {
          g.lineCap = 'round';
          for (let y0 = -4; y0 < L - 4; y0 += 9) {
            g.strokeStyle = 'rgba(0,0,0,.35)';
            g.lineWidth = 3.4;
            g.beginPath();
            g.ellipse(14.4, y0 + 6.4, (y0 / 9) % 2 ? 3.2 : 1.1, 5.4, 0, 0, 7);
            g.stroke();
            g.strokeStyle = (y0 / 9) % 2 ? '#d9d4cc' : '#8f8a84';
            g.lineWidth = 2.2;
            g.beginPath();
            g.ellipse(13, y0 + 5, Math.round((y0 + 4) / 9) % 2 ? 3.4 : 1, 5.2, 0, 0, 7);
            g.stroke();
          }
        }}
      />
      <div style={{ position: 'absolute', left: 0, top: L }}>
        <Belt w={W} name={HOLDER.name} label="The belt" />
      </div>
    </div>
  );
}
