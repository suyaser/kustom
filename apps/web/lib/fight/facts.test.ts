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
});
