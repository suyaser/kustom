// When a tournament starts: the usual hours, any other one within two weeks, and how a moment is said. Everything here is in the
// time of whoever looks at it.
import { CUP_SIGN_UP_MS } from '../../../packages/core/src/duel/cup-model';

const MIN = 60_000,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR,
  FIVE = 5 * MIN;
/** Before six in the morning it is still the night of the day before. */
const DAWN = 6;

const midnight = (at: number): number => new Date(at).setHours(0, 0, 0, 0);
const plus = (at: number, days: number): number => {
  const day = new Date(at);
  return day.setDate(day.getDate() + days);
};
const isNight = (at: number): boolean => new Date(at).getHours() < DAWN;
/** The day whose evening or night it is: midnight on New Year's Eve belongs to the 31st. */
export const eveOf = (at: number): number => midnight(isNight(at) ? plus(at, -1) : at);

const say = (at: number, how: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', how).format(at);
const dated = (at: number): string => say(at, { weekday: 'long', day: 'numeric', month: 'long' });
/** "00:00" */
export const clockOf = (at: number): string => say(at, { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * The day and the hour somebody has to be there: "Today" and "21:00". Midnight is "Tonight" and not "Tomorrow": whoever
 * reads that comes a day late.
 */
export function cupWhen(at: number, now: number): { day: string; time: string } {
  const eve = eveOf(at),
    days = Math.round((eve - midnight(now)) / DAY),
    time = clockOf(at);
  if (!isNight(at)) return { day: days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : dated(at), time };
  // after midnight "tonight" can only be the night that is still on
  if (isNight(now) ? days < 0 : days === 0) return { day: 'Tonight', time };
  if (days === 1 && !isNight(now)) return { day: 'Tomorrow night', time };
  return { day: nightOf(eve), time };
}
const nightOf = (eve: number): string =>
  `${say(eve, { weekday: 'long' })} night, ${say(eve, { day: 'numeric', month: 'long' })}`;
/** The same with its date, whenever it is. */
export const exactly = (at: number): string =>
  `${isNight(at) ? nightOf(eveOf(at)) : dated(at)}, ${clockOf(at)}`;

/* ------------------------------------------------------------------ what can be chosen */

/** `is`: as it stands, when somebody edits one. `own`: any other day and hour. */
export type StartId = 'is' | 'hour' | 'tonight' | 'midnight' | 'tomorrow' | 'days' | 'own';
export interface Start {
  id: StartId;
  at: number;
  /** Of `own`: the evening it is meant for. It outlives the hours somebody passes through while they type. */
  eve?: number;
}
const NAMES: Record<Exclude<StartId, 'own'>, string> = {
  is: 'As it is',
  hour: 'In 1 hour',
  tonight: 'Tonight',
  midnight: 'Midnight',
  tomorrow: 'Tomorrow',
  days: 'In 3 days',
};
export const startName = (id: StartId): string => (id === 'own' ? 'Another time' : NAMES[id]);

/** In an hour, on the next full five minutes. */
const inAnHour = (now: number): Start => ({ id: 'hour', at: Math.ceil((now + HOUR) / FIVE) * FIVE });
/** The usual ones: in an hour, at nine in the evening or at midnight where the visitor lives. The next one first. */
export function usualStarts(now: number): Start[] {
  const nine = (days: number): number => new Date(plus(now, days)).setHours(21, 0, 0, 0),
    tonight = nine(0),
    twelve = midnight(plus(now, 1));
  const all: Start[] = [
    inAnHour(now),
    ...(tonight - now >= HOUR ? [{ id: 'tonight' as const, at: tonight }] : []),
    ...(twelve - now >= 15 * MIN ? [{ id: 'midnight' as const, at: twelve }] : []),
    { id: 'tomorrow', at: nine(1) },
    { id: 'days', at: nine(3) },
  ];
  return all.sort((x, y) => x.at - y.at);
}
/** Tonight when nobody has chosen anything. Too late for tonight: in an hour. */
export const firstStart = (now: number): Start =>
  usualStarts(now).find(({ id }) => id === 'tonight') ?? inAnHour(now);
/** What was chosen, as it stands by now: an hour from now moves along, everything else stays where it was put. */
export const startNow = (start: Start, now: number): Start => (start.id === 'hour' ? inAnHour(now) : start);

/** Every day on which it can start at this hour ("00:00"): from ten minutes to two weeks from now. */
export function daysFor(time: string, now: number): number[] {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return Array.from({ length: 16 }, (_, i) => new Date(plus(now, i)).setHours(h, m, 0, 0)).filter(
    (at) => at - now >= CUP_SIGN_UP_MS[0] && at - now <= CUP_SIGN_UP_MS[1],
  );
}
/** At this hour of this evening or night. When that is over: the next time the clock shows it. */
export function startAt(time: string, eve: number, now: number): Start {
  const all = daysFor(time, now);
  return { id: 'own', at: all.find((at) => eveOf(at) === eve) ?? all[0] ?? inAnHour(now).at, eve };
}
