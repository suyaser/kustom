// The red corner is printed over the blue one, so their arm or their sword can reach across the tear. It may cover a chest, never a face.
// We draw them very small, look how much of the other face is hidden, and let them step back until it is free.
import { useEffect, useState } from 'react';
import type { Side } from './kit';
import { picture, ready } from './paint';
import { DIR, META } from './meta';
import { place } from './fighter';
const known = new Map<string, number>(),
  small = (c: string) => `${DIR}${c}.s.webp`;
/** 1 = as big as asked, less = a step back, 0 = cannot be solved, cut them at the tear. */
export function clash(
  over: string,
  side: Side,
  w: number,
  h: number,
  at: [number, number],
  r: number,
  face: [number, number],
  fr: number,
  floor = h,
): number {
  const key = [over, side, w, h, ...at, r, ...face, fr]
      .map((v) => (typeof v === 'number' ? Math.round(v / 6) : v))
      .join(),
    hit = known.get(key);
  if (hit !== undefined) return hit;
  const i = ready(small(over));
  if (!i || !META[over]) return 1;
  const s = 0.12,
    c = document.createElement('canvas'),
    W = (c.width = Math.ceil(w * s)),
    H = (c.height = Math.ceil(h * s)),
    g = c.getContext('2d', { willReadFrequently: true })!;
  let out = 0;
  for (const f of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    const p = place(over, side, w, h, at, r * f, floor)!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(s, 0, 0, s, 0, 0);
    if (p.flip) {
      g.translate(p.x + p.w, p.y);
      g.scale(-1, 1);
      g.drawImage(i, 0, 0, p.w, p.h);
    } else g.drawImage(i, p.x, p.y, p.w, p.h);
    const R = Math.max(2, Math.round(fr * s)),
      X = Math.max(0, Math.round(face[0] * s) - R),
      Y = Math.max(0, Math.round(face[1] * s) - R),
      d = g.getImageData(X, Y, R * 2, R * 2).data;
    let a = 0,
      n = 0;
    for (let y = 0; y < R * 2; y++)
      for (let x = 0; x < R * 2; x++)
        if ((x - R) ** 2 + (y - R) ** 2 < R * R) {
          a += d[(y * R * 2 + x) * 4 + 3]! / 255;
          n++;
        }
    if (a / n < 0.05) {
      out = f;
      break;
    }
  }
  known.set(key, out);
  return out;
}
export function useSmall(champ: string) {
  const [ok, set] = useState(() => !!ready(small(champ)));
  useEffect(() => {
    let live = true;
    if (ready(small(champ))) set(true);
    else {
      set(false);
      picture(small(champ)).then(
        () => live && set(true),
        () => live && set(true),
      );
    }
    return () => {
      live = false;
    };
  }, [champ]);
  return ok;
}
