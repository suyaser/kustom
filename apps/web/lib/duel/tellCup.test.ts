import {
  actCup,
  actCupDuel,
  type Cup,
  type CupAction,
  type CupRules,
  type CupTell,
  cupTells,
  type Duel,
  type DuelAction,
  openCup,
  settleCup,
  toldCup,
} from '@customs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDetached } from '../afterResponse';
import { ACCENT_COLOR } from '../discord/embeds';
import { embedLength } from '../discord/limits';
import { resetWebhookWarning } from '../discord/webhook';
import { DUEL_GROUP, DUELLISTS, duelTable, HOUR, MINUTE, T0 } from '../testing/duelKit';
import { duelTables } from '../testing/duelTables';
import { recordingClient } from '../testing/recordingClient';
import { memoryDuelStore } from './memoryStore';
import type { DuelStore } from './store';
import type { Told } from './tell';
import { type CupWords, cupPost, isOpeningTold, tellCups } from './tellCup';

const SITE = 'https://kustom.example';
const HOOK = 'https://discord.test/api/webhooks/1/secret-token';
const SECOND = 1_000;

/** Eight people, by the letter they begin with. The best of the list is Ann. */
const EIGHT = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'];
const idOf = (who: string): string => `1000000000000000${(100 + EIGHT.indexOf(who)).toString()}`;
const ping = (...people: string[]): string => people.map((who) => `<@${idOf(who)}>`).join(' ');

/* ------------------------------------------------------------------------------------------- a tournament by hand */

const RULES: CupRules = { lives: 1, card: 'classic', games: 'normal', order: 'hand', minutes: 30 };
const CHAMPS = Array.from({ length: 40 }, (_, n) => `C${n}`);
const START = T0 + 2 * HOUR;
const ID = '00000000-0000-4000-8000-0000000000c0';
/** The tournament of now, and the page of this one. */
const CUP_FRONT = `${SITE}/g/customs#duel/cup`;
const CUP_PAGE = `${CUP_FRONT}/${ID}`;

const done = <T>(answer: ({ ok: true } & T) | { ok: false; why: string }): T => {
  if (!answer.ok) throw new Error(answer.why);
  return answer;
};
const act = (cup: Cup, who: string, action: CupAction, now: number): Cup =>
  done(actCup(cup, action, { who, host: who === 'host', now, owns: [], points: () => ({}) })).cup;

/** The first one has opened it, and all of them are in, in this order. */
function opened(people: readonly string[], rules: Partial<CupRules> = {}, until = START): Cup {
  const [by = 'ann', ...others] = people;
  const all = { ...RULES, ...rules };
  const opening = { id: ID, no: 3, by, now: T0, until, rules: all, dice: 7, champs: CHAMPS, k: 32, owns: [] };
  return others.reduce((cup, who) => act(cup, who, { do: 'join' }, T0 + MINUTE), done(openCup(opening)).cup);
}
const started = (people: readonly string[], rules: Partial<CupRules> = {}): Cup =>
  settleCup(opened(people, rules), START);
/** Everything the channel has not heard is heard. */
const heard = (cup: Cup): Cup => toldCup(cup, cupTells(cup));

/** The match these two are in. */
const matchOf = (cup: Cup, x: string, y: string): Duel => {
  const duel = Object.values(cup.duels).findLast(({ a, b }) => [a, b].sort().join() === [x, y].sort().join());
  if (duel === undefined) throw new Error(`${x} does not meet ${y}`);
  return duel;
};
const press = (cup: Cup, id: string, who: string, action: DuelAction, now: number): Cup =>
  done(actCupDuel(cup, id, action, { who, host: who === 'host', now, k: 32 })).cup;
/** One game of it: `loser` says so, and five seconds later it counts. */
function game(cup: Cup, winner: string, loser: string, at: number): Cup {
  const { id, a, step } = matchOf(cup, winner, loser);
  let now = cup;
  if (step.name === 'pick') {
    now = press(now, id, winner, { do: 'lock', champ: `C${2 * ((at / MINUTE) % 20)}` }, at);
    now = press(now, id, loser, { do: 'lock', champ: `C${2 * ((at / MINUTE) % 20) + 1}` }, at);
  }
  now = press(now, id, loser, { do: 'say', won: a === winner ? 'a' : 'b', way: 'blood' }, at);
  return settleCup(now, at + 5 * SECOND);
}

const PEOPLE = Object.fromEntries(
  EIGHT.map((who): [string, Told] => [
    who,
    { name: who.replace(/^./, (letter) => letter.toUpperCase()), discordId: idOf(who) },
  ]),
);
const wordsAt = (now: number, more: Partial<CupWords> = {}): CupWords => ({
  group: { slug: 'customs', name: 'Customs' },
  origin: SITE,
  now,
  people: PEOPLE,
  ...more,
});
/** What the channel hears of it right now. */
function said(
  cup: Cup,
  now: number,
  more: Partial<CupWords> = {},
  tells: readonly CupTell[] = cupTells(cup),
) {
  const post = cupPost(cup, tells, wordsAt(now, more));
  const [embed] = post?.embeds ?? [];
  return {
    post,
    title: embed?.title,
    url: embed?.url,
    lines: embed?.description?.split('\n'),
    content: post?.content,
    users: post?.allowed_mentions.users,
  };
}
/** Discord's own tag for a moment. */
const at = (ms: number, style = 't'): string => `<t:${Math.floor(ms / SECOND)}:${style}>`;
const LOCK = (until: number) => `Lock a champion by ${at(until)}, or the other one goes through.`;

describe('it is open', () => {
  it('says who opened it, how it is played and when it starts, leads there and pings nobody', () => {
    expect(said(opened(['ann', 'bob']), T0).post).toEqual({
      username: 'Kustom',
      avatar_url: `${SITE}/og/kustom/avatar?v=2`,
      allowed_mentions: { parse: [] },
      embeds: [
        {
          color: ACCENT_COLOR,
          author: { name: 'Customs', url: `${SITE}/g/customs` },
          title: 'Ann opens Rift Cup 3',
          url: CUP_FRONT,
          description: [
            'One life: lose and you are out. When your match is up, you have 30 minutes to lock a champion.',
            'Classic. Play what you want.',
            `It starts ${at(START, 'R')}, at ${at(START)}, or earlier. Sign up with one tap.`,
          ].join('\n'),
        },
      ],
    });
  });

  it('with two lives, slowly, a new card for every match, and next week', () => {
    const until = T0 + 6 * 24 * HOUR;
    const cup = opened(['ann'], { lives: 2, card: 'spin', minutes: 2_880 }, until);
    expect(said(cup, T0).lines).toEqual([
      'Two lives, with a lower bracket: lose twice and you are out. When your match is up, you have 48 hours to lock a champion.',
      'Spin. The site draws a card for every match.',
      `It starts ${at(until, 'R')}, on ${at(until, 'f')}, or earlier. Sign up with one tap.`,
    ]);
  });

  it('promises nobody a champion to lock in a Mirror', () => {
    const [first] = said(opened(['ann'], { card: 'mirror' }), T0).lines ?? [];
    expect(first).toBe('One life: lose and you are out. When your match is up, you have 2 hours to play it.');
    const [slow] = said(opened(['ann'], { card: 'mirror', minutes: 1_440 }), T0).lines ?? [];
    expect(slow).toContain('24 hours to play it.');
  });
});

describe('it has changed before the start', () => {
  const T1 = T0 + 5 * MINUTE;
  const edited = (cup: Cup, change: Partial<CupRules>, until = cup.until): Cup =>
    act(cup, 'ann', { do: 'edit', until, rules: { ...cup.rules, ...change } }, T1);

  it('says that it has, how it is played and when it starts now, leads there and pings nobody', () => {
    const until = START + HOUR;
    const rules = { lives: 2, card: 'spin', minutes: 60 } as const;
    const cup = edited(heard(opened(['ann', 'bob'])), rules, until);
    expect(cupTells(cup)).toEqual(['e1']);
    const { post, lines } = said(cup, T1);
    expect(post).toEqual({
      username: 'Kustom',
      avatar_url: `${SITE}/og/kustom/avatar?v=2`,
      allowed_mentions: { parse: [] },
      embeds: [
        {
          color: ACCENT_COLOR,
          author: { name: 'Customs', url: `${SITE}/g/customs` },
          title: 'Rift Cup 3 has changed',
          url: CUP_FRONT,
          description: [
            'Two lives, with a lower bracket: lose twice and you are out. When your match is up, you have 60 minutes to lock a champion.',
            'Spin. The site draws a card for every match.',
            `It starts ${at(until, 'R')}, at ${at(until)}, or earlier. Sign up with one tap.`,
          ].join('\n'),
        },
      ],
    });
    // Nobody can tell from the lines that it was ever different.
    expect(lines).toEqual(said(opened(['ann', 'bob'], rules, until), T1).lines);
  });

  it('has the day as well when it was put off to next week', () => {
    const until = T0 + 6 * 24 * HOUR;
    const { title, lines } = said(edited(heard(opened(['ann'])), {}, until), T1);
    expect(title).toBe('Rift Cup 3 has changed');
    expect(lines?.at(-1)).toBe(
      `It starts ${at(until, 'R')}, on ${at(until, 'f')}, or earlier. Sign up with one tap.`,
    );
  });

  it('is an opening when that was not told yet, and no news once it has started or is off', () => {
    const { title, lines } = said(edited(opened(['ann']), { lives: 2 }), T1);
    expect(title).toBe('Ann opens Rift Cup 3');
    expect(lines?.[0]).toContain('Two lives, with a lower bracket: lose twice and you are out.');
    const cup = edited(heard(opened(['ann', 'bob', 'cat'])), { lives: 2 });
    expect(said(settleCup(cup, START), START).title).toBe('Rift Cup 3 has started. 3 players.');
    expect(said(act(cup, 'ann', { do: 'stop' }, T1), T1).title).toBe('Rift Cup 3 is off');
  });
});

describe('it has started', () => {
  it('has the first round, one line each, and calls everybody whose match is up', () => {
    const cup = started(EIGHT);
    expect(cupTells(cup)).toEqual(['on', 'm1', 'm2', 'm3', 'm4']);
    const { title, url, lines, content, users } = said(cup, START);
    expect(title).toBe('Rift Cup 3 has started. 8 players.');
    expect(url).toBe(CUP_PAGE);
    // The first of the list meets the last.
    expect(lines).toEqual([
      'Ann against Hal',
      'Dan against Eve',
      'Bob against Gus',
      'Cat against Fay',
      LOCK(START + 30 * MINUTE),
    ]);
    const all = ['ann', 'hal', 'dan', 'eve', 'bob', 'gus', 'cat', 'fay'];
    expect(content).toBe(`${ping(...all)}, your match is up. You have 30 minutes to lock a champion.`);
    expect(users).toEqual(all.map(idOf));
  });

  it('says who goes through without a game, and does not call them', () => {
    const { title, lines, content } = said(started(['ann', 'bob', 'cat', 'dan', 'eve']), START);
    expect(title).toBe('Rift Cup 3 has started. 5 players.');
    // Bob and Cat have nobody in the first round either, but they have each other in the next.
    expect(lines).toEqual([
      'Quarter-final: Dan against Eve',
      'Semi-final: Bob against Cat',
      'Ann goes through without a game.',
      LOCK(START + 30 * MINUTE),
    ]);
    expect(content).toBe(
      `${ping('dan', 'eve', 'bob', 'cat')}, your match is up. You have 30 minutes to lock a champion.`,
    );
    const six = said(started(['ann', 'bob', 'cat', 'dan', 'eve', 'fay']), START).lines;
    expect(six).toContain('Ann and Bob go through without a game.');
    expect(said(started(['ann', 'bob', 'cat']), START).lines).toEqual([
      'Bob against Cat',
      'Ann goes through without a game.',
      LOCK(START + 30 * MINUTE),
    ]);
  });

  it('has the card of every match when the site draws them, and tells the ones of a Mirror something else', () => {
    // The dice are in the tournament, so these are always the same four.
    const { lines, content, users } = said(started(EIGHT, { card: 'spin' }), START);
    const cards = lines?.slice(0, 4).map((line) => /\((.+)\)$/.exec(line)?.[1]);
    expect(cards).toHaveLength(4);
    const mirrors = cards?.filter((card) => card === 'Mirror').length ?? 0;
    expect(mirrors).toBeGreaterThan(0);
    expect(mirrors).toBeLessThan(4);
    expect(lines?.slice(4)).toEqual([
      LOCK(START + 30 * MINUTE),
      `In a Mirror there is nothing to lock. Play it by ${at(START + 2 * HOUR)} and say who won.`,
    ]);
    const calls = content?.split('\n') ?? [];
    expect(calls).toHaveLength(2);
    expect(calls.map((line) => line.replace(/^(<@\d+> ?)+/, '')).sort()).toEqual([
      ', your match is up. The site has picked for you. You have 2 hours to play it.',
      ', your match is up. You have 30 minutes to lock a champion.',
    ]);
    expect(users?.toSorted()).toEqual(EIGHT.map(idOf));
  });

  it('calls nobody who has locked already, and says how much time is left when it comes late', () => {
    const cup = started(['ann', 'bob', 'cat', 'dan']);
    const { id } = matchOf(cup, 'ann', 'dan');
    const locked = press(cup, id, 'ann', { do: 'lock', champ: 'C1' }, START + 10 * MINUTE);
    const { lines, content, users } = said(locked, START + 10 * MINUTE);
    expect(lines?.slice(0, 2)).toEqual(['Ann against Dan', 'Bob against Cat']);
    expect(content).toBe(
      `${ping('dan', 'bob', 'cat')}, your match is up. You have 20 minutes to lock a champion.`,
    );
    expect(users).toEqual(['dan', 'bob', 'cat'].map(idOf));
  });

  it('fits into one message with everybody Discord and the tournament can take', () => {
    const many = Array.from({ length: 32 }, (_, n) => `p${n}`);
    const people = Object.fromEntries(
      many.map((who, n) => [who, { name: `*_~${'['.repeat(40)}`, discordId: `${10n ** 19n + BigInt(n)}` }]),
    );
    for (const lives of [1, 2] as const) {
      const { post, users, content, lines } = said(started(many, { lives, card: 'spin' }), START, { people });
      expect(new Set(users).size).toBe(32);
      expect(users?.length).toBeLessThanOrEqual(100);
      expect(content?.length).toBeLessThanOrEqual(2_000);
      expect(post?.embeds.map(embedLength).every((length) => length <= 6_000)).toBe(true);
      expect(lines?.filter((line) => line.includes(' against '))).toHaveLength(16);
    }
  });
});

describe('a match is up', () => {
  const four = ['ann', 'bob', 'cat', 'dan'];
  const T1 = START + 20 * MINUTE;

  it('says which one, how long they have and where, and calls the two', () => {
    let cup = heard(started(EIGHT));
    cup = heard(game(cup, 'ann', 'hal', START + MINUTE));
    cup = game(cup, 'eve', 'dan', T1);
    const up = T1 + 5 * SECOND;
    expect(cupTells(cup)).toEqual(['m5']);
    const { title, url, lines, content, users } = said(cup, up);
    expect(title).toBe('Semi-final: Ann against Eve');
    expect(url).toBe(`${SITE}/g/customs#duel/${matchOf(cup, 'ann', 'eve').id}`);
    expect(lines).toEqual(['Rift Cup 3.', 'Classic. Play what you want.', LOCK(up + 30 * MINUTE)]);
    expect(content).toBe(`${ping('ann', 'eve')}, your match is up. You have 30 minutes to lock a champion.`);
    expect(users).toEqual([idOf('ann'), idOf('eve')]);
  });

  it('several in the same moment are one message', () => {
    let cup = heard(started(EIGHT));
    for (const [winner, loser] of [
      ['ann', 'hal'],
      ['dan', 'eve'],
      ['bob', 'gus'],
      ['cat', 'fay'],
    ] as const) {
      cup = game(cup, winner, loser, T1);
    }
    expect(cupTells(cup)).toEqual(['m5', 'm6']);
    const { title, url, lines, users } = said(cup, T1 + 5 * SECOND);
    expect(title).toBe('Rift Cup 3: 2 matches are up');
    expect(url).toBe(CUP_PAGE);
    expect(lines).toEqual([
      'Semi-final: Ann against Dan',
      'Semi-final: Bob against Cat',
      LOCK(T1 + 5 * SECOND + 30 * MINUTE),
    ]);
    expect(users).toEqual(['ann', 'dan', 'bob', 'cat'].map(idOf));
  });

  it('the final, over how many games, and who is ahead when everybody had two lives', () => {
    let one = heard(started(four));
    one = game(game(one, 'ann', 'dan', T1), 'bob', 'cat', T1);
    expect(said(one, T1 + 5 * SECOND)).toMatchObject({
      title: 'Final: Ann against Bob',
      lines: ['Rift Cup 3, best of three.', 'Classic. Play what you want.', expect.any(String)],
    });
    let two = heard(started(four, { lives: 2, games: 'long' }));
    const steps = [
      ['ann', 'dan'],
      ['bob', 'cat'],
      ['ann', 'bob'],
      ['cat', 'dan'],
      ['bob', 'cat'],
    ] as const;
    const titles: (string | undefined)[] = [];
    let now = T1;
    for (const [winner, loser] of steps) {
      two = game(game(two, winner, loser, now), winner, loser, now + MINUTE);
      now += 5 * MINUTE;
      const { title } = said(two, now);
      if (cupTells(two).length > 0) titles.push(title);
      two = heard(two);
    }
    expect(titles).toEqual([
      'Rift Cup 3: 2 matches are up',
      'Lower final: Cat against Bob',
      'Final: Ann against Bob',
    ]);
    const final = toldCup({ ...two, told: [] }, ['on']);
    expect(said(final, now).lines?.[0]).toBe('Rift Cup 3, best of five. Ann is one game up from the start.');
  });

  it('a Mirror has nothing to lock', () => {
    let cup = heard(started(four, { card: 'mirror', games: 'short' }));
    cup = game(game(cup, 'ann', 'dan', T1), 'bob', 'cat', T1);
    const { lines, content } = said(cup, T1 + 5 * SECOND);
    expect(lines).toEqual([
      'Rift Cup 3.',
      'Mirror. Both play the same champion. The site draws it.',
      `In a Mirror there is nothing to lock. Play it by ${at(T1 + 5 * SECOND + 2 * HOUR)} and say who won.`,
    ]);
    expect(content).toBe(
      `${ping('ann', 'bob')}, your match is up. The site has picked for you. You have 2 hours to play it.`,
    );
  });

  it('is news again when a host has put somebody else into it', () => {
    let cup = heard(started(four));
    cup = heard(game(game(cup, 'ann', 'dan', T1), 'bob', 'cat', T1));
    cup = act(cup, 'host', { do: 'put', no: 1, won: 'dan' }, T1 + MINUTE);
    expect(cupTells(cup)).toEqual(['m3']);
    const { title, url, lines, users } = said(cup, T1 + MINUTE);
    expect(title).toBe('Final: Dan against Bob');
    expect(url).toBe(`${SITE}/g/customs#duel/${matchOf(cup, 'dan', 'bob').id}`);
    expect(lines?.at(-1)).toBe(LOCK(T1 + 31 * MINUTE));
    expect(users).toEqual([idOf('dan'), idOf('bob')]);
    expect(cupTells(heard(cup))).toEqual([]);
  });

  it('when only one of the two can be pinged the message is still the same, and with nobody there is no call', () => {
    let cup = heard(started(four));
    cup = game(game(cup, 'ann', 'dan', T1), 'bob', 'cat', T1);
    const without = (...names: string[]) => ({
      people: Object.fromEntries(
        Object.entries(PEOPLE).map(([who, one]) => [
          who,
          names.includes(who) ? { ...one, discordId: null } : one,
        ]),
      ),
    });
    const one = said(cup, T1, without('ann'));
    expect(one.title).toBe('Final: Ann against Bob');
    expect(one.content).toMatch(new RegExp(`^<@${idOf('bob')}>, your match is up\\.`));
    expect(one.users).toEqual([idOf('bob')]);
    const none = said(cup, T1, without('ann', 'bob')).post;
    expect(none).not.toHaveProperty('content');
    expect(none?.allowed_mentions).toEqual({ parse: [] });
  });
});

describe('it is over', () => {
  const three = ['ann', 'bob', 'cat'];
  /** Bob has won the semi-final, and Ann waits for him. */
  const inFinal = (rules: Partial<CupRules> = {}): Cup =>
    heard(game(started(three, rules), 'bob', 'cat', START + MINUTE));
  const T2 = START + 10 * MINUTE;

  it('says who has won it, against whom, how clearly, and pings nobody', () => {
    let cup = game(inFinal(), 'bob', 'ann', T2);
    expect(cupTells(cup)).toEqual([]);
    cup = game(cup, 'ann', 'bob', T2 + MINUTE);
    cup = game(cup, 'bob', 'ann', T2 + 2 * MINUTE);
    expect(cupTells(cup)).toEqual(['done']);
    const { post, title, url, lines } = said(cup, T2 + 3 * MINUTE);
    expect(title).toBe('Bob wins Rift Cup 3');
    expect(url).toBe(CUP_PAGE);
    expect(lines).toEqual(['They beat Ann 2:1 in the final. 3 people played.']);
    expect(post).not.toHaveProperty('content');
    expect(post?.allowed_mentions).toEqual({ parse: [] });
  });

  it('a final of one game has no score', () => {
    const cup = game(inFinal({ games: 'short' }), 'ann', 'bob', T2);
    expect(said(cup, T2 + MINUTE).lines).toEqual(['They beat Bob in the final. 3 people played.']);
  });

  it('says it when the final was not played to the end', () => {
    const cup = inFinal();
    const { id } = matchOf(cup, 'ann', 'bob');
    const lineOf = (over: Cup, now: number) => [said(over, now).title, ...(said(over, now).lines ?? [])];

    const lock = press(cup, id, 'ann', { do: 'lock', champ: 'C1' }, T2);
    expect(lineOf(settleCup(lock, START + 2 * HOUR), START + 2 * HOUR)).toEqual([
      'Ann wins Rift Cup 3',
      'Bob did not lock in time for the final. 3 people played.',
    ]);
    expect(lineOf(press(cup, id, 'ann', { do: 'leave' }, T2), T2)).toEqual([
      'Bob wins Rift Cup 3',
      'Ann gave up the final. 3 people played.',
    ]);
    expect(lineOf(act(cup, 'host', { do: 'put', no: 3, won: 'bob' }, T2), T2)).toEqual([
      'Bob wins Rift Cup 3',
      'A host decided the final against Ann. 3 people played.',
    ]);
    // Ahead by a game, and then gone.
    const ahead = game(cup, 'ann', 'bob', T2);
    expect(lineOf(press(ahead, id, 'ann', { do: 'leave' }, T2 + MINUTE), T2 + MINUTE)).toEqual([
      'Bob wins Rift Cup 3',
      'They beat Ann in the final. 3 people played.',
    ]);
  });

  it('is news again when a host has given it to somebody else, or to nobody', () => {
    const cup = heard(game(inFinal({ games: 'short' }), 'ann', 'bob', T2));
    expect(cupTells(cup)).toEqual([]);
    const given = (won: string | null) => act(cup, 'host', { do: 'put', no: 3, won }, T2 + MINUTE);
    expect(cupTells(given('bob'))).toEqual(['done']);
    expect(said(given('bob'), T2 + MINUTE)).toMatchObject({
      title: 'Bob wins Rift Cup 3',
      lines: ['A host decided the final against Ann. 3 people played.'],
    });
    expect(said(given(null), T2 + MINUTE)).toMatchObject({
      title: 'Nobody wins Rift Cup 3',
      lines: ['Nobody was left at the end.'],
    });
  });

  it('is one plain sentence when nobody is left', () => {
    const nobody = settleCup(started(three), START + 5 * HOUR);
    // Bob and Cat have both let the time run out, so Ann has nobody to meet.
    expect(said(nobody, START + 5 * HOUR)).toMatchObject({
      title: 'Ann wins Rift Cup 3',
      lines: ['Nobody was left to meet them in the final. 3 people played.'],
    });
    const four = settleCup(started(['ann', 'bob', 'cat', 'dan']), START + 5 * HOUR);
    const { post, title, lines } = said(four, START + 5 * HOUR);
    expect([title, lines]).toEqual(['Nobody wins Rift Cup 3', ['Nobody was left at the end.']]);
    expect(post?.allowed_mentions).toEqual({ parse: [] });
  });

  it('is called off, or too few people came', () => {
    const open = heard(opened(['ann', 'bob']));
    expect(said(settleCup(open, START), START)).toMatchObject({
      title: 'Rift Cup 3 is off',
      url: CUP_FRONT,
      lines: ['Only 2 people signed up. It takes 3.'],
      content: undefined,
      users: undefined,
    });
    const alone = act(open, 'bob', { do: 'quit' }, T0 + HOUR);
    expect(said(settleCup(alone, START), START).lines).toEqual(['Only 1 person signed up. It takes 3.']);
    const empty = act(alone, 'ann', { do: 'quit' }, T0 + HOUR);
    expect(said(settleCup(empty, START), START).lines).toEqual(['Nobody signed up.']);
    expect(said(act(open, 'ann', { do: 'stop' }, T0 + HOUR), T0 + HOUR)).toMatchObject({
      title: 'Rift Cup 3 is off',
      lines: ['Ann called it off.'],
    });
  });
});

describe('names and links', () => {
  it('takes no name for a ping, a link or bold letters', () => {
    const people = {
      ...PEOPLE,
      ann: { name: '@everyone <@&123> *A*', discordId: null },
      dan: { name: '[Dan](https://x.example)', discordId: null },
    };
    const { post, lines } = said(started(['ann', 'bob', 'cat', 'dan']), START, { people });
    expect(lines?.[0]).toBe('@everyone \\<@&123\\> \\*A\\* against \\[Dan\\]\\(https://x.example\\)');
    // Names stand in the embed alone, where nothing pings, and the only ones to ping are named one by one.
    expect(post?.content).toBe(
      `${ping('bob', 'cat')}, your match is up. You have 30 minutes to lock a champion.`,
    );
    expect(post?.allowed_mentions).toEqual({ parse: [], users: [idOf('bob'), idOf('cat')] });
    expect(said(opened(['ann']), T0, { people }).title).toBe(
      '@everyone \\<@&123\\> \\*A\\* opens Rift Cup 3',
    );
  });

  it('knows somebody without a name as someone', () => {
    expect(said(opened(['ann']), T0, { people: {} }).title).toBe('Someone opens Rift Cup 3');
  });

  it('has no link that only works on one computer, and none when the group cannot be read', () => {
    for (const more of [{ origin: 'http://localhost:3000' }, { origin: null }, { group: null }]) {
      const { post, title } = said(opened(['ann']), T0, more);
      expect(title).toBe('Ann opens Rift Cup 3');
      expect(JSON.stringify(post?.embeds)).not.toContain('http');
    }
  });
});

describe('an opening that is no news', () => {
  const by = (who: string, no: number, minutes: number): Cup => ({
    ...opened([who]),
    ...{ id: `cup-${no}`, no, at: T0 + minutes * MINUTE },
  });
  const toldOf = (cups: Cup[], same?: Record<string, string>) =>
    cups.map(({ id }) => id).filter((id) => isOpeningTold(cups, id, same));

  it('the fourth one of the same person within half an hour, and not for ever', () => {
    const anns = [0, 5, 10, 29, 30].map((minutes, n) => by('ann', n + 1, minutes));
    const cups = [...anns, by('bob', 6, 12)];
    expect(toldOf(cups)).toEqual(['cup-1', 'cup-2', 'cup-3', 'cup-5', 'cup-6']);
    expect(toldOf(cups.toReversed())).toEqual(['cup-6', 'cup-5', 'cup-3', 'cup-2', 'cup-1']);
  });

  it('knows somebody with two accounts as one person', () => {
    const cups = [by('old-ann', 1, 0), by('old-ann', 2, 5), by('ann', 3, 6), by('ann', 4, 7)];
    expect(toldOf(cups)).toEqual(['cup-1', 'cup-2', 'cup-3', 'cup-4']);
    expect(toldOf(cups, { 'old-ann': 'ann' })).toEqual(['cup-1', 'cup-2', 'cup-3']);
  });

  it('one that is not there', () => {
    expect(isOpeningTold([], 'nothing')).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------------ from the store to Discord */

describe('from a tournament to the channel', () => {
  const PLAYERS: Record<string, string | null>[] = [
    ...['ann', 'bob', 'cat'].map((puuid) => ({
      ...{ puuid, discord_id: idOf(puuid), display_name: puuid, game_name: null },
    })),
    { puuid: 'dan', discord_id: null, display_name: 'dan', game_name: null },
    { puuid: 'hana', discord_id: '100000000000000900', display_name: 'hana', game_name: null },
  ];

  /** A table with a channel behind it, and any number of servers that look at it. */
  function channel({
    group = DUELLISTS,
    players = PLAYERS,
    hook = HOOK as string | null,
    store = memoryDuelStore(),
    answers = async () => new Response(null, { status: 204 }),
  } = {}) {
    const table = duelTable({ store, group });
    const { client, recording } = recordingClient({
      groups: [{ id: DUEL_GROUP, slug: 'customs', name: 'Customs' }],
      discord_config: hook === null ? [] : [{ group_id: DUEL_GROUP, webhook_url: hook }],
      players,
    });
    const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => answers());
    const place = { client, groupId: DUEL_GROUP, store, group, origin: SITE };
    const posts = () => fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    /** One of them has seen that there is something to say. */
    const look = () => tellCups(place, { fetchImpl, sleep: async () => {}, now: table.now });
    /** The same, and what was posted since the last time once Discord has it. */
    let seen = 0;
    const news = async () => {
      look();
      await settleDetached();
      const posted = posts().slice(seen);
      seen += posted.length;
      return posted;
    };
    const titles = async (): Promise<string[]> => (await news()).map(({ embeds: [embed] }) => embed.title);
    return { ...table, look, news, titles, posts, fetchImpl, recording };
  }

  /** Another start or other rules, all of it as the page sends it. Without `more` the rules are those of `cupOf`. */
  const edits = (id: string, until: number, more: object = {}) => ({
    ...{ do: 'edit', id, lives: 1, card: 'classic', games: 'short', order: 'hand', minutes: 30, until },
    ...more,
  });

  const logs: string[] = [];
  beforeEach(() => {
    logs.length = 0;
    resetWebhookWarning();
    for (const level of ['error', 'info', 'log', 'warn'] as const) {
      vi.spyOn(console, level).mockImplementation((...line: unknown[]) => {
        logs.push(line.map(String).join(' '));
      });
    }
  });
  afterEach(() => vi.restoreAllMocks());

  it('hears all of it once, from the opening to the cup', async () => {
    const { cupOf, titles, news, wait, playMatch, fetchImpl, does } = channel();
    const id = await cupOf(['ann']);
    expect(await titles()).toEqual(['ann opens Rift Cup 1']);
    for (const who of ['bob', 'cat', 'dan']) await does(who, { do: 'join', id });
    expect(await titles()).toEqual([]);

    // Nobody presses. The clock starts it.
    wait(HOUR);
    const [start, ...more] = await news();
    expect(more).toEqual([]);
    expect(start.embeds[0].title).toBe('Rift Cup 1 has started. 4 players.');
    expect(start.embeds[0].url).toBe(`${SITE}/g/customs#duel/cup/${id}`);
    // Dan has never signed in here, so there is nobody to ping.
    expect(start.allowed_mentions).toEqual({ parse: [], users: ['ann', 'bob', 'cat'].map(idOf) });
    expect(await titles()).toEqual([]);

    await playMatch(id, 1, 'ann');
    expect(await titles()).toEqual([]);
    await playMatch(id, 2, 'cat');
    expect(await titles()).toEqual(['Final: ann against cat']);
    await playMatch(id, 3, 'cat');
    expect(await titles()).toEqual(['cat wins Rift Cup 1']);
    wait(48 * HOUR);
    expect(await titles()).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(fetchImpl.mock.calls.every(([url]) => url === HOOK)).toBe(true);
    expect(logs).toEqual([]);
  });

  it.each([
    ['memory', memoryDuelStore],
    ['the table', () => duelTables().store],
  ])('hears it once when several servers find out in the same moment, kept in %s', async (_, make) => {
    const real = make();
    const wrote: string[] = [];
    const saveCup: DuelStore['saveCup'] = async (cup, rev) => {
      const write = await real.saveCup(cup, rev);
      wrote.push(write);
      return write;
    };
    const { cupOf, look, posts, wait } = channel({ store: { ...real, saveCup } });
    await cupOf(['ann', 'bob', 'cat', 'dan']);
    wait(HOUR);
    wrote.length = 0;
    for (let server = 0; server < 4; server += 1) look();
    await settleDetached();
    expect(wrote).toEqual(['written', 'lost', 'lost', 'lost']);
    expect(posts()).toHaveLength(1);
    expect(posts()[0].embeds[0].title).toBe('Rift Cup 1 has started. 4 players.');
  });

  describe('when somebody presses in between', () => {
    /** `between` happens once, after the tournament was read and before the marks are written. */
    function pressedBetween() {
      const real = memoryDuelStore();
      const hook = { between: null as (() => Promise<unknown>) | null };
      const saveCup: DuelStore['saveCup'] = async (cup, rev) => {
        const { between } = hook;
        hook.between = null;
        await between?.();
        return real.saveCup(cup, rev);
      };
      return { ...channel({ store: { ...real, saveCup } }), hook };
    }

    it('starts again, says what is true by then, and loses nothing of theirs', async () => {
      const { cupOf, news, wait, does, pairOf, view, hook, titles } = pressedBetween();
      const id = await cupOf(['ann', 'bob', 'cat', 'dan']);
      await news();
      wait(HOUR);
      const { duel: mine } = await pairOf(id, 1);
      hook.between = () => does('ann', { do: 'lock', id: mine, champ: 'C7' });
      const posted = await news();
      expect(posted).toHaveLength(1);
      expect(posted[0].embeds[0].title).toBe('Rift Cup 1 has started. 4 players.');
      // Ann has locked in the meantime, and is not called for it.
      expect(posted[0].allowed_mentions.users).toEqual([idOf('bob'), idOf('cat')]);
      expect(await view(mine, 'ann')).toMatchObject({ mine: 'C7', locked: { a: true, b: false } });
      expect(await titles()).toEqual([]);
    });

    it('says nothing about something that is not true any more', async () => {
      const { cupOf, news, does, hook } = pressedBetween();
      const id = await cupOf(['ann']);
      hook.between = () => does('ann', { do: 'stop', id });
      expect(await news()).toEqual([]);
      expect(await news()).toEqual([]);
    });

    it('has a change of that moment in the opening, and no second message for it', async () => {
      const { cupOf, news, does, hook } = pressedBetween();
      const id = await cupOf(['ann']);
      hook.between = () => does('ann', edits(id, T0 + 3 * HOUR));
      const [opening, ...more] = await news();
      expect(more).toEqual([]);
      expect(opening.embeds[0].title).toBe('ann opens Rift Cup 1');
      expect(opening.embeds[0].description).toContain(`at ${at(T0 + 3 * HOUR)}`);
      expect(await news()).toEqual([]);
    });
  });

  describe('when somebody changes it before it starts', () => {
    it('hears of it once, after the opening, and how it is now', async () => {
      const { cupOf, titles, news, does, look } = channel();
      const id = await cupOf(['ann', 'bob']);
      expect(await titles()).toEqual(['ann opens Rift Cup 1']);
      const until = T0 + 3 * HOUR;
      await does('ann', edits(id, until, { lives: 2 }));
      // Several servers find out in the same moment.
      for (let server = 0; server < 3; server += 1) look();
      const [changed, ...more] = await news();
      expect(more).toEqual([]);
      const [embed] = changed.embeds;
      expect(embed).toMatchObject({ title: 'Rift Cup 1 has changed', url: CUP_FRONT });
      expect(embed.description).toContain('Two lives, with a lower bracket: lose twice and you are out.');
      expect(embed.description).toContain(`It starts ${at(until, 'R')}, at ${at(until)}, or earlier.`);
      expect(changed).not.toHaveProperty('content');
      expect(changed.allowed_mentions).toEqual({ parse: [] });
      expect(await titles()).toEqual([]);

      // Saved as it is, it is no news. Changed by a host it is.
      await does('hana', edits(id, until, { lives: 2 }));
      expect(await titles()).toEqual([]);
      await does('hana', edits(id, until));
      expect(await titles()).toEqual(['Rift Cup 1 has changed']);
      await does('ann', { do: 'stop', id });
      expect(await titles()).toEqual(['Rift Cup 1 is off']);
    });

    it('hears only of the opening when nobody had told it of that yet', async () => {
      const { cupOf, titles, news, does } = channel();
      const id = await cupOf(['ann']);
      await does('ann', edits(id, T0 + 3 * HOUR));
      const [opening, ...more] = await news();
      expect(more).toEqual([]);
      expect(opening.embeds[0].title).toBe('ann opens Rift Cup 1');
      expect(opening.embeds[0].description).toContain(`at ${at(T0 + 3 * HOUR)}`);
      expect(await titles()).toEqual([]);
    });

    it('hears the last word when there were two before anybody told it', async () => {
      const { cupOf, titles, news, does } = channel();
      const id = await cupOf(['ann']);
      await titles();
      await does('ann', edits(id, T0 + 3 * HOUR, { card: 'spin' }));
      await does('hana', edits(id, T0 + 4 * HOUR, { card: 'roulette' }));
      const [changed, ...more] = await news();
      expect(more).toEqual([]);
      expect(changed.embeds[0].title).toBe('Rift Cup 1 has changed');
      expect(changed.embeds[0].description).toContain('Roulette');
      expect(changed.embeds[0].description).toContain(`at ${at(T0 + 4 * HOUR)}`);
      expect(await titles()).toEqual([]);
    });

    it('has heard enough after five, and still hears that it starts', async () => {
      const { cupOf, titles, does, wait } = channel();
      const id = await cupOf(['ann', 'bob', 'cat']);
      await titles();
      const heard: string[][] = [];
      for (let nth = 1; nth <= 7; nth += 1) {
        await does('ann', edits(id, T0 + (1 + nth) * HOUR));
        heard.push(await titles());
      }
      expect(heard).toEqual([...Array(5).fill(['Rift Cup 1 has changed']), [], []]);
      wait(8 * HOUR);
      expect(await titles()).toEqual(['Rift Cup 1 has started. 3 players.']);
    });

    it('stays quiet when the opening was, however late the change comes', async () => {
      const { cupOf, titles, does, wait, now, posts } = channel();
      for (let nth = 0; nth < 3; nth += 1) {
        const id = await cupOf(['ann']);
        await titles();
        await does('ann', { do: 'stop', id });
        await titles();
      }
      expect(posts()).toHaveLength(6);
      const quiet = await cupOf(['ann', 'bob', 'cat']);
      expect(await titles()).toEqual([]);
      await does('ann', edits(quiet, now() + 2 * HOUR));
      expect(await titles()).toEqual([]);
      wait(HOUR);
      await does('hana', edits(quiet, now() + 2 * HOUR, { lives: 2 }));
      expect(await titles()).toEqual([]);
      await does('ann', { do: 'start', id: quiet });
      expect(await titles()).toEqual(['Rift Cup 1 has started. 3 players.']);
    });
  });

  it('is quiet when somebody opens one after the other and calls them all off', async () => {
    const { cupOf, titles, does, wait } = channel();
    // The rules were wrong, so it is off and there is another one. That happens, and the channel wants to know.
    for (let nth = 0; nth < 3; nth += 1) {
      const id = await cupOf(['ann']);
      expect(await titles()).toEqual(['ann opens Rift Cup 1']);
      wait(MINUTE);
      await does('ann', { do: 'stop', id });
      expect(await titles()).toEqual(['Rift Cup 1 is off']);
    }

    // Nobody has heard of this one, so nobody hears that it is off.
    const quiet = await cupOf(['ann']);
    expect(await titles()).toEqual([]);
    await does('ann', { do: 'stop', id: quiet });
    expect(await titles()).toEqual([]);

    // Somebody else's is news. One that never started leaves its number to the next.
    const bobs = await cupOf(['bob']);
    expect(await titles()).toEqual(['bob opens Rift Cup 1']);
    await does('bob', { do: 'stop', id: bobs });
    expect(await titles()).toEqual(['Rift Cup 1 is off']);

    // What becomes of a quiet one is news too.
    const played = await cupOf(['ann', 'bob', 'cat']);
    expect(await titles()).toEqual([]);
    await does('ann', { do: 'start', id: played });
    expect(await titles()).toEqual(['Rift Cup 1 has started. 3 players.']);
    await does('hana', { do: 'stop', id: played });
    expect(await titles()).toEqual(['Rift Cup 1 is off']);

    wait(30 * MINUTE);
    await cupOf(['ann']);
    expect(await titles()).toEqual(['ann opens Rift Cup 2']);
  });

  it('hears that it is off when it only ever heard that it has started', async () => {
    const { cupOn, titles, does, news } = channel();
    const id = await cupOn(['ann', 'bob', 'cat']);
    expect(await titles()).toEqual(['Rift Cup 1 has started. 3 players.']);
    await does('hana', { do: 'stop', id });
    const [off] = await news();
    expect(off.embeds[0]).toMatchObject({ title: 'Rift Cup 1 is off', description: 'hana called it off.' });
    expect(off.allowed_mentions).toEqual({ parse: [] });
  });

  it('hears that it starts when somebody looks at last, and everybody has their full time from then', async () => {
    const { cupOf, news, titles, wait, now } = channel();
    await cupOf(['ann', 'bob', 'cat', 'dan']);
    await titles();
    // Sign-ups ended four hours ago, and nobody had the page open.
    wait(5 * HOUR);
    const [start, ...more] = await news();
    expect(more).toEqual([]);
    expect(start.embeds[0].title).toBe('Rift Cup 1 has started. 4 players.');
    expect(start.content).toContain('You have 30 minutes to lock a champion.');
    expect(start.embeds[0].description).toContain(`by <t:${(now() + 30 * MINUTE) / 1_000}:t>`);
    // It has begun with that look, so the next one changes nothing, and now the time runs out by itself.
    wait(29 * MINUTE);
    expect(await titles()).toEqual([]);
    wait(MINUTE);
    expect(await titles()).toEqual(['Nobody wins Rift Cup 1']);
  });

  it('a next match that has opened unseen begins when somebody looks, too', async () => {
    const { cupOn, playMatch, titles, news, does, pairOf, view, wait, now } = channel();
    const id = await cupOn(['ann', 'bob', 'cat', 'dan']);
    await titles();
    await playMatch(id, 1, 'ann');
    const { duel: other } = await pairOf(id, 2);
    await does('cat', { do: 'lock', id: other, champ: 'C9' });
    // Dan never locks, so Cat is through. Nobody is there to see it until the next morning.
    wait(12 * HOUR);
    const [final] = await news();
    expect(final.embeds[0].title).toBe('Final: ann against cat');
    expect(final.content).toContain('You have 30 minutes to lock a champion.');
    const { duel } = await pairOf(id, 3);
    expect(await view(duel, 'ann')).toMatchObject({ step: 'pick', until: now() + 30 * MINUTE });
  });

  it('hears once more who has won it when a host has corrected the final', async () => {
    const { cupOn, playMatch, titles, does, news } = channel();
    const id = await cupOn(['ann', 'bob', 'cat']);
    await playMatch(id, 2, 'bob');
    await playMatch(id, 3, 'ann');
    expect(await titles()).toEqual(['ann wins Rift Cup 1']);
    await does('hana', { do: 'put', id, no: 3, won: 'bob' });
    const [again, ...more] = await news();
    expect(again.embeds[0]).toMatchObject({
      title: 'bob wins Rift Cup 1',
      description: 'A host decided the final against ann. 3 people played.',
    });
    expect(more).toEqual([]);
    expect(await titles()).toEqual([]);
  });

  it('finds the id on the other account of somebody who has two, and calls them once', async () => {
    const same = { 'old-bob': 'bob' };
    const old = { puuid: 'old-bob', discord_id: '100000000000000999', display_name: 'old', game_name: null };
    const onlyOld = PLAYERS.map((row) => (row.puuid === 'bob' ? { ...row, discord_id: null } : row));
    const store = memoryDuelStore();
    // Bob signed up on the account of before, and then the two became one.
    const before = channel({ store, players: [old, ...onlyOld] });
    const id = await before.cupOf(['ann', 'old-bob', 'cat']);
    const { does, news } = channel({
      ...{ store, players: [old, ...onlyOld], group: { ...DUELLISTS, same } },
    });
    await does('ann', { do: 'start', id });
    const [start] = await news();
    expect(start.embeds[0].description).toContain('bob against cat');
    expect(start.allowed_mentions.users).toEqual([old.discord_id, idOf('cat')]);
  });

  it('knows the name of somebody who has left the group', async () => {
    const gone = { puuid: 'gone', discord_id: null, display_name: null, game_name: 'Gone King' };
    const { cupOf, titles } = channel({ players: [...PLAYERS, gone] });
    await cupOf(['gone']);
    expect(await titles()).toEqual(['Gone King opens Rift Cup 1']);
  });

  it('writes nothing and posts nothing when there is nothing to say', async () => {
    const real = memoryDuelStore();
    const saveCup = vi.fn(real.saveCup);
    const { news, does, cupOf, recording } = channel({ store: { ...real, saveCup } });
    expect(await news()).toEqual([]);
    await does('ann', { do: 'callout', b: 'bob', card: 'classic', crown: false });
    await cupOf(['ann']);
    await news();
    saveCup.mockClear();
    const asked = recording.count();
    expect(await news()).toEqual([]);
    expect(saveCup).not.toHaveBeenCalled();
    expect(recording.count()).toBe(asked);
    const none = channel({ store: { ...memoryDuelStore(), read: async () => null } });
    expect(await none.news()).toEqual([]);
  });

  it('never tries again after Discord was down, and keeps the ids and the address to itself', async () => {
    const down = async (): Promise<Response> => {
      throw new TypeError(`fetch failed ${HOOK}`);
    };
    const { cupOn, look, fetchImpl, store, board } = channel({ answers: down });
    await cupOn(['ann', 'bob', 'cat']);
    for (let page = 0; page < 3; page += 1) {
      look();
      await settleDetached();
    }
    // The second one is the webhook's own (`webhook.ts`).
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(logs).toEqual(['discord: posting the tournament embed failed after 2 attempts: TypeError']);
    const kept = JSON.stringify([await store.read(), await board('bob')]);
    for (const secret of [idOf('ann'), idOf('bob'), idOf('cat')]) expect(kept).not.toContain(secret);
  });

  it('says nothing in a group without a channel, and has nothing to catch up on later', async () => {
    const store = memoryDuelStore();
    const without = channel({ store, hook: null });
    await without.cupOf(['ann']);
    expect(await without.news()).toEqual([]);
    expect(logs).toEqual([expect.stringContaining('no webhook configured')]);
    expect(await channel({ store }).news()).toEqual([]);
  });
});
