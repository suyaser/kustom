// The booth, behind one door: the count, the marked posters, and what flies. Everything is drawn by booth/booth.ts.
import * as real from '../booth/booth';
export type { Booth, EndReport, Frame, Item, Mark, Poster, Target } from '../booth/booth';
export { Air } from '../booth/booth';
export const { addMarks, chip, loadBooth, mountBooth, pack, plate, printCard, stampAll, still, tag, unpack } =
  real;
