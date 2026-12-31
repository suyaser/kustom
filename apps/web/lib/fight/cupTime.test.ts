import { describe, expect, it } from 'vitest';
import {
  cupWhen,
  daysFor,
  eveOf,
  exactly,
  firstStart,
  startAt,
  startNow,
  usualStarts,
} from '../../../fight/duel/cup-time';

/** December 2026 where the test runs, so it says the same in every time zone. The 32nd is New Year's Day, a Friday. */
const on = (day: number, hour: number, minute = 0): number => new Date(2026, 11, day, hour, minute).getTime();
const EVENING = on(31, 22, 2);
const ids = (now: number): string[] => usualStarts(now).map(({ id }) => id);

describe('how the start of a tournament is said', () => {
  it.each([
    [on(31, 23), 'Today', '23:00'],
    [on(32, 0), 'Tonight', '00:00'],
    [on(32, 1, 30), 'Tonight', '01:30'],
    [on(32, 6), 'Tomorrow', '06:00'],
    [on(32, 21), 'Tomorrow', '21:00'],
    [on(33, 0), 'Tomorrow night', '00:00'],
    [on(34, 0, 30), 'Saturday night, 2 January', '00:30'],
    [on(34, 21), 'Sunday 3 January', '21:00'],
  ])('in the evening: %#', (at, day, time) => {
    expect(cupWhen(at, EVENING)).toEqual({ day, time });
  });

  it.each([
    [on(32, 2), 'Tonight'],
    [on(32, 21), 'Today'],
    [on(33, 0), 'Friday night, 1 January'],
    [on(33, 21), 'Tomorrow'],
    [on(34, 0), 'Saturday night, 2 January'],
  ])('after midnight, when "tonight" is the night that is still on: %#', (at, day) => {
    expect(cupWhen(at, on(32, 0, 30)).day).toBe(day);
  });

  it('with its date, whenever it is', () => {
    expect(exactly(on(32, 0))).toBe('Thursday night, 31 December, 00:00');
    expect(exactly(on(32, 21))).toBe('Friday 1 January, 21:00');
  });
});

describe('the starts to choose from', () => {
  it('has midnight, in the order of the clock, and none that is too close', () => {
    expect(ids(on(31, 10))).toEqual(['hour', 'tonight', 'midnight', 'tomorrow', 'days']);
    expect(ids(EVENING)).toEqual(['hour', 'midnight', 'tomorrow', 'days']);
    expect(ids(on(31, 23, 30))).toEqual(['midnight', 'hour', 'tomorrow', 'days']);
    expect(ids(on(31, 23, 50))).toEqual(['hour', 'tomorrow', 'days']);
    expect(usualStarts(EVENING).map(({ at }) => at)).toEqual([
      on(31, 23, 5),
      on(32, 0),
      on(32, 21),
      on(34, 21),
    ]);
  });

  it('is tonight at nine when nobody chooses, and in an hour when that is too late', () => {
    expect(firstStart(on(31, 10))).toEqual({ id: 'tonight', at: on(31, 21) });
    expect(firstStart(EVENING)).toEqual({ id: 'hour', at: on(31, 23, 5) });
  });

  it('only "in an hour" moves along with the clock', () => {
    const [hour, twelve] = usualStarts(EVENING);
    expect(hour && startNow(hour, on(31, 22, 20)).at).toBe(on(31, 23, 20));
    expect(twelve && startNow(twelve, on(31, 23, 58)).at).toBe(on(32, 0));
  });
});

describe('any other day and hour', () => {
  it('is the evening it was meant for, whatever somebody passes through while they type', () => {
    const eve = eveOf(on(31, 23));
    // From 11 PM over noon to midnight, as a browser with AM and PM lets them type it.
    expect(startAt('12:00', eve, EVENING)).toEqual({ id: 'own', at: on(32, 12), eve });
    expect(startAt('00:00', eve, EVENING)).toEqual({ id: 'own', at: on(32, 0), eve });
    expect(startAt('22:30', eve, EVENING).at).toBe(on(31, 22, 30));
    expect(startAt('00:00', eveOf(on(32, 21)), EVENING).at).toBe(on(33, 0));
  });

  it('is never sooner than in ten minutes, and never later than in two weeks', () => {
    expect(daysFor('00:00', EVENING)).toHaveLength(14);
    expect(daysFor('00:00', EVENING)[0]).toBe(on(32, 0));
    expect(daysFor('00:00', on(31, 23, 51))[0]).toBe(on(33, 0));
    expect(daysFor('22:12', EVENING)).toEqual(Array.from({ length: 14 }, (_, i) => on(31 + i, 22, 12)));
    expect(daysFor('22:02', EVENING).at(-1)).toBe(on(45, 22, 2));
  });
});
