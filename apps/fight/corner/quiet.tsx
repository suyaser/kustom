// Nobody is here. The holder hangs on the wall in gold with the belt, and under it what happened the last time everybody
// played. A press on the poster pulls another champion they really played over it. It never changes by itself: somebody may be
// busy next to it.
import { memo, useEffect, useRef } from 'react';
import { day, holder, nights, signed } from '../data/facts';
import { MINE as WHO } from '../data/me';
import { Bake, folds, trace } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { Strip } from '../ui/faceoff';
import { cx, Line, torn } from '../ui/kit';
import { calm, shout, stock, useMoment, viewOf, type Size } from './bits';
import { Belt } from './belt';
import { Fit, Floor, FLOOR, painted as drawn, Paper, Photo } from './pieces';
import { asOne, MINE, usePile, type Up } from '../pages/tonight-quiet';

/** One gold print with its label, all of it one sheet. From the second on it comes down over the one before. */
const Print = memo(function Print({
  up: { look, no, wait },
  w,
  h,
  lies,
  painted,
}: Size & { up: Up; lies: (no: number) => void; painted: () => void }) {
  const champ = look.champ.key,
    at: [number, number] = [w * 0.33, h * 0.36],
    r = Math.min(w * 0.2, h * 0.215),
    ref = useRef<HTMLDivElement>(null),
    said = asOne(look);
  useEffect(() => {
    if (no) painted();
  }, []);
  useEffect(() => {
    if (!no || wait) return;
    const v = viewOf(ref.current),
      still = calm(ref.current);
    const t = v.setTimeout(() => lies(no), still ? 0 : 1200);
    return () => v.clearTimeout(t);
  }, [wait]);
  return (
    <div
      ref={ref}
      className={cx('fill', no > 0 && (wait ? 'cr-q-wait' : 'cr-q-sheet'))}
      aria-hidden={wait || undefined}
      onAnimationEnd={(e) => {
        if (e.animationName === 'cr-q-pull') lies(no);
      }}
    >
      <Bake
        w={w}
        h={h + 16}
        need={[cutFile(champ)]}
        on={[]}
        className={no ? undefined : 'cr-cut'}
        label={`${holder.name} as ${look.champ.name}`}
        draw={(g) => {
          if (no) {
            g.fillStyle = '#fffdf6';
            g.beginPath();
            trace(g, [[-5, -5], [w + 5, -5], ...torn(w + 5, h + 8, -5, h + 8, 40 + (no % 9), 0.5)]);
            g.fill();
          }
          g.save();
          g.beginPath();
          g.rect(0, 0, w, h);
          g.clip();
          stock(g, 'gold', w, h, at[0], at[1], { n: 30, step: Math.max(8, w / 46), dots: [0.45, 1.3] });
          folds(g, w, h, 0.4);
          const p = place(champ, 'red', w, h, at, r, h);
          if (p) stamp(g, champ, p);
          g.restore();
        }}
      />
      {!drawn(champ) && <Photo champ={champ} x={at[0]} y={at[1]} size={r * 2.1} />}
      {said && <p className="cr-q-tag cm-q-tag">{said}</p>}
    </div>
  );
});

const last = nights[nights.length - 1],
  mine = last && WHO ? (last.scores.find((s) => s.player === WHO) ?? null) : null;
const result = (won: number, lost: number) =>
  lost ? (won ? `${won} won, ${lost} lost` : `${lost} lost`) : `${won} won`;
/** The last evening on one sheet: every round in the colour that won it, who was the best, and how it went for you. */
function Last({ y, w, h }: Size & { y: number }) {
  if (!last) return null;
  const list = last.rounds,
    blue = list.filter((r) => r.winner === 'blue').length,
    red = list.length - blue,
    room = w - 28,
    k = Math.max(5, list.length),
    gap = Math.min(6, 60 / k),
    cw = (room - gap * (k - 1)) / k,
    t = Math.max(17, Math.min(26, h * 0.13)),
    ch = Math.max(24, Math.min(52, h * 0.24)),
    s = Math.max(15, Math.min(19, h * 0.095));
  const best = last.star
    ? [
        `Best of the evening: ${last.star.name}, ${signed(last.star.gained)} rating.`,
        `Best: ${last.star.name}, ${signed(last.star.gained)}.`,
      ]
    : last.tied.length
      ? [
          `Best of the evening: ${last.tied.map((x) => x.name).join(' and ')}.`,
          `Best: ${last.tied.map((x) => x.name).join(', ')}.`,
        ]
      : [];
  return (
    <Paper y={y} w={w} h={h} seed={33} style={{ zIndex: 5 }}>
      <div className="cm-lines" style={{ gap: h * 0.045 }}>
        <Line
          size={t / 0.74}
          min={64}
          max={105}
        >{`LAST TIME: ${day(last.date, h > 150 ? 'full' : 'plain').toUpperCase()}`}</Line>
        <div
          className="cm-rounds"
          role="img"
          aria-label={`${list.length} rounds. Blue won ${blue}, red won ${red}.`}
          style={{ gap, height: ch }}
        >
          {list.map((r) => (
            <i key={r.no} className={r.winner} style={{ width: cw }}>
              <b>{r.inNight}</b>
            </i>
          ))}
        </div>
        <Fit
          say={[
            `${list.length} ${list.length === 1 ? 'round' : 'rounds'}: blue won ${blue}, red won ${red}.`,
          ]}
          w={room}
          size={s}
          weight={700}
        />
        {best.length > 0 && <Fit say={best} w={room} size={s} weight={600} />}
        {WHO && (
          <Fit
            say={
              mine
                ? [
                    `You: ${result(mine.won, mine.lost)}, ${signed(mine.gained)} rating.`,
                    `You: ${result(mine.won, mine.lost)}.`,
                  ]
                : ['You were not there.']
            }
            w={room}
            size={s}
            weight={600}
          />
        )}
      </div>
    </Paper>
  );
}
export function Quiet({ w, h: H }: Size) {
  useMoment();
  const root = useRef<HTMLButtonElement>(null),
    belt = useRef<HTMLDivElement>(null),
    f = FLOOR(H),
    S = Math.round(Math.max(134, Math.min(260, H * 0.335))),
    h = H - f - S + 10,
    B = Math.min(w * 0.62, h * 0.86),
    { all, pile, top, pull, lies, painted } = usePile('kustom-look-window', 500, true, () =>
      viewOf(root.current),
    );
  // the belt gives a little when the print lands under it
  useEffect(() => {
    if (!top.no || calm(root.current)) return;
    const a = belt.current?.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-3.5%) rotate(-.9deg)' },
        { transform: 'translateY(1.5%) rotate(.4deg)' },
        { transform: 'none' },
      ],
      { duration: 300, delay: 280, easing: 'ease-out' },
    );
    return () => a?.cancel();
  }, [top.no]);
  return (
    <div className="cr-scene cm-scene">
      <button
        ref={root}
        type="button"
        className="cm-poster"
        style={{ height: h }}
        onClick={() => void pull(true)}
        aria-label={`${MINE ? 'You have the belt.' : `${holder.name} has the belt.`} ${asOne(top.look)}${all.length > 1 ? ' Press for another champion.' : ''}`}
      >
        {pile.map((u) => (
          <Print key={u.no} up={u} w={w} h={h} lies={lies} painted={painted} />
        ))}
        <div ref={belt} className="fill">
          <div
            className="cr-abs slam cr-d1"
            style={{ left: w - B - w * 0.015, bottom: h * 0.2, rotate: '-4deg' }}
          >
            <Belt
              w={B}
              shot={devicePixelRatio > 1.2 ? 'front' : 'small'}
              name={holder.name}
              label="The belt"
            />
          </div>
        </div>
        <Strip
          side="red"
          tone="ink"
          name={shout(holder.name)}
          x={12}
          y={h * 0.79}
          w={w - 24}
          h={h * 0.185}
          seed={63}
          tilt={-1.4}
          className="slam cr-d2 cr-goldname"
        />
      </button>
      <Last y={h - 4} w={w} h={S} />
      <Floor
        w={w}
        h={H}
        say={
          MINE
            ? { big: ['You have the belt.'], small: ['Lose a round and your lane opponent takes it.'] }
            : {
                big: [`${holder.name} has the belt.`],
                small: [
                  `Win a round against ${holder.name} in lane and it is yours.`,
                  'Win a round against them in lane and it is yours.',
                ],
              }
        }
      />
    </div>
  );
}
