import { createHash } from 'node:crypto';
import { CUP_MOST, CUP_NO, cupId, cupTells, DUEL_NO, type DuelBoard, toldCup } from '@customs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUP_GONE, DUEL_BUSY, DUEL_GONE, DUEL_NOT_HERE } from '../me/copy';
import {
  CROWD,
  caught,
  cupsIn,
  DUEL_GROUP,
  DUELLISTS,
  duelTable,
  HOUR,
  keptIn,
  MINUTE,
  press,
  T0,
} from '../testing/duelKit';
import { duelTables } from '../testing/duelTables';
import { recordingClient } from '../testing/recordingClient';
import { memoryDuelStore } from './memoryStore';
import { catchDuelGame, cupsToday, duelBoardFor, everyDuel, pressDuel } from './service';
import type { DuelStore } from './store';
import { tellCups } from './tellCup';

// Bob has a second account here.
vi.mock('../people/sameAccounts', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  return { SAME_ACCOUNTS: [{ from: sha('old-bob'), to: sha('bob'), together: true }] };
});

const NOBODY = '99999999-9999-4999-8999-999999999999';
/** In a tournament of theirs Ann meets Dan, and Bob meets Cat. */
const FOUR = ['ann', 'bob', 'cat', 'dan'] as const;
const no = (status: number, error: string) => ({ status, error });
const callout = (b: string | null, more: object = {}) => ({
  do: 'callout',
  b,
  card: 'classic',
  crown: false,
  ...more,
});
const opens = (now: number, more: object = {}) => ({
  do: 'cup',
  lives: 1,
  card: 'classic',
  games: 'short',
  order: 'hand',
  minutes: 30,
  until: now + HOUR,
  ...more,
});
/** Another start or other rules, the way the page sends it: always all of it. */
const edits = (id: string, until: number, more: object = {}) => ({
  ...opens(0, more),
  ...{ do: 'edit', id, until },
});
const names = (list: readonly { who: string }[]) => list.map(({ who }) => who);
type Table = Pick<ReturnType<typeof duelTable>, 'store' | 'now'>;

/** Discord hears of everything there is by now, and with that it is written down as it stands. */
async function hears({ store, now }: Table): Promise<void> {
  const kept = await store.read();
  for (const { cup, rev } of kept === null ? [] : cupsToday(kept, DUELLISTS, now())) {
    await store.saveCup(toldCup(cup, cupTells(cup)), rev);
  }
}

const STORES: [string, () => DuelStore][] = [
  ['in memory', () => memoryDuelStore()],
  ['over the tables', () => duelTables().store],
];

describe.each(STORES)('a tournament from the first name to the winner, %s', (_, makeStore) => {
  it('goes the whole way, and everybody sees the same', async () => {
    const { store, does, cupOf, cup, board, view, pairOf, playMatch, wait } = duelTable({
      store: makeStore(),
    });
    expect(await board('ann')).toMatchObject({ cup: null, cups: {}, champions: [], canCup: true });
    const id = await cupOf(FOUR, { games: 'normal' });
    expect(id).toBe(cupId(DUEL_GROUP, 1));
    expect(await cup(id)).toMatchObject({
      no: 1,
      by: 'ann',
      step: 'open',
      until: T0 + HOUR,
      players: FOUR.map((who) => ({ who, lives: 1 })),
      matches: [],
    });
    expect(await board('hana')).toMatchObject({ cup: id, canCup: false });

    await does('ann', { do: 'start', id });
    expect(await cup(id)).toMatchObject({ step: 'on', since: T0, until: null });
    const [first, second] = [await pairOf(id, 1), await pairOf(id, 2)];
    expect([first, second]).toMatchObject([
      { a: 'ann', b: 'dan' },
      { a: 'bob', b: 'cat' },
    ]);
    expect((await board('dan')).waits).toEqual([first.duel]);
    expect(await view(first.duel, 'dan')).toMatchObject({
      does: ['lock', 'leave'],
      until: T0 + 30 * MINUTE,
      cup: { id, no: 1, cup: 1, name: 'Semi-final', needs: 1, lead: null },
    });

    wait(MINUTE);
    await playMatch(id, 1, 'dan');
    expect(await cup(id, 'dan')).toMatchObject({ step: 'on', mine: 3 });
    await playMatch(id, 2, 'bob');
    const final = await playMatch(id, 3, 'bob');
    // Over three games, and they won the first two.
    expect((await view(final)).games).toHaveLength(2);
    for (const who of [...FOUR, 'hana', null]) {
      const seen = await board(who);
      expect(seen.cups[id]).toMatchObject({ step: 'done', won: 'bob', second: 'dan' });
      expect([...(seen.cups[id]?.third ?? [])].sort()).toEqual(['ann', 'cat']);
      expect(seen.champions).toMatchObject([{ cup: id, no: 1, who: 'bob', players: 4 }]);
      expect(seen).toMatchObject({ cup: id, open: [], canCup: who !== null, king: null });
      expect(seen.people.bob).toMatchObject({ cups: 1, won: 2, lost: 0 });
      expect(seen.news).toEqual([final, second.duel, first.duel]);
      // It counts for the ladder like any duel.
      const ladder = seen.ladder.map((row) => [row.who, row.won, row.lost]);
      expect(ladder.slice(0, 2)).toEqual([
        ['bob', 2, 0],
        ['dan', 1, 1],
      ]);
      expect(ladder).toHaveLength(4);
    }
    // One row, and its matches are in no other.
    expect(await keptIn(store)).toEqual([]);
    expect(await cupsIn(store)).toHaveLength(1);
  });

  it('answers a press with the same board the page would get by asking', async () => {
    const { presses, board, cupOf, lockMatch, does, now } = duelTable({ store: makeStore() });
    const opened = await presses('ann', opens(now()));
    expect(opened).toEqual({ ok: true, id: cupId(DUEL_GROUP, 1), board: await board('ann') });
    await does('ann', { do: 'stop', id: cupId(DUEL_GROUP, 1) });
    const id = await cupOf(FOUR);
    const started = await presses('ann', { do: 'start', id });
    expect(started).toEqual({ ok: true, id, board: await board('ann') });
    // A press on a match answers with the duel's id, as any press on a duel does.
    const duel = await lockMatch(id, 1);
    const said = await presses('dan', { do: 'say', id: duel, won: 'a', way: 'cs' });
    expect(said).toEqual({ ok: true, id: duel, board: await board('dan') });
  });

  it('two who open one at the same moment get one, with one of them in it', async () => {
    const { store, presses, board, now } = duelTable({ store: makeStore() });
    const got = await Promise.all(['ann', 'bob'].map((who) => presses(who, opens(now()))));
    expect(got.map(({ ok }) => ok).sort()).toEqual([false, true]);
    expect(got.find(({ ok }) => !ok)).toEqual({ ok: false, status: 409, error: CUP_NO.cupOn });
    expect(await cupsIn(store)).toHaveLength(1);
    const { cup, cups } = await board(null);
    expect(cups[cup ?? '']?.players).toHaveLength(1);
  });

  it('can be changed until it starts, and loses nobody who signs up in the same moment', async () => {
    const { store, presses, cupOf, cup } = duelTable({ store: makeStore() });
    const id = await cupOf(['ann', 'bob', 'cat']);
    const rules = { lives: 2, card: 'mirror', games: 'long', order: 'draw', minutes: 1_440 };
    const until = T0 + 3 * HOUR;
    const saveCup = vi.spyOn(store, 'saveCup');
    const got = await Promise.all([
      presses('dan', { do: 'join', id }),
      presses('ann', edits(id, until, rules)),
    ]);
    expect(got.map(({ ok }) => ok)).toEqual([true, true]);
    // One of them was slower, and was decided again on what was true by then.
    const wrote = await Promise.all(saveCup.mock.results.map(({ value }) => value));
    expect(wrote.sort()).toEqual(['lost', 'written', 'written']);
    const seen = await cup(id);
    expect(seen).toMatchObject({ step: 'open', until, edited: { by: 'ann', at: T0 } });
    expect(names(seen.players)).toEqual([...FOUR]);
    // What is kept is what was sent, and nothing else of the press.
    const [kept] = await cupsIn(store);
    expect(kept?.rules).toEqual(rules);
    expect(kept?.edit).toEqual({ n: 0, by: 'ann', at: T0 });
  });

  it('two matches that end at the same moment both count, and the next one has both winners', async () => {
    const { store, presses, cupOn, lockMatch, match, wait } = duelTable({ store: makeStore() });
    const id = await cupOn(FOUR);
    const [one, two] = [await lockMatch(id, 1), await lockMatch(id, 2)];
    const saveCup = vi.spyOn(store, 'saveCup');
    const got = await Promise.all([
      presses('ann', { do: 'say', id: one, won: 'b', way: 'blood' }),
      presses('cat', { do: 'say', id: two, won: 'a', way: 'tower' }),
    ]);
    expect(got.map(({ ok }) => ok)).toEqual([true, true]);
    // One of them was slower, and was decided again on what was true by then.
    const wrote = await Promise.all(saveCup.mock.results.map(({ value }) => value));
    expect(wrote.sort()).toEqual(['lost', 'written', 'written']);
    wait(MINUTE);
    expect(await match(id, 3)).toMatchObject({ who: { a: 'dan', b: 'bob' }, at: null });
  });

  it('loses nobody when all of them press in the same moment, as many as there can be', async () => {
    const { does, presses, refused, cup, board, now } = duelTable({ store: makeStore(), group: CROWD });
    const id = await does('p1', opens(now()));
    const all = Array.from({ length: CUP_MOST }, (_, n) => `p${n + 1}`);
    const joined = await Promise.all(all.slice(1).map((who) => presses(who, { do: 'join', id })));
    expect(joined.filter(({ ok }) => !ok)).toEqual([]);
    expect(names((await cup(id)).players).sort()).toEqual([...all].sort());
    expect(await refused('hana', { do: 'join', id })).toEqual(no(409, CUP_NO.cupFull));

    await does('p1', { do: 'start', id });
    const { duels } = await board(null);
    const locks = Object.values(duels).flatMap((duel) =>
      [duel.a, duel.b ?? ''].map((who) => ({ who, duel })),
    );
    expect(locks).toHaveLength(CUP_MOST);
    const locked = await Promise.all(
      locks.map(({ who, duel }, n) => presses(who, { do: 'lock', id: duel.id, champ: `C${n}` })),
    );
    expect(locked.filter(({ ok }) => !ok)).toEqual([]);
    const steps = Object.values((await board(null)).duels).map(({ step }) => step);
    expect(steps).toEqual(Array.from({ length: CUP_MOST / 2 }, () => 'play'));
  }, 60_000);

  it('a duel and a match between the same two stay apart', async () => {
    const { does, view, board, cupOn, pairOf, fight } = duelTable({ store: makeStore() });
    const id = await cupOn(FOUR);
    const { duel } = await pairOf(id, 1);
    // Called, taken, played and lost beside the match, and then the revenge for it.
    const plain = await fight('dan', 'ann');
    expect(await view(plain, 'dan')).toMatchObject({ step: 'done', cup: null, does: ['revenge'] });
    const again = await does('dan', { do: 'revenge', id: plain });
    expect(await view(duel)).toMatchObject({ step: 'pick', cup: { no: 1 } });
    expect((await board('ann')).open.sort()).toEqual([again, duel, (await pairOf(id, 2)).duel].sort());
  });
});

describe('who may press on a tournament', () => {
  it('is whoever opened it, and a host; everybody else gets in and out', async () => {
    const { cupOf, refused, does, cup } = duelTable();
    const id = await cupOf(['ann', 'bob', 'cat']);
    for (const body of [
      { do: 'start' },
      { do: 'stop' },
      { do: 'kick', who: 'ann' },
      { do: 'move', who: 'bob', to: 0 },
    ]) {
      expect(await refused('bob', { ...body, id })).toEqual(no(403, CUP_NO.cupRuns));
    }
    expect(await refused('bob', { do: 'join', id })).toEqual(no(409, CUP_NO.cupIn));
    expect(await refused('dan', { do: 'quit', id })).toEqual(no(409, CUP_NO.cupNotIn));
    await does('bob', { do: 'quit', id });
    expect(await refused('ann', { do: 'start', id })).toEqual(no(409, CUP_NO.cupFew));
    await does('bob', { do: 'join', id });
    await does('ann', { do: 'move', id, who: 'bob', to: 0 });
    await does('hana', { do: 'kick', id, who: 'cat' });
    await does('hana', { do: 'join', id });
    expect(names((await cup(id)).players)).toEqual(['bob', 'ann', 'hana']);
    await does('hana', { do: 'start', id });
    // From then on only a host.
    expect(await refused('ann', { do: 'stop', id })).toEqual(no(403, CUP_NO.cupHost));
    expect(await refused('ann', { do: 'kick', id, who: 'bob' })).toEqual(no(403, CUP_NO.cupHost));
    expect(await refused('dan', { do: 'join', id })).toEqual(no(409, CUP_NO.cupShut));
  });

  it('is the session, whatever a body says', async () => {
    const { cupOf, does, cup } = duelTable();
    const id = await cupOf(['ann', 'bob', 'cat']);
    await does('dan', { do: 'join', id, who: 'hana', me: 'hana', host: true });
    await does('bob', { do: 'quit', id, who: 'ann' });
    expect(names((await cup(id)).players)).toEqual(['ann', 'cat', 'dan']);
  });

  it('shows somebody who is not in the group all of it and no button', async () => {
    const { cupOf, does, board, pairOf } = duelTable();
    const id = await cupOf(FOUR);
    expect((await board('hana')).cups[id]?.does).toEqual(['join', 'start', 'stop', 'kick', 'edit', 'move']);
    for (const step of ['open', 'on']) {
      for (const who of ['stranger', null]) {
        const seen = await board(who);
        expect(seen).toMatchObject({ me: null, canCup: false, cup: id });
        expect(seen.cups[id]).toMatchObject({ step, does: [], mine: null });
        expect(Object.values(seen.duels).flatMap((view) => view.does)).toEqual([]);
      }
      if (step === 'open') await does('ann', { do: 'start', id });
    }
    expect((await board('stranger')).duels[(await pairOf(id, 1)).duel]).toBeDefined();
  });

  it('says no to a tournament nobody has, to one too soon or too late, and to a second one', async () => {
    const { refused, cupOf, now } = duelTable();
    expect(await refused('ann', { do: 'join', id: NOBODY })).toEqual(no(404, CUP_GONE));
    for (const until of [now() + 9 * MINUTE, now() + 15 * 24 * HOUR]) {
      expect(await refused('ann', opens(now(), { until }))).toEqual(no(409, CUP_NO.cupTime));
    }
    await cupOf(['ann']);
    expect(await refused('bob', opens(now()))).toEqual(no(409, CUP_NO.cupOn));
  });

  it('gives up with a sentence when somebody else is faster every time, and writes nothing', async () => {
    const real = memoryDuelStore();
    const id = await duelTable({ store: real }).cupOf(['ann']);
    const saveCup = vi.fn(async () => 'lost' as const);
    const { refused } = duelTable({ store: { ...real, saveCup } });
    expect(await refused('bob', { do: 'join', id })).toEqual(no(409, DUEL_BUSY));
    expect(saveCup.mock.calls.length).toBeGreaterThan(5);
    expect((await cupsIn(real))[0]?.in).toHaveLength(1);
  });

  it('is told when there are no duels here at all', async () => {
    const { refused, now } = duelTable({ store: { ...memoryDuelStore(), read: async () => null } });
    expect(await refused('ann', opens(now()))).toEqual(no(404, DUEL_NOT_HERE));
    expect(await refused('ann', { do: 'join', id: NOBODY })).toEqual(no(404, DUEL_NOT_HERE));
  });
});

describe('changing a tournament before it starts', () => {
  const RULES = { lives: 2, card: 'spin', games: 'normal', order: 'ladder', minutes: 60 };

  it('whoever opened it does, and everybody sees the new start and the new rules', async () => {
    const { cupOf, presses, board, cup, wait } = duelTable();
    const id = await cupOf(FOUR);
    wait(MINUTE);
    const until = T0 + 2 * HOUR;
    const got = await presses('ann', edits(id, until, RULES));
    expect(got).toEqual({ ok: true, id, board: await board('ann') });
    for (const who of [...FOUR, 'hana', 'stranger', null]) {
      const seen = await cup(id, who);
      expect(seen).toMatchObject({ no: 1, by: 'ann', step: 'open', until, rules: RULES });
      expect(seen.edited).toEqual({ by: 'ann', at: T0 + MINUTE });
      expect(names(seen.players)).toEqual([...FOUR]);
      expect(seen.does.includes('edit')).toBe(who === 'ann' || who === 'hana');
    }
  });

  it('a host does as well, and nobody else', async () => {
    const { cupOf, refused, does, cup } = duelTable();
    const id = await cupOf(['ann', 'bob', 'cat']);
    const change = edits(id, T0 + 2 * HOUR, RULES);
    // Bob is in it, and Dan is not.
    for (const who of ['bob', 'dan']) expect(await refused(who, change)).toEqual(no(403, CUP_NO.cupRuns));
    expect(await cup(id)).toMatchObject({ until: T0 + HOUR, rules: { lives: 1 }, edited: null });
    await does('hana', change);
    expect(await cup(id)).toMatchObject({
      ...{ by: 'ann', until: T0 + 2 * HOUR, rules: RULES },
      edited: { by: 'hana', at: T0 },
    });
  });

  it('not to a start too soon or too late, and not one that nobody has', async () => {
    const { cupOf, refused, cup, now } = duelTable();
    const id = await cupOf(FOUR);
    for (const until of [now() + 9 * MINUTE, now() + 15 * 24 * HOUR]) {
      expect(await refused('ann', edits(id, until, RULES))).toEqual(no(409, CUP_NO.cupTime));
    }
    expect(await cup(id)).toMatchObject({ until: T0 + HOUR, rules: { lives: 1 }, edited: null });
    expect(await refused('ann', edits(NOBODY, T0 + 2 * HOUR))).toEqual(no(404, CUP_GONE));
  });

  it('until the last minute, and not after the start', async () => {
    const { cupOf, refused, does, cup, wait, now } = duelTable();
    const id = await cupOf(FOUR);
    wait(59 * MINUTE);
    await does('ann', edits(id, T0 + HOUR, { card: 'choice' }));
    // The clock starts it, and nobody has looked since.
    wait(MINUTE);
    for (const who of ['ann', 'hana']) {
      expect(await refused(who, edits(id, T0 + 3 * HOUR, RULES))).toEqual(no(409, CUP_NO.cupShut));
    }
    expect(await refused('bob', edits(id, T0 + 3 * HOUR))).toEqual(no(403, CUP_NO.cupRuns));
    expect(await cup(id, 'hana')).toMatchObject({
      ...{ step: 'on', since: T0 + HOUR, rules: { lives: 1, card: 'choice' } },
      ...{ edited: null, does: ['stop', 'kick'] },
    });
    await does('hana', { do: 'stop', id });
    expect(await refused('hana', edits(id, now() + HOUR))).toEqual(no(409, CUP_NO.cupOver));
  });

  it('it starts at the new time and is played by the new rules, with whoever came until then', async () => {
    const { cupOf, does, cup, wait, pairOf, view } = duelTable();
    const id = await cupOf(['ann', 'bob', 'cat']);
    await does('ann', edits(id, T0 + 3 * HOUR, { lives: 2, minutes: 60 }));
    wait(2 * HOUR);
    expect(await cup(id)).toMatchObject({ step: 'open', until: T0 + 3 * HOUR, matches: [] });
    await does('dan', { do: 'join', id });
    wait(HOUR);
    const seen = await cup(id);
    expect(seen).toMatchObject({ step: 'on', since: T0 + 3 * HOUR, until: null });
    expect(seen.players.map(({ who, lives }) => [who, lives])).toEqual(FOUR.map((who) => [who, 2]));
    expect(seen.matches.map(({ name }) => name)).toEqual([
      ...['Upper bracket, round 1', 'Upper bracket, round 1', 'Lower bracket, round 1'],
      ...['Upper final', 'Lower final', 'Final'],
    ]);
    // An hour to lock from the new start, and not half an hour from the old one.
    expect((await view((await pairOf(id, 1)).duel)).until).toBe(T0 + 4 * HOUR);
  });

  it('saved as it is, nobody has changed anything', async () => {
    const { cupOf, does, cup, wait } = duelTable();
    const id = await cupOf(['ann', 'bob']);
    await does('ann', edits(id, T0 + HOUR));
    expect((await cup(id)).edited).toBeNull();
    await does('ann', edits(id, T0 + HOUR, RULES));
    wait(MINUTE);
    await does('hana', edits(id, T0 + HOUR, RULES));
    expect((await cup(id)).edited).toEqual({ by: 'ann', at: T0 });
  });
});

describe('the number of a tournament', () => {
  it('is handed on by one that never started, and kept by one that did', async () => {
    const { store, does, cupOf, cupOn, cup, playMatch, wait } = duelTable();
    // Called off, and then one that nobody came to.
    await does('ann', { do: 'stop', id: await cupOf(['ann']) });
    await cupOf(['ann', 'bob']);
    wait(HOUR);
    const id = await cupOn(['ann', 'bob', 'cat']);
    expect(await cup(id)).toMatchObject({ no: 1, step: 'on' });
    await playMatch(id, 2, 'bob');
    await playMatch(id, 3, 'ann');
    // One that was called off half way was the second one all the same.
    await does('hana', { do: 'stop', id: await cupOn(['ann', 'bob', 'cat']) });
    expect(await cup(await cupOf(['cat']))).toMatchObject({ no: 3 });
    const kept = await cupsIn(store);
    expect(kept.map((one) => one.no)).toEqual([1, 1, 1, 2, 3]);
    expect(kept.map((one) => one.id)).toEqual([1, 2, 3, 4, 5].map((nth) => cupId(DUEL_GROUP, nth)));
  });

  it('two who open the next one at the same moment, after one that never started, get number one', async () => {
    const { store, does, presses, cupOf, board, now } = duelTable();
    await does('ann', { do: 'stop', id: await cupOf(['ann']) });
    const got = await Promise.all(['bob', 'cat'].map((who) => presses(who, opens(now()))));
    expect(got.map(({ ok }) => ok).sort()).toEqual([false, true]);
    const { cup, cups } = await board(null);
    expect(cups[cup ?? '']).toMatchObject({ no: 1, step: 'open' });
    expect((await cupsIn(store)).map(({ no: nth, step }) => [nth, step.name])).toEqual([
      [1, 'off'],
      [1, 'open'],
    ]);
  });

  it('can be had when this build cannot read a tournament that is there', async () => {
    const { store, rows } = duelTables();
    const { does, cupOf, cup, board } = duelTable({ store });
    const duel = await does('ann', callout('bob'));
    await cupOf(['ann']);
    const row = rows.get(cupId(DUEL_GROUP, 1));
    rows.set(cupId(DUEL_GROUP, 1), { ...row, state: { kind: 'cup', step: { name: 'party' } } } as never);

    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await board(null)).toMatchObject({ cup: null, open: [duel] });
    const id = await cupOf(['bob']);
    expect(id).toBe(cupId(DUEL_GROUP, 2));
    expect(await cup(id)).toMatchObject({ by: 'bob' });
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(cupId(DUEL_GROUP, 1)), expect.anything());
    errors.mockRestore();
  });
});

describe('what the clock does to a tournament', () => {
  it('it starts by itself, and the first press on a match writes all of it down', async () => {
    const { store, does, cupOf, cup, pairOf, wait, view } = duelTable();
    const id = await cupOf(FOUR);
    wait(HOUR + MINUTE);
    expect(await cup(id)).toMatchObject({ step: 'on', since: T0 + HOUR });
    expect((await cupsIn(store))[0]).toMatchObject({ step: { name: 'open' }, started: null, duels: {} });
    const { duel } = await pairOf(id, 1);
    await does('ann', { do: 'lock', id: duel, champ: 'C1' });
    // That press is the first anybody has heard of the match, so from then on they have their time.
    expect(await view(duel)).toMatchObject({
      locked: { a: true, b: false },
      until: T0 + HOUR + MINUTE + 30 * MINUTE,
    });
    expect((await cupsIn(store))[0]).toMatchObject({ step: { name: 'on' }, started: T0 + HOUR });
  });

  it('whoever does not come is out, whoever is there goes on, and nobody has to press for it', async () => {
    const { does, cupOn, pairOf, match, cup, wait } = duelTable();
    const id = await cupOn(FOUR);
    await does('dan', { do: 'lock', id: (await pairOf(id, 1)).duel, champ: 'C1' });
    wait(30 * MINUTE);
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'late' });
    expect(await match(id, 2)).toMatchObject({ won: null, how: 'nobody' });
    // Nobody is left to play against.
    expect(await cup(id)).toMatchObject({ step: 'done', won: 'dan' });
  });

  it('is off when too few have signed up, and the next one can be opened', async () => {
    const { cupOf, cup, wait, board } = duelTable();
    const id = await cupOf(['ann', 'bob']);
    wait(HOUR);
    expect(await cup(id)).toMatchObject({ step: 'off', off: { why: 'few', by: null } });
    expect((await board('cat')).canCup).toBe(true);
    const next = await cupOf(['cat']);
    expect(next).not.toBe(id);
    expect(await board(null)).toMatchObject({ cup: next });
  });

  it('sets the list by the ladder of the moment it starts, whether somebody pressed or not', async () => {
    const table = async () => {
      const one = duelTable();
      await one.fight('cat', 'dan');
      const id = await one.cupOf(FOUR, { order: 'ladder' });
      await one.fight('ann', 'dan');
      return { ...one, id };
    };
    const [clock, hand] = [await table(), await table()];
    await hand.does('ann', { do: 'start', id: hand.id });
    clock.wait(HOUR);
    // Dan has won twice, Bob has not played, and of the two who lost Cat signed up later than Ann did.
    const list = names((await clock.cup(clock.id)).players);
    expect(list.slice(0, 2)).toEqual(['dan', 'bob']);
    expect(names((await hand.cup(hand.id)).players)).toEqual(list);
    // A duel that ends after the start changes nothing, before anybody has pressed and after it.
    await clock.fight('dan', 'bob');
    await clock.fight('dan', 'cat');
    expect(names((await clock.cup(clock.id)).players)).toEqual(list);
    const { a, duel } = await clock.pairOf(clock.id, 1);
    await clock.does(a, { do: 'lock', id: duel, champ: 'C1' });
    expect(names((await clock.cup(clock.id)).players)).toEqual(list);
  });
});

describe('the first look at a match the clock has opened', () => {
  // This group has no channel. What one gets to read is `tellCup.test.ts`.
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The page as the site answers it: what is new is written down once the answer is on its way. */
  function site({ store, now }: Table) {
    const tasks: (() => Promise<unknown>)[] = [];
    const { client } = recordingClient({ groups: [], discord_config: [], players: [] });
    const place = { client, groupId: DUEL_GROUP, store, group: DUELLISTS, origin: null };
    const due = () => tellCups(place, { now, schedule: (task) => tasks.push(task) });
    const look = async (me: string | null = null): Promise<DuelBoard> => {
      const seen = await duelBoardFor(store, DUELLISTS, { me, host: false }, { now, due });
      if (seen === null) throw new Error('there are no duels here');
      return seen;
    };
    const answered = () => Promise.all(tasks.splice(0).map((task) => task()));
    const saveCup = vi.spyOn(store, 'saveCup');
    /** What came of every write since the last time somebody asked. */
    const writes = () => Promise.all(saveCup.mock.results.splice(0).map(({ value }) => value));
    return { look, answered, writes };
  }
  /** Until when, for every match that is on. */
  const untils = ({ open, duels }: DuelBoard) => open.map((duel) => duels[duel]?.until);

  it.each([
    ['a minute after the start', MINUTE],
    ['five hours after the start', 5 * HOUR],
    ['three days after the start', 72 * HOUR],
  ])('gives everybody all of their time: %s', async (_, late) => {
    const table = duelTable();
    const { look, answered, writes } = site(table);
    const id = await table.cupOf(FOUR);
    await writes();
    await look();
    await answered();
    expect(await writes()).toEqual(['written']);

    table.wait(HOUR + late);
    const full = table.now() + 30 * MINUTE;
    const first = await look('ann');
    expect(first.cups[id]).toMatchObject({ step: 'on', since: T0 + HOUR });
    expect(untils(first)).toEqual([full, full]);
    await answered();
    expect(await writes()).toEqual(['written']);

    // From then on it is the same for everybody, and there is nothing left to write.
    table.wait(MINUTE);
    for (const who of ['ann', 'dan', null]) expect(untils(await look(who))).toEqual([full, full]);
    await answered();
    expect(await writes()).toEqual([]);
    table.wait(29 * MINUTE);
    expect((await look()).cups[id]).toMatchObject({ step: 'done', won: null });
  });

  it('is the same one for two who look at the same moment', async () => {
    const table = duelTable();
    const { look, answered, writes } = site(table);
    await table.cupOf(FOUR);
    await hears(table);
    table.wait(6 * HOUR);
    await writes();
    const full = table.now() + 30 * MINUTE;
    const both = await Promise.all([look('ann'), look('dan')]);
    expect(both.map(untils)).toEqual([
      [full, full],
      [full, full],
    ]);
    await answered();
    // One of the two was slower, and then there was nothing left to write.
    expect((await writes()).sort()).toEqual(['lost', 'written']);
    table.wait(MINUTE);
    expect(untils(await look())).toEqual([full, full]);
    await answered();
    expect(await writes()).toEqual([]);
  });

  it('is exact for whoever is there when it opens', async () => {
    const table = duelTable();
    const { look, answered } = site(table);
    await table.cupOf(FOUR);
    table.wait(HOUR + MINUTE - 1);
    const full = T0 + HOUR + 30 * MINUTE;
    expect(untils(await look())).toEqual([full, full]);
    await answered();
    table.wait(20 * MINUTE);
    expect(untils(await look())).toEqual([full, full]);
  });

  it('holds in the middle of a tournament too: whoever ran out of time was out at that moment', async () => {
    const table = duelTable();
    const { does, cupOn, pairOf, playMatch, match, wait, now, view } = table;
    const { look, answered } = site(table);
    const id = await cupOn(FOUR);
    await playMatch(id, 2, 'bob');
    await does('dan', { do: 'lock', id: (await pairOf(id, 1)).duel, champ: 'C1' });
    await look();
    await answered();
    wait(9 * HOUR);
    const full = now() + 30 * MINUTE;
    expect(untils(await look('cat'))).toEqual([full]);
    await answered();
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'late', at: T0 + 30 * MINUTE });
    wait(MINUTE);
    const final = await pairOf(id, 3);
    expect(final).toMatchObject({ a: 'dan', b: 'bob' });
    // Dan has slept through nothing: both still have to lock, and the time is the one that was shown.
    expect(await view(final.duel, 'dan')).toMatchObject({
      step: 'pick',
      until: full,
      does: ['lock', 'leave'],
    });
  });
});

describe('a host', () => {
  it('corrects a match, and whoever really won plays the next one', async () => {
    const { does, refused, cupOn, playMatch, pairOf, match, view, cup } = duelTable();
    const id = await cupOn(FOUR);
    await playMatch(id, 1, 'ann');
    await playMatch(id, 2, 'bob');
    const before = await pairOf(id, 3);
    expect(before).toMatchObject({ a: 'ann', b: 'bob' });
    await does('ann', { do: 'lock', id: before.duel, champ: 'C1' });

    const put = { do: 'put', id, no: 1, won: 'dan' };
    expect(await refused('ann', put)).toEqual(no(403, CUP_NO.cupHost));
    expect((await match(id, 1, 'ann')).puts).toBe(false);
    expect((await match(id, 1, 'hana')).puts).toBe(true);
    await does('hana', put);
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'host' });
    const after = await pairOf(id, 3);
    expect(after).toMatchObject({ a: 'dan', b: 'bob' });
    expect(await view(after.duel)).toMatchObject({ step: 'pick', locked: { a: false, b: false } });
    // Ann still has the old one open in her window.
    expect(await refused('ann', { do: 'leave', id: before.duel })).toEqual(no(404, DUEL_GONE));

    await playMatch(id, 3, 'dan');
    expect(await refused('hana', { ...put, won: 'ann' })).toEqual(no(409, CUP_NO.cupLate));
    expect(await cup(id)).toMatchObject({ step: 'done', won: 'dan' });
  });

  describe('corrects one the clock has ended', () => {
    /** Ann waits for the winner of Bob and Cat. Neither of them comes, so the cup is hers without a game. */
    const nobodyCame = async () => {
      const table = duelTable();
      const id = await table.cupOn(['ann', 'bob', 'cat']);
      expect((await table.match(id, 2)).who).toEqual({ a: 'bob', b: 'cat' });
      table.wait(30 * MINUTE);
      expect(await table.cup(id)).toMatchObject({ step: 'done', won: 'ann' });
      expect((await table.board(null)).champions).toMatchObject([{ cup: id, who: 'ann' }]);
      return { ...table, id, put: { do: 'put', id, no: 2, won: 'bob' } };
    };

    it('and it is on again, with a final', async () => {
      const { id, put, does, refused, match, cup, board, playMatch, now } = await nobodyCame();
      expect((await match(id, 2, 'hana')).puts).toBe(true);
      await does('hana', put);
      expect(await cup(id)).toMatchObject({ step: 'on', won: null });
      expect(await match(id, 3)).toMatchObject({ who: { a: 'ann', b: 'bob' }, name: 'Final', at: null });
      expect(await board(null)).toMatchObject({ cup: id, champions: [], canCup: false });
      expect(await refused('dan', opens(now()))).toEqual(no(409, CUP_NO.cupOn));
      expect(await refused('hana', put)).toEqual(no(409, CUP_NO.cupThere));
      await playMatch(id, 3, 'bob');
      expect(await cup(id)).toMatchObject({ step: 'done', won: 'bob', second: 'ann' });
    });

    it('but not while the next one takes sign-ups or is on', async () => {
      const { id, put, does, refused, match, cup, cupOf, cupOn } = await nobodyCame();
      const next = await cupOf(['dan']);
      expect((await match(id, 2, 'hana')).puts).toBe(false);
      expect(await refused('hana', put)).toEqual(no(409, CUP_NO.cupNext));
      await does('dan', { do: 'stop', id: next });
      const third = await cupOn(['dan', 'bob', 'cat']);
      expect(await refused('hana', put)).toEqual(no(409, CUP_NO.cupNext));
      expect(await cup(id)).toMatchObject({ step: 'done', won: 'ann' });
      await does('hana', { do: 'stop', id: third });
      await does('hana', put);
      expect(await cup(id)).toMatchObject({ step: 'on' });
    });
  });

  it('takes somebody back in who had given up', async () => {
    const { does, refused, cupOn, playMatch, match, cup } = duelTable();
    const id = await cupOn(FOUR);
    await does('dan', { do: 'quit', id });
    expect(await match(id, 1)).toMatchObject({ won: 'a', how: 'left' });
    await does('hana', { do: 'put', id, no: 1, won: 'dan' });
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'host' });
    await playMatch(id, 2, 'bob');
    // They are in it like anybody else again, and not out the moment the final is there.
    expect(await match(id, 3)).toMatchObject({ who: { a: 'dan', b: 'bob' }, at: null });
    expect((await cup(id, 'dan')).does).toEqual(['quit']);
    expect(await refused('ann', { do: 'quit', id })).toEqual(no(409, CUP_NO.cupOut));
    await playMatch(id, 3, 'dan');
    expect(await cup(id)).toMatchObject({ step: 'done', won: 'dan' });
  });

  it('decides what the two of a match do not agree about', async () => {
    const { does, refused, cupOn, lockMatch, match, view } = duelTable();
    const id = await cupOn(FOUR);
    const duel = await lockMatch(id, 1);
    await does('ann', { do: 'say', id: duel, won: 'a', way: 'cs' });
    await does('dan', { do: 'answer', id: duel, right: false });
    await does('dan', { do: 'ask', id: duel });
    const decide = { do: 'decide', id: duel, won: 'b', way: 'cs' };
    expect(await refused('cat', decide)).toEqual(no(403, DUEL_NO.notHost));
    expect((await view(duel, 'hana')).does).toContain('decide');
    await does('hana', decide);
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'played' });
  });

  it('calls it off, and what was won so far still counts for the ladder', async () => {
    const { does, cupOn, playMatch, cup, board } = duelTable();
    const id = await cupOn(FOUR);
    await playMatch(id, 1, 'dan');
    await does('hana', { do: 'stop', id });
    expect(await cup(id)).toMatchObject({ step: 'off', off: { why: 'called', by: 'hana' }, won: null });
    const seen = await board('ann');
    expect(seen).toMatchObject({ open: [], champions: [], canCup: true });
    expect(names(seen.ladder)).toEqual(['dan', 'ann']);
  });
});

describe('a match is a duel, except that the bracket goes on', () => {
  it('has no revenge', async () => {
    const { cupOn, playMatch, refused, view } = duelTable();
    const id = await cupOn(FOUR);
    const duel = await playMatch(id, 1, 'dan');
    expect((await view(duel, 'ann')).does).toEqual([]);
    expect(await refused('ann', { do: 'revenge', id: duel })).toEqual(no(409, DUEL_NO.noRevenge));
  });

  it('takes what the others think, and nobody else’s word on who won', async () => {
    const { cupOn, pairOf, does, refused, view } = duelTable();
    const id = await cupOn(FOUR);
    const { duel } = await pairOf(id, 1);
    await does('cat', { do: 'call', id: duel, won: 'b' });
    expect(await view(duel)).toMatchObject({ calls: { a: [], b: ['cat'] } });
    const say = { do: 'say', id: duel, won: 'b', way: 'cs' };
    expect(await refused('cat', say)).toEqual(no(403, DUEL_NO.notYours));
    const lock = { do: 'lock', id: duel, champ: 'nobody' };
    expect(await refused('ann', lock)).toEqual(no(409, DUEL_NO.noChamp));
  });

  it('is off when somebody quits before the game, and lost once it can have been played', async () => {
    const { cupOn, lockMatch, does, wait, match, view, cup, board } = duelTable();
    const id = await cupOn(FOUR);
    await does('ann', { do: 'quit', id });
    expect(await match(id, 1)).toMatchObject({ won: 'b', how: 'left' });
    expect((await board(null)).ladder).toEqual([]);

    const duel = await lockMatch(id, 2);
    wait(10 * MINUTE);
    await does('bob', { do: 'quit', id });
    expect(await view(duel)).toMatchObject({ step: 'done', won: 'b' });
    expect(names((await board(null)).ladder)).toEqual(['cat', 'bob']);
    expect((await match(id, 3)).who).toEqual({ a: 'dan', b: 'cat' });
    expect((await cup(id)).players.map(({ lives }) => lives)).toEqual([0, 0, 1, 1]);
  });

  it('leaves the crown where it is, also when the king loses one', async () => {
    const { does, wait, board, cupOn, playMatch } = duelTable();
    const crown = await does('ann', callout('bob', { crown: true, card: 'mirror' }));
    await does('bob', { do: 'accept', id: crown });
    for (const _ of [1, 2]) {
      await does('ann', { do: 'say', id: crown, won: 'b', way: 'blood' });
      wait(MINUTE);
    }
    const id = await cupOn(['ann', 'bob', 'cat']);
    await playMatch(id, 2, 'cat');
    expect((await board(null)).king).toMatchObject({ who: 'bob', defenses: 0, dodges: 0 });
  });

  it('with two lives the one who has not lost starts the final one game up', async () => {
    const { cupOn, playMatch, match, view, cup } = duelTable();
    const id = await cupOn(FOUR, { lives: 2 });
    await playMatch(id, 1, 'ann');
    await playMatch(id, 2, 'bob');
    // Whoever lost goes on below, and so does the one who loses the last match of the upper bracket.
    const { matches } = await cup(id);
    const [below, upper, lower] = [
      matches.find(({ part, round }) => part === 'down' && round === 0),
      matches.find(({ part, round }) => part === 'up' && round === 1),
      matches.find(({ part, round }) => part === 'down' && round === 1),
    ];
    await playMatch(id, below?.no ?? 0, 'dan');
    await playMatch(id, upper?.no ?? 0, 'ann');
    await playMatch(id, lower?.no ?? 0, 'bob');
    const final = await match(id, 6);
    expect(final).toMatchObject({ who: { a: 'ann', b: 'bob' }, score: { a: 1, b: 0 }, name: 'Final' });
    expect((await view(final.duel ?? '')).cup).toMatchObject({ needs: 2, lead: 'a' });
    await playMatch(id, 6, 'ann');
    expect(await cup(id)).toMatchObject({ won: 'ann', second: 'bob', third: ['dan'] });
  });
});

describe('what never leaves the server', () => {
  it('is a champion the other one of a match has locked, and what the next draws come from', async () => {
    const dice = 0.123456789;
    const { does, cupOn, pairOf, board, presses, wait, store } = duelTable({ rng: () => dice });
    const id = await cupOn(FOUR, { card: 'choice' });
    const { duel } = await pairOf(id, 1);
    await does('ann', { do: 'lock', id: duel, champ: 'C17' });
    const [kept] = await cupsIn(store);
    expect(kept?.dice).toBe(Math.floor(dice * 2 ** 32));
    for (const who of [...FOUR, 'hana', 'stranger', null]) {
      const seen = JSON.stringify(await board(who));
      expect(seen.includes('C17')).toBe(who === 'ann');
      expect(seen).not.toContain(String(kept?.dice));
      for (const key of ['"dice"', '"owns"', '"told"', '"C0"']) expect(seen).not.toContain(key);
    }
    for (const [who, body] of [
      ['dan', { do: 'lock', id: duel, champ: 'nobody' }],
      ['dan', { do: 'call', id: duel, won: 'a' }],
      ['cat', { do: 'call', id: duel, won: 'a' }],
      ['hana', { do: 'join', id }],
    ] as const) {
      expect(JSON.stringify(await presses(who, body))).not.toContain('C17');
    }
    // Dan lets the time run out. He gets to read that Ann had locked, not what.
    wait(30 * MINUTE);
    expect(JSON.stringify(await board('dan'))).not.toContain('C17');
  });
});

describe('a game the PC app caught', () => {
  const world = async () => DUELLISTS;

  it('decides a match, once, and the winner goes on', async () => {
    const { store, clock, cupOn, lockMatch, view, match, now } = duelTable();
    const id = await cupOn(FOUR);
    const duel = await lockMatch(id, 1);
    const game = caught(['dan', 'ann'], now());
    const twice = await Promise.all([1, 2].map(() => catchDuelGame(store, world, game, clock)));
    expect(twice.sort()).toEqual([false, true]);
    expect(await catchDuelGame(store, world, game, clock)).toBe(false);
    expect(await view(duel)).toMatchObject({ step: 'done', won: 'b', games: [{ by: 'app', way: 'blood' }] });
    expect((await match(id, 3)).who).toEqual({ a: 'dan', b: null });
  });

  it('is the match’s before it is any other duel’s, and never both', async () => {
    const { store, clock, cupOn, lockMatch, onPoster, view, wait, now } = duelTable();
    const plain = await onPoster('ann', 'dan');
    const id = await cupOn(FOUR);
    const duel = await lockMatch(id, 1);
    const first = caught(['dan', 'ann'], now(), { id: 'first' });
    expect(await catchDuelGame(store, world, first, clock)).toBe(true);
    // The PC app of the other one has the same game.
    expect(await catchDuelGame(store, world, first, clock)).toBe(false);
    expect([(await view(duel)).step, (await view(plain)).step]).toEqual(['done', 'play']);
    wait(20 * MINUTE);
    const second = caught(['ann', 'dan'], now(), { id: 'second' });
    expect(await catchDuelGame(store, world, second, clock)).toBe(true);
    expect(await view(plain)).toMatchObject({ step: 'done', won: 'a' });
  });

  it('is the other duel’s when it does not fit the match', async () => {
    const { store, clock, cupOn, lockMatch, onPoster, does, view, now, pairOf } = duelTable();
    const plain = await onPoster('ann', 'dan');
    const id = await cupOn(FOUR);
    const { duel } = await pairOf(id, 1);
    // Before both have locked it cannot have been the match.
    const one = caught(['ann', 'dan'], now(), { id: 'one' });
    expect(await catchDuelGame(store, world, one, clock)).toBe(true);
    expect([(await view(duel)).step, (await view(plain)).step]).toEqual(['pick', 'done']);

    // Nor with other champions than the ones they locked for it.
    const again = await does('dan', callout('ann'));
    await does('ann', { do: 'accept', id: again });
    await does('dan', { do: 'lock', id: again, champ: 'C5' });
    await does('ann', { do: 'lock', id: again, champ: 'C6' });
    await lockMatch(id, 1);
    const two = caught(['ann', 'dan'], now(), { id: 'two', sides: [{ champ: 'C6' }, { champ: 'C5' }] });
    expect(await catchDuelGame(store, world, two, clock)).toBe(true);
    expect([(await view(duel)).step, (await view(again)).step]).toEqual(['play', 'done']);
  });

  it('of a match over three games goes on to the next one', async () => {
    const { store, clock, cupOn, view, wait, now, pairOf, match } = duelTable();
    // In a Mirror the site has picked for both, so they are on the poster from the start.
    const id = await cupOn(FOUR, { games: 'long', card: 'mirror' });
    const { duel } = await pairOf(id, 1);
    const one = caught(['ann', 'dan'], now(), { id: 'one' });
    expect(await catchDuelGame(store, world, one, clock)).toBe(true);
    expect(await view(duel)).toMatchObject({ step: 'play', score: { a: 1, b: 0 } });
    expect(await catchDuelGame(store, world, one, clock)).toBe(false);
    wait(20 * MINUTE);
    const two = caught(['ann', 'dan'], now(), { id: 'two' });
    expect(await catchDuelGame(store, world, two, clock)).toBe(true);
    expect(await match(id, 1)).toMatchObject({ won: 'a', score: { a: 2, b: 0 } });
  });

  it('counts when the clock has started it and nobody has pressed since', async () => {
    const table = duelTable();
    const { store, clock, fight, cupOf, wait, now, match, pairOf } = table;
    await fight('ann', 'dan');
    // By the ladder, and in a Mirror there is nothing to lock.
    const id = await cupOf(FOUR, { card: 'mirror', order: 'ladder' });
    wait(HOUR + 5 * MINUTE);
    const { a, b, duel } = await pairOf(id, 1);
    // Whoever saw who meets whom has had it written down.
    await hears(table);
    wait(MINUTE);
    const game = caught([b, a], now());
    wait(10 * MINUTE);
    expect(await catchDuelGame(store, world, game, clock)).toBe(true);
    expect(await match(id, 1)).toMatchObject({ who: { a, b }, duel, won: 'b', how: 'played' });
  });

  it('calls the two of the next match, also when the tap was faster than the PC app', async () => {
    const table = duelTable();
    const { store, clock, cupOn, playMatch, lockMatch, does, wait, now, match } = table;
    const id = await cupOn(FOUR);
    await playMatch(id, 2, 'bob');
    const duel = await lockMatch(id, 1);
    await hears(table);
    const game = caught(['ann', 'dan'], now());
    wait(8 * MINUTE);
    await does('dan', { do: 'say', id: duel, won: 'a', way: 'blood' });
    wait(10_000);
    // By then the tap counts and the final is up, and nobody has looked.
    const due = vi.fn();
    expect(await catchDuelGame(store, world, game, { ...clock, due })).toBe(false);
    expect(due).toHaveBeenCalledTimes(1);
    expect(await match(id, 3)).toMatchObject({ who: { a: 'ann', b: 'bob' }, at: null });
    await hears(table);
    expect(await catchDuelGame(store, world, { ...game, id: 'other' }, { ...clock, due })).toBe(false);
    expect(due).toHaveBeenCalledTimes(1);
  });

  it('counts for somebody who played it on their other account', async () => {
    const { store, clock, cupOn, lockMatch, view, now } = duelTable();
    const id = await cupOn(FOUR);
    const duel = await lockMatch(id, 2);
    expect(await catchDuelGame(store, world, caught(['old-bob', 'cat'], now()), clock)).toBe(true);
    expect(await view(duel)).toMatchObject({ step: 'done', won: 'a' });
  });

  it('is decided again when somebody else in the tournament was faster', async () => {
    const { store, clock, cupOn, lockMatch, presses, view, now } = duelTable();
    const id = await cupOn(FOUR);
    const [one, two] = [await lockMatch(id, 1), await lockMatch(id, 2)];
    const [counted, said] = await Promise.all([
      catchDuelGame(store, world, caught(['ann', 'dan'], now()), clock),
      presses('cat', { do: 'say', id: two, won: 'a', way: 'cs' }),
    ]);
    expect([counted, said.ok]).toEqual([true, true]);
    expect(await view(one)).toMatchObject({ step: 'done', won: 'a' });
    expect((await view(two)).step).toBe('said');
  });
});

describe('two accounts of one person', () => {
  const both = { ...DUELLISTS.members, 'old-bob': { name: 'Before', signedIn: true } };
  const before = { ...DUELLISTS, members: both };
  const after = { ...DUELLISTS, same: { 'old-bob': 'bob' } };

  it('leaves somebody who gives one up their place, their match and what they opened', async () => {
    const old = duelTable({ group: before });
    const id = await old.cupOf(['old-bob', 'ann', 'cat', 'dan']);
    const later = duelTable({ store: old.store, group: after });
    const seen = await later.cup(id, 'bob');
    expect(seen).toMatchObject({ by: 'bob', does: ['quit', 'start', 'stop', 'kick', 'edit', 'move'] });
    await later.does('bob', { do: 'start', id });
    const { a, duel } = await later.pairOf(id, 1);
    expect(a).toBe('bob');
    await later.does('bob', { do: 'lock', id: duel, champ: 'C1' });
    // A page that has been open since before still says the old name.
    await later.does('hana', { do: 'kick', id, who: 'old-bob' });
    expect(await later.match(id, 1)).toMatchObject({ won: 'b', how: 'left' });
    for (const all of [await later.board('bob'), await cupsIn(old.store)]) {
      expect(JSON.stringify(all)).not.toContain('old-bob');
    }
  });

  it('has them on the list once, and after the start it goes on without the old one', async () => {
    const old = duelTable({ group: before });
    const id = await old.cupOf(['old-bob', 'bob', 'ann', 'cat']);
    const later = duelTable({ store: old.store, group: after });
    expect(names((await later.cup(id)).players)).toEqual(['bob', 'ann', 'cat']);

    await old.does('old-bob', { do: 'start', id });
    const { players, matches } = await later.cup(id);
    expect(names(players)).toEqual(['old-bob', 'bob', 'ann', 'cat']);
    expect(matches.slice(0, 2).map(({ who }) => who)).toEqual([
      { a: 'old-bob', b: 'cat' },
      { a: 'bob', b: 'ann' },
    ]);
    await later.playMatch(id, 2, 'bob');
    await later.does('cat', { do: 'lock', id: (await later.pairOf(id, 1)).duel, champ: 'C1' });
    later.wait(30 * MINUTE);
    expect((await later.match(id, 3)).who).toEqual({ a: 'cat', b: 'bob' });
  });

  it('says what they have changed under the name they have now, whichever of the two they press on', async () => {
    const old = duelTable({ group: before });
    const id = await old.cupOf(['old-bob', 'ann', 'cat']);
    await old.does('old-bob', edits(id, T0 + 2 * HOUR));
    expect((await old.cup(id)).edited).toEqual({ by: 'old-bob', at: T0 });
    const later = duelTable({ store: old.store, group: after });
    expect(await later.cup(id)).toMatchObject({ by: 'bob', edited: { by: 'bob', at: T0 } });
    expect(JSON.stringify(await later.board('bob'))).not.toContain('old-bob');
    for (const [who, hours] of [
      ['old-bob', 3],
      ['bob', 4],
    ] as const) {
      later.wait(MINUTE);
      await later.does(who, edits(id, T0 + hours * HOUR));
      const seen = await later.cup(id);
      expect(seen).toMatchObject({ until: T0 + hours * HOUR, edited: { by: 'bob', at: later.now() } });
    }
    expect(JSON.stringify(await cupsIn(old.store))).not.toContain('old-bob');
  });
});

describe('what the evening and Discord ask for', () => {
  it('is told of a change, and of nothing when it was saved as it is', async () => {
    const { store, clock, cupOf, now } = duelTable();
    const id = await cupOf(['ann', 'bob']);
    await hears({ store, now });
    const due = vi.fn();
    const changes = (until: number) =>
      pressDuel(store, DUELLISTS, { me: 'ann', host: false }, press(edits(id, until)), { ...clock, due });
    expect(await changes(T0 + HOUR)).toMatchObject({ ok: true });
    expect(due).not.toHaveBeenCalled();
    expect(await changes(T0 + 2 * HOUR)).toMatchObject({ ok: true });
    expect(due).toHaveBeenCalledTimes(1);
  });

  it('is every duel as it stands, and who is who only while a tournament is running', async () => {
    const { store, clock, fight, cupOn, playMatch, wait } = duelTable();
    const group = vi.fn(async () => DUELLISTS);
    const plain = await fight('ann', 'bob');
    expect((await everyDuel(store, group, clock))?.map(({ id }) => id)).toEqual([plain]);
    expect(group).not.toHaveBeenCalled();
    const id = await cupOn(FOUR);
    const one = await playMatch(id, 1, 'ann');
    wait(30 * MINUTE);
    const all = (await everyDuel(store, group, clock)) ?? [];
    expect(group).toHaveBeenCalledTimes(1);
    expect(all.map((duel) => [duel.cup?.no ?? null, duel.step.name])).toEqual([
      [null, 'done'],
      [1, 'done'],
      [2, 'off'],
    ]);
    expect(all.find((duel) => duel.id === one)).toMatchObject({ a: 'ann', b: 'dan' });
    expect(await everyDuel({ ...store, read: async () => null }, group)).toBeNull();
  });

  it('is the version a tournament was read with', async () => {
    const { store, cupOf, now } = duelTable();
    const id = await cupOf(['ann', 'bob', 'cat']);
    const kept = await store.read();
    const [row] = kept === null ? [] : cupsToday(kept, DUELLISTS, now());
    if (row === undefined) throw new Error('there is no tournament');
    expect([row.cup.id, row.rev]).toEqual([id, 2]);
    expect(await store.saveCup(row.cup, row.rev)).toBe('written');
    expect(await store.saveCup(row.cup, row.rev)).toBe('lost');
  });

  it('is told once per answer that there is something Discord has not heard, and not for a no', async () => {
    const { store, clock, cupOf, does, lockMatch, now } = duelTable();
    const due = vi.fn();
    const told = () => due.mock.calls.splice(0).length;
    const telling = { ...clock, due };
    const look = () => duelBoardFor(store, DUELLISTS, { me: 'ann', host: false }, telling);
    const presses = (me: string, body: object) =>
      pressDuel(store, DUELLISTS, { me, host: me === 'hana' }, press(body), telling);
    await look();
    await presses('ann', callout('bob'));
    expect(told()).toBe(0);
    const id = await cupOf(FOUR);
    await look();
    expect(told()).toBe(1);
    // A no says nothing, even when there is something to say.
    await presses('ann', { do: 'join', id });
    expect(told()).toBe(0);
    await presses('cat', callout('dan'));
    expect(told()).toBe(1);
    await hears({ store, now });
    await look();
    await presses('hana', { do: 'join', id });
    await presses('hana', { do: 'quit', id });
    expect(told()).toBe(0);

    await does('ann', { do: 'start', id });
    await hears({ store, now });
    await lockMatch(id, 1);
    await lockMatch(id, 2);
    for (const two of [
      ['ann', 'dan'],
      ['bob', 'cat'],
    ] as const) {
      const game = caught(two, now(), { id: two.join() });
      expect(await catchDuelGame(store, async () => DUELLISTS, game, telling)).toBe(true);
    }
    // The first game leads to nothing yet, the second one to the final.
    expect(told()).toBe(1);
  });
});
