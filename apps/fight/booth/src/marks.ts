// One thing that hit the poster = one whole number: kind, place across, place down.
// Everything else (turn, size, which splat, how it drips) is worked out from that number, the same in every window.
import type { Item, Mark } from '../booth';

export const KINDS: readonly Item[] = ['tomato', 'egg', 'shebsheb', 'gold', 'chair'];
/** What a hit counts. */
export const POINTS: Record<Item, number> = { tomato: 1, egg: 1, shebsheb: 1, gold: 10, chair: 1 };

// Places run from -0.25 to 1.25 of the poster in 2048 steps, because an arm or a horn may stick out over the paper.
const N = 2048,
  LOW = -0.25,
  SPAN = 1.5;
const into = (v: number) => Math.min(N - 1, Math.max(0, Math.round(((v - LOW) / SPAN) * (N - 1))));
const back = (n: number) => LOW + (n / (N - 1)) * SPAN;

export function pack(item: Item, x: number, y: number): Mark {
  return KINDS.indexOf(item) * N * N + into(x) * N + into(y);
}

export function unpack(mark: Mark): { item: Item; x: number; y: number } {
  const m = Math.max(0, Math.floor(mark)),
    kind = Math.floor(m / (N * N));
  return { item: KINDS[kind] ?? 'tomato', x: back(Math.floor(m / N) % N), y: back(m % N) };
}

/** A small random stream that always starts the same for the same number. */
export function dice(seed: number): () => number {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How bad their face looks after so many hits: 0 fine, 1 plaster, 2 black eye, 3 bump and stars. */
export function stageOf(hits: number): 0 | 1 | 2 | 3 {
  return hits >= 26 ? 3 : hits >= 16 ? 2 : hits >= 8 ? 1 : 0;
}
export const STAGE_AT = [8, 16, 26] as const;
