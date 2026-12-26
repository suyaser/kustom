import { type ChampionTable, type Mode, modePool, type PoolSplit } from '@customs/core';
import { ddragonChampionId } from '../champs/ddragon';
import { championName } from '../champs/names';
import { regionName } from '../champs/regions';
import type { FearlessChampion } from '../fearless/types';
import { modeCardView } from '../mode/card';
import { championTable } from '../mode/champions';
import { classStatus, drawnRegions, isRule, modeName } from '../mode/ruleCopy';
import { missingRow } from '../mode/state';
import { selectedTable } from '../tonight/selection';
import type { TonightSnapshot } from '../tonight/types';

/**
 * Which champions are gone tonight, for Fight Night's Picks: the same pool and the same card as the Mode card on
 * the Tonight page (`TonightView`), out of the snapshot the evening has read already. No read of its own.
 */
export interface FightPool {
  /** Fearless counts for this game. On Normal the list is only paused: nothing is banned. */
  on: boolean;
  /** When an admin opened every champion again. */
  since: string | null;
  /** How many rounds took something since then. */
  rounds: number;
  /** Every champion that is gone, by Data Dragon key, and the round that took it (`games.id`). */
  gone: [champion: string, game: string | null][];
  /** A rule for this one round, or `null`. */
  rule: FightRule | null;
}

export interface FightRule {
  /** `Mages only`, `Region wars`, `Mirror match`. */
  name: string;
  /** What the rule allows, gone or not: one list, one per corner, or `null` when it leaves nothing out. */
  only: string[] | { blue: string[]; red: string[] } | null;
  /** Region wars: the two regions as they are read. */
  blue?: string;
  red?: string;
}

/** `null` when the list could not be read (`loadFearless` answers an empty one without a date then). */
export function fightPool(snapshot: TonightSnapshot): FightPool | null {
  const { champions, resetAt, games } = snapshot.fearless;
  if (resetAt === null) return null;
  const table = championTable();
  const { shown, standing } = cardOf(
    snapshot,
    champions.map(({ id }) => id),
    table,
  );
  return {
    on: standing === 'fearless',
    since: resetAt,
    rounds: games ?? 0,
    gone: champions.map((champion) => [keyOf(champion), champion.gameId ?? null]),
    rule: ruleOf(shown, table),
  };
}

/** The game the picks are about, by the Mode card's own answer: the lock after the draw, else the next game. */
function cardOf(snapshot: TonightSnapshot, bans: readonly number[], table: ChampionTable) {
  const several = (snapshot.lobbies ?? []).length >= 2;
  const fork = several ? (selectedTable(snapshot)?.card ?? null) : null;
  const group = snapshot.modeRow ?? { ...missingRow(), standing: snapshot.mode };
  return modeCardView({
    row: fork === null ? group : { standing: group.standing, pending: fork.pending, rated: fork.rated },
    lobbyStatus: snapshot.lobby?.status ?? null,
    lock: snapshot.lobby?.lock ?? null,
    bans,
    table,
    rowUpdatedAt: fork === null ? snapshot.modeSince : fork.updatedAt,
    lockedAt: snapshot.lobby?.lockedAt ?? null,
  });
}

function ruleOf(mode: Mode, table: ChampionTable): FightRule | null {
  if (!isRule(mode)) return null;
  if (mode.id === 'mirror') return { name: modeName(mode), only: null };
  const allowed = modePool(mode, table, []);
  if (allowed.kind === 'shared') {
    return {
      name: mode.id === 'class' ? classStatus(mode.tag, null) : modeName(mode),
      only: keys(allowed.pool),
    };
  }
  const regions = drawnRegions(mode);
  return {
    name: modeName(mode),
    only: { blue: keys(allowed.blue), red: keys(allowed.red) },
    ...(regions === null ? {} : { blue: regionName(regions.blue), red: regionName(regions.red) }),
  };
}

const keys = ({ open }: PoolSplit) => open.map((id) => keyOf({ id, name: championName(id) }));

/** The key the facts use too: Data Dragon's, or the client's own name for a champion newer than the pinned one. */
function keyOf({ id, name }: Pick<FearlessChampion, 'id' | 'name'>): string {
  return ddragonChampionId(id) ?? name.replace(/[^A-Za-z0-9]/g, '');
}
