import { renderWebName } from '../tonight/copy';
import type { BoardRow } from './types';

/**
 * `14 behind Mo` (login-incentives #5): how far a ranked row is from the one above it, in the number
 * the board is sorted on (week points on a week, the Rating on All time). `null` for the first row and
 * in the settling section, which has no ranks. Only meaningful in the board's own order.
 */
export function gapAbove(rows: readonly BoardRow[], index: number): string | null {
  const row = rows[index];
  const above = rows[index - 1];
  if (row === undefined || above === undefined || row.settling) return null;
  const by = (above.points ?? above.rating) - (row.points ?? row.rating);
  const name = `${renderWebName(above.name)}${above.nameSuffix == null ? '' : ` ${above.nameSuffix}`}`;
  return by <= 0 ? `Level with ${name}` : `${by} behind ${name}`;
}
