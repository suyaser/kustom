// The browser lets a page be heard only after one press. This opens the sound with the first press of a visit, and then answers every press once:
// `tap` for a button, `page` for another page. A press that has a sound of its own (evening.ts, a throw, a name) is not answered twice. Nothing for the mouse passing over, for scrolling, or for a press on nothing.
import { sound } from './sound';

const CAN = 'a[href],button:not([disabled]),summary,[role=button],[role=tab]';
const page = () => sound.play('page');
/** The switch was turned on: one sound, so you hear that it works and how loud it is. */
export const ring = () => void sound.play('yes');

/** Faces or names run by, slower and slower, and one stays: the last few are heard, like a wheel that comes to a stop. `left`: how many still come. */
export const tick = (left: number) => {
  if (left > 0 && left < 7) sound.play('tick');
  else if (!left) sound.play('lane');
};

/** `win`: the page itself, or the small window. Gives back the way to let go of it again. */
export function hands(win: Window = window): () => void {
  let pressed = -1e9,
    told = '';
  const thing = (e: Event) => (e.target as Element | null)?.closest?.(CAN) ?? null,
    bell = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-sound]'); // the switch in the bar does its own opening
  const down = (e: Event) => {
    pressed = performance.now();
    if (bell(e)) return;
    sound.unlock();
    sound.touch();
  };
  const click = (e: Event) => {
    const t = thing(e);
    if (!t || bell(e)) return;
    const to = t.getAttribute('href') ?? '',
      n = sound.count;
    if (to.startsWith('#') && to !== (location.hash || '#tonight')) {
      told = to;
      page();
      return;
    }
    setTimeout(() => {
      if (sound.count === n) sound.play('tap', { rate: 0.96 + Math.random() * 0.08 });
    }, 40); // unless the press itself has something to say
  };
  /** A button that leads to another page. The way back with the browser's own button stays silent. */
  const turned = () => {
    const said = (location.hash || '#tonight') === told;
    told = '';
    if (!said && performance.now() - pressed < 900) page();
  };
  const all: [string, (e: Event) => void][] = [
    ['pointerdown', down],
    ['pointerup', down],
    ['keydown', down],
    ['click', click],
  ];
  for (const [k, f] of all) win.addEventListener(k, f, { capture: true, passive: true });
  if (win === window) win.addEventListener('hashchange', turned, { capture: true });
  return () => {
    for (const [k, f] of all) win.removeEventListener(k, f, { capture: true });
    win.removeEventListener('hashchange', turned, { capture: true });
  };
}
