import type { CupMatch, CupView } from '@customs/core';
import { describe, expect, it } from 'vitest';
import { busy, inFront, posters, running, shown, toGo, word } from '../../../fight/duel/cup-state';

const NOW = 1_798_750_000_000,
  SEC = 1000,
  MIN = 60 * SEC,
  HOUR = 60 * MIN;

const match = (no: number, a: string | null, b: string | null, more: Partial<CupMatch> = {}): CupMatch => ({
  no,
  part: 'up',
  round: 1,
  spot: no,
  a: { seed: 1 },
  b: { seed: 2 },
  name: `Match ${no}`,
  who: { a, b },
  empty: { a: false, b: false },
  duel: a && b ? `duel-${no}` : null,
  score: { a: 0, b: 0 },
  won: null,
  how: null,
  at: null,
  puts: false,
  ...more,
});
const cup = (more: Partial<CupView>): CupView =>
  ({
    id: 'cup',
    no: 1,
    step: 'on',
    since: NOW - HOUR,
    until: null,
    least: 3,
    players: [{ who: 'ann' }, { who: 'bob' }, { who: 'cem' }],
    matches: [],
    won: null,
    ...more,
  }) as unknown as CupView;
const open = (wait: number): CupView => cup({ step: 'open', until: NOW + wait });
const over = (ago: number): CupView => cup({ step: 'done', since: NOW - ago, won: 'ann' });

describe('the tournament in the small window', () => {
  it('has a side from the moment it is opened until the next morning, and none once it is called off', () => {
    expect(shown(open(24 * HOUR), NOW)).toBe(true);
    expect(shown(cup({}), NOW)).toBe(true);
    expect(shown(over(11 * HOUR), NOW)).toBe(true);
    expect(shown(over(13 * HOUR), NOW)).toBe(false);
    expect(shown(cup({ step: 'off' }), NOW)).toBe(false);
  });

  it('comes to the front by itself an hour before the start, while it is on, and until everybody has seen who won it', () => {
    expect(inFront(open(61 * MIN), NOW)).toBe(false);
    expect(inFront(open(59 * MIN), NOW)).toBe(true);
    // the start is due and the server has not said so yet
    expect(inFront(open(-SEC), NOW)).toBe(true);
    expect(inFront(cup({}), NOW)).toBe(true);
    expect(inFront(over(29 * MIN), NOW)).toBe(true);
    expect(inFront(over(31 * MIN), NOW)).toBe(false);
    expect(inFront(cup({ step: 'off' }), NOW)).toBe(false);
  });

  it('says at the foot of the window how many are in, then how many matches are on, then that it is won', () => {
    expect(word(open(HOUR))).toBe('3 in');
    expect(word(cup({ matches: [match(1, 'ann', 'bob'), match(2, 'cem', null)] }))).toBe('1 on');
    expect(word(cup({ matches: [match(1, 'ann', null)] }))).toBe('it is on');
    expect(word(over(0))).toBe('won');
    expect(word(cup({ step: 'done', won: null }))).toBe('over');
  });

  it('counts a match as on only when both are known and nobody has won it', () => {
    const it = cup({
      matches: [
        match(1, 'ann', 'bob', { how: 'played', won: 'a', at: NOW }),
        match(2, 'cem', 'dan'),
        match(3, 'ann', null),
        match(4, null, null, { how: 'free' }),
      ],
    });
    expect(running(it).map(({ no }) => no)).toEqual([2]);
    expect(toGo(it)).toBe(2);
    expect(running({ ...it, step: 'done' })).toEqual([]);
  });
});

describe('the posters over the bracket', () => {
  const list = (me: string | null, at: number, now = NOW): number[] =>
    posters(
      cup({
        matches: [
          match(1, 'ann', 'bob', { how: 'played', won: 'a', at }),
          match(2, 'cem', 'dan'),
          match(3, 'eve', 'fay'),
          match(4, 'ann', null),
        ],
      }),
      me,
      now,
    ).map(({ no }) => no);

  it('show the match of whoever looks first, and everybody else in the order of the bracket', () => {
    expect(list(null, 0)).toEqual([2, 3]);
    expect(list('fay', 0)).toEqual([3, 2]);
  });

  it('keep one that has just been decided for twelve seconds, where it was', () => {
    expect(list(null, NOW - 11 * SEC)).toEqual([1, 2, 3]);
    expect(list('fay', NOW - 11 * SEC)).toEqual([3, 1, 2]);
    expect(list(null, NOW - 13 * SEC)).toEqual([2, 3]);
    // the clock of the window runs a little behind the server
    expect(list(null, NOW + 5 * SEC)).toEqual([1, 2, 3]);
  });

  it('never show one that nobody played', () => {
    const it = cup({ matches: [match(1, 'ann', null, { how: 'free', won: 'a', at: NOW })] });
    expect(posters(it, 'ann', NOW)).toEqual([]);
  });
});

describe('when the window has to look by the second', () => {
  it('in the last three minutes before the start and while a result is still up', () => {
    expect(busy(open(4 * MIN), NOW)).toBe(false);
    expect(busy(open(2 * MIN), NOW)).toBe(true);
    const told = (ago: number) =>
      cup({ matches: [match(1, 'ann', 'bob', { how: 'played', won: 'a', at: NOW - ago })] });
    // a little longer than the result is up, so that it does go away
    expect(busy(told(13 * SEC), NOW)).toBe(true);
    expect(busy(told(15 * SEC), NOW)).toBe(false);
    expect(busy(over(0), NOW)).toBe(false);
  });
});
