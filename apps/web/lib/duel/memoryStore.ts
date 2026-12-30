import { type Cup, DUEL_K, type Duel, duelOver } from '@customs/core';
import type { DuelStore, DuelWrite, StoredCup, StoredDuel } from './store';

/**
 * Duels and tournaments in memory, for the tests and for a server that only pretends. It keeps the same five promises
 * as the tables do, and hands out copies, so nobody can change one without writing it.
 */
export function memoryDuelStore(
  seed: readonly Duel[] = [],
  startK: number = DUEL_K,
  seedCups: readonly Cup[] = [],
): DuelStore {
  const rows = new Map(seed.map((duel): [string, StoredDuel] => [duel.id, { duel, rev: 0 }]));
  const cups = new Map(seedCups.map((cup): [string, StoredCup] => [cup.id, { cup, rev: 0 }]));
  let k = startK;

  const write = (duel: Duel, rev: number): DuelWrite => {
    const clash = inTheWay([...rows.values()], duel);
    if (clash === null) rows.set(duel.id, structuredClone({ duel, rev }));
    return clash ?? 'written';
  };
  const writeCup = (cup: Cup, rev: number) => {
    cups.set(cup.id, structuredClone({ cup, rev }));
    return 'written' as const;
  };
  return {
    read: async () => structuredClone({ duels: [...rows.values()], cups: [...cups.values()], k }),
    add: async (duel) => write(duel, 0),
    save: async (duel, rev) => (rows.get(duel.id)?.rev === rev ? write(duel, rev + 1) : 'lost'),
    addCup: async (cup) => (cups.has(cup.id) ? 'lost' : writeCup(cup, 0)),
    saveCup: async (cup, rev) => (cups.get(cup.id)?.rev === rev ? writeCup(cup, rev + 1) : 'lost'),
    setK: async (next) => {
      k = next;
    },
  };
}

/** The three unique indexes of `0053_rift_duel.sql`. */
function inTheWay(rows: readonly StoredDuel[], duel: Duel): DuelWrite | null {
  if (duelOver(duel)) return null;
  const open = rows.flatMap((row) => (row.duel.id === duel.id || duelOver(row.duel) ? [] : [row.duel]));
  if (duel.crown && open.some((other) => other.crown)) return 'crownTaken';
  const pair = ({ a, b }: Duel) => (b === null ? a : [a, b].sort().join());
  if (!open.some((other) => pair(other) === pair(duel))) return null;
  return duel.b === null ? 'openTwice' : 'twice';
}
