import { describe, expect, it } from 'vitest';
import { type TileWall, tileWall } from './tiles';

/**
 * Where n champion squares stand on the stage (the mode page's wall): one answer for the 3D hall and for
 * the page's CSS. Checked for every count the wall can be asked for, in both shapes of screen.
 */

const COUNTS = Array.from({ length: 173 }, (_, index) => index + 1);
const SHAPES = [
  ['wide', false],
  ['tall', true],
] as const;
/** Room for rounding, far under anything a person could see. */
const SLACK = 1e-6;

/** How far the squares reach from the middle of the wall, edges included. */
function reach(wall: TileWall): { across: number; upDown: number } {
  const half = wall.size / 2;
  return {
    across: Math.max(0, ...wall.spots.map((spot) => Math.abs(spot.x) + half)),
    upDown: Math.max(0, ...wall.spots.map((spot) => Math.abs(spot.y) + half)),
  };
}

/** The smallest distance between the middles of two squares, across or up and down. */
function closest(wall: TileWall): number {
  let least = Number.POSITIVE_INFINITY;
  for (let a = 0; a < wall.spots.length; a += 1) {
    for (let b = a + 1; b < wall.spots.length; b += 1) {
      const one = wall.spots[a];
      const other = wall.spots[b];
      if (one === undefined || other === undefined) continue;
      const apart = Math.max(Math.hypot(one.x - other.x, one.z - other.z), Math.abs(one.y - other.y));
      if (apart < least) least = apart;
    }
  }
  return least;
}

describe.each(SHAPES)('tileWall on a %s screen', (_shape, portrait) => {
  it('places every square it is asked for, each once, at a real spot', () => {
    for (const count of COUNTS) {
      const wall = tileWall(count, portrait);
      expect(wall.spots, `${count}`).toHaveLength(count);
      expect(
        wall.spots.every((spot) => [spot.x, spot.y, spot.z, spot.ry].every(Number.isFinite)),
        `${count}`,
      ).toBe(true);
      expect(new Set(wall.spots.map((spot) => `${spot.x},${spot.y}`)).size, `${count}`).toBe(count);
    }
  });

  it('keeps every square inside its room, for 1 to 173 squares', () => {
    for (const count of COUNTS) {
      const wall = tileWall(count, portrait);
      expect(wall.size, `${count}`).toBeGreaterThan(0);
      const { across, upDown } = reach(wall);
      expect(across, `${count}: across`).toBeLessThanOrEqual(wall.width / 2 + SLACK);
      expect(upDown, `${count}: up and down`).toBeLessThanOrEqual(wall.height / 2 + SLACK);
      // The wall as it is laid out flat (the arc's own length on a wide screen): rows and columns fit.
      const rows = Math.ceil(count / wall.cols);
      expect(wall.cols * wall.size + (wall.cols - 1) * wall.gap, `${count}: columns`).toBeLessThanOrEqual(
        wall.width + SLACK,
      );
      expect(rows * wall.size + (rows - 1) * wall.gap, `${count}: rows`).toBeLessThanOrEqual(
        wall.height + SLACK,
      );
    }
  });

  it('never lets two squares touch', () => {
    for (const count of COUNTS.slice(1)) {
      const wall = tileWall(count, portrait);
      expect(closest(wall), `${count}`).toBeGreaterThan(wall.size);
    }
  });

  it('fills rows from the top, left to right, and centres a last row that is short', () => {
    for (const count of COUNTS) {
      const wall = tileWall(count, portrait);
      expect(
        wall.spots.every((spot, index) => spot.col === index % wall.cols),
        `${count}: columns in order`,
      ).toBe(true);
      expect(
        wall.spots.every(
          (spot, index) =>
            index < wall.cols || spot.y < (wall.spots[index - wall.cols]?.y ?? Number.NEGATIVE_INFINITY),
        ),
        `${count}: rows go down`,
      ).toBe(true);
      for (let start = 0; start < count; start += wall.cols) {
        const row = wall.spots.slice(start, start + wall.cols);
        // Each row sits in the middle of the wall, and reads left to right.
        expect(Math.abs(row.reduce((sum, spot) => sum + spot.x, 0)), `${count}: centred`).toBeLessThan(1e-6);
        expect(
          row.every((spot, at) => at === 0 || spot.x > (row[at - 1]?.x ?? Number.POSITIVE_INFINITY)),
          `${count}: left to right`,
        ).toBe(true);
      }
    }
  });

  it('never makes a square bigger for having more of them, and never bigger than a square may be', () => {
    const most = tileWall(1, portrait).size;
    let before = most;
    for (const count of COUNTS) {
      const { size } = tileWall(count, portrait);
      expect(size, `${count}`).toBeLessThanOrEqual(before + SLACK);
      before = size;
    }
    // The fewer there are the bigger they get, up to the most a square may be: five are as big as one.
    expect(tileWall(5, portrait).size).toBe(most);
  });
});

describe('the two shapes', () => {
  it('a wide wall is a gentle arc turned to face the middle; a tall one is flat', () => {
    for (const count of [5, 40, 173]) {
      for (const spot of tileWall(count, true).spots) {
        expect(spot.z).toBe(0);
        expect(Math.abs(spot.ry)).toBe(0);
      }
      for (const spot of tileWall(count, false).spots) {
        expect(spot.z).toBeGreaterThanOrEqual(0);
        // Left of the middle turns one way, right of it the other, and the middle not at all.
        if (Math.abs(spot.x) > 1e-9) expect(Math.sign(spot.ry)).toBe(-Math.sign(spot.x));
        else expect(Math.abs(spot.ry)).toBeLessThan(1e-9);
      }
    }
  });

  it('gives a phone taller squares to tap than a wide screen gives', () => {
    expect(tileWall(1, true).size).toBeGreaterThan(tileWall(1, false).size);
  });

  it('has nothing to place for no squares, and does not divide by them', () => {
    for (const portrait of [false, true]) {
      const wall = tileWall(0, portrait);
      expect(wall.spots).toEqual([]);
      expect(Number.isFinite(wall.size)).toBe(true);
      expect(wall.cols).toBeGreaterThanOrEqual(1);
    }
  });
});
