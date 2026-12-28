import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryDb, type Row } from '../testing/memoryDb';
import { rowOwners } from './rowOwners';
import type { SameAccount } from './sameAccounts';

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('./sameAccounts', () => ({ SAME_ACCOUNTS: list }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

const players = ['old', 'older', 'main', 'ana', 'bo'].map((puuid) => ({ id: `id-${puuid}`, puuid }));
const row = (player: string): Row => ({ game_id: 'g1', group_id: 'grp', player_id: `id-${player}` });
const owners = async (played: string[], stored: Row[], db = memoryDb({ players, game_players: stored })) => {
  const answer = await rowOwners(db.client, 'g1', new Map(played.map((puuid) => [puuid, `id-${puuid}`])));
  return { answer: [...answer].map(([puuid, id]) => `${puuid}>${id.slice(3)}`), calls: db.calls };
};

describe('rowOwners', () => {
  beforeEach(() => {
    list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: true });
  });

  it('writes a new round on the old account for the main one, and leaves everybody else', async () => {
    const { answer } = await owners(['ana', 'old', 'bo'], []);
    expect(answer).toEqual(['ana>ana', 'old>main', 'bo>bo']);
  });

  it('asks the database nothing for a round nobody on the list was in', async () => {
    expect(await owners(['ana', 'main', 'bo'], [])).toEqual({
      answer: ['ana>ana', 'main>main', 'bo>bo'],
      calls: [],
    });
  });

  it('keeps both rows when both accounts sat in the round', async () => {
    const { answer, calls } = await owners(['main', 'old'], []);
    expect(answer).toEqual(['main>main', 'old>old']);
    expect(calls).toEqual([]);
    // Two old accounts of one person: the main one cannot have two rows in a round either.
    list.push({ from: sha('older'), to: sha('main'), together: true });
    expect((await owners(['older', 'old'], [])).answer).toEqual(['older>older', 'old>old']);
  });

  it('never opens an eleventh seat: a stored round keeps the row it has, moved or not yet', async () => {
    expect((await owners(['ana', 'old'], [row('ana'), row('main')])).answer).toContain('old>main');
    expect((await owners(['ana', 'old'], [row('ana'), row('old')])).answer).toContain('old>old');
  });

  it('on the way back writes new rounds for the old account, and still leaves a moved one alone', async () => {
    list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: false });
    expect((await owners(['old'], [])).answer).toEqual(['old>old']);
    expect((await owners(['old'], [row('main')])).answer).toEqual(['old>main']);
  });

  it('does nothing without an entry, or when the main account never played here', async () => {
    const alone = memoryDb({ players: players.filter(({ puuid }) => puuid !== 'main') });
    expect((await owners(['old'], [], alone)).answer).toEqual(['old>old']);
    list.length = 0;
    expect(await owners(['old'], [])).toEqual({ answer: ['old>old'], calls: [] });
  });
});
