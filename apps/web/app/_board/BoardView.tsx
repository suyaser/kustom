import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  BOARD_LABEL,
  boardSlotLine,
  FULL_LIST,
  NEXT_PAGE,
  notPlayedLine,
  PAGINATION_LABEL,
  POINTS_COLUMN_LABEL,
  PREVIOUS_PAGE,
  pageLine,
  playersLabel,
  RANKED_SECTION_TITLE,
  ratedGamesLabel,
  ratedGamesWords,
  SEE_FALLBACK,
  SETTLING_SECTION_LINE,
  SETTLING_SECTION_TITLE,
  WEEK_BOARD_SENTENCE_SHORT,
  windowLabel,
} from '@/lib/board/copy';
import { type BoardSort, boardSections, DEFAULT_BOARD_SORT, sortSection } from '@/lib/board/order';
import { boardStage, sayFit, standingRows, WING_ROWS, wingSaid } from '@/lib/board/stage';
import type { BoardView as BoardModel } from '@/lib/board/types';
import { isWeekWindow, windowHref } from '@/lib/board/window';
import { Mid, Say, Slab, Standing } from '../_hall/parts';
import { Sheet } from '../_hall/Sheet';
import { Stage } from '../_hall/Stage';
import type { Scene, Tint } from '../_hall/types';
import { BoardList } from './BoardList';
import { SortSelect } from './SortSelect';
import { WindowChips } from './WindowChips';

/** Rows per page (STRATEGY §6(b): no pagination under 100). */
export const BOARD_PAGE_SIZE = 100;

/** The top of the full list: where a sort or a page change lands, so what it changed is on screen. */
const LIST_ID = 'board-list';

/** The table's light (docs/05-design.md 16.2): every desk off, a low white room, no cup. */
const DESKS_OFF: readonly Tint[] = Array.from({ length: 10 }, () => 'off' as const);

export interface BoardViewProps {
  board: BoardModel;
  viewerPuuid: string | null;
  sort: BoardSort;
  /** 1-based; clamped to the pages there are. */
  page: number;
  /** `/g/<slug>/leaderboard`. */
  path: string;
  playerHref: (puuid: string) => Route;
  /**
   * The weekly storyline (M16.5), already rendered by the page: in the sheet's header, after the slot
   * line and before the list. The page passes it on `Last week` only, and only when there is a line to show; absent,
   * the board is exactly a group without Premium's.
   */
  storyline?: ReactNode;
}

/**
 * The board, 2.0 (M14.15; STRATEGY §5, §6(b); 05-design 5.2), in the hall since M24 (16.2). A server
 * component; the client parts are the stage's handshake with the hall and the sort select's auto-submit.
 *
 * - **One number, `Rating`**, and the order on the page is the order of the printed Ratings
 *   within each section.
 * - All time: **Ranked** (numbered), then **Still settling** (unnumbered, with
 *   `settling · n/10`). A week is one list with no settling section.
 * - The sort select re-orders within each section; the settling section always stays below.
 * - Over 100 rows, links to the next and previous hundred (`?page=`).
 *
 * **The stage** is the table: one sentence about the viewer's place on the middle screen (the h1,
 * `lib/board/stage.ts`) with the three windows under it, the first eighteen rows on the wings and a
 * pillar for each. **It never follows `?sort=` or `?page=`**: a wing prints places, so it stays in the
 * board's own order and the sentence stays about that order. Sorting and paging change the full list
 * in the sheet, and land on it (`#board-list`).
 */
export function BoardView({ board, viewerPuuid, sort, page, path, playerHref, storyline }: BoardViewProps) {
  const week = isWeekWindow(board.window);
  const { ranked, settling } = boardSections(board.rows);
  const sortedRanked = sortSection(ranked, sort);
  const sortedSettling = sortSection(settling, sort);
  const all = [...sortedRanked, ...sortedSettling];
  const pages = Math.max(1, Math.ceil(all.length / BOARD_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * BOARD_PAGE_SIZE;
  const shown = all.slice(from, from + BOARD_PAGE_SIZE);
  const shownRanked = shown.filter((row) => !row.settling);
  const shownSettling = shown.filter((row) => row.settling);
  const query = sort === DEFAULT_BOARD_SORT ? {} : { sort };
  const empty = board.rows.length === 0;
  const resetDay = board.resetDay ?? null;
  // M14.70: an empty week points to last week when that had a game, else to all time.
  const fallback =
    empty && board.everRated && board.window !== 'all-time' ? (board.fallback ?? 'all-time') : null;

  const stage = boardStage(board, viewerPuuid);
  const rows = standingRows(stage.lines, viewerPuuid, playerHref);
  const scene: Scene = {
    place: 'table',
    panels: false,
    seats: DESKS_OFF,
    left: 'white',
    right: 'white',
    power: 0.12,
    mine: -1,
    cup: 0,
    pillars: stage.pillars,
  };
  const wall = <div data-fill="dark" className="st-slab" />;

  return (
    <>
      <Stage
        scene={scene}
        center={
          <Mid>
            <Say size={sayFit(stage.saying.say)}>
              {/* M14.72: the tab, the title and the h1 all say `Board`; on the stage, to a screen reader. */}
              <span className="sr-only">{`${BOARD_LABEL}: `}</span>
              {stage.saying.say}
            </Say>
            {stage.saying.line === null ? null : <p className="st-line">{stage.saying.line}</p>}
            {fallback === null ? null : (
              <Link href={windowHref(path, fallback) as Route} className="st-link">
                {SEE_FALLBACK[fallback]}
              </Link>
            )}
            <WindowChips stage path={path} selected={board.window} query={query} resetDay={resetDay} />
          </Mid>
        }
        left={
          rows.length === 0 ? (
            wall
          ) : (
            <Standing
              rows={rows.slice(0, WING_ROWS)}
              from={1}
              label={wingSaid(stage.lines.slice(0, WING_ROWS))}
            />
          )
        }
        right={
          rows.length > WING_ROWS ? (
            <Standing
              rows={rows.slice(WING_ROWS)}
              from={WING_ROWS + 1}
              label={wingSaid(stage.lines.slice(WING_ROWS))}
            />
          ) : empty || board.games === 0 ? (
            wall
          ) : (
            // Nine rows or fewer leave this wing free: it says how many games the window counted.
            <Slab
              side="R"
              big={String(board.games)}
              small={ratedGamesWords(board.games, board.window, resetDay)}
            />
          )
        }
      />

      {empty && !week ? null : (
        <Sheet
          className="flex flex-col gap-4"
          peek={
            empty ? (
              // An empty week prints its dates alone (M14.70): the stage says there are no games.
              <p className="font-sans text-base font-medium text-muted-foreground tabular-nums">
                {board.range ?? windowLabel(board.window, resetDay)}
              </p>
            ) : (
              <div id={LIST_ID} className="flex w-full scroll-mt-2 items-center justify-between gap-x-4">
                <p className="min-w-0 truncate">
                  {FULL_LIST}
                  <span className="hidden sm:inline">{`, ${playersLabel(board.rows.length)}`}</span>
                </p>
                <SortSelect action={`${path}#${LIST_ID}`} window={board.window} sort={sort} />
              </div>
            )
          }
        >
          {empty ? null : (
            <header className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h2 className="font-display text-lg leading-tight font-extrabold">
                  {windowLabel(board.window, resetDay)}
                </h2>
                {board.range === null ? (
                  // `All time` after a reset: its label already carries the date (M14.18).
                  board.games > 0 ? (
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {ratedGamesLabel(board.games)}
                    </p>
                  ) : null
                ) : (
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {board.games === 0 ? board.range : boardSlotLine(board.range, board.games)}
                  </p>
                )}
              </div>
              {storyline !== undefined && storyline !== null && board.window === 'last-week'
                ? storyline
                : null}
            </header>
          )}

          {shownRanked.length === 0 ? null : (
            <section aria-labelledby="board-ranked">
              <h3 id="board-ranked" className="sr-only">
                {RANKED_SECTION_TITLE}
              </h3>
              {week && board.window !== 'all-time' ? (
                // M14.57: the week's sorted number, named once over its column.
                <p className="flex justify-end px-(--card-pad) pb-1.5 text-2xs text-muted-foreground">
                  {POINTS_COLUMN_LABEL[board.window]}
                </p>
              ) : null}
              <BoardList
                rows={shownRanked}
                window={board.window}
                firstRank={from + 1}
                viewerPuuid={viewerPuuid}
                playerHref={playerHref}
              />
            </section>
          )}

          {shownSettling.length === 0 ? null : (
            <section aria-labelledby="board-settling" className="flex flex-col gap-2 pt-2">
              <h3 id="board-settling" className="font-display text-lg leading-tight font-extrabold">
                {SETTLING_SECTION_TITLE}
              </h3>
              <p className="text-sm text-pretty text-muted-foreground">{SETTLING_SECTION_LINE}</p>
              <BoardList
                rows={shownSettling}
                window={board.window}
                firstRank={null}
                viewerPuuid={viewerPuuid}
                playerHref={playerHref}
              />
            </section>
          )}

          {pages > 1 ? (
            <Pagination path={path} window={board.window} query={query} page={current} pages={pages} />
          ) : null}

          {board.notPlayed > 0 && !empty ? (
            <p className="text-sm text-muted-foreground">{notPlayedLine(board.notPlayed, board.window)}</p>
          ) : null}

          {week ? (
            <p className="max-w-prose text-sm text-pretty text-muted-foreground">
              {WEEK_BOARD_SENTENCE_SHORT}
            </p>
          ) : null}
        </Sheet>
      )}
    </>
  );
}

function Pagination({
  path,
  window,
  query,
  page,
  pages,
}: {
  path: string;
  window: BoardModel['window'];
  query: Record<string, string>;
  page: number;
  pages: number;
}) {
  const href = (target: number) =>
    `${windowHref(path, window, target === 1 ? query : { ...query, page: String(target) })}#${LIST_ID}` as Route;
  const link =
    'inline-flex min-h-11 items-center bg-card px-4 font-bold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
  return (
    <nav aria-label={PAGINATION_LABEL} className="flex flex-wrap items-center gap-3">
      {page > 1 ? (
        <Link href={href(page - 1)} className={link}>
          {PREVIOUS_PAGE}
        </Link>
      ) : null}
      <span className="num text-sm text-muted-foreground">{pageLine(page, pages)}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={link}>
          {NEXT_PAGE}
        </Link>
      ) : null}
    </nav>
  );
}
