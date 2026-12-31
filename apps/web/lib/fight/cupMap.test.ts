import { actCup, type Cup, type CupView, cupView, openCup, settleCup } from '@customs/core';
import { describe, expect, it } from 'vitest';
import { type CupMap, mapOf } from '../../../fight/duel/cup-map';

const T = 1_798_750_000_000,
  START = T + 3_600_000,
  /** The window at its smallest, as it opens, on phones and as a page of its own. */
  WIDTHS = [300, 320, 360, 390, 420, 440, 520, 700, 900, 1400];

/** A tournament that has just started, with `n` people in it. */
function begun(n: number, lives: 1 | 2): CupView {
  const made = openCup({
    id: '11111111-1111-4111-8111-111111111111',
    no: 1,
    by: 'p1',
    now: T,
    until: START,
    rules: { lives, card: 'mirror', games: 'normal', order: 'hand', minutes: 60 },
    dice: 7,
    champs: Array.from({ length: 60 }, (_, i) => `C${i}`),
    k: 32,
    owns: [],
  });
  if (!made.ok) throw new Error(made.why);
  let cup: Cup = made.cup;
  for (let i = 2; i <= n; i++) {
    const next = actCup(
      cup,
      { do: 'join' },
      { who: `p${i}`, host: false, now: T, owns: [], points: () => ({}), busy: false },
    );
    if (!next.ok) throw new Error(next.why);
    cup = next.cup;
  }
  return cupView(
    settleCup(cup, START, () => ({})),
    { me: null, host: false, busy: false },
    START,
  );
}

/** Everything that would be wrong to look at. */
function faults(cup: CupView, map: CupMap): string[] {
  const list: string[] = [],
    { spots, heads, wires, w, h } = map;
  for (const { no, how } of cup.matches)
    if (spots.filter((s) => s.match.no === no).length !== (how === 'free' ? 0 : 1))
      list.push(`${no} missing`);
  spots.forEach((a, i) => {
    if (a.x < 0 || a.y < 0 || a.x + a.w > w || a.y + a.h > h + 0.5) list.push(`${a.match.no} outside`);
    for (const b of spots.slice(i + 1))
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        list.push(`${a.match.no} over ${b.match.no}`);
    for (const { text, y } of heads)
      if (a.x < 140 && a.y < y + 22 && y < a.y + a.h) list.push(`${a.match.no} over ${text}`);
  });
  for (const { from, to, pts } of wires)
    pts.slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = pts[i] ?? [x1, y1];
      for (const { match, ...s } of spots)
        if (
          match.no !== from &&
          match.no !== to &&
          Math.max(x0, x1) > s.x + 1 &&
          Math.min(x0, x1) < s.x + s.w - 1 &&
          Math.max(y0, y1) > s.y + 1 &&
          Math.min(y0, y1) < s.y + s.h - 1
        )
          list.push(`the line from ${from} to ${to} runs over ${match.no}`);
    });
  return list;
}

describe('the whole bracket in the small window', () => {
  it.each([1, 2] as const)(
    'with %i lives: every match is there, nothing lies over anything else',
    (lives) => {
      for (let n = 3; n <= 32; n++) {
        const cup = begun(n, lives);
        for (const width of WIDTHS)
          expect([n, width, faults(cup, mapOf(cup, width))]).toEqual([n, width, []]);
      }
    },
  );

  it.each([
    [16, 1],
    [8, 2],
  ] as const)('up to %i people with %i lives need no moving sideways as it opens', (most, lives) => {
    for (let n = 3; n <= most; n++) expect(mapOf(begun(n, lives), 420).w).toBe(420);
  });

  it('every match but the final leads somewhere, and the final stands at the right end', () => {
    for (const lives of [1, 2] as const) {
      const cup = begun(8, lives),
        { spots, wires } = mapOf(cup, 420),
        end = spots.find((s) => s.match.part === 'final');
      expect(wires.map(({ from }) => from).sort((a, b) => a - b)).toEqual(
        spots.filter((s) => s !== end).map((s) => s.match.no),
      );
      expect(end?.x).toBe(Math.max(...spots.map(({ x }) => x)));
    }
  });

  it('two brackets are named, one is not', () => {
    expect(mapOf(begun(8, 2), 420).heads.map(({ text }) => text)).toEqual(['Upper bracket', 'Lower bracket']);
    expect(mapOf(begun(8, 1), 420).heads).toEqual([]);
  });
});
