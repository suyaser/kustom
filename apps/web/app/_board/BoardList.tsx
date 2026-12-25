import type { Route } from 'next';
import { EntityLink } from '@/components/links/EntityLink';
import { NameText } from '@/components/names/name-text';
import { Chip } from '@/components/ui/chip';
import { RATING_LABEL, settlingChip, weekPointsWords } from '@/lib/board/copy';
import { rowChange } from '@/lib/board/rowChange';
import type { BoardRow } from '@/lib/board/types';
import type { WindowKind } from '@/lib/night';
import { cn } from '@/lib/utils';
import { RatingDelta } from './RatingDelta';
import { RecordLine } from './RecordLine';

/**
 * One section of the board (05-design 5.2): an `<ol>` for the ranked rows, a `<ul>` for the
 * settling rows (unnumbered). **The whole row is one link** to the player page: no `<details>`, no
 * link inside a toggle, no inline game list (the audit's 13k-px board).
 *
 * In the hall's sheet (M24, docs/05-design.md 16.4): one solid surface with no outer line, type a step
 * up, and from 1024 one line a row in four columns (place, name, record, number), the way a wing of
 * the stage reads. The settling rows keep the place column, empty, so the names stay in one line.
 */
export function BoardList({
  rows,
  firstRank,
  viewerPuuid,
  playerHref,
  window = 'all-time',
}: {
  rows: readonly BoardRow[];
  /** The board's window: a week row's points say which week to a screen reader (05-design 11.4). */
  window?: WindowKind;
  /** The first row's rank, or `null` for the settling section (no numbers). */
  firstRank: number | null;
  viewerPuuid: string | null;
  playerHref: (puuid: string) => Route;
}) {
  const List = firstRank === null ? 'ul' : 'ol';
  return (
    <List className="flex flex-col bg-card" {...(firstRank === null ? {} : { start: firstRank })}>
      {rows.map((row, index) => (
        <li key={row.puuid} className="border-t border-border first:border-t-0">
          <Row
            row={row}
            rank={firstRank === null ? null : firstRank + index}
            you={row.puuid === viewerPuuid}
            href={playerHref(row.puuid)}
            window={window === 'all-time' ? null : window}
          />
        </li>
      ))}
    </List>
  );
}

function Row({
  row,
  rank,
  you,
  href,
  window,
}: {
  row: BoardRow;
  rank: number | null;
  you: boolean;
  href: Route;
  window: Exclude<WindowKind, 'all-time'> | null;
}) {
  const delta = rowChange(row);
  // M14.57: a week row's big number is its net points (the sorted one); the all-time Rating sits
  // small under it. All time keeps the Rating big and the climb under it.
  const week = row.points !== null;
  return (
    <EntityLink
      href={href}
      className={cn(
        'grid min-h-16 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-(--card-pad) py-3',
        'lg:grid-cols-[3rem_minmax(0,5fr)_minmax(0,4fr)_auto] lg:gap-x-5',
        'touch-manipulation transition-colors duration-(--dur-fast) ease-out hover:bg-accent active:bg-accent',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        you && 'bg-you-wash outline-2 -outline-offset-2 outline-you',
      )}
    >
      <span
        className={cn(
          'num text-base text-muted-foreground',
          rank !== null && rank <= 3 && 'font-display text-lg font-black text-foreground font-stretch-70%',
        )}
      >
        {rank === null ? null : (
          <>
            <span aria-hidden="true">{rank}</span>
            <span className="sr-only">{`Rank ${rank}, `}</span>
          </>
        )}
      </span>
      {/* From 1024 the name and the record are two columns of the row's own grid. */}
      <span className="flex min-w-0 flex-col gap-1 lg:contents">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-md font-bold [overflow-wrap:anywhere]">
            <NameText name={row.name} suffix={row.nameSuffix} />
          </span>
          {you ? <Chip variant="you">You</Chip> : null}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <RecordLine games={row.games} wins={row.wins} losses={row.losses} joiner="comma" />
          {row.settling || row.settlingChip ? (
            <Chip variant="settling">{settlingChip(row.ratedGames)}</Chip>
          ) : null}
          {row.awards.map((award) => (
            <Chip key={award}>{award}</Chip>
          ))}
        </span>
      </span>
      {week && row.points !== null ? (
        // 05-design 11.4: the week points lead (4ch), the all-time Rating under them small and
        // muted, with no all-time change on the row.
        <span className="flex flex-col items-end gap-0.5 text-end">
          <RatingDelta
            delta={row.points}
            width="points"
            {...(window === null ? {} : { spoken: weekPointsWords(row.points, window) })}
            className="text-lg font-stretch-85%"
          />
          <span className="num text-sm whitespace-nowrap text-muted-foreground font-stretch-85%">
            {row.rating}
            <span className="sr-only">{` ${RATING_LABEL}`}</span>
          </span>
        </span>
      ) : (
        <span className="flex flex-col items-end gap-0.5 text-end">
          <span className="num text-lg font-semibold whitespace-nowrap font-stretch-85%">
            {row.rating}
            <span className="sr-only">{` ${RATING_LABEL}`}</span>
          </span>
          {delta === null ? null : <RatingDelta delta={delta} className="text-sm" />}
        </span>
      )}
    </EntityLink>
  );
}
