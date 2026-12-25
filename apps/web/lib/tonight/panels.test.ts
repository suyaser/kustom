import { ROLES } from '@customs/core';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_VIEWER,
  ANON_VIEWER,
  MEMBER_VIEWER,
  TONIGHT_STATES,
  type TonightStateKey,
  tonightStateFixture,
  VIEWER_PUUID,
} from '@/app/_tonight/fixtures';
import { ORIGINAL_GROUP } from '../groups/pageGroup';
import { lobbyView, snapshot, workedMembers, workedResult, workedTeams } from '../testing/tonightFixtures';
import { chairOf, type TonightPanels, tonightPanels } from './panels';
import { tonightState } from './state';
import type { TonightSnapshot } from './types';
import { type ViewerState, viewerPuuid } from './viewer';
import { LANE_WORD } from './words';

/**
 * The ten panels on the hall's wings and the light on the ten desks (M24, 05-design.md 16.2): rows 0 to 4
 * are the left wing from the top, 5 to 9 the right one. Once there are teams, left is Blue and right is
 * Red, in lane order.
 */

const UNLINKED_VIEWER: ViewerState = { kind: 'unlinked', claimable: [] };
const VIEWERS: readonly (readonly [string, ViewerState])[] = [
  ['a member', MEMBER_VIEWER],
  ['an admin', ADMIN_VIEWER],
  ['signed in with no player row', UNLINKED_VIEWER],
  ['signed out', ANON_VIEWER],
];

function drawn(key: TonightStateKey, viewer: ViewerState = MEMBER_VIEWER): TonightPanels {
  const fixture = tonightStateFixture(key);
  return tonightPanels(tonightState(fixture.snapshot), viewerPuuid(viewer), ORIGINAL_GROUP, fixture.lastGame);
}
const of = (snap: TonightSnapshot, puuid: string | null = VIEWER_PUUID) =>
  tonightPanels(tonightState(snap), puuid, ORIGINAL_GROUP);

/** The states whose wings are the two sides of a game. */
const WITH_TEAMS = [
  'balanced',
  'reroll',
  'new-player',
  'no-main',
  'reconnecting',
  'in-game',
  'in-game-rolled',
  'in-game-swapped',
  'in-game-custom',
  'in-game-unrolled',
  'finished',
  'long-night',
] as const satisfies readonly TonightStateKey[];

const FILLS = ['white', 'blue', 'red', 'bluemid', 'redmid', 'blueoff', 'redoff', 'dark', 'dim'];

describe('every state, for every viewer', () => {
  it.each(TONIGHT_STATES)('%s: exactly ten rows, and a scene that fits them', (key) => {
    for (const [who, viewer] of VIEWERS) {
      const { rows, scene } = drawn(key, viewer);
      const what = `${key}, ${who}`;
      expect(rows, what).toHaveLength(10);
      expect(scene.place, what).toBe('tonight');
      for (const list of [scene.seats, scene.names, scene.here]) {
        if (list !== undefined) expect(list, what).toHaveLength(10);
      }
      for (const level of [scene.power, scene.cup]) {
        if (level === undefined) continue;
        expect(level, what).toBeGreaterThanOrEqual(0);
        expect(level, what).toBeLessThanOrEqual(1);
      }
      for (const row of rows) {
        expect(FILLS, what).toContain(row.fill);
        expect(row.name, what).toBeTypeOf('string');
      }
    }
  });

  it.each(TONIGHT_STATES)('%s: a panel never carries the other side’s light', (key) => {
    for (const [, viewer] of VIEWERS) {
      const { rows, scene } = drawn(key, viewer);
      rows.forEach((row, index) => {
        expect(row.fill, `${key} row ${index}`).not.toMatch(index < 5 ? /^red/ : /^blue/);
      });
      scene.seats?.forEach((seat, index) => {
        expect(seat, `${key} seat ${index}`).not.toBe(index < 5 ? 'red' : 'blue');
      });
      // A whole wing is only ever lit in its own colour, in white, or in the winners'.
      if (scene.left !== scene.right) {
        expect(scene.left, key).not.toBe('red');
        expect(scene.right, key).not.toBe('blue');
      }
    }
  });

  it.each(TONIGHT_STATES)('%s: the names and the chairs taken are the rows’ own', (key) => {
    for (const [, viewer] of VIEWERS) {
      const { rows, scene } = drawn(key, viewer);
      if (scene.names !== undefined) {
        expect(scene.names, key).toEqual(rows.map((row) => (row.quiet ? '' : row.name)));
        expect(scene.here, key).toEqual(rows.map((row) => !row.quiet && row.name !== ''));
      }
      // The one white beam is the viewer's own desk, or there is none.
      if (scene.mine !== undefined && scene.mine >= 0) expect(rows[scene.mine]?.you, key).toBe(true);
    }
  });

  it.each(TONIGHT_STATES)('%s: a viewer with no player row has no panel of their own', (key) => {
    for (const viewer of [UNLINKED_VIEWER, ANON_VIEWER]) {
      const { rows, scene } = drawn(key, viewer);
      expect(
        rows.filter((row) => row.you),
        key,
      ).toHaveLength(0);
      // White is a friend with no side yet (a filling lobby), and otherwise only ever the viewer.
      if (key !== 'filling' && key !== 'over-ten') {
        expect(
          rows.filter((row) => row.fill === 'white'),
          key,
        ).toHaveLength(0);
      }
      expect(scene.mine ?? -1, key).toBe(-1);
    }
  });

  it.each(TONIGHT_STATES)(
    '%s: every name leads to that player’s page in this group, and an open chair nowhere',
    (key) => {
      const { rows } = drawn(key);
      for (const row of rows) {
        if (row.quiet || row.name === '') expect(row.href ?? null, key).toBeNull();
        else expect(row.href, key).toMatch(/^\/g\/customs\/p\/puuid-[a-z]+$/);
      }
    },
  );
});

describe('once the teams are set', () => {
  it.each(WITH_TEAMS)('%s: Blue is rows 0 to 4 and Red 5 to 9, top to support', (key) => {
    const fixture = tonightStateFixture(key);
    const state = tonightState(fixture.snapshot);
    const sides =
      state.kind === 'result'
        ? state.result
        : state.kind === 'in-game'
          ? state.game
          : state.kind === 'teams'
            ? state.teams
            : null;
    if (sides === null) throw new Error(`${key} has no teams`);
    const { rows } = drawn(key);
    expect(rows.slice(0, 5).map((row) => row.name)).toEqual(sides.blue.map((seat) => seat.name));
    expect(rows.slice(5).map((row) => row.name)).toEqual(sides.red.map((seat) => seat.name));
    // The two sides in the same lane order, so row n of one faces row n of the other.
    expect(sides.blue.map((seat) => seat.role)).toEqual(sides.red.map((seat) => seat.role));
    if (sides.blue.every((seat) => seat.role !== null)) {
      expect(sides.blue.map((seat) => seat.role)).toEqual([...ROLES]);
    }
    // Ten different people, each once.
    expect(new Set(rows.map((row) => row.href)).size).toBe(10);
  });

  it.each(['balanced', 'in-game', 'in-game-rolled', 'in-game-swapped'] as const)(
    '%s: each panel says its lane, and each side its own colour',
    (key) => {
      const { rows } = drawn(key, ANON_VIEWER);
      expect(rows.map((row) => row.sub)).toEqual([...ROLES, ...ROLES].map((role) => LANE_WORD[role]));
      expect(rows.map((row) => row.fill)).toEqual([...Array(5).fill('blue'), ...Array(5).fill('red')]);
    },
  );

  it('a side that changed after the roll has no lane to say', () => {
    const { rows } = drawn('in-game-custom');
    for (const row of rows) expect(row.sub ?? null).toBeNull();
  });

  it.each(WITH_TEAMS)(
    '%s: exactly one panel is yours when you are in the game, on your side, in white',
    (key) => {
      const fixture = tonightStateFixture(key);
      const all = tonightPanels(tonightState(fixture.snapshot), null, ORIGINAL_GROUP, fixture.lastGame).rows;
      all.forEach((row, index) => {
        const puuid = (row.href ?? '').split('/p/')[1] ?? '';
        const { rows, scene } = tonightPanels(
          tonightState(fixture.snapshot),
          puuid,
          ORIGINAL_GROUP,
          fixture.lastGame,
        );
        const mine = rows.flatMap((one, at) => (one.you ? [at] : []));
        expect(mine, `${key}: ${row.name}`).toEqual([index]);
        expect(rows[index]?.fill, `${key}: ${row.name}`).toBe('white');
        // Nobody else turns white with them.
        expect(
          rows.filter((one) => one.fill === 'white'),
          key,
        ).toHaveLength(1);
        // The beam, when there is one, is on that desk; the desk keeps its side's colour under it.
        expect([-1, index], key).toContain(scene.mine ?? -1);
      });
    },
  );

  it('whoever sits out, and whoever is not in the lobby at all, has no panel', () => {
    const fixture = tonightStateFixture('balanced');
    for (const puuid of ['puuid-deniz', 'puuid-nobody']) {
      const { rows, scene } = tonightPanels(tonightState(fixture.snapshot), puuid, ORIGINAL_GROUP);
      expect(rows.filter((row) => row.you)).toHaveLength(0);
      expect(rows.filter((row) => row.fill === 'white')).toHaveLength(0);
      expect(scene.mine).toBe(-1);
    }
  });

  it('balanced lights the hall and points the beam at you; in game the light is down and the beam is off', () => {
    const balanced = drawn('balanced').scene;
    expect(balanced).toMatchObject({ left: 'blue', right: 'red', power: 1, mine: 4 });
    for (const key of ['in-game', 'in-game-rolled'] as const) {
      const game = drawn(key).scene;
      expect(game).toMatchObject({ left: 'blue', right: 'red', mine: -1, cup: 0 });
      expect(game.power ?? 1).toBeLessThan(balanced.power ?? 0);
    }
  });
});

describe('the result', () => {
  it('lights the winners in their colour and turns the losers off; the change is on every panel', () => {
    const { rows, scene } = drawn('finished', ANON_VIEWER);
    expect(rows.slice(0, 5).map((row) => row.fill)).toEqual(Array(5).fill('blueoff'));
    expect(rows.slice(5).map((row) => row.fill)).toEqual(Array(5).fill('red'));
    for (const row of rows.slice(0, 5)) expect(row.num).toMatch(/^−\d+$/);
    for (const row of rows.slice(5)) expect(row.num).toMatch(/^\+\d+$/);
    // The whole hall takes the winners' colour, and only their desks are lit.
    expect(scene).toMatchObject({ left: 'red', right: 'red', power: 1, cup: 1 });
    expect(scene.seats).toEqual([...Array(5).fill('off'), ...Array(5).fill('red')]);
  });

  it('names the MVP and the ACE on their own panels, in place of the lane', () => {
    const { rows } = drawn('finished', ANON_VIEWER);
    expect(rows.find((row) => row.sub === 'MVP')?.name).toBe('Lena');
    expect(rows.find((row) => row.sub === 'ACE')?.name).toBe('Iris');
    expect(rows.filter((row) => row.sub === 'MVP' || row.sub === 'ACE')).toHaveLength(2);
  });

  it('a remake has no winner: no side is lit, no panel has a change, the cup is dark', () => {
    const members = workedMembers();
    const base = workedResult();
    const remake = {
      ...base,
      durationS: 240,
      rated: false,
      award: null,
      blue: base.blue.map((seat) => ({ ...seat, rBefore: null, rAfter: null })),
      red: base.red.map((seat) => ({ ...seat, rBefore: null, rAfter: null })),
    };
    for (const teams of [workedTeams({ members }), null]) {
      const { rows, scene } = of(
        snapshot(lobbyView({ status: 'finished', members, teams, result: remake })),
        null,
      );
      expect(rows).toHaveLength(10);
      expect(rows.map((row) => row.fill)).toEqual([...Array(5).fill('blueoff'), ...Array(5).fill('redoff')]);
      for (const row of rows) expect(row.num ?? null).toBeNull();
      expect(scene.left).toBeUndefined();
      expect(scene.right).toBeUndefined();
      expect(scene.cup).toBe(0);
      expect(scene.seats).toEqual(Array(10).fill('off'));
    }
  });
});

describe('a lobby fills', () => {
  const open = (count: number) => snapshot(lobbyView({ status: 'open', members: workedMembers(count) }));

  it('seats people left, right, left, right, so both wings fill together', () => {
    expect(Array.from({ length: 10 }, (_, arrival) => chairOf(arrival))).toEqual([
      0, 5, 1, 6, 2, 7, 3, 8, 4, 9,
    ]);
  });

  it('gives each friend a chair in the order they came, white, with their lane and Rating; the rest are open', () => {
    for (let count = 0; count <= 10; count += 1) {
      const members = workedMembers(count);
      const { rows, scene } = of(open(count), null);
      members.forEach((member, arrival) => {
        expect(rows[chairOf(arrival)]).toMatchObject({
          name: member.name,
          num: String(member.rating),
          fill: 'white',
        });
      });
      const taken = new Set(members.map((_, arrival) => chairOf(arrival)));
      rows.forEach((row, index) => {
        if (taken.has(index)) return;
        expect(row).toEqual({ name: 'Open', fill: 'dark', quiet: true });
      });
      expect(scene.here?.filter(Boolean)).toHaveLength(count);
      // Nobody has a side before the roll: no blue, no red, on a panel, a desk or a wing.
      expect(JSON.stringify({ rows, scene })).not.toMatch(/blue|red/);
    }
  });

  it('a role picked for tonight is the lane the panel says', () => {
    const members = workedMembers(3).map((member, index) =>
      index === 0 ? { ...member, roleOverride: 'jungle' as const } : member,
    );
    const { rows } = of(snapshot(lobbyView({ status: 'open', members })), null);
    expect(rows[0]?.sub).toBe('Jungle');
  });

  it('past ten the ten chairs are full, and nobody is drawn twice or dropped onto an eleventh', () => {
    const { rows, scene } = drawn('over-ten');
    expect(rows.filter((row) => row.quiet)).toHaveLength(0);
    expect(new Set(rows.map((row) => row.href)).size).toBe(10);
    expect(scene.here).toEqual(Array(10).fill(true));
  });

  it('the light comes up with the count, and is full at ten', () => {
    const power = (count: number) => of(open(count), null).scene.power ?? 0;
    for (let count = 1; count <= 10; count += 1) expect(power(count)).toBeGreaterThan(power(count - 1));
    expect(power(10)).toBeLessThanOrEqual(1);
    expect(drawn('over-ten').scene.power).toBe(power(10));
  });

  it('marks the viewer’s own chair, once', () => {
    const { rows } = drawn('filling');
    expect(rows.filter((row) => row.you)).toHaveLength(1);
    expect(rows.find((row) => row.you)?.name).toBe('Theo');
  });
});

describe('nothing on', () => {
  it('a group that never played: ten open chairs and the light down', () => {
    const { rows, scene } = drawn('empty', ANON_VIEWER);
    expect(rows).toEqual(Array(10).fill({ name: 'Open', fill: 'dark', quiet: true }));
    expect(scene.here).toEqual(Array(10).fill(false));
    expect(scene.power ?? 1).toBeLessThan(0.1);
  });

  it('idle: last game’s two sides at rest, the winners dimmed and the losers off, and nobody in a chair', () => {
    const { rows, scene } = drawn('idle', ANON_VIEWER);
    expect(rows.slice(0, 5).map((row) => row.fill)).toEqual(Array(5).fill('blueoff'));
    expect(rows.slice(5).map((row) => row.fill)).toEqual(Array(5).fill('redmid'));
    expect(scene.here).toEqual(Array(10).fill(false));
    expect(scene.seats).toBeUndefined();
    // Nobody is at full light, and nobody is white: it is not tonight's game.
    expect(drawn('idle').rows.filter((row) => ['white', 'blue', 'red'].includes(row.fill))).toHaveLength(0);
  });
});
