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
import { formatMinutes } from '../games/duration';
import { displayDelta, formatWebDelta } from '../ratingDisplay';
import {
  lobbyView,
  seatedOnTheirSides,
  snapshot,
  workedMembers,
  workedResult,
  workedTeams,
} from '../testing/tonightFixtures';
import { minutesSaid, type Saying, tonightSaying } from './saying';
import { tonightState } from './state';
import type { TonightSnapshot } from './types';
import { type ViewerState, viewerPuuid } from './viewer';
import { LANE_SHORT, LANE_WORD, laneSaid } from './words';

/**
 * What the hall's middle screen says (M24, 05-design.md 16.2): one short sentence, about the viewer
 * whenever it can be, and one line under it. Every state of `app/_tonight/fixtures.ts`, for each kind of
 * viewer the page has.
 */

const UNLINKED_VIEWER: ViewerState = { kind: 'unlinked', claimable: [] };
const VIEWERS: readonly (readonly [string, ViewerState])[] = [
  ['a member', MEMBER_VIEWER],
  ['an admin', ADMIN_VIEWER],
  ['signed in with no player row', UNLINKED_VIEWER],
  ['signed out', ANON_VIEWER],
];

function said(key: TonightStateKey, viewer: ViewerState = MEMBER_VIEWER): Saying {
  const fixture = tonightStateFixture(key);
  return tonightSaying(tonightState(fixture.snapshot), viewerPuuid(viewer), fixture.lastGame);
}
const of = (snap: TonightSnapshot, puuid: string | null = VIEWER_PUUID) =>
  tonightSaying(tonightState(snap), puuid);

/** En and em dashes and their cousins, and a hyphen standing in for one. A minus before a number is not one. */
const DASH = /[\u2010-\u2015\u2E3A\u2E3B\uFE58\uFE63\uFF0D]| - |--/;

function wellSaid(text: string | null | undefined, what: string): void {
  expect(text, what).not.toBeUndefined();
  if (text === null || text === undefined) return;
  expect(text, what).not.toBe('');
  expect(text.trim(), what).toBe(text);
  expect(text, what).not.toMatch(/undefined|null|NaN|\[object/);
  expect(text, what).not.toMatch(/\.\./);
  expect(text, what).not.toMatch(DASH);
  expect(text, what).not.toMatch(/!/);
  expect(text, what).not.toMatch(/\s{2,}/);
}

describe('every state, for every viewer', () => {
  it.each(TONIGHT_STATES)('%s: a sentence with nothing missing, no dash and no double full stop', (key) => {
    for (const [who, viewer] of VIEWERS) {
      const saying = said(key, viewer);
      const what = `${key}, ${who}`;
      expect(Object.keys(saying).sort(), what).toEqual(['line', 'move', 'say']);
      wellSaid(saying.say, what);
      wellSaid(saying.line, what);
      wellSaid(saying.move, what);
      expect(saying.say, what).toBeTypeOf('string');
    }
  });

  it.each(TONIGHT_STATES)('%s: the h1 is short: at most 34 characters, or two short sentences', (key) => {
    for (const [who, viewer] of VIEWERS) {
      const { say } = said(key, viewer);
      const what = `${key}, ${who}: ${say}`;
      const sentences = say.split(/(?<=\.) /);
      const twoShort = sentences.length === 2 && sentences.every((one) => one.length <= 17);
      expect(say.length <= 34 || twoShort, what).toBe(true);
      expect(sentences.length, what).toBeLessThanOrEqual(2);
      // It starts like a sentence and ends like one; the viewer's change may follow (`You won. +41`).
      expect(say, what).toMatch(/^[A-Z0-9]/);
      expect(say, what).toMatch(/\.$|\. [+−]\d+$/);
    }
  });

  it.each(TONIGHT_STATES)('%s: a viewer with no player row is never spoken to as a player', (key) => {
    for (const viewer of [UNLINKED_VIEWER, ANON_VIEWER]) {
      const saying = said(key, viewer);
      expect(`${saying.say} ${saying.line ?? ''}`, key).not.toMatch(/\bYou\b|You’re/);
      expect(saying.move, key).toBeNull();
    }
  });

  it('says the same to a member and to an admin: the sentence is about the seat, not the role', () => {
    for (const key of TONIGHT_STATES) expect(said(key, ADMIN_VIEWER), key).toEqual(said(key, MEMBER_VIEWER));
  });
});

describe('nothing on', () => {
  it('no lobby: the last game under it, with the winner in a word', () => {
    expect(said('idle')).toEqual({
      say: 'No lobby yet.',
      line: 'Last game: Red won in 34 minutes.',
      move: null,
    });
  });

  it('a group that never played has no line to give', () => {
    expect(said('empty', ANON_VIEWER)).toEqual({ say: 'No lobby yet.', line: null, move: null });
    expect(said('empty-admin', ADMIN_VIEWER).line).toBeNull();
  });
});

describe('a lobby fills', () => {
  const open = (count: number) => snapshot(lobbyView({ status: 'open', members: workedMembers(count) }));

  it('counts who is in and who is still to come, and the two always make ten', () => {
    expect(of(open(0)).say).toBe('Lobby is open.');
    for (let count = 1; count <= 9; count += 1) {
      const { say } = of(open(count));
      expect(say).toBe(`${count} in. ${10 - count} to go.`);
      const [inNow, toGo] = (say.match(/\d+/g) ?? []).map(Number);
      expect((inNow ?? 0) + (toGo ?? 0)).toBe(10);
    }
    expect(said('filling').say).toBe('6 in. 4 to go.');
  });

  it('at ten says so, and past ten that ten play', () => {
    expect(of(open(10)).say).toBe('All ten are in.');
    expect(said('over-ten').say).toBe('12 in. Ten play.');
  });

  it('counts people, not rows: the same friend twice is one', () => {
    const members = workedMembers(6);
    const twice = snapshot(lobbyView({ status: 'open', members: [...members, ...members.slice(0, 2)] }));
    expect(of(twice).say).toBe('6 in. 4 to go.');
  });

  it('is the same for whoever looks: nobody has a seat yet', () => {
    for (const [, viewer] of VIEWERS) expect(said('filling', viewer).say).toBe('6 in. 4 to go.');
    expect(said('filling').line).toBeNull();
    expect(said('filling').move).toBeNull();
  });
});

describe('the teams are set', () => {
  const teams = workedTeams();

  it('tells each of the ten their side and lane, and who they are against', () => {
    for (const [side, mine, theirs] of [
      ['Blue', teams.blue, teams.red],
      ['Red', teams.red, teams.blue],
    ] as const) {
      for (const seat of mine) {
        const saying = of(
          snapshot(lobbyView({ status: 'balanced', members: workedMembers(), teams })),
          seat.puuid,
        );
        expect(saying.say).toBe(`You’re ${side} ${laneSaid(seat.role)}.`);
        const foe = theirs.find((one) => one.role === seat.role);
        expect(saying.line).toBe(`Against ${foe?.name}.`);
        expect(saying.move).toBeNull();
      }
    }
  });

  it('the viewer of the fixtures is Blue support, against Yuki', () => {
    expect(said('balanced')).toEqual({ say: 'You’re Blue support.', line: 'Against Yuki.', move: null });
    expect(said('reroll').say).toMatch(/^You’re (Blue|Red) (top|jungle|mid|ADC|support)\.$/);
  });

  it('says ADC in capitals and the other lanes as words', () => {
    expect(laneSaid('adc')).toBe('ADC');
    for (const lane of ['top', 'jungle', 'mid', 'support'] as const) expect(laneSaid(lane)).toBe(lane);
    expect(LANE_WORD).toEqual({ top: 'Top', jungle: 'Jungle', mid: 'Mid', adc: 'ADC', support: 'Support' });
    expect(LANE_SHORT).toEqual({ top: 'Top', jungle: 'Jgl', mid: 'Mid', adc: 'ADC', support: 'Sup' });
  });

  it('whoever has no seat reads which wing is which side, in words', () => {
    for (const viewer of [ANON_VIEWER, UNLINKED_VIEWER]) {
      expect(said('balanced', viewer)).toEqual({
        say: 'Teams are in.',
        line: 'Blue is on the left, Red on the right.',
        move: null,
      });
    }
    const stranger = tonightSaying(tonightState(tonightStateFixture('balanced').snapshot), 'puuid-nobody');
    expect(stranger.say).toBe('Teams are in.');
  });

  it('whoever sits out is told so', () => {
    const fixture = tonightStateFixture('balanced');
    const sitter = tonightSaying(tonightState(fixture.snapshot), 'puuid-deniz');
    expect(sitter).toEqual({
      say: 'You sit this one out.',
      line: 'Blue is on the left, Red on the right.',
      move: null,
    });
  });

  it('M21.13: sitting on the other side in the client, the one thing to do is to move; on the right side, nothing', () => {
    const lobby = tonightStateFixture('balanced').snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture');
    const { members, teams } = lobby;
    const at = (side: 100 | 200 | null) =>
      of(
        snapshot(
          lobbyView({
            status: 'balanced',
            members,
            teams: seatedOnTheirSides(teams, { [VIEWER_PUUID]: side }),
          }),
        ),
      );
    expect(at(200)).toEqual({
      say: 'You’re Blue support.',
      line: 'Against Yuki.',
      move: 'Move to Blue in the client lobby.',
    });
    expect(at(100).move).toBeNull();
    expect(at(null).move).toBeNull();
  });
});

describe('in game', () => {
  it('says the game is on, and never repeats a count or a seat to move to', () => {
    for (const key of [
      'in-game',
      'in-game-rolled',
      'in-game-swapped',
      'in-game-custom',
      'in-game-unrolled',
    ] as const) {
      for (const [, viewer] of VIEWERS) {
        const saying = said(key, viewer);
        expect(saying.say, key).toBe('Game on.');
        expect(saying.move, key).toBeNull();
      }
    }
  });

  it('with a kickoff record: the side the game started on, which may not be the split’s', () => {
    expect(said('in-game-rolled').line).toBe('You’re on Blue.');
    expect(said('in-game-swapped').line).toBe('You’re on Red.');
    // Custom and unrolled moved the viewer: the line follows the game, not the roll.
    expect(said('in-game-custom').line).toBe('You’re on Red.');
    expect(said('in-game-custom', ANON_VIEWER).line).toBeNull();
  });
});

describe('the game is over', () => {
  it('tells a player whether they won, with their own change, and names the winner under it', () => {
    const fixture = tonightStateFixture('finished');
    const result = fixture.snapshot.lobby?.result;
    if (result == null) throw new Error('fixture');
    for (const seat of [...result.blue, ...result.red]) {
      const saying = tonightSaying(tonightState(fixture.snapshot), seat.puuid);
      const won = seat.side === result.winningSide;
      const change =
        seat.rBefore === null || seat.rAfter === null
          ? ''
          : ` ${formatWebDelta(displayDelta(seat.rBefore, seat.rAfter))}`;
      expect(saying.say).toBe(`You ${won ? 'won' : 'lost'}.${change}`);
      expect(saying.line).toBe('Red took it in 34 minutes.');
      // A loss is never a plus and a win never a minus.
      expect(saying.say).toMatch(won ? /^You won\. \+\d+$/ : /^You lost\. −\d+$/);
    }
  });

  it('tells everybody else who won, in a word', () => {
    for (const viewer of [ANON_VIEWER, UNLINKED_VIEWER]) {
      expect(said('finished', viewer)).toEqual({ say: 'Red won.', line: 'In 34 minutes.', move: null });
    }
  });

  it('a game played not rated moved nobody: won or lost, and no number', () => {
    const fixture = tonightStateFixture('finished', { mode: 'normal', rated: false });
    const saying = tonightSaying(tonightState(fixture.snapshot), VIEWER_PUUID);
    expect(saying.say).toBe('You lost.');
    expect(saying.say).not.toMatch(/\d/);
  });

  it('a remake names no winner, to a player or to anyone', () => {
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
    // With the split on record (the teams block) and with none (the poster).
    for (const teams of [workedTeams({ members }), null]) {
      const snap = snapshot(lobbyView({ status: 'finished', members, teams, result: remake }));
      for (const puuid of [VIEWER_PUUID, null]) {
        const saying = of(snap, puuid);
        expect(saying).toEqual({ say: 'Remake.', line: null, move: null });
        expect(JSON.stringify(saying)).not.toMatch(/won|lost|took it|Blue|Red/);
      }
    }
  });

  it('a finished lobby with no result yet is over, and says no more', () => {
    const members = workedMembers();
    const snap = snapshot(
      lobbyView({ status: 'finished', members, teams: workedTeams({ members }), result: null }),
    );
    expect(of(snap)).toEqual({ say: 'Game over.', line: null, move: null });
  });
});

describe('the length of a game', () => {
  it('says one minute, and minutes after that', () => {
    expect(minutesSaid(60)).toBe('1 minute');
    expect(minutesSaid(20)).toBe('1 minute');
    expect(minutesSaid(120)).toBe('2 minutes');
    expect(minutesSaid(2052)).toBe('34 minutes');
  });

  // One game, one length: the Last game card, the tape and the game page print `formatMinutes`
  // (whole minutes, rounded down), and the middle screen sits on the same page as the first two.
  it('is the same number of minutes the cards under it print', () => {
    for (const durationS of [61, 89, 90, 119, 1500, 1530, 2052, 2080, 2099, 3599]) {
      const printed = formatMinutes(durationS).replace(/ min$/, '');
      expect(minutesSaid(durationS).replace(/ minutes?$/, ''), `${durationS} s`).toBe(printed);
    }
  });
});
