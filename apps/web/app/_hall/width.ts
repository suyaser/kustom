/**
 * How wide a name is in the display face (weight 800), in ems, so a long one can be set smaller before it
 * is drawn: no measuring in the browser, and the server's first paint is already right.
 */
const WIDTHS: readonly (readonly [number, string])[] = [
  [0.12, ' '],
  [0.19, "'ijl()IJ[]|"],
  [0.23, '!.:{},;`'],
  [0.29, 'fr/\\t'],
  [0.34, '*-"Lsz'],
  [0.36, '1?F^_acgy'],
  [0.38, '237ESTZbdehknopquvx'],
  [0.42, '5P#+04689<=>ABRXY~'],
  [0.45, '$CDKV&GHNOQU'],
  [0.56, 'wMm'],
  [0.63, 'W@%'],
];
const BY_LETTER = new Map(WIDTHS.flatMap(([width, letters]) => [...letters].map((one) => [one, width])));

export function textWidth(text: string): number {
  let sum = 0;
  for (const letter of text) {
    // Accents and Greek or Cyrillic run a little wide; a CJK letter is a full square.
    sum += BY_LETTER.get(letter) ?? ((letter.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.45);
  }
  return Math.round(sum * 100) / 100;
}
