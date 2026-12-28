// The draw. The five who could be your opponent stand in line on top. With every lane one of them is ripped out and lands
// on the card under them, face to face with whom they play. Then two are left. The last one is yours, and the card is full.
import { useEffect, useRef, useState } from 'react';
import { HOLDER, lanePair, LOOSE, ME, RIVAL, theirs, type Seat } from '../night';
import type { Lane } from '../data/facts';
import { cx, Line, torn } from '../ui/kit';
import { Bake, sheet, trace, type G } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { calm, shout, useHear, useMoment, viewOf, type Size } from './bits';
import { cue, once, opensLane } from '../sound/evening';
import { tick } from '../sound/hands';
import { Card, plan, UNDER } from './card';
import { Paper } from './pieces';
import { IN, stood, type Words } from './say';

const FLICK = [90, 90, 95, 105, 120, 145, 180, 225, 290, 380, 480];
/** The teams come up right after the draw: then the card already hangs, and nothing is slammed on a second time. */
let doneAt = -1e9;
export const justDrawn = () => performance.now() - doneAt < 9000;

export function Draw({ w, h }: Size) {
  const n = useMoment(),
    ref = useRef<HTMLDivElement>(null),
    begun = useRef(n.drawn.length),
    others = n.drawn.filter((l) => l !== ME.lane),
    end = n.drawn.includes(ME.lane),
    out = end ? UNDER : others.slice(0, 3),
    men = theirs.filter((s) => !out.includes(s.lane)),
    final = others.length >= 4 && !end,
    last: Lane | null =
      !end && others.length > begun.current && others.length <= 3 ? others[others.length - 1]! : null;
  // the last two: a light jumps from one to the other, slower and slower, and hangs on the wrong one
  const [flick, setFlick] = useState(0);
  useEffect(() => {
    if (!final || calm(ref.current)) return;
    const v = viewOf(ref.current);
    let t = 0;
    const ids = FLICK.map((d, i) => {
      t += d;
      return v.setTimeout(() => {
        setFlick(i + 1);
        tick(FLICK.length - i);
      }, t);
    });
    return () => ids.forEach((x) => v.clearTimeout(x));
  }, [final]);
  useHear(n.drawn.length, () => {
    if (n.drawn.length > begun.current && !end) opensLane(n.drawn.length).forEach(cue);
  });
  useHear(end, () => {
    if (!end) return;
    doneAt = performance.now();
    if (begun.current >= 5) return;
    once('set', 'set');
  });
  const p = plan(h, w),
    wrong = theirs.find((s) => s.lane === others[3]) ?? null,
    lit = final && wrong ? (flick % 2 ? wrong : RIVAL) : null,
    pair = last ? lanePair(last) : null;
  const say: Words | undefined = end
    ? undefined
    : final && wrong
      ? {
          big: [`${RIVAL.name} or ${wrong.name}?`],
          small: [IN ? 'One of them is your opponent.' : `One of them plays against ${ME.name}.`],
        }
      : pair
        ? {
            big: [
              `${last}: ${pair.blue.name} against ${pair.red.name}.`,
              `${pair.blue.name} against ${pair.red.name}.`,
            ],
            small: stood(pair.blue, pair.red).big,
          }
        : {
            big: ['The draw: who plays against whom.'],
            small: [IN ? 'Lane by lane. Yours comes last.' : `Lane by lane. ${ME.name} comes last.`],
          };
  return (
    <div ref={ref} className={cx('cr-scene cm-scene', end && begun.current < 5 && 'cm-jolt')}>
      <Card
        w={w}
        h={h}
        shown={out}
        fresh={last ? [last] : end && begun.current < 5 && others[3] ? [others[3]] : []}
        enter={end && begun.current < 5}
        say={say}
        top={
          end ? undefined : (
            <div className="cm-top" style={{ height: p.top }}>
              <div className={cx('fill', !begun.current && 'cr-from-top')}>
                <LineUp key={men.length} men={men} w={w} h={p.top} fresh={men.length < 5} />
                {lit && <Shade men={men} lit={lit} w={w} h={p.top} />}
                <Names men={men} w={w} h={p.top} />
              </div>
              <Paper
                y={-14}
                w={w}
                h={Math.max(34, p.top * 0.13) + 14}
                tone="gold"
                seed={19}
                foot
                className={begun.current ? undefined : 'slam cr-d3'}
              >
                <Line
                  size={Math.max(19, p.top * 0.07) / 0.74}
                  min={50}
                  max={115}
                  className="cm-head"
                  style={{
                    left: 14,
                    right: 14,
                    top: 14 + Math.max(34, p.top * 0.13) * 0.26,
                    textAlign: 'center',
                  }}
                >
                  {IN ? 'ONE OF THEM IS YOURS' : `WHO PLAYS ${shout(LOOSE ? ME.name : HOLDER.name)}?`}
                </Line>
              </Paper>
            </div>
          )
        }
      />
    </div>
  );
}

/** Everybody who is still possible, side by side, torn apart. One drawing, made again whenever one of them is gone. */
function lineUp(g: G, men: Seat[], w: number, H: number) {
  const k = men.length,
    W = w / k,
    r = Math.min(W * 0.42, H * 0.19),
    y = H * 0.44,
    d = g.getTransform().a || 1;
  men.forEach((s, i) => {
    const x = i * W,
      lean = Math.min(16, W * 0.1),
      up: [number, number][] = i
        ? torn(x + lean, -10, x - lean, H + 10, 60 + i * 7 + k, 0.55)
        : [
            [-20, -10],
            [-20, H + 10],
          ];
    if (i) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,.55)';
      g.shadowBlur = 9 * d;
      g.shadowOffsetX = -3 * d;
      g.fillStyle = '#fff';
      g.beginPath();
      trace(g, [
        ...torn(x + lean - 5, -10, x - lean - 5, H + 10, 61 + i * 7 + k, 0.65),
        [w + 20, H + 10],
        [w + 20, -10],
      ]);
      g.fill();
      g.restore();
    }
    g.save();
    g.beginPath();
    trace(g, [...up, [w + 20, H + 10], [w + 20, -10]]);
    g.clip();
    g.translate(x, 0);
    sheet(g, s.side, W + 30, H, {
      x: W / 2,
      y,
      step: Math.max(6, w / 70),
      fold: 0,
      wear: 0.24,
      dots: [0.55, 1.5],
      n: 22,
    });
    const f = place(s.champ, i % 2 && k < 3 ? 'red' : 'blue', W + 12, H, [W * 0.5, y], r, H);
    if (f) stamp(g, s.champ, f);
    g.restore();
  });
}
const LineUp = ({ men, w, h, fresh }: Size & { men: Seat[]; fresh: boolean }) => (
  <Bake
    className={cx('fill', fresh && 'cr-cut')}
    w={w}
    h={h}
    need={men.map((s) => cutFile(s.champ))}
    on={[men.map((s) => s.id).join()]}
    draw={(g) => lineUp(g, men, w, h)}
    label={`Still possible: ${men.map((s) => s.name).join(', ')}`}
  />
);
/** Their names: along the side while five stand close together, below when there is room. */
function Names({ men, w, h }: Size & { men: Seat[] }) {
  const W = w / men.length,
    tight = W < 118,
    L = Math.min(h * 0.6, 230),
    T = Math.max(19, Math.min(26, W * 0.3));
  return (
    <>
      {men.map((s, i) =>
        tight ? (
          <i key={s.id} className="cm-spine" style={{ left: i * W + (i ? 6 : 4) + T, width: L, height: T }}>
            <Line
              size={(T * 0.62) / 0.74}
              min={50}
              max={105}
              style={{ position: 'absolute', left: 7, right: 7, top: T * 0.21 }}
            >
              {shout(s.name)}
            </Line>
          </i>
        ) : (
          <i
            key={s.id}
            className="cm-under"
            style={{ left: i * W + 10, width: W - 20, bottom: 12, height: Math.min(40, W * 0.22) }}
          >
            <Line
              size={(Math.min(40, W * 0.22) * 0.6) / 0.74}
              min={50}
              max={105}
              style={{
                position: 'absolute',
                left: 8,
                right: 8,
                top: Math.min(40, W * 0.22) * 0.21,
                textAlign: 'center',
              }}
            >
              {shout(s.name)}
            </Line>
          </i>
        ),
      )}
    </>
  );
}
/** Whoever is not lit stands in the dark. */
function Shade({ men, lit, w, h }: Size & { men: Seat[]; lit: Seat }) {
  return (
    <>
      {men.map((s, i) => (
        <Bake
          key={s.id}
          w={w / men.length + 20}
          h={h}
          on={[]}
          style={{ left: (i * w) / men.length - 10, opacity: s.id === lit.id ? 0 : 0.8 }}
          draw={(g, W, H) => {
            const lean = Math.min(16, W * 0.1),
              l: [number, number][] = i
                ? torn(10 + lean, -10, 10 - lean, H, 67 + men.length, 0.55)
                : [
                    [-10, -10],
                    [-10, H],
                  ],
              q: [number, number][] =
                i < men.length - 1
                  ? torn(W - 10 - lean, H, W - 10 + lean, -10, 67 + men.length, 0.4)
                  : [
                      [W + 5, H],
                      [W + 5, -10],
                    ];
            g.fillStyle = '#0a0709';
            g.beginPath();
            trace(g, [...l, ...q]);
            g.fill();
          }}
        />
      ))}
    </>
  );
}

/** The white star of an impact, for a blink. */
export const Star = ({ w, at }: { w: number; at: number }) => (
  <Bake
    className="cr-star"
    w={w * 0.7}
    h={w * 0.7}
    on={[]}
    style={{ left: w * 0.15, top: at - w * 0.35 }}
    draw={(g, W) => {
      const n = 17,
        pts: [number, number][] = [];
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * 6.28319,
          q = i % 2 ? 0.2 + ((i * 7) % 5) * 0.012 : 0.34 + ((i * 13) % 7) * 0.024;
        pts.push([W / 2 + Math.cos(a) * W * q, W / 2 + Math.sin(a) * W * q]);
      }
      g.beginPath();
      trace(g, pts);
      g.fillStyle = '#ffd21a';
      g.fill();
      g.beginPath();
      trace(
        g,
        pts.map(([x, y]) => [W / 2 + (x - W / 2) * 0.8, W / 2 + (y - W / 2) * 0.8]),
      );
      g.fillStyle = '#fff';
      g.fill();
    }}
  />
);
