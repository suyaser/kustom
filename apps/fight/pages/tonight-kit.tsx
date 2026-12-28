// Small things every moment of the evening uses.
import { useEffect, useRef, type CSSProperties } from 'react';
import { rnd, type Side } from '../ui/kit';
import { Bake, dots, folds, paper, ready, specks, trace, type G } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { META } from '../ui/meta';
import { cue, type Cue } from '../sound/evening';
import { demo, LANES, LIVE, player, type Lane, type Side as S } from '../data/facts';
import { ME, night, PLAYING, seats, standsAs, type Seat } from '../night';
import { cornerIsOpen } from '../corner/open';
import { cutout, GOLD, INK, PAPER, scrapLine, setLine, stand, sun, useFont, wear } from './tonight-press';
import { WALL } from './tonight-tex';
import { DomMark } from '../ui/dom';
import { theDom } from '../corner/dom-say';

export interface Box {
  w: number;
  h: number;
  tall: boolean;
}
export const css = (o: Record<string, string | number | undefined>) => o as CSSProperties;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** May the evening be heard from this page? Not from behind another window, not over the Corner, which tells it itself, and never to somebody who is playing the round. */
export const heard = () => {
  const p = night.get().phase;
  return !document.hidden && !(p !== 'quiet' && cornerIsOpen()) && !(p === 'on' && LIVE && PLAYING);
};
/** Sounds on the very picture where a thing lands. Milliseconds after the moment `on` changed. */
export function useCues(list: Cue[], on: unknown[], live = true) {
  useEffect(() => {
    if (!live) return;
    const t = list.map((c) =>
      setTimeout(() => {
        if (heard()) cue(c);
      }, c[0]),
    );
    return () => t.forEach(clearTimeout);
  }, [...on, live]);
}

/** The wall gives a little when something heavy lands on it. Nothing is drawn again for that. */
export function useKnock<T extends HTMLElement>(on: unknown[], delay = 0, power = 1, live = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const e = ref.current;
    if (!e || !live || calm()) return;
    const k = (x: number, y: number, z = 0) => ({
      transform: `translate(${x * power}px,${y * power}px) rotate(${z * power}deg)`,
    });
    const a = e.animate([k(0, 0), k(-8, 6, -0.25), k(7, -5, 0.2), k(-4, 3, -0.1), k(3, -2), k(0, 0)], {
      duration: 330,
      delay,
      easing: 'linear',
    });
    return () => a.cancel();
  }, [...on, live]);
  return ref;
}
/** Whom somebody stands there as before anybody has picked: a champion they really played, another one every round. */
export const artOf = (id: string) => standsAs(id).key;
/** Somebody who has never fought here before has no card yet. */
const known = (id: string) => {
  try {
    return player(id) ?? null;
  } catch {
    return null;
  }
};
export const nameOf = (id: string) => known(id)?.name ?? seats.find((s) => s.id === id)?.name ?? id;
/** The lane that is drawn last and fills the screen: your own, as night.ts draws it. And whether the belt hangs over it. */
export const finalLane = (): Lane => ME?.lane ?? demo.belt?.lane ?? 'Mid';
export const forBelt = (lane: Lane) =>
  seats.some((s) => s.lane === lane && s.id === demo.belt?.before?.player);
/** The sign of a dominator, pasted on the edge of the paper their name is on. With the lane in it where there is room, else a star. x, y: its left upper corner. */
export const Dom = ({
  lane,
  x,
  y,
  size,
  word,
  say,
  d,
  className,
}: {
  lane: Lane;
  x: number;
  y: number;
  size: number /** the lane stands in it */;
  word?: boolean /** nothing else there says it aloud */;
  say?: boolean /** it comes this late, in seconds */;
  d?: number;
  className?: string;
}) => (
  <span
    className={`tn-domsign${className ? ` ${className}` : ''}`}
    style={css({ left: x, top: y, width: size, height: size, '--d': (d ?? 0) + 's' })}
  >
    <DomMark size={size} lane={word ? lane : undefined} rim label={say ? theDom(lane) : undefined} />
  </span>
);
/** Five of one corner, Top to Support. */
export const team = (side: S): Seat[] =>
  seats.filter((s) => s.side === side).sort((a, b) => LANES.indexOf(a.lane) - LANES.indexOf(b.lane));
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const word = (n: number) => WORDS[n] ?? String(n);

/** Chips of plaster or scraps of paper that fly when something hits the wall. */
export function Burst({
  x,
  y,
  n = 14,
  tones = [PAPER, '#e9dfc6'],
  seed = 1,
  far = 170,
  d = 0,
  big = 1,
}: {
  x: number;
  y: number;
  n?: number;
  tones?: string[];
  seed?: number;
  far?: number;
  d?: number;
  big?: number;
}) {
  if (calm()) return null;
  const r = rnd(seed * 97 + 5);
  return (
    <span className="tn-burst" aria-hidden style={css({ left: x, top: y, '--d': d + 's' })}>
      {Array.from({ length: n }, (_, i) => {
        const a = r() * 6.28,
          v = far * (0.35 + r() * 0.8);
        return (
          <i
            key={i}
            style={css({
              '--x': (Math.cos(a) * v).toFixed(0) + 'px',
              '--y': (Math.sin(a) * v * 0.7 - far * 0.25).toFixed(0) + 'px',
              '--z': (r() * 900 - 450).toFixed(0) + 'deg',
              width: (4 + r() * 10) * big,
              height: (3 + r() * 6) * big,
              background: tones[i % tones.length],
            })}
          />
        );
      })}
    </span>
  );
}

/** The wall in the street: covers the stage, `y` says which part of it (0 the lime wash, 1 the green paint). */
export function wall(g: G, w: number, h: number, zoom = 1, y = 0.5) {
  const t = ready(WALL);
  if (!t) return;
  const k = Math.max(w / t.width, h / t.height) * zoom,
    W = t.width * k,
    H = t.height * k;
  g.drawImage(t, (w - W) / 2, (h - H) * y, W, H);
}

export type Print = 'gold' | 'paper' | Side;
const GROUND: Record<Print, [string, string, string]> = {
  gold: [GOLD, '#ffb01c', INK],
  paper: ['#fbf3dc', '#f3e6c4', INK],
  blue: ['#1673ff', '#19d0ff', '#0a0f86'],
  red: ['#ff4a1f', '#ffc21a', '#7c0020'],
};
/** A small printed poster with its white margin, drawn as one picture. Gold and black, or cream and black, as long as
 *  nobody knows which corner somebody is in. */
export function flyer(
  g: G,
  w: number,
  h: number,
  o: {
    champ: string;
    name: string;
    print: Print;
    seed: number;
    side?: Side;
    face?: number;
    at?: [number, number];
    note?: string;
    rim?: boolean;
  },
) {
  const { champ, name, print, seed, side = seed % 2 ? 'blue' : 'red', face = 0.25, at = [0.5, 0.4] } = o,
    d = g.getTransform().a || 1,
    m = 14,
    W = w + m * 2,
    H = h + m * 2,
    [a, b, ink] = GROUND[print],
    e = Math.max(5, w * 0.04),
    bar = h * 0.155;
  g.save();
  g.translate(-m, -m);
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 9 * d;
  g.shadowOffsetY = 5 * d;
  g.shadowOffsetX = 2 * d;
  g.fillStyle = '#fbf7ea';
  g.beginPath();
  trace(g, scrapLine(W, H, m, seed, 0.16));
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(
    g,
    scrapLine(W, H, m, seed, 0.16).map(([x, y]) => [x - m, y - m]),
  );
  g.clip();
  g.save();
  g.beginPath();
  g.rect(e, e, w - e * 2, h - e * 2);
  g.clip();
  const l = g.createLinearGradient(0, 0, 0, h);
  l.addColorStop(0, a);
  l.addColorStop(1, b);
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  sun(
    g,
    w * at[0],
    h * at[1],
    w + h,
    16,
    print === 'gold'
      ? 'rgba(13,11,12,.88)'
      : print === 'paper'
        ? 'rgba(13,11,12,.82)'
        : 'rgba(255,255,255,.22)',
    seed,
  );
  if (print !== 'gold' && print !== 'paper') dots(g, 0, 0, w, h, Math.max(5, w / 30), ink, 0.4, 1.3);
  const p = stand(champ, side, w, h - bar, [w * at[0], h * at[1]], Math.min(w, h * 0.78) * face, h - bar);
  if (p) cutout(g, champ, p, { edge: o.rim === false ? null : PAPER, lift: Math.max(4, w / 40) });
  else {
    g.fillStyle = PAPER;
    setLine(g, [...name][0]!.toUpperCase(), w * 0.2, h * 0.14, w * 0.6, h * 0.52);
  }
  g.fillStyle = print === 'gold' ? INK : print === 'paper' ? INK : PAPER;
  g.fillRect(0, h - bar - e, w, bar + e);
  g.fillStyle = print === 'gold' ? GOLD : print === 'paper' ? '#fbf3dc' : INK;
  setLine(g, name.toUpperCase(), e + w * 0.035, h - bar - e + bar * 0.17, w - e * 2 - w * 0.07, bar * 0.68);
  g.restore();
  paper(g, w, h, 0.7);
  specks(g, w, h, 0.34);
  folds(g, w, h, 0.5);
  g.restore();
}
export function Flyer({
  w,
  h,
  label,
  className,
  style,
  ...o
}: { w: number; h: number; label?: string; className?: string; style?: CSSProperties } & Parameters<
  typeof flyer
>[3]) {
  const f = useFont(o.name.toUpperCase()),
    m = 24;
  return (
    <Bake
      className={className}
      label={label}
      w={w + m * 2}
      h={h + m * 2}
      need={META[o.champ] ? [cutFile(o.champ)] : []}
      on={[f, o.champ, o.name, o.print, o.seed, o.side]}
      style={{ ...style, left: -m, top: -m }}
      draw={(g) => {
        g.translate(m, m);
        flyer(g, w, h, o);
      }}
    />
  );
}
/** A number or a word as big as its box, printed on a torn sheet. */
export function bigSheet(
  g: G,
  w: number,
  h: number,
  text: string,
  o: { x: number; y: number; w: number; cap: number; ink?: string },
) {
  const c = document.createElement('canvas'),
    d = g.getTransform().a || 1;
  c.width = w * d;
  c.height = h * d;
  const q = c.getContext('2d')!;
  q.scale(d, d);
  q.fillStyle = o.ink ?? INK;
  setLine(q, text, o.x, o.y, o.w, o.cap, 0.7);
  wear(q, w, h, 0.85);
  g.drawImage(c, 0, 0, w, h);
}
