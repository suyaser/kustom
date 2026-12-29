import { createHash } from 'node:crypto';
import type { Role } from '@customs/core';
import { LANE_ORDER } from '../laneOrder';
import { personKey } from '../people/samePerson';

/**
 * Lanes that were never saved, for Fight Night. Pure.
 *
 * The client does not always say who stood where. The page then prints "Lane not known", and the fight is missing
 * from everything that is counted in lane. Most of those lanes are plain from the group's own rounds: how often this
 * person stood in each lane, and how often this champion did. Both are asked, because people here play odd champions
 * in odd lanes on purpose. Where the two do not point to one lane together, it stays unknown.
 *
 * - A saved lane is never changed by this. Only {@link BY_HAND} does that.
 * - Only saved lanes are evidence. A lane that was worked out here is none, and neither is one told by hand: it says
 *   what somebody did in that one round, not what they usually do.
 * - Only this page asks. The Rating, the MVP and the pages of before keep what was saved.
 * - It is said to be a guess (`Stood.guess`), and nothing is won or lost by one: the page prints it with a question
 *   mark, and neither a lane title nor the belt changes hands because of it.
 *
 * How sure that is, on 29 December 2026: every two known lanes of a side were hidden and asked for again, in all 309
 * sides that have five. Of the 3,090 it gave 2,787 back right and 2 wrong, and said nothing about 301. Asked about
 * the champion alone the same function had 4 wrong and 535 open, about the person alone 12 and 2,021.
 */

export interface LaneSeat {
  puuid: string;
  /** The Data Dragon key, `null` when the scoreboard never stored a champion. */
  champ: string | null;
  /** As the game page prints it: saved, or the last one that was left on the side. */
  role: Role | null;
}

export interface LaneRound {
  /** `games.id` */
  id: string;
  /** Blue and red. */
  sides: readonly (readonly LaneSeat[])[];
}

/** Where somebody stood. */
export interface Stood {
  role: Role;
  /** Worked out from the other rounds. Not one that was saved or told, nor the only one that was left on the side. */
  guess: boolean;
}

/**
 * What only the people who played can tell. It wins over everything, also over a saved lane: whoever was saved in
 * that lane then has the one that is left.
 */
export interface ByHand {
  /** SHA-256 (hex) of the round's id: this repo is public, and holds no real rounds. */
  round: string;
  /** Data Dragon key. It names the seat, so an entry for a champion that both sides played does nothing. */
  champ: string;
  lane: Role;
}

export const BY_HAND: readonly ByHand[] = [
  // Saved the wrong way round.
  { round: 'e16e36fc0b6a08b94d3939afe4251bf849a3c3586598445b2e3bdc995a176e3e', champ: 'Sett', lane: 'top' },
  { round: 'e16e36fc0b6a08b94d3939afe4251bf849a3c3586598445b2e3bdc995a176e3e', champ: 'Gragas', lane: 'mid' },
  { round: '4b2881ac5ffb58ee2d47ff68525f2cd1ffef6aa8c480b96a46eea7a583854415', champ: 'Illaoi', lane: 'top' },
  { round: '4b2881ac5ffb58ee2d47ff68525f2cd1ffef6aa8c480b96a46eea7a583854415', champ: 'Xerath', lane: 'mid' },
  // Never saved, and told by a player.
  { round: 'f125560f55a29441d407aad9ae6b3ef4a44a5e144321560ab6d9a2d5fb835f82', champ: 'Fizz', lane: 'mid' },
  {
    round: 'f453a472e8f15ca0971e8a912ddb48746f64cb6c073cdd0a42395095f9898ac8',
    champ: 'Nautilus',
    lane: 'mid',
  },
  // Never saved. The counts say the same today, but a few more rounds of somebody in another lane could open them again.
  { round: '2a7a8a87849dfbc42894bea2baad3a8cb29565414a802be02c0b4a5ec4c0e169', champ: 'Sivir', lane: 'adc' },
  { round: '2a7a8a87849dfbc42894bea2baad3a8cb29565414a802be02c0b4a5ec4c0e169', champ: 'Azir', lane: 'mid' },
  {
    round: '549f0544addd0c048d5733005fff8589176f66d4d849947c6bb3548f729058b6',
    champ: 'Morgana',
    lane: 'mid',
  },
];

/** Added to every lane of a count: never so far is not never. */
const UNSEEN = 0.5;
/** No lane counts for less than one round in twenty, so that no habit is ever proof on its own. */
const LEAST = 0.05;
/** The way that fits best has to weigh nineteen times as much as all the others together. */
const SURE = 0.95;
/**
 * Clearly at home in another open lane: so many times the share. It takes more from a person than from a champion,
 * because people change their lane far more often.
 */
const AT_HOME = { person: 10, champ: 4 };

type Counts = Readonly<Record<Role, number>>;
const NOTHING: Counts = { top: 0, jungle: 0, mid: 0, adc: 0, support: 0 };

interface Habits {
  person: Counts;
  champ: Counts;
}

interface Place extends LaneSeat {
  /** Whether `role` still is what was saved: then it is evidence. */
  saved: boolean;
}

/** The lane of everybody, by round and by puuid. Whoever is not in it stood in a lane that nobody knows. */
export function lanesOf(
  rounds: readonly LaneRound[],
  byHand: readonly ByHand[] = BY_HAND,
): ReadonlyMap<string, ReadonlyMap<string, Stood>> {
  const placed = rounds.map((round) => ({ id: round.id, sides: placesOf(round, byHand) }));
  const people = new Map<string, Counts>();
  const champs = new Map<string, Counts>();
  for (const { puuid, champ, role, saved } of placed.flatMap(({ sides }) => sides.flat())) {
    if (role === null || !saved) continue;
    count(people, personKey(puuid), role);
    if (champ !== null) count(champs, champ, role);
  }
  const habitsOf = ({ puuid, champ }: Place): Habits => ({
    person: people.get(personKey(puuid)) ?? NOTHING,
    champ: (champ === null ? undefined : champs.get(champ)) ?? NOTHING,
  });
  return new Map(
    placed.map(({ id, sides }) => [id, new Map(sides.flatMap((places) => lanesOfSide(places, habitsOf)))]),
  );
}

/** What was saved, with what was told by hand over it. */
function placesOf({ id, sides }: LaneRound, byHand: readonly ByHand[]): Place[][] {
  const round = createHash('sha256').update(id).digest('hex');
  const told = new Map<string, Role>();
  for (const { champ, lane } of byHand.filter((entry) => entry.round === round)) {
    const [seat, another] = sides.flat().filter((one) => one.champ === champ);
    if (seat !== undefined && another === undefined) told.set(seat.puuid, lane);
  }
  return sides.map((seats) => {
    const taken = new Set(seats.map(({ puuid }) => told.get(puuid)));
    return seats.map((seat): Place => {
      const role = told.get(seat.puuid);
      if (role !== undefined) return { ...seat, role, saved: false };
      return seat.role !== null && taken.has(seat.role)
        ? { ...seat, role: null, saved: false }
        : { ...seat, saved: true };
    });
  });
}

function count(all: Map<string, Counts>, key: string, lane: Role): void {
  const counts = all.get(key) ?? NOTHING;
  all.set(key, { ...counts, [lane]: counts[lane] + 1 });
}

function lanesOfSide(places: readonly Place[], habitsOf: (place: Place) => Habits): [string, Stood][] {
  const known = places.flatMap(({ puuid, role }): [string, Stood][] =>
    role === null ? [] : [[puuid, { role, guess: false }]],
  );
  const open = places.filter(({ role }) => role === null);
  const free = LANE_ORDER.filter((lane) => !known.some(([, { role }]) => role === lane));
  // Two saved in one lane: nothing can be said about who has the ones that are left.
  if (open.length !== free.length) return known;
  const way = clearWay(
    open.map((place) => ({ puuid: place.puuid, habits: habitsOf(place) })),
    free,
  );
  // One person and one lane left: that is no guess.
  return [
    ...known,
    ...way.map(([puuid, role]): [string, Stood] => [puuid, { role, guess: open.length > 1 }]),
  ];
}

interface Open {
  puuid: string;
  habits: Habits;
}

/**
 * The open lanes of one side, handed out together or not at all. Every way to do it weighs as much as the shares of
 * everybody in it, their own and their champion's. The heaviest one counts when it is {@link SURE}, and when nobody
 * in it is clearly at home in another of these lanes. One person and one lane belong together without any of that.
 */
function clearWay(open: readonly Open[], free: readonly Role[]): [string, Role][] {
  let all = 0;
  let best: { weight: number; way: [Open, Role][] } = { weight: 0, way: [] };
  for (const way of waysOf(open, free)) {
    const weight = way.reduce(
      (product, [{ habits }, lane]) => product * share(habits.person, lane) * share(habits.champ, lane),
      1,
    );
    all += weight;
    if (weight > best.weight) best = { weight, way };
  }
  if (best.weight <= SURE * all) return [];
  if (best.way.some(([{ habits }, lane]) => free.some((other) => atHome(habits, other, lane)))) return [];
  return best.way.map(([{ puuid }, lane]) => [puuid, lane]);
}

/** Every way to give each of these people one of these lanes: two for two people, six for three. */
function waysOf(open: readonly Open[], free: readonly Role[]): [Open, Role][][] {
  const [first, ...rest] = open;
  if (first === undefined) return [[]];
  return free.flatMap((lane) =>
    waysOf(
      rest,
      free.filter((other) => other !== lane),
    ).map((way): [Open, Role][] => [[first, lane], ...way]),
  );
}

/** How much of a count this lane is. */
function share(counts: Counts, lane: Role): number {
  const all = LANE_ORDER.reduce((sum, one) => sum + counts[one] + UNSEEN, 0);
  return Math.max(LEAST, (counts[lane] + UNSEEN) / all);
}

/** Whether the person or their champion belongs to `there` so much more that `here` cannot be taken for granted. */
function atHome({ person, champ }: Habits, there: Role, here: Role): boolean {
  return (
    share(person, there) >= AT_HOME.person * share(person, here) ||
    share(champ, there) >= AT_HOME.champ * share(champ, here)
  );
}
