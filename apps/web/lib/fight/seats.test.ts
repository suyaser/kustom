import { describe, expect, it } from 'vitest';
import { DRAW_IS_NEWS_MS, drawIsNews, picksOf, type Sitter, sitsAs, sittingOf } from './seats';

const FIVE = ['a', 'b', 'c', 'd', 'e'];
const OTHERS = ['v', 'w', 'x', 'y', 'z'];

function sitter(puuid: string, side: Sitter['side'], isSpectator = false): Sitter {
  return { puuid, side, isSpectator };
}

const TEN: Sitter[] = [
  ...FIVE.map((puuid) => sitter(puuid, 100)),
  ...OTHERS.map((puuid) => sitter(puuid, 200)),
];

describe('sittingOf', () => {
  it('is the two sides of the League lobby, in join order', () => {
    expect(sittingOf(TEN)).toEqual({ blue: FIVE, red: OTHERS });
  });

  it('leaves out whoever watches or has no side', () => {
    const more = [...TEN, sitter('watcher', null, true), sitter('odd', 100, true), sitter('unplaced', null)];
    expect(sittingOf(more)).toEqual({ blue: FIVE, red: OTHERS });
  });

  it('is nothing until it is five and five', () => {
    expect(sittingOf([])).toBeNull();
    expect(sittingOf(TEN.slice(0, 9))).toBeNull();
    // Ten people, one of them on the wrong side: they are in the middle of making the teams.
    expect(sittingOf([...TEN.slice(0, 9), sitter('z', 100)])).toBeNull();
  });
});

describe('picksOf', () => {
  const member = (puuid: string, lobbyRole?: 'top' | 'jungle' | 'mid' | 'adc' | 'support' | null) => ({
    puuid,
    isSpectator: false,
    lobbyRole,
  });

  it('is the lane number of the role each of them picked in the League lobby', () => {
    const five = [member('a', 'support'), member('b', 'top'), member('c', 'adc'), member('d', 'mid')];
    expect([...picksOf([...five, member('e', 'jungle')])]).toEqual([
      ['a', 4],
      ['b', 0],
      ['c', 3],
      ['d', 2],
      ['e', 1],
    ]);
  });

  it('keeps the same role twice: who really plays it is not for the server to say', () => {
    expect([...picksOf([member('a', 'mid'), member('b', 'mid')]).values()]).toEqual([2, 2]);
  });

  it('leaves out whoever picked none, is not told, or watches', () => {
    const watcher = { ...member('w', 'top'), isSpectator: true };
    expect(picksOf([member('a', null), member('b'), watcher]).size).toBe(0);
  });
});

describe('sitsAs', () => {
  const drawn = { blue: FIVE, red: OTHERS };

  it('knows the draw whatever the order they joined in', () => {
    expect(sitsAs({ blue: [...FIVE].reverse(), red: OTHERS }, drawn)).toBe('drawn');
  });

  it('knows the same two teams on swapped sides', () => {
    expect(sitsAs({ blue: OTHERS, red: FIVE }, drawn)).toBe('swapped');
  });

  it('says no when one pair changed teams', () => {
    expect(sitsAs({ blue: ['a', 'b', 'c', 'd', 'z'], red: ['v', 'w', 'x', 'y', 'e'] }, drawn)).toBeNull();
  });
});

describe('drawIsNews', () => {
  const now = new Date('2026-12-26T22:00:00.000Z');
  const ago = (ms: number): string => new Date(now.getTime() - ms).toISOString();

  it('keeps a draw up for its first moments only', () => {
    expect(drawIsNews(ago(0), now)).toBe(true);
    expect(drawIsNews(ago(DRAW_IS_NEWS_MS - 1), now)).toBe(true);
    expect(drawIsNews(ago(DRAW_IS_NEWS_MS), now)).toBe(false);
  });

  it('takes a time it cannot read for an old draw', () => {
    expect(drawIsNews(null, now)).toBe(false);
    expect(drawIsNews('soon', now)).toBe(false);
  });
});
