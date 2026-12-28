// THE BOOTH: one count to ten of throwing things at the fighter who just got you.
// Press the face: the thing in the hand flies there. A press on the thing itself throws it at the face, a flick throws it that way.
// Keyboard: space throws, the arrows aim. The count starts with the first throw and takes seven and a half seconds.
//
//   const booth = mountBooth(box, {
//     assets: (path) => '../' + path,                 // path is seen from the ring folder: 'booth/pic/tomato.webp'
//     onSound: (name, o) => sound.play(name, o),      // names are the ones of sound/kit.ts
//     onHit: (e) => send(e.mark),                     // one whole number per hit, send it to the other windows
//     onEnd: (r) => lightsOff(r.hits),
//   });
//   booth.start({ id, name, champ, side, hits, marks }, { best: 31, from: rectOfTheSmallPoster });
//   booth.remote({ by: 'Syndrome Axes', mark });      // a friend's throw: flies in from the side with their name on it
//
//   await loadBooth({ assets, champs: ['KSante', 'Viego'] });
//   still(ctx, target, w, h);                         // the same poster with the same marks, small, for the wall of five
//
// No React, no WebGL, one 2D canvas. Before start and after the end no picture is drawn at all.
import type { SoundName } from '../sound/sound';
import { Stage } from './src/stage';
import { load } from './src/assets';
import { paintStill } from './src/poster';
export { pack, unpack, POINTS, stageOf } from './src/marks';
export { addMarks, chip, plate, printCard, stampAll, tag, type Frame, type Poster } from './src/poster';
export { Air } from './src/air';

export type Side = 'blue' | 'red';

/** What flies. `gold` is the golden shebsheb: rare, counts ten. `chair` comes once, at 3ASHARA. */
export type Item = 'tomato' | 'egg' | 'shebsheb' | 'gold' | 'chair';

/** One thing that hit the poster, as ONE whole number (kind and place, under 34 million).
 *  Turn, size, drips and which splat it is are all worked out from that number, so the same number is the same picture
 *  in every window. A list of marks is a plain number array, oldest first: later ones lie over earlier ones.
 *  Two windows are merged by joining their lists. `pack` and `unpack` build and read a mark. */
export type Mark = number;

export interface Target {
  id: string;
  /** Their name the way they write it. The poster shouts it in capitals. */
  name: string;
  /** Data Dragon key, "KSante". Picks art/cut/<champ>.webp. */
  champ: string;
  side: Side;
  /** How often they were hit in this game before now, by everybody (a golden one is ten). Brings the plaster at 8, the
   *  black eye at 16, the bump and the stars at 26. */
  hits: number;
  /** Everything that already sticks to their poster, oldest first. */
  marks: Mark[];
  /** Small print on the poster: "Mid". Left out: only the corner is printed. */
  lane?: string;
  /** What the tag at the top says instead of the corner. Empty: no tag. */
  say?: string;
  /** Nobody told the site the corners: neutral paper, and not a word about a corner. */
  tone?: 'paper';
}

export interface StartOptions {
  /** Best count tonight before this one. 0 or left out: no best line. */
  best?: number;
  /** Where the small poster is now, in CSS pixels inside the box. The booth poster grows out of it. */
  from?: { x: number; y: number; w: number; h: number };
  /** Skip the poster's arrival (a friend's window joins late). */
  still?: boolean;
  /** Same number, same order of things in the hand. Left out: random. */
  seed?: number;
  /** Printed big where the referee's words come later, with a dotted way from the hand to the face, until the first throw. */
  hint?: string;
  /** It was opened with the keyboard: the sight on the face is there from the start. */
  keys?: boolean;
}

/** A friend's throw. Either the mark they sent, or thing and place (0 to 1 from the top left corner of the poster). */
export type RemoteThrow = { by: string; mark: Mark } | { by: string; item: Item; x: number; y: number };

export interface HitEvent {
  /** The fighter who was hit. */
  id: string;
  item: Item;
  /** Place on the poster, 0 to 1 from its top left corner (a little under 0 or over 1 when it hit what sticks out). */
  x: number;
  y: number;
  /** Send this number to the other windows. */
  mark: Mark;
  /** 1, or 10 for the golden shebsheb. */
  points: number;
  /** Right in the face. */
  face: boolean;
  /** Hits in a row without a miss, this one included. */
  run: number;
  /** Hits in this count so far, this one included. */
  hits: number;
}

export interface EndReport {
  id: string;
  /** Hits in this count (golden ones count ten). */
  hits: number;
  thrown: number;
  missed: number;
  /** Longest run of hits without a miss. */
  run: number;
  /** How many were right in the face. */
  face: number;
  /** True when `hits` is more than the best that was given to start. */
  best: boolean;
  /** What I threw in this count, oldest first. */
  mine: Mark[];
  /** Everything on the poster now, friends included, oldest first. */
  marks: Mark[];
  /** They were hit this often in the whole game now. */
  total: number;
}

export interface SoundOptions {
  gain?: number;
  rate?: number;
  pan?: number;
  delay?: number;
}
export type BoothSound = SoundName;

export interface BoothOptions {
  /** Turns a path inside the ring folder into an address: 'booth/pic/wall.webp', 'art/cut/KSante.webp', 'art/meta.json'. */
  assets(path: string): string;
  onSound?(name: BoothSound, options: SoundOptions): void;
  /** One of MY throws hit. */
  onHit?(e: HitEvent): void;
  /** The count is over and the last picture stands. After this nothing is drawn any more. */
  onEnd?(r: EndReport): void;
  /** The referee says 1 to 10, one word every three quarters of a second. They start with the first throw. `word` is what the poster shows: WA7ED, ETNEIN ... 3ASHARA. */
  onCount?(n: number, word: string): void;
  /** At the very end the lamp over the poster goes out by itself. Default true. */
  lightsOut?: boolean;
  /** 'hand': time only moves with step(ms). For films and tests. Default: the clock on the wall. */
  clock?: 'wall' | 'hand';
}

export interface Booth {
  /** All pictures are there. start() waits for it by itself. */
  readonly ready: Promise<void>;
  /** A count is running. */
  readonly busy: boolean;
  /** Hang their poster up and start the ten count. */
  start(target: Target, options?: StartOptions): void;
  /** A friend throws. While the count runs it flies in, otherwise the mark is just there. */
  remote(t: RemoteThrow): void;
  /** Everything on the poster that hangs now, oldest first. */
  marks(): Mark[];
  /** Friends' marks that are simply there, without flying. */
  add(marks: Mark[]): void;
  /** Somebody has to go back into the game: the count stops at once, without a sound. What was thrown so far, or null. */
  leave(): EndReport | null;
  /** Put exactly these marks on the poster that hangs now (another window knows better). */
  restore(marks: Mark[], hits?: number): void;
  /** The box changed its size or moved to a screen with other pixels. */
  resize(): void;
  /** End the count now: no chair, no onEnd, the last picture stays. */
  stop(): void;
  destroy(): void;
  /** Only with clock 'hand': let this many milliseconds pass and draw. */
  step(ms: number): void;
}

/** Puts the booth into the box (which must have a size) and returns its handle. Draws nothing before start. */
export function mountBooth(box: HTMLElement, options: BoothOptions): Booth {
  return new Stage(box, options);
}

/** Fetch the booth's pictures and these fighters' cut-outs early, so that start() and still() need not wait. */
export function loadBooth(o: { assets(path: string): string; champs?: string[] }): Promise<void> {
  return load(o.assets, o.champs ?? []);
}

/** The marked poster in a frame of w by h (in the units of ctx), corners square, no wall. Returns false and draws only
 *  the printed colours while the pictures are not loaded yet (call loadBooth first). The poster keeps its own shape
 *  (17 to 25) and is centred. */
export function still(ctx: CanvasRenderingContext2D, target: Target, w: number, h: number): boolean {
  return paintStill(ctx, target, w, h);
}
