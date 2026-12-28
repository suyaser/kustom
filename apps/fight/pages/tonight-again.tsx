// One more? Ten people behind a big torn sheet. Whoever is not back in the lobby is only a black paper shape.
import { useMemo, useRef } from 'react';
import { cx } from '../ui/kit';
import { Bake, dots, folds, paper, specks } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { seats, useNight, type Seat } from '../night';
import { META } from '../ui/meta';
import {
  bust,
  Carved,
  Cut,
  cutout,
  scrap,
  setLine,
  shrinkTo,
  sun,
  useFont,
  useReady,
  within,
} from './tonight-press';
import { WEAR } from './tonight-tex';
import { Burst, css, useKnock, type Box } from './tonight-kit';

const WIDE: [number, number, number][] = [
  [0.07, 0.25, 0.076],
  [0.24, 0.225, 0.078],
  [0.41, 0.24, 0.078],
  [0.585, 0.215, 0.094],
  [0.755, 0.235, 0.078],
  [0.93, 0.25, 0.074],
  [0.155, 0.445, 0.094],
  [0.385, 0.465, 0.09],
  [0.615, 0.45, 0.088],
  [0.835, 0.45, 0.086],
];
const TALL: [number, number, number][] = [
  [0.17, 0.095, 0.05],
  [0.5, 0.085, 0.05],
  [0.83, 0.1, 0.05],
  [0.33, 0.215, 0.052],
  [0.68, 0.22, 0.052],
  [0.15, 0.335, 0.054],
  [0.5, 0.345, 0.054],
  [0.85, 0.335, 0.054],
  [0.32, 0.47, 0.056],
  [0.7, 0.47, 0.056],
];
/** Whoever has the tallest hat or horns stands in the front row, where there is room above. In the back row the widest go outside. */
const OUT = [3, 2, 4, 1, 5, 0];
function line() {
  const up = (s: Seat) => {
      const m = META[s.champ];
      return m ? m.face[1] / m.face[2] : 0;
    },
    wide = (s: Seat) => {
      const m = META[s.champ];
      return m ? m.w / m.face[2] : 0;
    },
    all = [...seats].sort((a, b) => up(b) - up(a)),
    front = all.slice(0, 4),
    back: Seat[] = [];
  all
    .slice(4)
    .sort((a, b) => wide(a) - wide(b))
    .forEach((s, i) => {
      back[OUT[i]!] = s;
    });
  return [...back, ...front];
}
/** The hole they leave: their shape in black paper with a thin light edge, and their name, so that everybody knows whom to call. */
function Missing({
  champ,
  side,
  w,
  h,
  at,
  r,
  floor,
  crop,
  name,
}: {
  champ: string;
  side: 'blue' | 'red';
  w: number;
  h: number;
  at: [number, number];
  r: number;
  floor: number;
  crop: [number, number][];
  name: string;
}) {
  const f = useFont(name.toUpperCase()),
    nw = r * 2.9;
  return (
    <Bake
      label={`${name} is not back yet`}
      w={w}
      h={h}
      need={[cutFile(champ)]}
      on={[f, at[0], at[1], r]}
      draw={(g) => {
        const p = within(champ, side, w, h, at, r, floor, crop);
        if (!p) return;
        cutout(g, champ, p, { crop, ink: '#fff3cf', lift: 10 });
        const q = shrinkTo(crop, r * 0.07);
        cutout(
          g,
          champ,
          { ...p, x: p.x + p.w * 0.004, y: p.y + p.h * 0.008, w: p.w * 0.992, h: p.h },
          { crop: q, ink: '#0d0b0c', lift: 0 },
        );
        g.save();
        g.translate(at[0], at[1] + r * 0.25);
        g.rotate(-0.045);
        g.fillStyle = '#ffc629';
        setLine(g, name.toUpperCase(), -nw / 2, -r * 0.3, nw, r * 0.52);
        g.font = `800 ${Math.max(15, r * 0.27)}px Arc`;
        g.textAlign = 'center';
        g.fillStyle = '#fffdf6';
        g.fillText('not back yet', 0, r * 0.62);
        g.restore();
      }}
    />
  );
}
export function Again({ w, h, tall, onCorner }: Box & { onCorner?: () => void }) {
  const n = useNight(),
    first = useRef(n.back.length).current,
    c = n.back.length,
    late = c > first,
    men = useMemo(() => line().filter(Boolean).slice(0, 10), [seats]),
    ok = useReady([...men.map((s) => cutFile(s.champ)), WEAR]),
    font = useFont('ONE MORE?0123456789');
  const top = h * (tall ? 0.555 : 0.56),
    knock = useKnock<HTMLDivElement>([c], late ? 170 : 420, late ? 0.7 : 1.3, ok && font),
    last = n.back[c - 1];
  const wave = (x: number) => top + h * 0.035 + Math.sin((x / w) * 5 + 0.6) * h * 0.008,
    bot = tall ? h * 0.8 : h * 0.865;
  if (!ok || !font) return <div className="tn-fill" style={{ background: '#ffc629' }} />;
  return (
    <div ref={knock} className="tn-fill tn-again">
      <Bake
        className="tn-under"
        w={w}
        h={h}
        on={[]}
        draw={(g) => {
          const l = g.createLinearGradient(0, 0, 0, h);
          l.addColorStop(0, '#ffdf3a');
          l.addColorStop(0.6, '#ffc21a');
          l.addColorStop(1, '#ff9d12');
          g.fillStyle = l;
          g.fillRect(0, 0, w, h);
          sun(g, w / 2, h * 0.62, w, 34, 'rgba(255,120,16,.55)');
          dots(g, 0, 0, w, h * 0.7, Math.max(8, w / 120), '#e4002e', 0.15, 1.5);
          paper(g, w, h);
          specks(g, w, h, 0.3);
          folds(g, w, h, 0.4);
        }}
      />
      {men.map((s, i) => {
        const [x, y, r] = (tall ? TALL : WIDE)[i]!,
          at: [number, number] = [w * x, h * y],
          R = h * r,
          here = n.back.includes(s.id),
          now = late && s.id === last,
          crop = bust(at, R, i + 11, tall ? 1.95 : 2.2, 2.4, 3.6),
          base = { champ: s.champ, side: s.side, w, h, at, r: R, floor: h * 0.75, crop } as const;
        return (
          <div key={s.id} className="tn-fill" style={{ zIndex: tall ? Math.floor(y * 12) : i < 6 ? 1 : 2 }}>
            <div className="tn-fill tn-rise" style={css({ '--d': i * 0.035 + 's' })}>
              <Missing {...base} name={s.name} />
            </div>
            {here && (
              <div
                className={cx('tn-fill', now ? 'tn-back' : !late && 'tn-rise')}
                style={css({ '--d': i * 0.035 + 's' })}
              >
                <Cut {...base} label={`${s.name} is back`} />
              </div>
            )}
            {now && <Burst x={at[0]} y={at[1] + R} seed={i} d={0.15} n={14} far={w * 0.12} />}
          </div>
        );
      })}
      <div className="tn-fill tn-banner" style={css({ zIndex: 6, '--d': '.12s' })}>
        <Bake
          w={w + 60}
          h={h - top + 60}
          style={{ left: -30, top: top - 20 }}
          on={[]}
          draw={(g) => scrap(g, w + 60, h - top + 90, { seed: 23, m: 14, rough: 1.15, fibre: 7, lift: 20 })}
        />
        <Carved
          text="ONE MORE?"
          w={w * 0.965}
          h={h}
          top={wave}
          bottom={() => bot}
          on={[w, h]}
          className="tn-again-name"
        />
      </div>
      <div className="tn-again-foot" style={{ zIndex: 7, top: bot, height: h - bot }}>
        <p>
          <b>
            {c} of {seats.length}
          </b>{' '}
          are back
        </p>
        <button className="btn tn-btn" onClick={onCorner}>
          Open the window
        </button>
      </div>
    </div>
  );
}
