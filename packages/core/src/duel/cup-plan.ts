import type { CupFrom, CupLives, CupPart, CupSpot } from './cup-model';

/**
 * The empty bracket: who meets whom is a question of numbers only, long before anybody has won something. The list of
 * players is its order: with one life the first and the second on it can only meet in the final.
 */

/** Places in the first column. Whoever has nobody opposite goes through without a game, and those are the first on the list. */
function sizeOf(players: number): number {
  let size = 4;
  while (size < players) size *= 2;
  return size;
}

/** 1 against 8, 4 against 5, 2 against 7, 3 against 6. */
function orderOf(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, sum - seed]);
  }
  return order;
}

/** Two and two next to each other. */
function pairs(list: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i] ?? 0, list[i + 1] ?? 0]);
  return out;
}

/**
 * Where the losers of a column of the upper bracket come in below. Of all the orders tried out this one has the fewest
 * pairs who meet a second time, and the latest: up to the last four of the lower bracket hardly anybody meets the one who
 * sent them there.
 */
function falls(column: readonly number[], round: number): number[] {
  const turned = [...column].reverse();
  if (column.length === 8) return [...turned.slice(4), ...turned.slice(0, 4)];
  return column.length === 2 && round > 1 ? [...column] : turned;
}

/** Every match of a bracket for so many people, none before the ones it waits for. */
export function cupPlan(players: number, lives: CupLives): CupSpot[] {
  const plan: CupSpot[] = [];
  const add = (part: CupPart, round: number, spot: number, a: CupFrom, b: CupFrom): number => {
    const no = plan.length + 1;
    plan.push({ no, part, round, spot, a, b });
    return no;
  };
  let up = pairs(orderOf(sizeOf(players))).map(([x, y], i) => add('up', 0, i, { seed: x }, { seed: y }));

  if (lives === 1) {
    for (let round = 1; up.length > 1; round += 1) {
      const final = up.length === 2;
      up = pairs(up).map(([x, y], i) =>
        add(final ? 'final' : 'up', final ? 0 : round, i, { won: x }, { won: y }),
      );
    }
    return plan;
  }

  let down = pairs(up).map(([x, y], i) => add('down', 0, i, { lost: x }, { lost: y }));
  for (let round = 1; up.length > 1; round += 1) {
    up = pairs(up).map(([x, y], i) => add('up', round, i, { won: x }, { won: y }));
    const fallen = falls(up, round);
    down = down.map((x, i) => add('down', round * 2 - 1, i, { won: x }, { lost: fallen[i] ?? 0 }));
    if (down.length > 1) {
      down = pairs(down).map(([x, y], i) => add('down', round * 2, i, { won: x }, { won: y }));
    }
  }
  add('final', 0, 0, { won: up[0] ?? 0 }, { won: down[0] ?? 0 });
  return plan;
}

/** "Semi-final". The same words on the page, in the window and in Discord. */
export function cupMatchName(
  { part, round }: Pick<CupSpot, 'part' | 'round'>,
  players: number,
  lives: CupLives,
): string {
  if (part === 'final') return 'Final';
  /** People in this column of the upper bracket. */
  const left = sizeOf(players) / 2 ** round;
  if (lives === 1) return left === 4 ? 'Semi-final' : left === 8 ? 'Quarter-final' : `Round of ${left}`;
  if (part === 'up') return left === 2 ? 'Upper final' : `Upper bracket, round ${round + 1}`;
  const last = 2 * Math.log2(sizeOf(players)) - 3;
  return round === last ? 'Lower final' : `Lower bracket, round ${round + 1}`;
}

/** The matches somebody can come to from this one. */
export const cupAfter = (plan: readonly CupSpot[], no: number): CupSpot[] =>
  plan.filter(({ a, b }) =>
    [a, b].some((from) => ('won' in from ? from.won : 'lost' in from ? from.lost : 0) === no),
  );
