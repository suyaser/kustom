// The sign of a dominator, the best of a lane: a printed gold burst. Small there is a star in it, bigger the lane. One sign for the whole site
// and the window, like the belt has its own. Plain svg, so it can stand anywhere: on a poster, on a name, in a list.
import type { CSSProperties } from 'react';
import { cx } from './kit';
import type { Lane } from '../data/facts';
import './dom.css';
/** "Mid dominator" */
export const titleOf = (lane: Lane): string => `${lane} dominator`;
/** "mid", but ADC stays ADC. For the middle of a sentence. */
export const small = (lane: Lane): string => (lane === 'ADC' ? 'ADC' : lane.toLowerCase());
export const SHORT: Record<Lane, string> = {
  Top: 'TOP',
  Jungle: 'JGL',
  Mid: 'MID',
  ADC: 'ADC',
  Support: 'SUP',
};
const ring = (n: number, R: number, r: number, spin = 0) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = spin + (i / (n * 2)) * 6.28319 - 1.5708,
      q = i % 2 ? r : R;
    return `${(50 + Math.cos(a) * q).toFixed(2)},${(50 + Math.sin(a) * q).toFixed(2)}`;
  }).join(' ');
const RIM = ring(14, 56, 46),
  BURST = ring(14, 49, 39.5),
  INNER = ring(14, 43.5, 35),
  STAR = ring(5, 27, 11.6);
/** `size` in px. `lane`: the lane stands in it, readable from about 34 px on; without it a star. `rim`: white paper around it, for a sign that is pasted on gold. `label`: said aloud, else it is decoration next to words that say it. */
export function DomMark({
  size,
  lane,
  rim,
  label,
  className,
  style,
}: {
  size: number;
  lane?: Lane;
  rim?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      className={cx('dom-mark', className)}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
    >
      {rim && <polygon points={RIM} fill="#fffdf6" />}
      <polygon points={BURST} fill="#0d0b0c" />
      <polygon points={INNER} fill="#ffc629" />
      {lane ? (
        <text x="50" y="62.5" textAnchor="middle" textLength="54" lengthAdjust="spacingAndGlyphs">
          {SHORT[lane]}
        </text>
      ) : (
        <polygon points={STAR} fill="#0d0b0c" />
      )}
    </svg>
  );
}
