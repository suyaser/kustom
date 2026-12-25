import { SETTLING_GAMES } from '@customs/core';
import type { Route } from 'next';
import type { StandingRow } from '@/app/_hall/parts';
import { textWidth } from '@/app/_hall/width';
import { formatWebDelta } from '../ratingDisplay';
import { renderWebName } from '../tonight/copy';
import {
  BOARD_EMPTY_LINE,
  BOARD_EMPTY_SAY,
  behindLine,
  gamesToPlaceLine,
  leaderLine,
  leaderNumbers,
  leaderSay,
  levelLine,
  NOBODY_ABOVE,
  nobodyPlacedLine,
  STILL_SETTLING_SAY,
  settlingSub,
  WINDOW_EMPTY,
  wingLabel,
  winLossLabel,
  YOU_WON_IT,
  yourPlaceSay,
} from './copy';
import { boardSections } from './order';
import type { BoardRow, BoardView } from './types';

/**
 * The Board tab on the hall's stage (docs/05-design.md 16, M24): what the middle screen says, the rows
 * on the two wings, and the pillars under them. Pure, so every state is a unit test.
 *
 * **Always the board's own order** (`lib/board/order.ts`), whatever `?sort=` and `?page=` say: the
 * stage is the table, so a place on a wing is a place on the board, and the sentence is about that
 * place. The sort and the pages belong to the full list in the sheet under it.
 */

/** Nine rows fill a wing (`Standing`); the table has eighteen pillars. */
export const WING_ROWS = 9;
export const STAGE_ROWS = WING_ROWS * 2;

/** One row on a wing: its place, or null while it is still settling (no place before 10 rated games). */
export interface StageLine {
  row: BoardRow;
  rank: number | null;
}

/** The middle screen: the page's h1 and the one line under it. */
export interface BoardSaying {
  say: string;
  line: string | null;
}

export interface BoardStage {
  saying: BoardSaying;
  /** Up to eighteen, the left wing's nine first. */
  lines: StageLine[];
  pillars: { heights: number[]; mine: number };
}

export function boardStage(board: BoardView, viewerPuuid: string | null): BoardStage {
  const lines = stageLines(board, viewerPuuid);
  return {
    saying: boardSaying(board, viewerPuuid),
    lines,
    pillars: stagePillars(lines, viewerPuuid),
  };
}

/**
 * The top of the full list, as the sheet orders it by default: the placed rows, then the settling ones
 * with no number. A viewer further down than the eighteenth line takes the last one, with their real
 * place, so their own row is always on the stage.
 */
export function stageLines(board: BoardView, viewerPuuid: string | null): StageLine[] {
  const { ranked, settling } = boardSections(board.rows);
  const all: StageLine[] = [
    ...ranked.map((row, index) => ({ row, rank: index + 1 })),
    ...settling.map((row) => ({ row, rank: null })),
  ];
  const lines = all.slice(0, STAGE_ROWS);
  const mine = viewerPuuid === null ? undefined : all.slice(STAGE_ROWS).find(isRow(viewerPuuid));
  if (mine !== undefined) lines[STAGE_ROWS - 1] = mine;
  return lines;
}

function isRow(puuid: string): (line: StageLine) => boolean {
  return (line) => line.row.puuid === puuid;
}

/** The number the board is sorted on: week points on a week, the Rating on All time. */
function sortedOn(row: BoardRow): number {
  return row.points ?? row.rating;
}

/** That number as the list prints it: `1492`, or signed week points (`+36`, `−12`, `±0`). */
export function rowNumber(row: BoardRow): string {
  if (row.points === null) return String(row.rating);
  return row.points === 0 && !Object.is(row.points, -0) ? '±0' : formatWebDelta(row.points);
}

function nameOf(row: BoardRow): string {
  return `${renderWebName(row.name)}${row.nameSuffix == null ? '' : ` ${row.nameSuffix}`}`;
}

/**
 * One short sentence, about the viewer whenever it can be.
 *
 * - Nothing in the window: the empty sentence (a group with no rated game says so in two).
 * - The viewer is on the board with a place: the place, and how far the row above is (as
 *   `lib/board/gap.ts` counts it, said with its unit). Level on the printed number says level; the
 *   order between level rows is the board's tie-break, and the place is the one on their row.
 * - The viewer is still settling: no place, and how many rated games are left.
 * - A visitor, or a viewer who is not on this board: the first row and its own numbers.
 * - Nobody has a place yet (a new group, or just after a reset): that, never a leader.
 *
 * `Last week` is closed, so it is said in the past.
 */
export function boardSaying(board: BoardView, viewerPuuid: string | null): BoardSaying {
  if (board.rows.length === 0) {
    return board.everRated
      ? { say: WINDOW_EMPTY[board.window], line: null }
      : { say: BOARD_EMPTY_SAY, line: BOARD_EMPTY_LINE };
  }
  const { ranked, settling } = boardSections(board.rows);
  const mine = viewerPuuid === null ? undefined : settling.find((row) => row.puuid === viewerPuuid);
  if (mine !== undefined) {
    return {
      say: STILL_SETTLING_SAY,
      line: gamesToPlaceLine(Math.max(1, SETTLING_GAMES - mine.ratedGames)),
    };
  }
  const first = ranked[0];
  if (first === undefined) {
    return { say: STILL_SETTLING_SAY, line: nobodyPlacedLine(board.resetDay ?? null) };
  }

  const closed = board.window === 'last-week';
  const second = ranked[1];
  const levelWith = second !== undefined && sortedOn(second) === sortedOn(first) ? nameOf(second) : null;
  const numbers = leaderNumbers(first.points === null ? null : rowNumber(first), first.rating, first.games);
  const place = viewerPuuid === null ? -1 : ranked.findIndex((row) => row.puuid === viewerPuuid);

  if (place < 0) {
    return {
      say: leaderSay(nameOf(first), closed, levelWith !== null),
      line: leaderLine(numbers, levelWith),
    };
  }
  if (place === 0) {
    if (levelWith !== null) return { say: yourPlaceSay(1, closed), line: levelLine(levelWith) };
    return closed
      ? { say: YOU_WON_IT, line: leaderLine(numbers, null) }
      : { say: yourPlaceSay(1, false), line: NOBODY_ABOVE };
  }
  const row = ranked[place] as BoardRow;
  const above = ranked[place - 1] as BoardRow;
  const by = sortedOn(above) - sortedOn(row);
  return {
    say: yourPlaceSay(place + 1, closed),
    line: by <= 0 ? levelLine(nameOf(above)) : behindLine(by, nameOf(above)),
  };
}

/** The lowest pillar still stands. */
const PILLAR_FLOOR = 0.08;

/**
 * One pillar per row on the wings, from the same number the row prints: 0 to 1, the top row at 1 and the
 * lowest at {@link PILLAR_FLOOR}. Rows level on the number are level in height; a board where every
 * row is level stands at full height.
 */
export function stagePillars(
  lines: readonly StageLine[],
  viewerPuuid: string | null,
): { heights: number[]; mine: number } {
  const values = lines.map((line) => sortedOn(line.row));
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  return {
    heights: values.map((value) =>
      span === 0
        ? 1
        : Math.round((PILLAR_FLOOR + (1 - PILLAR_FLOOR) * ((value - low) / span) ** 1.15) * 1000) / 1000,
    ),
    mine: viewerPuuid === null ? -1 : lines.findIndex(isRow(viewerPuuid)),
  };
}

/** The wings' rows for `Standing`: the record beside a place, `4 of 10` beside a row with none. */
export function standingRows(
  lines: readonly StageLine[],
  viewerPuuid: string | null,
  playerHref: (puuid: string) => Route,
): StandingRow[] {
  return lines.map(({ row, rank }) => ({
    key: row.puuid,
    rank,
    name: renderWebName(row.name),
    suffix: row.nameSuffix ?? null,
    sub: rank === null ? settlingSub(row.ratedGames) : winLossLabel(row.wins, row.losses),
    num: rowNumber(row),
    you: row.puuid === viewerPuuid,
    href: playerHref(row.puuid),
  }));
}

/** What one wing is called when it is read out, from the rows on it. */
export function wingSaid(lines: readonly StageLine[]): string {
  const places = lines.flatMap((line) => (line.rank === null ? [] : [line.rank]));
  const from = places[0] ?? null;
  let to = from;
  // A jump in the numbers is the viewer's own row, brought up from further down.
  for (const place of places.slice(1)) {
    if (to === null || place !== to + 1) break;
    to = place;
  }
  const yours = places.find((place) => to !== null && place > to) ?? null;
  return wingLabel(from, to, yours, places.length < lines.length);
}

/**
 * How big the h1 can be on the middle screen. The demo's rule first (up to 13 letters is `xl`), then by
 * width (`_hall/width.ts`): a size is right when the sentence sets in two lines of it and its longest
 * word in one, because a 16-letter Riot name does not wrap. The limits are the screen's text width over
 * each size in `hall.css` (91cqw over 23.5, 17.5 and 12cqw), less a margin for weight 900.
 */
const LINE_EMS = { xl: 3.7, l: 5, m: 7.3 } as const;

export function sayFit(text: string): 'xl' | 'l' | 'm' | 's' {
  const widest = Math.max(...text.split(' ').map(textWidth));
  if (text.length <= 13 && widest <= LINE_EMS.xl) return 'xl';
  if (textWidth(text) <= LINE_EMS.l * 2 && widest <= LINE_EMS.l) return 'l';
  return widest <= LINE_EMS.m ? 'm' : 's';
}
