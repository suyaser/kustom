// The evening's own sounds. One event, one sound: however often its picture is opened again, on the page or in the window, and in however many windows.
import { demo, LIVE } from '../data/facts';
import { night, type Phase } from '../night';
import { sound, type PlayOptions, type SoundName } from './sound';

const tab = globalThis as { __HEARD?: Set<string>; __WAS?: { phase: Phase; lobby: string | null } };
export function once(what: string, name: SoundName, o?: PlayOptions): void {
  if (LIVE) {
    const key = [LIVE.lobby, demo.round.no, what].join(':'),
      had = (tab.__HEARD ??= new Set());
    if (had.has(key)) return;
    had.add(key);
    // the site and the small window, or two tabs, see the same evening on one computer: whichever is first says it, the others stay silent
    if (navigator.locks) {
      if (sound.on)
        void navigator.locks.request('kustom:' + key, { ifAvailable: true }, (mine) => {
          if (!mine) return;
          sound.play(name, o);
          return new Promise<void>((r) => setTimeout(r, 600_000));
        });
      return;
    }
  }
  sound.play(name, o);
}
export type Cue = [ms: number, name: SoundName, o?: PlayOptions, what?: string];
/** One more is here, and the lobby charges up: a hair higher with everybody who comes. The tenth is the call. Whoever leaves and comes back was heard already. */
export const arrival = (n: number, ms = 0): Cue[] =>
  n === 10 ? [[ms, 'call']] : n > 0 && n < 10 ? [[ms, 'join', { rate: 1 + 0.025 * (n - 1) }, `in${n}`]] : [];
/** One more lane of the draw is open, each a hair higher, and the last lane is the hit that ends it. */
export const opensLane = (n: number, ms = 0): Cue[] =>
  n > 0 && n < 5 ? [[ms, 'lane', { rate: 1 + 0.035 * (n - 1) }, `lane${n}`]] : [];
export const cue = ([, name, o, what]: Cue) => once(what ?? name, name, o);
/** The lobby has just opened while this page was sitting somewhere: one soft stroke. Whoever opens the page when people are already waiting sees it anyway.
 *  A new phase starts the whole page again in place, so what it was before is kept beside it. */
export function evening(): () => void {
  const look = () => {
    const now = { phase: night.get().phase, lobby: LIVE?.lobby ?? null },
      was = tab.__WAS;
    tab.__WAS = now;
    if (
      LIVE &&
      was &&
      now.phase === 'door' &&
      (was.phase === 'quiet' || was.phase === 'over' || was.phase === 'again') &&
      now.lobby !== was.lobby
    )
      once('open', 'call');
  };
  look();
  return night.sub(look);
}
