import { DUEL_CARDS, DUEL_K_RANGE, DUEL_WAYS, type Duel, type DuelBoard } from '@customs/core';
import { z } from 'zod';
import { puuidSchema } from './common';
import { groupIdSchema } from './groups';

/**
 * The Rift Duel (`0053_rift_duel.sql`, decision row 2026-12-29): what `POST /api/me/duel` takes and answers, and
 * the document `duels.state` holds. These are only the shapes. What a press does, and whether somebody may press
 * it at all, is core's to say (`packages/core/src/duel/act.ts`).
 */

const side = z.enum(['a', 'b']);
const way = z.enum(DUEL_WAYS);

/** The group, as on every `/api/me/*` route, and the duel it is about. Never who is pressing: that is the session. */
const here = { groupId: groupIdSchema };
const on = { ...here, id: z.uuid() };

export const duelRequestSchema = z.discriminatedUnion('do', [
  /** `b: null`: anybody can take it. */
  z.object({
    ...here,
    do: z.literal('callout'),
    b: puuidSchema.nullable(),
    card: z.enum(DUEL_CARDS),
    crown: z.boolean(),
  }),
  /** The one rule of the group a host can change: how far a duel moves the ladder. */
  z.object({ ...here, do: z.literal('k'), k: z.number().int().min(DUEL_K_RANGE[0]).max(DUEL_K_RANGE[1]) }),
  /** `id` is the duel that was lost. */
  z.object({ ...on, do: z.literal('revenge') }),
  z.object({ ...on, do: z.enum(['accept', 'refuse', 'withdraw', 'leave', 'undo', 'again', 'ask']) }),
  /** The champion's Data Dragon key, as the page has it. */
  z.object({ ...on, do: z.literal('lock'), champ: z.string().min(1).max(40) }),
  z.object({ ...on, do: z.literal('say'), won: side, way }),
  z.object({ ...on, do: z.literal('answer'), right: z.boolean() }),
  /** `won: null`: nobody won, the duel is off. */
  z.object({ ...on, do: z.literal('decide'), won: side.nullable(), way }),
  z.object({ ...on, do: z.literal('call'), won: side }),
]);

export type DuelRequest = z.infer<typeof duelRequestSchema>;

export const duelResponseSchema = z.object({
  ok: z.literal(true),
  /** The duel it made or changed; `null` when the press was about the group's rules. */
  id: z.uuid().nullable(),
  /** Everything as the caller sees it now, so the page does not have to ask again. */
  board: z.custom<DuelBoard>((board) => typeof board === 'object' && board !== null),
});

export type DuelResponse = z.infer<typeof duelResponseSchema>;

const at = z.number().nonnegative();
const said = { by: side, won: side, way };
const lock = z.looseObject({ champ: z.string(), at }).exactOptional();
const round = z.looseObject({
  offer: z.object({ a: z.array(z.string()), b: z.array(z.string()) }).exactOptional(),
  lock: z.object({ a: lock, b: lock }),
  result: z
    .looseObject({
      won: side,
      way: z.enum([...DUEL_WAYS, 'gaveup']),
      at,
      by: z.enum(['players', 'app', 'host']),
      game: z.string().exactOptional(),
      seconds: z.number().exactOptional(),
    })
    .exactOptional(),
});

/**
 * `duels.state`. Loose, so that a build from before a deploy writes back what a newer one has added. What this
 * build cannot read at all (a step it has never heard of) fails, and the reader leaves that one duel out.
 */
export const duelSchema: z.ZodType<Duel> = z.looseObject({
  id: z.uuid(),
  a: z.string().min(1),
  b: z.string().min(1).nullable(),
  card: z.enum(DUEL_CARDS),
  plays: z.enum(DUEL_CARDS).exclude(['spin']).exactOptional(),
  crown: z.boolean(),
  king: side.exactOptional(),
  revenge: z.string().exactOptional(),
  at,
  rounds: z.array(round),
  calls: z.record(z.string(), side),
  step: z.discriminatedUnion('name', [
    z.looseObject({ name: z.enum(['called', 'pick']), since: at }),
    z.looseObject({ name: z.literal('play'), since: at, quits: side.exactOptional() }),
    z.looseObject({
      name: z.literal('said'),
      since: at,
      k: z.number(),
      from: at,
      next: round.exactOptional(),
      ...said,
    }),
    z.looseObject({ name: z.literal('split'), since: at, again: z.array(side), said: z.object(said) }),
    z.looseObject({
      name: z.literal('host'),
      since: at,
      said: z.object(said).exactOptional(),
      again: z.array(side).exactOptional(),
    }),
    z.looseObject({ name: z.literal('done'), since: at, won: side, k: z.number() }),
    z.looseObject({
      name: z.literal('off'),
      since: at,
      why: z.enum(['refused', 'withdrawn', 'late', 'left', 'host']),
      by: side.nullable(),
    }),
  ]),
});
