import { SETTLING_GAMES } from '@customs/core';
import type { Route } from 'next';
import type { Scene } from '@/app/_hall/types';
import { isRemake, REMAKE } from '../games/remake';
import { formatDayMonth, type WindowKind } from '../night';
import { displayDelta, formatWebDelta } from '../ratingDisplay';
import { ARAM_LABEL } from '../receipt/copy';
import { MIN_DUO_GAMES, percentLabel, SIDE_LABELS } from '../stats/copy';
import { winRate } from '../stats/fold';
import type { PlayerStatsView } from '../stats/types';
import { renderWebName } from '../tonight/copy';
import type { PlayerName } from '../tonight/types';
import { LANE_WORD } from '../tonight/words';
import type { YouVersusRow } from '../versus/you';
import {
  changeWords,
  LOST,
  NOT_RATED,
  POINTS_COLUMN_LABEL,
  RATING_LABEL,
  SETTLING_SECTION_TITLE,
  seededLine,
  WINDOW_EMPTY,
  WINDOW_LABELS,
  WON,
  weekChangeWords,
  windowLabel,
  winLossLabel,
} from './copy';
import { trackPair } from './recent';
import type { PlayerBoardView, RecentGame } from './types';

/**
 * What the monitor on a desk says about one player (docs/05-design.md 16, M24): the You tab and a
 * player's page. One short sentence, about the viewer whenever the page is their own, one line under it,
 * and the page's own numbers in short: the Rating line, each side, who they win with, the last games.
 *
 * **Nothing here is read or computed twice.** Every number is the page's own loader's
 * (`PlayerBoardView`, and where the page has them `PlayerStatsView` or the You-vs-them rows), so the
 * monitor and the sheet under it can never disagree. What a page did not load is left out.
 */

/**
 * The hall from your own desk, with the lights down: the monitor is what is lit. The You tab and a
 * player's page stand in the same place.
 */
export const DESK_SCENE: Scene = { place: 'you', power: 0.05 };

/** Signed out, on the monitor. [NEW COPY] */
export const SEAT_EMPTY_TITLE = 'Your seat is empty.';
/** The one line under it. The whole pitch is in the sheet. [NEW COPY] */
export const SEAT_EMPTY_LINE = 'Sign in for your games, your Rating, and who you win with.';

/** The way from a player's page to everybody. [NEW COPY] */
export const BACK_TO_BOARD_LABEL = 'Back to the board';

/** What the list of games on the monitor is called when it is read out. [NEW COPY] */
export const STAGE_GAMES_LABEL = 'Last games';

/** How many games the monitor lists at most; a small one shows fewer (`_hall/you.css`). */
export const STAGE_GAMES = 6;

/** `Still settling.`: under ten rated games there is no place yet (STRATEGY §5). */
export const STILL_SETTLING = `${SETTLING_SECTION_TITLE}.`;

/** `1st`, `2nd`, `3rd`, `4th`, `11th`, `22nd`. */
export function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  const ending = place % 10 === 1 ? 'st' : place % 10 === 2 ? 'nd' : place % 10 === 3 ? 'rd' : 'th';
  return `${place}${ending}`;
}

/** `You’re 4th.` [NEW COPY] */
export function youArePlaced(rank: number): string {
  return `You’re ${ordinal(rank)}.`;
}

/** `You’re +86 this week.`, `You were −12 last week.` [NEW COPY] */
export function youThisWeek(points: number, window: Exclude<WindowKind, 'all-time'>): string {
  return window === 'this-week'
    ? `You’re ${signedPoints(points)} this week.`
    : `You were ${signedPoints(points)} last week.`;
}

/** `4 of 10 games before a place`. [NEW COPY] */
export function gamesBeforeAPlace(ratedGames: number): string {
  return `${ratedGames} of ${SETTLING_GAMES} games before a place`;
}

/** `Tonight +38.`: the self lens's third tile, in the line. [NEW COPY] */
export function tonightSaid(delta: number): string {
  return `Tonight ${printedChange(delta)}.`;
}

/** The two labels over a partner, by whose page it is. [NEW COPY] */
export const WITH_LABELS = {
  you: { win: 'You win with', lose: 'You lose with' },
  them: { win: 'Wins with', lose: 'Loses with' },
} as const;

/** Under a side's win rate: `wins on Blue, 16W 17L`. [NEW COPY] */
export function winsOnSide(side: string, wins: number, losses: number): string {
  return `wins on ${side}, ${winLossLabel(wins, losses)}`;
}

/** Under a side's bare record, below the five games a percentage needs: `on Red`. [NEW COPY] */
export function onSide(side: string): string {
  return `on ${side}`;
}

/** One half of the monitor's two sides. Blue is always first (left). */
export interface StageHalf {
  side: 'blue' | 'red';
  /** `48%`, or the bare record under five games on that side (`3W 1L`). */
  big: string;
  small: string;
}

/** `You win with` over `Iris, 9W 3L`. */
export interface StageWith {
  label: string;
  text: string;
}

export interface StageGame {
  key: string;
  /** `Won`, `Lost`, or `Remake` (a remake names no winner, 05-design 15). */
  result: string;
  /** The lane or `ARAM`, then the day: `Top, 8 Sep`. */
  what: string;
  /** `+42`, `−9`, or `not rated`. */
  change: string;
  /** The change as it is read out (`gained 42`); `null` when the visible words already say it. */
  spoken: string | null;
  href: Route | null;
}

export interface PlayerStage {
  /** The page's h1. */
  say: string;
  /** The h1 is the player's name and not a sentence: a long one is set smaller instead of wrapping. */
  named: boolean;
  /** The one line under it. */
  line: string;
  /** The Rating line and its one caption, or `null` with no rated game in the window. */
  chart: { history: readonly number[]; reference: number; window: WindowKind; caption: string } | null;
  /** Blue then Red, or `null` where the page loaded no records. */
  halves: readonly [StageHalf, StageHalf] | null;
  /** Who they win with and who they lose with: none, one or both. */
  withs: readonly StageWith[];
  /** Newest first, at most {@link STAGE_GAMES}. */
  games: readonly StageGame[];
}

export interface PlayerStageInput {
  player: PlayerBoardView;
  /** The viewer's own page (the You tab, or their own public page): the sentence is about them. */
  you: boolean;
  /** The records the page loaded (`loadPlayerStats`): the sides and the partners. The You tab loads none. */
  stats?: PlayerStatsView | null;
  /** You vs them (`loadYouVersus`), where the page has no records: who you win and lose with. */
  versus?: readonly YouVersusRow[] | null;
  /** Tonight's change (`tonightDelta`), where the page has it: the You tab. */
  tonightDelta?: number | null;
  gameHref: (gameId: string) => Route | null;
  timeZone: string;
}

export function playerStage(input: PlayerStageInput): PlayerStage {
  const { player } = input;
  const stats = input.stats == null || input.stats.games === 0 ? null : input.stats;
  const say = sayOf(player, input.you);
  return {
    say,
    named: say === renderWebName(player.name),
    line: lineOf(input),
    chart:
      player.history.length === 0
        ? null
        : {
            history: player.history,
            reference: player.reference,
            window: player.window,
            // The sentence the sheet prints over its own chart, so the two cannot disagree.
            caption:
              player.window === 'all-time'
                ? seededLine(player.reference, player.games)
                : POINTS_COLUMN_LABEL[player.window],
          },
    halves: stats === null ? null : [halfOf(stats, 100), halfOf(stats, 200)],
    withs: withsOf(
      stats !== null
        ? { best: stats.bestPartners[0] ?? null, worst: stats.worstPartners[0] ?? null }
        : bestAndWorst(input.versus ?? []),
      input.you,
    ),
    games: player.recent.slice(0, STAGE_GAMES).map((game) => gameOf(game, input)),
  };
}

/** The h1: about the viewer on their own page, the player's name on anybody else's. */
function sayOf(player: PlayerBoardView, you: boolean): string {
  const name = renderWebName(player.name);
  if (!you) return name;
  if (player.window !== 'all-time') {
    return player.games === 0 || player.points === null
      ? WINDOW_EMPTY[player.window]
      : youThisWeek(player.points, player.window);
  }
  if (player.settling) return STILL_SETTLING;
  return player.rank === null ? name : youArePlaced(player.rank);
}

/**
 * The line: the window, the Rating, the record, and tonight's change where the page has one. On the
 * viewer's own page it opens with their name, which the sentence over it no longer says.
 */
function lineOf({ player, you, tonightDelta = null }: PlayerStageInput): string {
  const parts: string[] = you ? [`${renderWebName(player.name)}.`] : [];
  const record = `${winLossLabel(player.wins, player.losses)}.`;
  const rating = `${RATING_LABEL} ${player.rating}`;

  if (player.window !== 'all-time') {
    const week = WINDOW_LABELS[player.window];
    if (player.games === 0 || player.points === null) {
      // On their own page the sentence over the line already says the week was empty.
      if (!you) parts.push(WINDOW_EMPTY[player.window]);
    } else {
      parts.push(you ? `${week}, ${record}` : `${week} ${signedPoints(player.points)}. ${record}`);
    }
    parts.push(`${rating}.`);
    return parts.join(' ');
  }

  if (player.settling) {
    // No game at all prints no `0W 0L`; the sheet says `No games yet` in the page's own words, once.
    parts.push(`${rating}, ${gamesBeforeAPlace(player.ratedGames)}.`);
    if (player.games > 0) parts.push(record);
  } else {
    parts.push(`${windowLabel('all-time', player.resetDay ?? null)}, ${rating}.`, record);
  }
  if (tonightDelta !== null) parts.push(tonightSaid(tonightDelta));
  return parts.join(' ');
}

/** `+38`, `−9`, and `±0` for no change at all (`RatingDelta`'s rule, 05-design 5.3). */
function printedChange(delta: number): string {
  return delta === 0 && !Object.is(delta, -0) ? '±0' : formatWebDelta(delta);
}

/** Week points, signed: a week that came out level is `±0`. */
function signedPoints(points: number): string {
  return points === 0 ? '±0' : formatWebDelta(points);
}

/**
 * One side: the win rate over the record, or the bare record under the five games a percentage needs
 * (`lib/stats`' minimum: nobody is 100% on Red off one game). A side never played is `0W 0L`.
 */
function halfOf(stats: PlayerStatsView, side: 100 | 200): StageHalf {
  const record = stats.sides.find((entry) => entry.side === side)?.record;
  const wins = record?.wins ?? 0;
  const losses = record?.losses ?? 0;
  const word = SIDE_LABELS[side];
  const rate = record?.winRate ?? null;
  return {
    side: side === 100 ? 'blue' : 'red',
    big: rate === null ? winLossLabel(wins, losses) : percentLabel(rate),
    small: rate === null ? onSide(word) : winsOnSide(word, wins, losses),
  };
}

interface Pair {
  puuid: string;
  name: PlayerName;
  wins: number;
  losses: number;
}

/**
 * The best and the worst partner out of the You-vs-them rows, by the records' own rule (`lib/stats`):
 * five games together or more, then the printed win rate, then the games, then the name.
 */
function bestAndWorst(rows: readonly YouVersusRow[]): { best: Pair | null; worst: Pair | null } {
  const pairs: Pair[] = rows
    .map((row) => ({ puuid: row.them.puuid, name: row.them.name, ...row.together }))
    .filter((pair) => pair.wins + pair.losses >= MIN_DUO_GAMES);
  const games = (pair: Pair): number => pair.wins + pair.losses;
  const rate = (pair: Pair): number => winRate(pair.wins, games(pair), 1) ?? 0;
  const byName = (a: Pair, b: Pair): number =>
    renderWebName(a.name).localeCompare(renderWebName(b.name)) || (a.puuid < b.puuid ? -1 : 1);
  const best = [...pairs].sort((a, b) => rate(b) - rate(a) || games(b) - games(a) || byName(a, b))[0];
  const worst = [...pairs].sort((a, b) => rate(a) - rate(b) || games(b) - games(a) || byName(a, b))[0];
  return { best: best ?? null, worst: worst ?? null };
}

/**
 * `You win with` only over a record with more wins than losses, `You lose with` only over one with more
 * losses: the best of three winning partners is not somebody they lose with.
 */
function withsOf(
  { best, worst }: { best: Omit<Pair, 'puuid'> | null; worst: Omit<Pair, 'puuid'> | null },
  you: boolean,
): StageWith[] {
  const labels = WITH_LABELS[you ? 'you' : 'them'];
  const said = (pair: Omit<Pair, 'puuid'>): string =>
    `${renderWebName(pair.name)}, ${winLossLabel(pair.wins, pair.losses)}`;
  const out: StageWith[] = [];
  if (best !== null && best.wins > best.losses) out.push({ label: labels.win, text: said(best) });
  if (worst !== null && worst.wins < worst.losses) out.push({ label: labels.lose, text: said(worst) });
  return out;
}

/** One game: the result as the player's own, where they played, the day, and what it did to their number. */
function gameOf(game: RecentGame, { player, gameHref, timeZone }: PlayerStageInput): StageGame {
  const pair = trackPair(game, player.track);
  const delta = pair === null ? null : displayDelta(pair.rBefore, pair.rAfter);
  const day = formatDayMonth(new Date(game.startedAt), timeZone);
  const where = game.aram ? ARAM_LABEL : game.role === null ? null : LANE_WORD[game.role];
  return {
    key: game.gameId,
    result: isRemake(game.durationS) ? REMAKE : game.won ? WON : LOST,
    what: where === null ? day : `${where}, ${day}`,
    change: delta === null ? NOT_RATED : printedChange(delta),
    spoken:
      delta === null
        ? null
        : player.window === 'all-time'
          ? changeWords(delta)
          : weekChangeWords(delta, player.window),
    href: gameHref(game.gameId),
  };
}
