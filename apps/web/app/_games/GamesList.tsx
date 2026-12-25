import type { Calibration } from '@customs/core';
import type { Route } from 'next';
import Link from 'next/link';
import { EntityLink } from '@/components/links/EntityLink';
import { CompactReceipt } from '@/components/receipt';
import { RichText } from '@/components/receipt/parts';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { NumText } from '@/components/ui/num-text';
import {
  BLUE_WINS_LABEL,
  DATE_FILTER_LABEL,
  EVERYONE_LABEL,
  GAMES_MODE_LABELS,
  GAMES_WINDOW_LABELS,
  gamesCount,
  MODE_FILTER_LABEL,
  NEWER_PAGE,
  NO_GAMES_MATCH,
  NO_GAMES_MATCH_LINE,
  NO_GAMES_MATCH_SAY,
  NO_GAMES_YET,
  NO_GAMES_YET_LINE,
  NO_GAMES_YET_SAY,
  OLDER_PAGE,
  PAGES_LABEL,
  PLAYER_FILTER_LABEL,
  PLAYER_FILTER_SUBMIT,
  pageOf,
  RED_WINS_LABEL,
  REMAKE,
  resultForWinner,
  rowResult,
  SEE_ALL_DATES,
  scoreHeard,
  scoreSaid,
  showingFocus,
  YOU_WORD,
} from '@/lib/games/copy';
import { GAMES_WINDOW_CHIPS, type GamesFilters, gamesListHref } from '@/lib/games/filters';
import type { GameListItem, GameRowLine, GamesListView } from '@/lib/games/list';
import { listStage } from '@/lib/games/stage';
import {
  CALIBRATION_FOLLOW_UP,
  CALIBRATION_MIN_GAMES,
  calibrationLineParts,
  calibrationTooFewParts,
} from '@/lib/receipt/copy';
import { LANE_WORD } from '@/lib/tonight/words';
import { cn } from '@/lib/utils';
import { Mid, Say, Wing } from '../_hall/parts';
import { Sheet } from '../_hall/Sheet';
import { Stage } from '../_hall/Stage';
import { Delta } from './Delta';

/**
 * `/g/<slug>/games` (M14.16; STRATEGY §6(c); docs/05-design.md 5.2 history variant), on the hall's
 * stage since M24 (docs/05-design.md 16). A 2.0 root, server-rendered, no client JavaScript of its own:
 * the filters are links and one GET form, the rows are links to the game page, and the pages are links.
 *
 * The first screen is the score of the games on this page: how many Blue won and how many Red (the h1),
 * with the last five each side won on its wing, every panel a link to its game, and the date filter
 * under the score. The list itself, whole, is in the sheet (`lib/games/stage.ts` for the pure half).
 */
export function GamesList({ view, base }: { view: GamesListView; base: string }) {
  const { filters } = view;
  const at = (change: Partial<GamesFilters>): string =>
    gamesListHref(base, { ...filters, page: 1, ...change });
  const stage = listStage(view, base);
  const seeAll = filters.window === 'all-time' ? null : at({ window: 'all-time' });

  return (
    <>
      <Stage
        scene={stage.scene}
        center={
          <Mid>
            {stage.counted === null ? (
              <>
                <Say size="xl">{view.groupHasGames ? NO_GAMES_MATCH_SAY : NO_GAMES_YET_SAY}</Say>
                <p className="st-line">{view.groupHasGames ? NO_GAMES_MATCH_LINE : NO_GAMES_YET_LINE}</p>
              </>
            ) : (
              <>
                <Say size="score">
                  <span aria-hidden="true">{scoreSaid(stage.blue, stage.red)}</span>
                  <span className="sr-only">{scoreHeard(stage.blue, stage.red)}</span>
                </Say>
                <p className="st-line">{stage.counted}</p>
                {stage.yours === null ? null : (
                  <p className="st-line" data-small="">
                    {stage.yours}
                  </p>
                )}
              </>
            )}
            {/* The one control: which nights. Links, so it works with no JavaScript and survives a reload. */}
            <nav aria-label={DATE_FILTER_LABEL} className="st-seg">
              {GAMES_WINDOW_CHIPS.map((window) => (
                <Link
                  key={window}
                  prefetch="auto"
                  href={at({ window }) as Route}
                  aria-current={filters.window === window ? 'page' : undefined}
                >
                  {GAMES_WINDOW_LABELS[window]}
                </Link>
              ))}
            </nav>
          </Mid>
        }
        left={<Wing side="L" rows={stage.rows.slice(0, 5)} label={BLUE_WINS_LABEL} />}
        right={<Wing side="R" rows={stage.rows.slice(5, 10)} label={RED_WINS_LABEL} />}
      />
      <Sheet
        className="lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail-w)] lg:items-start lg:gap-5"
        peek={
          <div className="flex w-full items-center gap-2 font-sans md:gap-3">
            <nav aria-label={MODE_FILTER_LABEL} className="flex shrink-0 gap-1">
              {(['sr', 'aram'] as const).map((mode) => (
                <Link
                  key={mode}
                  prefetch="auto"
                  href={at({ mode }) as Route}
                  aria-current={filters.mode === mode ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-center bg-raised px-2.5 text-xs font-bold text-foreground no-underline md:px-4 md:text-base',
                    'touch-manipulation transition-colors duration-(--dur-fast) ease-out hover:bg-border',
                    'aria-[current=page]:bg-foreground aria-[current=page]:text-background aria-[current=page]:hover:bg-foreground',
                  )}
                >
                  {GAMES_MODE_LABELS[mode]}
                </Link>
              ))}
            </nav>
            <PlayerFilter view={view} base={base} />
          </div>
        }
      >
        {/* STRATEGY §4.8: the bot's record leads the list on a phone, and stands beside it from 1024. */}
        <div className="mb-5 bg-card p-(--card-pad) lg:col-start-2 lg:row-start-1 lg:mb-0">
          <CalibrationLine calibration={view.calibration} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-lg leading-tight font-extrabold">
              <CountText text={gamesCount(view.total)} />
            </h2>
            {view.focusName === null ? null : (
              <p className="text-sm text-muted-foreground">{showingFocus(view.focusName)}</p>
            )}
          </div>

          {view.items.length === 0 ? (
            <EmptyList view={view} seeAll={seeAll} />
          ) : (
            <ul className="border-y border-border">
              {view.items.map((item) => (
                <GameRow key={item.id} item={item} href={`${base}/${encodeURIComponent(item.id)}`} />
              ))}
            </ul>
          )}

          {view.pages > 1 ? <Pagination view={view} base={base} /> : null}
        </div>
      </Sheet>
    </>
  );
}

/** STRATEGY §4.8 at the top of the list: the line from 20 games, the count before that. */
export function CalibrationLine({ calibration }: { calibration: Calibration }) {
  const { n, favoredWon, actualPct, expectedPct } = calibration;
  if (n < CALIBRATION_MIN_GAMES || actualPct === null || expectedPct === null) {
    return (
      <p className="text-sm text-pretty text-muted-foreground">
        <RichText rich={calibrationTooFewParts(n)} />
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-pretty">
        <RichText rich={calibrationLineParts(n, favoredWon, actualPct, expectedPct)} />
      </p>
      <p className="text-xs text-pretty text-muted-foreground">{CALIBRATION_FOLLOW_UP}</p>
    </div>
  );
}

/**
 * A GET form: the native select (05-design 5.0) and a submit, so it works with no JavaScript. It shares the
 * sheet's first line with the map links, so its label is read out and not drawn: `Everyone` says it.
 */
function PlayerFilter({ view, base }: { view: GamesListView; base: string }) {
  const { filters } = view;
  return (
    <form method="get" action={base} className="flex min-w-0 flex-1 items-center gap-2 md:max-w-md">
      <label htmlFor="games-player" className="sr-only">
        {PLAYER_FILTER_LABEL}
      </label>
      <input type="hidden" name="window" value={filters.window} />
      {filters.mode === 'aram' ? <input type="hidden" name="mode" value="aram" /> : null}
      <NativeSelect id="games-player" name="player" defaultValue={filters.player ?? ''} className="flex-1">
        <NativeSelectOption value="">{EVERYONE_LABEL}</NativeSelectOption>
        {view.members.map((member) => (
          <NativeSelectOption key={member.puuid} value={member.puuid}>
            {member.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button type="submit" variant="secondary" className="px-3 md:px-4">
        {PLAYER_FILTER_SUBMIT}
      </Button>
    </form>
  );
}

function EmptyList({ view, seeAll }: { view: GamesListView; seeAll: string | null }) {
  return (
    <div className="flex flex-col items-start gap-3 bg-card p-(--card-pad)">
      <p className="text-base">{view.groupHasGames ? NO_GAMES_MATCH : NO_GAMES_YET}</p>
      {view.groupHasGames && seeAll !== null ? (
        <Button asChild variant="secondary">
          <Link prefetch="auto" href={seeAll as Route}>
            {SEE_ALL_DATES}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

/** The winner as a word in its side's colour (05-design.md 16: the side is said, and shown). */
const SIDE_INK = { 100: 'text-team-blue-ink', 200: 'text-team-red-ink' } as const;

/** One game: one link, the whole row (05-design 5.2). No box: a rule between two games is enough. */
export function GameRow({ item, href }: { item: GameListItem; href: string }) {
  return (
    <li className="border-t border-border first:border-t-0">
      <EntityLink
        href={href as Route}
        className={cn(
          '-mx-2 flex min-h-(--row-min-h) flex-col gap-1.5 px-2 py-4 text-foreground no-underline',
          'touch-manipulation transition-colors duration-(--dur-fast) ease-out hover:bg-accent active:bg-accent',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        )}
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <span className={cn('text-md font-bold', item.remake ? null : SIDE_INK[item.winningSide])}>
            {item.remake ? REMAKE : resultForWinner(item.winningSide)}
          </span>
          <span className="text-xs text-muted-foreground">
            <NumText text={`${item.dateLabel}, ${item.durationLabel}`} />
          </span>
        </span>
        <RowOdds item={item} />
        {item.ruleNote === null ? null : (
          <span className="text-sm text-muted-foreground">{item.ruleNote}</span>
        )}
        {item.lines.map((line) => (
          <RowLine key={line.who} line={line} aram={item.aram} remake={item.remake} />
        ))}
      </EntityLink>
    </li>
  );
}

function RowOdds({ item }: { item: GameListItem }) {
  // A remake has no result, so no odds line (05-design.md 15.4).
  if (item.remake) return null;
  const { odds } = item;
  if (odds === null) {
    return item.aram ? (
      <span className="flex">
        <Chip>{GAMES_MODE_LABELS.aram}</Chip>
      </span>
    ) : null;
  }
  return odds.kind === 'rolled' ? (
    <CompactReceipt
      winner={item.winningSide}
      blueWinProb={odds.blueWinProb}
      rank={odds.rank}
      aram={item.aram}
      winnerInTitle
      className="text-xs"
    />
  ) : (
    <CompactReceipt
      winner={item.winningSide}
      ratingsBefore={odds.ratingsBefore}
      ratingBlueWinProb={odds.kickoffBlueWinProb ?? null}
      aram={item.aram}
      winnerInTitle
      className="text-xs"
    />
  );
}

/**
 * The viewer's (or the filtered player's) own game, on two lines (design round 1): who, how it went for
 * them and the rating change first, then champion, lane and KDA. A remake names no winner (05-design.md
 * 15), so its line is the name alone.
 */
function RowLine({ line, aram, remake }: { line: GameRowLine; aram: boolean; remake: boolean }) {
  const who = line.who === 'you' ? YOU_WORD : line.name;
  const played = [line.champion, line.role === null ? null : LANE_WORD[line.role]].filter(
    (part): part is string => part !== null,
  );
  return (
    <span className="flex flex-col gap-0.5 text-sm">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b className="font-bold [overflow-wrap:break-word]">{remake ? who : rowResult(who, line.won)}</b>
        {aram ? null : <Delta value={line.delta} />}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
        {played.length === 0 ? null : <span>{played.join(', ')}</span>}
        <span className="num text-foreground">{line.kda}</span>
      </span>
    </span>
  );
}

function Pagination({ view, base }: { view: GamesListView; base: string }) {
  const { filters, pages } = view;
  const newer = filters.page > 1 ? gamesListHref(base, { ...filters, page: filters.page - 1 }) : null;
  const older = filters.page < pages ? gamesListHref(base, { ...filters, page: filters.page + 1 }) : null;
  return (
    <nav aria-label={PAGES_LABEL} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <span className="flex justify-start">
        {newer === null ? null : (
          <Button asChild variant="outline">
            <Link prefetch="auto" href={newer as Route} rel="prev">
              {NEWER_PAGE}
            </Link>
          </Button>
        )}
      </span>
      <span className="text-sm text-muted-foreground">
        <CountText text={pageOf(filters.page, pages)} />
      </span>
      <span className="flex justify-end">
        {older === null ? null : (
          <Button asChild variant="outline">
            <Link prefetch="auto" href={older as Route} rel="next">
              {OLDER_PAGE}
            </Link>
          </Button>
        )}
      </span>
    </nav>
  );
}

/** Numbers mono, words in the text face (design round 1): `36 games`, `Page 1 of 2`. */
function CountText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\d+)/).map((part, i) =>
        /^\d+$/.test(part) ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: positional parts of one fixed string
          <span key={i} className="num">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
