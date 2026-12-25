/**
 * Where n champion squares stand on the stage (the mode page's wall). One answer for the 3D hall and for
 * the page's own CSS, so a square and the button on it are always in the same spot. Units are the hall's.
 */
export interface TileSpot {
  x: number;
  y: number;
  z: number;
  /** The wall is a gentle arc on a wide screen: how far this square is turned. */
  ry: number;
  col: number;
}

export interface TileWall {
  /** The side of one square. */
  size: number;
  gap: number;
  cols: number;
  spots: TileSpot[];
  /** The middle of the wall in the hall. */
  y: number;
  z: number;
  /** The room it has. */
  width: number;
  height: number;
}

const ARC = 17;

export function tileWall(count: number, portrait: boolean): TileWall {
  const width = portrait ? 8.7 : 15.7;
  const height = portrait ? 9.5 : 3.9;
  const max = portrait ? 1.62 : 1.24;
  const gap = portrait ? 0.1 : 0.09;
  let size = 0;
  let cols = 1;
  for (let c = 1; c <= Math.max(1, count); c++) {
    const rows = Math.ceil(count / c);
    const fits = Math.min(max, (width - gap * (c - 1)) / c, (height - gap * (rows - 1)) / Math.max(1, rows));
    if (fits >= size - 1e-6) {
      size = fits;
      cols = c;
    }
  }
  const rows = Math.ceil(count / cols);
  const spots: TileSpot[] = [];
  for (let k = 0; k < count; k++) {
    const r = Math.floor(k / cols);
    const c = k % cols;
    const inRow = r === rows - 1 ? count - cols * r : cols;
    const x = (c - (inRow - 1) / 2) * (size + gap);
    const a = portrait ? 0 : x / ARC;
    spots.push({
      x: portrait ? x : ARC * Math.sin(a),
      y: ((rows - 1) / 2 - r) * (size + gap),
      z: portrait ? 0 : ARC * (1 - Math.cos(a)),
      ry: -a,
      col: c,
    });
  }
  return { size, gap, cols, spots, y: portrait ? 5.35 : 3.55, z: portrait ? -5.2 : 6, width, height };
}
