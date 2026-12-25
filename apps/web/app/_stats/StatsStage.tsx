import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EntityLink } from '@/components/links/EntityLink';
import { PAIR_BEFORE, PAIR_NEXT, SEGMENT_LABELS, SEGMENTS_LABEL, type StatsSegment } from '@/lib/stats/copy';
import { MOST_BANNED_TITLE, MOST_PICKED_TITLE } from '@/lib/stats/funCopy';
import {
  blankWing,
  championsStage,
  fitSay,
  quietScene,
  recordsScene,
  type StageLinks,
  versusStage,
} from '@/lib/stats/stage';
import type { FunFactsView } from '@/lib/stats/types';
import { PICK_HEADING, PICK_LEFT, PICK_RIGHT } from '@/lib/versus/copy';
import type { VersusView } from '@/lib/versus/types';
import { Mid, Say, Wing } from '../_hall/parts';
import { Stage } from '../_hall/Stage';
import { Caret } from './Caret';

/**
 * The Stats tab's first screen on Champions and 1v1, and the plain stage of a window with nothing in it
 * (docs/05-design.md 16.3, M24). Server components: what they say is `lib/stats/stage.ts`'s, and every
 * control on them is a link, so each works with no JavaScript. Records' plaque steps, so it is the one
 * client leaf (`RecordsStage`).
 */

const SEGMENTS: readonly StatsSegment[] = ['records', 'champions', 'versus'];

/**
 * Records, Champions, 1v1: the tab's three views as links on the stage (`.st-seg`), the one that is on
 * marked `aria-current`. The same three URLs the frame's control had, `?window=` carried.
 */
export function SegmentChoice({
  segment,
  href,
}: {
  segment: StatsSegment;
  href: (segment: StatsSegment) => string;
}) {
  return (
    <nav className="st-seg" aria-label={SEGMENTS_LABEL}>
      {SEGMENTS.map((one) => (
        <Link
          key={one}
          prefetch="auto"
          href={href(one) as Route}
          aria-current={one === segment ? 'page' : undefined}
        >
          {SEGMENT_LABELS[one]}
        </Link>
      ))}
    </nav>
  );
}

/** What each wing is called when it is read out, by segment. */
const WING_LABELS: Readonly<Record<Exclude<StatsSegment, 'records'>, { left: string; right: string }>> = {
  champions: { left: MOST_PICKED_TITLE, right: MOST_BANNED_TITLE },
  versus: { left: PICK_LEFT, right: PICK_RIGHT },
};

/** Champions: the five most picked on the left wing, the five most banned on the right. */
export function ChampionsStage({
  fun,
  viewerPuuid,
  seg,
}: {
  fun: Pick<FunFactsView, 'games' | 'fearBans' | 'mostBanned' | 'mostPicked' | 'pools'>;
  viewerPuuid: string | null;
  seg: ReactNode;
}) {
  const stage = championsStage(fun, viewerPuuid);
  return (
    <Stage
      scene={stage.scene}
      center={
        <Mid>
          {seg}
          <Say size={fitSay(stage.say)}>{stage.say}</Say>
          {stage.line === null ? null : <p className="st-line">{stage.line}</p>}
          {stage.small === null ? null : (
            <p className="st-line" data-small="">
              {stage.small}
            </p>
          )}
        </Mid>
      }
      left={<Wing side="L" rows={stage.left} label={WING_LABELS.champions.left} />}
      right={<Wing side="R" rows={stage.right} label={WING_LABELS.champions.right} />}
    />
  );
}

/**
 * 1v1: the two rivals lit at their lane's row, the score between them. The pair is the URL's (`?a=&b=`);
 * the step's two arrows are links to the pair before and the next one.
 */
export function VersusStage({
  versus,
  viewerPuuid,
  links,
  pairHref,
  seg,
}: {
  versus: VersusView;
  viewerPuuid: string | null;
  links: Pick<StageLinks, 'player'>;
  /** This segment's URL with these two picked. */
  pairHref: (a: string, b: string) => string;
  seg: ReactNode;
}) {
  const stage = versusStage(versus, viewerPuuid, links);
  const words = stage.words ?? '';
  return (
    <Stage
      scene={stage.scene}
      center={
        <Mid>
          {seg}
          {stage.score === null ? (
            <Say size={fitSay(words)}>{words}</Say>
          ) : (
            // The screen shows the score; the two names beside it are on the wings, and read out here.
            <Say size={stage.score.length > 7 ? 'xl' : 'score'}>
              <span className="sr-only">{stage.pair?.a} </span>
              {stage.score}
              <span className="sr-only"> {stage.pair?.b}</span>
            </Say>
          )}
          {stage.line === null ? null : <p className="st-line">{stage.line}</p>}
          {stage.step === null ? (
            stage.pair === null ? (
              <a href="#pick" className="st-link">
                {PICK_HEADING}
              </a>
            ) : null
          ) : (
            <div className="st-step">
              <EntityLink href={pairHref(...stage.step.before) as Route} aria-label={PAIR_BEFORE}>
                <Caret to="left" />
              </EntityLink>
              <span className="st-count">{stage.step.label}</span>
              <EntityLink href={pairHref(...stage.step.next) as Route} aria-label={PAIR_NEXT}>
                <Caret to="right" />
              </EntityLink>
            </div>
          )}
        </Mid>
      }
      left={<Wing side="L" rows={stage.rows.slice(0, 5)} label={WING_LABELS.versus.left} />}
      right={<Wing side="R" rows={stage.rows.slice(5, 10)} label={WING_LABELS.versus.right} />}
    />
  );
}

/**
 * A window with nothing to put up: one plain sentence where the answer would be, the way out under it,
 * and the segment choice. Records keeps its place at the cup; the other two keep the three screens, dark.
 */
export function PlainStage({
  segment,
  seg,
  say,
  action,
}: {
  segment: StatsSegment;
  seg: ReactNode;
  say: string;
  action?: ReactNode;
}) {
  if (segment === 'records') {
    return (
      <Stage
        scene={recordsScene()}
        plaque={
          <div className="st-plaque">
            {seg}
            <div className="st-engrave">
              <Say size="m">{say}</Say>
            </div>
            {action}
          </div>
        }
      />
    );
  }
  return (
    <Stage
      scene={quietScene()}
      center={
        <Mid>
          {seg}
          <Say size={fitSay(say)}>{say}</Say>
          {action}
        </Mid>
      }
      left={<Wing side="L" rows={blankWing()} label={WING_LABELS[segment].left} />}
      right={<Wing side="R" rows={blankWing()} label={WING_LABELS[segment].right} />}
    />
  );
}
