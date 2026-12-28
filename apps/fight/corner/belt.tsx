// The belt. Until its pictures are there: a plain gold plate on leather, drawn here.
import { useEffect, useState, type CSSProperties } from 'react';
import { cx } from '../ui/kit';
import { Bake, picture, ready, type G } from '../ui/paint';
import { belt } from '../ui/title';

export type Shot = 'small' | 'front' | 'hero';
export const SHOT: Record<Shot, string> = {
  small: 'art/belt/small.webp',
  front: 'art/belt/front.webp',
  hero: 'art/belt/hero.webp',
};
/** The picture, `null` while it loads, `false` when there is none. */
export function usePicture(path: string): HTMLImageElement | null | false {
  const [got, set] = useState<HTMLImageElement | null | false>(() => ready(path) ?? null);
  useEffect(() => {
    let live = true;
    picture(path).then(
      (i: HTMLImageElement) => live && set(i),
      () => live && set(false),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return got;
}
/** Width in, height follows from the picture. `x` and `y` of nothing: place it with style. */
export function Belt({
  w,
  shot = 'small',
  className,
  style,
  label,
  name,
}: {
  w: number;
  shot?: Shot;
  className?: string;
  style?: CSSProperties;
  label?: string;
  name?: string;
}) {
  const got = usePicture(SHOT[shot]),
    h = got ? (w * got.height) / got.width : w * 0.5;
  return (
    <Bake
      className={cx('cr-belt', className)}
      label={label}
      w={w}
      h={h}
      need={got ? [SHOT[shot]] : []}
      on={[!!got, shot, name]}
      style={{ position: 'relative', ...style }}
      draw={(g) => {
        if (got) belt(g, 0, 0, w, name, shot === 'hero' ? 'front' : shot);
        else plain(g, w, h);
      }}
    />
  );
}
function plain(g: G, w: number, h: number) {
  const gold = (x0: number, y0: number, x1: number, y1: number) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    (
      [
        [0, '#fff3b0'],
        [0.18, '#f7c93a'],
        [0.42, '#a86a08'],
        [0.55, '#ffe27a'],
        [0.75, '#c98a12'],
        [1, '#6b3f04'],
      ] as const
    ).forEach(([a, c]) => l.addColorStop(a, c));
    return l;
  };
  g.fillStyle = '#17100d';
  g.beginPath();
  g.moveTo(0, h * 0.36);
  g.quadraticCurveTo(w / 2, h * 0.24, w, h * 0.36);
  g.lineTo(w, h * 0.68);
  g.quadraticCurveTo(w / 2, h * 0.8, 0, h * 0.68);
  g.closePath();
  g.fill();
  for (const x of [0.13, 0.87]) {
    g.fillStyle = gold(0, h * 0.3, w * 0.2, h * 0.75);
    g.beginPath();
    g.ellipse(w * x, h * 0.52, w * 0.085, h * 0.22, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = gold(w * 0.28, 0, w * 0.72, h);
  g.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2,
      r = 1 + 0.07 * Math.cos(a * 8),
      x = w / 2 + Math.sin(a) * w * 0.225 * r,
      y = h / 2 - Math.cos(a) * h * 0.47 * r;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.fill();
  g.strokeStyle = 'rgba(70,35,0,.75)';
  g.lineWidth = w * 0.008;
  g.beginPath();
  g.ellipse(w / 2, h / 2, w * 0.18, h * 0.37, 0, 0, 7);
  g.stroke();
  g.save();
  g.beginPath();
  g.moveTo(w / 2, h * 0.24);
  g.lineTo(w * 0.62, h * 0.5);
  g.lineTo(w / 2, h * 0.76);
  g.lineTo(w * 0.38, h * 0.5);
  g.closePath();
  g.clip();
  g.fillStyle = '#1b48c8';
  g.fillRect(w * 0.38, h * 0.2, w * 0.12, h * 0.6);
  g.fillStyle = '#c40a2c';
  g.fillRect(w * 0.5, h * 0.2, w * 0.12, h * 0.6);
  g.restore();
}
