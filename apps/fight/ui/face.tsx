// The one picture of a champion used everywhere a champion is named: the face everybody knows from picking, sharp.
// Ours first (ui/faces, cut out of the paintings). A champion we do not have yet, because Riot added it after the last build,
// brings Riot's own square. Below every picture lies its letter, printed: whatever is slow or missing, no square is ever empty.
import { useEffect, useState, type CSSProperties } from 'react';
import { champs } from '../data/facts';
import { PACK } from './faces/list';
import { asset, cx } from './kit';
import { lateSquare } from './late';
import './face.css';

// the small window has no address of its own, so every picture carries the whole one
const from = (key: string) => {
  const a = asset(`ui/faces/${key}.webp`);
  return a.startsWith('data:') ? a : new URL(a, document.baseURI).href;
};
const names = new Map(champs.map((c) => [c.key, c.name]));
/** "AurelionSol" is Aurelion Sol, also when the site has never heard of the champion. */
export const nameOf = (key: string) => names.get(key) ?? key.replace(/([a-z])([A-Z])/g, '$1 $2');
/** Riot's squares that were asked for: once per champion. */
const theirs = new Map<string, Promise<string | null>>(),
  ask = (key: string) => {
    let p = theirs.get(key);
    if (!p) {
      p = lateSquare({ key, name: nameOf(key) }).catch(() => {
        theirs.delete(key);
        return null;
      });
      theirs.set(key, p);
    }
    return p;
  };

export function Face({
  champ,
  size,
  gone,
  label,
  className,
  style,
  now,
}: {
  champ: string;
  size: number /** taken: grey */;
  gone?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties /** wanted at once, not when it scrolls into view */;
  now?: boolean;
}) {
  const [other, set] = useState<{ champ: string; src: string | null } | null>(
      PACK.has(champ) ? null : { champ, src: null },
    ),
    mine = PACK.has(champ) && other?.champ !== champ,
    src = mine ? from(champ) : other?.champ === champ ? other.src : null;
  // ours is missing or did not come: the letter stands there at once, and Riot's square takes its place when it is there
  useEffect(() => {
    if (mine || (other?.champ === champ && other.src)) return;
    let live = true;
    set({ champ, src: null });
    void ask(champ).then((s) => {
      if (live && s) set({ champ, src: s });
    });
    return () => {
      live = false;
    };
  }, [champ, mine]);
  return (
    <span
      className={cx('face', gone && 'gone', !mine && 'theirs', className)}
      style={{ ...style, width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <i className="face-letter" style={{ fontSize: size * 0.56 }}>
        {nameOf(champ).slice(0, 1)}
      </i>
      {src && (
        <img
          key={src}
          src={src}
          width={size}
          height={size}
          alt=""
          loading={now ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onError={() => set({ champ, src: null })}
        />
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ small ones, a hundred at a time */

/** All of them lie on one sheet: 14 side by side, 96 px each with 2 px around it. One file, so a whole list is there at once. */
const NO = new Map([...PACK].map((k, i) => [k, i])),
  WIDE = 14,
  ROWS = Math.ceil(PACK.size / WIDE),
  CELL = 100,
  PIC = 96,
  place = (n: number, of: number) => `${(((n * CELL + 2) / (of * CELL - PIC)) * 100).toFixed(3)}%`;
export const smallSheet = (): string => {
  const a = asset('ui/faces.webp');
  return a.startsWith('data:') ? a : new URL(a, document.baseURI).href;
};
/** `broken`: the sheet did not come, so every face brings its own picture. */
export function SmallFace({ champ, size, broken }: { champ: string; size: number; broken?: boolean }) {
  const i = NO.get(champ);
  if (i === undefined || broken) return <Face champ={champ} size={size} now />;
  return (
    <span className="face small" style={{ width: size, height: size }} aria-hidden>
      <i className="face-letter" style={{ fontSize: size * 0.56 }}>
        {nameOf(champ).slice(0, 1)}
      </i>
      <b
        style={{
          backgroundSize: `${((WIDE * CELL) / PIC) * 100}% ${((ROWS * CELL) / PIC) * 100}%`,
          backgroundPosition: `${place(i % WIDE, WIDE)} ${place(Math.floor(i / WIDE), ROWS)}`,
        }}
      />
    </span>
  );
}
