import { favoredSide } from '@customs/core';
import type { RoleValue } from '@customs/db';
import type { Route } from 'next';
import type { PanelRow, Scene, Tint } from '@/app/_hall/types';
import { ACE_LABEL, MVP_LABEL } from '../board/copy';
import type { PageGroup } from '../groups/pageGroup';
import { LANE_ORDER } from '../laneOrder';
import { ADMIN_VOIDED_RESULT_LINE, ENDED_EARLY_RESULT_LINE, NOT_RATED_RESULT_LINE } from '../mode/notRated';
import { groupHref } from '../nav';
import { formatWebDelta } from '../ratingDisplay';
import { renderWebName } from '../tonight/copy';
import { LANE_WORD } from '../tonight/words';
import {
  countedLine,
  gameFactsLine,
  oddsBeforeLine,
  REMAKE_SAID,
  REMAKE_WHY,
  sideWonSaid,
  youPlayedSaid,
  yourShareLine,
} from './copy';
import type { DetailSeat, DetailTeam, GameDetailView } from './detail';
import type { GameListItem, GamesListView } from './list';
import { receiptBlueWinProb } from './receipt';

/**
 * The Games tab and one game on the hall's three screens (docs/05-design.md 16, M24), from the two views
 * the pages already load: no read is added. Pure, so every state is a unit test.
 *
 * A game: ten panels are its ten players, Blue on the left wing and Red on the right, in lane order. The
 * side that won is lit, the other is down, and the viewer's own panel is white. A remake lights neither
 * side (05-design.md 15.4).
 *
 * The list: the ten panels are games, the last five each side won, and the middle is their score.
 */

const SEATS_A_SIDE = 5;

/** A change as the page prints it (`Delta`): signed, U+2212 for a loss, and a plain zero is `±0`. */
export function changeSaid(delta: number): string {
  return delta === 0 && !Object.is(delta, -0) ? '±0' : formatWebDelta(delta);
}

/**
 * Five rows for one side. A seat with a lane takes that lane's row, so the two mids face each other
 * across the hall; seats without one (an old game, ARAM, a side changed in the lobby) fill the rows
 * left free, in the order the scoreboard lists them. A sixth seat stays on the scoreboard only.
 */
export function laneRows<T extends { role: RoleValue | null }>(seats: readonly T[]): (T | undefined)[] {
  const rows: (T | undefined)[] = Array.from({ length: SEATS_A_SIDE }, () => undefined);
  const rest: T[] = [];
  for (const seat of seats) {
    const lane = seat.role === null ? -1 : LANE_ORDER.indexOf(seat.role);
    if (lane >= 0 && lane < SEATS_A_SIDE && rows[lane] === undefined) rows[lane] = seat;
    else rest.push(seat);
  }
  for (const seat of rest) {
    const free = rows.indexOf(undefined);
    if (free < 0) break;
    rows[free] = seat;
  }
  return rows;
}

export interface GameStage {
  /** Ten panels: 0 to 4 Blue from the top, 5 to 9 Red. */
  rows: PanelRow[];
  scene: Scene;
  /** The page's h1: `You won. +18`, `Red won.`, `Remake.` */
  say: string;
  /** The day, the length and the kills. */
  facts: string;
  /** Why no Rating moved, or the odds going in; null when the page knows neither. */
  note: string | null;
  /** Whether the sheet has a receipt with odds on it (its first line names what is in it). */
  oddsKnown: boolean;
}

export interface GameStageOptions {
  /** With a group every name is a link to its player page, as on the scoreboard. */
  group?: Pick<PageGroup, 'id' | 'slug'> | undefined;
  /** The fold's stored odds for Blue (M14.59), which the receipt falls back to; the same order here. */
  ratingBlueWinProb?: number | null | undefined;
}

export function gameStage(game: GameDetailView, options: GameStageOptions = {}): GameStage {
  const won: 'blue' | 'red' | null = game.remake ? null : game.winningSide === 100 ? 'blue' : 'red';
  const rows = [...sidePanels(game, game.blue, won, options), ...sidePanels(game, game.red, won, options)];
  const lit = won !== null;
  const odds = game.remake
    ? null
    : winnerPercent(receiptBlueWinProb(game.receipt, options.ratingBlueWinProb ?? null), game.winningSide);

  return {
    rows,
    scene: {
      place: 'games',
      // As Tonight's result (`lib/tonight/panels.ts`): the winners' desks in their colour, the rest down.
      seats: rows.map((row, index): Tint => (row.name !== '' && sideOf(index) === won ? won : 'off')),
      left: won === 'blue' ? 'blue' : 'off',
      right: won === 'red' ? 'red' : 'off',
      power: lit ? 0.75 : 0.2,
      mine: rows.findIndex((row) => row.you === true),
      cup: lit ? 0.3 : 0,
      names: rows.map((row) => row.name),
      here: rows.map((row) => row.name !== ''),
    },
    say: gameSaid(game),
    facts: gameFactsLine(game.nightLabel, game.durationLabel, game.blue.kills, game.red.kills),
    note: gameNote(game, odds),
    oddsKnown: odds !== null,
  };
}

function sideOf(index: number): 'blue' | 'red' {
  return index < SEATS_A_SIDE ? 'blue' : 'red';
}

function sidePanels(
  game: GameDetailView,
  team: DetailTeam,
  won: 'blue' | 'red' | null,
  options: GameStageOptions,
): PanelRow[] {
  const side = team.side === 100 ? 'blue' : 'red';
  const down = won === null ? 'dark' : (`${side}off` as const);
  return laneRows(team.seats).map((seat): PanelRow => {
    if (seat === undefined) return { name: '', fill: down };
    return {
      name: renderWebName(seat.name),
      sub: seatSub(seat, game),
      num: `${seat.kills} / ${seat.deaths} / ${seat.assists}`,
      fill: seat.isViewer ? 'white' : won === side ? side : down,
      you: seat.isViewer,
      href:
        options.group === undefined ? null : groupHref(options.group, { page: 'player', puuid: seat.puuid }),
    };
  });
}

/** `Shen, MVP`: the champion, or the lane when the scoreboard stored none, then the award the page shows. */
function seatSub(seat: DetailSeat, game: GameDetailView): string | null {
  const played = seat.champion ?? (game.aram || seat.role === null ? null : LANE_WORD[seat.role]);
  const award = game.remake || seat.award === null ? null : seat.award === 'mvp' ? MVP_LABEL : ACE_LABEL;
  const parts = [played, award].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : parts.join(', ');
}

function gameSaid(game: GameDetailView): string {
  if (game.remake) return REMAKE_SAID;
  for (const team of [game.blue, game.red]) {
    const mine = team.seats.find((seat) => seat.isViewer);
    if (mine === undefined) continue;
    return youPlayedSaid(team.side === game.winningSide, mine.delta === null ? null : changeSaid(mine.delta));
  }
  return sideWonSaid(game.winningSide);
}

/** One line, the most useful the page has: why nothing moved comes before the odds. */
function gameNote(game: GameDetailView, odds: number | null): string | null {
  if (game.remake) return REMAKE_WHY;
  if (game.voidReason !== null) {
    return game.voidReason === 'early-end' ? ENDED_EARLY_RESULT_LINE : ADMIN_VOIDED_RESULT_LINE;
  }
  if (odds !== null) return oddsBeforeLine(game.winningSide, odds);
  // What every row of the scoreboard says one by one (`not rated`), once.
  const moved = [...game.blue.seats, ...game.red.seats].some((seat) => seat.delta !== null);
  return moved ? null : NOT_RATED_RESULT_LINE;
}

/**
 * The winner's rounded share of the odds, by the receipt's own rounding (core's `favoredSide`, as
 * `resultOdds` in `lib/receipt/copy.ts`): 50 is even, under 50 an upset. `null` for no odds, or a
 * number the receipt would refuse to draw.
 */
export function winnerPercent(blueWinProb: number | null, winner: 100 | 200): number | null {
  if (blueWinProb === null || !Number.isFinite(blueWinProb) || blueWinProb < 0 || blueWinProb > 1) {
    return null;
  }
  const { side, pct } = favoredSide(blueWinProb);
  if (side === null) return 50;
  return (side === 'blue') === (winner === 100) ? pct : 100 - pct;
}

export interface ListStage {
  /** Ten panels: 0 to 4 the last games Blue won, newest on top; 5 to 9 the last Red won. */
  rows: PanelRow[];
  scene: Scene;
  /** How many of the games on this page each side won. A remake is nobody's. */
  blue: number;
  red: number;
  /** Which games those are, in words; null when the page has none. */
  counted: string | null;
  /** The viewer's share of them, when they played any. */
  yours: string | null;
}

export function listStage(view: GamesListView, base: string): ListStage {
  const played = view.items.filter((item) => !item.remake);
  const blue = played.filter((item) => item.winningSide === 100);
  const red = played.filter((item) => item.winningSide === 200);
  const empty = view.items.length === 0;
  const wing = (games: readonly GameListItem[], side: 'blue' | 'red'): PanelRow[] =>
    Array.from({ length: SEATS_A_SIDE }, (_, index): PanelRow => {
      const item = games[index];
      // No game at all: the screens are off. A wing short of five keeps its side's colour, down.
      if (item === undefined) return { name: '', fill: empty ? 'dark' : `${side}off` };
      return {
        name: item.dateLabel,
        sub: item.durationLabel,
        num: ownChange(item),
        fill: side,
        href: `${base}/${encodeURIComponent(item.id)}` as Route,
      };
    });
  const rows = [...wing(blue, 'blue'), ...wing(red, 'red')];
  const mine = played
    .map((item) => item.lines.find((line) => line.who === 'you'))
    .filter((line) => line !== undefined);

  return {
    rows,
    scene: {
      place: 'games',
      seats: rows.map((row, index): Tint => (row.name === '' ? 'off' : sideOf(index))),
      left: blue.length > 0 ? 'blue' : 'off',
      right: red.length > 0 ? 'red' : 'off',
      power: played.length > 0 ? 0.55 : 0.08,
      mine: -1,
      cup: 0.3,
      // The panels are games here: nobody sits at a desk.
      here: rows.map(() => false),
    },
    blue: blue.length,
    red: red.length,
    counted: empty
      ? null
      : countedLine({
          count: view.items.length,
          page: view.filters.page,
          pages: view.pages,
          window: view.filters.window,
          aram: view.filters.mode === 'aram',
          player: view.focusName,
          remakes: view.items.length - played.length,
        }),
    yours: yourShareLine(mine.filter((line) => line.won).length, mine.length),
  };
}

/** The viewer's own change on a game they played, as its row prints it; nothing when it was not rated. */
function ownChange(item: GameListItem): string | null {
  const mine = item.lines.find((line) => line.who === 'you');
  if (mine === undefined || item.aram || mine.delta === null) return null;
  return changeSaid(mine.delta);
}
