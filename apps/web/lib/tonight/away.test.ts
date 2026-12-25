import { describe, expect, it } from 'vitest';
import {
  ADMIN_VIEWER,
  ANON_VIEWER,
  MEMBER_VIEWER,
  type TonightStateKey,
  tonightStateFixture,
  VIEWER_PUUID,
} from '@/app/_tonight/fixtures';
import { lobbyView, snapshot, workedMembers, workedTeams } from '../testing/tonightFixtures';
import { beforeTheGame, nightMoment, spokenHeadline, tabState, yourResult } from './away';
import { tonightHeader, tonightState } from './state';
import type { TonightSnapshot } from './types';
import type { ViewerState } from './viewer';

const read = (snap: TonightSnapshot, viewer: ViewerState) => {
  const state = tonightState(snap);
  const header = tonightHeader(state, ['Lena', 'Bilal']);
  return {
    tab: tabState(state, header, viewer),
    moment: nightMoment(state, header, viewer),
    before: beforeTheGame(state),
  };
};
const of = (key: TonightStateKey, viewer: ViewerState = MEMBER_VIEWER) =>
  read(tonightStateFixture(key).snapshot, viewer);
const lobby = (count: number, without?: string) =>
  snapshot(
    lobbyView({ status: 'open', members: workedMembers(count).filter((one) => one.puuid !== without) }),
  );

describe('the tab', () => {
  it('reads as it always did when nothing is on', () => {
    expect(of('idle').tab).toBeNull();
    expect(of('empty', ANON_VIEWER).tab).toBeNull();
  });

  it('carries the strip headline, as a sentence starts', () => {
    expect(read(lobby(6), ANON_VIEWER).tab).toBe('6 in the lobby');
    expect(of('balanced', ANON_VIEWER).tab).toBe('Teams are set');
    expect(of('in-game').tab).toBe('In game');
    expect(of('finished', ANON_VIEWER).tab).toBe('Red wins');
    expect(spokenHeadline('TEAMS ARE SET', null)).toBe('Teams are set');
  });

  it('puts your seat first once the teams are set', () => {
    expect(of('balanced').tab).toMatch(/^You're on (Blue|Red), support$/);
  });
});

describe('the moments', () => {
  it('says a lobby opened, unless you are already in it', () => {
    const snap = lobby(4, VIEWER_PUUID);
    expect(read(snap, MEMBER_VIEWER).moment).toMatchObject({
      key: 'open:lobby-1',
      title: 'A lobby is open',
      body: expect.stringMatching(/^4 in so far\. /),
    });
    const withYou = snapshot(lobbyView({ status: 'open', members: workedMembers(9) }));
    expect(withYou.lobby?.members.some((one) => one.puuid === VIEWER_PUUID)).toBe(true);
    expect(read(withYou, MEMBER_VIEWER).moment).toBeNull();
  });

  it('is one moment while the lobby fills, not one per person', () => {
    expect(read(lobby(2), ANON_VIEWER).moment?.key).toBe(read(lobby(7), ANON_VIEWER).moment?.key);
  });

  it('tells an admin that ten are in, and nobody else', () => {
    expect(read(lobby(10), ADMIN_VIEWER).moment?.key).toBe('ten:lobby-1');
    expect(read(lobby(10), MEMBER_VIEWER).moment).toBeNull();
    expect(read(lobby(10), ANON_VIEWER).moment).toBeNull();
  });

  it('says the teams with your side and role, and says a reroll again', () => {
    const first = of('balanced').moment;
    expect(first?.title).toBe('Teams are set');
    expect(first?.body).toMatch(/^You're on (Blue|Red), support\.$/);
    expect(of('reroll').moment?.key).not.toBe(first?.key);
  });

  it('does not say the teams to a member who is not in this lobby', () => {
    const members = workedMembers();
    const snap = snapshot(lobbyView({ status: 'balanced', members, teams: workedTeams({ members }) }));
    expect(read(snap, { ...MEMBER_VIEWER, puuid: 'puuid-somebody-else' } as ViewerState).moment).toBeNull();
  });

  it('says nothing in game, whoever is looking and however the teams were made', () => {
    const keys = [
      'in-game',
      'in-game-rolled',
      'in-game-swapped',
      'in-game-custom',
      'in-game-unrolled',
    ] as const;
    for (const key of keys) {
      for (const viewer of [MEMBER_VIEWER, ADMIN_VIEWER, ANON_VIEWER]) {
        expect(of(key, viewer).moment, key).toBeNull();
      }
    }
  });

  it('says the result with your Rating, and only to somebody who played', () => {
    expect(of('finished').moment).toMatchObject({
      key: 'result:game-1',
      title: 'Red wins',
      body: expect.stringMatching(/^You (won, \+|lost, −)\d+\.$/),
    });
    expect(
      of('finished', { ...MEMBER_VIEWER, puuid: 'puuid-somebody-else' } as ViewerState).moment,
    ).toBeNull();
    expect(yourResult(true, null)).toBe('You won.');
  });
});

describe('before the game', () => {
  it('is the filling lobby and the set teams, and never a game', () => {
    expect(read(lobby(3), MEMBER_VIEWER).before).toBe('filling');
    expect(of('balanced').before).toBe('set');
    for (const key of ['idle', 'in-game', 'in-game-custom', 'in-game-unrolled', 'finished'] as const) {
      expect(of(key).before, key).toBeNull();
    }
  });
});
