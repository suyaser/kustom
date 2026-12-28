// The booth's pictures: fetched once, shared by every booth and every still.
import { sheet, useFonts } from './print';
import { META } from '../../ui/meta';

const PICS = {
  wall: 'corner/tex/wall.webp',
  paper: 'ui/tex/paper.webp',
  speck: 'ui/tex/speck.webp',
  fold: 'ui/tex/fold.webp',
  film: 'booth/pic/film.webp',
  meat: 'booth/pic/meat.webp',
  egg: 'booth/pic/egg.webp',
  yolk: 'booth/pic/yolk.webp',
  bits: 'booth/pic/bits.webp',
  drip: 'booth/pic/drip.webp',
  head: 'booth/pic/head.webp',
  tomato1: 'booth/pic/tomato1.webp',
  tomato2: 'booth/pic/tomato2.webp',
  egg1: 'booth/pic/egg1.webp',
  flop1: 'booth/pic/flop1.webp',
  flop2: 'booth/pic/flop2.webp',
} as const;
export type PicName = keyof typeof PICS;
export type Pic = HTMLImageElement | HTMLCanvasElement;
/** What flies, splashes and runs down. Unpacked before the first throw, so that nothing stands still in the middle of one. */
const MOVES = new Set<PicName>([
  'film',
  'meat',
  'egg',
  'yolk',
  'bits',
  'drip',
  'head',
  'tomato1',
  'tomato2',
  'egg1',
  'flop1',
  'flop2',
]);
export const pic: Partial<Record<PicName, Pic>> = {};
export const cuts = new Map<string, Pic>();
/** Champions without a painting. They stand there as a dark figure. */
const none = new Set<string>();

/** Ordinary pictures, on purpose. As an ImageBitmap they take Chrome's whole tab down (159, a null read in the first fillRect with a pattern of one)
 *  when the page has started again in place before and more than one of them is open. */
async function fetchPic(url: string, moves = false): Promise<Pic> {
  const i = new Image();
  i.decoding = 'async';
  if (/^https?:/.test(url)) i.crossOrigin = 'anonymous';
  i.src = url;
  await (i.decode
    ? i.decode()
    : new Promise((ok, no) => {
        i.onload = ok;
        i.onerror = no;
      }));
  if (!moves) return i;
  const [c, g] = sheet(i.naturalWidth, i.naturalHeight);
  g.drawImage(i, 0, 0);
  return c;
}
let base: Promise<void> | null = null,
  full = false;
const people = new Map<string, Promise<void>>();

async function fonts(assets: (p: string) => string): Promise<void> {
  const has = (n: string) => [...document.fonts].some((f) => f.family.replace(/["']/g, '') === n);
  try {
    if (!has('Any')) {
      const faces = [
        new FontFace('BoothAny', `url("${assets('fonts/any-latin.woff2')}")`, {
          weight: '900',
          stretch: '50% 150%',
        }),
        new FontFace('BoothArc', `url("${assets('fonts/arc-latin.woff2')}")`, { weight: '100 900' }),
      ];
      for (const r of await Promise.allSettled(faces.map((f) => f.load())))
        if (r.status === 'fulfilled') document.fonts.add(r.value);
      useFonts('BoothAny, "Arial Black", Impact, sans-serif', 'BoothArc, Arial, sans-serif');
    } else
      await Promise.allSettled([
        document.fonts.load('900 40px Any', 'TAMANYA 3ASHARA'),
        document.fonts.load('800 20px Arc', 'Best 31'),
      ]);
  } catch {
    /* the system's fattest letters do */
  }
}

/** Everything the booth needs, plus these fighters. Asking twice costs nothing. */
export async function load(assets: (path: string) => string, champs: string[]): Promise<void> {
  base ??= Promise.all([
    fonts(assets),
    ...(Object.keys(PICS) as PicName[]).map((n) =>
      fetchPic(assets(PICS[n]), MOVES.has(n)).then(
        (p) => {
          pic[n] = p;
        },
        () => console.warn('booth: no picture', PICS[n]),
      ),
    ),
  ]).then(() => {
    full = true;
  });
  await Promise.all([
    base,
    ...champs.map((c) => {
      let p = people.get(c);
      if (!p) {
        p = META[c]
          ? fetchPic(assets(`art/cut/${c}.webp`)).then(
              (i) => {
                cuts.set(c, i);
                none.delete(c);
              },
              () => {
                people.delete(c);
                none.add(c);
                console.warn('booth: no fighter', c);
              },
            )
          : Promise.resolve(void none.add(c));
        people.set(c, p);
      }
      return p;
    }),
  ]);
}
/** Every picture is there, not only the first one: on a slow line they come one by one. */
export const loaded = (champ: string) => full && (cuts.has(champ) || none.has(champ));
