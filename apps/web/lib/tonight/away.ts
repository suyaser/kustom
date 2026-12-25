import { isRemake } from '../games/remake';
import { displayDelta, formatWebDelta } from '../ratingDisplay';
import { ROLL_AT_TEN_HINT } from './copy';
import { viewerSeat } from './screen';
import { announceYou, winsHeadline } from './screenCopy';
import { SIT_OUT_VIEWER_LEAD } from './sitOut';
import { type HeaderView, lobbyAround, rollStage } from './state';
import type { TonightState } from './types';
import { type ViewerState, viewerIsAdmin, viewerPuuid } from './viewer';

/**
 * What Tonight says while nobody is looking at it: the browser tab's title, and the alerts a person
 * switched on for this device (You, `Alerts`).
 *
 * Both are read from the same state, header and seat the strip draws, and use its words, so they can
 * never say something the page does not. Pure, so every moment is a unit test.
 */

/** One thing that happened. `key` is what makes it the same thing: a moment is said once. */
export interface NightMoment {
  key: string;
  title: string;
  body: string;
}

/** [NEW COPY] The one moment the strip has no headline for: somebody opened a lobby. */
export const LOBBY_OPEN_TITLE = 'A lobby is open';

/** `3 in so far. Seven more to go.` [NEW COPY] The second sentence is the strip's own. */
export function lobbyOpenBody(around: number, sentence: string): string {
  return `${around} in so far. ${sentence}`;
}

/** `You won, +41.` / `You lost, −18.` / `You won.` for a game that moved no Rating. [NEW COPY] */
export function yourResult(won: boolean, delta: number | null): string {
  const said = won ? 'You won' : 'You lost';
  return delta === null ? `${said}.` : `${said}, ${formatWebDelta(delta)}.`;
}

/** The strip's headline as a sentence starts: `TEAMS ARE SET` is `Teams are set`, `6 IN THE LOBBY` is `6 in the lobby`. */
export function spokenHeadline(headline: string, count: number | null): string {
  const lower = headline.toLowerCase();
  return count === null ? lower.charAt(0).toUpperCase() + lower.slice(1) : `${count} ${lower}`;
}

/** The headline the strip prints for this state (`TonightView`'s h1), winner included. */
function headlineOf(state: TonightState, header: HeaderView): string {
  return state.kind === 'result' && !isRemake(state.result.durationS)
    ? winsHeadline(state.result.winningSide)
    : header.headline;
}

/** `You're on Red, support.` for a seated viewer while the teams are up, else `null`. */
function seatLine(state: TonightState, puuid: string | null): string | null {
  if (state.kind !== 'teams' || state.lobby.status !== 'balanced') return null;
  const seat = viewerSeat(state.teams, puuid);
  return seat === null ? null : announceYou({ side: seat.side === 'blue' ? 'Blue' : 'Red', role: seat.role });
}

/**
 * The tab's first words, or `null` on idle, where the tab reads as it always did
 * (`Tonight · Customs Night · Kustom`). Seated, the seat comes first: a tab shows about twenty letters.
 */
export function tabState(state: TonightState, header: HeaderView, viewer: ViewerState): string | null {
  if (state.kind === 'idle') return null;
  const seat = seatLine(state, viewerPuuid(viewer));
  return seat === null ? spokenHeadline(headlineOf(state, header), header.count) : seat.replace(/\.$/, '');
}

/**
 * The moment this snapshot is, for this viewer, or `null`. At most four in a game, and each only for
 * whom it is news:
 *
 * - a lobby opened, unless you are already in it;
 * - ten are in, for the admins, who are the only ones it waits on;
 * - the teams are set (a reroll is a new split, so it is said again), if you are in this lobby;
 * - the result, if you played.
 *
 * Signed out there is no "you", so the page cannot tell and says the three public ones. **Nothing in
 * game**: from the start to the final screen this is `null`.
 */
export function nightMoment(
  state: TonightState,
  header: HeaderView,
  viewer: ViewerState,
): NightMoment | null {
  const puuid = viewerPuuid(viewer);
  if (state.kind === 'filling') {
    const { lobby } = state;
    if (lobby.status !== 'open') return null;
    const around = lobbyAround(lobby.members);
    if (rollStage(lobby) === 'ready') {
      if (!viewerIsAdmin(viewer)) return null;
      return {
        key: `ten:${lobby.id}`,
        title: spokenHeadline(header.headline, around),
        body: ROLL_AT_TEN_HINT,
      };
    }
    if (around === 0 || lobby.members.some((member) => member.puuid === puuid)) return null;
    return {
      key: `open:${lobby.id}`,
      title: LOBBY_OPEN_TITLE,
      body: lobbyOpenBody(around, header.sentence),
    };
  }
  if (state.kind === 'teams') {
    if (state.lobby.status !== 'balanced') return null;
    const seat = seatLine(state, puuid);
    const sits = state.teams.sitters.some((member) => member.puuid === puuid);
    if (puuid !== null && seat === null && !sits) return null;
    return {
      key: `set:${state.teams.splitId}`,
      title: spokenHeadline(header.headline, null),
      body: seat ?? (sits ? SIT_OUT_VIEWER_LEAD : header.sentence),
    };
  }
  if (state.kind === 'result') {
    if (isRemake(state.result.durationS)) return null;
    const row = [...state.result.blue, ...state.result.red].find((one) => one.puuid === puuid);
    if (puuid !== null && row === undefined) return null;
    return {
      key: `result:${state.result.gameId}`,
      title: spokenHeadline(headlineOf(state, header), null),
      body:
        row === undefined
          ? header.sentence
          : yourResult(
              row.side === state.result.winningSide,
              row.rBefore === null || row.rAfter === null ? null : displayDelta(row.rBefore, row.rAfter),
            ),
    };
  }
  return null;
}

/** A lobby is on and its game has not started: when the small window may be up and a phone may stay awake. */
export function beforeTheGame(state: TonightState): 'filling' | 'set' | null {
  if (state.kind === 'filling') return state.lobby.status === 'in_game' ? null : 'filling';
  return state.kind === 'teams' && state.lobby.status === 'balanced' ? 'set' : null;
}
