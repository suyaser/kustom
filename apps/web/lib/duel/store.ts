import type { Cup, Duel } from '@customs/core';

/**
 * Where one group's duels are kept: Supabase for the site (`supabaseStore.ts`), memory for the tests and for a server
 * that only pretends (`memoryStore.ts`).
 *
 * It keeps documents and knows five things two people pressing at the same moment cannot be trusted with: whose
 * write was first, that there is one open duel for the crown, one between the same two and one call to anybody per
 * person, and that an id is one tournament. What may happen to a duel or to a tournament is core's to say, and what a
 * press means is `service.ts`.
 *
 * A tournament is one document with all of its matches in it. They are ordinary duels and in no list but their own
 * tournament's (core's `cupDuels`), so a result and the match it leads to are always one write.
 */
export interface DuelStore {
  /**
   * Every duel of the group in the order they were called, its tournaments in the order they were opened, and the K of
   * its ladder. `null`: this database has no duels (the build is ahead of `0053_rift_duel.sql`), and the whole mode
   * stays hidden.
   */
  read(): Promise<{ duels: StoredDuel[]; cups: StoredCup[]; k: number } | null>;
  add(duel: Duel): Promise<DuelWrite>;
  /** `rev` is the one it was read with. */
  save(duel: Duel, rev: number): Promise<DuelWrite>;
  /** `lost`: its id is taken, because somebody opened one at the same moment. */
  addCup(cup: Cup): Promise<CupWrite>;
  /** The tournament and every match in it. `rev` is the one it was read with. */
  saveCup(cup: Cup, rev: number): Promise<CupWrite>;
  setK(k: number): Promise<void>;
}

export interface StoredDuel {
  duel: Duel;
  /** How often it has been written. */
  rev: number;
}
export interface StoredCup {
  cup: Cup;
  rev: number;
}

/** `lost`: somebody else wrote it first. The other three are what was in the way, in the words of core's `DUEL_NO`. */
export type DuelWrite = CupWrite | 'crownTaken' | 'twice' | 'openTwice';
export type CupWrite = 'written' | 'lost';
