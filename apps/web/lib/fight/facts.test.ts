import { describe, expect, it } from 'vitest';
import {
  rosterFor,
  scoredSeats,
  statsGame,
  tenPlayerGame,
  withoutAwardColumns,
} from '../testing/statsFixtures';
import { packFightFacts } from './facts';

/** Newest first, as the stats loader answers. */
const GAMES = ['third', 'second', 'first'].map((id, index) =>
  tenPlayerGame({ id, at: `2026-09-${14 - index}T20:00:00Z`, lcuGameId: String(3 - index), winner: 100 }),
);

function pack(stamps: { voided?: string[]; other?: string[] }, games = GAMES) {
  return packFightFacts({
    games,
    players: rosterFor(games),
    board: [],
    labels: new Map(),
    voided: new Set(stamps.voided),
    other: new Set(stamps.other),
    timeZone: 'Africa/Cairo',
  }).rounds;
}

describe('packFightFacts', () => {
  it('marks the rounds that were not played in Fearless, and says nothing of the rest', () => {
    const rounds = pack({ other: ['second'] });
    expect(rounds.map((round) => round[0])).toEqual(['first', 'second', 'third']);
    expect(rounds.map((round) => round[7])).toEqual([undefined, 1, undefined]);
    expect(rounds.map((round) => round.length)).toEqual([7, 8, 7]);
  });

  it('keeps what a voided round is apart from how it was played', () => {
    const rounds = pack({ voided: ['first', 'second'], other: ['second'] });
    expect(rounds.map((round) => round[5] === 2)).toEqual([true, true, false]);
    expect(rounds.map((round) => round[7])).toEqual([undefined, 1, undefined]);
  });

  describe('the performance score of a row', () => {
    const game = statsGame({ id: 'scored', at: '2026-09-14T20:00:00Z', winner: 100, ...scoredSeats() });
    const rowsOf = (one: typeof game) => pack({}, [one])[0]?.[6] ?? [];

    it('is the one the MVP and the ACE are named by', () => {
      const rows = rowsOf(game);
      expect(rows).toHaveLength(10);
      for (const [mark, side] of [
        [1, 0],
        [2, 1],
      ]) {
        const five = rows.filter((row) => row[1] === side);
        const best = Math.max(...five.map((row) => row[13] ?? -1));
        expect(five.find((row) => row[12] === mark)?.[13]).toBe(best);
      }
    });

    it('is left out for somebody whose lane is not known, and the other nine keep theirs', () => {
      const all = new Map(rowsOf(game).map((row) => [row[0], row]));
      // Two of one side without a lane: with only one missing the page works it out.
      const hidden = new Set(['u-hana', 'u-iris']);
      const rows = rowsOf({
        ...game,
        rows: game.rows.map((row) => (hidden.has(row.puuid) ? { ...row, role: null } : row)),
      });
      for (const row of rows) {
        const lane = row[2];
        expect(row[13]).toBe(
          lane === -1 ? null : lane === all.get(row[0])?.[2] ? all.get(row[0])?.[13] : row[13],
        );
      }
      expect(rows.filter((row) => row[13] !== null).length).toBeGreaterThanOrEqual(8);
    });

    it('is left out when the round has no numbers for it', () => {
      expect(rowsOf(withoutAwardColumns(game)).map((row) => row[13])).toEqual(Array(10).fill(null));
    });
  });

  describe('lanes that were never saved', () => {
    const round = (id: string, day: number, unsaved: readonly string[] = []) => {
      const game = statsGame({ id, at: `2026-09-${day}T20:00:00Z`, winner: 100, ...scoredSeats() });
      const hidden = new Set(unsaved);
      return {
        ...game,
        rows: game.rows.map((row) => (hidden.has(row.puuid) ? { ...row, role: null } : row)),
      };
    };
    /** The same ten people in the same lanes, in eight rounds before the one that is asked about. */
    const habits = Array.from({ length: 8 }, (_, index) => round(`before-${index}`, 10 + index));
    const last = (game: ReturnType<typeof round>, before = habits) => {
      const facts = pack({}, [game, ...[...before].reverse()]);
      return facts.at(-1)?.[6] ?? [];
    };

    it('come from the rounds of everybody, with the score that belongs to them', () => {
      const known = last(round('asked', 20));
      const rows = last(round('asked', 20, ['u-hana', 'u-omar', 'u-mira', 'u-rami']));
      expect(rows.map((row) => row[2] % 5)).toEqual([0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
      expect(rows.map((row) => [row[0], row[2] % 5, row[13]])).toEqual(
        known.map((row) => [row[0], row[2], row[13]]),
      );
    });

    it('say that they are a guess, but not the only one that is left on a side', () => {
      const guesses = (...unsaved: string[]) =>
        last(round('asked', 20, unsaved)).flatMap((row) => (row[2] > 4 ? [row[2] - 5] : []));
      expect(guesses()).toEqual([]);
      expect(guesses('u-hana')).toEqual([]);
      expect(guesses('u-hana', 'u-omar')).toEqual([0, 2]);
    });

    it('leave the MVP and the ACE as the game page has them: nobody, where a lane was never saved', () => {
      expect(last(round('asked', 20)).map((row) => row[12])).toContain(1);
      const rows = last(round('asked', 20, ['u-hana', 'u-omar']));
      expect(rows.map((row) => row[12])).toEqual(Array(10).fill(0));
    });

    it('stay unknown, and at the end of their side, while there is nothing to go by', () => {
      const rows = last(round('asked', 20, ['u-hana', 'u-omar']), []);
      expect(rows.map((row) => row[2])).toEqual([1, 3, 4, -1, -1, 0, 1, 2, 3, 4]);
      expect(rows.filter((row) => row[2] === -1).map((row) => row[13])).toEqual([null, null]);
    });
  });
});
