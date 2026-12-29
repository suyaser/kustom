import { createHash } from 'node:crypto';
import { DUEL_NO } from '@customs/core';
import { describe, expect, it, vi } from 'vitest';
import { packFightFacts } from '../fight/facts';
import { DUEL_BUSY, DUEL_GONE, DUEL_NOT_A_MEMBER, DUEL_NOT_HERE } from '../me/copy';
import { civilDayKey, nightStart } from '../night';
import { caught, DUELLISTS, duelTable, HOUR, keptIn, MINUTE, T0 } from '../testing/duelKit';
import { rosterFor, tenPlayerGame } from '../testing/statsFixtures';
import { memoryDuelStore } from './memoryStore';
import { catchDuelGame, duelBoardFor, duelGroupOf, isBetween, pressDuel } from './service';
import type { DuelStore } from './store';

// Bob has a second account here.
vi.mock('../people/sameAccounts', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  return { SAME_ACCOUNTS: [{ from: sha('old-bob'), to: sha('bob'), together: true }] };
});

const NOBODY = '99999999-9999-4999-8999-999999999999';
const callout = (b: string | null, more: object = {}) => ({
  do: 'callout',
  b,
  card: 'classic',
  crown: false,
  ...more,
});
const crown = { crown: true };
const no = (status: number, error: string) => ({ status, error });

/** Ann called Bob out for the crown, and Bob, or whatever Bob is called there, has it. */
async function crowned(group = DUELLISTS, bob = 'bob') {
  const table = duelTable({ group });
  const { does, wait } = table;
  const id = await does('ann', callout(bob, { ...crown, card: 'mirror' }));
  await does(bob, { do: 'accept', id });
  for (const way of ['blood', 'cs']) {
    await does('ann', { do: 'say', id, won: 'b', way });
    wait(MINUTE);
  }
  return { ...table, id };
}

describe('from the call to the result', () => {
  it('goes the whole way, and everybody sees the same', async () => {
    const { does, view, board, wait, now } = duelTable();
    const id = await does('ann', callout('bob'));
    expect((await board('bob')).waits).toEqual([id]);
    expect((await view(id, 'bob')).does).toEqual(['accept', 'refuse']);
    await does('bob', { do: 'accept', id });
    await does('ann', { do: 'lock', id, champ: 'C1' });
    await does('cat', { do: 'call', id, won: 'b' });
    await does('bob', { do: 'lock', id, champ: 'C2' });
    expect(await view(id)).toMatchObject({
      step: 'play',
      picks: { a: 'C1', b: 'C2' },
      calls: { b: ['cat'] },
    });

    wait(20 * MINUTE);
    await does('ann', { do: 'say', id, won: 'b', way: 'tower' });
    const said = now();
    expect((await view(id, 'ann')).does).toEqual(['undo']);
    wait(5_000);
    // Nobody pressed anything since: the clock did that.
    for (const who of ['ann', 'bob', 'cat', 'hana', null]) {
      const seen = await board(who);
      expect(seen.duels[id]).toMatchObject({ step: 'done', won: 'b', since: said + 5_000 });
      expect(seen.news).toEqual([id]);
      expect(seen.ladder.map(({ who: name, points }) => [name, points])).toEqual([
        ['bob', 1216],
        ['ann', 1184],
      ]);
    }
    expect((await board('cat')).people.cat?.calls).toMatchObject({ right: 1, all: 1 });
  });

  it('answers a press with the same board the page would get by asking', async () => {
    const { presses, board } = duelTable();
    const got = await presses('ann', callout('bob'));
    expect(got).toEqual({ ok: true, id: expect.any(String), board: await board('ann') });
  });

  it('lets somebody be called out who has never signed in here, and nobody from outside', async () => {
    const { does, board, refused } = duelTable();
    await does('ann', callout('dan'));
    expect((await board('ann')).people.dan?.signedIn).toBe(false);
    expect(await refused('ann', callout('stranger'))).toEqual(no(404, DUEL_NOT_A_MEMBER));
    expect(await refused('ann', callout('ann'))).toEqual(no(409, DUEL_NO.yourself));
  });

  it('says so when there is no such duel', async () => {
    const { refused } = duelTable();
    expect(await refused('ann', { do: 'accept', id: NOBODY })).toEqual(no(404, DUEL_GONE));
    expect(await refused('ann', { do: 'revenge', id: NOBODY })).toEqual(no(404, DUEL_GONE));
  });
});

describe('two at the same moment', () => {
  it('both lock, and both locks are there', async () => {
    const { does, view } = duelTable();
    const id = await does('ann', callout('bob'));
    await does('bob', { do: 'accept', id });
    await Promise.all([
      does('ann', { do: 'lock', id, champ: 'C1' }),
      does('bob', { do: 'lock', id, champ: 'C2' }),
    ]);
    expect(await view(id)).toMatchObject({ step: 'play', picks: { a: 'C1', b: 'C2' } });
  });

  it('a call to anybody goes to one of the two who take it', async () => {
    const { does, presses, view } = duelTable();
    const id = await does('ann', callout(null));
    const got = await Promise.all(['bob', 'cat'].map((who) => presses(who, { do: 'accept', id })));
    const [taken] = got.flatMap((one, n) => (one.ok ? [['bob', 'cat'][n]] : []));
    expect(got.filter(({ ok }) => ok)).toHaveLength(1);
    expect(got.find(({ ok }) => !ok)).toEqual({ ok: false, status: 409, error: DUEL_NO.notNow });
    expect((await view(id)).b).toBe(taken);
  });

  it('both say who won, and it counts once', async () => {
    const { onPoster, presses, does, board, wait } = duelTable();
    const id = await onPoster('ann', 'bob');
    const say = { do: 'say', id, won: 'a', way: 'blood' };
    const got = await Promise.all([presses('ann', say), presses('bob', say)]);
    expect(got.map(({ ok }) => ok).sort()).toEqual([false, true]);
    if (got[0]?.ok) await does('bob', { do: 'answer', id, right: true });
    wait(MINUTE);
    const { news, ladder } = await board(null);
    expect(news).toEqual([id]);
    expect(ladder.map(({ won, lost }) => [won, lost])).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });

  it('two calls for the crown, and there is one', async () => {
    const { presses, board } = duelTable();
    const got = await Promise.all([
      presses('ann', callout('bob', crown)),
      presses('cat', callout('dan', crown)),
    ]);
    expect(got.map(({ ok }) => ok).sort()).toEqual([false, true]);
    expect(got.find(({ ok }) => !ok)).toMatchObject({ status: 409, error: DUEL_NO.crownTaken });
    expect((await board(null)).open).toHaveLength(1);
  });

  it('gives up with a sentence when somebody else is faster every time, and writes nothing', async () => {
    const real = memoryDuelStore();
    const id = await duelTable({ store: real }).does('ann', callout('bob'));
    const save = vi.fn(async () => 'lost' as const);
    const { refused } = duelTable({ store: { ...real, save } });
    expect(await refused('bob', { do: 'accept', id })).toEqual(no(409, DUEL_BUSY));
    expect(save).toHaveBeenCalledTimes(5);
    expect((await keptIn(real)).map(({ step }) => step.name)).toEqual(['called']);
  });
});

describe('who may press', () => {
  it('is only the two in it, whatever a body says', async () => {
    const { onPoster, refused, view } = duelTable();
    const id = await onPoster('ann', 'bob');
    for (const body of [
      { do: 'say', id, won: 'a', way: 'cs' },
      { do: 'leave', id },
      { do: 'lock', id, champ: 'C3' },
      { do: 'answer', id, right: true, me: 'bob', who: 'bob', puuid: 'bob' },
    ]) {
      expect(await refused('cat', body)).toEqual(no(403, DUEL_NO.notYours));
      expect(await refused('hana', body)).toEqual(no(403, DUEL_NO.notYours));
    }
    expect((await view(id)).step).toBe('play');
  });

  it('a dispute is decided by a host who is not in it', async () => {
    const { onPoster, does, refused, view } = duelTable();
    const id = await onPoster('ann', 'hana');
    await does('ann', { do: 'say', id, won: 'a', way: 'cs' });
    await does('hana', { do: 'answer', id, right: false });
    await does('hana', { do: 'ask', id });
    const decide = { do: 'decide', id, won: 'b', way: 'cs' };
    expect(await refused('cat', decide)).toEqual(no(403, DUEL_NO.notHost));
    expect(await refused('hana', decide)).toEqual(no(409, DUEL_NO.ownDuel));
    const other = await onPoster('ann', 'bob');
    await does('bob', { do: 'say', id: other, won: 'b', way: 'cs' });
    await does('ann', { do: 'answer', id: other, right: false });
    await does('ann', { do: 'ask', id: other });
    await does('hana', { ...decide, id: other });
    expect(await view(other)).toMatchObject({ step: 'done', won: 'b' });
    expect((await view(id)).step).toBe('host');
  });

  it('the ladder’s K is a host’s, and a duel keeps the one it was played for', async () => {
    const { does, refused, presses, board, fight, wait } = duelTable();
    const first = await fight('ann', 'bob');
    expect(await refused('ann', { do: 'k', k: 64 })).toEqual(no(403, DUEL_NO.notHost));
    expect(await presses('hana', { do: 'k', k: 64 })).toMatchObject({ ok: true, id: null, board: { k: 64 } });
    wait(24 * HOUR);
    const second = await fight('cat', 'dan');
    const { k, duels } = await board(null);
    expect(k).toBe(64);
    expect([duels[first]?.outcome?.change, duels[second]?.outcome?.change]).toEqual([16, 32]);
    await does('hana', { do: 'k', k: 8 });
    expect((await board('hana')).k).toBe(8);
  });

  it('shows somebody who is not in the group everything and no button', async () => {
    const { does, board } = duelTable();
    const id = await does('ann', callout(null));
    const seen = await board('stranger');
    expect(seen.me).toBeNull();
    expect(seen.duels[id]?.does).toEqual([]);
    expect((await board('cat')).duels[id]?.does).toEqual(['accept']);
  });
});

describe('a champion locked in secret', () => {
  it('is on nobody else’s board before both have locked, and on nobody’s after the duel fell through', async () => {
    const { does, board, view, wait } = duelTable();
    const id = await does('ann', callout('bob', { card: 'choice' }));
    await does('bob', { do: 'accept', id });
    await does('ann', { do: 'lock', id, champ: 'C17' });
    const seenBy = async (who: string | null) => JSON.stringify(await board(who)).includes('C17');
    expect(await seenBy('ann')).toBe(true);
    for (const who of ['bob', 'cat', 'hana', 'stranger', null]) {
      expect(await seenBy(who)).toBe(false);
      expect((await view(id, who)).locked).toEqual({ a: true, b: false });
    }
    // Bob lets the time run out. He gets to read that Ann had locked, not what.
    wait(48 * HOUR);
    expect((await view(id, 'bob')).step).toBe('off');
    expect(await seenBy('bob')).toBe(false);
  });

  it('is not in what somebody reads who is told no', async () => {
    const { does, presses } = duelTable();
    const id = await does('ann', callout('bob'));
    await does('bob', { do: 'accept', id });
    await does('ann', { do: 'lock', id, champ: 'C17' });
    for (const [who, body] of [
      ['cat', { do: 'lock', id, champ: 'C17' }],
      ['bob', { do: 'lock', id, champ: 'nobody' }],
    ] as const) {
      expect(JSON.stringify(await presses(who, body))).not.toContain('C17');
    }
  });
});

describe('what is in the way of a new duel', () => {
  it('is another open one between the same two, whoever called', async () => {
    const { does, refused } = duelTable();
    await does('ann', callout('bob'));
    expect(await refused('ann', callout('bob'))).toEqual(no(409, DUEL_NO.twice));
    expect(await refused('bob', callout('ann'))).toEqual(no(409, DUEL_NO.twice));
    const open = await does('ann', callout(null));
    expect(await refused('ann', callout(null))).toEqual(no(409, DUEL_NO.openTwice));
    // Taking the open one would be the second between the two as well.
    expect(await refused('bob', { do: 'accept', id: open })).toEqual(no(409, DUEL_NO.twice));
    await does('cat', { do: 'accept', id: open });
  });

  it('is not one the clock has ended, even though the table still has it open', async () => {
    const { store, does, view, wait, fight } = duelTable();
    const late = await does('ann', callout('bob', crown));
    const said = await fight('cat', 'dan');
    wait(48 * HOUR);
    expect((await keptIn(store)).map(({ step }) => step.name)).toEqual(['called', 'said']);
    await does('ann', callout('bob', crown));
    await does('cat', callout('dan'));
    // They are written down as what they are, and nothing about them has changed.
    expect((await keptIn(store)).map(({ step }) => step.name)).toEqual(['off', 'done', 'called', 'called']);
    expect(await view(late, 'ann')).toMatchObject({ off: { why: 'late', by: 'b' } });
    expect(await view(said)).toMatchObject({ step: 'done', won: 'b', since: T0 + 5_000 });
  });
});

describe('the crown', () => {
  it('goes to the first who wins a duel for it, and from then on only the king can be called out for it', async () => {
    const { id, does, board, refused } = await crowned();
    expect((await board(null)).king).toMatchObject({ who: 'bob', duel: id });
    expect(await refused('ann', callout('cat', crown))).toEqual(no(409, DUEL_NO.crownKing));
    expect(await refused('cat', callout(null, crown))).toEqual(no(409, DUEL_NO.crownKing));
    expect(await refused('bob', callout('ann', crown))).toEqual(no(409, DUEL_NO.crownYours));
    const next = await does('cat', callout('bob', crown));
    expect((await board(null)).duels[next]).toMatchObject({ crown: true, king: 'b' });
  });

  it('does not stay with somebody who has left the group', async () => {
    const { store } = await crowned();
    const { bob: _gone, ...members } = DUELLISTS.members;
    const { does, board, refused, wait } = duelTable({ store, group: { ...DUELLISTS, members } });
    wait(HOUR);
    expect((await board(null)).king?.who).toBe('bob');
    expect(await refused('ann', callout('bob'))).toEqual(no(404, DUEL_NOT_A_MEMBER));
    for (const who of ['ann', 'cat']) {
      await does(who, callout('bob', crown));
      wait(48 * HOUR);
    }
    expect((await board(null)).king).toBeNull();
    await does('ann', callout('cat', crown));
  });
});

describe('revenge', () => {
  it('is the same card once more, for the one who lost, for a day', async () => {
    const { fight, does, refused, view, wait } = duelTable();
    const id = await fight('ann', 'bob', { card: 'classic' });
    expect((await view(id, 'ann')).does).toEqual(['revenge']);
    expect((await view(id, 'bob')).does).toEqual([]);
    expect(await refused('bob', { do: 'revenge', id })).toEqual(no(409, DUEL_NO.noRevenge));
    expect(await refused('cat', { do: 'revenge', id })).toEqual(no(409, DUEL_NO.noRevenge));
    const again = await does('ann', { do: 'revenge', id });
    expect(await view(again, 'bob')).toMatchObject({ a: 'ann', b: 'bob', card: 'classic', revenge: id });
    // While it is open the reason is that one. When it came to nothing it still was the one there is.
    expect(await refused('ann', { do: 'revenge', id })).toEqual(no(409, DUEL_NO.twice));
    await does('bob', { do: 'refuse', id: again });
    expect(await refused('ann', { do: 'revenge', id })).toEqual(no(409, DUEL_NO.noRevenge));

    const late = await fight('cat', 'dan');
    wait(24 * HOUR);
    expect(await refused('cat', { do: 'revenge', id: late })).toEqual(no(409, DUEL_NO.noRevenge));
  });

  it('of a duel for the crown is for the crown, as long as they have it and nobody else is at it', async () => {
    const first = await crowned();
    const again = await first.does('ann', { do: 'revenge', id: first.id });
    expect(await first.view(again)).toMatchObject({ crown: true, king: 'b', card: 'mirror' });

    const second = await crowned();
    await second.does('cat', callout('bob', crown));
    const plain = await second.does('ann', { do: 'revenge', id: second.id });
    expect(await second.view(plain)).toMatchObject({ crown: false, king: null, card: 'mirror' });
  });

  it('is a plain one when the crown has moved on', async () => {
    const { id, does, view, board, wait } = await crowned();
    const next = await does('cat', callout('bob', { ...crown, card: 'mirror' }));
    await does('bob', { do: 'accept', id: next });
    for (const _ of [1, 2]) {
      await does('bob', { do: 'say', id: next, won: 'a', way: 'cs' });
      wait(MINUTE);
    }
    expect((await board(null)).king?.who).toBe('cat');
    expect(await view(await does('ann', { do: 'revenge', id }))).toMatchObject({ b: 'bob', crown: false });
  });
});

describe('a game the PC app caught', () => {
  const world = async () => DUELLISTS;

  it('says who won, once, however often it comes', async () => {
    const { store, clock, onPoster, view, board, now } = duelTable();
    const id = await onPoster('ann', 'bob');
    const game = caught(['bob', 'ann'], now(), { seconds: 400 });
    expect(await Promise.all([1, 2].map(() => catchDuelGame(store, world, game, clock)))).toEqual([
      true,
      false,
    ]);
    expect(await catchDuelGame(store, world, game, clock)).toBe(false);
    expect((await view(id)).games).toEqual([
      { won: 'b', way: 'blood', by: 'app', picks: { a: 'C1', b: 'C2' }, seconds: 400 },
    ]);
    expect((await board(null)).ladder.map(({ won, lost }) => [won, lost])).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });

  it('is nobody’s duel when the two have none open, or when they play other champions than they locked', async () => {
    const { store, clock, onPoster, does, view, now } = duelTable();
    const waiting = await does('cat', callout('dan'));
    const id = await onPoster('ann', 'bob');
    const is = (who: [string, string], more: Parameters<typeof caught>[2] = {}) =>
      catchDuelGame(store, world, caught(who, now(), more), clock);
    expect(await is(['ann', 'cat'])).toBe(false);
    expect(await is(['cat', 'dan'])).toBe(false);
    expect(await is(['ann', 'bob'], { sides: [{ champ: 'C1' }, { champ: 'C3' }] })).toBe(false);
    expect((await view(waiting)).step).toBe('called');
    expect((await view(id)).step).toBe('play');
    expect(await is(['ann', 'bob'], { sides: [{ champ: 'C1' }, { champ: 'C2' }] })).toBe(true);
  });

  it('of a duel for the crown goes on to the next game, and only then asks what there is to draw', async () => {
    const { store, clock, onPoster, does, view, now, wait } = duelTable();
    const asked = vi.fn(world);
    await onPoster('cat', 'dan');
    await catchDuelGame(store, asked, caught(['cat', 'dan'], now(), { id: 'plain' }), clock);
    expect(asked).not.toHaveBeenCalled();

    const id = await does('ann', callout('bob', { ...crown, card: 'roulette' }));
    await does('bob', { do: 'accept', id });
    for (const who of ['ann', 'bob']) {
      const [champ] = (await view(id, who)).offer ?? [];
      await does(who, { do: 'lock', id, champ });
    }
    wait(MINUTE);
    expect(await catchDuelGame(store, asked, caught(['ann', 'bob'], now()), clock)).toBe(true);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(await view(id, 'bob')).toMatchObject({ step: 'pick', score: { a: 1, b: 0 } });
    expect((await view(id, 'bob')).offer).toHaveLength(3);
  });

  it('counts for somebody who played it on their other account', async () => {
    const { store, clock, onPoster, view, now } = duelTable();
    const id = await onPoster('ann', 'bob');
    expect(await catchDuelGame(store, world, caught(['old-bob', 'ann'], now()), clock)).toBe(true);
    expect(await view(id)).toMatchObject({ step: 'done', won: 'b' });
  });

  it('is nothing at all where there are no duels', async () => {
    const store: DuelStore = { ...memoryDuelStore(), read: async () => null };
    expect(await catchDuelGame(store, world, caught(['ann', 'bob'], T0))).toBe(false);
  });
});

describe('before the tables are there', () => {
  const store: DuelStore = { ...memoryDuelStore(), read: async () => null };

  it('there is no board, and a press says so', async () => {
    const { refused } = duelTable({ store });
    expect(await duelBoardFor(store, DUELLISTS, { me: 'ann', host: true })).toBeNull();
    expect(await refused('ann', callout('bob'))).toEqual(no(404, DUEL_NOT_HERE));
    expect(await refused('hana', { do: 'k', k: 40 })).toEqual(no(404, DUEL_NOT_HERE));
  });

  it('a read that fails is not the same: whoever asked hears about it', async () => {
    const down: DuelStore = { ...store, read: () => Promise.reject(new Error('database down')) };
    await expect(duelBoardFor(down, DUELLISTS, { me: null, host: false })).rejects.toThrow('database down');
    await expect(duelTable({ store: down }).refused('ann', callout('bob'))).rejects.toThrow('database down');
  });
});

describe('duelGroupOf: what the page has already', () => {
  const games = ['second', 'first'].map((id, n) =>
    tenPlayerGame({ id, at: `2026-09-${14 - n}T20:00:00Z`, lcuGameId: String(2 - n), winner: 100 }),
  );
  const facts = packFightFacts({
    games,
    players: rosterFor(games),
    board: [],
    labels: new Map(),
    voided: new Set(),
    other: new Set(),
    timeZone: 'Africa/Cairo',
  });
  const [main = '', other = ''] = facts.people.map(([puuid]) => puuid);

  it('knows every champion by the page’s key, and what everybody has played here, once each', () => {
    const { champs, played = {} } = duelGroupOf(facts, {});
    expect(champs).toHaveLength(facts.champs.length);
    expect(champs.every((champ) => typeof champ === 'string' && /^[A-Za-z]+$/.test(champ))).toBe(true);
    expect(Object.keys(played)).toHaveLength(10);
    for (const keys of Object.values(played)) {
      expect(keys.length).toBeGreaterThan(0);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.every((key) => champs.includes(key))).toBe(true);
    }
  });

  it('counts a night until six in the morning, on the site’s clock', () => {
    const { dayOf } = duelGroupOf(facts, {}, 'Africa/Cairo');
    expect(
      ['2026-12-10T18:00:00Z', '2026-12-11T03:59:00Z', '2026-12-11T04:00:00Z'].map((at) =>
        dayOf(Date.parse(at)),
      ),
    ).toEqual(['2026-12-10', '2026-12-10', '2026-12-11']);
  });

  it.each([
    ['a usual morning', 'Africa/Cairo', '2026-12-11T04:00:00Z'],
    ['the clock went forward in the night', 'Africa/Cairo', '2026-04-24T03:00:00Z'],
    ['the clock went back in the night', 'Africa/Cairo', '2026-10-30T04:00:00Z'],
    ['six is a quarter past the hour elsewhere', 'Asia/Kathmandu', '2026-12-11T00:15:00Z'],
  ])('remembers a night it has worked out, and it is the right one: %s', (_, timeZone, morning) => {
    const { dayOf } = duelGroupOf(facts, {}, timeZone);
    const six = Date.parse(morning);
    const quarter = 15 * MINUTE;
    for (let at = six - 8 * HOUR; at < six + 8 * HOUR; at += quarter) {
      // The last moment of a quarter of an hour is worked out, the first one is remembered.
      for (const moment of [at + quarter - 1, at]) {
        expect(dayOf(moment)).toBe(civilDayKey(nightStart(new Date(moment), timeZone), timeZone));
      }
    }
    const slow = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    expect(dayOf(six - 1)).not.toBe(dayOf(six));
    expect(slow).not.toHaveBeenCalled();
    slow.mockRestore();
  });

  it('has somebody with an old account in it once, signed in with either', async () => {
    const members = {
      old: { name: 'Before', signedIn: true },
      [main]: { name: 'Now', signedIn: false },
      [other]: { name: 'Other', signedIn: false },
    };
    const group = duelGroupOf({ ...facts, same: [['old', main]] }, members);
    expect(group.members).toEqual({
      [main]: { name: 'Now', signedIn: true },
      [other]: { name: 'Other', signedIn: false },
    });
    // Still signed in with the old one, they press as who they are.
    const { store, clock } = duelTable();
    const call = { groupId: NOBODY, ...callout(other) } as Parameters<typeof pressDuel>[3];
    const got = await pressDuel(store, group, { me: 'old', host: false }, call, clock);
    expect(got).toMatchObject({ ok: true, board: { me: main } });
    expect((await keptIn(store)).map(({ a, b }) => [a, b])).toEqual([[main, other]]);
  });

  it('leaves somebody who gives an account up their duels and their crown', async () => {
    const both = { ...DUELLISTS.members, 'old-bob': { name: 'Before', signedIn: true } };
    const before = await crowned({ ...DUELLISTS, members: both }, 'old-bob');
    const called = await before.does('cat', callout('old-bob'));

    const group = { ...DUELLISTS, same: { 'old-bob': 'bob' } };
    const { does, board, wait } = duelTable({ store: before.store, group });
    wait(HOUR);
    const seen = await board('bob');
    expect(seen).toMatchObject({
      king: { who: 'bob' },
      waits: [called],
      ladder: [{ who: 'bob' }, { who: 'ann' }],
    });
    expect(JSON.stringify(seen)).not.toContain('old-bob');
    await does('bob', { do: 'refuse', id: called });
    await does('ann', callout('bob', crown));
  });

  it('takes two accounts of one person for one', async () => {
    const { store, does } = duelTable();
    await does('ann', callout('bob'));
    await does('ann', callout(null));
    const [duel, open] = await keptIn(store);
    if (!duel || !open) throw new Error('two duels were called');
    expect(isBetween(duel, 'old-bob', 'ann')).toBe(true);
    expect(isBetween(duel, 'ann', 'bob')).toBe(true);
    expect(isBetween(duel, 'cat', 'ann')).toBe(false);
    expect(isBetween(open, 'ann', 'bob')).toBe(false);
  });
});
