import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  actCup,
  type Cup,
  type CupAction,
  callOut,
  cupDuels,
  DUEL_K,
  DUEL_K_RANGE,
  type Duel,
  openCup,
  toldCup,
} from '@customs/core';
import { describe, expect, it } from 'vitest';
import type { Database } from '../types';
import { cupSchema, duelRequestSchema, duelResponseSchema, duelSchema } from './duel';

const MIGRATION = fileURLToPath(new URL('../../supabase/migrations/0053_rift_duel.sql', import.meta.url));
const GROUP = '00000000-0000-4000-8000-00000000000a';
const ID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-10T18:00:00Z');

const HOUR = 3_600_000;
const CUP = { do: 'cup', lives: 1, card: 'classic', games: 'short', order: 'draw', minutes: 30, until: NOW };
const EDIT = { ...CUP, do: 'edit', id: ID };

const takes = (body: object) => duelRequestSchema.safeParse({ groupId: GROUP, ...body }).success;

describe('duelRequestSchema', () => {
  it.each([
    { do: 'callout', b: 'bob', card: 'roulette', crown: true },
    { do: 'callout', b: null, card: 'spin', crown: false },
    { do: 'k', k: 8 },
    { do: 'k', k: 64 },
    ...['revenge', 'accept', 'refuse', 'withdraw', 'leave', 'undo', 'again', 'ask'].map((press) => ({
      id: ID,
      do: press,
    })),
    { id: ID, do: 'lock', champ: 'MonkeyKing' },
    { id: ID, do: 'say', won: 'a', way: 'cs' },
    { id: ID, do: 'answer', right: false },
    { id: ID, do: 'decide', won: null, way: 'blood' },
    { id: ID, do: 'call', won: 'b' },
    CUP,
    { ...CUP, lives: 2, card: 'spin', games: 'normal', order: 'ladder', minutes: 1_440 },
    { ...CUP, card: 'mirror', games: 'long', order: 'hand', minutes: 2_880 },
    { ...CUP, card: 'choice', minutes: 60 },
    ...['join', 'quit', 'start', 'stop'].map((press) => ({ id: ID, do: press })),
    EDIT,
    { ...EDIT, lives: 2, card: 'spin', games: 'normal', order: 'ladder', minutes: 1_440 },
    { ...EDIT, card: 'mirror', games: 'long', order: 'hand', minutes: 2_880, until: NOW + 14 * 24 * HOUR },
    { id: ID, do: 'kick', who: 'bob' },
    { id: ID, do: 'move', who: 'bob', to: 0 },
    { id: ID, do: 'move', who: 'bob', to: 31 },
    { id: ID, do: 'put', no: 1, won: 'bob' },
    { id: ID, do: 'put', no: 62, won: null },
  ])('takes %j', (body) => {
    expect(duelRequestSchema.parse({ groupId: GROUP, ...body })).toEqual({ groupId: GROUP, ...body });
  });

  it('refuses what is none of them, and what is only half of one', () => {
    for (const body of [
      {},
      { do: 'win', id: ID },
      { do: 'accept' },
      { do: 'accept', id: 'duel-1' },
      { do: 'accept', id: ID, groupId: undefined },
      { do: 'callout', card: 'classic', crown: false },
      { do: 'callout', b: '', card: 'classic', crown: false },
      { do: 'callout', b: 'bob', card: 'poker', crown: false },
      { do: 'callout', b: 'bob', card: 'classic', crown: 'yes' },
      { do: 'k', k: 7 },
      { do: 'k', k: 65 },
      { do: 'k', k: 32.5 },
      { do: 'lock', id: ID, champ: '' },
      { do: 'say', id: ID, won: 'c', way: 'cs' },
      // Core says this one by itself; nobody presses it.
      { do: 'say', id: ID, won: 'a', way: 'gaveup' },
      { do: 'call', id: ID, won: null },
      { ...CUP, lives: 0 },
      { ...CUP, lives: 3 },
      { ...CUP, lives: '1' },
      { ...CUP, card: 'poker' },
      { ...CUP, games: 'endless' },
      { ...CUP, order: 'height' },
      { ...CUP, minutes: 45 },
      { ...CUP, minutes: '30' },
      { ...CUP, until: -1 },
      { ...CUP, until: '2026-12-31' },
      { ...CUP, until: undefined },
      { ...CUP, until: Number.POSITIVE_INFINITY },
      { do: 'cup' },
      { do: 'join' },
      { do: 'start', id: 'cup-1' },
      { ...EDIT, id: undefined },
      { ...EDIT, id: 'cup-1' },
      { do: 'edit', id: ID },
      { do: 'edit', id: ID, until: NOW },
      // The way core takes it. Over the wire it is flat, like an opening.
      { do: 'edit', id: ID, until: NOW, rules: CUP },
      ...['lives', 'card', 'games', 'order', 'minutes', 'until'].map((key) => ({
        ...EDIT,
        [key]: undefined,
      })),
      { ...EDIT, lives: 0 },
      { ...EDIT, lives: 3 },
      { ...EDIT, lives: '2' },
      { ...EDIT, card: 'poker' },
      { ...EDIT, games: 'endless' },
      { ...EDIT, order: 'height' },
      { ...EDIT, minutes: 45 },
      { ...EDIT, until: -1 },
      { ...EDIT, until: null },
      { ...EDIT, until: '2026-12-31' },
      { ...EDIT, until: Number.NaN },
      { ...EDIT, until: Number.POSITIVE_INFINITY },
      { do: 'kick', id: ID },
      { do: 'kick', id: ID, who: '' },
      { do: 'move', id: ID, who: 'bob' },
      { do: 'move', id: ID, who: 'bob', to: -1 },
      { do: 'move', id: ID, who: 'bob', to: 32 },
      { do: 'move', id: ID, who: 'bob', to: 1.5 },
      { do: 'put', id: ID, no: 1 },
      { do: 'put', id: ID, no: 0, won: 'bob' },
      { do: 'put', id: ID, no: 63, won: 'bob' },
      { do: 'put', id: ID, no: 1.5, won: 'bob' },
      { do: 'put', id: ID, no: 1, won: '' },
    ]) {
      expect(takes(body), JSON.stringify(body)).toBe(false);
    }
  });

  it('drops whatever a body says about who is pressing', () => {
    for (const body of [
      { groupId: GROUP, id: ID, do: 'accept' },
      { groupId: GROUP, id: ID, do: 'join' },
      { groupId: GROUP, ...CUP },
      { groupId: GROUP, ...EDIT },
    ]) {
      expect(duelRequestSchema.parse({ ...body, me: 'bob', by: 'bob', host: true })).toEqual(body);
    }
  });

  it('leaves the draw to the server', () => {
    for (const body of [
      { groupId: GROUP, ...CUP },
      { groupId: GROUP, ...EDIT },
    ]) {
      const own = { ...body, dice: 7, no: 9, k: 64, champs: ['Ahri'], in: [], told: ['open'] };
      expect(duelRequestSchema.parse(own)).toEqual(body);
    }
  });
});

describe('duelResponseSchema', () => {
  it('is the duel and a board, and no duel for the rules of the group', () => {
    const answer = { ok: true, id: ID, board: { me: null } };
    expect(duelResponseSchema.safeParse(answer).success).toBe(true);
    expect(duelResponseSchema.safeParse({ ...answer, id: null }).success).toBe(true);
    expect(duelResponseSchema.safeParse({ ...answer, board: null }).success).toBe(false);
  });
});

describe('duelSchema: the document of duels.state', () => {
  const got = callOut({ id: ID, a: 'ann', b: 'bob', card: 'spin', crown: true, king: 'bob', now: NOW });
  if (!got.ok) throw new Error(got.why);
  const { duel } = got;
  const lock = { a: { champ: 'Ahri', at: NOW }, b: { champ: 'Zed', at: NOW } };
  const said = { by: 'a', won: 'a', way: 'blood' } as const;
  const steps: Duel['step'][] = [
    { name: 'called', since: NOW },
    { name: 'pick', since: NOW },
    { name: 'play', since: NOW },
    { name: 'said', since: NOW, k: 32, from: NOW, ...said },
    { name: 'split', since: NOW, again: ['a'], said },
    { name: 'host', since: NOW, said },
    { name: 'host', since: NOW },
    { name: 'done', since: NOW, won: 'b', k: 32 },
    { name: 'off', since: NOW, why: 'late', by: null },
  ];

  it.each(steps)('reads back what was written, at the step $name', (step) => {
    const whole: Duel = {
      ...duel,
      b: step.name === 'called' ? null : 'bob',
      plays: 'roulette',
      revenge: ID,
      rounds: [
        {
          offer: { a: ['Ahri', 'Ashe', 'Annie'], b: ['Zed', 'Zac', 'Zoe'] },
          lock,
          result: { won: 'a', way: 'gaveup', at: NOW, by: 'app', game: 'g', seconds: 400 },
        },
        { lock: { b: lock.b } },
        { lock: {} },
      ],
      calls: { cat: 'a' },
      step,
    };
    expect(duelSchema.parse(JSON.parse(JSON.stringify(whole)))).toEqual(whole);
    expect(duelSchema.parse(JSON.parse(JSON.stringify({ ...duel, step })))).toEqual({ ...duel, step });
  });

  it('keeps what a newer build has added, and does not guess at a step it has never heard of', () => {
    const newer = { ...duel, stakes: 'none', step: { ...duel.step, mood: 'calm' } };
    expect(duelSchema.parse(newer)).toEqual(newer);
    expect(duelSchema.safeParse({ ...duel, step: { name: 'thumbwar', since: NOW } }).success).toBe(false);
    expect(duelSchema.safeParse({ ...duel, card: 'poker' }).success).toBe(false);
  });
});

describe('cupSchema: the document of a tournament in the same column', () => {
  const did = (got: { ok: true; cup: Cup } | { ok: false; why: string }): Cup => {
    if (!got.ok) throw new Error(got.why);
    return got.cup;
  };
  const press = (cup: Cup, who: string, action: CupAction, now = NOW): Cup =>
    did(actCup(cup, action, { who, host: who === 'hana', now, owns: ['Ahri'], points: () => ({}) }));
  const signedUp = (more: Partial<Cup['rules']> = {}): Cup => {
    const opened = openCup({
      id: ID,
      no: 1,
      by: 'ann',
      now: NOW,
      until: NOW + HOUR,
      rules: { lives: 2, card: 'classic', games: 'normal', order: 'hand', minutes: 30, ...more },
      dice: 4_294_967_295,
      champs: ['Ahri', 'Zed'],
      k: 32,
      owns: [],
    });
    return ['bob', 'cat', 'dan'].reduce((cup, who) => press(cup, who, { do: 'join' }), did(opened));
  };
  const open = signedUp();
  /** A host has put it off by an hour, and everybody has one life now. */
  const changed = press(toldCup(open, ['open']), 'hana', {
    do: 'edit',
    until: NOW + 2 * HOUR,
    rules: { ...open.rules, lives: 1 },
  });
  const on = press(open, 'ann', { do: 'start' });
  const mirror = press(signedUp({ card: 'mirror', games: 'long' }), 'ann', { do: 'start' });
  const over = ['bob', 'cat', 'dan'].reduce((cup, who) => press(cup, who, { do: 'quit' }, NOW + 1), on);
  const cups: [string, Cup][] = [
    ['open', open],
    ['open, and changed since', changed],
    ['on, and changed before', press(changed, 'ann', { do: 'start' })],
    ['on', on],
    ['on, with everybody on the poster', mirror],
    ['on, after a host has put somebody through', press(on, 'hana', { do: 'put', no: 1, won: 'dan' })],
    ['on, after a host has put nobody through', press(on, 'hana', { do: 'put', no: 1, won: null })],
    ['on, without somebody who gave up', press(on, 'cat', { do: 'quit' })],
    ['done', over],
    ['done, and nobody won', { ...over, step: { name: 'done', since: NOW, won: null } }],
    ['off, nobody came', { ...open, step: { name: 'off', since: NOW, why: 'few', by: null } }],
    ['off, called off', { ...press(on, 'hana', { do: 'stop' }), told: ['open', 'on', 'm1', 'off'] }],
  ];

  it.each(cups)('reads back what was written: %s', (_, cup) => {
    expect(cupSchema.parse(JSON.parse(JSON.stringify(cup)))).toEqual(cup);
    // Each match in it is a duel, and what it knows about the tournament stays with it.
    for (const duel of cupDuels(cup)) {
      expect(duel.cup?.id).toBe(ID);
      expect(duelSchema.parse(JSON.parse(JSON.stringify(duel)))).toEqual(duel);
    }
  });

  it('those go through every step a tournament has', () => {
    const steps = cups.map(([, cup]) => cup.step.name);
    expect(changed).toMatchObject({ until: NOW + 2 * HOUR, rules: { lives: 1 }, told: ['open'] });
    expect([...new Set(steps)]).toEqual(['open', 'on', 'done', 'off']);
    expect(cupDuels(on)).toHaveLength(2);
    expect(over.step).toMatchObject({ name: 'done', won: 'ann' });
  });

  it('has the last change of it whole, or none', () => {
    const read = (cup: object) => cupSchema.safeParse(JSON.parse(JSON.stringify(cup)));
    // Nobody has changed this one, as with every one from before that was possible.
    expect(open).not.toHaveProperty('edit');
    expect(read(open).data).not.toHaveProperty('edit');
    expect(read(changed).data?.edit).toEqual({ n: 1, by: 'hana', at: NOW });
    // What a newer build has added to it stays.
    const newer = { ...changed, edit: { ...changed.edit, why: 'late' } };
    expect(read(newer).data).toEqual(newer);
    for (const edit of [
      null,
      {},
      { n: 1, by: 'hana' },
      { n: 1, at: NOW },
      { by: 'hana', at: NOW },
      { n: '1', by: 'hana', at: NOW },
      { n: 1, by: '', at: NOW },
      { n: 1, by: 'hana', at: -1 },
    ]) {
      expect(read({ ...changed, edit }).success, JSON.stringify(edit)).toBe(false);
    }
  });

  it('is no duel, and a duel is no tournament', () => {
    const called = callOut({ id: ID, a: 'ann', b: 'bob', card: 'spin', crown: false, king: null, now: NOW });
    if (!called.ok) throw new Error(called.why);
    expect(cupSchema.safeParse(called.duel).success).toBe(false);
    for (const [, cup] of cups) expect(duelSchema.safeParse(cup).success).toBe(false);
  });

  it('keeps what a newer build has added, and does not guess at what it has never heard of', () => {
    const [one] = cupDuels(on);
    if (one === undefined) throw new Error('nobody plays');
    const newer = {
      ...on,
      prize: 'none',
      rules: { ...on.rules, bans: 1 },
      in: on.in.map((entry) => ({ ...entry, mood: 'calm' })),
      duels: { ...on.duels, 1: { ...one, stakes: 'none', cup: { ...one.cup, table: 4 } } },
      step: { ...on.step, mood: 'calm' },
    };
    expect(cupSchema.parse(newer)).toEqual(newer);
    for (const strange of [
      { step: { name: 'party', since: NOW } },
      { rules: { ...on.rules, lives: 3 } },
      { duels: { 1: { ...one, step: { name: 'thumbwar', since: NOW } } } },
      { started: undefined },
      { in: undefined },
      { kind: 'league' },
    ]) {
      expect(cupSchema.safeParse({ ...on, ...strange }).success, JSON.stringify(strange)).toBe(false);
    }
  });
});

describe('0053_rift_duel.sql', () => {
  const sql = readFileSync(MIGRATION, 'utf8');

  it('has the same K as core', () => {
    expect(sql).toContain(`k          smallint    not null default ${DUEL_K},`);
    expect(sql).toContain(`check (k between ${DUEL_K_RANGE.join(' and ')})`);
  });

  it('keeps both tables from everybody but the server', () => {
    for (const table of ['duels', 'duel_rules'])
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    expect(sql).toContain('revoke all on public.duels, public.duel_rules from public, anon, authenticated;');
    expect(sql).not.toMatch(/create policy|supabase_realtime add/);
  });

  it('has the columns of the table type', () => {
    type Columns = keyof Database['public']['Tables']['duels']['Row'];
    const columns: Record<Columns, true> = {
      id: true,
      group_id: true,
      rev: true,
      open: true,
      crown: true,
      caller_id: true,
      opponent_id: true,
      state: true,
      created_at: true,
      updated_at: true,
    };
    const table = /create table public\.duels \(([\s\S]*?)\n\);/.exec(sql)?.[1] ?? '';
    const named = [...table.matchAll(/^ {2}([a-z_]+) +(?:uuid|integer|boolean|jsonb|timestamptz)/gm)];
    expect(named.map(([, column]) => column)).toEqual(Object.keys(columns));
  });
});
