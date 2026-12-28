// The belt as it is photographed (art/belt), with the holder's name cut into its plate. One place, for every page and the small window.
import plates from '../art/belt/plate.json';
import { ready, type G } from './paint';
export type BeltShot = 'front' | 'small';
export const BELT: Record<BeltShot, string> = { front: 'art/belt/front.webp', small: 'art/belt/small.webp' },
  BELT_RATIO = plates.front.w / plates.front.h;
/** The smaller file only where it is drawn smaller than it is. */
export const beltFile = (w: number): BeltShot =>
  w * Math.min(2, globalThis.devicePixelRatio || 1) <= plates.small.w ? 'small' : 'front';
const FACE = '800 100px Arc, "Archivo Black", sans-serif';
/** Draws the belt `w` wide with its top left corner at x, y. */
export function belt(g: G, x: number, y: number, w: number, name?: string, shot = beltFile(w)) {
  const i = ready(BELT[shot]) ?? ready(BELT.small) ?? ready(BELT.front);
  if (!i) return;
  const h = w / BELT_RATIO;
  g.save();
  g.imageSmoothingQuality = 'high';
  g.drawImage(i, x, y, w, h);
  if (name) {
    const p = plates.front,
      k = w / p.w,
      [a, b, , d] = p.corners as [number, number][],
      pw = (b![0] - a![0]) * k,
      ph = (d![1] - a![1]) * k,
      cx = x + ((a![0] + b![0]) / 2) * k,
      cy = y + ((a![1] + d![1]) / 2) * k,
      t = name.toUpperCase();
    g.font = FACE;
    (g as { fontStretch?: string }).fontStretch = 'condensed';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(t),
      cap = m.actualBoundingBoxAscent || 70,
      sy = (ph * 0.66) / cap,
      sx = Math.min(sy * 1.35, (pw * 0.93) / m.width);
    g.translate(cx, cy + (cap * sy) / 2);
    g.scale(sx, sy);
    const e = Math.max(1.2, 0.9 / sy);
    g.fillStyle = 'rgba(255,250,214,.85)';
    g.fillText(t, 0, e);
    g.fillStyle = '#2a1703';
    g.fillText(t, 0, 0);
  }
  g.restore();
}
