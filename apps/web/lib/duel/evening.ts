import { type Duel, settleDuel } from '@customs/core';
import type { LobbyView, TonightSnapshot } from '../tonight/types';
import { isBetween } from './service';

/** The client puts the two of them back into the same lobby after the game. For so long that is still their duel. */
const BACK_IN_LOBBY_MS = 40 * 60_000;

/**
 * The evening without its duels. A custom game of two people is no 5v5 night: nobody waits for eight more, and no round
 * is on. Their lobby is left out before the table is picked, so a real one that is open at the same time still shows,
 * and only while nobody else is in it: with a third person at the table it is an evening again, whatever was played there.
 *
 * Only a table with exactly two people in it asks for the duels at all. When there are none to read, everything is as
 * it was.
 */
export async function withoutDuels(
  snapshot: TonightSnapshot,
  readDuels: () => Promise<readonly Duel[] | null>,
  now: number,
): Promise<TonightSnapshot> {
  const tables = snapshot.lobbies ?? [];
  if (!tables.some(({ lobby }) => twoIn(lobby) !== null)) return snapshot;
  const duels = await readDuels().catch((error: unknown) => {
    console.error('fight: the duels could not be read, so their lobbies count as any other', error);
    return null;
  });
  if (duels === null) return snapshot;

  const left = tables.filter(({ lobby }) => !isOfADuel(lobby, duels, now));
  if (left.length === tables.length) return snapshot;
  const drawn = left.some(({ id }) => id === snapshot.selectedLobbyId);
  // With one table left its card is the evening's, as `loadTonight` has it on a night with one lobby.
  const card = left.length === 1 ? left[0]?.card : null;
  return {
    ...snapshot,
    lobbies: left,
    ...(drawn ? {} : { lobby: null, selectedLobbyId: null }),
    ...(card
      ? {
          modeSince: card.updatedAt,
          modeRow: {
            standing: snapshot.modeRow?.standing ?? snapshot.mode,
            pending: card.pending,
            rated: card.rated,
          },
        }
      : {}),
  };
}

function twoIn({ members }: LobbyView): [LobbyView['members'][number], LobbyView['members'][number]] | null {
  const [x, y, ...more] = members.filter((member) => !member.isSpectator);
  return x && y && more.length === 0 ? [x, y] : null;
}

function isOfADuel(lobby: LobbyView, duels: readonly Duel[], now: number): boolean {
  const two = twoIn(lobby);
  if (two === null) return false;
  const [x, y] = two;
  // One against one, called out here or not. Two on the same side play against bots.
  if (lobby.status === 'in_game' || lobby.status === 'finished') return x.side === null || x.side !== y.side;
  return duels.some((duel) => isBetween(duel, x.puuid, y.puuid) && isOn(duel, now));
}

/**
 * Are they in an open lobby for this duel? A call-out nobody has answered or a result that waits days for a host says
 * nothing about tonight, and those two can be the first of ten.
 */
function isOn(duel: Duel, now: number): boolean {
  const { step, rounds } = settleDuel(duel, now);
  if (step.name === 'done') return now - step.since < BACK_IN_LOBBY_MS;
  // Between two games for the crown, or of a match in a tournament, they sit in the lobby and pick again.
  const nextGame = step.name === 'pick' && rounds.length > 1;
  return step.name === 'play' || step.name === 'said' || nextGame;
}
