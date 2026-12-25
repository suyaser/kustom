import { MIN_RATED_DURATION_S } from '../lobbyRules';
import type { WindowKind } from '../night';
import { SIDE_LABELS } from '../stats/copy';
import { kdaLine, kpLine } from '../stats/funCopy';
import { REMAKE } from './remake';

/**
 * Every word `/games` says. The tab, the heading, the result line and the scoreboard
 * labels live here so the page cannot invent a second sentence for the same fact.
 */

/** The nav tab, the heading beside the window's name, the `<title>`. */
export const GAMES_LABEL = 'Games';

/** The player page's link out of `Recent games` and onto this list. */
export const ALL_GAMES_LABEL = 'All games';

/** The group list, when `?p=` is naming one person. */
export const EVERYONE_LABEL = 'Everyone';

/** The two maps this page lists. The picker's accessible name is the noun, not a label on screen. */
export const QUEUE_PICKER_LABEL = 'Map';

export const QUEUE_LABELS: Readonly<Record<'sr' | 'aram', string>> = {
  sr: "Summoner's Rift",
  aram: 'ARAM',
};

export const SCOREBOARD_LABEL = 'Scoreboard';

export const COL_KDA = 'KDA';
export const COL_DAMAGE = 'Damage';
export const COL_GOLD = 'Gold';
export const COL_CS = 'CS';

export function blueWon(): string {
  return `${SIDE_LABELS[100]} won`;
}

export function redWon(): string {
  return `${SIDE_LABELS[200]} won`;
}

export function resultForWinner(side: 100 | 200): string {
  return side === 100 ? blueWon() : redWon();
}

/** `39–25`: blue kills first, then red. An en dash, the same mark the scoreboards use. */
export function scoreLine(blueKills: number, redKills: number): string {
  return `${blueKills}–${redKills}`;
}

export function teamHeading(side: 100 | 200, kills: number): string {
  return `${SIDE_LABELS[side]} · ${kills}`;
}

export function showingFocus(name: string): string {
  return `Showing ${name}'s games.`;
}

export function focusMetaLine(
  kills: number,
  deaths: number,
  assists: number,
  kp: number | null,
  cs: number,
): string {
  const kda = kdaLine(kills, deaths, assists);
  const farm = `${cs} CS`;
  return kp === null ? `${kda} · ${farm}` : `${kda} · ${kpLine(kp)} · ${farm}`;
}

/* -------------------------------------------------------------------------------------------
 * Kustom 2.0 (M14.16): the Games list and the game page. Every friend-facing string on them is
 * here or in `lib/receipt/copy.ts`.
 * ----------------------------------------------------------------------------------------- */

/** The date chips (STRATEGY §6(c)). `last-week` links still work, with no chip lit. */
export const GAMES_WINDOW_LABELS: Readonly<Record<'tonight' | WindowKind, string>> = {
  tonight: 'Tonight',
  'this-week': 'This week',
  'last-week': 'Last week',
  'all-time': 'All',
};

/** The mode chips. */
export const GAMES_MODE_LABELS: Readonly<Record<'sr' | 'aram', string>> = { sr: 'Rift', aram: 'ARAM' };

export const DATE_FILTER_LABEL = 'Date';
export const MODE_FILTER_LABEL = 'Map';
export const PLAYER_FILTER_LABEL = 'Player';
export const PLAYER_FILTER_SUBMIT = 'Show';

/**
 * STRATEGY §6(c), verbatim, each in its two sentences: on the stage the first is the h1 and the second
 * the line under it (M24); the sheet says both in one.
 */
export const NO_GAMES_MATCH_SAY = 'No games match.';
export const NO_GAMES_MATCH_LINE = 'Try a wider date range.';
export const NO_GAMES_MATCH = `${NO_GAMES_MATCH_SAY} ${NO_GAMES_MATCH_LINE}`;
export const SEE_ALL_DATES = 'See all dates';
export const NO_GAMES_YET_SAY = 'No games yet.';
export const NO_GAMES_YET_LINE = 'They show up here when a custom ends.';
export const NO_GAMES_YET = `${NO_GAMES_YET_SAY} ${NO_GAMES_YET_LINE}`;

/** `112 games`. */
export function gamesCount(total: number): string {
  return total === 1 ? '1 game' : `${total} games`;
}

export const NEWER_PAGE = 'Newer';
export const OLDER_PAGE = 'Older';
export const PAGES_LABEL = 'Pages';

/** `Page 2 of 7`. */
export function pageOf(page: number, pages: number): string {
  return `Page ${page} of ${pages}`;
}

/** The viewer's line on a row starts with this word (beside the `YOU` sticker on the game page). */
export const YOU_WORD = 'You';

export const COL_VISION = 'Vision';
export const BACK_TO_GAMES = 'All games';

/** The team card's header tag on the winner (05-design 5.1). */
export const WON_TAG = 'Won';

/** `Blue team`: the team section's heading. */
export function teamTitle(side: 100 | 200): string {
  return `${SIDE_LABELS[side]} team`;
}

export const NOT_RATED = 'not rated';

/** 05-design.md 15 [NEW COPY]: `Remake`, on the tape tile, the Games row and the game page h1. */
export { REMAKE };

/** M23.1 [NEW COPY]: a voided game's note, on its Games row and its page. */
export const VOIDED_NOTE = 'Not rated · voided';
/** M23.1 [NEW COPY]: the game page's admin buttons. */
export const VOID_GAME = 'Void game';
export const RESTORE_GAME = 'Restore';
/** M23.1 [NEW COPY]: the notices after a void or a restore, and the refusal for a game never rated. */
export const VOID_DONE = 'Voided. It no longer counts for ratings.';
export const RESTORE_DONE = 'Restored. It counts for ratings again.';
export const VOID_NOT_RATED = 'This game is not rated.';
/** M23.1 [NEW COPY]: a game the ingest voided because it ended under 15 minutes (people left). */
export const ENDED_EARLY_NOTE = 'Not rated · ended early';
/** M23.1 [NEW COPY]: the restore button on a game that ended early (a real short stomp). */
export const RATE_ANYWAY = 'Rate it anyway';
/** M23.1 [NEW COPY]: a void or restore whose rebuild did not finish; the flag was put back (503). */
/**
 * M23.3 [NEW COPY]: under a disabled Void / Restore / Rate it anyway while a lobby is live or a game
 * landed in the last 15 minutes (the rebuild guard), and the route's 409 for the same.
 */
export const VOID_AFTER_TONIGHT = "Ratings can change after tonight's games.";
export const REBUILD_FAILED = "Couldn't update ratings. Try again in a minute.";

/** The Games row and game page note for a voided game, by why it was voided. */
export function voidedNote(reason: string | null): string | null {
  if (reason === null) return null;
  return reason === 'early-end' ? ENDED_EARLY_NOTE : VOIDED_NOTE;
}

/* -------------------------------------------------------------------------------------------
 * The hall (M24): what the Games tab and a game's page say on the stage's screens. One short
 * sentence in the middle and at most two lines under it; the pure half is `./stage`.
 * ----------------------------------------------------------------------------------------- */

/** M24 [NEW COPY]: a game's h1 for somebody who did not play it: `Red won.` */
export function sideWonSaid(side: 100 | 200): string {
  return `${resultForWinner(side)}.`;
}

/** M24 [NEW COPY]: a game's h1 for the viewer who played it: `You won. +18`, `You lost.` when not rated. */
export function youPlayedSaid(won: boolean, change: string | null): string {
  const said = won ? 'You won.' : 'You lost.';
  return change === null ? said : `${said} ${change}`;
}

/** M24 [NEW COPY]: a remake's h1. It names no winner (05-design.md 15.4). */
export const REMAKE_SAID = `${REMAKE}.`;

/** M24 [NEW COPY]: why a remake has no winner, from the one threshold (`isRemake`). */
export const REMAKE_WHY = `A game of ${MIN_RATED_DURATION_S / 60} minutes or less has no result, so no Rating change.`;

/** M24 [NEW COPY]: `31 min` inside a sentence: `31 minutes`, `1 minute`. Any other label is kept. */
export function minutesSaid(durationLabel: string): string {
  const match = /^(\d+) min$/.exec(durationLabel);
  if (match === null) return durationLabel;
  return match[1] === '1' ? '1 minute' : `${match[1]} minutes`;
}

/** M24 [NEW COPY]: `Tuesday 22 September, 31 minutes. Kills: Blue 22, Red 31.` */
export function gameFactsLine(
  nightLabel: string,
  durationLabel: string,
  blueKills: number,
  redKills: number,
): string {
  const kills = `Kills: ${SIDE_LABELS[100]} ${blueKills}, ${SIDE_LABELS[200]} ${redKills}.`;
  return `${nightLabel}, ${minutesSaid(durationLabel)}. ${kills}`;
}

/**
 * M24 [NEW COPY]: the odds going in, in the winner's name: `Red was 42% before it, so an upset.`,
 * `Blue was 54% before it.`, `Dead even before it.` The share is the receipt's own rounded number.
 */
export function oddsBeforeLine(winner: 100 | 200, winnerPct: number): string {
  if (winnerPct === 50) return 'Dead even before it.';
  return `${SIDE_LABELS[winner]} was ${winnerPct}% before it${winnerPct < 50 ? ', so an upset' : ''}.`;
}

/** M24 [NEW COPY]: the first line of the sheet under a game, naming what is in it. */
export const GAME_SHEET_LABEL = 'Scoreboard and odds';

/** M24 [NEW COPY]: a score with no number for it yet (a stat stored before the column existed). */
export const NO_VALUE = '-';

/** M24 [NEW COPY]: the list's h1, `14 : 11`, and what a screen reader hears for it, `Blue 14, Red 11`. */
export function scoreSaid(blue: number, red: number): string {
  return `${blue} : ${red}`;
}

export function scoreHeard(blue: number, red: number): string {
  return `${SIDE_LABELS[100]} ${blue}, ${SIDE_LABELS[200]} ${red}`;
}

/** M24 [NEW COPY]: the two wings of the list, read out. */
export const BLUE_WINS_LABEL = 'The last games Blue won';
export const RED_WINS_LABEL = 'The last games Red won';

const WINDOW_SAID: Readonly<Record<'tonight' | WindowKind, string>> = {
  tonight: ' tonight',
  'this-week': ' this week',
  'last-week': ' last week',
  'all-time': '',
};

/**
 * M24 [NEW COPY]: exactly which games the score counts, the filters and the page in words: `The last
 * 25 games.`, `All 9 games this week.`, `The only ARAM game Lena played tonight.`, `Page 2 of 5: 25
 * games.` A remake counts for nobody (05-design.md 15), and the line says how many there are.
 */
export function countedLine(input: {
  /** Games on this page. */
  count: number;
  page: number;
  pages: number;
  window: 'tonight' | WindowKind;
  aram: boolean;
  /** The player the list is filtered to. */
  player: string | null;
  remakes: number;
}): string {
  const { count, page, pages, remakes } = input;
  const who = input.player === null ? '' : ` ${input.player} played`;
  const games = `${input.aram ? 'ARAM ' : ''}game${count === 1 ? '' : 's'}${who}${WINDOW_SAID[input.window]}`;
  const counted =
    page > 1
      ? `Page ${page} of ${pages}: ${count} ${games}.`
      : pages > 1
        ? `The last ${count} ${games}.`
        : count === 1
          ? `The only ${games}.`
          : `All ${count} ${games}.`;
  if (remakes === 0) return counted;
  return `${counted} ${remakes === 1 ? 'One remake counts' : `${remakes} remakes count`} for nobody.`;
}

/** M24 [NEW COPY]: the viewer's own share of the games counted: `You won 7 of your 12.` */
export function yourShareLine(won: number, played: number): string | null {
  if (played <= 0) return null;
  if (played === 1) return won === 1 ? 'You won the one you played.' : 'You lost the one you played.';
  return `You won ${won} of your ${played}.`;
}

/** M24 [NEW COPY]: a list row's own line for the viewer or the filtered player: `You won`, `Lena lost`. */
export function rowResult(who: string, won: boolean): string {
  return `${who} ${won ? 'won' : 'lost'}`;
}
