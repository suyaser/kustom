// The count is over: how many hit, on whom, and how that compares. It goes by itself, a press makes it go now.
import { useEffect, useRef } from 'react';
import { seatOf, useNight, type Seat } from '../night';
import type { EndReport } from './booth';
import { Line } from '../ui/kit';
import { Bake, paper, trace } from '../ui/paint';
import { cover, outline, PASTE, viewOf, type Size } from './bits';
import { Fit, Floor } from './pieces';
import { MINE_ID } from './marks';
import type { Words } from './say';

/** Under five hits nobody brags. */
const GOOD = 5;
export function Score({
  w,
  h,
  report,
  seat,
  over,
}: Size & { report: EndReport; seat: Seat; over: () => void }) {
  const n = useNight(),
    ref = useRef<HTMLButtonElement>(null),
    born = useRef(0),
    hits = report.hits,
    total = n.hits[seat.id] ?? 0,
    self = seat.id === MINE_ID,
    best = n.best && n.best.hits >= GOOD ? n.best : null,
    mine = !!best && best.by === MINE_ID && best.hits === hits,
    end = useRef(over);
  end.current = over;
  const H = Math.min(h * 0.32, 210),
    W = Math.min(w * 0.84, 420),
    bw = W * (hits > 9 ? 0.55 : 0.36);
  useEffect(() => {
    const v = viewOf(ref.current);
    born.current = v.performance.now();
    const t = v.setTimeout(() => end.current(), 2600);
    return () => v.clearTimeout(t);
  }, []);
  const say: Words = self
    ? {
        big: hits ? [`You took ${hits} from yourself.`] : ['You missed yourself.'],
        small: ['The tower says thanks.'],
      }
    : {
        big: !hits
          ? ['Nothing stuck this time.']
          : mine
            ? ['Best count of the round so far.', 'Best count so far.']
            : best
              ? [
                  `Best count so far: ${best.by === MINE_ID ? 'you' : seatOf(best.by).name}, ${best.hits}.`,
                  `Best: ${best.by === MINE_ID ? 'you' : seatOf(best.by).name}, ${best.hits}.`,
                ]
              : [`${hits} on ${seat.name}.`],
        small:
          total > hits
            ? [`${seat.name} took ${total} from everybody so far.`, `${seat.name}: ${total} from everybody.`]
            : total
              ? [`Nobody else hit ${seat.name} so far.`]
              : [`Nobody hit ${seat.name} so far.`],
      };
  // whoever is still throwing does not press it away by accident
  return (
    <button
      ref={ref}
      type="button"
      className="cr-scene cr-score"
      onClick={() => {
        if (viewOf(ref.current).performance.now() - born.current > 650) end.current();
      }}
      aria-label={`${hits} ${hits === 1 ? 'hit' : 'hits'} on ${seat.name}. Go on.`}
    >
      <div className="cr-stamped" style={{ left: (w - W) / 2, top: h * 0.54 - H / 2, width: W, height: H }}>
        <Bake
          w={W + 24}
          h={H + 24}
          need={[PASTE]}
          on={[]}
          style={{ left: -12, top: -12 }}
          draw={(g) => {
            const d = g.getTransform().a;
            g.save();
            g.shadowColor = 'rgba(0,0,0,.6)';
            g.shadowBlur = 12 * d;
            g.shadowOffsetY = 5 * d;
            g.fillStyle = '#fff';
            g.beginPath();
            trace(g, outline(9, 9, W + 6, H + 7, 71, 0.55));
            g.fill();
            g.restore();
            g.save();
            g.beginPath();
            trace(g, outline(12, 12, W, H, 70, 0.5));
            g.clip();
            const l = g.createLinearGradient(0, 0, 0, H + 24);
            l.addColorStop(0, '#ffe14a');
            l.addColorStop(1, '#ffb01a');
            g.fillStyle = l;
            g.fillRect(0, 0, W + 24, H + 24);
            paper(g, W + 24, H + 24);
            cover(g, PASTE, 0, 0, W + 24, H + 24, 0.7, 'hard-light', 0.7);
            g.restore();
          }}
        />
        <Line
          size={(H * 0.56) / 0.74}
          grow
          className="cr-abs"
          style={{ left: W * 0.06, top: H * 0.13, width: bw - W * 0.06 }}
        >
          {String(hits)}
        </Line>
        <Line
          size={(H * 0.36) / 0.74}
          className="cr-abs"
          style={{ left: bw + W * 0.04, top: H * 0.15, width: W * 0.9 - bw }}
        >
          {hits === 1 ? 'HIT' : 'HITS'}
        </Line>
        <span className="cr-abs" style={{ left: W * 0.06, top: H * 0.76 }}>
          <Fit
            say={[
              `${self ? 'on yourself' : `on ${seat.name}`}${report.run > 2 ? `, ${report.run} in a row` : ''}`,
              self ? 'on yourself' : `on ${seat.name}`,
            ]}
            w={W * 0.88}
            size={Math.max(15, Math.min(20, H * 0.13))}
          />
        </span>
      </div>
      <Floor w={w} h={h} say={say} />
    </button>
  );
}
