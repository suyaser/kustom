// How wide the champions' names are, measured once, all together: the sheet and the cards know before they are drawn what fits next to what.
import { bench } from '../ui/kit';

const widths = new Map<string, [number, number]>();
/** For letters of one pixel: at the narrowest, and at the normal ones. */
export const wide = (name: string): [number, number] | undefined => widths.get(name);
export function measure(names: string[]): void {
  const miss = names.filter((n) => !widths.has(n));
  if (!miss.length || !document.fonts.check('800 20px Arc')) return;
  const b = bench(document),
    d = document.createElement('div');
  d.className = 'cp-measure';
  for (const n of miss)
    for (const k of [62, 100]) {
      const s = document.createElement('span');
      s.textContent = n;
      s.style.fontStretch = k + '%';
      d.append(s);
    }
  b.append(d);
  const all = [...d.children].map((s) => s.getBoundingClientRect().width / 100);
  b.remove();
  miss.forEach((n, i) => widths.set(n, [all[i * 2]!, all[i * 2 + 1]!]));
}
/** `size` pixels high, `stretch` between 62 and 100. */
export const across = (name: string, size: number, stretch: number): number => {
  const m = widths.get(name);
  return size * (m ? m[0] + ((m[1] - m[0]) * (stretch - 62)) / 38 : name.length * 0.42);
};
