// What my scenes are pasted together from: letters that fit, a person on a strip of paper, a sheet, the line at the foot.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { bench, cx, Line, torn, type Side } from '../ui/kit';
import { Bake, paper, sheet, specks, trace, type G } from '../ui/paint';
import { cutFile, place, stamp } from '../ui/fighter';
import { Face } from '../ui/face';
import { Belt } from './belt';
import { placeIn, shout, stock, type Size, type Tone } from './bits';
import { KNOWN, type Words } from './say';
import { choose } from '../data/me';
import type { Lane } from '../data/facts';
import { DomMark } from '../ui/dom';
import { theDom } from './dom-say';
import { sound } from '../sound/sound';
import { press, useLive } from '../live';
import './moments.css';

export const vars = (o: Record<string, string | number | undefined>) => o as CSSProperties;

/* --------------------------------------------------------------- plain letters */

const wide = new Map<string, [number, number]>();
/** How wide a line of plain letters is per pixel of its size: at its narrowest (62) and as it is (100). */
function measure(text: string, weight: number): [number, number] {
  const key = weight + text,
    hit = wide.get(key);
  if (hit) return hit;
  const b = bench(document),
    s = document.createElement('span');
  s.textContent = text;
  s.style.cssText = `position:absolute;white-space:pre;left:0;top:0;font:${weight} 100px Arc`;
  b.append(s);
  const at = (k: number) => {
      s.style.fontStretch = k + '%';
      return s.getBoundingClientRect().width / 100;
    },
    r: [number, number] = [at(62), at(100)];
  b.remove();
  if (document.fonts.check(`${weight} 20px Arc`, text)) wide.set(key, r);
  return r;
}
/** One line that is never cut off: the first sentence that goes in, a little narrower if it must be; the last one also smaller. */
export function Fit({
  say,
  w,
  size,
  weight = 800,
  min = 80,
  className,
  style,
}: {
  say: string[];
  w: number;
  size: number;
  weight?: number;
  min?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const list = say.join('\n'),
    [n, again] = useState(0);
  useEffect(() => {
    let live = true;
    if (!document.fonts.check(`${weight} 20px Arc`, list))
      void document.fonts.load(`${weight} 20px Arc`, list).then(() => live && again((x) => x + 1));
    return () => {
      live = false;
    };
  }, [list, weight]);
  const f = useMemo(() => {
    const all = list.split('\n'),
      room = (w * 0.992) / size;
    let last = { t: all[0]!, k: 62, s: size };
    for (const t of all) {
      const [a, b] = measure(t, weight),
        k = b <= room ? 100 : a >= room ? 62 : 62 + ((room - a) / (b - a)) * 38;
      if (k >= min) return { t, k, s: size };
      last = { t, k, s: a > room ? (size * room) / a : size };
    }
    return last;
  }, [list, w, size, weight, min, n]);
  return (
    <span
      className={cx('cm-fit', className)}
      style={{ ...style, fontSize: f.s, fontStretch: f.k + '%', fontWeight: weight }}
    >
      {f.t}
    </span>
  );
}

/* ----------------------------------------------------------------- one person */

/** Is there a painting of this champion? Whoever was really played and has none yet hangs there as a photo: the face everybody knows from picking. */
export const painted = (champ: string) => !!place(champ, 'blue', 100, 100, [50, 50], 20);
export const Photo = ({
  champ,
  x,
  y,
  size,
  tilt = -3,
}: {
  champ: string /** the middle of it */;
  x: number;
  y: number;
  size: number;
  tilt?: number;
}) => (
  <span
    className="cm-photo"
    style={{ left: x - size / 2, top: y - size / 2, width: size, height: size, rotate: tilt + 'deg' }}
  >
    <Face champ={champ} size={size} now />
  </span>
);

/** Room round a strip for its shadow, and above it for the head that looks over the edge. */
const M = 12;
export interface PlateProps {
  champ: string;
  side?: Side;
  tone: Tone | 'ink';
  name: string;
  w: number;
  h: number /** the face stands at the right end */;
  flip?: boolean /** how far the head comes over the edge */;
  up?: number;
  face?: number;
  seed?: number;
  you?: boolean;
  belt?: string /** they have the title of this lane: the gold sign on the inner corner of the paper, over the name */;
  dom?: Lane;
  note?: string[];
  dim?: boolean;
  className?: string;
  style?: CSSProperties;
  label?: string;
  children?: ReactNode;
  most?: number /** one short word on the edge, where there is no room for a line under the name */;
  tag?: string;
}
/** Somebody on a torn strip of paper: the head looks over the upper edge, the name in poster letters beside it. */
export function Plate({
  champ,
  side,
  tone,
  name,
  w,
  h,
  flip,
  up = Math.min(22, h * 0.24),
  face,
  seed = 1,
  you,
  belt,
  dom,
  note,
  className,
  style,
  label,
  children,
  most,
  tag,
}: PlateProps) {
  const F = Math.min(face ?? h * 1.16, w * 0.34),
    W = w + M * 2,
    H = h + up + M * 2,
    s: Side = side ?? (flip ? 'red' : 'blue'),
    noted = !!note?.length && h >= 46,
    pad = Math.max(8, h * 0.14),
    // the star of a dominator stands on the upper edge of the paper. In a low row there is no air over it: there it stands inside, at the end, and the name gets that much less
    low = !!dom && h < 40,
    Z = low ? Math.round(Math.min(20, h * 0.74)) : Math.max(16, Math.min(24, h * 0.42)),
    all = w - F * 1.05 - 5 - pad - (low ? Z : 0),
    // the belt beside the name: in the smallest window a long name goes first, and the belt gets what is left
    B = belt ? Math.max(20, Math.min(w * 0.3, h * 1.15, (all - shout(name).length * 5) / 0.9)) : 0,
    end = B * 0.9 + (low ? Z - (B ? 3 : 1) : 0),
    x0 = flip ? pad + end : F * 1.05 + 5,
    room = w - F * 1.05 - 5 - pad - end,
    cap = Math.min(most ?? 40, h * (noted ? 0.36 : 0.46));
  return (
    <div className={cx('cm-plate', className)} style={{ ...style, width: w, height: h }}>
      <Bake
        w={W}
        h={H}
        need={[cutFile(champ)]}
        label={label}
        on={[champ, tone, s, seed, flip, F, up]}
        style={{ left: -M, top: -M - up }}
        draw={(g) => {
          g.translate(M, M + up);
          plate(g, { champ, tone, side: s, w, h, up, F, flip: !!flip, seed });
        }}
      />
      {!painted(champ) && (
        <Photo
          champ={champ}
          x={flip ? w - F * 0.5 : F * 0.5}
          y={h / 2 - up * 0.3}
          size={Math.min(F * 0.84, h * 0.92)}
          tilt={flip ? 3 : -3}
        />
      )}
      <div
        className={cx('cm-words', tone === 'ink' && 'cm-light')}
        style={{ left: x0, width: room, height: h }}
      >
        <Line size={cap / 0.74} min={50} max={112} style={{ textAlign: flip ? 'right' : 'left' }}>
          {shout(name)}
        </Line>
        {noted && (
          <Fit
            say={note!}
            w={room}
            size={Math.min(17, Math.max(14, h * 0.2))}
            weight={700}
            style={{ textAlign: flip ? 'right' : 'left' }}
          />
        )}
      </div>
      {belt && (
        <span className="cm-has" style={{ [flip ? 'left' : 'right']: 3, top: (h - B * 0.52) / 2, width: B }}>
          <Belt w={B} name={belt} label="has the belt" />
        </span>
      )}
      {dom && (
        <DomMark
          size={Z}
          rim
          className="cm-dom"
          label={theDom(dom)}
          style={{
            [flip ? 'left' : 'right']: low ? 4 + B : tag && !noted ? 16 + tag.length * 11 : 1,
            top: low ? (h - Z) / 2 : h * 0.1 - Z,
          }}
        />
      )}
      {tag && !noted && (
        <b className="cm-tag" style={{ [flip ? 'left' : 'right']: 4 }}>
          {tag}
        </b>
      )}
      {you && (
        <b className="cm-you" style={{ [flip ? 'right' : 'left']: Math.max(0, F * 0.06), bottom: -3 }}>
          YOU
        </b>
      )}
      {children}
    </div>
  );
}
/** The colours of the two corners, light enough for black letters. */
const BRIGHT: Record<Side, [number, string][]> = {
  blue: [
    [0, '#6cecff'],
    [0.5, '#2fc4ff'],
    [1, '#1fa2ff'],
  ],
  red: [
    [0, '#ffc93a'],
    [0.45, '#ff9a26'],
    [1, '#ff6420'],
  ],
};
function plate(
  g: G,
  {
    champ,
    tone,
    side,
    w,
    h,
    up,
    F,
    flip,
    seed,
  }: {
    champ: string;
    tone: Tone | 'ink';
    side: Side;
    w: number;
    h: number;
    up: number;
    F: number;
    flip: boolean;
    seed: number;
  },
) {
  const d = g.getTransform().a || 1,
    r = Math.min(0.5, h / 110 + 0.12),
    top = torn(0, 1, w, 1, seed * 3 + 1, r),
    low = torn(w, h - 1, 0, h - 1, seed * 3 + 2, r),
    at = flip ? w - F * 0.5 : F * 0.5;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)';
  g.shadowBlur = 8 * d;
  g.shadowOffsetY = 3 * d;
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, [
    ...torn(-1.5, -1.5, w + 1.5, -1.5, seed * 3 + 5, r),
    ...torn(w + 1.5, h + 1.5, -1.5, h + 1.5, seed * 3 + 6, r),
  ]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [...top, ...low]);
  g.clip();
  if (tone === 'ink') {
    g.fillStyle = '#191516';
    g.fillRect(-4, -4, w + 8, h + 8);
    paper(g, w, h, 0.3);
  } else if (tone === 'blue' || tone === 'red')
    sheet(g, tone, w, h, { x: at, y: h * 0.42, dots: null, fold: 0, wear: 0.18, n: 18, stops: BRIGHT[tone] });
  else stock(g, tone, w, h, at, h * 0.42, { dots: null, n: 18 });
  g.restore();
  // the head may look over the upper edge, the rest of the figure ends with the paper. Where the picture was cut, its white edge shows
  const f = placeIn(
    champ,
    side,
    [flip ? w - F * 1.12 : 0, -up, F * 1.12, h + up],
    [at, h * 0.4 - up * 0.32],
    (h + up) * 0.29,
  );
  if (!f) return;
  const x0 = flip ? w - F * 1.02 : F * 1.02,
    lean = (flip ? -1 : 1) * Math.min(5, h * 0.07),
    edge = (o: number, n: number): [number, number][] =>
      torn(x0 + lean + o, -up - 4, x0 - lean + o, h - 1, seed * 3 + n, r * 0.7),
    far = flip ? w - 2 : 2,
    s1 = flip ? 1 : -1;
  g.save();
  g.beginPath();
  trace(g, [...edge(0, 8), [far, h - 2], [far, -up - 4]]);
  g.clip();
  stamp(g, champ, f);
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [...edge(s1 * 2.4, 8), ...edge(0, 8).reverse()]);
  g.clip();
  const l = g.createLinearGradient(0, -up, 0, h);
  l.addColorStop(0, 'rgba(255,255,255,0)');
  l.addColorStop(up / (h + up), 'rgba(255,255,255,.0)');
  l.addColorStop(Math.min(1, up / (h + up) + 0.02), '#fff');
  l.addColorStop(1, '#fff');
  g.fillStyle = l;
  g.fillRect(0, -up, w, h + up);
  g.restore();
}

/* ------------------------------------------------------------------------ paper */

/** A sheet with a torn upper edge that runs over the whole width. The words on it are ordinary letters. */
export function Paper({
  x = 0,
  y,
  w,
  h,
  tone = 'paper',
  seed = 3,
  foot,
  className,
  style,
  children,
}: {
  x?: number;
  y: number;
  w: number;
  h: number;
  tone?: Tone | 'ink';
  seed?: number /** torn below too */;
  foot?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <div
      className={cx('cm-paper', tone === 'ink' && 'cm-light', className)}
      style={{ ...style, left: x, top: y, width: w, height: h }}
    >
      <Bake
        w={w + 24}
        h={h + 24}
        on={[tone, seed, foot]}
        style={{ left: -12, top: -12 }}
        draw={(g) => {
          const d = g.getTransform().a || 1,
            up = (o: number, s: number) => torn(4, 12 + o, w + 20, 12 + o, seed * 5 + s, 0.45),
            dn = (o: number, s: number): [number, number][] =>
              foot
                ? torn(w + 20, h + 12 + o, 4, h + 12 + o, seed * 5 + s, 0.45)
                : [
                    [w + 20, h + 24],
                    [4, h + 24],
                  ];
          g.save();
          g.shadowColor = 'rgba(0,0,0,.5)';
          g.shadowBlur = 9 * d;
          g.shadowOffsetY = 2 * d;
          g.fillStyle = tone === 'ink' ? '#3b3233' : '#fff';
          g.beginPath();
          trace(g, [...up(-3, 1), ...dn(3, 2)]);
          g.fill();
          g.restore();
          g.save();
          g.beginPath();
          trace(g, [...up(0, 3), ...dn(0, 4)]);
          g.clip();
          if (tone === 'ink') {
            g.fillStyle = '#0f0c0d';
            g.fillRect(0, 0, w + 24, h + 24);
            specks(g, w + 24, h + 24, 0.08);
          } else if (tone === 'blue' || tone === 'red')
            sheet(g, tone, w + 24, h + 24, { dots: null, fold: 0, wear: 0.2, n: 24 });
          else stock(g, tone, w + 24, h + 24, w * 0.75, h * 0.4, { dots: null, n: 24 });
          g.restore();
        }}
      />
      {children}
    </div>
  );
}
export const FLOOR = (h: number) => Math.round(Math.max(50, Math.min(70, h * 0.105)));
/** The line at the foot of a scene: ink, gold letters, and what it means under it. `who`: somebody we do not know pressed this
 *  person. If that is them, one more press is enough, and from then on the window speaks to them. */
export function Floor({
  w,
  h,
  say,
  who,
  act,
}: {
  w: number;
  h: number;
  say: Words;
  who?: string | null /** something to do right here */;
  act?: { label: string; press: () => void; busy?: boolean /** "these lanes are right" */; right?: boolean };
}) {
  const f = FLOOR(h),
    a = Math.min(22, Math.max(18, f * 0.33)),
    b = Math.min(17, Math.max(15, f * 0.27)),
    does: typeof act | null =
      act ??
      (!KNOWN && who
        ? {
            label: 'That is me',
            press: () => {
              sound.unlock();
              choose(who);
            },
            busy: false,
          }
        : null),
    B = does ? Math.round(does.label.length * 8.6 + 30) : 0,
    room = w - 28 - (B ? B + 10 : 0);
  return (
    <Paper y={h - f} w={w} h={f} tone="ink" seed={15} className="cm-floor">
      <div className="cm-lines" aria-live="polite" style={B ? { right: B + 22 } : undefined}>
        <Fit say={say.big} w={room} size={a} className="cm-gold" />
        <Fit say={say.small} w={room} size={b} weight={600} />
      </div>
      {does && (
        <button
          type="button"
          className="cm-that"
          data-right={does.right || undefined}
          style={{ width: B }}
          disabled={does.busy}
          onClick={does.press}
        >
          {does.label}
        </button>
      )}
    </Paper>
  );
}
/** What only a host sees, and only when ten are in: one press draws the teams for everybody. `null` for everybody else. */
export function useDraw() {
  const l = useLive(),
    roll = l?.admin ? l.roll : null,
    [busy, set] = useState(false),
    [wrong, fail] = useState<string | null>(null);
  return roll
    ? {
        busy,
        wrong,
        go: () => {
          if (busy) return;
          sound.unlock();
          set(true);
          fail(null);
          void press(roll).then((x) => {
            fail(x);
            if (x) set(false);
            else window.setTimeout(() => set(false), 6000);
          });
        },
      }
    : null;
}
export const CALL = (h: number) => Math.round(Math.max(78, Math.min(126, h * 0.185)));
/** The host's button. It is as wide as the window and the only gold thing on it. */
export function Call({
  w,
  h,
  draw: { busy, wrong, go },
}: Size & { draw: NonNullable<ReturnType<typeof useDraw>> }) {
  const H = CALL(h);
  return (
    <button type="button" className="cm-call slam" style={{ height: H }} disabled={busy} onClick={go}>
      <Paper y={0} w={w} h={H} tone="gold" seed={71}>
        <span className="cm-shine">
          <i />
        </span>
        <div className="cm-lines">
          <Line size={(H * 0.42) / 0.74} min={50} max={115} style={{ textAlign: 'center' }}>
            {busy ? 'ONE MOMENT' : 'DRAW THE TEAMS'}
          </Line>
          <Fit
            say={
              wrong
                ? [wrong]
                : busy
                  ? ['The teams are on their way.']
                  : ['One press, and everybody sees the draw.']
            }
            w={w - 28}
            size={Math.max(16, Math.min(20, H * 0.18))}
            weight={700}
          />
        </div>
      </Paper>
    </button>
  );
}
/** The brick wall behind everything, dark enough for what is pasted on it. */
export { Wall } from './bits';
