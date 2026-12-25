import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EntityLink } from '@/components/links/EntityLink';
import { FairnessReceipt, PreGameReceipt } from '@/components/receipt';
import { Chip } from '@/components/ui/chip';
import { SideGlyph } from '@/components/ui/side-glyph';
import { WhyButton, WhyPanel, WhyScope } from '@/components/why/why-scope';
import { subjectFor, WhyText } from '@/components/why/why-text';
import { ACE_LABEL, MVP_LABEL } from '@/lib/board/copy';
import { oddsGapSentence } from '@/lib/breakdown/copy';
import type { GameBreakdown } from '@/lib/breakdown/load';
import type { KustomReason } from '@/lib/breakdown/read';
import {
  BACK_TO_GAMES,
  COL_CS,
  COL_DAMAGE,
  COL_GOLD,
  COL_KDA,
  COL_VISION,
  GAME_SHEET_LABEL,
  GAMES_MODE_LABELS,
  NO_VALUE,
  SCOREBOARD_LABEL,
  teamTitle,
  voidedNote,
  WON_TAG,
  YOU_WORD,
} from '@/lib/games/copy';
import type { DetailSeat, DetailTeam, GameDetailView } from '@/lib/games/detail';
import { gameStage } from '@/lib/games/stage';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { groupHref } from '@/lib/nav';
import { NO_ODDS } from '@/lib/receipt/copy';
import { SIDE_LABELS } from '@/lib/stats/copy';
import { renderWebName } from '@/lib/tonight/copy';
import { NAME_ROW_BLUE, NAME_ROW_RED } from '@/lib/tonight/screenCopy';
import { LANE_WORD } from '@/lib/tonight/words';
import { cn } from '@/lib/utils';
import { Mid, Say, saySize, Wing } from '../_hall/parts';
import { Sheet } from '../_hall/Sheet';
import { Stage } from '../_hall/Stage';
import { Delta } from './Delta';

/**
 * `/g/<slug>/games/<id>` (M14.16; STRATEGY §4.5, §4.10, §6(c)), on the hall's stage since M24
 * (docs/05-design.md 16). A 2.0 root, server-rendered.
 *
 * The first screen is the game itself: its ten players on the two wings, Blue on the left and Red on the
 * right in lane order, and one sentence in the middle, about the viewer when they played (the h1), with
 * the day, the length and the kills under it, then the odds going in (`lib/games/stage.ts`). Everything
 * else the page has slides over it in the sheet: the AI recap, the full receipt (finished variant, `How
 * the bot decided` closed), both scoreboards with MVP and ACE, and whatever the page puts under them.
 * Below 1024 the receipt comes first, then the two teams; from 1024 it sits in the rail.
 */
export function GameDetail({
  game,
  backHref,
  howHref,
  afterScoreboard,
  group,
  recap,
  admin,
  breakdown = null,
}: {
  game: GameDetailView;
  /**
   * M14.58 / M14.59: the fold's stored breakdown (`loadGameBreakdownOrNone`): each change opens to
   * say why it was that size, and the receipt names the rating's odds when they differ from the
   * bot's. `null` (a failed read, or none) leaves the changes as plain numbers.
   */
  breakdown?: GameBreakdown | null | undefined;
  backHref: string;
  howHref?: string | undefined;
  /** M14.41 (gap 5): every name, on a panel and on the scoreboard, links to its player page in this group. */
  group?: Pick<PageGroup, 'id' | 'slug'> | undefined;
  /** Under the scoreboard: `That's me` (M14.34) or the You-vs-them line (M14.35), from the page. */
  afterScoreboard?: ReactNode;
  /** M16.4: the AI recap (`components/ai/AiRecap`), first in the sheet, above the receipt and scoreboard. */
  recap?: ReactNode;
  /** M23.1: an admin's `Void game` / `Restore` (`VoidGame`), in the sheet's header; admins only. */
  admin?: ReactNode;
}) {
  const stage = gameStage(game, { group, ratingBlueWinProb: breakdown?.odds?.ratingBlueWinProb });
  const note = voidedNote(game.voidReason);
  return (
    <>
      <Stage
        scene={stage.scene}
        center={
          <Mid>
            <Say size={saySize(stage.say)}>{stage.say}</Say>
            <p className="st-line">{stage.facts}</p>
            {stage.note === null ? null : (
              <p className="st-line" data-small="">
                {stage.note}
              </p>
            )}
          </Mid>
        }
        left={<Wing side="L" rows={stage.rows.slice(0, 5)} label={NAME_ROW_BLUE} />}
        right={<Wing side="R" rows={stage.rows.slice(5, 10)} label={NAME_ROW_RED} />}
      />
      <Sheet
        className="flex flex-col gap-5"
        peek={
          <div className="flex w-full flex-wrap items-center justify-between gap-x-4">
            <p>{stage.oddsKnown ? GAME_SHEET_LABEL : SCOREBOARD_LABEL}</p>
            <Link
              prefetch="auto"
              href={backHref as Route}
              className="-me-1 inline-flex min-h-11 items-center px-1 font-sans text-base font-medium text-foreground underline underline-offset-4 hover:decoration-2"
            >
              {BACK_TO_GAMES}
            </Link>
          </div>
        }
      >
        {/* What the stage does not say: the map, why no Rating moved as its row says it, the admin's button. */}
        {game.aram || note !== null || admin != null ? (
          <header className="flex flex-col items-start gap-1">
            {game.aram || note !== null ? (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {game.aram ? <Chip>{GAMES_MODE_LABELS.aram}</Chip> : null}
                {note === null ? null : <span>{note}</span>}
              </p>
            ) : null}
            {admin}
          </header>
        ) : null}

        {recap}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_var(--rail-w)]">
          {/* A remake has no result, so no receipt (05-design.md 15.4). */}
          {game.remake ? null : (
            <div className="lg:col-start-2 lg:row-start-1">
              <GameReceipt game={game} howHref={howHref} breakdown={breakdown} />
            </div>
          )}
          <section
            aria-labelledby="scoreboard-title"
            className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1"
          >
            {/* With no odds to show, the sheet's first line is already this word. */}
            <h2
              id="scoreboard-title"
              className={stage.oddsKnown ? 'font-display text-lg leading-tight font-extrabold' : 'sr-only'}
            >
              {SCOREBOARD_LABEL}
            </h2>
            {/* A remake names no winner (05-design.md 15): neither team carries the Won tag. */}
            <TeamCard
              team={game.remake ? { ...game.blue, won: false } : game.blue}
              aram={game.aram}
              group={group}
              breakdown={breakdown}
            />
            <TeamCard
              team={game.remake ? { ...game.red, won: false } : game.red}
              aram={game.aram}
              group={group}
              breakdown={breakdown}
            />
            {afterScoreboard}
          </section>
        </div>
      </Sheet>
    </>
  );
}

function GameReceipt({
  game,
  howHref,
  breakdown,
}: {
  game: GameDetailView;
  howHref?: string | undefined;
  breakdown: GameBreakdown | null;
}) {
  const { receipt } = game;
  const odds = breakdown?.odds ?? null;
  if (receipt.kind === 'rolled') {
    return (
      <FairnessReceipt
        variant="finished"
        winner={game.winningSide}
        splits={receipt.splits}
        names={game.names}
        calibration={game.calibration}
        howHref={howHref}
        laneless={game.aram}
        oddsGap={odds === null ? null : oddsGapSentence(odds, game.winningSide)}
      />
    );
  }
  if (receipt.kind === 'pre-game') {
    return (
      <PreGameReceipt
        reason={receipt.reason}
        ratingsBefore={receipt.ratingsBefore}
        // M21.7: the kickoff record's odds first (the number shown while the game was on).
        ratingBlueWinProb={receipt.kickoffBlueWinProb ?? odds?.ratingBlueWinProb ?? null}
        winner={game.winningSide}
        rolled={receipt.rolled === null ? undefined : { splits: receipt.rolled, names: game.names }}
        calibration={game.calibration}
        howHref={howHref}
      />
    );
  }
  return <p className="bg-card p-(--card-pad) text-sm text-muted-foreground">{NO_ODDS}</p>;
}

const HEADER_FILL = {
  100: 'bg-team-blue',
  200: 'bg-team-red bg-(image:--hatch)',
} as const;

/**
 * One side's scoreboard (05-design 5.1's header, 5.2's rows): a section, an ordered list in lane order.
 * A solid card with no frame; the winner is said by its `Won` tag, never by a white edge (white is you).
 */
function TeamCard({
  team,
  aram,
  group,
  breakdown,
}: {
  team: DetailTeam;
  aram: boolean;
  group?: Pick<PageGroup, 'id' | 'slug'> | undefined;
  breakdown: GameBreakdown | null;
}) {
  const titleId = `team-${team.side}`;
  const side = team.side === 100 ? 'blue' : 'red';
  return (
    <section aria-labelledby={titleId} className="overflow-hidden bg-card">
      <header
        className={cn(
          'flex min-h-(--thead-h) items-center gap-3 pe-(--card-pad) text-on-team',
          HEADER_FILL[team.side],
        )}
      >
        <span className="flex w-(--side-block-w) shrink-0 items-center justify-center self-stretch bg-(--side-block-shade)">
          <SideGlyph side={side} className="size-4" />
        </span>
        <h3 id={titleId} className="flex-1 font-display text-xl leading-none font-black">
          <span aria-hidden="true">{SIDE_LABELS[team.side]}</span>
          <span className="sr-only">{teamTitle(team.side)}</span>
        </h3>
        <span className="num text-md font-bold">
          {team.kills}
          <span className="sr-only"> kills</span>
        </span>
        {team.won ? (
          <span className="border-[1.5px] border-current px-2 py-0.5 text-xs font-bold">{WON_TAG}</span>
        ) : null}
      </header>
      <ol>
        {team.seats.map((seat) => (
          <SeatRow
            key={seat.puuid}
            seat={seat}
            aram={aram}
            href={group === undefined ? null : groupHref(group, { page: 'player', puuid: seat.puuid })}
            reason={breakdown?.reasons.get(seat.puuid) ?? null}
          />
        ))}
      </ol>
    </section>
  );
}

/**
 * ARAM has one lane, so its seats draw no role cell (design round 1). A rated seat's change is a
 * button that opens why it was that size (M14.58) as a full row under the name, above the stats.
 */
function SeatRow({
  seat,
  aram,
  href,
  reason,
}: {
  seat: DetailSeat;
  aram: boolean;
  href: Route | null;
  reason: KustomReason | null;
}) {
  const explained = !aram && seat.delta !== null && reason !== null;
  const row = <SeatRowBody seat={seat} aram={aram} href={href} reason={explained ? reason : null} />;
  return explained ? <WhyScope>{row}</WhyScope> : row;
}

function SeatRowBody({
  seat,
  aram,
  href,
  reason,
}: {
  seat: DetailSeat;
  aram: boolean;
  href: Route | null;
  reason: KustomReason | null;
}) {
  const stats: readonly { label: string; value: string }[] = [
    { label: COL_KDA, value: seat.kda },
    { label: COL_DAMAGE, value: seat.damageLabel },
    { label: COL_GOLD, value: seat.goldLabel },
    { label: COL_CS, value: String(seat.cs) },
    { label: COL_VISION, value: seat.vision === null ? NO_VALUE : String(seat.vision) },
  ];
  return (
    <li
      className={cn(
        'grid gap-x-2 gap-y-2 border-t border-border px-(--card-pad) py-3 first:border-t-0',
        aram ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[var(--role-cell-w)_minmax(0,1fr)_auto]',
        seat.isViewer && 'bg-you-wash outline-2 -outline-offset-2 outline-you',
      )}
    >
      {aram ? null : (
        <span className="pt-1 text-2xs text-muted-foreground">
          {seat.role === null ? '' : LANE_WORD[seat.role]}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-md leading-tight font-bold [overflow-wrap:break-word]">
          {href === null ? (
            renderWebName(seat.name)
          ) : (
            // A standalone link with a 44px target (05-design 5.14): the box grows, the line does not.
            <EntityLink
              href={href}
              className="-my-3 inline-block py-3 underline decoration-1 underline-offset-3 hover:decoration-2"
            >
              {renderWebName(seat.name)}
            </EntityLink>
          )}
          {seat.isViewer ? <span className="sr-only"> ({YOU_WORD.toLowerCase()})</span> : null}
        </span>
        {seat.champion === null ? null : (
          <span className="text-xs text-muted-foreground">{seat.champion}</span>
        )}
        {seat.isViewer || seat.award !== null ? (
          <span className="flex flex-wrap gap-1.5">
            {seat.isViewer ? <Chip variant="you">{YOU_WORD}</Chip> : null}
            {seat.award === null ? null : (
              <Chip className="border-foreground bg-foreground font-bold text-card">
                {seat.award === 'mvp' ? MVP_LABEL : ACE_LABEL}
              </Chip>
            )}
          </span>
        ) : null}
      </span>
      {/* ARAM is unrated: no change and no `not rated` on every seat. */}
      {aram ? (
        <span />
      ) : reason === null ? (
        <Delta value={seat.delta} className="pt-0.5 text-sm" />
      ) : (
        <WhyButton className="-my-3 -me-1 self-start ps-1 pe-1">
          <Delta value={seat.delta} className="text-sm" />
        </WhyButton>
      )}
      {reason === null ? null : (
        <WhyPanel className="col-span-full md:col-span-2 md:col-start-2">
          <WhyText
            reason={reason}
            subject={subjectFor(seat.puuid, seat.isViewer ? seat.puuid : null, seat.name)}
          />
        </WhyPanel>
      )}
      {/* Below 768 the stats take the whole row (design round 1): five columns, each at least its widest value. */}
      <dl
        className={cn(
          'col-span-full col-start-1 grid grid-cols-[repeat(5,minmax(max-content,1fr))] gap-x-3 tabular-nums',
          aram ? null : 'md:col-span-2 md:col-start-2',
        )}
      >
        {stats.map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col">
            <dt className="text-2xs text-muted-foreground">{stat.label}</dt>
            <dd className="num text-xs whitespace-nowrap tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
