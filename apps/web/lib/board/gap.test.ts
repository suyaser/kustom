import { describe, expect, it } from 'vitest';
import { settlingRow, workedBoardRows, workedWindowRows } from '../testing/boardFixtures';
import { gapAbove } from './gap';

describe('gapAbove', () => {
  it('is the Rating to the row above on All time, and nothing for the first', () => {
    const rows = workedBoardRows();
    expect(gapAbove(rows, 0)).toBeNull();
    const by = (rows[0]?.rating ?? 0) - (rows[1]?.rating ?? 0);
    expect(gapAbove(rows, 1)).toBe(`${by} behind ${rows[0]?.name}`);
  });

  it('counts week points on a week, not the Rating', () => {
    const rows = workedWindowRows().map((row, index) => ({ ...row, points: 50 - index * 14 }));
    expect(gapAbove(rows, 3)).toBe(`14 behind ${rows[2]?.name}`);
  });

  it('says level on equal points', () => {
    const rows = workedWindowRows();
    expect(gapAbove(rows, 1)).toBe(`Level with ${rows[0]?.name}`);
  });

  it('has nothing for a row that is still settling', () => {
    const rows = workedBoardRows();
    const last = rows[rows.length - 1];
    if (last === undefined) throw new Error('no rows');
    expect(gapAbove([...rows.slice(0, -1), settlingRow(last, 4)], rows.length - 1)).toBeNull();
  });
});
