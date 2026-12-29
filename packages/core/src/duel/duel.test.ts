import { describe, expect, it } from 'vitest';
import {
  actDuel,
  type CaughtGame,
  callOut,
  catchDuel,
  caughtWinner,
  crownAgainFrom,
  DUEL_ANSWER_MS,
  DUEL_CALLS_MS,
  DUEL_CARDS,
  DUEL_CROWN_WAIT_MS,
  DUEL_HOST_MS,
  DUEL_OOPS_MS,
  DUEL_REVENGE_MS,
  type DUEL_TITLES,
  DUEL_UNDO_MS,
  DUEL_WAYS,
  type Duel,
  type DuelAction,
  type DuelActor,
  type DuelBoard,
  type DuelCard,
  type DuelSide,
  type DuelWay,
  duelBoard,
  duelBond,
  duelChange,
  duelMoves,
  duelOver,
  duelRank,
  duelSeason,
  duelSideOf,
  settleDuel,
} from './index';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-12-10T18:00:00Z');
const CHAMPS = Array.from({ length: 40 }, (_, i) => `C${i}`);
const dayOf = (at: number) => new Date(at - 4 * HOUR).toISOString().slice(0, 10);

/** The same dice every time. */
function dice(seed = 1) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const actor = (who: string, now: number, more: Partial<DuelActor> = {}): DuelActor => ({
  who,
  now,
  host: false,
  rng: dice(now % 1_000),
  champs: CHAMPS,
  k: 32,
  ...more,
});
let ids = 0;
function called(card: DuelCard = 'classic', more: Partial<Parameters<typeof callOut>[0]> = {}): Duel {
  ids += 1;
  const got = callOut({
    id: `duel-${ids}`,
    a: 'ann',
    b: 'bob',
    card,
    crown: false,
    king: null,
    now: T0,
    ...more,
  });
  if (!got.ok) throw new Error(got.why);
  return got.duel;
}
function does(duel: Duel, who: string, now: number, action: DuelAction, more: Partial<DuelActor> = {}): Duel {
  const got = actDuel(duel, action, actor(who, now, more));
  if (!got.ok) throw new Error(`${who} ${action.do}: ${got.why}`);
  return got.duel;
}
const refused = (duel: Duel, who: string, now: number, action: DuelAction, more: Partial<DuelActor> = {}) => {
  const got = actDuel(duel, action, actor(who, now, more));
  return got.ok ? 'fine' : got.why;
};
/** Both are on the poster. */
function onPoster(card: DuelCard = 'classic', more: Partial<Parameters<typeof callOut>[0]> = {}): Duel {
  const duel = does(called(card, more), 'bob', T0 + 1_000, { do: 'accept' });
  if (duel.step.name === 'play') return duel;
  const [a, b] = [duel.rounds[0]?.offer?.a[0] ?? 'C1', duel.rounds[0]?.offer?.b[0] ?? 'C2'];
  return does(does(duel, 'ann', T0 + 2_000, { do: 'lock', champ: a }), 'bob', T0 + 3_000, {
    do: 'lock',
    champ: b,
  });
}
/** One finished duel, `won` beats `lost` at `at`. */
function fought(
  won: string,
  lost: string,
  at: number,
  more: Partial<Duel> & { way?: DuelWay; seconds?: number } = {},
): Duel {
  ids += 1;
  const { way = 'blood', seconds, ...rest } = more;
  return {
    id: `f-${String(ids).padStart(5, '0')}`,
    a: won,
    b: lost,
    card: 'classic',
    plays: 'classic',
    crown: false,
    at: at - HOUR,
    calls: {},
    rounds: [
      {
        lock: { a: { champ: 'C1', at }, b: { champ: 'C2', at } },
        result: { won: 'a', way, at, by: seconds ? 'app' : 'players', ...(seconds ? { seconds } : {}) },
      },
    ],
    step: { name: 'done', since: at, won: 'a', k: 32 },
    ...rest,
  };
}
const season = (duels: Duel[], now = T0 + 20 * 24 * HOUR) => duelSeason(duels, now, dayOf);

describe('from the call to the poster', () => {
  it('goes one way through the steps, and says who has to do what', () => {
    const duel = called();
    expect(duelMoves(duel, 'ann', false, T0)).toEqual(['withdraw']);
    expect(duelMoves(duel, 'bob', false, T0)).toEqual(['accept', 'refuse']);
    expect(duelMoves(duel, 'cat', false, T0)).toEqual(['call']);
    expect(duelMoves(duel, null, false, T0)).toEqual([]);
    const pick = does(duel, 'bob', T0 + 1, { do: 'accept' });
    expect(pick.step).toEqual({ name: 'pick', since: T0 + 1 });
    const half = does(pick, 'ann', T0 + 2, { do: 'lock', champ: 'C5' });
    expect(half.step.name).toBe('pick');
    expect(refused(half, 'ann', T0 + 3, { do: 'lock', champ: 'C6' })).toBe('locked');
    const both = does(half, 'bob', T0 + 4, { do: 'lock', champ: 'C5' });
    expect(both.step).toEqual({ name: 'play', since: T0 + 4 });
  });

  it('takes nobody else’s word', () => {
    const duel = onPoster();
    for (const action of [
      { do: 'lock', champ: 'C1' },
      { do: 'leave' },
      { do: 'say', won: 'a', way: 'cs' },
    ] as DuelAction[])
      expect(refused(duel, 'cat', T0 + 5_000, action)).toBe('notYours');
    expect(refused(called(), 'cat', T0 + 1, { do: 'accept' })).toBe('notNow');
    expect(refused(called(), 'ann', T0 + 1, { do: 'accept' })).toBe('yourself');
    expect(
      refused(does(called(), 'bob', T0 + 1, { do: 'accept' }), 'ann', T0 + 2, {
        do: 'lock',
        champ: 'nobody',
      }),
    ).toBe('noChamp');
  });

  it('an open call goes to whoever is first', () => {
    const open = called('classic', { b: null });
    expect(duelMoves(open, 'cat', false, T0)).toEqual(['accept']);
    const taken = does(open, 'cat', T0 + 1, { do: 'accept' });
    expect(taken.b).toBe('cat');
    expect(refused(taken, 'bob', T0 + 2, { do: 'accept' })).toBe('notNow');
  });

  it('is gone without an answer in 48 hours, and so is a duel nobody locks', () => {
    const duel = called();
    expect(settleDuel(duel, T0 + DUEL_ANSWER_MS - 1)).toBe(duel);
    expect(settleDuel(duel, T0 + DUEL_ANSWER_MS).step).toEqual({
      name: 'off',
      since: T0 + DUEL_ANSWER_MS,
      why: 'late',
      by: 'b',
    });
    expect(refused(duel, 'bob', T0 + DUEL_ANSWER_MS, { do: 'accept' })).toBe('over');
    const pick = does(duel, 'bob', T0, { do: 'accept' });
    const half = does(pick, 'ann', T0 + 5, { do: 'lock', champ: 'C1' });
    expect(settleDuel(pick, T0 + DUEL_ANSWER_MS).step).toMatchObject({
      name: 'off',
      by: null,
    });
    expect(settleDuel(half, T0 + DUEL_ANSWER_MS).step).toMatchObject({
      name: 'off',
      by: 'b',
    });
  });
});

describe('the cards', () => {
  const played = { ann: CHAMPS.slice(0, 12), bob: CHAMPS.slice(4, 20) };

  it('Mirror goes straight to the poster, with a champion both have played here', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const duel = does(called('mirror'), 'bob', T0, { do: 'accept' }, { rng: dice(seed), played });
      const { lock } = duel.rounds[0] ?? { lock: {} };
      expect(duel.step.name).toBe('play');
      expect(lock.a?.champ).toBe(lock.b?.champ);
      expect(CHAMPS.slice(4, 12)).toContain(lock.a?.champ);
    }
    // Hardly anything in common: then it is any champion.
    const any = does(
      called('mirror'),
      'bob',
      T0,
      { do: 'accept' },
      { rng: () => 0.99, played: { ann: ['C1'], bob: ['C1'] } },
    );
    expect(any.rounds[0]?.lock.a?.champ).toBe('C39');
  });

  it('Roulette deals six different ones, one of each three played here before', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const duel = does(called('roulette'), 'bob', T0, { do: 'accept' }, { rng: dice(seed), played });
      const offer = duel.rounds[0]?.offer;
      expect(new Set([...(offer?.a ?? []), ...(offer?.b ?? [])]).size).toBe(6);
      expect(offer?.a.some((champ) => played.ann.includes(champ))).toBe(true);
      expect(offer?.b.some((champ) => played.bob.includes(champ))).toBe(true);
      const other = offer?.b[0] ?? '';
      expect(refused(duel, 'ann', T0 + 1, { do: 'lock', champ: other }, { played })).toBe('notOffered');
    }
    const nothing = does(called('roulette'), 'bob', T0, { do: 'accept' });
    expect(nothing.rounds[0]?.offer?.a).toHaveLength(3);
  });

  it('Spin lands on one of the four, all of them come up', () => {
    const seen = new Set(
      Array.from(
        { length: 80 },
        (_, seed) => does(called('spin'), 'bob', T0, { do: 'accept' }, { rng: dice(seed) }).plays,
      ),
    );
    expect([...seen].sort()).toEqual(['choice', 'classic', 'mirror', 'roulette']);
  });

  it("Enemy's Choice: what you lock is what they play", () => {
    const duel = onPoster('choice');
    const view = board([duel], 'ann', T0 + 5_000).duels[duel.id];
    expect(view?.mine).toBe('C1');
    expect(view?.picks).toEqual({ a: 'C2', b: 'C1' });
  });
});

describe('who won', () => {
  it('the loser’s word counts after five seconds, without anybody confirming', () => {
    const said = does(onPoster(), 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'tower' });
    expect(duelMoves(said, 'bob', false, T0 + HOUR)).toEqual(['undo']);
    expect(duelMoves(said, 'ann', false, T0 + HOUR)).toEqual([]);
    const undone = does(said, 'bob', T0 + HOUR + DUEL_UNDO_MS - 1, { do: 'undo' });
    expect(undone.step).toEqual({ name: 'play', since: T0 + 3_000 });
    expect(refused(said, 'bob', T0 + HOUR + DUEL_UNDO_MS, { do: 'undo' })).toBe('over');
    const done = settleDuel(said, T0 + 2 * HOUR);
    expect(done.step).toEqual({ name: 'done', since: T0 + HOUR + DUEL_UNDO_MS, won: 'a', k: 32 });
    expect(done.rounds[0]?.result).toMatchObject({ won: 'a', way: 'tower', by: 'players' });
  });

  it('the winner’s word waits for a yes', () => {
    const said = does(onPoster(), 'ann', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' });
    expect(duelMoves(said, 'bob', false, T0 + HOUR)).toEqual(['answer']);
    expect(duelMoves(said, 'ann', false, T0 + HOUR)).toEqual(['undo']);
    expect(settleDuel(said, T0 + 9 * HOUR)).toBe(said);
    expect(does(said, 'bob', T0 + 9 * HOUR, { do: 'answer', right: true }).step).toMatchObject({
      name: 'done',
      won: 'a',
    });
    expect(settleDuel(said, T0 + HOUR + DUEL_ANSWER_MS).step).toMatchObject({
      name: 'host',
      said: { by: 'a', won: 'a', way: 'blood' },
    });
  });

  it('counts once when both press at the same moment', () => {
    const first = does(onPoster(), 'ann', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' });
    // Bob's press was on its way: he says he lost. The first word stands, and his own page asks him for a yes.
    expect(refused(first, 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' })).toBe('notNow');
    const done = does(first, 'bob', T0 + HOUR + 1, { do: 'answer', right: true });
    expect(refused(done, 'bob', T0 + HOUR + 2, { do: 'answer', right: true })).toBe('over');
    expect(refused(done, 'ann', T0 + HOUR + 2, { do: 'say', won: 'a', way: 'blood' })).toBe('over');
  });

  it('a no: again needs both, a host needs one, and 48 hours are enough', () => {
    const said = does(onPoster(), 'ann', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' });
    const split = does(said, 'bob', T0 + 2 * HOUR, { do: 'answer', right: false });
    expect(duelMoves(split, 'bob', false, T0 + 2 * HOUR)).toEqual(['again', 'ask']);
    const one = does(split, 'bob', T0 + 2 * HOUR, { do: 'again' });
    expect(duelMoves(one, 'bob', false, T0 + 2 * HOUR)).toEqual(['ask']);
    expect(does(one, 'ann', T0 + 3 * HOUR, { do: 'again' }).step).toEqual({
      name: 'play',
      since: T0 + 3 * HOUR,
    });
    const asked = does(one, 'ann', T0 + 3 * HOUR, { do: 'ask' });
    expect(asked.step).toMatchObject({ name: 'host', said: { by: 'a', won: 'a' } });
    expect(settleDuel(one, T0 + 2 * HOUR + DUEL_ANSWER_MS).step.name).toBe('host');
    expect(refused(asked, 'cat', T0 + 4 * HOUR, { do: 'decide', won: 'b', way: 'cs' })).toBe('notHost');
    expect(refused(asked, 'ann', T0 + 4 * HOUR, { do: 'decide', won: 'a', way: 'cs' }, { host: true })).toBe(
      'ownDuel',
    );
    expect(
      does(asked, 'cat', T0 + 4 * HOUR, { do: 'decide', won: 'b', way: 'cs' }, { host: true }).step,
    ).toMatchObject({ name: 'done', won: 'b' });
    expect(
      does(asked, 'cat', T0 + 4 * HOUR, { do: 'decide', won: null, way: 'cs' }, { host: true }).step,
    ).toMatchObject({ name: 'off', why: 'host' });
    expect(settleDuel(asked, T0 + 3 * HOUR + DUEL_HOST_MS).step).toMatchObject({
      name: 'off',
      why: 'host',
    });
  });

  it('leaving is free until the game can be on. From then on it takes both, so nobody wipes out what they lost', () => {
    const [duel, on] = [onPoster(), T0 + 3_000 + DUEL_CALLS_MS];
    expect(does(duel, 'bob', on - 1, { do: 'leave' }).step).toMatchObject({
      name: 'off',
      why: 'left',
      by: 'b',
    });
    const quits = does(duel, 'bob', on, { do: 'leave' });
    expect(quits.step).toEqual({ name: 'play', since: T0 + 3_000, quits: 'b' });
    expect(duelMoves(quits, 'bob', false, on)).toEqual(['say']);
    expect(duelMoves(quits, 'ann', false, on)).toEqual(['say', 'leave']);
    const won = does(quits, 'ann', on + 1, { do: 'say', won: 'a', way: 'cs' });
    expect(does(won, 'bob', on + 2, { do: 'answer', right: true }).step).toMatchObject({
      name: 'done',
      won: 'a',
    });
    const off = { name: 'off', since: on + 1, why: 'left', by: null };
    expect(does(quits, 'ann', on + 1, { do: 'leave' }).step).toEqual(off);
    // Playing it again is no way out of it either, and it does not open the calls once more.
    const split = does(won, 'bob', on + 2, { do: 'answer', right: false });
    const again = does(does(split, 'ann', on + 3, { do: 'again' }), 'bob', on + 4, { do: 'again' });
    expect(does(again, 'bob', on + 5, { do: 'leave' }).step).toMatchObject({ name: 'play', quits: 'b' });
    expect(refused(again, 'cat', on + 5, { do: 'call', won: 'a' })).toBe('callsShut');
  });

  it('while they wait for a host the two can still play it again', () => {
    const said = does(onPoster(), 'ann', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' });
    const split = does(said, 'bob', T0 + 2 * HOUR, { do: 'answer', right: false });
    const asked = does(split, 'ann', T0 + 2 * HOUR, { do: 'ask' });
    expect(duelMoves(asked, 'ann', true, T0 + 3 * HOUR)).toEqual(['again']);
    // Nothing waits for them until one of them wants it.
    expect(board([asked], 'bob', T0 + 3 * HOUR).waits).toEqual([]);
    const one = does(asked, 'ann', T0 + 3 * HOUR, { do: 'again' });
    expect(one.step).toMatchObject({ name: 'host', said: { by: 'a' }, again: ['a'] });
    expect(board([one], 'bob', T0 + 3 * HOUR).waits).toEqual([one.id]);
    expect(board([one], 'ann', T0 + 3 * HOUR).waits).toEqual([]);
    expect(does(one, 'bob', T0 + 4 * HOUR, { do: 'again' }).step).toEqual({
      name: 'play',
      since: T0 + 4 * HOUR,
    });
    // Who wanted it before the host was asked still wants it.
    const wanted = does(does(split, 'bob', T0 + 2 * HOUR, { do: 'again' }), 'ann', T0 + 3 * HOUR, {
      do: 'ask',
    });
    expect(does(wanted, 'ann', T0 + 4 * HOUR, { do: 'again' }).step.name).toBe('play');
  });

  it('taking back "I won" after two days leaves time to say it again', () => {
    const said = does(onPoster(), 'ann', T0 + 40 * HOUR, { do: 'say', won: 'a', way: 'blood' });
    const back = does(said, 'ann', T0 + 60 * HOUR, { do: 'undo' });
    expect(back.step).toEqual({ name: 'play', since: T0 + 13 * HOUR });
    expect(settleDuel(back, T0 + 60 * HOUR).step.name).toBe('play');
  });

  it('others call the winner until the game is on', () => {
    const duel = onPoster();
    const late = T0 + 3_000 + DUEL_CALLS_MS;
    expect(
      does(does(duel, 'cat', late - 1, { do: 'call', won: 'a' }), 'cat', late - 1, { do: 'call', won: 'b' })
        .calls,
    ).toEqual({ cat: 'b' });
    expect(refused(duel, 'cat', late, { do: 'call', won: 'a' })).toBe('callsShut');
    expect(refused(duel, 'ann', T0 + 4_000, { do: 'call', won: 'a' })).toBe('ownCall');
  });
});

describe('the crown', () => {
  const crown = (king: string | null = null) => ({ crown: true, king });

  it('can only be taken from the king', () => {
    const base = { id: 'x', card: 'classic' as const, crown: true, now: T0 };
    expect(callOut({ ...base, a: 'ann', b: 'bob', king: 'cat' })).toEqual({ ok: false, why: 'crownKing' });
    expect(callOut({ ...base, a: 'ann', b: null, king: 'cat' })).toEqual({ ok: false, why: 'crownKing' });
    expect(callOut({ ...base, a: 'cat', b: 'bob', king: 'cat' })).toEqual({ ok: false, why: 'crownYours' });
    expect(callOut({ ...base, a: 'cat', b: 'cat', king: null })).toEqual({ ok: false, why: 'yourself' });
    expect(callOut({ ...base, a: 'ann', b: null, king: null })).toMatchObject({ ok: true });
  });

  it('is best of three: new champions every game, and leaving half way is losing', () => {
    const one = settleDuel(
      does(onPoster('classic', crown('bob')), 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'cs' }),
      T0 + 2 * HOUR,
    );
    expect(one.step).toEqual({ name: 'pick', since: T0 + HOUR + DUEL_UNDO_MS });
    expect(one.rounds).toHaveLength(2);
    expect(duelMoves(one, 'cat', false, T0 + 2 * HOUR)).toEqual([]);
    expect(does(one, 'bob', T0 + 2 * HOUR, { do: 'leave' }).step).toMatchObject({ name: 'done', won: 'a' });
    const two = does(does(one, 'ann', T0 + 2 * HOUR, { do: 'lock', champ: 'C1' }), 'bob', T0 + 2 * HOUR, {
      do: 'lock',
      champ: 'C3',
    });
    const level = settleDuel(
      does(two, 'ann', T0 + 3 * HOUR, { do: 'say', won: 'b', way: 'blood' }),
      T0 + 4 * HOUR,
    );
    expect(level.rounds).toHaveLength(3);
    // Nobody shows up for the third game: a host, not a lost crown.
    expect(settleDuel(level, T0 + 100 * HOUR).step.name).toBe('host');
  });

  it('draws the next game when "I lost" is pressed, and it stays that way', () => {
    for (const card of ['mirror', 'roulette'] as const) {
      const played = { ann: CHAMPS.slice(0, 8), bob: CHAMPS.slice(0, 9) };
      const first = onPoster(card, crown());
      const said = does(first, 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'cs' }, { played });
      const next = said.step.name === 'said' ? said.step.next : undefined;
      expect(next?.offer?.a).toHaveLength(card === 'mirror' ? 1 : 3);
      expect(settleDuel(said, T0 + 2 * HOUR).rounds[1]).toEqual(next);
      // It is nobody's business before the five seconds are over.
      const [b] = next?.offer?.b ?? [];
      const early = board([said], 'ann', T0 + HOUR + 1, true).duels[said.id];
      expect(JSON.stringify(early)).not.toContain(`"${b}"`);
    }
    // A Classic has nothing to draw, and a duel that is over with it has no next game.
    const last = does(onPoster('mirror'), 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'cs' });
    expect(last.step).not.toHaveProperty('next');
  });

  it('whoever lets their own call for it come to nothing gives the others two days', () => {
    const call = (at: number) => called('classic', { ...crown('bob'), now: at });
    const end = (
      duel: Duel,
      at: number,
      why: 'late' | 'left' | 'refused' | 'withdrawn',
      by: DuelSide | null,
    ) => ({
      ...duel,
      step: { name: 'off' as const, since: at, why, by },
    });
    const [duel, over] = [call(T0), T0 + 5 * HOUR];
    const until = over + DUEL_CROWN_WAIT_MS;
    for (const mine of [
      end(duel, over, 'late', 'a'),
      end(duel, over, 'left', 'a'),
      end(duel, over, 'left', null),
      end(duel, over, 'withdrawn', 'a'),
    ]) {
      expect(crownAgainFrom([mine], 'ann', over + 1)).toBe(until);
      expect(crownAgainFrom([mine], 'ann', until)).toBeNull();
      expect(crownAgainFrom([mine], 'cat', over + 1)).toBeNull();
      expect(board([mine], 'ann', over + 1).crownFrom).toBe(until);
    }
    for (const theirs of [
      end(duel, over, 'late', 'b'),
      end(duel, over, 'refused', 'b'),
      end(duel, T0 + DUEL_OOPS_MS, 'withdrawn', 'a'),
      end({ ...duel, crown: false }, over, 'left', 'a'),
    ])
      expect(crownAgainFrom([theirs], 'ann', over + 1)).toBeNull();
  });

  it('draws the next Mirror the same for everybody who looks', () => {
    const first = does(onPoster('mirror', crown()), 'bob', T0 + HOUR, { do: 'say', won: 'a', way: 'cs' });
    const [x, y] = [settleDuel(first, T0 + 2 * HOUR), settleDuel(first, T0 + 30 * HOUR)];
    expect(x).toEqual(y);
    expect(x.step.name).toBe('play');
    expect(x.rounds[1]?.lock.a?.champ).not.toBe(x.rounds[0]?.lock.a?.champ);
  });

  it('the king has 48 hours from the call, for the yes and the champion together', () => {
    const yes = does(called('classic', crown('bob')), 'bob', T0 + 47 * HOUR, { do: 'accept' });
    const off = settleDuel(yes, T0 + 48 * HOUR);
    expect(off.step).toEqual({ name: 'off', since: T0 + 48 * HOUR, why: 'late', by: 'b' });
    const locked = does(yes, 'bob', T0 + 47.5 * HOUR, { do: 'lock', champ: 'C1' });
    expect(settleDuel(locked, T0 + 60 * HOUR).step.name).toBe('pick');
    // The one who called lets the time run out: that is no dodge.
    expect(settleDuel(locked, T0 + 95 * HOUR).step).toMatchObject({
      name: 'off',
      by: 'a',
    });
  });

  it('two dodges and it is free, and the next crown duel decides', () => {
    const king = fought('bob', 'ann', T0, { crown: true });
    const dodge = (at: number, why: 'refused' | 'late' | 'left'): Duel => ({
      ...called('classic', { ...crown('bob'), now: at - HOUR }),
      step: { name: 'off', since: at, why, by: 'b' },
    });
    const [d1, d2] = [dodge(T0 + 5 * HOUR, 'refused'), dodge(T0 + 9 * HOUR, 'late')];
    expect(season([king, d1]).king).toMatchObject({ who: 'bob', dodges: 1, defenses: 0 });
    const free = season([king, d1, d2]);
    expect(free.king).toBeNull();
    expect(free.kings).toEqual([
      expect.objectContaining({ who: 'bob', from: T0, to: T0 + 9 * HOUR, by: null }),
    ]);
    expect(free.outcomes[d2.id]?.moved).toEqual([{ what: 'crown', from: 'bob', to: null }]);
    expect(free.news[0]).toBe(d2.id);
    const next = season([king, d1, d2, fought('cat', 'ann', T0 + 20 * HOUR, { crown: true })]);
    expect(next.king).toMatchObject({ who: 'cat', dodges: 0 });
    // The one who called changed their mind: not the king's doing.
    const theirs: Duel = { ...d1, step: { name: 'off', since: T0 + 6 * HOUR, why: 'left', by: 'a' } };
    expect(season([king, theirs]).king?.dodges).toBe(0);
  });

  it('counts how long and how often it was kept', () => {
    const got = season([
      fought('bob', 'ann', T0, { crown: true }),
      fought('bob', 'cat', T0 + 24 * HOUR, { crown: true }),
      fought('ann', 'bob', T0 + 72 * HOUR, { crown: true }),
    ]);
    expect(got.king).toMatchObject({ who: 'ann', from: T0 + 72 * HOUR, defenses: 0 });
    expect(got.kings).toEqual([
      expect.objectContaining({ who: 'bob', defenses: 1, to: T0 + 72 * HOUR, by: 'ann' }),
    ]);
    expect(got.titles.boss).toMatchObject({ who: 'bob', value: 1 });
  });
});

describe('the ladder', () => {
  it('is ELO, zero sum, with whole points', () => {
    expect(duelChange(1200, 1200, 32, 1)).toBe(16);
    expect(duelChange(1400, 1200, 32, 1)).toBe(8);
    expect(duelChange(1200, 1400, 32, 1)).toBe(24);
    expect(duelChange(2400, 1200, 32, 1)).toBe(1);
    expect(duelChange(1200, 1200, 16, 1)).toBe(8);
    expect([1099, 1100, 1200, 1275, 1350, 1425, 0].map(duelRank)).toEqual([0, 1, 2, 3, 4, 5, 0]);
  });

  it('the second win over somebody that day is worth half, the third nothing, the next day all of it', () => {
    const wins = [0, 1, 2, 24].map((h) => fought('ann', 'bob', T0 + h * HOUR));
    const { outcomes, ladder } = season(wins);
    expect(wins.map((duel) => outcomes[duel.id]?.part)).toEqual([1, 0.5, 0, 1]);
    expect(wins.map((duel) => outcomes[duel.id]?.change)).toEqual([16, 7, 0, 14]);
    expect(ladder).toEqual([
      { who: 'ann', points: 1237, won: 4, lost: 0, run: 4 },
      { who: 'bob', points: 1163, won: 0, lost: 4, run: -4 },
    ]);
  });

  it('starts fresh every month and keeps the number one of each', () => {
    const december = [fought('ann', 'bob', T0), fought('ann', 'cat', T0 + HOUR)];
    // 1 January, 03:00: for the group that is still the last night of December.
    const night = fought('bob', 'cat', Date.parse('2027-01-01T03:00:00Z'));
    const january = fought('cat', 'ann', Date.parse('2027-01-02T20:00:00Z'));
    const got = season([...december, night, january], Date.parse('2027-01-05T20:00:00Z'));
    expect(got.month).toBe('2027-01');
    expect(got.ladder.map((row) => [row.who, row.points])).toEqual([
      ['cat', 1216],
      ['ann', 1184],
    ]);
    expect(got.months).toEqual([expect.objectContaining({ month: '2026-12', who: 'ann', won: 2, lost: 0 })]);
  });

  it('number one changes only when somebody is really past them', () => {
    const duels = [
      fought('ann', 'bob', T0),
      fought('cat', 'dan', T0 + HOUR),
      fought('cat', 'eve', T0 + 2 * HOUR),
      fought('bob', 'cat', T0 + 3 * HOUR),
    ];
    const { outcomes } = season(duels);
    const firsts = duels.map(
      (duel) => outcomes[duel.id]?.moved.find((move) => move.what === 'first') ?? null,
    );
    expect(firsts[0]).toMatchObject({ from: null, to: 'ann' });
    expect(firsts[1]).toBeNull();
    expect(firsts[2]).toMatchObject({ from: 'ann', to: 'cat' });
    expect(firsts[3]).toMatchObject({ from: 'cat', to: 'ann' });
  });

  it('a rank is news the first time in a month', () => {
    const wins = Array.from({ length: 12 }, (_, i) => fought('ann', `p${i}`, T0 + i * HOUR));
    const { outcomes } = season(wins);
    const ranks = wins.filter((duel) => outcomes[duel.id]?.up).map((duel) => outcomes[duel.id]?.ranks.a);
    expect(ranks).toEqual([...new Set(ranks)]);
    expect(ranks[0]).toBe(3);
  });
});

describe('the titles', () => {
  const holder = (duels: Duel[], id: (typeof DUEL_TITLES)[number]['id']) => season(duels).titles[id];
  const step = (i: number) => T0 + i * HOUR;

  it('First Blood King: in a row, and only beaten by more', () => {
    const ann = [fought('ann', 'bob', step(0)), fought('ann', 'cat', step(1))];
    expect(holder(ann, 'blood')).toMatchObject({ who: 'ann', value: 2 });
    const bob = [fought('bob', 'dan', step(2)), fought('bob', 'eve', step(3))];
    expect(holder([...ann, ...bob], 'blood')).toMatchObject({ who: 'ann' });
    expect(holder([...ann, ...bob, fought('bob', 'cat', step(4))], 'blood')).toMatchObject({
      who: 'bob',
      value: 3,
    });
    expect(
      holder(
        [...ann, fought('ann', 'dan', step(2), { way: 'tower' }), fought('ann', 'eve', step(3))],
        'blood',
      ),
    ).toMatchObject({ value: 2 });
  });

  it('Giant Slayer: the furthest above', () => {
    const climb = Array.from({ length: 4 }, (_, i) => fought('ann', `p${i}`, step(i)));
    const got = holder([...climb, fought('bob', 'ann', step(9))], 'giant');
    expect(got?.who).toBe('bob');
    expect(got?.value).toBeGreaterThan(50);
  });

  it('The Untouchable: a lost duel without dying counts, dying ends it', () => {
    const cs = (i: number) => fought('bob', 'ann', step(i), { way: 'cs' });
    expect(holder([cs(0), cs(1), fought('bob', 'ann', step(2), { way: 'blood' })], 'alive')).toMatchObject({
      who: 'bob',
      value: 3,
    });
    expect(holder([cs(0), cs(1)], 'alive')).toBeNull();
  });

  it('One Trick God: other champions in between do not matter', () => {
    const on = (champ: string, i: number, lost = `p${i}`) =>
      fought('ann', lost, step(i), {
        rounds: [
          {
            lock: { a: { champ, at: step(i) }, b: { champ: 'C9', at: step(i) } },
            result: { won: 'a', way: 'cs', at: step(i), by: 'players' },
          },
        ],
      });
    expect(holder([on('C1', 0), on('C2', 1), on('C1', 2), on('C1', 3)], 'trick')).toMatchObject({
      who: 'ann',
      value: 3,
      champ: 'C1',
    });
  });

  it('Counterproof counts Enemy’s Choice only, The Farmer needs a clock', () => {
    const choice = (won: string, i: number) =>
      fought(won, `p${i}`, step(i), { card: 'choice', plays: 'choice' });
    expect(
      holder([choice('ann', 0), fought('p1', 'ann', step(1)), choice('ann', 2)], 'counter'),
    ).toMatchObject({ who: 'ann', value: 2 });
    expect(holder([fought('ann', 'bob', step(0), { way: 'cs' })], 'farmer')).toBeNull();
    const farmed = [
      fought('ann', 'bob', step(0), { way: 'cs', seconds: 700 }),
      fought('cat', 'bob', step(1), { way: 'cs', seconds: 640 }),
      fought('dan', 'bob', step(2), { way: 'cs', seconds: 640 }),
    ];
    expect(holder(farmed, 'farmer')).toMatchObject({ who: 'cat', value: 640 });
  });

  it('Certified Inter: one win gets rid of it, and it goes to the next in line', () => {
    const lost = (who: string, i: number) => fought(`w${i}`, who, step(i));
    const two = [lost('ann', 0), lost('ann', 1)];
    expect(holder(two, 'inter')).toMatchObject({ who: 'ann', value: 2 });
    const next = [...two, lost('ann', 2), lost('bob', 3), lost('bob', 4)];
    expect(holder(next, 'inter')).toMatchObject({ who: 'ann', value: 3 });
    const out = fought('ann', 'cat', step(5));
    const got = season([...next, out]);
    expect(got.titles.inter).toMatchObject({ who: 'bob', value: 2 });
    expect(got.outcomes[out.id]?.moved).toContainEqual({
      what: 'title',
      title: 'inter',
      from: 'ann',
      to: 'bob',
      value: 2,
    });
    expect(season([...two, fought('ann', 'cat', step(5))]).titles.inter).toBeNull();
  });
});

describe('rivals and callers', () => {
  it('has one label for every score', () => {
    const label = (x: number, y: number) => duelBond({ x, y }, false);
    expect([label(1, 0), label(1, 1), label(2, 1)]).toEqual(Array(3).fill('Evenly Matched'));
    expect([label(2, 2), label(3, 2), label(4, 2)]).toEqual(Array(3).fill('Heated Rivalry'));
    expect([label(2, 0), label(1, 3), label(9, 2)]).toEqual(Array(3).fill('Dominating'));
    expect([label(3, 0), label(0, 7)]).toEqual(Array(2).fill('Personal Minion'));
    expect([label(4, 4), label(5, 4)]).toEqual(Array(2).fill('Arch Nemesis'));
    expect(duelBond({ x: 3, y: 0 }, true)).toBe('Revenge Pending');
  });

  it('a row of right calls ends with the first wrong one', () => {
    const calls = (called: DuelSide, i: number) =>
      fought('ann', 'bob', T0 + i * HOUR, { calls: { cat: called } });
    expect(season([calls('a', 0), calls('a', 1), calls('b', 2), calls('a', 3)]).callers.cat).toEqual({
      right: 3,
      all: 4,
      run: 1,
      best: 2,
    });
  });
});

describe('a game the PC app caught', () => {
  const side = (who: string, more: Partial<CaughtGame['sides'][0]> = {}) => ({
    who,
    champ: null,
    won: false,
    firstBlood: false,
    tower: false,
    cs: 40,
    ...more,
  });
  const game = (x: ReturnType<typeof side>, y: ReturnType<typeof side>): CaughtGame => ({
    id: 'g1',
    startedAt: T0 + HOUR,
    endedAt: T0 + 2 * HOUR,
    seconds: 540,
    sides: [x, y],
  });

  it('goes by the rules of the duel, not by whose Nexus stood', () => {
    expect(caughtWinner(game(side('ann', { firstBlood: true }), side('bob', { won: true })))).toEqual({
      who: 'ann',
      way: 'blood',
    });
    expect(caughtWinner(game(side('ann', { won: true }), side('bob', { cs: 104 })))).toEqual({
      who: 'bob',
      way: 'cs',
    });
    expect(caughtWinner(game(side('ann', { tower: true }), side('bob', { cs: 130 })))).toBeNull();
    expect(caughtWinner(game(side('ann', { won: true }), side('bob')))).toEqual({
      who: 'ann',
      way: 'gaveup',
    });
  });

  it('settles their duel at once, whatever had been said', () => {
    const caught = game(side('bob', { firstBlood: true, champ: 'C2' }), side('ann', { champ: 'C1' }));
    const take = (duel: Duel, by = caught) =>
      catchDuel(duel, by, { now: T0 + 2 * HOUR, k: 32, champs: CHAMPS, rng: dice() });
    const poster = onPoster();
    const claimed = does(poster, 'ann', T0 + 1.5 * HOUR, { do: 'say', won: 'a', way: 'blood' });
    for (const duel of [poster, claimed]) {
      const done = take(duel);
      expect(done?.step).toMatchObject({ name: 'done', won: 'b' });
      expect(done?.rounds[0]?.result).toMatchObject({ way: 'blood', by: 'app', game: 'g1', seconds: 540 });
      expect(done && take(done)).toBeNull();
    }
    expect(take(called())).toBeNull();
    expect(take(poster, { ...caught, startedAt: T0 - HOUR })).toBeNull();
    expect(take(poster, game(side('bob', { firstBlood: true, champ: 'C7' }), side('ann')))).toBeNull();
    expect(take(poster, game(side('bob', { firstBlood: true }), side('cat')))).toBeNull();
  });
});

const NAMES = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus'];
const members = Object.fromEntries(NAMES.map((who) => [who, { name: who.toUpperCase(), signedIn: true }]));
function board(duels: Duel[], me: string | null, now: number, host = false): DuelBoard {
  return duelBoard({ duels, now, viewer: { me, host }, dayOf, k: 32, champs: CHAMPS, members });
}

describe('what a visitor sees', () => {
  it('never the champion of the other one before both have locked', () => {
    const pick = does(called(), 'bob', T0 + 1, { do: 'accept' });
    const half = does(pick, 'bob', T0 + 2, { do: 'lock', champ: 'C33' });
    expect(board([half], 'bob', T0 + 3).duels[half.id]).toMatchObject({
      mine: 'C33',
      locked: { a: false, b: true },
      picks: null,
    });
    for (const who of ['ann', 'cat', null])
      expect(JSON.stringify(board([half], who, T0 + 3, true))).not.toContain('C33');
    const dealt = does(called('roulette'), 'bob', T0 + 1, { do: 'accept' });
    const theirs = JSON.stringify(board([dealt], 'ann', T0 + 2, true));
    for (const champ of dealt.rounds[0]?.offer?.b ?? []) expect(theirs).not.toContain(`"${champ}"`);
  });

  it('never an answer nobody has confirmed, except for the two and a host', () => {
    const said = does(onPoster(), 'ann', T0 + HOUR, { do: 'say', won: 'a', way: 'blood' });
    expect(board([said], 'cat', T0 + HOUR).duels[said.id]?.said).toBeNull();
    expect(board([said], 'bob', T0 + HOUR).duels[said.id]?.said).toEqual({ by: 'a', won: 'a', way: 'blood' });
    expect(board([said], 'cat', T0 + HOUR).news).toEqual([]);
  });

  it('says what leaving would do, and who wants to call it off only to the two', () => {
    const [duel, on] = [onPoster(), T0 + 3_000 + DUEL_CALLS_MS];
    expect(board([duel], 'ann', on - 1).duels[duel.id]?.leaving).toBe('off');
    expect(board([duel], 'cat', on - 1).duels[duel.id]?.leaving).toBeNull();
    const quits = does(duel, 'bob', on, { do: 'leave' });
    expect(board([quits], 'ann', on).duels[duel.id]).toMatchObject({ leaving: 'both', quits: 'b' });
    expect(board([quits], 'bob', on).duels[duel.id]).toMatchObject({ leaving: null, quits: 'b' });
    expect(board([quits], 'cat', on, true).duels[duel.id]?.quits).toBeNull();
    const off = does(quits, 'ann', on, { do: 'leave' });
    expect(board([off], 'ann', on).fizzled).toEqual([]);
  });

  it('offers nobody an open call of somebody they have a duel with', () => {
    const [mine, open] = [called(), called('mirror', { b: null })];
    expect(board([mine, open], 'bob', T0 + 1).duels[open.id]?.does).toEqual([]);
    expect(board([mine, open], 'cat', T0 + 1).duels[open.id]?.does).toEqual(['accept']);
  });

  it('puts first what waits for them, and asks again when the clock changes something', () => {
    const [callFor, poster] = [called('classic', { a: 'cat', b: 'ann', now: T0 + 10 }), onPoster()];
    const mine = board([callFor, poster], 'ann', T0 + 5_000);
    expect(mine.waits).toEqual([poster.id, callFor.id]);
    expect(mine.next).toBe(T0 + 3_000 + DUEL_CALLS_MS);
    expect(board([callFor, poster], 'gus', T0 + 5_000).waits).toEqual([]);
    expect(board([callFor], 'cat', T0 + 5_000).waits).toEqual([]);
    const no = does(callFor, 'ann', T0 + 6_000, { do: 'refuse' });
    expect(board([no], 'cat', T0 + 7_000).fizzled).toEqual([no.id]);
    expect(board([no], 'gus', T0 + 7_000).fizzled).toEqual([]);
  });

  it('offers revenge to the loser once, for a day, while the two have nothing else open', () => {
    const lost = fought('ann', 'bob', T0);
    expect(board([lost], 'bob', T0 + HOUR).duels[lost.id]).toMatchObject({
      does: ['revenge'],
      revengeUntil: T0 + DUEL_REVENGE_MS,
    });
    expect(board([lost], 'ann', T0 + HOUR).duels[lost.id]?.does).toEqual([]);
    expect(board([lost], 'bob', T0 + DUEL_REVENGE_MS).duels[lost.id]?.does).toEqual([]);
    const open = called('classic', { a: 'ann', b: 'bob', now: T0 + HOUR });
    expect(board([lost, open], 'bob', T0 + HOUR).duels[lost.id]?.does).toEqual([]);
    const again = fought('bob', 'ann', T0 + 2 * HOUR, { revenge: lost.id });
    expect(board([lost, again], 'bob', T0 + 3 * HOUR).duels[lost.id]?.does).toEqual([]);
    const pending = called('classic', { a: 'bob', b: 'ann', now: T0 + HOUR, revenge: lost.id });
    expect(board([lost, pending], 'cat', T0 + HOUR).pairs[0]?.label).toBe('Revenge Pending');
  });
});

describe('a month of everybody pressing everything', () => {
  it('never breaks a rule', () => {
    const rng = dice(20_261_229);
    const any = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;
    let now = T0;
    let duels: Duel[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 2_600; i += 1) {
      now += Math.floor(rng() * rng() * rng() * 20 * HOUR) + 1_000;
      duels = duels.map((duel) => {
        if (duelOver(duel)) return duel;
        const settled = settleDuel(duel, now);
        // Asking twice, or somebody having looked in between, makes no difference.
        expect(settleDuel(settled, now)).toEqual(settled);
        expect(settleDuel(settleDuel(duel, now - 700), now)).toEqual(settled);
        return settled;
      });
      const open = duels.filter((duel) => !duelOver(duel));
      const [a, b] = [any(NAMES), any(NAMES)];
      if (open.length < 4 && a !== b) {
        const king = season(duels, now).king?.who ?? null;
        const crown = rng() < 0.4 && !open.some((duel) => duel.crown);
        const got = callOut({
          id: `s${i}`,
          a: crown && a === king ? b : a,
          b: crown ? (king ?? b) : b,
          card: any(DUEL_CARDS),
          crown,
          king: crown ? king : null,
          now,
        });
        if (got.ok) duels.push(got.duel);
      }
      const duel = any(duels.filter((one) => !duelOver(one)));
      if (!duel) continue;
      const who = rng() < 0.75 ? any([duel.a, duel.b ?? duel.a]) : any(NAMES);
      const host = rng() < 0.3;
      const all: DuelAction[] = [
        { do: 'accept' },
        { do: 'refuse' },
        { do: 'withdraw' },
        { do: 'leave' },
        { do: 'undo' },
        { do: 'again' },
        { do: 'ask' },
        { do: 'answer', right: rng() < 0.7 },
        { do: 'say', won: any(['a', 'b'] as const), way: any(DUEL_WAYS) },
        { do: 'decide', won: any(['a', 'b', null] as const), way: any(DUEL_WAYS) },
        { do: 'call', won: any(['a', 'b'] as const) },
        { do: 'lock', champ: duel.rounds.at(-1)?.offer?.[duelSideOf(duel, who) ?? 'a'][0] ?? any(CHAMPS) },
      ];
      const moves = duelMoves(duel, who, host, now);
      for (const action of all) {
        const got = actDuel(duel, action, actor(who, now, { host, rng }));
        expect([action.do, got.ok]).toEqual([action.do, moves.includes(action.do)]);
        if (got.ok) seen.add(`${duel.step.name} ${action.do}`);
      }
      // Throwing a duel away is rare, or there is nothing to look at.
      const wanted = all.filter(
        (action) =>
          moves.includes(action.do) && (!['refuse', 'withdraw', 'leave'].includes(action.do) || rng() < 0.15),
      );
      if (!wanted.length) continue;
      const got = actDuel(duel, any(wanted), actor(who, now, { host, rng }));
      if (got.ok) duels = duels.map((one) => (one.id === duel.id ? got.duel : one));
    }

    const done = duels.filter((duel) => duel.step.name === 'done');
    expect(done.length).toBeGreaterThan(120);
    expect(seen.size).toBeGreaterThan(14);
    const got = season(duels, now);
    expect(got.ladder.reduce((sum, row) => sum + row.points - 1_200, 0)).toBe(0);
    expect(Object.values(got.people).reduce((sum, one) => sum + one.won - one.lost, 0)).toBe(0);
    expect(got.months.length).toBeGreaterThan(3);
    const reigns = [...got.kings].reverse();
    expect(reigns.length).toBeGreaterThan(5);
    reigns.forEach((reign, i) => {
      expect(reign.from).toBeLessThanOrEqual(reign.to ?? 0);
      expect(reign.from).toBeGreaterThanOrEqual(reigns[i - 1]?.to ?? 0);
      if (reign.by) expect((reigns[i + 1] ?? got.king)?.who).toBe(reign.by);
    });
    for (const { headline } of Object.values(got.outcomes)) {
      expect(headline.replace(/\{(W|L|WC|LC)\}/g, '')).not.toMatch(/[{}]|undefined|NaN|null|—/);
    }
    // In any order, the same numbers.
    expect(season([...duels].reverse(), now)).toEqual(got);
    const looked = board(duels, 'ann', now, true);
    for (const id of [...looked.open, ...looked.news, ...looked.waits, ...looked.fizzled])
      expect(looked.duels[id]).toBeDefined();
    expect(JSON.stringify(looked).length).toBeLessThan(200_000);
  }, 30_000);
});
