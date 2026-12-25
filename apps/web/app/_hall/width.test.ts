import { describe, expect, it } from 'vitest';
import { textWidth } from './width';

/**
 * How wide a name is in the display face, in ems, worked out before anything is drawn, so a long name
 * is set smaller on the server's first paint and nothing runs off a panel.
 */

const LOWER = 'abcdefghijklmnopqrstuvwxyz';

describe('textWidth', () => {
  it('is nothing for nothing', () => {
    expect(textWidth('')).toBe(0);
  });

  it('grows with every letter added, whatever the letter', () => {
    for (const name of [
      'Jinxed Lad Who Wanders',
      'SYNDROMEAXESXXXX',
      'Ramzyinhović',
      '1sec Reloading (2) #EUW',
      'iiii llll',
    ]) {
      let before = 0;
      for (let length = 1; length <= name.length; length += 1) {
        const now = textWidth(name.slice(0, length));
        expect(now, name.slice(0, length)).toBeGreaterThan(before);
        before = now;
      }
    }
  });

  it('grows in step with length: twice the letters, twice the width', () => {
    for (const letter of ['a', 'W', 'i', ' ', '7']) {
      const one = textWidth(letter);
      for (const times of [2, 5, 16]) expect(textWidth(letter.repeat(times))).toBeCloseTo(one * times, 1);
    }
  });

  it('is wider for capitals: no capital is narrower than its small letter, and a name in capitals is wider', () => {
    for (const letter of LOWER) {
      expect(textWidth(letter.toUpperCase()), letter).toBeGreaterThanOrEqual(textWidth(letter));
    }
    expect(textWidth(LOWER.toUpperCase())).toBeGreaterThan(textWidth(LOWER));
    for (const name of ['syndromeaxesxxxx', 'theshadowreaper', 'khokha', 'manooooooooo']) {
      expect(textWidth(name.toUpperCase()), name).toBeGreaterThan(textWidth(name));
    }
  });

  it('knows a thin letter from a wide one', () => {
    expect(textWidth('i')).toBeLessThan(textWidth('n'));
    expect(textWidth('n')).toBeLessThan(textWidth('m'));
    expect(textWidth('m')).toBeLessThan(textWidth('W'));
    expect(textWidth(' ')).toBeLessThan(textWidth('i'));
    expect(textWidth('llll')).toBeLessThan(textWidth('WW'));
  });

  it('gives a letter it does not know a middling width, and a CJK letter a full square', () => {
    for (const letter of ['é', 'ć', 'Ω', 'ж', 'ß']) {
      expect(textWidth(letter), letter).toBeGreaterThanOrEqual(textWidth('n'));
      expect(textWidth(letter), letter).toBeLessThan(1);
    }
    expect(textWidth('龍')).toBe(1);
    expect(textWidth('한글')).toBe(2);
    // One letter outside the first plane is one letter, not two halves.
    expect(textWidth('𠮷')).toBe(1);
  });

  it('answers in hundredths of an em, so the server and the browser print the same number', () => {
    for (const name of ['Theo', 'Jinxed Lad Who Wanders', 'H4RDC0R33', 'PRT Khokha']) {
      const width = textWidth(name);
      expect(Math.abs(width * 100 - Math.round(width * 100))).toBeLessThan(1e-9);
      expect(textWidth(name)).toBe(width);
    }
  });
});
