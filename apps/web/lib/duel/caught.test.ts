import { readFileSync } from 'node:fs';
import { companionGameParticipantSchema } from '@customs/db/schemas';
import { describe, expect, it } from 'vitest';
import { caughtGameOf } from './caught';

const FIXTURE = new URL('../../../../packages/lcu/fixtures/16.17/eog-stats-block.json', import.meta.url);
const { body: RECORDED } = JSON.parse(readFileSync(FIXTURE, 'utf8'));

interface Numbers {
  firstBloodKill?: number;
  firstTowerKill?: number;
  turretsLost?: number;
}
type Block = Parameters<typeof caughtGameOf>[1];
const playing = (puuid: string, side: 100 | 200, championId: number, cs: number) =>
  companionGameParticipantSchema.parse({ puuid, side, championId, cs });

/** One against one, made of the recorded 16.17 block, so the numbers are looked for under the client's own names. */
function block(ann: Numbers = {}, bob: Numbers = {}, more: Partial<Block> = {}): Block {
  const [player] = RECORDED.teams[0].players;
  const none = { firstBloodKill: 0, firstTowerKill: 0, turretsLost: 0 };
  const team = (teamId: number, puuid: string, numbers: Numbers) => ({
    teamId,
    players: [{ ...player, puuid, stats: { ...player.stats, ...none, ...numbers } }],
  });
  return {
    winningSide: 100,
    startedAt: '2026-12-10T18:00:00.000Z',
    durationS: 400,
    participants: [playing('ann', 100, 266, 61), playing('bob', 200, 103, 104)],
    raw: { ...RECORDED, teams: [team(100, 'ann', ann), team(200, 'bob', bob)] },
    ...more,
  };
}
const sides = (ann: Numbers, bob: Numbers) => caughtGameOf('g', block(ann, bob))?.sides;

describe('caughtGameOf', () => {
  it('has the two with their champions by the page’s key, their CS, and when it was', () => {
    const start = Date.parse('2026-12-10T18:00:00Z');
    expect(caughtGameOf('g', block({ firstBloodKill: 1 }))).toEqual({
      id: 'g',
      startedAt: start,
      endedAt: start + 400_000,
      seconds: 400,
      sides: [
        { who: 'ann', champ: 'Aatrox', won: true, firstBlood: true, tower: false, cs: 61 },
        { who: 'bob', champ: 'Ahri', won: false, firstBlood: false, tower: false, cs: 104 },
      ],
    });
  });

  it('gives the tower to whoever took the first one, and else to whoever did not lose it', () => {
    expect(sides({ firstTowerKill: 1, turretsLost: 1 }, { turretsLost: 1 })).toMatchObject([
      { tower: true },
      { tower: false },
    ]);
    // The minions had it.
    expect(sides({ turretsLost: 1 }, {})).toMatchObject([{ tower: false }, { tower: true }]);
  });

  it('is nothing without two people on two sides, or without the numbers', () => {
    const { participants, raw } = block();
    const [ann, bob] = participants;
    const [blue, red] = (raw as typeof RECORDED).teams;
    if (!ann || !bob) throw new Error('two played');
    const bot = { ...red, players: [...red.players, { ...red.players[0], puuid: 'a-bot' }] };
    const others: Partial<Block>[] = [
      { participants: [ann] },
      { participants: [ann, bob, playing('cat', 200, 103, 104)] },
      { participants: [ann, { ...bob, side: 100 }] },
      { raw: { teams: [blue, bot] } },
      { raw: { teams: [blue, { ...red, players: [{ puuid: 'bob', stats: {} }] }] } },
      { raw: { teams: [blue, { ...red, players: [{ ...red.players[0], puuid: 'cat' }] }] } },
      { raw: {} },
    ];
    for (const more of others) expect(caughtGameOf('g', block({}, {}, more))).toBeNull();
  });

  it('leaves the champion open when the page has no key for it', () => {
    const { participants } = block();
    const open = participants.map((one, n) => ({ ...one, championId: n === 0 ? null : 987_654 }));
    expect(caughtGameOf('g', block({}, {}, { participants: open }))?.sides).toMatchObject([
      { champ: null },
      { champ: null },
    ]);
  });

  it('a game called off in the first minutes is nobody’s win, unless something was decided', () => {
    const short = { durationS: 240 };
    expect(caughtGameOf('g', block({}, {}, short))).toBeNull();
    expect(caughtGameOf('g', block({ firstBloodKill: 1 }, {}, short))?.seconds).toBe(240);
    expect(caughtGameOf('g', block())).not.toBeNull();
  });
});
