import { callOut, type Duel } from '@customs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordingClient } from '../testing/recordingClient';
import {
  ago,
  CLOCK,
  type CycleSpec,
  currentCycle,
  GROUP,
  NIGHT_START,
  NOW,
  night,
  PID,
  PUUID,
} from '../testing/tonightRows';
import { loadTonight } from '../tonight/load';
import { withSelection } from '../tonight/selection';
import { tonightState } from '../tonight/state';
import { withoutDuels } from './evening';

/** Player 12 and player 13 in a lobby of their own, face to face, opened after everything else. */
const TWO = [12, 13] as const;
const theirs = (more: Partial<CycleSpec> = {}): CycleSpec => ({
  id: 'lobby-duel',
  party: 'party-duel',
  status: 'open',
  created: 8,
  updated: 1,
  reporter: 12,
  members: TWO,
  ...more,
});

function between(x: number, y: number, step?: Duel['step'], more: Partial<Duel> = {}): Duel {
  const got = callOut({
    id: 'a-duel',
    a: PUUID(x),
    b: PUUID(y),
    card: 'classic',
    crown: false,
    king: null,
    now: Date.parse(ago(60)),
  });
  if (!got.ok) throw new Error(got.why);
  return { ...got.duel, ...(step ? { step } : {}), ...more };
}
const since = Date.parse(ago(1));
const PLAY: Duel['step'] = { name: 'play', since };
const done = (minutesAgo: number): Duel['step'] => ({
  name: 'done',
  since: Date.parse(ago(minutesAgo)),
  won: 'a',
  k: 32,
});

/** The evening as Fight Night reads it: the real loader, without the duels, then the table that is drawn. */
async function evening(
  cycles: readonly CycleSpec[],
  duels: () => Promise<readonly Duel[] | null>,
  { sides = [100, 200], more = {} }: { sides?: readonly (number | null)[]; more?: object } = {},
) {
  const rows = night(cycles);
  const members = rows.lobby_members?.map((row) => {
    const at = row.lobby_id === 'lobby-duel' ? TWO.findIndex((n) => row.player_id === PID(n)) : -1;
    return at === -1 ? row : { ...row, side: sides[at] };
  });
  const { client } = recordingClient({ ...rows, ...more, lobby_members: members ?? [] });
  const when = { nightStart: NIGHT_START, nightClock: CLOCK, groupId: GROUP, now: NOW };
  const before = await loadTonight(client, when);
  const after = await withoutDuels(before, duels, NOW.getTime());
  const selected = withSelection(after, {});
  return { before, after, selected, state: tonightState(selected) };
}
const none = async () => [];

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => errors.mockRestore());

describe('the evening without its duels', () => {
  it('does not count two people in a lobby who are at their duel, and counts any other two', async () => {
    const duel = await evening([theirs()], async () => [between(13, 12, PLAY)]);
    expect(duel.state.kind).toBe('idle');
    expect(tonightState(duel.before).kind).toBe('filling');
    const others = await evening([theirs()], async () => [between(12, 5, PLAY)]);
    expect(others.after).toBe(others.before);
    expect(others.state.kind).toBe('filling');
  });

  it('counts them when their duel is not on right now: they can be the first two of ten', async () => {
    const said = { by: 'a', won: 'a', way: 'blood' } as const;
    const game: Duel['rounds'][number] = { lock: {} };
    const cup = { id: 'a-cup', no: 1, needs: 2, ms: 30 * 60_000, k: 32 };
    const cases: [string, Duel, string][] = [
      ['a call-out nobody has answered', between(12, 13), 'filling'],
      [
        'one said who won',
        between(12, 13, { name: 'said', since: NOW.getTime(), k: 32, from: since, ...said }),
        'idle',
      ],
      ['the two do not agree', between(12, 13, { name: 'split', since, again: [], said }), 'filling'],
      ['a host has to say it', between(12, 13, { name: 'host', since }), 'filling'],
      ['picking', between(12, 13, { name: 'pick', since }), 'filling'],
      [
        'picking for the crown',
        between(12, 13, { name: 'pick', since }, { crown: true, rounds: [game] }),
        'filling',
      ],
      [
        'between two games for the crown',
        between(12, 13, { name: 'pick', since }, { crown: true, rounds: [game, game] }),
        'idle',
      ],
      [
        'picking for a match of a tournament',
        between(12, 13, { name: 'pick', since }, { cup, rounds: [game] }),
        'filling',
      ],
      [
        'between two games of a match',
        between(12, 13, { name: 'pick', since }, { cup, rounds: [game, game] }),
        'idle',
      ],
      ['on the poster of a match', between(12, 13, PLAY, { cup, rounds: [game] }), 'idle'],
      ['done with a match', between(12, 13, done(1), { cup, rounds: [game] }), 'idle'],
    ];
    for (const [what, duel, kind] of cases) {
      expect([what, (await evening([theirs()], async () => [duel])).state.kind]).toEqual([what, kind]);
    }
  });

  it('shows the lobby again as soon as a third person is in it, whatever was played there', async () => {
    const three = [...TWO, 14];
    for (const status of ['open', 'in_game'] as const) {
      const { after, before } = await evening([theirs({ status, members: three })], async () => [
        between(12, 13, PLAY),
      ]);
      expect(after).toBe(before);
      expect(tonightState(after).kind).not.toBe('idle');
    }
  });

  it('is no round when one plays against one, called out here or not', async () => {
    const { state } = await evening([theirs({ status: 'in_game' })], none);
    expect(state.kind).toBe('idle');
    // Two on the same side play against bots.
    const bots = await evening([theirs({ status: 'in_game' })], none, { sides: [100, 100] });
    expect(bots.state.kind).toBe('filling');
  });

  it('still shows the ten who are there at the same time', async () => {
    const both = [currentCycle('in-game'), theirs({ status: 'in_game' })];
    const { before, selected, state } = await evening(both, async () => [between(12, 13)]);
    // Without this the lobby that changed last would be on the page, and that is the one of the two.
    expect(before.selectedLobbyId).toBe('lobby-duel');
    expect(selected.selectedLobbyId).toBe('lobby-a3');
    expect(selected.lobbies?.map(({ id }) => id)).toEqual(['lobby-a3']);
    expect(state.kind === 'idle' ? null : state.lobby.members).toHaveLength(12);
  });

  it('keeps their lobby out for a while after the game, when the client has put them back in it', async () => {
    const fresh = await evening([theirs()], async () => [between(12, 13, done(39))]);
    expect(fresh.state.kind).toBe('idle');
    const old = await evening([theirs()], async () => [between(12, 13, done(41))]);
    expect(old.state.kind).toBe('filling');
    const off: Duel['step'] = { name: 'off', since: Date.parse(ago(1)), why: 'refused', by: 'b' };
    expect((await evening([theirs()], async () => [between(12, 13, off)])).state.kind).toBe('filling');
  });

  it('asks for the duels only when a table has two people at it', async () => {
    const ask = vi.fn(none);
    for (const members of [TWO.slice(0, 1), [...TWO, 14]]) await evening([theirs({ members })], ask);
    await evening([currentCycle('filling')], ask);
    expect(ask).not.toHaveBeenCalled();
    await evening([theirs()], ask);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('is as it always was when there are no duels here, or when they cannot be read', async () => {
    const running = [theirs({ status: 'in_game' })];
    const missing = await evening(running, async () => null);
    expect(missing.after).toBe(missing.before);
    expect(errors).not.toHaveBeenCalled();
    const down = await evening(running, () => Promise.reject(new Error('database down')));
    expect(down.after).toBe(down.before);
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it('goes by the card of the table that is left, as on any night with one', async () => {
    const card = {
      group_id: GROUP,
      lcu_party_id: 'party-a',
      pending_rule: 'aram-champs',
      pending_class_tag: null,
      pending_region_blue: null,
      pending_region_red: null,
      rated_override: false,
      updated_at: ago(3),
    };
    const both = [currentCycle('filling'), theirs()];
    const forked = await evening(both, async () => [between(12, 13, PLAY)], {
      more: { lobby_modes: [card] },
    });
    expect(forked.after.modeRow).toMatchObject({ standing: 'normal', rated: false });
    expect(forked.after.modeSince).toBe(card.updated_at);
    expect(forked.before.modeRow?.rated).toBeNull();
  });
});
