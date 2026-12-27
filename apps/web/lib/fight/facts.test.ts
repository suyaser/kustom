import { describe, expect, it } from 'vitest';
import { rosterFor, tenPlayerGame } from '../testing/statsFixtures';
import { packFightFacts } from './facts';

/** Newest first, as the stats loader answers. */
const GAMES = ['third', 'second', 'first'].map((id, index) =>
  tenPlayerGame({ id, at: `2026-09-${14 - index}T20:00:00Z`, lcuGameId: String(3 - index), winner: 100 }),
);

function pack(stamps: { voided?: string[]; other?: string[] }) {
  return packFightFacts({
    games: GAMES,
    players: rosterFor(GAMES),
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
});
