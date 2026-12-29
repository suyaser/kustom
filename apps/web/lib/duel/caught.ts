import type { CaughtGame, CaughtSide } from '@customs/core';
import type { CompanionGameEogPayload } from '@customs/db/schemas';
import { z } from 'zod';
import { ddragonChampionId } from '../champs/ddragon';
import { isRemake } from '../games/remake';

/** The client writes 0 and 1. */
const flag = z.union([z.boolean(), z.number()]).transform(Boolean);

/** What only the raw block says: first blood, who took the first tower, and how many towers their own side lost. */
const blockSchema = z.object({
  teams: z.array(
    z.object({
      players: z.array(
        z.object({
          puuid: z.string(),
          stats: z.object({ firstBloodKill: flag, firstTowerKill: flag, turretsLost: z.number() }),
        }),
      ),
    }),
  ),
});

type Block = Pick<
  CompanionGameEogPayload,
  'participants' | 'winningSide' | 'startedAt' | 'durationS' | 'raw'
>;

/**
 * An end-of-game block of one against one, the way the duel's rule reads a game: who had first blood, a tower, how much
 * CS. `null` for every other game: more people, bots, or a block that does not say all three for both. Then the two say
 * it themselves, as they do without the PC app.
 */
export function caughtGameOf(gameId: string, block: Block): CaughtGame | null {
  const [x, y] = block.participants;
  const raw = blockSchema.safeParse(block.raw);
  if (block.participants.length !== 2 || !x || !y || x.side === y.side || !raw.success) return null;
  const players = raw.data.teams.flatMap((team) => team.players);
  const stats = new Map(players.map((player) => [player.puuid, player.stats]));
  const [ofX, ofY] = [stats.get(x.puuid), stats.get(y.puuid)];
  if (players.length !== 2 || !ofX || !ofY) return null;

  // The minions take a tower as often as somebody does. Then nobody has the first one to their name, and only the side
  // that lost it says so.
  const named = ofX.firstTowerKill || ofY.firstTowerKill;
  const side = (one: typeof x, mine: typeof ofX, other: typeof ofX): CaughtSide => ({
    who: one.puuid,
    champ: one.championId === null ? null : ddragonChampionId(one.championId),
    won: one.side === block.winningSide,
    firstBlood: mine.firstBloodKill,
    tower: named ? mine.firstTowerKill : other.turretsLost > 0,
    cs: one.cs,
  });
  const sides = [side(x, ofX, ofY), side(y, ofY, ofX)] as const;
  // Called off in the first minutes, with nothing decided: somebody had the wrong runes. That is nobody's win.
  if (isRemake(block.durationS) && !sides.some((one) => one.firstBlood || one.tower)) return null;

  const startedAt = Date.parse(block.startedAt);
  return {
    id: gameId,
    startedAt,
    endedAt: startedAt + block.durationS * 1_000,
    seconds: block.durationS,
    sides,
  };
}
