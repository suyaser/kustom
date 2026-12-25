import { gameMinutes } from '../games/duration';
import { isRemake } from '../games/remake';
import { PLAYERS_PER_GAME } from '../lobbyRules';
import { displayDelta, formatWebDelta } from '../ratingDisplay';
import { renderWebName } from './copy';
import { viewerKickoffSeat } from './kickoff';
import type { LastGame } from './lastGame';
import { viewerMoveTo, viewerSeat } from './screen';
import { lobbyAround } from './state';
import type { TonightState } from './types';
import { laneSaid, SIDE_WORD } from './words';

/**
 * What the middle screen of the hall says (docs/05-design.md 16.2, M24): one short sentence, about you
 * whenever it can be, and one line under it. The headline of the small window and the announcer keep
 * `tonightHeader`'s words; this is the same state in a voice.
 */
export interface Saying {
  /** The page's h1. */
  say: string;
  /** The line under it, or null when the state has its own (the in-game clock, the roll sentence). */
  line: string | null;
  /** The one thing this viewer has to do, set strong. */
  move: string | null;
}

/** One game, one length: the same number the cards under it print. */
export function minutesSaid(durationS: number): string {
  const minutes = gameMinutes(durationS);
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function tonightSaying(
  state: TonightState,
  puuid: string | null,
  lastGame: LastGame | null | undefined = undefined,
): Saying {
  switch (state.kind) {
    case 'idle':
      return {
        say: 'No lobby yet.',
        line:
          lastGame == null
            ? null
            : `Last game: ${SIDE_WORD[lastGame.result.winningSide === 100 ? 'blue' : 'red']} won in ${minutesSaid(lastGame.result.durationS)}.`,
        move: null,
      };
    case 'filling': {
      const around = lobbyAround(state.lobby.members);
      if (around <= 0) return { say: 'Lobby is open.', line: null, move: null };
      if (around < PLAYERS_PER_GAME) {
        return { say: `${around} in. ${PLAYERS_PER_GAME - around} to go.`, line: null, move: null };
      }
      return {
        say: around === PLAYERS_PER_GAME ? 'All ten are in.' : `${around} in. Ten play.`,
        line: null,
        move: null,
      };
    }
    case 'teams': {
      if (state.lobby.status === 'in_game') return { say: 'Game on.', line: null, move: null };
      if (state.lobby.status === 'finished') {
        return {
          say: isRemakeOf(state.lobby.result?.durationS) ? 'Remake.' : 'Game over.',
          line: null,
          move: null,
        };
      }
      const seat = viewerSeat(state.teams, puuid);
      if (seat === null) {
        const sits = puuid !== null && state.teams.sitters.some((member) => member.puuid === puuid);
        return {
          say: sits ? 'You sit this one out.' : 'Teams are in.',
          line: 'Blue is on the left, Red on the right.',
          move: null,
        };
      }
      const foe = (seat.side === 'blue' ? state.teams.red : state.teams.blue).find(
        (one) => one.role === seat.role,
      );
      const moveTo = viewerMoveTo(state.teams, puuid);
      return {
        say: `You’re ${SIDE_WORD[seat.side]} ${laneSaid(seat.role)}.`,
        line: foe === undefined ? null : `Against ${renderWebName(foe.name)}.`,
        move: moveTo === null ? null : `Move to ${SIDE_WORD[moveTo]} in the client lobby.`,
      };
    }
    case 'in-game': {
      const seat = viewerKickoffSeat(state.game, puuid);
      return {
        say: 'Game on.',
        line: seat === null ? null : `You’re on ${SIDE_WORD[seat.side]}.`,
        move: null,
      };
    }
    default: {
      const { result } = state;
      if (isRemake(result.durationS)) return { say: 'Remake.', line: null, move: null };
      const winner = SIDE_WORD[result.winningSide === 100 ? 'blue' : 'red'];
      const mine = [...result.blue, ...result.red].find((row) => row.puuid === puuid);
      if (mine === undefined) {
        return { say: `${winner} won.`, line: `In ${minutesSaid(result.durationS)}.`, move: null };
      }
      const won = mine.side === result.winningSide;
      const delta =
        mine.rBefore === null || mine.rAfter === null
          ? ''
          : ` ${formatWebDelta(displayDelta(mine.rBefore, mine.rAfter))}`;
      return {
        say: `You ${won ? 'won' : 'lost'}.${delta}`,
        line: `${winner} took it in ${minutesSaid(result.durationS)}.`,
        move: null,
      };
    }
  }
}

function isRemakeOf(durationS: number | null | undefined): boolean {
  return durationS != null && isRemake(durationS);
}
