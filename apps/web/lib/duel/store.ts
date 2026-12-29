import type { Duel } from '@customs/core';

/**
 * Where one group's duels are kept: Supabase for the site (`supabaseStore.ts`), memory for the tests and for a server
 * that only pretends (`memoryStore.ts`).
 *
 * It keeps documents and knows four things two people pressing at the same moment cannot be trusted with: whose
 * write was first, and that there is one open duel for the crown, one between the same two and one call to anybody per
 * person. What may happen to a duel is core's to say, and what a press means is `service.ts`.
 */
export interface DuelStore {
  /**
   * Every duel of the group in the order they were called, and the K of its ladder. `null`: this database has no duels
   * (the build is ahead of `0053_rift_duel.sql`), and the whole mode stays hidden.
   */
  read(): Promise<{ duels: StoredDuel[]; k: number } | null>;
  add(duel: Duel): Promise<DuelWrite>;
  /** `rev` is the one it was read with. */
  save(duel: Duel, rev: number): Promise<DuelWrite>;
  setK(k: number): Promise<void>;
}

export interface StoredDuel {
  duel: Duel;
  /** How often it has been written. */
  rev: number;
}

/** `lost`: somebody else wrote it first. The other three are what was in the way, in the words of core's `DUEL_NO`. */
export type DuelWrite = 'written' | 'lost' | 'crownTaken' | 'twice' | 'openTwice';
