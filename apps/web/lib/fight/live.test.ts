import type { RoleValue } from '@customs/db';
import { describe, expect, it } from 'vitest';
import { recordingClient } from '../testing/recordingClient';
import { CLOCK, currentCycle, GROUP, NIGHT_START, NOW, night, PID, PUUID } from '../testing/tonightRows';
import { loadTonight } from '../tonight/load';
import { tonightState } from '../tonight/state';
import { placedOf } from './live';

const TEN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const AS_DRAWN = [0, 1, 2, 3, 4];
type Kind = 'filling' | 'teams' | 'in-game';
type Roles = Readonly<Record<number, RoleValue>>;

/**
 * Tonight's lobby with these five on blue and these roles picked in it, read by the real loader: where the seats come
 * from, and per player number the side, the lane and the pick. The draw puts 0 to 4 on blue and 5 to 9 on red, top first.
 */
async function placed(kind: Kind, blue: readonly number[], roles: Roles, drawnMinutesAgo = 10) {
  const rows = night([{ ...currentCycle(kind), members: TEN, updated: drawnMinutesAgo }]);
  const members = TEN.map((n) => ({
    ...rows.lobby_members?.find((row) => row.player_id === PID(n)),
    side: blue.includes(n) ? 100 : 200,
    role: roles[n] ?? null,
  }));
  const { client } = recordingClient({ ...rows, lobby_members: members });
  const when = { nightStart: NIGHT_START, nightClock: CLOCK, groupId: GROUP, now: NOW };
  const got = await placedOf(client, tonightState(await loadTonight(client, when)), NOW);
  const seat = (n: number) => {
    const { side, lane, pick } = got?.seats.find((s) => s.id === PUUID(n)) ?? {};
    return [side, lane, pick];
  };
  return { from: got?.from, seat };
}

describe('placedOf: the role picked in the League lobby', () => {
  it('goes out beside the lane of the draw, and the lobby is where the teams come from', async () => {
    const { from, seat } = await placed('teams', AS_DRAWN, { 0: 'mid', 2: 'top' });
    expect(from).toBe('lobby');
    expect([seat(0), seat(2), seat(1), seat(9)]).toEqual([
      [0, 0, 2],
      [0, 2, 0],
      [0, 1, null],
      [1, 4, null],
    ]);
  });

  it('waits while the draw is news', async () => {
    const { from, seat } = await placed('teams', AS_DRAWN, { 0: 'mid' }, 0.2);
    expect([from, seat(0)]).toEqual(['draw', [0, 0, 2]]);
  });

  it('changes nothing about a draw when nobody picked one', async () => {
    const { from, seat } = await placed('teams', AS_DRAWN, {});
    expect([from, seat(3)]).toEqual(['draw', [0, 3, null]]);
  });

  it('is the only lane there is when they sit another way, or when nobody drew', async () => {
    for (const kind of ['teams', 'filling'] as const) {
      const { from, seat } = await placed(kind, [0, 1, 2, 3, 9], { 9: 'support', 4: 'adc' });
      expect([from, seat(9), seat(4), seat(0)]).toEqual([
        'lobby',
        [0, null, 4],
        [1, null, 3],
        [0, null, null],
      ]);
    }
  });

  it('is still there while the round runs', async () => {
    const { seat } = await placed('in-game', AS_DRAWN, { 6: 'top' });
    expect(seat(6)).toEqual([1, 1, 0]);
  });
});
