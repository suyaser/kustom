// One more? Ten people in two rows, all in the dark. Whoever is back in the lobby gets their lamp.
import { useRef } from 'react';
import { ME, seats, theirs, ours, type Seat } from '../night';
import { cx, Line, torn } from '../ui/kit';
import { Bake, sheet, strip, trace } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { shout, useMoment, type Size } from './bits';
import { FOOT, Foot } from './stare';
import { counted, low } from './lines';

export function Again({ w, h: H }: Size) {
  const n = useMoment(),
    h = H - FOOT(H) + 8,
    first = useRef(n.back.length),
    mid = Math.min(h * 0.33, w * 0.5),
    row = (h - mid) / 2 + 26,
    last = n.back.at(-1),
    missing = seats.filter((s) => !n.back.includes(s.id));
  const line = (list: Seat[], top: number, low: boolean) =>
    list.map((s, i) => (
      <Slot
        key={s.id}
        s={s}
        i={i}
        x={(i * w) / 5}
        y={top}
        w={w / 5}
        h={row}
        lit={n.back.includes(s.id)}
        low={low}
        fresh={s.id === last && n.back.length > first.current}
      />
    ));
  return (
    <div className="cr-scene cr-again">
      {line(theirs, 0, false)}
      {line(ours, h - row, true)}
      <div
        className="cr-abs slam"
        style={{ left: -12, top: (h - mid) / 2 - 2, width: w + 24, height: mid, rotate: '-1.8deg' }}
      >
        <Bake
          w={w + 24 + 40}
          h={mid + 40}
          on={[]}
          style={{ left: -20, top: -20 }}
          draw={(g) => strip(g, 'paper', w + 64, mid + 40, 97)}
        />
        <Line
          size={(mid * 0.33) / 0.74}
          className="cr-abs"
          style={{ left: w * 0.065, width: w * 0.92, top: mid * 0.135 }}
        >
          ONE
        </Line>
        <Line
          size={(mid * 0.33) / 0.74}
          className="cr-abs"
          style={{ left: w * 0.065, width: w * 0.92, top: mid * 0.53 }}
        >
          MORE?
        </Line>
      </div>
      <Foot
        w={w}
        h={H}
        big={n.back.length >= 10 ? 'All ten are back.' : `${n.back.length} of 10 are back.`}
        small={
          missing.length === 0
            ? 'Time for the draw.'
            : missing.length <= 3
              ? `Missing: ${missing.map((s) => s.name).join(', ').length < 32 ? missing.map((s) => s.name).join(', ') : `${missing[0]!.name} and ${low(counted(missing.length - 1))} more`}.`
              : n.back.includes(ME.id)
                ? `${counted(missing.length)} to go.`
                : 'The lobby is open.'
        }
      />
    </div>
  );
}
/** One player's narrow poster. Dark until they are back; then the lamp over them clicks on. */
function Slot({
  s,
  i,
  x,
  y,
  w,
  h,
  lit,
  low,
  fresh,
}: {
  s: Seat;
  i: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lit: boolean;
  low: boolean;
  fresh: boolean;
}) {
  const face = low ? 0.52 : 0.4;
  return (
    <div className="cr-slot" style={{ left: x, top: y, width: w, height: h, zIndex: i }}>
      <Bake
        w={w + 16}
        h={h}
        need={[cutFile(s.champ)]}
        on={[s.id]}
        style={{ left: -8 }}
        label={`${s.name}, ${lit ? 'back' : 'not back yet'}`}
        draw={(g) => {
          const edge: [number, number][] = i
            ? torn(11, -4, 7, h + 4, 120 + i + (low ? 9 : 0), 0.45)
            : [
                [-4, -4],
                [-4, h + 4],
              ];
          if (i) {
            g.fillStyle = '#fff';
            g.beginPath();
            trace(g, [...torn(8, -4, 4, h + 4, 130 + i, 0.5), [w + 20, h + 4], [w + 20, -4]]);
            g.fill();
          }
          g.save();
          g.beginPath();
          trace(g, [...edge, [w + 20, h + 4], [w + 20, -4]]);
          g.clip();
          g.translate(8, 0);
          sheet(g, s.side, w + 10, h, {
            x: w / 2,
            y: h * face,
            fold: 0,
            n: 18,
            step: 6,
            wear: 0.2,
            dots: [0.5, 1.5],
          });
          const p = place(s.champ, i < 2 ? 'blue' : 'red', w, h, [w * 0.5, h * face], w * 0.36, h);
          if (p) stamp(g, s.champ, p);
          g.restore();
        }}
      />
      <Bake
        className={cx('cr-night', lit && (fresh ? 'cr-lamp' : 'cr-lampon'))}
        w={w + 16}
        h={h}
        on={[]}
        style={{ left: -8 }}
        draw={(g) => {
          g.fillStyle = 'rgba(9,7,10,.88)';
          g.beginPath();
          trace(g, [
            ...(i
              ? torn(8, -4, 4, h + 4, 130 + i, 0.5)
              : ([
                  [-4, -4],
                  [-4, h + 4],
                ] as [number, number][])),
            [w + 8, h + 4],
            [w + 8, -4],
          ]);
          g.fill();
        }}
      />
      <i className={cx('cr-spine', low && 'cr-low', lit && 'cr-in')} style={{ height: 24, width: h * 0.62 }}>
        <Line size={20 / 0.74} className="cr-abs" style={{ left: 8, right: 8, top: 5 }}>
          {shout(s.name)}
        </Line>
      </i>
    </div>
  );
}
