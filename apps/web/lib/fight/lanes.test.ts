import { createHash } from 'node:crypto';
import type { Role } from '@customs/core';
import { describe, expect, it, vi } from 'vitest';
import { ddragonChampionId, ddragonChampionKeys } from '../champs/ddragon';
import { LANE_ORDER } from '../laneOrder';
import type { SameAccount } from '../people/sameAccounts';
import { BY_HAND, type ByHand, type LaneRound, type LaneSeat, lanesOf } from './lanes';

/** Made-up people and made-up rounds. */

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('../people/sameAccounts', () => ({ SAME_ACCOUNTS: list }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** `ana Ahri mid`, or `ana Ahri` when the lane was never saved. */
const seat = (line: string): LaneSeat => {
  const [puuid = '', champ = null, role = null] = line.split(' ');
  return { puuid, champ, role: role as Role | null };
};
const round = (id: string, ...blue: string[]): LaneRound => ({ id, sides: [blue.map(seat), []] });

let rounds = 0;
/** Rounds with one saved seat: all that a habit needs. `who` is a person on no champion, or a champion nobody knows. */
const often = (times: number, who: { puuid: string } | { champ: string }, role: Role): LaneRound[] =>
  Array.from({ length: times }, () => {
    rounds += 1;
    return { id: `habit-${rounds}`, sides: [[{ puuid: `somebody-${rounds}`, champ: null, ...who, role }]] };
  });

/** The lanes of one round as `ana mid`; whoever stays open is `ben ?`. */
function ask(asked: LaneRound, habits: readonly LaneRound[], byHand: readonly ByHand[] = []): string[] {
  const lanes = lanesOf([...habits, asked], byHand).get(asked.id);
  return asked.sides.flat().map(({ puuid }) => `${puuid} ${lanes?.get(puuid)?.role ?? '?'}`);
}

const REST = ['jan Jinx adc', 'jo Janna support', 'jim JarvanIV jungle'];
const RESTED = ['jan adc', 'jo support', 'jim jungle'];

describe('lanesOf', () => {
  const TOP_AND_MID = round('hole', 'ana Ahri', 'ben Ornn', ...REST);
  const CHAMPS = [...often(12, { champ: 'Ahri' }, 'mid'), ...often(12, { champ: 'Ornn' }, 'top')];

  it('gives the lanes that were never saved to the people and champions who stand there', () => {
    const people = [...often(12, { puuid: 'ana' }, 'mid'), ...often(12, { puuid: 'ben' }, 'top')];
    expect(ask(TOP_AND_MID, [...CHAMPS, ...people])).toEqual(['ana mid', 'ben top', ...RESTED]);
    // The first round somebody ever plays: their champions say enough.
    expect(ask(TOP_AND_MID, CHAMPS)).toEqual(['ana mid', 'ben top', ...RESTED]);
    // Nobody said a champion: their own rounds do.
    const unnamed = {
      id: 'hole',
      sides: TOP_AND_MID.sides.map((five) => five.map((one) => ({ ...one, champ: null }))),
    };
    expect(ask(unnamed, people)).toEqual(['ana mid', 'ben top', ...RESTED]);
  });

  it('says nothing without a round to go by', () => {
    expect(ask(TOP_AND_MID, [])).toEqual(['ana ?', 'ben ?', ...RESTED]);
  });

  it('never changes a saved lane, whatever the habits are', () => {
    const odd = round('odd', 'ana Ahri support', 'ben Ornn mid', 'jan Jinx top', 'jo Janna', 'jim JarvanIV');
    const people = [...often(30, { puuid: 'ana' }, 'mid'), ...often(30, { puuid: 'ben' }, 'top')];
    const lanes = ask(odd, [...CHAMPS, ...people, ...often(30, { champ: 'JarvanIV' }, 'jungle')]);
    expect(lanes.slice(0, 3)).toEqual(['ana support', 'ben mid', 'jan top']);
  });

  it('says nothing where two people fit the same', () => {
    const both = [...often(20, { champ: 'Ahri' }, 'mid'), ...often(20, { champ: 'Ornn' }, 'mid')];
    expect(ask(TOP_AND_MID, both)).toEqual(['ana ?', 'ben ?', ...RESTED]);
  });

  describe('somebody who nearly always stands in mid, on a champion that nearly always stands in support', () => {
    const hole = round('hole', 'ana Leona', 'ben Ahri', 'jan Jinx adc', 'jim JarvanIV jungle', 'jo Ornn top');
    const habits = [...often(40, { puuid: 'ana' }, 'mid'), ...often(40, { champ: 'Leona' }, 'support')];
    const open = ['ana ?', 'ben ?', 'jan adc', 'jim jungle', 'jo top'];

    it('stays open', () => {
      expect(ask(hole, habits)).toEqual(open);
    });

    it('stays open next to somebody who clearly is a mid as well', () => {
      const other = [...often(40, { puuid: 'ben' }, 'mid'), ...often(40, { champ: 'Ahri' }, 'mid')];
      expect(ask(hole, [...habits, ...other])).toEqual(open);
    });

    it('stays open next to somebody who clearly is a support', () => {
      const other = [...often(40, { puuid: 'ben' }, 'support'), ...often(40, { champ: 'Ahri' }, 'support')];
      expect(ask(hole, [...habits, ...other])).toEqual(open);
    });
  });

  it('goes by the champion where the person stands in both lanes', () => {
    const people = [...often(14, { puuid: 'ana' }, 'top'), ...often(8, { puuid: 'ana' }, 'mid')];
    expect(ask(TOP_AND_MID, [...CHAMPS, ...people])).toEqual(['ana mid', 'ben top', ...RESTED]);
  });

  it('goes by the person where the champion stands in both lanes', () => {
    const champs = (['mid', 'top'] as const).flatMap((lane) => [
      ...often(6, { champ: 'Ahri' }, lane),
      ...often(6, { champ: 'Ornn' }, lane),
    ]);
    const people = [...often(12, { puuid: 'ana' }, 'top'), ...often(12, { puuid: 'ben' }, 'mid')];
    expect(ask(TOP_AND_MID, [...champs, ...people])).toEqual(['ana top', 'ben mid', ...RESTED]);
  });

  it('counts the rounds of both accounts of somebody', () => {
    const people = [...often(12, { puuid: 'ana-before' }, 'mid'), ...often(12, { puuid: 'ben' }, 'top')];
    const unnamed = round('hole', 'ana', 'ben', ...REST);
    expect(ask(unnamed, often(12, { puuid: 'ana-before' }, 'mid'))).toEqual(['ana ?', 'ben ?', ...RESTED]);
    list.push({ from: sha('ana-before'), to: sha('ana'), together: true });
    expect(ask(unnamed, people)).toEqual(['ana mid', 'ben top', ...RESTED]);
    list.length = 0;
  });

  it('hands three lanes out together, or none of them', () => {
    const three = round('hole', 'ana Ahri', 'ben Ornn', 'jim JarvanIV', 'jan Jinx adc', 'jo Janna support');
    const known = ['jan adc', 'jo support'];
    const jungle = often(12, { champ: 'JarvanIV' }, 'jungle');
    expect(ask(three, [...CHAMPS, ...jungle])).toEqual(['ana mid', 'ben top', 'jim jungle', ...known]);
    const anywhere = LANE_ORDER.flatMap((lane) => often(4, { champ: 'Ornn' }, lane));
    const unclear = [...often(12, { champ: 'Ahri' }, 'mid'), ...anywhere];
    expect(ask(three, unclear)).toEqual(['ana ?', 'ben ?', 'jim ?', ...known]);
  });

  it('puts the last person into the last lane, whoever it is', () => {
    const last = round('hole', 'ana Ahri', 'ben Ornn top', ...REST);
    expect(ask(last, often(30, { puuid: 'ana' }, 'support'))).toEqual(['ana mid', 'ben top', ...RESTED]);
  });

  it('says which lanes are only a guess', () => {
    const guessed = (asked: LaneRound, byHand: readonly ByHand[] = []) =>
      [...(lanesOf([...CHAMPS, asked], byHand).get(asked.id) ?? [])].flatMap(([who, { guess }]) =>
        guess ? [who] : [],
      );
    expect(guessed(TOP_AND_MID)).toEqual(['ana', 'ben']);
    // The only one left on the side, and the two that somebody told: those are none.
    expect(guessed(round('hole', 'ana Ahri', 'ben Ornn top', ...REST))).toEqual([]);
    expect(guessed(TOP_AND_MID, [{ round: sha('hole'), champ: 'Ahri', lane: 'mid' }])).toEqual([]);
  });

  it('leaves a side alone where two were saved in one lane', () => {
    const twice = round(
      'hole',
      'ana Ahri',
      'ben Ornn top',
      'jan Jinx top',
      'jo Janna support',
      'jim Sejuani jungle',
    );
    expect(ask(twice, CHAMPS)).toEqual(['ana ?', 'ben top', 'jan top', 'jo support', 'jim jungle']);
  });

  it('takes nothing it worked out itself for a habit', () => {
    const last = Array.from({ length: 30 }, (_, index) =>
      round(`last-${index}`, 'ana Ahri', 'ben Ornn top', ...REST),
    );
    // Thirty times the lane that was left, right every time, and still no habit of ana's.
    expect(ask(last[0] as LaneRound, last)[0]).toBe('ana mid');
    const other = round('hole', 'ana Ahri', 'kim Akali', ...REST);
    expect(ask(other, last)).toEqual(['ana ?', 'kim ?', ...RESTED]);
  });

  describe('what was told by hand', () => {
    const told = (id: string, champ: string, lane: Role): ByHand => ({ round: sha(id), champ, lane });

    it('fills a lane, and whoever is left gets the one that is left', () => {
      expect(ask(TOP_AND_MID, [], [told('hole', 'Ornn', 'mid')])).toEqual(['ana top', 'ben mid', ...RESTED]);
      // Also where every habit says something else.
      const lanes = ask(TOP_AND_MID, CHAMPS, [told('hole', 'Ornn', 'mid')]);
      expect(lanes).toEqual(['ana top', 'ben mid', ...RESTED]);
    });

    it('wins over a saved lane, and whoever was saved there gets the one that is left', () => {
      const swapped = round('swapped', 'ana Ahri top', 'ben Ornn mid', ...REST);
      expect(ask(swapped, CHAMPS)).toEqual(['ana top', 'ben mid', ...RESTED]);
      for (const entries of [
        [told('swapped', 'Ahri', 'mid')],
        [told('swapped', 'Ahri', 'mid'), told('swapped', 'Ornn', 'top')],
      ])
        expect(ask(swapped, [], entries)).toEqual(['ana mid', 'ben top', ...RESTED]);
    });

    it('holds for its one round and is no habit', () => {
      const oneRound = (id: string, role: string) => round(id, `ana Ahri${role}`, `ben Ornn`, ...REST);
      const ids = Array.from({ length: 30 }, (_, index) => `told-${index}`);
      const entries = ids.map((id) => told(id, 'Ahri', 'mid'));
      const holes = ids.map((id) => oneRound(id, ''));
      expect(ask(holes[0] as LaneRound, holes, entries)).toEqual(['ana mid', 'ben top', ...RESTED]);
      expect(ask(TOP_AND_MID, holes, entries)).toEqual(['ana ?', 'ben ?', ...RESTED]);
      // Told against what was saved: neither of the two counts, and neither does the one who had to move.
      const wrong = ids.map((id) => round(id, 'ana Ahri top', 'ben Ornn mid', ...REST));
      expect(ask(TOP_AND_MID, wrong, entries)).toEqual(['ana ?', 'ben ?', ...RESTED]);
      // The same rounds with that lane saved are a habit.
      const saved = ids.map((id) => oneRound(id, ' mid'));
      expect(ask(TOP_AND_MID, saved)).toEqual(['ana mid', 'ben top', ...RESTED]);
    });

    it('does nothing where the champion does not name one seat of that round', () => {
      const twice: LaneRound = { id: 'hole', sides: [...TOP_AND_MID.sides, [seat('kim Ornn support')]] };
      const open = ['ana ?', 'ben ?', ...RESTED, 'kim support'];
      expect(ask(twice, [], [told('hole', 'Ornn', 'mid')])).toEqual(open);
      expect(ask(twice, [], [told('hole', 'Zed', 'mid'), told('another', 'Ahri', 'mid')])).toEqual(open);
    });

    it('has a list that says no name and cannot contradict itself', () => {
      const champs = new Set(ddragonChampionKeys().map(ddragonChampionId));
      for (const entry of BY_HAND) {
        expect(Object.keys(entry).sort()).toEqual(['champ', 'lane', 'round']);
        expect(entry.round).toMatch(/^[0-9a-f]{64}$/);
        expect(champs).toContain(entry.champ);
        expect(LANE_ORDER).toContain(entry.lane);
      }
      const seats = BY_HAND.map(({ round, champ }) => `${round} ${champ}`);
      expect(new Set(seats).size).toBe(seats.length);
    });
  });
});
