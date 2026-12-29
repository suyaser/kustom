import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { callOut, DUEL_K, DUEL_K_RANGE, type Duel } from '@customs/core';
import { describe, expect, it } from 'vitest';
import type { Database } from '../types';
import { duelRequestSchema, duelResponseSchema, duelSchema } from './duel';

const MIGRATION = fileURLToPath(new URL('../../supabase/migrations/0053_rift_duel.sql', import.meta.url));
const GROUP = '00000000-0000-4000-8000-00000000000a';
const ID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-10T18:00:00Z');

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
    ]) {
      expect(takes(body), JSON.stringify(body)).toBe(false);
    }
  });

  it('drops whatever a body says about who is pressing', () => {
    const body = { groupId: GROUP, id: ID, do: 'accept' };
    expect(duelRequestSchema.parse({ ...body, me: 'bob', host: true })).toEqual(body);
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
