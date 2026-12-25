import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { WINDOW_EMPTY, WINDOW_LABELS, windowSlotLine } from '@/lib/board/copy';
import { WINDOW_ORDER } from '@/lib/board/window';
import { GAMES_MODE_LABELS } from '@/lib/games/copy';
import type { QueueKind } from '@/lib/games/queue';
import type { WindowKind } from '@/lib/night';
import {
  capLine,
  MODE_PICKER_LABEL,
  SEE_ALL_TIME,
  STATS_LABEL,
  type StatsSegment,
  WINDOW_PICKER_LABEL,
} from '@/lib/stats/copy';
import { SegLinks } from '../_games/SegLinks';
import { Sheet } from '../_hall/Sheet';
import { PlainStage, SegmentChoice } from './StatsStage';

/**
 * The Stats tab's frame (M14.17; the hall since M24, docs/05-design.md 16.3 and 16.4). First the stage:
 * the segment's one answer, with the three segments as links on it (`aria-current`, 05-design 5.0). Then
 * the sheet over it: the windows in its first line, the map chips on the two segments that have them, the
 * window's slot line, and the segment's body. Every control is a link, so the page works with no
 * JavaScript and every state has a URL.
 *
 * The page's h1 is on the stage. A window with no counted game puts its own empty sentence there, and
 * draws no body (05-design 5.7: one sentence, at most one action).
 */
export interface StatsFrameProps {
  segment: StatsSegment;
  /** `href` for each segment, carrying `?window=` (and the mode between Records and Champions). */
  segmentHref: (segment: StatsSegment) => string;
  window: WindowKind;
  windowHref: (window: WindowKind) => string;
  /** Absent on 1v1, which is Rift only. */
  mode?: { selected: QueueKind; href: (mode: QueueKind) => string } | undefined;
  /** `null` for a window with no counted game: the stage prints the window's empty sentence. */
  range: string | null;
  games: number;
  capped: boolean;
  cap: number;
  /** A line under the slot (Records' awards-pending sentence). */
  hint?: string | null | undefined;
  /**
   * The segment's stage (`RecordsStage`, `ChampionsStage`, `VersusStage`). Left out, or on an empty
   * window, the frame puts up a plain one, so the page always has its h1.
   */
  stage?: ReactNode;
  children: ReactNode;
}

export function StatsFrame(props: StatsFrameProps) {
  const empty = props.range === null;
  const seg = <SegmentChoice segment={props.segment} href={props.segmentHref} />;
  return (
    <>
      {empty ? (
        <PlainStage
          segment={props.segment}
          seg={seg}
          say={WINDOW_EMPTY[props.window]}
          action={
            props.window === 'all-time' ? null : (
              <Link prefetch="auto" href={props.windowHref('all-time') as Route} className="st-link">
                {SEE_ALL_TIME}
              </Link>
            )
          }
        />
      ) : (
        (props.stage ?? <PlainStage segment={props.segment} seg={seg} say={STATS_LABEL} />)
      )}
      <Sheet
        peek={
          <div className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 pb-2 font-sans text-sm font-medium md:pb-0">
            {/* The first row is the peek: as tall as it, so the windows sit in the middle of the line. */}
            <div className="flex min-h-(--peek) w-full items-center md:w-auto">
              <SegLinks
                label={WINDOW_PICKER_LABEL}
                className="w-full md:w-[22rem]"
                items={WINDOW_ORDER.map((window) => ({
                  label: WINDOW_LABELS[window],
                  href: props.windowHref(window),
                  current: props.window === window,
                }))}
              />
            </div>
            {props.mode === undefined ? null : (
              <SegLinks
                label={MODE_PICKER_LABEL}
                className="w-44"
                items={(['sr', 'aram'] as const).map((mode) => ({
                  label: GAMES_MODE_LABELS[mode],
                  href: props.mode?.href(mode) ?? '',
                  current: props.mode?.selected === mode,
                }))}
              />
            )}
            {empty ? null : (
              // The board's slot line: the range and the count in the text face, the numbers in mono.
              // The window's own name is the chip that is on.
              <p className="min-w-0 text-pretty text-muted-foreground">
                <MonoNumbers text={windowSlotLine(props.range as string, props.games)} />
              </p>
            )}
          </div>
        }
      >
        {props.hint ? <p className="pb-3 text-sm text-pretty text-muted-foreground">{props.hint}</p> : null}
        {props.capped ? <p className="pb-3 text-sm text-muted-foreground">{capLine(props.cap)}</p> : null}
        {/* Sections flow into two columns from 1024 (the Records ruling; all three since M24). */}
        {empty ? null : <div className="lg:columns-2 lg:gap-5">{props.children}</div>}
      </Sheet>
    </>
  );
}

/** Digits in mono, words in the text face (05-design 4): `first game 3 Oct 2026 · 8 games`. */
function MonoNumbers({ text }: { text: string }) {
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
