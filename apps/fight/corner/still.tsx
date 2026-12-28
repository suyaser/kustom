// Somebody's small poster with everything that already sticks to it, as the booth draws it. Same picture in all ten windows.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Seat } from '../night';
import { asset, cx } from '../ui/kit';
import { loadBooth, still, type Mark } from './booth';
import { cutFile } from '../ui/fighter';
import { picture } from '../ui/paint';
import { bill, PAD, viewOf } from './bits';

export const SHAPE = 17 / 25;
const coming = new Map<string, Promise<void>>();
/** The booth's pictures, fetched once, before anybody gets killed. */
export const boothReady = (champs: string[]) => {
  const key = [...champs].sort().join();
  let p = coming.get(key);
  if (!p) {
    p = loadBooth({ assets: asset, champs }).catch(() => {});
    coming.set(key, p);
  }
  return p;
};
export function Still({
  seat,
  champ,
  marks,
  hits,
  w,
  className,
  style,
}: {
  seat: Seat;
  champ: string;
  marks: Mark[];
  hits: number;
  w: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    h = Math.round(w / SHAPE),
    [n, up] = useState(0);
  useEffect(() => {
    let live = true;
    void Promise.allSettled([
      boothReady([champ]),
      picture(cutFile(champ)),
      picture('corner/tex/paste.webp'),
    ]).then(() => live && up((x) => x + 1));
    return () => {
      live = false;
    };
  }, [champ]);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || w < 4) return;
    const d = Math.min(2, viewOf(c).devicePixelRatio || 1),
      P = PAD;
    c.width = Math.round((w + P * 2) * d);
    c.height = Math.round((h + P * 2) * d);
    const g = c.getContext('2d')!;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.save();
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = 12 * d;
    g.shadowOffsetY = 6 * d;
    g.fillStyle = '#fffdf6';
    g.fillRect(P, P, w, h);
    g.restore();
    g.save();
    g.translate(P, P);
    const ok =
      n > 0 && still(g, { id: seat.id, name: seat.name, champ, side: seat.side, hits, marks, say: '' }, w, h);
    g.restore();
    if (!ok) {
      g.clearRect(0, 0, w + P * 2, h + P * 2);
      bill(g, { tone: seat.side, champ, side: seat.side, w, h, seed: 5, face: 0.3 });
    }
  }, [n, w, champ, marks.length, hits]);
  return (
    <canvas
      ref={ref}
      className={cx('cr-still', className)}
      style={{
        ...style,
        position: 'absolute',
        left: -PAD,
        top: -PAD,
        width: w + PAD * 2,
        height: h + PAD * 2,
      }}
      aria-hidden
    />
  );
}
