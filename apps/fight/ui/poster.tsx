// A fighter's own small poster: their corner's blend, rays, themself, their name on a strip. For walls, lists and the window.
// The whole picture is one finished drawing, only the name is live text.
import type { CSSProperties, ReactNode } from 'react';
import { cx, useBox, type Side } from './kit';
import { cutFile, place, stamp } from './fighter';
import { Strip } from './faceoff';
import { Bake, sheet, type G } from './paint';
import { META } from './meta';
export function Poster({
  side,
  champ,
  name,
  seed = 3,
  strip = 0.2,
  face = 0.3,
  at = [0.5, 0.38],
  className,
  style,
  children,
  onClick,
  label,
  tilt = 0,
  back,
}: {
  side: Side;
  champ: string;
  name?: string;
  seed?: number;
  strip?: number;
  face?: number;
  at?: [number, number];
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  onClick?: () => void;
  label?: string;
  tilt?: number /** your own drawing between the paper and the fighter */;
  back?: (g: G, w: number, h: number) => void;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    sh = h * strip,
    T = onClick ? 'button' : 'div',
    has = !!META[champ],
    file = cutFile(
      champ,
      place(
        champ,
        side,
        w || 1,
        h || 1,
        [(w || 1) * at[0], (h || 1) * at[1]],
        Math.min(w || 1, (h || 1) * 0.8) * face,
        name ? h - sh * 0.6 : h,
      )?.w,
    );
  return (
    <T
      className={cx('poster', side, className)}
      style={{ ...style, rotate: tilt ? tilt + 'deg' : undefined }}
      onClick={onClick}
      aria-label={onClick ? (label ?? name) : undefined}
    >
      <div ref={ref} className="poster-in">
        {w > 0 && (
          <>
            <Bake
              w={w}
              h={h}
              need={has ? [file] : []}
              on={[side, champ, strip, face, at[0], at[1]]}
              draw={(g) => {
                sheet(g, side, w, h, {
                  x: w * at[0],
                  y: h * at[1],
                  n: 18,
                  step: Math.max(5, w / 34),
                  dots: h > 150 ? [0.42, 1.3] : null,
                  fold: 0.25,
                  wear: 0.22,
                });
                back?.(g, w, h);
                const p = place(
                  champ,
                  side,
                  w,
                  h,
                  [w * at[0], h * at[1]],
                  Math.min(w, h * 0.8) * face,
                  name ? h - sh * 0.6 : h,
                );
                if (p) stamp(g, champ, p, file);
              }}
            />
            {name && (
              <Strip
                side={side}
                name={name}
                x={-6}
                y={h - sh * 1.12}
                w={w + 12}
                h={sh}
                seed={seed}
                tilt={-1.5}
              />
            )}
            {children}
          </>
        )}
      </div>
    </T>
  );
}
