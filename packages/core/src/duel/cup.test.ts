import { describe, expect, it } from 'vitest';
import {
  actCup,
  actCupDuel,
  type CaughtGame,
  CUP_FIX_MS,
  CUP_GAMES,
  CUP_HOST_MS,
  CUP_LEAST,
  CUP_MINUTES,
  CUP_MOST,
  CUP_NO,
  CUP_PLAY_MS,
  CUP_QUIET_MS,
  type Cup,
  type CupAction,
  type CupActor,
  type CupFrom,
  type CupMatch,
  type CupOpening,
  type CupRules,
  type CupSpot,
  type CupView,
  callOut,
  catchCupDuel,
  cupDuels,
  cupId,
  cupMatchName,
  cupNumber,
  cupOver,
  cupPlan,
  cupTells,
  DUEL_ANSWER_MS,
  DUEL_CALLS_MS,
  DUEL_UNDO_MS,
  type Duel,
  type DuelAction,
  type DuelBoard,
  duelBoard,
  duelOver,
  openCup,
  settleCup,
  settleCups,
  settleDuel,
  toldCup,
} from './index';

const LIVES = [1, 2] as const;
const SIZES = Array.from({ length: CUP_MOST - CUP_LEAST + 1 }, (_, i) => CUP_LEAST + i);
const EVERY = LIVES.flatMap((lives) => SIZES.map((people) => ({ lives, people })));

/** Which places of the list can still come to each side of every match, worked out from the plan and nothing else. */
function reach(plan: readonly CupSpot[], people: number) {
  const sides = new Map<number, { a: Set<number>; b: Set<number> }>();
  for (const spot of [...plan].sort((x, y) => x.no - y.no)) {
    const come = (from: CupFrom): Set<number> => {
      if ('seed' in from) return new Set(from.seed <= people ? [from.seed] : []);
      const before = sides.get('won' in from ? from.won : from.lost);
      if (!before) throw new Error(`match ${spot.no} waits for one that is not there`);
      // Nobody can lose a match somebody goes through without a game.
      if ('lost' in from && !(before.a.size && before.b.size)) return new Set();
      return new Set([...before.a, ...before.b]);
    };
    sides.set(spot.no, { a: come(spot.a), b: come(spot.b) });
  }
  const real = (no: number): boolean => {
    const one = sides.get(no);
    return one !== undefined && one.a.size > 0 && one.b.size > 0;
  };
  return { sides, real };
}
const froms = (plan: readonly CupSpot[]): CupFrom[] => plan.flatMap(({ a, b }) => [a, b]);

describe('the plan of the bracket', () => {
  it('has everybody on the list once, and no match before the ones its two come from', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      expect(plan.map((spot) => spot.no).sort((x, y) => x - y)).toEqual(plan.map((_, i) => i + 1));
      const places = froms(plan).flatMap((from) => ('seed' in from ? [from.seed] : []));
      expect(new Set(places).size).toBe(places.length);
      for (let place = 1; place <= people; place += 1) expect(places).toContain(place);
      for (const { no, a, b } of plan)
        for (const from of [a, b]) {
          const before = 'seed' in from ? 0 : 'won' in from ? from.won : from.lost;
          expect(before).toBeLessThan(no);
        }
      // No two of them share a place on the page.
      expect(new Set(plan.map(({ part, round, spot }) => `${part} ${round} ${spot}`)).size).toBe(plan.length);
    }
  });

  it('leads every match to the final: the winner on, the loser down with two lives and out with one', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      const { real } = reach(plan, people);
      const won = froms(plan).flatMap((from) => ('won' in from ? [from.won] : []));
      const lost = froms(plan).flatMap((from) => ('lost' in from ? [from.lost] : []));
      const last = Math.max(...plan.map((spot) => spot.no));
      for (const { no, part } of plan) {
        expect(won.filter((from) => from === no)).toHaveLength(no === last ? 0 : 1);
        if (!real(no)) continue;
        const goesDown = lives === 2 && part === 'up' && no !== last;
        expect(lost.filter((from) => from === no)).toHaveLength(goesDown ? 1 : 0);
      }
      expect(plan.filter((spot) => spot.part === 'final')).toHaveLength(1);
      expect(plan.find((spot) => spot.no === last)?.part).toBe('final');
      expect(plan.some((spot) => spot.part === 'down')).toBe(lives === 2);
    }
  });

  it('has one game less than people with one life, and two less than twice as many with two', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      const { real } = reach(plan, people);
      expect(plan.filter((spot) => real(spot.no))).toHaveLength(lives === 1 ? people - 1 : 2 * people - 2);
    }
  });

  it('lets the best on the list meet last', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      const { sides } = reach(plan, people);
      const upper = plan.filter((spot) => spot.part !== 'down');
      const rounds = Math.ceil(Math.log2(people));
      /** How many matches somebody has won when they meet in this one, if everybody had to play. */
      const depth = (no: number): number => {
        const spot = plan.find((one) => one.no === no);
        const before = [spot?.a, spot?.b].flatMap((from) => (from && 'won' in from ? [depth(from.won)] : []));
        return before.length ? Math.max(...before) + 1 : 1;
      };
      for (let best = 2; best <= people; best *= 2) {
        // The best two in the last match of those who have not lost, the best four in the two before it, and so on.
        const meet = upper.filter(({ no }) => {
          const one = sides.get(no);
          const top = (side: Set<number> | undefined) => [...(side ?? [])].some((place) => place <= best);
          return one && top(one.a) && top(one.b) && !(lives === 2 && plan.at(-1)?.no === no);
        });
        const first = Math.min(...meet.map((spot) => depth(spot.no)));
        expect([people, best, first]).toEqual([people, best, rounds - Math.log2(best) + 1]);
      }
    }
  });

  it('sends the best on the list through the first round when the number does not fit, and nobody twice', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      const { sides } = reach(plan, people);
      const free = plan
        .filter((spot) => spot.part === 'up')
        .flatMap(({ no }) => {
          const one = sides.get(no);
          if (!one || one.a.size + one.b.size === 0 || (one.a.size && one.b.size)) return [];
          return [[...one.a, ...one.b]];
        });
      const full = 2 ** Math.ceil(Math.log2(people));
      // Either they are in the plan with an empty side, or they are not in the first round at all.
      expect(free.length === 0 || free.length === full - people).toBe(true);
      expect(free.every((side) => side.length === 1)).toBe(true);
      const games = new Map<number, number>();
      for (const spot of plan.filter((one) => one.part !== 'down')) {
        const one = sides.get(spot.no);
        if (one?.a.size && one.b.size)
          for (const place of [...one.a, ...one.b]) games.set(place, (games.get(place) ?? 0) + 1);
      }
      const most = Math.max(...games.values());
      for (let place = 1; place <= people; place += 1)
        expect([people, place, most - (games.get(place) ?? 0)]).toEqual([
          people,
          place,
          place <= full - people ? 1 : 0,
        ]);
    }
  });

  it('with two lives nobody meets the same person again earlier than they must', () => {
    // The best there is, found by trying every arrangement: of 4, 8, 16 and 32 the 2nd, 3rd, 4th and 5th round below.
    for (const people of SIZES) {
      const plan = cupPlan(people, 2);
      const { real } = reach(plan, people);
      const at = new Map(plan.map((spot) => [spot.no, spot]));
      /** The matches above somebody on this side can have lost to come here. */
      const lost = (from: CupFrom): number[] => {
        if ('seed' in from) return [];
        if ('lost' in from) return real(from.lost) ? [from.lost] : [];
        const before = at.get(from.won);
        return before?.part === 'down' ? [...lost(before.a), ...lost(before.b)] : [];
      };
      /** The matches somebody has won before they come into this one. */
      const wonBefore = (no: number): number[] =>
        [at.get(no)?.a, at.get(no)?.b].flatMap((from) =>
          from && 'won' in from ? [from.won, ...wonBefore(from.won)] : [],
        );
      const again = plan.filter((spot) => {
        if (spot.part !== 'down' || !real(spot.no)) return false;
        const [x, y] = [lost(spot.a), lost(spot.b)];
        return x.some((one) => y.some((two) => wonBefore(one).includes(two) || wonBefore(two).includes(one)));
      });
      // Rounds count from 0.
      const first = Math.min(...again.map((spot) => spot.round)) + 1;
      expect(first).toBeGreaterThanOrEqual(Math.ceil(Math.log2(people)));
    }
  });
});

describe('the names of the rounds', () => {
  it('are the same for everybody in a round and nobody else', () => {
    for (const { lives, people } of EVERY) {
      const plan = cupPlan(people, lives);
      const byRound = new Map<string, Set<string>>();
      for (const spot of plan) {
        const key = `${spot.part} ${spot.round}`;
        byRound.set(key, (byRound.get(key) ?? new Set()).add(cupMatchName(spot, people, lives)));
      }
      const names = [...byRound.values()].map((set) => [...set]);
      for (const set of names) expect(set).toHaveLength(1);
      expect(new Set(names.flat()).size).toBe(names.length);
      for (const name of names.flat()) expect(name).toMatch(/^[A-Z][A-Za-z0-9 ,-]+$/);
    }
  });

  it('say which bracket it is when everybody has two lives', () => {
    const names = (people: number, lives: CupRules['lives']) => [
      ...new Set(cupPlan(people, lives).map((spot) => cupMatchName(spot, people, lives))),
    ];
    expect(names(4, 2)).toEqual([
      'Upper bracket, round 1',
      'Lower bracket, round 1',
      'Upper final',
      'Lower final',
      'Final',
    ]);
    expect(names(8, 2)).toEqual([
      'Upper bracket, round 1',
      'Lower bracket, round 1',
      'Upper bracket, round 2',
      'Lower bracket, round 2',
      'Lower bracket, round 3',
      'Upper final',
      'Lower final',
      'Final',
    ]);
    expect(names(32, 1)).toEqual(['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final']);
  });
});

/* ------------------------------------------------------------------------------------------------ a group to play in */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.parse('2026-12-10T18:00:00Z');
/** Sign-ups close here, and it starts by itself. */
const UNTIL = T0 + HOUR;
const CHAMPS = Array.from({ length: 60 }, (_, i) => `C${i}`);
const dayOf = (at: number) => new Date(at - 4 * HOUR).toISOString().slice(0, 10);
const p = (i: number) => `p${String(i).padStart(2, '0')}`;
const people = (n: number) => Array.from({ length: n }, (_, i) => p(i + 1));
const members = Object.fromEntries(
  [...people(33), 'host'].map((who) => [who, { name: who.toUpperCase(), signedIn: true }]),
);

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
/** Whoever writes into what they were given to read hears about it. */
function frozen<T>(thing: T): T {
  if (typeof thing === 'object' && thing !== null && !Object.isFrozen(thing)) {
    Object.freeze(thing);
    for (const part of Object.values(thing)) frozen(part);
  }
  return thing;
}

type Rules = Partial<CupRules>;
/** The plainest one there is: whoever signed up first is first on the list, one game each. */
const RULES: CupRules = { lives: 1, card: 'classic', games: 'short', order: 'hand', minutes: 30 };
function opened(rules: Rules = {}, more: Partial<CupOpening> = {}): Cup {
  const got = openCup({
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    no: 1,
    by: p(1),
    now: T0,
    until: UNTIL,
    rules: { ...RULES, ...rules },
    dice: 2_026_123_001,
    champs: CHAMPS,
    k: 32,
    owns: [],
    ...more,
  });
  if (!got.ok) throw new Error(got.why);
  return frozen(got.cup);
}
const actor = (who: string, now: number, more: Partial<CupActor> = {}): CupActor => ({
  who,
  now,
  host: who === 'host',
  owns: [],
  points: () => ({}),
  ...more,
});
function press(cup: Cup, who: string, now: number, action: CupAction, more: Partial<CupActor> = {}): Cup {
  const got = actCup(cup, action, actor(who, now, more));
  if (!got.ok) throw new Error(`${who} ${action.do}: ${got.why}`);
  return frozen(got.cup);
}
const refused = (cup: Cup, who: string, now: number, action: CupAction, more: Partial<CupActor> = {}) => {
  const got = actCup(cup, action, actor(who, now, more));
  return got.ok ? 'fine' : got.why;
};
/** So many are on the list, p01 opened it. */
const signedUp = (n: number, rules: Rules = {}, more: Partial<CupOpening> = {}): Cup =>
  people(n)
    .slice(1)
    .reduce((cup, who, i) => press(cup, who, cup.at + i + 1, { do: 'join' }), opened(rules, more));
/** The same, and it has started by itself. */
const started = (n: number, rules: Rules = {}, more: Partial<CupOpening> = {}): Cup => {
  const cup = signedUp(n, rules, more);
  return frozen(settleCup(cup, cup.until));
};
const list = (cup: Cup) => cup.in.map((entry) => entry.who);
const later = (cup: Cup, now: number): Cup => frozen(settleCup(cup, now));

/* a match of it */

const duelIn = (cup: Cup, no: number): Duel => {
  const duel = cup.duels[no];
  if (!duel) throw new Error(`nobody plays match ${no}`);
  return duel;
};
const open = (cup: Cup): Duel[] => cupDuels(cup).filter((duel) => !duelOver(duel));
/** The match these two, or this one, are in right now. */
const noOf = (cup: Cup, x: string, y = x): number => {
  const duel = open(cup).find((one) => [one.a, one.b].includes(x) && [one.a, one.b].includes(y));
  if (!duel?.cup) throw new Error(`${x} and ${y} have no match`);
  return duel.cup.no;
};
type On = { host?: boolean; k?: number };
function hit(cup: Cup, no: number, who: string, now: number, action: DuelAction, more: On = {}): Cup {
  const at = settleCup(cup, now);
  const got = actCupDuel(at, duelIn(at, no).id, action, { who, host: who === 'host', now, k: 32, ...more });
  if (!got.ok) throw new Error(`${who} ${action.do} in match ${no}: ${got.why}`);
  expect(got.cup.duels[no]?.id).toBe(got.duel.id);
  return frozen(got.cup);
}
const missed = (cup: Cup, no: number, who: string, now: number, action: DuelAction, more: On = {}) => {
  const at = settleCup(cup, now);
  const got = actCupDuel(at, duelIn(at, no).id, action, { who, host: false, now, k: 32, ...more });
  return got.ok ? 'fine' : got.why;
};
/** Both lock what they have not locked yet. */
function locked(cup: Cup, no: number, now: number): Cup {
  let next = later(cup, now);
  for (const side of ['a', 'b'] as const) {
    const duel = duelIn(next, no);
    const round = duel.rounds.at(-1);
    const who = duel[side];
    if (duel.step.name !== 'pick' || round?.lock[side] || who === null) continue;
    const fresh = side === 'a' ? duel.rounds.length : duel.rounds.length + 20;
    next = hit(next, no, who, now, { do: 'lock', champ: round?.offer?.[side][0] ?? `C${fresh}` });
  }
  return next;
}
/** Both lock, `won` wins this game, the other one says so, and the five seconds are over. */
function game(cup: Cup, no: number, won: string, now: number): Cup {
  const at = locked(cup, no, now);
  const duel = duelIn(at, no);
  const side = duel.a === won ? 'a' : 'b';
  const loser = side === 'a' ? duel.b : duel.a;
  if (loser === null) throw new Error('nobody lost');
  return later(hit(at, no, loser, now, { do: 'say', won: side, way: 'blood' }), now + DUEL_UNDO_MS);
}
/** Whatever is on is played, a minute after the last one, until it is all over. */
function playAll(cup: Cup, now: number, wins: (a: string, b: string, no: number) => string) {
  let next = later(cup, now);
  let at = now;
  for (let guard = 0; !cupOver(next); guard += 1) {
    const [duel] = open(next);
    if (!duel?.cup || duel.b === null || guard > 400) throw new Error('nothing to play, and not over');
    at += MIN;
    next = game(next, duel.cup.no, wins(duel.a, duel.b, duel.cup.no), at);
  }
  return { cup: next, at };
}
/** Whoever stands further up on the list wins. */
const better = (a: string, b: string) => (a < b ? a : b);

function board(cups: Cup[], me: string | null, now: number, duels: Duel[] = []): DuelBoard {
  const viewer = { me, host: me === 'host' };
  return duelBoard({ duels, cups, now, viewer, dayOf, k: 32, champs: CHAMPS, members });
}
function view(cup: Cup, now: number, me: string | null = null): CupView {
  const got = board([cup], me, now).cups[cup.id];
  if (!got) throw new Error('it is not on the board');
  return got;
}
const match = (cup: Cup, no: number, now: number, me: string | null = null): CupMatch => {
  const got = view(cup, now, me).matches.find((one) => one.no === no);
  if (!got) throw new Error(`there is no match ${no}`);
  return got;
};
/** Who went through in a match and how it was decided. */
const result = (cup: Cup, no: number, now: number) => {
  const { won, who, how } = match(cup, no, now);
  return [won === null ? null : who[won], how];
};

/** One finished duel outside of any tournament. */
let ids = 0;
function fought(won: string, lost: string, at: number, more: Partial<Duel> = {}): Duel {
  ids += 1;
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
        result: { won: 'a', way: 'blood', at, by: 'players' },
      },
    ],
    step: { name: 'done', since: at, won: 'a', k: 32 },
    ...more,
  };
}

/* ------------------------------------------------------------------------------------------------- until it starts */

describe('signing up', () => {
  it('whoever opens it is in, and everybody else is with one tap', () => {
    const cup = opened();
    expect(cup).toMatchObject({ kind: 'cup', no: 1, by: p(1), at: T0, until: UNTIL, step: { name: 'open' } });
    expect(list(cup)).toEqual([p(1)]);
    expect(view(cup, T0, p(2)).does).toEqual(['join']);
    expect(view(cup, T0).does).toEqual([]);
    const two = press(cup, p(2), T0 + 1, { do: 'join' }, { owns: ['C4', 'C9'] });
    expect(two.in[1]).toEqual({ who: p(2), at: T0 + 1, owns: ['C4', 'C9'] });
    expect(view(two, T0 + 1, p(2))).toMatchObject({
      does: ['quit'],
      step: 'open',
      until: UNTIL,
      matches: [],
    });
    expect(refused(two, p(2), T0 + 2, { do: 'join' })).toBe('cupIn');
    expect(refused(two, p(3), T0 + 2, { do: 'quit' })).toBe('cupNotIn');
    expect(list(press(two, p(2), T0 + 3, { do: 'quit' }))).toEqual([p(1)]);
  });

  it('starts between ten minutes and two weeks from now', () => {
    const at = (wait: number) => {
      const rules = { ...RULES };
      const got = openCup({
        ...{ id: 'x', no: 1, by: p(1), now: T0, until: T0 + wait, rules },
        ...{ dice: 1, champs: CHAMPS, k: 32, owns: [] },
      });
      return got.ok ? 'fine' : got.why;
    };
    expect([10 * MIN - 1, 10 * MIN, 14 * DAY, 14 * DAY + 1].map(at)).toEqual([
      'cupTime',
      'fine',
      'fine',
      'cupTime',
    ]);
    expect([0, -HOUR, Number.NaN, Number.POSITIVE_INFINITY].map(at)).toEqual(Array(4).fill('cupTime'));
  });

  it('takes 32 people and not one more', () => {
    const full = signedUp(32);
    expect(full.in).toHaveLength(CUP_MOST);
    expect(refused(full, p(33), T0 + MIN, { do: 'join' })).toBe('cupFull');
    expect(view(full, T0 + MIN, p(33)).does).toEqual([]);
    const room = press(full, p(32), T0 + MIN, { do: 'quit' });
    expect(view(room, T0 + MIN, p(33)).does).toEqual(['join']);
    expect(list(press(room, p(33), T0 + MIN, { do: 'join' })).at(-1)).toBe(p(33));
  });

  it('whoever opened it runs it until it starts, and so does every host', () => {
    const two = signedUp(2);
    expect(view(two, T0 + MIN, p(1)).does).toEqual(['quit', 'stop', 'kick', 'edit', 'move']);
    const three = signedUp(3);
    expect(view(three, T0 + MIN, p(1)).does).toEqual(['quit', 'start', 'stop', 'kick', 'edit', 'move']);
    expect(view(three, T0 + MIN, 'host').does).toEqual(['join', 'start', 'stop', 'kick', 'edit', 'move']);
    const actions: CupAction[] = [
      { do: 'start' },
      { do: 'stop' },
      { do: 'kick', who: p(3) },
      { do: 'move', who: p(3), to: 0 },
    ];
    for (const action of actions) {
      expect(refused(three, p(2), T0 + MIN, action)).toBe('cupRuns');
      expect(refused(three, p(1), T0 + MIN, action)).toBe('fine');
      expect(refused(three, 'host', T0 + MIN, action)).toBe('fine');
    }
    // Not in it any more, and still the one who runs it.
    const without = press(signedUp(4), p(1), T0 + MIN, { do: 'quit' });
    expect(view(without, T0 + MIN, p(1)).does).toEqual(['join', 'start', 'stop', 'kick', 'edit', 'move']);
  });

  it('the list is set by hand only where that was picked', () => {
    const hand = signedUp(4);
    expect(list(press(hand, p(1), T0 + MIN, { do: 'move', who: p(3), to: 0 }))).toEqual([3, 1, 2, 4].map(p));
    expect(list(press(hand, p(1), T0 + MIN, { do: 'move', who: p(1), to: 3 }))).toEqual([2, 3, 4, 1].map(p));
    expect(list(press(hand, p(1), T0 + MIN, { do: 'move', who: p(1), to: 31 }))).toEqual([2, 3, 4, 1].map(p));
    expect(refused(hand, p(1), T0 + MIN, { do: 'move', who: p(9), to: 1 })).toBe('cupNobody');
    for (const order of ['draw', 'ladder'] as const) {
      const cup = signedUp(4, { order });
      expect(refused(cup, p(1), T0 + MIN, { do: 'move', who: p(3), to: 0 })).toBe('cupOrder');
      expect(view(cup, T0 + MIN, p(1)).does).not.toContain('move');
    }
  });

  it('once it has started nobody comes in, and only a host can stop it', () => {
    const cup = started(4);
    expect(refused(cup, p(9), UNTIL + 1, { do: 'join' })).toBe('cupShut');
    expect(refused(cup, p(1), UNTIL + 1, { do: 'start' })).toBe('cupShut');
    expect(refused(cup, p(1), UNTIL + 1, { do: 'move', who: p(1), to: 2 })).toBe('cupShut');
    expect(refused(cup, p(1), UNTIL + 1, { do: 'stop' })).toBe('cupHost');
    expect(refused(cup, p(1), UNTIL + 1, { do: 'kick', who: p(2) })).toBe('cupHost');
    expect(view(cup, UNTIL + 1, p(1)).does).toEqual(['quit']);
    expect(view(cup, UNTIL + 1, 'host').does).toEqual(['stop', 'kick']);
    expect(view(cup, UNTIL + 1, p(9)).does).toEqual([]);
  });

  it('called off is over for good, and says who did it', () => {
    const off = press(signedUp(5), p(1), T0 + MIN, { do: 'stop' });
    expect(off.step).toEqual({ name: 'off', since: T0 + MIN, why: 'called', by: p(1) });
    expect(later(off, UNTIL + DAY)).toEqual(off);
    expect(view(off, T0 + MIN, 'host')).toMatchObject({
      off: { why: 'called', by: p(1) },
      does: [],
      won: null,
    });
    for (const action of ['join', 'quit', 'start', 'stop'] as const)
      expect(refused(off, 'host', T0 + 2 * MIN, { do: action })).toBe('cupOver');
  });

  it('every no is a sentence somebody can read', () => {
    for (const sentence of Object.values(CUP_NO)) {
      expect(sentence).toMatch(/^[A-Z].+\.$/);
      expect(sentence).not.toMatch(/[!—–]/);
      expect(sentence.length).toBeLessThan(90);
    }
  });
});

describe('the start', () => {
  it('is at its time without anybody pressing, and earlier when somebody does', () => {
    const cup = signedUp(3);
    expect(later(cup, UNTIL - 1)).toEqual(cup);
    expect(later(cup, UNTIL).step).toEqual({ name: 'on', since: UNTIL });
    // Whoever looks the next day sees that it began at its time.
    expect(view(cup, UNTIL + 20 * MIN)).toMatchObject({ step: 'on', since: UNTIL, until: null });
    const early = press(cup, p(1), T0 + 5 * MIN, { do: 'start' });
    expect(early.step).toEqual({ name: 'on', since: T0 + 5 * MIN });
    expect(open(early)).toHaveLength(1);
    expect(open(early)[0]?.step).toEqual({ name: 'pick', since: T0 + 5 * MIN });
  });

  it('needs three people', () => {
    const cup = signedUp(2);
    expect(refused(cup, p(1), T0 + MIN, { do: 'start' })).toBe('cupFew');
    const off = later(cup, UNTIL + 5 * DAY);
    expect(off.step).toEqual({ name: 'off', since: UNTIL, why: 'few', by: null });
    expect(refused(cup, p(3), UNTIL, { do: 'join' })).toBe('cupOver');
    expect(view(off, UNTIL + DAY)).toMatchObject({ step: 'off', off: { why: 'few', by: null }, won: null });
    expect(board([off], p(3), UNTIL).canCup).toBe(true);
    const nobody = press(opened(), p(1), T0 + MIN, { do: 'quit' });
    expect(later(nobody, UNTIL).step).toMatchObject({ name: 'off', why: 'few' });
  });

  it('by lot: the same draw for everybody who looks, and another one in every tournament', () => {
    const cup = signedUp(8, { order: 'draw' });
    const drawn = later(cup, UNTIL);
    expect(list(drawn).sort()).toEqual(people(8));
    expect(list(later(cup, UNTIL + 40 * DAY))).toEqual(list(drawn));
    expect(list(later(drawn, UNTIL + MIN))).toEqual(list(drawn));
    const lists = Array.from({ length: 400 }, (_, i) =>
      list(later(signedUp(4, { order: 'draw' }, { dice: i * 7_919 }), UNTIL)),
    );
    // All 24 orders of four people come up, and everybody is first about as often as the others.
    expect(new Set(lists.map((one) => one.join())).size).toBe(24);
    for (const who of people(4)) {
      const first = lists.filter(([one]) => one === who).length;
      expect(first).toBeGreaterThan(65);
      expect(first).toBeLessThan(135);
    }
  });

  it('by the ladder: the best of the month first, a newcomer with the points everybody begins with', () => {
    const cup = signedUp(5, { order: 'ladder' });
    const points = () => ({ [p(2)]: 1_184, [p(3)]: 1_250, [p(5)]: 1_216 });
    const byHand = press(cup, p(1), T0 + MIN, { do: 'start' }, { points });
    // p01 and p04 have not played yet: 1200 each, in the order they came.
    expect(list(byHand)).toEqual([3, 5, 1, 4, 2].map(p));
    expect(list(settleCup(cup, UNTIL, points))).toEqual([3, 5, 1, 4, 2].map(p));
  });

  it('by the ladder: with the points of the moment it starts, however late somebody looks', () => {
    const cup = signedUp(3, { order: 'ladder' });
    // p03 has 1231 then, p02 1185 and p01 1184: losing to somebody who has won already costs less.
    const before = [fought(p(3), p(1), T0 + MIN), fought(p(3), p(2), T0 + 2 * MIN)];
    // Played while the tournament was on already: too late to change who meets whom.
    const after = [1, 2, 3, 4].map((i) => fought(p(2), p(i + 10), UNTIL + i * MIN));
    for (const now of [UNTIL, UNTIL + HOUR, UNTIL + 9 * DAY]) {
      const [got] = settleCups([cup], [...before, ...after], now, dayOf);
      expect(got && list(got)).toEqual([3, 2, 1].map(p));
      expect(got && open(got).map((duel) => duel.at)).toEqual([now]);
    }
  });

  it('by the ladder: the matches of the tournament before it count', () => {
    const first = playAll(started(3), UNTIL, (a, b) => (a > b ? a : b)).cup;
    const second = signedUp(
      3,
      { order: 'ladder' },
      { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', no: 2, now: UNTIL + HOUR, until: UNTIL + 2 * HOUR },
    );
    const got = settleCups([second, first], [], UNTIL + 2 * HOUR, dayOf);
    expect(got.map((cup) => cup.no)).toEqual([1, 2]);
    // p03 beat p02 and then p01, who had not lost before: 1231, 1184 and 1185.
    expect(got[1] && list(got[1])).toEqual([3, 1, 2].map(p));
  });
});

describe('changing it before it starts', () => {
  const now = T0 + 5 * MIN;
  /** All of it, as the page sends it: what nobody has touched is what it was. */
  const edit = (cup: Cup, change: Rules = {}, until = cup.until): CupAction => ({
    do: 'edit',
    until,
    rules: { ...cup.rules, ...change },
  });
  /** Discord hears of everything there is by now. */
  const hear = (cup: Cup): Cup => frozen(toldCup(cup, cupTells(cup)));

  it('whoever opened it can, and every host, and nobody else', () => {
    const cup = signedUp(3);
    const change = edit(cup, { lives: 2 }, UNTIL + HOUR);
    // In it or not.
    for (const who of [p(2), p(9)]) expect(refused(cup, who, now, change)).toBe('cupRuns');
    for (const who of [p(1), 'host']) {
      expect(press(cup, who, now, change)).toMatchObject({
        by: p(1),
        until: UNTIL + HOUR,
        rules: { ...RULES, lives: 2 },
        edit: { by: who, at: now },
      });
    }
    // Whoever opened it still runs it when they do not play themselves.
    const without = press(cup, p(1), now, { do: 'quit' });
    expect(refused(without, p(1), now + MIN, change)).toBe('fine');
  });

  it('only until it starts, whether the clock has started it or somebody who pressed', () => {
    const cup = signedUp(3);
    const change = edit(cup, { lives: 2 }, UNTIL + 2 * DAY);
    expect(refused(cup, p(1), UNTIL - 1, change)).toBe('fine');
    const early = press(cup, p(1), now, { do: 'start' });
    for (const who of [p(1), 'host']) {
      // In the table it still takes sign-ups, because nobody has looked since. It has started all the same.
      for (const at of [UNTIL, UNTIL + DAY]) expect(refused(cup, who, at, change)).toBe('cupShut');
      expect(refused(early, who, now + MIN, change)).toBe('cupShut');
    }
    expect(refused(early, p(2), now + MIN, change)).toBe('cupRuns');
    // Called off, too few by the time it should have started, and won by somebody.
    const { cup: won, at: end } = playAll(early, now, better);
    for (const [over, at] of [
      [press(cup, p(1), now, { do: 'stop' }), now + MIN],
      [signedUp(2), UNTIL],
      [won, end + MIN],
    ] as const) {
      for (const who of [p(1), 'host']) expect(refused(over, who, at, change)).toBe('cupOver');
    }
  });

  it('a new start is between ten minutes and two weeks from the moment somebody changes it', () => {
    const cup = signedUp(3);
    const at = (wait: number) => refused(cup, p(1), now, edit(cup, {}, now + wait));
    expect([10 * MIN - 1, 10 * MIN, 14 * DAY, 14 * DAY + 1].map(at)).toEqual([
      'cupTime',
      'fine',
      'fine',
      'cupTime',
    ]);
    expect([0, -HOUR, Number.NaN, Number.POSITIVE_INFINITY].map(at)).toEqual(Array(4).fill('cupTime'));
  });

  it('in the last ten minutes the rules can still be changed, as long as the start stays where it is', () => {
    const cup = signedUp(3);
    const late = UNTIL - 5 * MIN;
    const mirror = press(cup, p(1), late, edit(cup, { card: 'mirror' }));
    expect(mirror).toMatchObject({ until: UNTIL, rules: { ...RULES, card: 'mirror' } });
    expect(later(mirror, UNTIL).step).toEqual({ name: 'on', since: UNTIL });
    expect(open(later(mirror, UNTIL))).toMatchObject([{ plays: 'mirror', step: { name: 'play' } }]);
    expect(refused(cup, p(1), UNTIL - 1, edit(cup, { card: 'mirror' }))).toBe('fine');
    // A second more or less is another start, and that one is too soon.
    for (const until of [UNTIL - 1_000, UNTIL + 1_000])
      expect(refused(cup, p(1), late, edit(cup, { card: 'mirror' }, until))).toBe('cupTime');
    expect(refused(cup, p(1), late, edit(cup, {}, late + 10 * MIN))).toBe('fine');
  });

  it('whoever is in stays in, in the same order, and nothing else of it changes', () => {
    const cup = hear(press(signedUp(5), p(1), T0 + MIN, { do: 'move', who: p(4), to: 0 }));
    const rules: CupRules = { lives: 2, card: 'spin', games: 'long', order: 'draw', minutes: 1_440 };
    const got = press(cup, 'host', now, edit(cup, rules, UNTIL + DAY));
    expect(got).toEqual({ ...cup, until: UNTIL + DAY, rules, edit: { n: 1, by: 'host', at: now } });
    expect(list(got)).toEqual([4, 1, 2, 3, 5].map(p));
    expect(view(got, now, p(2))).toMatchObject({ step: 'open', until: UNTIL + DAY, rules, does: ['quit'] });
    // They come and go as before.
    expect(list(press(got, p(6), now + MIN, { do: 'join' }))).toEqual([4, 1, 2, 3, 5, 6].map(p));
    expect(list(press(got, p(4), now + MIN, { do: 'quit' }))).toEqual([1, 2, 3, 5].map(p));
  });

  it('one life made two is played with a lower bracket and its own final, and the other way round', () => {
    const at = now + MIN;
    /** Everybody signed up for `from` lives, and it starts with `to`. */
    const turned = (from: CupRules['lives'], to: CupRules['lives']) => {
      const cup = signedUp(4, { lives: from });
      return press(press(cup, p(1), now, edit(cup, { lives: to })), p(1), at, { do: 'start' });
    };
    /** p04 loses the first match, and none after it. */
    const wins = (a: string, b: string, no: number) =>
      no > 1 && [a, b].includes(p(4)) ? p(4) : better(a, b);

    const two = turned(1, 2);
    expect(view(two, at).matches.map(({ name }) => name)).toEqual([
      'Upper bracket, round 1',
      'Upper bracket, round 1',
      'Lower bracket, round 1',
      'Upper final',
      'Lower final',
      'Final',
    ]);
    expect(view(two, at).players.map(({ lives }) => lives)).toEqual([2, 2, 2, 2]);
    const long = playAll(two, at, wins);
    expect(cupDuels(long.cup)).toHaveLength(6);
    const seen = view(long.cup, long.at);
    expect(seen).toMatchObject({ won: p(4), second: p(1), third: [p(2)] });
    expect(seen.matches.at(-1)).toMatchObject({ part: 'final', score: { a: 1, b: 2 }, won: 'b' });

    const one = turned(2, 1);
    expect(view(one, at).matches.map(({ name }) => name)).toEqual(['Semi-final', 'Semi-final', 'Final']);
    const short = playAll(one, at, wins);
    expect(cupDuels(short.cup)).toHaveLength(3);
    expect(view(short.cup, short.at)).toMatchObject({ won: p(1), second: p(2) });
  });

  it('is from then on the same as one that was opened like that', () => {
    const until = UNTIL + HOUR;
    const others: Rules[] = [
      { lives: 2 },
      { card: 'spin' },
      { games: 'long' },
      { order: 'draw' },
      { minutes: 2_880 },
      { lives: 2, card: 'roulette', games: 'normal', order: 'draw', minutes: 60 },
    ];
    for (const rules of others) {
      const cup = signedUp(6);
      const { edit: _, ...changed } = later(press(cup, p(1), now, edit(cup, rules, until)), until);
      expect(open(cup)).toEqual([]);
      expect(Object.keys(changed.duels).length).toBeGreaterThan(0);
      expect(changed).toEqual(later(signedUp(6, rules, { until }), until));
    }
  });

  it('who meets whom is set the new way: by hand, or by the ladder of the moment it starts', () => {
    const drawn = signedUp(4, { order: 'draw' });
    const move: CupAction = { do: 'move', who: p(4), to: 0 };
    expect(refused(drawn, p(1), now, move)).toBe('cupOrder');
    const hand = press(drawn, p(1), now, edit(drawn, { order: 'hand' }));
    expect(view(hand, now, p(1)).does).toContain('move');
    const moved = press(hand, p(1), now, move);
    expect(list(later(moved, UNTIL))).toEqual([4, 1, 2, 3].map(p));
    const ladder = press(moved, p(1), now + MIN, edit(moved, { order: 'ladder' }));
    expect(view(ladder, now + MIN, p(1)).does).not.toContain('move');
    // p04 and p01 have not played yet: 1200 each, in the order the list was left in.
    const points = () => ({ [p(2)]: 1_184, [p(3)]: 1_250 });
    expect(list(settleCup(ladder, UNTIL, points))).toEqual([3, 4, 1, 2].map(p));
  });

  it('put off by an hour it starts then, and takes everybody who comes until then', () => {
    const cup = signedUp(3);
    const put = press(cup, p(1), now, edit(cup, {}, UNTIL + HOUR));
    for (const at of [UNTIL, UNTIL + HOUR - 1]) {
      expect(later(put, at)).toEqual(put);
      expect(view(put, at, p(4))).toMatchObject({ step: 'open', until: UNTIL + HOUR, does: ['join'] });
    }
    const four = press(put, p(4), UNTIL + MIN, { do: 'join' });
    const on = later(four, UNTIL + HOUR);
    expect(on).toMatchObject({ started: UNTIL + HOUR, step: { name: 'on', since: UNTIL + HOUR } });
    expect(open(on).map(({ step }) => step)).toEqual(Array(2).fill({ name: 'pick', since: UNTIL + HOUR }));
    // The page knows when to look again.
    expect(board([put], null, now + MIN).next).toBe(UNTIL + HOUR);
    // With too few it is off at the new time and not at the old one.
    const two = press(signedUp(2), p(1), now, edit(cup, {}, UNTIL + HOUR));
    expect(later(two, UNTIL).step).toEqual({ name: 'open' });
    expect(later(two, UNTIL + HOUR).step).toEqual({ name: 'off', since: UNTIL + HOUR, why: 'few', by: null });
    // Back where it was.
    const back = press(put, 'host', now + MIN, edit(put, {}, UNTIL));
    expect(later(back, UNTIL).step).toEqual({ name: 'on', since: UNTIL });
  });

  it('brought forward it starts earlier, and nobody comes in after that', () => {
    const cup = signedUp(3);
    const soon = now + 10 * MIN;
    const sooner = press(cup, p(1), now, edit(cup, {}, soon));
    expect(later(sooner, soon - 1)).toEqual(sooner);
    expect(later(sooner, soon).step).toEqual({ name: 'on', since: soon });
    expect(refused(sooner, p(4), soon, { do: 'join' })).toBe('cupShut');
    expect(board([sooner], null, now + MIN).next).toBe(soon);
  });

  it('the same thing once more changes nothing and is no news', () => {
    const cup = hear(signedUp(3));
    const again = press(cup, p(1), now, edit(cup));
    expect(again).toEqual(cup);
    expect(again).not.toHaveProperty('edit');
    expect(cupTells(again)).toEqual([]);
    const two = hear(press(cup, p(1), now, edit(cup, { lives: 2 }, UNTIL + HOUR)));
    // A host has the same window open and saves it as it is, also in the last ten minutes.
    for (const at of [now + MIN, UNTIL + HOUR - 1]) {
      const same = press(two, 'host', at, edit(two));
      expect(same).toEqual(two);
      expect(cupTells(same)).toEqual([]);
      expect(view(same, at).edited).toEqual({ by: p(1), at: now });
    }
  });

  it('only whoever can do it has the button, and everybody reads who did it last and when', () => {
    const everybody = [p(1), 'host', p(2), p(9), null];
    const withButton = (cup: Cup, at: number) =>
      everybody.filter((me) => view(cup, at, me).does.includes('edit'));
    const cup = signedUp(3);
    expect(withButton(cup, now)).toEqual([p(1), 'host']);
    expect(view(cup, now).edited).toBeNull();
    const one = press(cup, 'host', now, edit(cup, { card: 'spin' }));
    for (const me of everybody) expect(view(one, now + MIN, me).edited).toEqual({ by: 'host', at: now });
    const two = press(one, p(1), now + 2 * MIN, edit(one, {}, UNTIL + HOUR));
    expect(view(two, now + 3 * MIN).edited).toEqual({ by: p(1), at: now + 2 * MIN });
    expect(withButton(two, now + 3 * MIN)).toEqual([p(1), 'host']);
    // Once it has started or is off there is nothing left to change.
    for (const [after, at] of [
      [later(two, UNTIL + HOUR), UNTIL + HOUR],
      [press(two, p(1), now + 3 * MIN, { do: 'stop' }), now + 4 * MIN],
    ] as const) {
      expect(view(after, at).edited).toBeNull();
      expect(withButton(after, at)).toEqual([]);
    }
  });

  it('Discord hears of it once it has heard how it was before, and two in one breath are one', () => {
    // It has not heard of the opening yet. That will say how things stand by then, so there is nothing to add.
    const before = signedUp(3);
    const first = press(before, p(1), now, edit(before, { lives: 2 }));
    expect(cupTells(first)).toEqual(['open']);
    const cup = hear(first);
    expect(cupTells(cup)).toEqual([]);

    const one = press(cup, p(1), now + MIN, edit(cup, { card: 'mirror' }));
    expect(cupTells(one)).toEqual(['e1']);
    const two = press(one, 'host', now + 2 * MIN, edit(one, {}, UNTIL + HOUR));
    expect(cupTells(two)).toEqual(['e1']);
    expect(cupTells(hear(two))).toEqual([]);
    const three = press(hear(two), p(1), now + 3 * MIN, edit(two, { card: 'classic' }));
    expect(cupTells(three)).toEqual(['e2']);
    // Somebody who signs up after that is no news, as ever.
    expect(cupTells(press(hear(three), p(4), now + 4 * MIN, { do: 'join' }))).toEqual([]);
  });

  it('Discord hears of five changes and of no more, and still of the start and the end', () => {
    let cup = hear(signedUp(3));
    const heard: string[][] = [];
    for (let nth = 1; nth <= 8; nth += 1) {
      cup = press(cup, p(1), now + nth * MIN, edit(cup, {}, UNTIL + nth * HOUR));
      heard.push(cupTells(cup));
      cup = hear(cup);
    }
    expect(heard).toEqual([['e1'], ['e2'], ['e3'], ['e4'], ['e5'], [], [], []]);
    // Those it does not hear of count all the same.
    expect(view(cup, now + HOUR)).toMatchObject({ until: UNTIL + 8 * HOUR, edited: { at: now + 8 * MIN } });
    expect(cupTells(later(cup, UNTIL + 8 * HOUR))).toEqual(['on', 'm2']);
    expect(cupTells(press(cup, p(1), now + HOUR, { do: 'stop' }))).toEqual(['off']);
  });

  it('Discord hears nothing of a change once it is on or off, only that it is', () => {
    const told = hear(signedUp(3));
    const changed = press(told, p(1), now, edit(told, { lives: 2 }));
    expect(cupTells(press(changed, p(1), now + MIN, { do: 'start' }))).toEqual(['on', 'm2']);
    for (const cup of [changed, hear(changed)])
      expect(cupTells(press(cup, p(1), now + MIN, { do: 'stop' }))).toEqual(['off']);
    // It has never heard that this one was open.
    const cup = signedUp(3);
    const quiet = press(cup, p(1), now, edit(cup, { lives: 2 }));
    expect(cupTells(press(quiet, p(1), now + MIN, { do: 'stop' }))).toEqual([]);
  });
});

/* ---------------------------------------------------------------------------------------------- from start to winner */

type Wins = (a: string, b: string, no: number) => string;
/** The same bracket worked out by hand: who comes from where, and who won. */
function byHand(plan: readonly CupSpot[], names: readonly string[], wins: Wins) {
  const done = new Map<number, { won: string | null; lost: string | null; two: [string, string] | null }>();
  for (const spot of plan) {
    const come = (from: CupFrom): string | null =>
      'seed' in from
        ? (names[from.seed - 1] ?? null)
        : 'won' in from
          ? (done.get(from.won)?.won ?? null)
          : (done.get(from.lost)?.lost ?? null);
    const [a, b] = [come(spot.a), come(spot.b)];
    if (a === null || b === null) {
      done.set(spot.no, { won: a ?? b, lost: null, two: null });
      continue;
    }
    const won = wins(a, b, spot.no);
    done.set(spot.no, { won, lost: won === a ? b : a, two: [a, b] });
  }
  return done;
}

describe('a whole tournament', () => {
  const NUMBERS = [3, 4, 5, 6, 7, 8, 13, 16, 32];

  it('goes from the first match to the winner, whoever wins, with one life and with two', () => {
    for (const lives of LIVES)
      for (const n of NUMBERS)
        for (const [round, games] of CUP_GAMES.entries()) {
          if (n > 8 && games !== 'normal') continue;
          const rng = dice(n * 100 + lives * 10 + round);
          const heads = new Map<number, boolean>();
          /** Whoever wins the first game of a match wins it. Who that is, is up to the dice. */
          const wins: Wins = (a, b, no) => {
            if (!heads.has(no)) heads.set(no, rng() < 0.5);
            const [x, y] = a < b ? [a, b] : [b, a];
            return heads.get(no) ? x : y;
          };
          const cup = started(n, { lives, games, order: 'draw' }, { dice: n * 1_000 + lives });
          const { cup: over, at } = playAll(cup, UNTIL, wins);
          const plan = cupPlan(n, lives);
          const hand = byHand(plan, list(cup), wins);
          const seen = view(over, at + MIN);

          // Match by match what the plan and the results say.
          const real = plan.filter(({ no }) => hand.get(no)?.two);
          expect(real).toHaveLength(lives === 1 ? n - 1 : 2 * n - 2);
          expect(cupDuels(over).map((duel) => [duel.cup?.no, duel.a, duel.b])).toEqual(
            real.map(({ no }) => [no, ...(hand.get(no)?.two ?? [])]),
          );
          for (const one of seen.matches) {
            const by = hand.get(one.no);
            const how = by?.two ? 'played' : 'free';
            expect([one.no, one.won && one.who[one.won], one.how]).toEqual([one.no, by?.won, how]);
          }
          expect(seen.matches).toHaveLength(plan.filter(({ no }) => hand.get(no)?.won).length);

          const last = plan.at(-1);
          const semis = [last?.a, last?.b].flatMap((from) => (from && 'won' in from ? [from.won] : []));
          const third = (lives === 1 ? semis : semis.slice(1)).flatMap((no) => hand.get(no)?.lost ?? []);
          const { won, lost: second } = hand.get(last?.no ?? 0) ?? {};
          expect(seen).toMatchObject({ step: 'done', won, second, mine: null });
          expect([...seen.third].sort()).toEqual([...third].sort());
          expect(over.step).toMatchObject({ name: 'done', won });

          // Everybody but the winner is out, in a match they lost, and nobody lost more often than they may.
          for (const { who, lives: left, out } of seen.players) {
            const lost = [...hand.values()].filter((one) => one.lost === who).length;
            expect(lost).toBeLessThanOrEqual(lives);
            expect(left > 0).toBe(who === won);
            if (who === won) expect([left, out]).toEqual([lives - lost, null]);
            else expect(hand.get(out ?? 0)?.lost).toBe(who);
          }
        }
  }, 60_000);

  it('the best on the list win, second and third are the next ones', () => {
    for (const n of NUMBERS) {
      const one = playAll(started(n), UNTIL, better);
      expect(view(one.cup, one.at)).toMatchObject({ won: p(1), second: p(2) });
      expect([...view(one.cup, one.at).third].sort()).toEqual(n === 3 ? [p(3)] : [p(3), p(4)]);
      const two = playAll(started(n, { lives: 2 }), UNTIL, better);
      expect(view(two.cup, two.at)).toMatchObject({ won: p(1), second: p(2), third: [p(3)] });
    }
  }, 60_000);

  it('with two lives somebody who lost the first match can still win it', () => {
    // p08 loses to p01 at once, and to nobody after that.
    const wins: Wins = (a, b, no) => (no > 1 && [a, b].includes(p(8)) ? p(8) : better(a, b));
    const { cup, at } = playAll(started(8, { lives: 2 }), UNTIL, wins);
    const seen = view(cup, at);
    expect(seen).toMatchObject({ won: p(8), second: p(1), third: [p(2)] });
    expect(seen.players.find(({ who }) => who === p(8))).toEqual({ who: p(8), lives: 1, out: null });
    // p01 came into the final with a game, p08 had to win two.
    expect(seen.matches.at(-1)).toMatchObject({ part: 'final', score: { a: 1, b: 2 }, won: 'b' });
  });

  it('whoever has nobody opposite is through at once, and the second round does not wait for the first', () => {
    const cup = started(5);
    const free = view(cup, UNTIL).matches.filter((one) => one.how === 'free');
    expect(free.map((one) => one.won && one.who[one.won]).sort()).toEqual(people(3));
    expect(free.every((one) => one.at === UNTIL && one.duel === null)).toBe(true);
    const on = open(cup).map(({ a, b }) => [a, b].sort().join());
    expect(on.sort()).toEqual(['p02,p03', 'p04,p05']);
  });

  it('every match is an ordinary duel that both have said yes to', () => {
    const cup = started(4, { minutes: 1_440, games: 'long' }, { k: 24 });
    for (const duel of open(cup)) {
      expect(duel).toMatchObject({ card: 'classic', plays: 'classic', crown: false, calls: {}, at: UNTIL });
      expect(duel.step).toEqual({ name: 'pick', since: UNTIL });
      expect(duel.cup).toEqual({ id: cup.id, no: duel.cup?.no, needs: 2, ms: DAY, k: 24 });
    }
    const looked = board([cup], p(1), UNTIL + 1);
    const no = noOf(cup, p(1));
    expect(looked.duels[duelIn(cup, no).id]).toMatchObject({
      does: ['lock', 'leave'],
      until: UNTIL + DAY,
      cup: { id: cup.id, no, cup: 1, name: 'Semi-final', needs: 2, lead: null },
    });
    expect(looked.waits).toEqual([duelIn(cup, no).id]);
    expect(looked.open).toHaveLength(2);
  });
});

describe('time and giving up', () => {
  it('who does not lock in time is out, and the other one goes through', () => {
    for (const minutes of CUP_MINUTES) {
      const cup = started(4, { minutes });
      const no = noOf(cup, p(1), p(4));
      const half = hit(cup, no, p(4), UNTIL + MIN, { do: 'lock', champ: 'C1' });
      const end = UNTIL + minutes * MIN;
      expect(match(half, no, end - 1).at).toBeNull();
      expect(match(half, no, end)).toMatchObject({ how: 'late', at: end, duel: duelIn(half, no).id });
      expect(result(half, no, end)).toEqual([p(4), 'late']);
      expect(view(half, end).players.find(({ who }) => who === p(1))).toEqual({
        who: p(1),
        lives: 0,
        out: no,
      });
    }
  });

  it('when neither of the two locks, neither goes through, and the next one has nobody to play', () => {
    const cup = started(4);
    const [mine, theirs] = [noOf(cup, p(1)), noOf(cup, p(2))];
    const end = UNTIL + 30 * MIN;
    const played = game(cup, theirs, p(2), UNTIL + MIN);
    expect(result(played, mine, end)).toEqual([null, 'nobody']);
    // The final has one side that stays empty, so p02 has the cup without it.
    expect(match(played, 3, end)).toMatchObject({ how: 'free', duel: null, at: end });
    const won = { step: 'done', since: end, won: p(2), second: null, third: [p(3)] };
    expect(view(played, end)).toMatchObject(won);
  });

  it('nobody has the cup when both halves of the final stay empty', () => {
    const cup = started(4);
    const end = UNTIL + 30 * MIN;
    expect(later(cup, end).step).toEqual({ name: 'done', since: end, won: null });
    const looked = board([cup], p(1), end + MIN);
    expect(looked).toMatchObject({ cup: null, champions: [], canCup: true });
    expect(looked.cups[cup.id]).toMatchObject({ won: null, second: null, third: [] });
    // Where both sides are empty for good there is nothing to show.
    expect(looked.cups[cup.id]?.matches.map(({ no }) => no)).toEqual([1, 2]);
  });

  it('two hours from both champions to the result, however short the steps, then a host has a day', () => {
    const cup = started(4);
    const no = noOf(cup, p(1));
    const on = locked(cup, no, UNTIL + MIN);
    const end = UNTIL + MIN + CUP_PLAY_MS;
    expect(duelIn(later(on, end - 1), no).step.name).toBe('play');
    expect(duelIn(later(on, end), no).step).toEqual({ name: 'host', since: end });
    expect(board([on], 'host', end).waits).toEqual([duelIn(on, no).id]);
    expect(match(on, no, end + CUP_HOST_MS - 1).at).toBeNull();
    expect(match(on, no, end + CUP_HOST_MS)).toMatchObject({ won: null, at: end + CUP_HOST_MS });
    // With a day for every step the game has a day as well.
    const slow = locked(started(4, { minutes: 1_440 }), no, UNTIL + MIN);
    expect(duelIn(later(slow, UNTIL + DAY), no).step.name).toBe('play');
  });

  it('whoever leaves a match lets the other one through at once, in every step of it', () => {
    const cup = started(4, { minutes: 1_440 });
    const no = noOf(cup, p(1), p(4));
    const at = UNTIL + MIN;
    const half = hit(cup, no, p(4), at, { do: 'lock', champ: 'C1' });
    const play = locked(half, no, at);
    for (const [before, when] of [
      [cup, at],
      [half, at],
      [play, at + 1],
      [play, at + DUEL_CALLS_MS],
      [play, at + 5 * HOUR],
    ] as const) {
      const left = hit(before, no, p(1), when, { do: 'leave' });
      expect(match(left, no, when)).toMatchObject({ won: 'b', at: when });
      expect(match(left, 3, when).who).toEqual({ a: p(4), b: null });
    }
    // Before the game can be on it is a walkover. From then on it can have been played, so it is a lost duel.
    const early = hit(play, no, p(1), at + DUEL_CALLS_MS - 1, { do: 'leave' });
    expect(result(early, no, at + DUEL_CALLS_MS)).toEqual([p(4), 'left']);
    expect(board([early], null, at + DUEL_CALLS_MS).ladder).toEqual([]);
    const late = hit(play, no, p(1), at + DUEL_CALLS_MS, { do: 'leave' });
    expect(result(late, no, at + DUEL_CALLS_MS)).toEqual([p(4), 'played']);
    expect(board([late], null, at + DUEL_CALLS_MS).ladder.map(({ who }) => who)).toEqual([p(4), p(1)]);
  });

  it('whoever gives up between two games of a match has lost it', () => {
    const cup = started(4, { games: 'long' });
    const no = noOf(cup, p(1), p(4));
    const one = game(cup, no, p(1), UNTIL + MIN);
    expect(match(one, no, UNTIL + 2 * MIN)).toMatchObject({ score: { a: 1, b: 0 }, at: null });
    const left = hit(one, no, p(1), UNTIL + 3 * MIN, { do: 'leave' });
    expect(result(left, no, UNTIL + 3 * MIN)).toEqual([p(4), 'played']);
    // The same for whoever does not come to the second game. When neither does, a host has to say it.
    const locks = hit(one, no, p(4), UNTIL + 3 * MIN, { do: 'lock', champ: 'C30' });
    const end = UNTIL + MIN + DUEL_UNDO_MS + 30 * MIN;
    expect(result(locks, no, end)[0]).toBe(p(4));
    expect(duelIn(later(one, end), no).step.name).toBe('host');
  });

  it('whoever quits is out of all of it: this match, the next one, and the lower bracket', () => {
    const cup = started(4, { lives: 2 });
    const no = noOf(cup, p(1), p(4));
    const out = press(cup, p(1), UNTIL + MIN, { do: 'quit' });
    expect(result(out, no, UNTIL + MIN)).toEqual([p(4), 'left']);
    expect(view(out, UNTIL + MIN, p(1)).does).toEqual([]);
    expect(view(out, UNTIL + MIN).players[0]).toMatchObject({ who: p(1), lives: 0 });
    expect(refused(out, p(1), UNTIL + 2 * MIN, { do: 'quit' })).toBe('cupOut');
    // Whoever comes to them in the lower bracket goes through without waiting for them.
    const next = game(out, noOf(out, p(2), p(3)), p(2), UNTIL + 2 * MIN);
    const down = view(next, UNTIL + 3 * MIN).matches.find((one) => one.part === 'down');
    expect(down?.won && down.who[down.won]).toBe(p(3));
    expect(down).toMatchObject({ how: 'left', at: UNTIL + 2 * MIN + DUEL_UNDO_MS });
  });

  it('whoever quits a match that can have been played has lost it, and it counts as the other one said', () => {
    const cup = started(4);
    const no = noOf(cup, p(1), p(4));
    const at = UNTIL + MIN;
    const play = locked(cup, no, at);
    const quits = (before: Cup, when: number, who = p(1)) =>
      who === p(1)
        ? press(before, who, when, { do: 'quit' })
        : press(before, 'host', when, { do: 'kick', who });
    const ends = (after: Cup, when: number) => {
      const { step, rounds } = duelIn(after, no);
      return [...result(after, no, when), step.name, rounds.at(-1)?.result?.way ?? null];
    };
    const on = at + DUEL_CALLS_MS;
    expect(ends(quits(play, on - 1), on - 1)).toEqual([p(4), 'left', 'off', null]);
    expect(ends(quits(play, on), on)).toEqual([p(4), 'played', 'done', 'gaveup']);
    // Somebody has said how it ended: what the other one claims is what counts, never what the one who quits says.
    const mine = hit(play, no, p(1), at + MIN, { do: 'say', won: 'a', way: 'cs' });
    const theirs = hit(play, no, p(4), at + MIN, { do: 'say', won: 'b', way: 'tower' });
    expect(ends(quits(mine, at + 2 * MIN), at + 2 * MIN)).toEqual([p(4), 'played', 'done', 'gaveup']);
    expect(ends(quits(theirs, at + 2 * MIN), at + 2 * MIN)).toEqual([p(4), 'played', 'done', 'tower']);
    // One game of three would not have been enough, so it is not how the match ended. The second one is.
    const long = started(4, { games: 'long' });
    const tower: DuelAction = { do: 'say', won: 'b', way: 'tower' };
    const first = hit(locked(long, no, at), no, p(4), at + MIN, tower);
    expect(ends(quits(first, at + 2 * MIN), at + 2 * MIN)).toEqual([p(4), 'played', 'done', 'gaveup']);
    const second = hit(locked(game(long, no, p(4), at), no, at + MIN), no, p(4), at + 2 * MIN, tower);
    expect(ends(quits(second, at + 3 * MIN), at + 3 * MIN)).toEqual([p(4), 'played', 'done', 'tower']);
    // Taken out by a host it is the same.
    expect(ends(quits(theirs, at + 2 * MIN, p(4)), at + 2 * MIN)).toEqual([p(1), 'played', 'done', 'gaveup']);
    expect(ends(quits(cup, at, p(4)), at)).toEqual([p(1), 'left', 'off', null]);
    const { ladder } = board([quits(theirs, at + 2 * MIN)], null, at + 3 * MIN);
    expect(ladder.map(({ who, won, lost }) => [who, won, lost])).toEqual([
      [p(4), 1, 0],
      [p(1), 0, 1],
    ]);
  });

  it('whoever quits while they wait for the next match lets the other one through as soon as there is one', () => {
    const cup = started(4);
    const one = game(cup, noOf(cup, p(1)), p(1), UNTIL + MIN);
    expect(view(one, UNTIL + 2 * MIN, p(1))).toMatchObject({ mine: 3, does: ['quit'] });
    const out = press(one, p(1), UNTIL + 3 * MIN, { do: 'quit' });
    expect(view(out, UNTIL + 3 * MIN)).toMatchObject({ step: 'on' });
    const two = game(out, noOf(out, p(2)), p(3), UNTIL + 4 * MIN);
    const end = UNTIL + 4 * MIN + DUEL_UNDO_MS;
    expect(view(two, end)).toMatchObject({ step: 'done', since: end, won: p(3) });
  });

  it('nobody can press anything on somebody else’s match, or on one that is over', () => {
    const cup = started(4);
    const no = noOf(cup, p(1), p(4));
    expect(missed(cup, no, p(2), UNTIL, { do: 'lock', champ: 'C1' })).toBe('notYours');
    expect(missed(cup, no, p(1), UNTIL, { do: 'lock', champ: 'nobody' })).toBe('noChamp');
    expect(missed(cup, no, p(1), UNTIL, { do: 'refuse' })).toBe('notNow');
    const done = game(cup, no, p(1), UNTIL + MIN);
    expect(missed(done, no, p(1), UNTIL + 2 * MIN, { do: 'leave' })).toBe('over');
    const who = { who: p(1), host: false, now: UNTIL, k: 32 };
    expect(actCupDuel(done, 'no such id', { do: 'leave' }, who)).toEqual({ ok: false, why: 'over' });
  });
});

describe('who won a match', () => {
  const at = UNTIL + MIN;
  const onPoster = (rules: Rules = {}) => {
    const cup = started(4, rules);
    const no = noOf(cup, p(1), p(4));
    return { no, cup: locked(cup, no, at) };
  };

  it('a claim nobody answers in time counts here, and goes to a host in an ordinary duel', () => {
    const { cup, no } = onPoster();
    const said = hit(cup, no, p(4), at + 10 * MIN, { do: 'say', won: 'b', way: 'tower' });
    const end = at + 40 * MIN;
    expect(match(said, no, end - 1).at).toBeNull();
    expect(result(said, no, end)).toEqual([p(4), 'played']);
    expect(duelIn(later(said, end), no).rounds[0]?.result).toMatchObject({ won: 'b', way: 'tower', at: end });
    expect(match(said, 3, end).who.a).toBe(p(4));
    const { cup: _, ...ordinary } = duelIn(said, no);
    expect(settleDuel(ordinary, at + 10 * MIN + DUEL_ANSWER_MS).step.name).toBe('host');
  });

  it('a no: play it again, or a host, who has a day', () => {
    const { cup, no } = onPoster();
    const said = hit(cup, no, p(1), at + MIN, { do: 'say', won: 'a', way: 'blood' });
    const split = hit(said, no, p(4), at + 2 * MIN, { do: 'answer', right: false });
    expect(board([split], p(4), at + 2 * MIN).duels[duelIn(split, no).id]?.does).toEqual(['again', 'ask']);
    const one = hit(split, no, p(1), at + 3 * MIN, { do: 'again' });
    const again = hit(one, no, p(4), at + 4 * MIN, { do: 'again' });
    expect(duelIn(again, no).step).toEqual({ name: 'play', since: at + 4 * MIN });
    const asked = hit(split, no, p(1), at + 3 * MIN, { do: 'ask' });
    expect(missed(asked, no, p(2), at + 4 * MIN, { do: 'decide', won: 'b', way: 'blood' })).toBe('notHost');
    const decided = hit(asked, no, 'host', at + 4 * MIN, { do: 'decide', won: 'b', way: 'blood' });
    expect(result(decided, no, at + 4 * MIN)).toEqual([p(4), 'played']);
    expect(match(asked, no, at + 3 * MIN + CUP_HOST_MS - 1).at).toBeNull();
    expect(match(asked, no, at + 3 * MIN + CUP_HOST_MS)).toMatchObject({ won: null });
    // Nobody asked for one: after the time of a step it is a host's all the same.
    expect(duelIn(later(split, at + 32 * MIN), no).step.name).toBe('host');
  });

  it('the next match is there when the five seconds are over, and not before', () => {
    const cup = started(3);
    const no = noOf(cup, p(2), p(3));
    const said = hit(locked(cup, no, at), no, p(3), at, { do: 'say', won: 'a', way: 'cs' });
    expect(open(later(said, at + DUEL_UNDO_MS - 1)).map((duel) => duel.cup?.no)).toEqual([no]);
    expect(match(said, 3, at + DUEL_UNDO_MS - 1)).toMatchObject({ who: { a: p(1), b: null }, duel: null });
    const next = later(said, at + DUEL_UNDO_MS);
    expect(open(next).map(({ a, b, step }) => [a, b, step])).toEqual([
      [p(1), p(2), { name: 'pick', since: at + DUEL_UNDO_MS }],
    ]);
    // Taken back in time, nothing has happened.
    const undone = hit(said, no, p(3), at + DUEL_UNDO_MS - 1, { do: 'undo' });
    expect(open(undone).map((duel) => [duel.cup?.no, duel.step.name])).toEqual([[no, 'play']]);
    expect(missed(said, no, p(3), at + DUEL_UNDO_MS, { do: 'undo' })).toBe('over');
  });

  it('goes over as many games as the rules say, and the final over more', () => {
    const needs = { short: [1, 1], normal: [1, 2], long: [2, 3] } as const;
    for (const games of CUP_GAMES)
      for (const lives of LIVES) {
        const { cup } = playAll(started(4, { games, lives }), UNTIL, better);
        const [each, final] = needs[games];
        const last = cupDuels(cup).at(-1);
        expect(last?.cup?.needs).toBe(lives === 2 ? Math.max(2, final) : final);
        for (const duel of cupDuels(cup).slice(0, -1)) {
          expect(duel.cup?.needs).toBe(each);
          expect(duel.rounds).toHaveLength(each);
        }
        // p01 wins every game, and with two lives they come into the final with one.
        expect(last?.rounds).toHaveLength((last?.cup?.needs ?? 0) - (lives === 2 ? 1 : 0));
      }
  });

  it('three games: one each, and the third one decides', () => {
    const cup = started(4, { games: 'long' });
    const no = noOf(cup, p(1), p(4));
    const level = game(game(cup, no, p(1), at), no, p(4), at + 10 * MIN);
    expect(match(level, no, at + 11 * MIN)).toMatchObject({ score: { a: 1, b: 1 }, at: null });
    expect(duelIn(level, no).rounds).toHaveLength(3);
    const over = game(level, no, p(4), at + 20 * MIN);
    expect(match(over, no, at + 21 * MIN)).toMatchObject({ score: { a: 1, b: 2 }, won: 'b', how: 'played' });
  });

  it('whoever comes unbeaten into the final of two lives begins it one game up', () => {
    // Everything but the final.
    let [cup, now] = [started(4, { lives: 2, games: 'normal' }), UNTIL];
    while (open(cup)[0]?.cup?.no !== 6) {
      const [duel] = open(cup);
      if (!duel?.cup || !duel.b) throw new Error('nothing to play');
      now += MIN;
      cup = game(cup, duel.cup.no, better(duel.a, duel.b), now);
    }
    const final = duelIn(cup, 6);
    expect(final).toMatchObject({ a: p(1), b: p(2), cup: { needs: 2, lead: 'a' } });
    expect(board([cup], null, now + MIN).duels[final.id]).toMatchObject({
      score: { a: 1, b: 0 },
      cup: { name: 'Final', needs: 2, lead: 'a' },
    });
    // One game is enough for p01. p02 has to win both.
    expect(game(cup, 6, p(1), now + MIN).step).toMatchObject({ name: 'done', won: p(1) });
    const level = game(cup, 6, p(2), now + MIN);
    expect(match(level, 6, now + 2 * MIN)).toMatchObject({ score: { a: 1, b: 1 }, at: null });
    expect(game(level, 6, p(2), now + 10 * MIN).step).toMatchObject({ name: 'done', won: p(2) });
    // With one life nobody has a game before it begins.
    expect(playAll(started(4), UNTIL, better).cup.duels[3]?.cup).not.toHaveProperty('lead');
  });

  it('the game the PC app caught settles a match, and opens the next one at once', () => {
    const { cup, no } = onPoster();
    const { id } = duelIn(cup, no);
    const side = (who: string, champ: string, firstBlood: boolean): CaughtGame['sides'][0] => {
      return { who, champ, won: firstBlood, firstBlood, tower: false, cs: 40 };
    };
    const caught: CaughtGame = {
      id: 'g1',
      startedAt: at + MIN,
      endedAt: at + 9 * MIN,
      seconds: 480,
      sides: [side(p(4), 'C21', true), side(p(1), 'C1', false)],
    };
    const by = (when: number) => ({ now: when, k: 32 });
    const next = catchCupDuel(cup, id, caught, by(at + 10 * MIN));
    if (!next) throw new Error('it was their game');
    expect(result(next, no, at + 10 * MIN)).toEqual([p(4), 'played']);
    expect(match(next, 3, at + 10 * MIN).who.a).toBe(p(4));
    expect(catchCupDuel(next, id, caught, by(at + 11 * MIN))).toBeNull();
    expect(catchCupDuel(cup, 'no such id', caught, by(at + 10 * MIN))).toBeNull();
  });
});

describe('the cards', () => {
  /** What was drawn for every match, and what the site gave in every game of it. */
  const draws = (cup: Cup) =>
    cupDuels(cup).map(({ id, plays, rounds }) => [id, plays, rounds.map((one) => one.offer)]);
  const owns = (who: string) => CHAMPS.filter((_, i) => i % 7 === Number(who.slice(1)) % 7);
  const withOwns = (n: number, rules: Rules, more: Partial<CupOpening> = {}): Cup =>
    people(n)
      .slice(1)
      .reduce(
        (cup, who, i) => press(cup, who, T0 + i + 1, { do: 'join' }, { owns: owns(who) }),
        opened(rules, { owns: owns(p(1)), ...more }),
      );

  it('Mirror and Roulette: the same draw for everybody, whenever they look, also after somebody has pressed', () => {
    for (const card of ['mirror', 'roulette', 'spin'] as const) {
      const cup = withOwns(8, { card, games: 'long', order: 'draw', minutes: 2_880 });
      const first = later(cup, UNTIL);
      expect(draws(later(cup, UNTIL + 3 * HOUR))).toEqual(draws(first));
      const [one, two] = open(first).map((duel) => duel.cup?.no ?? 0);
      if (!one || !two) throw new Error('eight people have four matches');
      const [x, y] = [duelIn(first, one), duelIn(first, two)];
      // Two games are played in one of them, and the next match of whoever wins is drawn.
      const winner = x.a;
      const some = game(game(first, one, winner, UNTIL + MIN), one, winner, UNTIL + 20 * MIN);
      expect(draws(later(some, UNTIL + HOUR))[1]).toEqual(draws(first)[1]);
      expect(duelIn(some, two)).toEqual(y);
      const all = game(game(some, two, y.a, UNTIL + 30 * MIN), two, y.a, UNTIL + 40 * MIN);
      expect(open(all).some(({ a, b }) => [a, b].includes(winner) && [a, b].includes(y.a))).toBe(true);
      // Somebody who comes back days later reads the same as whoever was there, down to the last champion.
      expect(draws(later(all, UNTIL + DAY))).toEqual(draws(all));
      const other = later(withOwns(8, { card, order: 'draw' }, { dice: 77 }), UNTIL);
      expect(draws(other)).not.toEqual(draws(first));
    }
  });

  it('the next game is drawn once: saying it, taking it back and saying it again deals the same', () => {
    const cup = later(withOwns(4, { card: 'roulette', games: 'long', minutes: 1_440 }), UNTIL);
    const [duel] = open(cup);
    const no = duel?.cup?.no ?? 0;
    const at = UNTIL + MIN;
    const on = locked(cup, no, at);
    const say: DuelAction = { do: 'say', won: 'a', way: 'cs' };
    const loser = duel?.b ?? '';
    const once = later(hit(on, no, loser, at, say), at + HOUR);
    const undone = hit(hit(on, no, loser, at, say), no, loser, at + 2_000, { do: 'undo' });
    const twice = later(hit(undone, no, loser, at + 9 * MIN, say), at + HOUR);
    expect(duelIn(twice, no).rounds[1]?.offer).toEqual(duelIn(once, no).rounds[1]?.offer);
    expect(duelIn(once, no).rounds[1]?.offer?.a).toHaveLength(3);
  });

  it('Spin draws a card for every match, and all four come up', () => {
    const cards = new Set(cupDuels(started(32, { card: 'spin' })).map((duel) => duel.plays));
    expect([...cards].sort()).toEqual(['choice', 'classic', 'mirror', 'roulette']);
    expect(cupDuels(started(32, { card: 'spin' })).every((duel) => duel.card === 'spin')).toBe(true);
  });

  it('Roulette gives everybody one they have played here, and nobody the same three as the other one', () => {
    const cup = later(withOwns(16, { card: 'roulette' }), UNTIL);
    for (const { a, b, rounds } of open(cup)) {
      const { offer } = rounds[0] ?? {};
      expect(offer?.a.some((champ) => owns(a).includes(champ))).toBe(true);
      expect(offer?.b.some((champ) => owns(b ?? '').includes(champ))).toBe(true);
      expect(new Set([...(offer?.a ?? []), ...(offer?.b ?? [])]).size).toBe(6);
    }
  });

  it('Mirror begins on the poster, and no champion comes twice in the games of one match', () => {
    const cup = started(4, { card: 'mirror', games: 'long' });
    const [duel] = open(cup);
    const no = duel?.cup?.no ?? 0;
    expect(duel?.step).toEqual({ name: 'play', since: UNTIL });
    const three = game(game(cup, no, duel?.a ?? '', UNTIL + MIN), no, duel?.b ?? '', UNTIL + 2 * MIN);
    const champs = duelIn(three, no).rounds.map((round) => round.lock.a?.champ);
    expect(champs).toHaveLength(3);
    expect(new Set(champs).size).toBe(3);
  });
});

describe('what a host can do', () => {
  const at = UNTIL + MIN;
  const put = (no: number, won: string | null): CupAction => ({ do: 'put', no, won });

  it('puts somebody through while they play', () => {
    const cup = locked(started(4), 1, at);
    const { a, b } = duelIn(cup, 1);
    const next = press(cup, 'host', at + MIN, put(1, b));
    expect(match(next, 1, at + MIN)).toMatchObject({ won: 'b', how: 'host', at: at + MIN });
    expect(match(next, 3, at + MIN).who.a).toBe(b);
    // Their duel is over, and there is nothing of it on the ladder.
    expect(duelOver(duelIn(next, 1))).toBe(true);
    expect(missed(next, 1, a, at + 2 * MIN, { do: 'say', won: 'a', way: 'cs' })).toBe('over');
    expect(board([next], null, at + 2 * MIN).ladder).toEqual([]);
    const nobody = press(cup, 'host', at + MIN, put(1, null));
    expect(result(nobody, 1, at + MIN)[0]).toBeNull();
    expect(match(nobody, 3, at + MIN).empty).toEqual({ a: true, b: false });
  });

  it('corrects a match until the one after it has been played', () => {
    const cup = game(started(4), 1, p(1), at);
    const two = game(cup, 2, p(2), at + MIN);
    const final = duelIn(two, 3);
    expect([final.a, final.b]).toEqual([p(1), p(2)]);
    // The final is on, and p01 has locked already. Then somebody finds out that it was p04 who had won.
    const half = hit(two, 3, p(1), at + 2 * MIN, { do: 'lock', champ: 'C5' });
    expect(match(half, 1, at + 3 * MIN, 'host').puts).toBe(true);
    const right = press(half, 'host', at + 3 * MIN, put(1, p(4)));
    expect(result(right, 1, at + 3 * MIN)).toEqual([p(4), 'host']);
    const again = duelIn(right, 3);
    expect([again.a, again.b, again.step]).toEqual([p(4), p(2), { name: 'pick', since: at + 3 * MIN }]);
    expect(again.id).not.toBe(final.id);
    expect(again.rounds).toEqual([{ lock: {} }]);
    expect(view(right, at + 3 * MIN).players[0]).toMatchObject({ who: p(1), lives: 0, out: 1 });
    // What was played and is wrong is gone from the ladder. The other semi-final is still there.
    expect(board([right], null, at + 4 * MIN).ladder.map(({ who }) => who)).toEqual([p(2), p(3)]);

    const over = game(two, 3, p(1), at + 2 * MIN);
    expect(refused(over, 'host', at + 3 * MIN, put(1, p(4)))).toBe('cupLate');
    expect(match(over, 1, at + 3 * MIN, 'host').puts).toBe(false);
  });

  it('is too late as soon as one game of the next match has been played', () => {
    const cup = game(game(started(4, { games: 'normal' }), 1, p(1), at), 2, p(2), at + MIN);
    const one = game(cup, 3, p(2), at + 2 * MIN);
    expect(match(one, 3, at + 3 * MIN)).toMatchObject({ at: null, score: { a: 0, b: 1 } });
    expect(refused(one, 'host', at + 3 * MIN, put(1, p(4)))).toBe('cupLate');
    expect(refused(cup, 'host', at + 3 * MIN, put(1, p(4)))).toBe('fine');
  });

  it('has a day to correct the final, and the cup goes with it', () => {
    const { cup, at: end } = playAll(started(4), UNTIL, better);
    const since = end + DUEL_UNDO_MS;
    expect(cup.step).toEqual({ name: 'done', since, won: p(1) });
    expect(match(cup, 3, since + CUP_FIX_MS - 1, 'host').puts).toBe(true);
    expect(match(cup, 3, since + CUP_FIX_MS, 'host').puts).toBe(false);
    expect(refused(cup, 'host', since + CUP_FIX_MS, put(3, p(2)))).not.toBe('fine');
    const right = press(cup, 'host', since + HOUR, put(3, p(2)));
    expect(view(right, since + HOUR)).toMatchObject({ step: 'done', won: p(2), second: p(1) });
    const looked = board([right], null, since + HOUR);
    expect(looked.champions.map(({ who }) => who)).toEqual([p(2)]);
    expect([looked.people[p(1)]?.cups, looked.people[p(2)]?.cups]).toEqual([0, 1]);
  });

  it('a match nobody has played is never in the way, and what the clock made of it is undone', () => {
    const end = UNTIL + 30 * MIN;
    // The other two were still in a game when it began: p01 has the cup, and nobody has played.
    const three = later(started(3), end);
    expect(three.step).toEqual({ name: 'done', since: end, won: p(1) });
    const on = press(three, 'host', end + 10 * MIN, put(2, p(2)));
    expect(view(on, end + 10 * MIN)).toMatchObject({ step: 'on', won: null });
    const final = duelIn(on, 3);
    expect([final.a, final.b, final.step]).toEqual([p(1), p(2), { name: 'pick', since: end + 10 * MIN }]);
    expect(board([on], p(1), end + 11 * MIN)).toMatchObject({ cup: on.id, champions: [], canCup: false });
    expect(game(on, 3, p(2), end + 20 * MIN).step).toMatchObject({ name: 'done', won: p(2) });
    // Nobody came to either semi-final: whoever is put through first has the cup until there is a second one.
    const four = later(started(4), end);
    expect(four.step).toEqual({ name: 'done', since: end, won: null });
    const one = press(four, 'host', end + MIN, put(1, p(4)));
    expect(one.step).toEqual({ name: 'done', since: end + MIN, won: p(4) });
    const two = press(one, 'host', end + 2 * MIN, put(2, p(3)));
    expect(view(two, end + 2 * MIN)).toMatchObject({ step: 'on', won: null });
    expect([duelIn(two, 3).a, duelIn(two, 3).b]).toEqual([p(4), p(3)]);
    // Not for ever.
    expect(refused(four, 'host', end + CUP_FIX_MS - 1, put(1, p(4)))).toBe('fine');
    expect(refused(four, 'host', end + CUP_FIX_MS, put(1, p(4)))).toBe('cupOver');
  });

  it('is too late as soon as somebody says how a later one went, all the way to the final', () => {
    let cup = started(8);
    for (const who of [1, 2, 3, 4].map(p)) cup = game(cup, noOf(cup, who), who, at);
    // p03 and p04 do not come to the semi-finals, so the final is there and nobody has played for it.
    for (const who of [1, 2].map(p)) {
      cup = hit(cup, noOf(cup, who), who, at + MIN, { do: 'lock', champ: 'C50' });
    }
    const now = at + 31 * MIN;
    const semi = 5;
    cup = later(cup, now);
    expect(match(cup, semi, now)).toMatchObject({ how: 'late', who: { a: p(1), b: p(4) }, won: 'a' });
    const can = (before: Cup, when: number) =>
      [1, semi].map((no) => refused(before, 'host', when, put(no, p(no === 1 ? 8 : 4))));
    expect(can(cup, now)).toEqual(['fine', 'fine']);
    const on = locked(cup, 7, now);
    expect(can(on, now + MIN)).toEqual(['fine', 'fine']);
    const said = hit(on, 7, p(2), now + 5 * MIN, { do: 'say', won: 'b', way: 'cs' });
    const no = hit(said, 7, p(1), now + 6 * MIN, { do: 'answer', right: false });
    const asked = hit(no, 7, p(1), now + 7 * MIN, { do: 'ask' });
    const yes = hit(said, 7, p(1), now + 6 * MIN, { do: 'answer', right: true });
    for (const after of [said, no, asked, yes]) {
      expect(can(after, now + 8 * MIN)).toEqual(['cupLate', 'cupLate']);
      expect(match(after, 1, now + 8 * MIN, 'host').puts).toBe(false);
    }
    // Taken back, and then nobody says a word until a host has to: still nothing that was played.
    const back = hit(said, 7, p(2), now + 5 * MIN + 1_000, { do: 'undo' });
    expect(can(back, now + 6 * MIN)).toEqual(['fine', 'fine']);
    expect(duelIn(later(back, now + 3 * HOUR), 7).step.name).toBe('host');
    expect(can(back, now + 3 * HOUR)).toEqual(['fine', 'fine']);
  });

  it('takes back what was said about the matches after it, which were about other people', () => {
    let cup = started(8);
    for (const who of [1, 2, 3, 4].map(p)) cup = game(cup, noOf(cup, who), who, at);
    const semi = press(cup, 'host', at + MIN, put(5, p(1)));
    const both = press(semi, 'host', at + 2 * MIN, put(6, p(2)));
    expect(duelIn(both, 7)).toMatchObject({ a: p(1), b: p(2) });
    const right = press(both, 'host', at + 3 * MIN, put(1, p(8)));
    const seen = view(right, at + 3 * MIN);
    // The other half stays as it is.
    expect(seen.matches.filter(({ how }) => how === 'host').map(({ no }) => no)).toEqual([1, 6]);
    expect(open(right).map(({ cup: of, a, b }) => [of?.no, a, b])).toEqual([[5, p(8), p(4)]]);
    expect(seen.matches.at(-1)).toMatchObject({ who: { a: null, b: p(2) }, duel: null, at: null });
  });

  it('once the next tournament is open it is only the final, so there are never two at once', () => {
    const end = UNTIL + 30 * MIN;
    const now = end + HOUR;
    const cup = later(started(3), end);
    const next = signedUp(3, {}, { id: cupId('the group', 2), no: 2, now: end + MIN, until: now + DAY });
    expect(refused(cup, 'host', now, put(2, p(2)), { busy: true })).toBe('cupNext');
    expect(refused(cup, 'host', now, put(2, p(2)), { busy: false })).toBe('fine');
    const button = (cups: Cup[], no: number) =>
      board(cups, 'host', now).cups[cup.id]?.matches.find((one) => one.no === no)?.puts;
    expect(button([cup], 2)).toBe(true);
    expect(button([cup, next], 2)).toBe(false);
    // Called off, the next one is in nobody's way.
    expect(button([cup, press(next, p(1), now, { do: 'stop' })], 2)).toBe(true);

    const over = playAll(started(3), UNTIL, better).cup;
    expect(board([over, next], 'host', now).cups[over.id]?.matches.at(-1)?.puts).toBe(true);
    const right = press(over, 'host', now, put(3, p(2)), { busy: true });
    expect(right.step).toEqual({ name: 'done', since: now, won: p(2) });
    expect(board([right, next], null, now)).toMatchObject({ cup: next.id, canCup: false });
  });

  it('whoever had given up is back in when a host puts them through', () => {
    const out = press(started(4), p(1), at, { do: 'quit' });
    expect(view(out, at, p(1))).toMatchObject({ mine: null, does: [] });
    const back = press(out, 'host', at + MIN, put(1, p(1)));
    expect(view(back, at + MIN).players[0]).toEqual({ who: p(1), lives: 1, out: null });
    expect(view(back, at + MIN, p(1))).toMatchObject({ mine: 3, does: ['quit'] });
    const final = duelIn(game(back, 2, p(3), at + 2 * MIN), 3);
    expect([final.a, final.b, final.step.name]).toEqual([p(1), p(3), 'pick']);
  });

  it('lets somebody back in who had won their match and gave up by mistake', () => {
    for (const lives of LIVES) {
      const won = game(started(4, { lives }), 1, p(1), at);
      const out = press(won, p(1), at + MIN, { do: 'quit' });
      expect(view(out, at + MIN).players[0]).toMatchObject({ lives: 0 });
      const now = at + 2 * MIN;
      const back = press(out, 'host', now, put(1, p(1)));
      expect(view(back, now).players[0]).toEqual({ who: p(1), lives, out: null });
      expect(view(back, now, p(1)).does).toEqual(['quit']);
      // What they won stays won, by a game and not by a host.
      expect(duelIn(back, 1)).toEqual(duelIn(won, 1));
      expect(result(back, 1, now)).toEqual([p(1), 'played']);
      expect(board([back], null, now).ladder.map((row) => [row.who, row.won, row.lost])).toEqual([
        [p(1), 1, 0],
        [p(4), 0, 1],
      ]);
      const next = game(back, 2, p(2), now + MIN);
      const no = noOf(next, p(1), p(2));
      expect(result(game(next, no, p(1), now + 2 * MIN), no, now + 3 * MIN)).toEqual([p(1), 'played']);
      expect(refused(back, 'host', now + MIN, put(1, p(1)))).toBe('cupThere');
    }
  });

  it('lets them back in when their next match had gone to the other one already', () => {
    for (const lives of LIVES) {
      const out = press(game(started(4, { lives }), 1, p(1), at), p(1), at + MIN, { do: 'quit' });
      const without = game(out, 2, p(2), at + 2 * MIN);
      const no = lives === 1 ? 3 : 4;
      expect(result(without, no, at + 3 * MIN)).toEqual([p(2), 'left']);
      // With one life p02 had the cup by then.
      expect(without.step.name).toBe(lives === 1 ? 'done' : 'on');
      const now = at + 25 * MIN;
      const back = press(without, 'host', now, put(1, p(1)));
      expect(view(back, now)).toMatchObject({ step: 'on', won: null });
      expect(duelIn(back, no)).toMatchObject({ a: p(1), b: p(2), step: { name: 'pick', since: now } });
      expect(view(back, now).players.map((one) => one.lives)).toEqual(
        lives === 1 ? [1, 1, 0, 0] : [2, 2, 1, 1],
      );
      expect(result(game(back, no, p(1), now + MIN), no, now + 2 * MIN)).toEqual([p(1), 'played']);
    }
  });

  it('there is no way back once somebody has played after it', () => {
    let cup = started(8);
    for (const who of [1, 2, 3, 4].map(p)) cup = game(cup, noOf(cup, who), who, at);
    // p01 is out, p04 is in the final without a game, and nobody has played there yet.
    cup = game(press(cup, p(1), at + MIN, { do: 'quit' }), 6, p(2), at + 2 * MIN);
    expect(duelIn(cup, 7)).toMatchObject({ a: p(4), b: p(2) });
    expect(refused(cup, 'host', at + 3 * MIN, put(1, p(1)))).toBe('fine');
    const said = hit(locked(cup, 7, at + 3 * MIN), 7, p(4), at + 4 * MIN, { do: 'say', won: 'a', way: 'cs' });
    expect(refused(said, 'host', at + 5 * MIN, put(1, p(1)))).toBe('cupLate');
    // The other one of that match has not given up, so there is nothing to let them back into.
    expect(refused(cup, 'host', at + 3 * MIN, put(6, p(2)))).toBe('cupThere');
  });

  it('leaves a match alone that others are playing, as long as it is still the same two', () => {
    // Two lives: p03 and p04 have lost the first round and are in the middle of their game below.
    let below = game(game(started(4, { lives: 2 }), 1, p(1), at), 2, p(2), at + MIN);
    below = press(locked(below, 3, at + 2 * MIN), p(1), at + 3 * MIN, { do: 'quit' });
    expect(duelIn(below, 3).step.name).toBe('play');
    const back = press(below, 'host', at + 4 * MIN, put(1, p(1)));
    expect(duelIn(back, 3)).toEqual(duelIn(below, 3));
    expect(duelIn(back, 4)).toMatchObject({ a: p(1), b: p(2), step: { name: 'pick' } });
    // One life: p01 did not come to the semi-final, so p04 is in the final, and it goes on whatever is said about p01.
    let cup = started(8);
    for (const who of [1, 2, 3, 4].map(p)) cup = game(cup, noOf(cup, who), who, at);
    cup = game(hit(cup, 5, p(4), at + MIN, { do: 'lock', champ: 'C50' }), 6, p(2), at + 2 * MIN);
    const final = locked(cup, 7, at + 31 * MIN);
    expect(duelIn(final, 7)).toMatchObject({ a: p(4), b: p(2), step: { name: 'play' } });
    const nobody = press(final, 'host', at + 32 * MIN, put(1, null));
    expect(duelIn(nobody, 7)).toEqual(duelIn(final, 7));
  });

  it('the buttons go when the day is over, and the page knows when to look again', () => {
    const { cup, at: last } = playAll(started(4), UNTIL, better);
    const end = last + DUEL_UNDO_MS + CUP_FIX_MS;
    expect(board([cup], 'host', last + MIN).next).toBe(end);
    expect(board([cup], 'host', end).next).toBeNull();
    // Nobody else has any.
    expect(board([cup], p(1), last + MIN).next).toBeNull();
  });

  it('with two lives the one who goes down is another one as well', () => {
    const cup = game(started(4, { lives: 2 }), 1, p(1), at);
    const two = game(cup, 2, p(2), at + MIN);
    const down = view(two, at + 2 * MIN).matches.find((one) => one.part === 'down');
    expect(down?.who).toEqual({ a: p(4), b: p(3) });
    const right = press(two, 'host', at + 3 * MIN, put(1, p(4)));
    expect(match(right, down?.no ?? 0, at + 3 * MIN).who).toEqual({ a: p(1), b: p(3) });
    expect(view(right, at + 3 * MIN).players[0]).toEqual({ who: p(1), lives: 1, out: null });
    // Played below: too late to change who was in it, though the match above has not been played.
    const played = game(two, down?.no ?? 0, p(3), at + 4 * MIN);
    expect(refused(played, 'host', at + 5 * MIN, put(1, p(4)))).toBe('cupLate');
  });

  it('nobody else can, and no host in their own match', () => {
    const cup = started(4);
    for (const who of [p(1), p(2), p(9)]) {
      expect(refused(cup, who, at, put(1, p(4)))).toBe('cupHost');
      expect(match(cup, 1, at, who).puts).toBe(false);
    }
    expect(refused(cup, p(1), at, put(1, p(1)), { host: true })).toBe('cupOwn');
    expect(refused(cup, p(1), at, put(2, p(3)), { host: true })).toBe('fine');
    expect(refused(cup, 'host', at, put(1, p(2)))).toBe('cupNobody');
    expect(refused(cup, 'host', at, put(3, p(1)))).toBe('cupNoMatch');
    expect(refused(cup, 'host', at, put(9, p(1)))).toBe('cupNoMatch');
    expect(refused(signedUp(4), 'host', T0 + MIN, put(1, p(1)))).toBe('cupNoMatch');
    expect(refused(game(cup, 1, p(1), at), 'host', at + MIN, put(1, p(1)))).toBe('cupThere');
    const nobody = press(cup, 'host', at, put(1, null));
    expect(refused(nobody, 'host', at + MIN, put(1, null))).toBe('cupThere');
    expect(refused(nobody, 'host', at + MIN, put(1, p(1)))).toBe('fine');
  });

  it('takes somebody out, before the start and after it', () => {
    const before = press(signedUp(4), 'host', T0 + MIN, { do: 'kick', who: p(2) });
    expect(list(before)).toEqual([1, 3, 4].map(p));
    const cup = press(started(4), 'host', at, { do: 'kick', who: p(2) });
    expect(result(cup, 2, at)).toEqual([p(3), 'left']);
    expect(refused(cup, 'host', at + MIN, { do: 'kick', who: p(2) })).toBe('cupGone');
    expect(refused(cup, 'host', at + MIN, { do: 'kick', who: p(9) })).toBe('cupNobody');
  });

  it('calls the whole thing off: what was won counts, what was going on does not', () => {
    const cup = locked(game(started(4), 1, p(1), at), 2, at + MIN);
    const off = press(cup, 'host', at + 2 * MIN, { do: 'stop' });
    expect(off.step).toEqual({ name: 'off', since: at + 2 * MIN, why: 'called', by: 'host' });
    expect(open(off)).toEqual([]);
    expect(later(off, at + 9 * DAY)).toEqual(off);
    const looked = board([off], p(1), at + 3 * MIN);
    expect(looked.ladder.map(({ who }) => who)).toEqual([p(1), p(4)]);
    expect(looked).toMatchObject({ cup: null, champions: [], canCup: true, open: [] });
    expect(looked.cups[off.id]?.matches.map(({ at: end }) => end === null)).toEqual([false, true, true]);
    expect(refused(off, 'host', at + 3 * MIN, put(2, p(2)))).toBe('cupOver');
  });
});

describe('nobody has to be there', () => {
  const lock: DuelAction = { do: 'lock', champ: 'C1' };

  it('a start nobody has seen is one for whoever looks first, with the full time', () => {
    const now = UNTIL + 5 * HOUR;
    for (const card of ['classic', 'mirror', 'roulette'] as const) {
      const cup = later(signedUp(4, { card }), now);
      expect(view(cup, now)).toMatchObject({ step: 'on', since: UNTIL });
      expect(view(cup, now).players.map(({ lives }) => lives)).toEqual([1, 1, 1, 1]);
      for (const duel of open(cup)) expect([duel.at, duel.step.since]).toEqual([now, now]);
      expect(open(cup)).toHaveLength(2);
    }
    const cup = later(signedUp(4), now);
    expect(board([cup], p(1), now).duels[duelIn(cup, 1).id]?.until).toBe(now + 30 * MIN);
    const half = hit(cup, 1, p(1), now + 29 * MIN, lock);
    expect(result(half, 1, now + 30 * MIN)).toEqual([p(1), 'late']);
    // Whoever has nobody opposite is through since the start: that is nothing they could miss.
    expect(match(later(signedUp(3), now), 1, now)).toMatchObject({ how: 'free', at: UNTIL });
  });

  it('a match the clock has opened begins when somebody hears of it, and the one before it ended on time', () => {
    let cup = started(4);
    for (const who of [1, 2].map(p)) cup = hit(cup, noOf(cup, who), who, UNTIL + MIN, lock);
    const now = UNTIL + 5 * HOUR;
    const seen = later(cup, now);
    for (const no of [1, 2])
      expect(match(seen, no, now)).toMatchObject({ how: 'late', at: UNTIL + 30 * MIN });
    expect(duelIn(seen, 3)).toMatchObject({ a: p(1), b: p(2), at: now, step: { name: 'pick', since: now } });
    expect(view(seen, now).players.map(({ lives }) => lives)).toEqual([1, 1, 0, 0]);
    expect(later(seen, now + DAY).step).toEqual({ name: 'done', since: now + 30 * MIN, won: null });
    // The five seconds after a result are the clock as well.
    const said = hit(locked(started(3), 2, UNTIL), 2, p(3), UNTIL, { do: 'say', won: 'a', way: 'cs' });
    expect(match(said, 2, now).at).toBe(UNTIL + DUEL_UNDO_MS);
    expect(duelIn(later(said, now), 3).step).toEqual({ name: 'pick', since: now });
  });

  it('a look that is a little late keeps the exact moment', () => {
    const half = hit(started(3), 2, p(2), UNTIL + MIN, lock);
    const end = UNTIL + 30 * MIN;
    for (const late of [0, 30_000, CUP_QUIET_MS - 1]) {
      expect(duelIn(later(signedUp(4), UNTIL + late), 1).step).toEqual({ name: 'pick', since: UNTIL });
      expect(duelIn(later(half, end + late), 3).step).toEqual({ name: 'pick', since: end });
    }
    const late = CUP_QUIET_MS + 1;
    expect(duelIn(later(signedUp(4), UNTIL + late), 1).step.since).toBe(UNTIL + late);
    expect(duelIn(later(half, end + late), 3).step.since).toBe(end + late);
  });

  it('once it is written down everybody reads the same, however often and however late they look', () => {
    for (const lives of LIVES)
      for (const card of ['mirror', 'roulette'] as const) {
        const now = UNTIL + 5 * HOUR;
        const first = later(signedUp(6, { lives, card, order: 'draw', games: 'long' }), now);
        expect(later(first, now)).toEqual(first);
        expect(later(first, now + 20 * MIN)).toEqual(first);
        let often = first;
        for (let at = now; at <= now + 2 * DAY; at += 7 * MIN) often = later(often, at);
        const once = later(first, now + 2 * DAY);
        // Every match of the first look ends for both of them in the same way at the same moment.
        const keys = Object.keys(first.duels);
        expect(keys.map((key) => once.duels[key])).toEqual(keys.map((key) => often.duels[key]));
        expect(keys.every((key) => once.duels[key]?.step.name === 'off')).toBe(true);
      }
  });

  it('whoever has left is out from the first moment, also when nobody looks for hours', () => {
    // p01 waits for the final and gives up. p03 does not come, so the clock sends p02 there.
    const left = press(started(3), p(1), UNTIL + MIN, { do: 'quit' });
    const cup = hit(left, 2, p(2), UNTIL + 2 * MIN, lock);
    const end = UNTIL + 30 * MIN;
    const seen = later(cup, end + 5 * HOUR);
    expect(match(seen, 3, end + 5 * HOUR)).toMatchObject({ how: 'left', won: 'b', at: end });
    expect(seen.step).toEqual({ name: 'done', since: end, won: p(2) });
  });

  it('somebody who has nobody left to play goes through all of it at once', () => {
    // Only p01 is awake in the first round, so there is no match after it, and nothing anybody has to hear of.
    const cup = hit(started(8), 1, p(1), UNTIL + MIN, lock);
    expect(later(cup, UNTIL + DAY).step).toEqual({ name: 'done', since: UNTIL + 30 * MIN, won: p(1) });
  });

  it('comes to an end by itself however rarely somebody looks, and the same one has the cup', () => {
    for (const lives of LIVES)
      for (const minutes of CUP_MINUTES) {
        // In four matches one of the two is there. After that nobody does anything any more.
        let cup = started(8, { lives, minutes });
        for (const who of [1, 2, 3, 4].map(p)) cup = hit(cup, noOf(cup, who), who, UNTIL + MIN, lock);
        const ends = [7 * MIN, 5 * HOUR, 9 * DAY].map((wait) => {
          let [seen, now, looks] = [cup, UNTIL + MIN, 0];
          while (!cupOver(seen) && looks < 5_000) {
            now += wait;
            looks += 1;
            seen = settleCup(seen, now);
          }
          return view(seen, now);
        });
        for (const { step, won, matches } of ends) {
          expect([step, won]).toEqual(['done', ends[0]?.won]);
          expect(matches.map(({ no, how, who }) => [no, how, who])).toEqual(
            ends[0]?.matches.map(({ no, how, who }) => [no, how, who]),
          );
        }
      }
  }, 30_000);

  it('looking writes nothing, and out of the table it is the same again', () => {
    // Everything in this file is frozen, so whoever wrote into it would have thrown by now. This is about the copies.
    const cup = game(started(6, { lives: 2, card: 'spin' }), 2, p(4), UNTIL + MIN);
    const copy = JSON.parse(JSON.stringify(cup));
    expect(copy).toEqual(cup);
    const turned = (thing: unknown): unknown =>
      Array.isArray(thing)
        ? thing.map(turned)
        : typeof thing === 'object' && thing !== null
          ? Object.fromEntries(
              Object.entries(thing)
                .reverse()
                .map(([key, part]) => [key, turned(part)]),
            )
          : thing;
    // The keys of a document come back in another order.
    for (const me of [p(1), 'host', null])
      expect(JSON.stringify(sorted(view(turned(copy) as Cup, UNTIL + HOUR, me)))).toBe(
        JSON.stringify(sorted(view(cup, UNTIL + HOUR, me))),
      );
    expect(later(cup, UNTIL + 2 * MIN)).toEqual(cup);
  });
});

/** The same thing with its keys in one order, so that two of them can be compared as text. */
function sorted(thing: unknown): unknown {
  if (Array.isArray(thing)) return thing.map(sorted);
  if (typeof thing !== 'object' || thing === null) return thing;
  return Object.fromEntries(
    Object.entries(thing)
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([key, part]) => [key, sorted(part)]),
  );
}

describe('what it counts for', () => {
  const at = UNTIL + MIN;

  it('the ladder, the titles and the rivals like any duel, and never the crown', () => {
    const king = fought(p(4), p(9), T0, { crown: true });
    const { cup, at: end } = playAll(started(4), UNTIL, (a, b) => (a > b ? a : b));
    const now = end + HOUR;
    const looked = board([cup], null, now, [king]);
    // p04 beat p01 and p03 (or p02) and stays the king of the crown duel, no more and no less.
    expect(looked.king).toMatchObject({ who: p(4), defenses: 0, dodges: 0 });
    expect(looked.crownDuel).toBeNull();
    expect(looked.ladder.reduce((sum, row) => sum + row.points - 1_200, 0)).toBe(0);
    expect(looked.people[p(4)]).toMatchObject({ won: 3, lost: 0, cups: 1, crowns: 1 });
    expect(looked.titles.blood).toMatchObject({ who: p(4), value: 3 });
    expect(looked.pairs).toHaveLength(4);
    expect(looked.news).toHaveLength(4);
    // A plain duel between the same two that day is the second win over them, worth half.
    const once = fought(p(4), p(1), end + 10 * MIN);
    expect(board([cup], null, now, [king, once]).duels[once.id]?.outcome?.part).toBe(0.5);
  });

  it('a walkover is no duel: late, given up before it began, put through by a host', () => {
    const cup = started(8);
    const late = hit(cup, 1, duelIn(cup, 1).a, at, { do: 'lock', champ: 'C1' });
    const left = hit(late, 2, duelIn(late, 2).a, at, { do: 'leave' });
    const by = press(left, 'host', at, { do: 'put', no: 3, won: duelIn(left, 3).a });
    const now = UNTIL + 31 * MIN;
    expect([1, 2, 3, 4].map((no) => match(by, no, now).how)).toEqual(['late', 'left', 'host', 'nobody']);
    const looked = board([by], null, now);
    expect(looked).toMatchObject({ ladder: [], pairs: [], news: [] });
    expect(Object.values(looked.people).every(({ won, lost }) => won + lost === 0)).toBe(true);
    expect(Object.values(looked.titles).every((title) => title === null)).toBe(true);
  });

  /** So many tournaments one after the other, a day apart. Whoever `winners` names wins each of them. */
  const history = (winners: (string | null)[]): Cup[] =>
    winners.map((won, i) => {
      const now = T0 + i * DAY;
      const cup = signedUp(3, {}, { id: cupId('the group', i + 1), no: i + 1, now, until: now + HOUR });
      const on = later(cup, now + HOUR);
      if (won === null) return press(on, 'host', now + HOUR + MIN, { do: 'stop' });
      return playAll(on, now + HOUR, (a, b) => ([a, b].includes(won) ? won : better(a, b))).cup;
    });

  it('whoever wins has the cup until somebody wins the next one, and it stays on their card', () => {
    const cups = history([p(1), p(2), null, p(1), p(3)]);
    const now = T0 + 6 * DAY;
    const looked = board(cups, p(1), now);
    expect(looked.champions.map(({ no, who, players }) => [no, who, players])).toEqual([
      [5, p(3), 3],
      [4, p(1), 3],
      [2, p(2), 3],
      [1, p(1), 3],
    ]);
    expect(people(4).map((who) => looked.people[who]?.cups)).toEqual([2, 1, 1, 0]);
    expect(looked).toMatchObject({ cup: cups[4]?.id, canCup: true });
    const moved = (cup: Cup | undefined) => {
      const final = cup && cupDuels(cup).at(-1);
      return looked.duels[final?.id ?? '']?.outcome?.moved.find((move) => move.what === 'cup');
    };
    expect(moved(cups[0])).toEqual({ what: 'cup', from: null, to: p(1), cup: cups[0]?.id, no: 1 });
    expect(moved(cups[1])).toEqual({ what: 'cup', from: p(1), to: p(2), cup: cups[1]?.id, no: 2 });
    // The third one was called off, so p02 still had it.
    expect(moved(cups[3])).toMatchObject({ from: p(2), to: p(1), no: 4 });
    for (const { outcome } of Object.values(looked.duels))
      expect(outcome?.headline.replace(/\{(W|L|WC|LC)\}/g, '') ?? '').not.toMatch(
        /[{}!—]|undefined|NaN|null/,
      );
  });

  it('a correction of the one before does not take the cup from whoever has won since', () => {
    const first = playAll(started(3), UNTIL, better).cup;
    const begins = UNTIL + 2 * HOUR;
    const sign = signedUp(3, {}, { id: cupId('the group', 2), no: 2, now: UNTIL + HOUR, until: begins });
    const second = playAll(later(sign, begins), begins, (a, b) => (a > b ? a : b)).cup;
    const now = begins + HOUR;
    const looked = board([press(first, 'host', now, { do: 'put', no: 3, won: p(2) }), second], null, now);
    expect(looked.champions.map(({ no, who }) => [no, who])).toEqual([
      [2, p(3)],
      [1, p(2)],
    ]);
    expect(looked.cup).toBe(second.id);
    const cup = { what: 'cup', from: p(2), to: p(3), cup: second.id, no: 2 };
    expect(looked.duels[duelIn(second, 3).id]?.outcome?.moved).toContainEqual(cup);
  });

  it('says who had the last word in the final: the two, a host, or nobody because it was not played', () => {
    const { cup, at: last } = playAll(started(4), UNTIL, better);
    const now = last + HOUR;
    const line = (one: Cup, no: number) => {
      const looked = board([one], null, now + DAY);
      expect(looked.news).toContain(duelIn(one, no).id);
      return looked.duels[duelIn(one, no).id]?.outcome?.headline;
    };
    expect(line(cup, 3)).not.toMatch(/host|before it began/);
    const right = press(cup, 'host', now, { do: 'put', no: 3, won: p(2) });
    expect(line(right, 3)).toBe('Rift Cup 1 goes to {W}. A host had the last word.');
    // p02 and p03 never came, so the semi-final of p01 was the last match there was.
    const alone = later(game(started(4), 1, p(1), at), now);
    expect(line(alone, 1)).toBe('{W} wins Rift Cup 1. The final was over before it began.');
  });

  it('shows the one that is on, else the one that was won last, and the brackets of the last five', () => {
    const cups = history([p(1), p(2), p(1), p(3), p(2), p(1), p(2), null]);
    const now = T0 + 9 * DAY;
    const quiet = board(cups, p(1), now);
    expect(quiet.cup).toBe(cups[6]?.id);
    expect(quiet.cups[cups[0]?.id ?? '']).toBeUndefined();
    expect(Object.keys(quiet.cups)).toEqual(expect.arrayContaining(cups.slice(3).map(({ id }) => id)));
    const next = signedUp(3, {}, { id: 'next', no: 9, now, until: now + HOUR });
    const looked = board([...cups, next], p(1), now + MIN);
    expect(looked).toMatchObject({ cup: 'next', canCup: false, next: now + HOUR });
    expect(Object.keys(looked.cups)).toEqual(
      expect.arrayContaining([...cups.slice(3), next].map(({ id }) => id)),
    );
    expect(board([...cups, next], null, now + MIN).canCup).toBe(false);
    // The matches of the one that is on have their pages, those of the old ones only what the bracket says.
    const on = board([...cups, next], null, now + HOUR);
    expect(on.duels[on.cups.next?.matches.find((one) => one.duel)?.duel ?? '']).toBeDefined();
  });

  it('there is none before the first one', () => {
    for (const cups of [[], undefined])
      expect(
        duelBoard({
          ...{ duels: [], now: T0, viewer: { me: p(1), host: false }, dayOf },
          ...{ k: 32, champs: CHAMPS, members, ...(cups ? { cups } : {}) },
        }),
      ).toMatchObject({ cup: null, cups: {}, champions: [], canCup: true });
    expect(board([], null, T0).canCup).toBe(false);
  });

  it('a match of it asks for no revenge, and is in nobody’s way who wants to fight outside of it', () => {
    const cup = game(started(4), 1, p(1), at);
    const looked = board([cup], p(4), at + MIN);
    expect(looked.duels[duelIn(cup, 1).id]).toMatchObject({ does: [], revengeUntil: null, won: 'a' });
    // The same two have an ordinary duel open to anybody: the match does not keep them from it.
    const call = callOut({
      ...{ id: 'call', a: p(2), b: null, card: 'classic', crown: false, king: null, now: at },
    });
    if (!call.ok) throw new Error(call.why);
    expect(board([cup], p(3), at + MIN, [call.duel]).duels.call?.does).toEqual(['accept']);
  });
});

describe('what a visitor sees of it', () => {
  const at = UNTIL + MIN;

  it('never the dice, never what the other one has locked or was dealt', () => {
    for (const card of ['classic', 'choice', 'roulette'] as const) {
      const cup = started(4, { card });
      const duel = duelIn(cup, 1);
      const mine = duel.rounds[0]?.offer?.a[0] ?? 'C51';
      const half = hit(cup, 1, duel.a, at, { do: 'lock', champ: mine });
      const hidden = [mine, ...(duel.rounds[0]?.offer?.a ?? [])];
      for (const me of [duel.b, p(9), 'host', null]) {
        const text = JSON.stringify(board([half], me, at + 1));
        for (const champ of hidden) expect(text).not.toContain(`"${champ}"`);
        expect(text).not.toContain(String(half.dice));
        expect(text).not.toMatch(/"dice"|"owns"|"played"/);
      }
      expect(board([half], duel.a, at + 1).duels[duel.id]?.mine).toBe(mine);
    }
  });

  it('which match is theirs, and which buttons they have', () => {
    const cup = game(started(8), noOf(started(8), p(1)), p(1), at);
    expect(view(cup, at + MIN, p(1)).mine).toBe(5);
    expect(view(cup, at + MIN, p(2)).mine).toBe(noOf(cup, p(2)));
    expect(view(cup, at + MIN, p(8))).toMatchObject({ mine: null, does: [] });
    expect(view(cup, at + MIN, null)).toMatchObject({ mine: null, does: [] });
    expect(match(cup, 5, at + MIN)).toMatchObject({ who: { a: p(1), b: null }, duel: null, at: null });
  });
});

describe('what Discord hears', () => {
  it('that it is open, that it has started, every match once, and who has won it', () => {
    let cup = signedUp(3);
    const heard: string[] = [];
    const hear = (now: number) => {
      cup = later(cup, now);
      const tells = cupTells(cup);
      heard.push(...tells);
      cup = toldCup(cup, tells);
      expect(cupTells(cup)).toEqual([]);
    };
    hear(T0 + MIN);
    hear(UNTIL);
    cup = game(cup, noOf(cup, p(2)), p(2), UNTIL + MIN);
    hear(UNTIL + 2 * MIN);
    cup = game(cup, 3, p(2), UNTIL + 3 * MIN);
    hear(UNTIL + 4 * MIN);
    hear(UNTIL + 5 * DAY);
    expect(heard).toEqual(['open', 'on', 'm2', 'm3', 'done']);
  });

  it('again what a host has changed: who plays the final, and who has the cup', () => {
    const at = UNTIL + MIN;
    const put = (no: number, won: string): CupAction => ({ do: 'put', no, won });
    const heard = (cup: Cup) => toldCup(cup, cupTells(cup));
    const semis = heard(game(game(started(4), 1, p(1), at), 2, p(2), at + MIN));
    const other = press(semis, 'host', at + 2 * MIN, put(1, p(4)));
    expect(cupTells(other)).toEqual(['m3']);
    const over = game(heard(other), 3, p(4), at + 3 * MIN);
    expect(cupTells(over)).toEqual(['done']);
    expect(cupTells(press(heard(over), 'host', at + 9 * MIN, put(3, p(2))))).toEqual(['done']);
    // p01 gives up the final by mistake and is let back in: the same two, and p02 thought they had won.
    const quit = press(semis, p(1), at + 2 * MIN, { do: 'quit' });
    expect(cupTells(quit)).toEqual(['done']);
    const back = press(heard(quit), 'host', at + 3 * MIN, put(1, p(1)));
    expect(cupTells(back)).toEqual(['m3']);
    expect(cupTells(game(heard(back), 3, p(1), at + 4 * MIN))).toEqual(['done']);
    // Nobody comes to the final, and Discord hears that it is over. Then it goes on again, and somebody wins it.
    const nobody = heard(later(semis, at + HOUR));
    expect(nobody.step).toMatchObject({ name: 'done', won: null });
    const again = press(nobody, 'host', at + HOUR, put(1, p(4)));
    expect(cupTells(again)).toEqual(['m3']);
    expect(cupTells(game(heard(again), 3, p(2), at + HOUR + MIN))).toEqual(['done']);
  });

  it('that it is off, when it has heard that it was open', () => {
    const cup = toldCup(signedUp(3), ['open']);
    expect(cupTells(press(cup, p(1), T0 + MIN, { do: 'stop' }))).toEqual(['off']);
    expect(cupTells(press(signedUp(3), p(1), T0 + MIN, { do: 'stop' }))).toEqual([]);
  });
});

describe('the number and the id', () => {
  it('one that never started leaves its number to the next one', () => {
    const cup = (no: number, rules: Partial<Cup> = {}): Cup => ({
      ...opened({}, { id: `c${no}`, no }),
      ...rules,
    });
    const never = cup(2, { step: { name: 'off', since: T0, why: 'few', by: null } });
    const stopped = press(started(3), 'host', UNTIL + MIN, { do: 'stop' });
    const over = playAll(started(3), UNTIL, better).cup;
    expect(cupNumber([])).toBe(1);
    expect(cupNumber([over])).toBe(2);
    expect(cupNumber([over, never])).toBe(2);
    // This one had begun: people have played in it, and it keeps its number.
    expect(cupNumber([over, stopped])).toBe(3);
    expect(cupNumber([over, never, opened()])).toBe(3);
  });

  it('the id is the same for the same number of the same group, and looks like every other one', () => {
    const groups = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
    const each = groups.flatMap((group) => Array.from({ length: 200 }, (_, i) => cupId(group, i + 1)));
    expect(new Set(each).size).toBe(400);
    expect(cupId(groups[0] ?? '', 3)).toBe(each[2]);
    for (const id of each)
      expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    // Every match has its own as well, also when a host changes who plays it.
    const cup = game(game(started(4), 1, p(1), UNTIL + MIN), 2, p(2), UNTIL + MIN);
    const right = press(cup, 'host', UNTIL + 2 * MIN, { do: 'put', no: 1, won: p(4) });
    const all = new Set([...cupDuels(cup), ...cupDuels(right)].map(({ id }) => id));
    expect(all.size).toBe(4);
    for (const id of all) expect(id).not.toBe(cup.id);
  });
});
