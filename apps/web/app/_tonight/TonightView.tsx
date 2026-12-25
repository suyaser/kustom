import { type Calibration, displayKustom, lockRated, nextRated, ruleOf } from '@customs/core';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FairnessReceipt, PreGameReceipt } from '@/components/receipt';
import type { BoardRow, EmptyWindowFallback } from '@/lib/board/types';
import { oddsGapSentence } from '@/lib/breakdown/copy';
import type { GameBreakdown } from '@/lib/breakdown/load';
import { fearlessWhatsOpen } from '@/lib/fearless/copy';
import { isRemake } from '@/lib/games/remake';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { isActiveLobbyStatus, PLAYERS_PER_GAME } from '@/lib/lobbyRules';
import {
  classFacts,
  modeCardView,
  regionFacts,
  selectValue,
  showsFearlessPool,
  tooFewOpen,
  unplayableRules,
} from '@/lib/mode/card';
import { modeCardKey } from '@/lib/mode/cardKey';
import { championTable } from '@/lib/mode/champions';
import type { ModeSlice } from '@/lib/mode/clientStore';
import { MODE_ANSWER_LINK_ID, modePanelHref } from '@/lib/mode/hrefs';
import {
  isRule,
  MIRROR_HOST_FILLING_REST,
  MIRROR_HOST_IDLE_REST,
  MIRROR_HOST_LEAD,
  ruleLaneLabel,
} from '@/lib/mode/ruleCopy';
import { ruleChosenNotice } from '@/lib/mode/ruleNotices';
import type { ModeSpeech } from '@/lib/mode/speech';
import { missingRow } from '@/lib/mode/state';
import { bannedByGame, normalNoteFactsOf } from '@/lib/mode/view';
import type { MysteryPageState } from '@/lib/mystery/service';
import { groupHome, groupHref } from '@/lib/nav';
import { displayDelta } from '@/lib/ratingDisplay';
import { NO_ODDS } from '@/lib/receipt/copy';
import { beforeTheGame, nightMoment, tabState } from '@/lib/tonight/away';
import {
  adminNames,
  IDLE_SENTENCE,
  MISSED_INVITE_END,
  MISSED_INVITE_LEAD,
  MISSED_INVITE_PASSWORD,
  NAMELESS_HINT,
  noKustomRunningLine,
  PICK_YOURSELF_TITLE,
  ROLL_HINT,
  rollAdminHint,
  waitingOnRoll,
} from '@/lib/tonight/copy';
import { swappedRun, viewerKickoffSeat } from '@/lib/tonight/kickoff';
import type { LastGame } from '@/lib/tonight/lastGame';
import { otherLobbyBans } from '@/lib/tonight/otherBans';
import { tonightPanels } from '@/lib/tonight/panels';
import { tonightSaying } from '@/lib/tonight/saying';
import {
  announcement,
  gameNumber,
  noMainCount,
  offRoleSeats,
  receiptNames,
  resultReceipt,
  viewerRegionSide,
  viewerSeat,
} from '@/lib/tonight/screen';
import {
  EMPTY_GROUP_MEMBER,
  FULL_SCOREBOARD,
  LAST_GAME_BLUE,
  LAST_GAME_RED,
  LEFT_CHAIRS,
  NAME_ROW_BLUE,
  NAME_ROW_RED,
  RIGHT_CHAIRS,
  stripDateLine,
  wouldSitOutLine,
} from '@/lib/tonight/screenCopy';
import { selectedTable } from '@/lib/tonight/selection';
import type { SitOutRule } from '@/lib/tonight/sitOut';
import {
  anySeatOnTheWrongSide,
  hasNamelessRow,
  lobbyAround,
  rollStage,
  tonightHeader,
  tonightState,
} from '@/lib/tonight/state';
import {
  lobbiesDateLine,
  lobbyChips,
  tableLabels,
  tileLabel,
  UNWATCHED_IN_GAME,
  UNWATCHED_LEAD,
  UNWATCHED_REST,
} from '@/lib/tonight/switcher';
import type {
  KickoffSeatView,
  KickoffView,
  LobbyView,
  MemberView,
  PlayerName,
  ResultView,
  TeamsView,
  TonightSnapshot,
  TonightState,
} from '@/lib/tonight/types';
import { type ViewerState, viewerIsAdmin, viewerPuuid } from '@/lib/tonight/viewer';
import type { YourNight as YourNightData } from '@/lib/tonight/yourNight';
import { pitchDismissedFor } from '@/lib/versus/pitchDismiss';
import { VersusPitch } from '../_board/VersusPitch';
import { Mid, Say, saySize } from '../_hall/parts';
import { Sheet } from '../_hall/Sheet';
import { MirrorNext } from '../_mode/MirrorNext';
import { ModeCard, type ModeCardLive, type ModeCardVariant } from '../_mode/ModeCard';
import { ModeSaid } from '../_mode/ModeSaid';
import { ruleLineOf } from '../_mode/RuleLine';
import { Announcer } from './Announcer';
import { AwaySignals } from './AwaySignals';
import { AwardLine, DailyCard, EmptyGroup, LastGameCard, SitOutCard, TopFive } from './Cards';
import { Elapsed } from './Elapsed';
import { KeepOnTop } from './KeepOnTop';
import { LiveTag } from './LiveTag';
import { LobbySwitcher } from './LobbySwitcher';
import { PingMe } from './PingMe';
import { RerollControl } from './RerollControl';
import { LaneTonight, RoleTonight } from './RoleTonight';
import { RollControl } from './RollControl';
import { Roster } from './Roster';
import { SideLine } from './SideLine';
import { Tape } from './Tape';
import { TeamCard, type TeamSeat } from './TeamCard';
import { type NightStep, TonightStage } from './TonightStage';
import { YourNight } from './YourNight';

/**
 * The tonight page, Kustom 2.0 (M14.9; redesign/STRATEGY.md §6(a), docs/05-design.md 5.1 to 5.15; the
 * hall since M24, 16.2).
 *
 * **A server component and a pure function of its props**: one snapshot, who is looking, and the
 * server-only reads beside it (the last game, the calibration, who would sit out). Every state is a
 * fixture test, and every Realtime event re-renders this on the server (`TonightLive`), so the
 * receipt, the poster, the tape and the rail never ship as client code. The client islands are the
 * controls (roll, reroll, role), the live tag, the timer and `joined just now`.
 *
 * First the stage: ten panels, and the middle screen with the one sentence for this viewer (the h1,
 * `lib/tonight/saying.ts`), at most two lines and this viewer's one press. Then the sheet over it: one
 * primary block chosen from `lobbies.status` (`tonightState`) and the secondary cards. Below 1024 one
 * column; from 1024 a main column and a 340px rail.
 */
export interface TonightViewProps {
  snapshot: TonightSnapshot;
  viewer: ViewerState;
  group: PageGroup;
  /** This week's top five (the leaderboard's default window). */
  topPlayers: readonly BoardRow[];
  /** M14.70: where an empty `Top this week` points (`See last week` / `See all time`). */
  topFallback?: EmptyWindowFallback | null | undefined;
  mystery?: MysteryPageState | null | undefined;
  /** The admins' names, for `Waiting on … to roll the teams.` at ten or more. */
  admins?: readonly PlayerName[] | undefined;
  /** Idle only: the group's last game; `null` is "never played", `undefined` is "not known". */
  lastGame?: LastGame | null | undefined;
  /** `Fri 2 Oct`: the last game's day, formatted on the server. */
  lastGameDate?: string | undefined;
  /** The group's calibration (M14.4), for `How the bot decided`; absent leaves the line out. */
  calibration?: Calibration | null | undefined;
  /** Filling past ten: who the rotation would sit, first first (puuids). */
  wouldSitOut?: readonly string[] | null | undefined;
  /** Balanced and in game with somebody sitting: why (`loadSitOutRuleOrNone`, M14.41). */
  sitOutRule?: SitOutRule | null | undefined;
  /** The server's clock at render, for the in-game timer's first paint. */
  renderedAt?: number | undefined;
  /** M14.36: the linked viewer's night so far (`loadYourNightOrNone`), or absent. */
  yourNight?: YourNightData | null | undefined;
  /** A no-JS mode or reset post's outcome (`?notice=` / `?error=`), for the Mode card's admin foot. */
  modeNotice?: { notice: string | null; error: string | null } | undefined;
  /** M16.4: the finished game's AI recap (`components/ai/AiRecap`), under the result, above the receipt. */
  aiRecap?: ReactNode;
  /**
   * M14.58 / M14.59: the finished game's stored breakdown (`loadGameBreakdownOrNone`): each seat's
   * change opens why, and the receipt names the rating's odds when they differ. Absent: plain numbers.
   */
  breakdown?: GameBreakdown | null | undefined;
  /**
   * The You-vs-them pitch's dismissal cookie (`lib/versus/pitchDismiss.ts`), read by the page, so the
   * pitch's first paint is its final one (fix-result-cls). Absent: not dismissed.
   */
  pitchCookie?: string | null | undefined;
  /** M22.6: the URL's `?lobby=`, or null: a pin naming no live table is dropped from the URL. */
  requestedLobby?: string | null | undefined;
}

export function TonightView(props: TonightViewProps) {
  const { snapshot, viewer, group } = props;
  const state = tonightState(snapshot);
  const header = tonightHeader(state, props.admins ?? []);
  const puuid = viewerPuuid(viewer);
  const isAdmin = viewerIsAdmin(viewer);
  const linked = viewer.kind === 'linked';
  const emptyGroup = state.kind === 'idle' && props.lastGame === null && snapshot.tape.length === 0;
  const showDaily = state.kind === 'idle' || state.kind === 'result';
  const mode = snapshot.mode;
  // M21.5: in game with a kickoff record, where the viewer really sits (the teams that started).
  const seat =
    state.kind === 'in-game'
      ? viewerKickoffSeat(state.game, puuid)
      : state.kind === 'teams' && state.lobby.status !== 'finished'
        ? viewerSeat(state.teams, puuid)
        : null;
  // M21.9: the region pool that is the viewer's. Balanced: where the client has them (`liveSide`),
  // else the split's side; in game: the kickoff seat (M21.5). The side line still names the split's.
  const regionSide =
    state.kind === 'teams' && state.lobby.status === 'balanced'
      ? viewerRegionSide(state.teams, puuid)
      : (seat?.side ?? null);
  const variant: ModeCardVariant =
    state.kind === 'filling'
      ? 'filling'
      : state.kind === 'in-game'
        ? 'in-game'
        : state.kind === 'teams'
          ? state.lobby.status === 'in_game'
            ? 'in-game'
            : state.lobby.status === 'balanced'
              ? 'balanced'
              : 'idle'
          : state.kind === 'result'
            ? 'finished'
            : 'idle';
  // M15.5: what the card is about (the lock after Roll, else the next game), one answer for the
  // card, the answer band, the strip's host line and the announcer.
  // A missing row is a new group (`missingRow`); a failed read is flagged (`modeReadFailed`).
  // M22.6 (05-design.md 14): with two or more live tables, the selected one's label, and its own
  // card when it is forked (`lobby_modes`: pending rule, pair, Rated; the standing mode is the
  // group's). With one, none of this exists and the card is the group's, as before M22.
  const tables = snapshot.lobbies ?? [];
  const several = tables.length >= 2;
  const shownTable = several ? selectedTable(snapshot) : undefined;
  const labels = several ? tableLabels(tables) : null;
  const lobbyLabel = shownTable === undefined ? null : (labels?.get(shownTable.id) ?? null);
  const otherBans = labels === null ? null : otherLobbyBans(snapshot, snapshot.fearless, labels);
  const fork = shownTable?.card ?? null;
  const groupRow = snapshot.modeRow ?? missingRow();
  const modeRow =
    fork === null ? groupRow : { standing: groupRow.standing, pending: fork.pending, rated: fork.rated };
  const modeSince = fork === null ? snapshot.modeSince : fork.updatedAt;
  const storeKey = modeCardKey(
    group.id,
    fork === null || shownTable === undefined ? null : shownTable.partyId,
  );
  const bans = snapshot.fearless.champions.map((champion) => champion.id);
  const table = championTable();
  const cardView = modeCardView({
    row: modeRow,
    lobbyStatus: snapshot.lobby?.status ?? null,
    lock: snapshot.lobby?.lock ?? null,
    bans,
    table,
    rowUpdatedAt: modeSince,
    lockedAt: snapshot.lobby?.lockedAt ?? null,
  });
  const speech: ModeSpeech = {
    standing: modeRow.standing,
    pending: modeRow.pending,
    nextRated: nextRated(modeRow),
    lockedRule: cardView.locked ? ruleOf(cardView.shown) : null,
    locked: cardView.locked,
    lobbyStatus: snapshot.lobby?.status ?? null,
  };
  // M19.13: the card's state as the client mode store starts from it, and the facts the store
  // needs to render the card for any state it hears after this render (no names, no player ids).
  const modeSlice: ModeSlice = {
    row: modeRow,
    updatedAt: modeSince,
    resetAt: snapshot.fearless.resetAt,
  };
  const modeLive: ModeCardLive = {
    slice: modeSlice,
    lobbyStatus: snapshot.lobby?.status ?? null,
    lock: snapshot.lobby?.lock ?? null,
    lockedAt: snapshot.lobby?.lockedAt ?? null,
    lobbyId: snapshot.lobby?.id ?? null,
    classFacts: classFacts(bans, table),
    unplayable: unplayableRules(bans, table),
    regions: regionFacts(bans, table),
    normalFacts: normalNoteFactsOf(snapshot),
    readFailed: snapshot.modeReadFailed === true,
    lobbies: lobbyLabel === null ? null : { count: tables.length, label: lobbyLabel, storeKey, otherBans },
  };
  // Everyone, every state, empty group included (design ruling on §8.2, 2026-10-03).
  const modeCard = (
    <ModeCard
      group={group}
      mode={mode}
      fearless={snapshot.fearless}
      variant={variant}
      view={cardView}
      viewerLane={seat?.role ?? null}
      viewerSide={regionSide}
      bannedNext={
        state.kind === 'result'
          ? {
              champions: bannedByGame(snapshot.fearless, state.result.gameId),
              gameNumber: gameNumber(snapshot, state),
              // M15.15: a Rift game played not rated banned nothing, and the card says so.
              notRated: state.result.stamp?.rift === true && !state.result.stamp.rated,
            }
          : null
      }
      live={modeLive}
      controls={
        isAdmin
          ? {
              inGame: cardView.locked || variant === 'in-game',
              // What is set for the next game, before and after Roll (owner bug 1): the row.
              selected: selectValue(modeRow),
              tooFew: tooFewOpen(modeRow, bans, table),
              nextRated: nextRated(modeRow),
              redirectTo: groupHome(group),
              notice: props.modeNotice?.notice ?? null,
              error: props.modeNotice?.error ?? null,
            }
          : null
      }
    />
  );
  const rolls = rollerOf(state, isAdmin);
  // 14.8: no Roll for a lobby no Kustom watches any more (the roster may be stale).
  const press =
    shownTable?.watched === false && (state.kind === 'filling' || state.kind === 'teams')
      ? null
      : stagePress(props, state, { isAdmin, several });
  // The jump link only while the teams are set (8.3): not in game. M15.5: the rule's label
  // (`Tanks for support`, `Ionia for support`); mirror and Normal have none.
  const lane = variant === 'balanced' ? (seat?.role ?? null) : null;
  const jump =
    seat === null || lane === null
      ? null
      : showsFearlessPool(cardView)
        ? fearlessWhatsOpen(lane)
        : ruleLaneLabel(cardView.shown, lane, regionSide ?? seat.side);

  /*
   * The role card: while the lobby fills and while the teams are up (kept for next game); hidden in
   * game and after (STRATEGY §6(a)); and on idle for an unlinked friend. M14.65: when that friend
   * has a row to claim, the card moves straight under the strip as `Which one is you?`.
   */
  const showsRoleCard =
    state.kind === 'filling' ||
    (state.kind === 'teams' && state.lobby.status === 'balanced') ||
    (state.kind === 'idle' && viewer.kind === 'unlinked');
  const claimFirst =
    showsRoleCard &&
    viewer.kind === 'unlinked' &&
    (snapshot.lobby?.members ?? []).some((member) => viewer.claimable.includes(member.puuid));

  const { rows, scene } = tonightPanels(state, puuid, group, props.lastGame);
  const saying = tonightSaying(state, puuid, props.lastGame);
  // The lobby this viewer is in while it fills: their lane is one tap, on the middle screen.
  const waiting =
    state.kind === 'filling' && linked && isActiveLobbyStatus(state.lobby.status)
      ? state.lobby.members.find((member) => member.puuid === puuid)
      : undefined;
  const middle = (
    <Mid>
      <Say size={saySize(saying.say)}>
        {lobbyLabel === null ? null : <span className="sr-only">{`${lobbyLabel}: `}</span>}
        {saying.say}
      </Say>
      <Lines
        state={state}
        said={saying.line}
        sentence={header.sentence}
        emptyGroup={emptyGroup}
        waitingOn={rolls === null ? waitingOnRoll(props.admins ?? []) : null}
        ask={
          linked
            ? props.snapshot.hostSeenRecently
              ? null
              : noKustomRunningLine(adminNames(props.snapshot.hostNames))
            : IDLE_SENTENCE
        }
        rule={
          cardView.locked && isRule(cardView.shown)
            ? ruleChosenNotice(cardView.shown, cardView.rated, 'this')
            : null
        }
        mode={<ModeSaid groupId={storeKey} slice={modeSlice} readFailed={snapshot.modeReadFailed === true} />}
        renderedAt={props.renderedAt ?? Date.now()}
      />
      {saying.move === null ? null : (
        <p className="st-line" data-strong="">
          {saying.move}
        </p>
      )}
      {waiting === undefined || state.kind !== 'filling' ? null : (
        <LaneTonight key={waiting.puuid} lobbyId={state.lobby.id} seat={waiting} />
      )}
      {press}
      {jump === null || lane === null ? null : (
        <Link
          prefetch="auto"
          // Intent on it preloads the panel's sprite sheets (M14.45, `SpriteIntent` in the Mode card).
          data-warm-sprites=""
          id={MODE_ANSWER_LINK_ID}
          href={modePanelHref(group, lane)}
          scroll={false}
          className="st-link"
        >
          {jump}
        </Link>
      )}
      {claimFirst ? (
        <a href="#which-one" className="st-link">
          {PICK_YOURSELF_TITLE}
        </a>
      ) : null}
      {state.kind === 'result' ? <FullScoreboardLink group={group} gameId={state.result.gameId} /> : null}
    </Mid>
  );

  return (
    <>
      <TonightStage
        step={stepOf(state)}
        roll={state.kind === 'teams' ? state.teams.splitId : null}
        rows={rows}
        scene={scene}
        labels={wingLabels(state, props.lastGame != null)}
        winner={
          state.kind === 'result' && !isRemake(state.result.durationS)
            ? state.result.winningSide === 100
              ? 'blue'
              : 'red'
            : null
        }
      >
        {middle}
      </TonightStage>
      <AwaySignals
        tab={tabState(state, header, viewer)}
        moment={nightMoment(state, header, viewer)}
        awake={beforeTheGame(state) !== null}
      />
      <Sheet
        className="lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail-w)] lg:items-start lg:gap-5"
        peek={
          <div className="flex w-full flex-wrap items-center gap-x-4 font-sans text-sm font-medium">
            {/* M14.45: the line is the tag's height with or without the tag, so the tag leaving (or
                changing from `Connecting…` to `Live`) never moves the page under it. */}
            <p className="flex min-h-(--peek) flex-wrap items-center gap-x-3 text-muted-foreground">
              {/* M22.6: the Live tag is the night's, not the selected lobby's. */}
              <LiveTag
                lobbyLive={several ? tables.some((table) => table.lobby.status !== 'finished') : header.live}
              />
              <span>
                {several
                  ? lobbiesDateLine(snapshot.nightLabel, tables.length)
                  : stripDateLine(snapshot.nightLabel, gameNumber(snapshot, state))}
              </span>
            </p>
            <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
              <KeepOnTop phase={beforeTheGame(state)} title={group.name} rolls={isAdmin}>
                {middle}
              </KeepOnTop>
              <PingMe />
            </div>
            {snapshot.severalLobbiesTonight === true ? (
              <LobbySwitcher
                chips={lobbyChips(snapshot, puuid)}
                selected={snapshot.selectedLobbyId ?? null}
                home={groupHome(group)}
                renderedAt={props.renderedAt ?? Date.now()}
                bans={otherBans}
                stalePin={
                  props.requestedLobby != null &&
                  !tables.some((table) => table.rowIds.includes(props.requestedLobby as string))
                }
              />
            ) : null}
          </div>
        }
      >
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Announcer
            text={announcement(state, header, puuid)}
            mode={mode}
            speech={speech}
            live={{
              groupId: storeKey,
              slice: modeSlice,
              lockedRule: speech.lockedRule,
              locked: speech.locked,
              lobbyStatus: speech.lobbyStatus,
              readFailed: snapshot.modeReadFailed === true,
            }}
          />

          {shownTable?.watched === false && state.kind !== 'result' ? (
            <UnwatchedNote inGame={shownTable.lobby.status === 'in_game'} />
          ) : null}

          {/* M14.65: an unlinked friend with a claimable row sees `Which one is you?` first. */}
          {claimFirst ? (
            <div id="which-one" className="scroll-mt-4">
              <RoleTonight lobby={snapshot.lobby} viewer={viewer} />
            </div>
          ) : null}

          {/* Your night (M14.36): at the top, under the strip, in idle and finished, linked only. */}
          {/* Idle: under the strip. Finished: inside the result, after the odds and the awards. */}
          {linked && props.yourNight != null && state.kind === 'idle' ? (
            <YourNight night={props.yourNight} />
          ) : null}

          {emptyGroup ? <EmptyGroup isAdmin={isAdmin} group={group} /> : null}
          {emptyGroup ? modeCard : null}
          {state.kind === 'idle' && !emptyGroup ? <Idle {...props} /> : null}
          {/* M22.11: mirror next and no lobby open, so the host makes it Blind Pick. */}
          {linked && !emptyGroup && (state.kind === 'idle' || state.kind === 'result') ? (
            <MirrorNext groupId={storeKey} slice={modeSlice} readFailed={snapshot.modeReadFailed === true}>
              <MirrorMakeBlindLine />
            </MirrorNext>
          ) : null}
          {state.kind === 'filling' ? (
            <Filling
              lobby={state.lobby}
              viewerPuuid={puuid}
              linked={linked}
              wouldSitOut={props.wouldSitOut ?? null}
              rolls={rolls !== null}
              mirror={{ groupId: storeKey, slice: modeSlice, readFailed: snapshot.modeReadFailed === true }}
            />
          ) : null}
          {state.kind === 'filling' ? modeCard : null}
          {state.kind === 'teams' ? (
            <Teams
              lobby={state.lobby}
              teams={state.teams}
              viewerPuuid={puuid}
              linked={linked}
              calibration={props.calibration}
              modeCard={modeCard}
              sitOutRule={props.sitOutRule ?? null}
              group={group}
            />
          ) : null}
          {state.kind === 'in-game' ? (
            <InGame
              lobby={state.lobby}
              game={state.game}
              teams={state.teams}
              viewerPuuid={puuid}
              calibration={props.calibration}
              modeCard={modeCard}
              sitOutRule={props.sitOutRule ?? null}
              group={group}
            />
          ) : null}
          {state.kind === 'result' ? (
            <Result
              lobby={state.lobby}
              result={state.result}
              teams={state.teams}
              viewerPuuid={puuid}
              calibration={props.calibration}
              yourNight={linked && props.yourNight != null ? <YourNight night={props.yourNight} /> : null}
              group={group}
              aiRecap={props.aiRecap ?? null}
              breakdown={props.breakdown?.gameId === state.result.gameId ? props.breakdown : null}
            />
          ) : null}
          {state.kind === 'result' ? modeCard : null}
          {state.kind === 'result' ? (
            // M14.35 (Lane B's contract): under the result poster, the personal 1v1 pitch, once a night.
            <VersusPitch
              key={snapshot.nightStart}
              viewer={linked ? 'linked' : 'not-linked'}
              nightKey={snapshot.nightStart}
              dismissed={pitchDismissedFor(props.pitchCookie, snapshot.nightStart)}
              here={groupHome(group)}
              you={groupHref(group, { page: 'you' }) ?? groupHome(group)}
            />
          ) : null}

          {hasNamelessRow(state, snapshot.tape) ? (
            <p className="text-sm text-muted-foreground">{NAMELESS_HINT}</p>
          ) : null}

          {/* The role card: while the lobby fills and while the teams are up (kept for next game).
            Hidden in game and after: no role or sign-in control then (STRATEGY §6(a)). */}
          {/* While the lobby fills, a member's lanes are on the middle screen instead (M24). */}
          {showsRoleCard && !claimFirst && waiting === undefined ? (
            <RoleTonight lobby={snapshot.lobby} viewer={viewer} />
          ) : null}
        </div>

        <aside aria-label="Around tonight" className="mt-4 flex min-w-0 flex-col gap-4 lg:mt-0 lg:gap-5">
          {showDaily ? <DailyCard mystery={props.mystery ?? null} group={group} /> : null}
          <Tape
            tape={snapshot.tape}
            group={group}
            after={state.kind !== 'idle'}
            labelOf={
              snapshot.severalLobbiesTonight === true
                ? (entry) => tileLabel(entry, tables, labels ?? tableLabels(tables))
                : undefined
            }
          />
          {emptyGroup ? null : (
            <TopFive
              rows={props.topPlayers}
              group={group}
              viewerPuuid={puuid}
              fallback={props.topFallback ?? null}
            />
          )}
          {state.kind === 'idle' && !emptyGroup ? modeCard : null}
        </aside>
      </Sheet>
    </>
  );
}

/** Which moment of the night this is, for the hall's shows (the roll, the win). */
function stepOf(state: TonightState): NightStep {
  if (state.kind === 'teams') {
    if (state.lobby.status === 'in_game') return 'in-game';
    return state.lobby.status === 'finished' ? 'over' : 'teams';
  }
  if (state.kind === 'result') return isRemake(state.result.durationS) ? 'over' : 'result';
  return state.kind;
}

/** What the two wings are called when they are read out. */
function wingLabels(state: TonightState, played: boolean): { left: string; right: string } {
  if (state.kind === 'filling' || (state.kind === 'idle' && !played)) {
    return { left: LEFT_CHAIRS, right: RIGHT_CHAIRS };
  }
  if (state.kind === 'idle') return { left: LAST_GAME_BLUE, right: LAST_GAME_RED };
  return { left: NAME_ROW_BLUE, right: NAME_ROW_RED };
}

/** 14.8: the selected lobby has no Kustom watching it any more (5.15's dashed note, no icon). */
function UnwatchedNote({ inGame }: { inGame: boolean }) {
  return (
    <p
      data-slot="lobby-unwatched"
      className="rounded-card border border-dashed border-border-strong px-(--card-pad) py-3 text-sm"
    >
      {inGame ? (
        UNWATCHED_IN_GAME
      ) : (
        <>
          <b className="font-bold">{UNWATCHED_LEAD}</b> {UNWATCHED_REST}
        </>
      )}
    </p>
  );
}

/** The one or two lines under the sentence on the middle screen, by state. Never more than two. */
function Lines({
  state,
  said,
  sentence,
  emptyGroup,
  waitingOn,
  ask,
  rule,
  mode,
  renderedAt,
}: {
  state: TonightState;
  /** `Against Khokha.`, `Blue took it in 31 minutes.` (`lib/tonight/saying.ts`). */
  said: string | null;
  /** The header's sentence for this state. */
  sentence: string;
  emptyGroup: boolean;
  /** `Waiting on Yasser to roll the teams.`, or null for the admin who holds the button. */
  waitingOn: string | null;
  /** Idle: who to ask when no host is up, what this page is for a visitor, or null. */
  ask: string | null;
  /** The rule this game is locked to, once the teams are up. */
  rule: string | null;
  /** The next game's mode, live. */
  mode: ReactNode;
  renderedAt: number;
}): ReactNode {
  const small = (text: string | null) =>
    text === null || text === '' ? null : (
      <p className="st-line" data-small="">
        {text}
      </p>
    );
  const line = (text: ReactNode) => (text === null || text === '' ? null : <p className="st-line">{text}</p>);

  if (state.kind === 'idle') {
    if (emptyGroup) return line(EMPTY_GROUP_MEMBER);
    return (
      <>
        {line(said)}
        {ask === null ? mode : small(ask)}
      </>
    );
  }
  if (state.kind === 'filling') {
    return (
      <>
        {lobbyAround(state.lobby.members) < PLAYERS_PER_GAME ? null : line(waitingOn)}
        {mode}
      </>
    );
  }
  if (state.kind === 'result') {
    // M15.5 (design round 2): who kept the rule, and, with no number in the sentence, why nothing moved.
    const kept = ruleLineOf(state.result.stamp ?? null);
    const why = state.result.rated ? null : sentence;
    const both = (
      <>
        {said === null ? null : `${said} `}
        <span>{why}</span>
      </>
    );
    return (
      <>
        {line(kept === null || why === null ? said : both)}
        {small(kept ?? why)}
      </>
    );
  }
  if (state.lobby.status === 'in_game') {
    const rest = said ?? sentence;
    return (
      <>
        {line(
          state.lobby.startedAt === null ? (
            rest
          ) : (
            <>
              <Elapsed startedAt={state.lobby.startedAt} renderedAt={renderedAt} />
              {`. ${rest}`}
            </>
          ),
        )}
        {small(rule ?? (said === null ? null : sentence))}
      </>
    );
  }
  return (
    <>
      {line(said)}
      {small(state.lobby.status === 'finished' ? sentence : rule)}
    </>
  );
}

function Idle(props: TonightViewProps) {
  const last = props.lastGame;
  if (last === null || last === undefined) return null;
  return <LastGameCard last={last} group={props.group} dateLabel={props.lastGameDate ?? ''} />;
}

/**
 * The night's one deliberate press (M14.41, scene-walk gap 2), on the middle screen where the viewer is
 * already looking. Admins: `Roll teams` once the lobby can be rolled, `Reroll` while the teams are up.
 * Nothing else since M22.11 removed the lobby press (lobbies are the customs hosts open).
 */
function stagePress(
  props: TonightViewProps,
  state: TonightState,
  viewer: { isAdmin: boolean; several: boolean },
): ReactNode {
  if (state.kind === 'filling') {
    if (rollerOf(state, viewer.isAdmin) === null) return null;
    const around = lobbyAround(state.lobby.members);
    const stage = rollStage(state.lobby) === 'repair' ? 'repair' : 'ready';
    return (
      <RollControl
        lobbyId={state.lobby.id}
        members={state.lobby.members}
        hint={rollAdminHint(around, sitOutPreview(state.lobby, props.wouldSitOut ?? null), stage)}
        {...(viewer.several ? { severalLobbies: true } : {})}
      />
    );
  }
  if (state.kind === 'teams' && viewer.isAdmin && state.lobby.status === 'balanced') {
    return <RerollControl lobbyId={state.lobby.id} splits={state.teams.splits} />;
  }
  return null;
}

/** The filling lobby when this viewer holds `Roll teams` (an admin, rollable stage), else `null`. */
function rollerOf(state: TonightState, isAdmin: boolean): { lobby: LobbyView } | null {
  if (state.kind !== 'filling' || !isAdmin) return null;
  const stage = rollStage(state.lobby);
  return stage === 'ready' || stage === 'repair' ? { lobby: state.lobby } : null;
}

/** `If the teams rolled now, Chaos and then Mo would sit out.`, or `null` (not past ten, or unknown). */
function sitOutPreview(lobby: LobbyView, wouldSitOut: readonly string[] | null): string | null {
  if (wouldSitOut === null) return null;
  const byPuuid = new Map(lobby.members.map((member) => [member.puuid, member]));
  return wouldSitOutLine(wouldSitOut.map((one) => byPuuid.get(one)?.name ?? null));
}

function Filling({
  lobby,
  viewerPuuid,
  linked,
  wouldSitOut,
  rolls,
  mirror,
}: {
  lobby: LobbyView;
  viewerPuuid: string | null;
  linked: boolean;
  wouldSitOut: readonly string[] | null;
  /** The viewer holds `Roll teams`: the preview is the button's hint in the strip, not repeated here. */
  rolls: boolean;
  /**
   * While the next game's rule is mirror, this open lobby may be Draft Pick (QA fix 2026-10-04):
   * the host line shows. Read from the client mode store (M19.13), so it follows the card.
   */
  mirror: { groupId: string; slice: ModeSlice; readFailed: boolean };
}) {
  const stage = rollStage(lobby);
  const sitLine = rolls ? null : sitOutPreview(lobby, wouldSitOut);

  return (
    <>
      <Roster members={lobby.members} viewerPuuid={viewerPuuid} />
      {sitLine === null ? null : <p className="text-sm">{sitLine}</p>}
      {/* `Roll teams` is on the stage (M14.41, M24); its hint stays here for whoever waits on it. */}
      {stage === 'waiting' ? <p className="text-sm text-muted-foreground">{ROLL_HINT}</p> : null}
      {linked ? (
        <MirrorNext groupId={mirror.groupId} slice={mirror.slice} readFailed={mirror.readFailed}>
          <MirrorFillingLine />
        </MirrorNext>
      ) : null}
      <MissedInvite lobby={lobby} linked={linked} />
    </>
  );
}

function Teams({
  lobby,
  teams,
  viewerPuuid,
  linked,
  calibration,
  modeCard,
  sitOutRule,
  group,
}: {
  lobby: LobbyView;
  teams: TeamsView;
  viewerPuuid: string | null;
  linked: boolean;
  calibration: Calibration | null | undefined;
  /** M14.30: directly after the team cards (05-design.md 8.3). */
  modeCard: ReactNode;
  sitOutRule: SitOutRule | null;
  group: PageGroup;
}) {
  const viewerSits = viewerPuuid !== null && teams.sitters.some((member) => member.puuid === viewerPuuid);
  const names = receiptNames(lobby, lobby.result);
  const members = new Map(lobby.members.map((member) => [member.puuid, member]));
  const seat = viewerSeat(teams, viewerPuuid);
  const balanced = lobby.status === 'balanced';
  const inGame = lobby.status === 'in_game';
  const finished = lobby.status === 'finished' ? lobby.result : null;
  // A remake (300 s or less) has no result: the teams that played, no winner and no receipt.
  const remake = finished !== null && isRemake(finished.durationS);
  const finishedWinner = finished === null || remake ? null : finished.winningSide;

  // M21.7: a finished game the fold did not rate shows the teams that played. The bot's
  // teams keep its receipt (turned round on swapped sides); changed teams get the scoreboard's
  // sides and pre-game odds (or none), never the split's teams under the split's odds.
  const played = finished !== null ? resultReceipt(finished, teams) : null;
  const swapped = played?.kind === 'rolled' && played.swapped;
  const changed = played !== null && played.kind !== 'rolled' && lobby.result !== null;
  const playedSeats = (side: 100 | 200): TeamSeat[] =>
    (side === 100 ? (lobby.result?.blue ?? []) : (lobby.result?.red ?? [])).map((one) => ({
      puuid: one.puuid,
      name: one.name,
      nameSuffix: one.nameSuffix ?? null,
      role: one.role,
      rating: members.get(one.puuid)?.rating ?? null,
      offRole: false,
      ratedGames: members.get(one.puuid)?.ratedGames ?? null,
    }));
  const blueSeats = changed
    ? playedSeats(100)
    : (swapped ? teams.red : teams.blue).map((one) => teamSeat(one, members));
  const redSeats = changed
    ? playedSeats(200)
    : (swapped ? teams.blue : teams.red).map((one) => teamSeat(one, members));
  const viewerSide =
    viewerPuuid === null
      ? null
      : blueSeats.some((one) => one.puuid === viewerPuuid)
        ? 'blue'
        : redSeats.some((one) => one.puuid === viewerPuuid)
          ? 'red'
          : null;

  const receipt = remake ? null : finishedWinner !== null && played?.kind === 'pre-game' ? (
    <PreGameReceipt
      ratingsBefore={played.ratingsBefore}
      ratingBlueWinProb={played.kickoffBlueWinProb}
      reason={played.reason}
      winner={finishedWinner}
      rolled={played.rolled === null ? undefined : { splits: played.rolled, names }}
      calibration={calibration}
    />
  ) : finishedWinner !== null && played?.kind === 'none' ? (
    <p className="text-sm text-muted-foreground">{NO_ODDS}</p>
  ) : finishedWinner !== null ? (
    <FairnessReceipt
      variant="finished"
      winner={finishedWinner}
      splits={played?.kind === 'rolled' ? played.splits : teams.stored}
      names={names}
      noMain={noMainCount(teams, members)}
      calibration={calibration}
    />
  ) : (
    <FairnessReceipt
      variant={inGame ? 'in-game' : 'balanced'}
      splits={teams.stored}
      names={names}
      offRole={offRoleSeats(teams)}
      noMain={noMainCount(teams, members)}
      calibration={calibration}
    />
  );

  return (
    <>
      {/* M14.41 (gap 4): the first card after the strip, for everyone (STRATEGY §6(a)). Finished:
          after the team cards, past tense (05-design 5.15). */}
      {lobby.status === 'finished' ? null : (
        <SitOutCard sitters={teams.sitters} viewerSits={viewerSits} rule={sitOutRule} />
      )}
      {receipt}
      <div className="grid gap-4 md:grid-cols-2 md:gap-5">
        <TeamCard
          side="blue"
          seats={blueSeats}
          viewerPuuid={viewerPuuid}
          className={
            (played === null ? seat?.side : viewerSide) === 'blue' ? 'order-first md:order-none' : undefined
          }
          group={group}
        />
        <TeamCard
          side="red"
          seats={redSeats}
          viewerPuuid={viewerPuuid}
          className={
            (played === null ? seat?.side : viewerSide) === 'red' ? 'order-first md:order-none' : undefined
          }
          group={group}
        />
      </div>
      {lobby.status === 'finished' ? (
        <SitOutCard sitters={teams.sitters} viewerSits={viewerSits} finished />
      ) : null}
      {balanced && anySeatOnTheWrongSide(teams) ? <SideLine /> : null}
      {modeCard}
      {balanced ? <MissedInvite lobby={lobby} linked={linked} /> : null}
    </>
  );
}

/**
 * The in-game block for a game with a kickoff record (M21.5): the teams that started, on their real
 * sides, under `Odds at kickoff`.
 *
 * - `rolled`: the split's fairness receipt, as before M21; on swapped sides the run is turned
 *   round (`swappedRun`) so the bar and the sentence name the side each team is really on.
 * - `custom`: the compact `Odds at kickoff` over the stored kickoff odds (05-design 13.1), with
 *   `Teams changed in the lobby after the roll, so these are the odds for the teams playing now.`
 * - `unrolled`: the same receipt with `Kustom didn't pick these teams. …`.
 * - Not rated (the lock says so), `custom` or `unrolled`: no bar and no number (M15.18), only
 *   `No odds for this game.` inside the frame; the strip keeps its rule line.
 * - An ARAM (M21.12, the mode the session named at start), any kind: the same `No odds for this game.`
 *   frame, never the split's receipt.
 * - No `How the bot decided` in game, for any kind (13.1); the finished poster has it.
 *
 * No Roll prompt, no side line, no admins named: the game is on.
 */
function InGame({
  lobby,
  game,
  teams,
  viewerPuuid,
  calibration,
  modeCard,
  sitOutRule,
  group,
}: {
  lobby: LobbyView;
  game: KickoffView;
  teams: TeamsView | null;
  viewerPuuid: string | null;
  calibration: Calibration | null | undefined;
  modeCard: ReactNode;
  sitOutRule: SitOutRule | null;
  group: PageGroup;
}) {
  const viewerSits = viewerPuuid !== null && game.sitters.some((member) => member.puuid === viewerPuuid);
  const names = receiptNames(lobby, null);
  const members = new Map(lobby.members.map((member) => [member.puuid, member]));
  const seat = viewerKickoffSeat(game, viewerPuuid);
  // The lock stores Rated as moved (null = the locked mode's default, M20.7): read it through core.
  const notRated = lobby.lock != null && !lockRated(lobby.lock);

  const receipt =
    game.kind === 'rolled' && teams !== null && game.aram !== true ? (
      <FairnessReceipt
        variant="in-game"
        splits={game.swapped ? swappedRun(teams.stored) : teams.stored}
        names={names}
        offRole={offRoleSeats(teams)}
        noMain={noMainCount(teams, members)}
        calibration={calibration}
      />
    ) : (
      <PreGameReceipt
        kickoff={{ blueWinProb: notRated || game.aram === true ? null : game.blueWinProb }}
        reason={game.kind === 'custom' ? 'teams-changed' : 'no-split'}
      />
    );

  const seats = (side: readonly KickoffSeatView[]): TeamSeat[] =>
    side.map((one) => ({
      puuid: one.puuid,
      name: one.name,
      nameSuffix: one.nameSuffix ?? null,
      role: one.role,
      rating: one.rating,
      offRole: one.offRole,
      ratedGames: members.get(one.puuid)?.ratedGames ?? null,
    }));

  return (
    <>
      <SitOutCard sitters={game.sitters} viewerSits={viewerSits} rule={sitOutRule} />
      {receipt}
      <div className="grid gap-4 md:grid-cols-2 md:gap-5">
        <TeamCard
          side="blue"
          seats={seats(game.blue)}
          viewerPuuid={viewerPuuid}
          className={seat?.side === 'blue' ? 'order-first md:order-none' : undefined}
          group={group}
        />
        <TeamCard
          side="red"
          seats={seats(game.red)}
          viewerPuuid={viewerPuuid}
          className={seat?.side === 'red' ? 'order-first md:order-none' : undefined}
          group={group}
        />
      </div>
      {modeCard}
    </>
  );
}

function teamSeat(seat: TeamsView['blue'][number], members: ReadonlyMap<string, MemberView>): TeamSeat {
  return {
    puuid: seat.puuid,
    name: seat.name,
    nameSuffix: seat.nameSuffix ?? null,
    role: seat.role,
    rating: seat.rating,
    offRole: seat.offRole,
    ratedGames: members.get(seat.puuid)?.ratedGames ?? null,
  };
}

function Result({
  lobby,
  result,
  teams,
  viewerPuuid,
  calibration,
  yourNight,
  group,
  aiRecap,
  breakdown,
}: {
  lobby: LobbyView;
  result: ResultView;
  teams: TeamsView | null;
  viewerPuuid: string | null;
  calibration: Calibration | null | undefined;
  /** M14.36: after the odds box and the award line, before the team cards (design round 3). */
  yourNight: ReactNode;
  group: PageGroup;
  /** M16.4: the AI recap slot, before the receipt and never inside it. */
  aiRecap: ReactNode;
  /** M14.58 / M14.59: this game's stored breakdown, or `null`. */
  breakdown: GameBreakdown | null;
}) {
  const odds = breakdown?.odds ?? null;
  const names = receiptNames(lobby, result);
  const members = new Map(lobby.members.map((member) => [member.puuid, member]));
  const notRated = result.stamp?.rift === true && !result.stamp.rated;
  const seats = (side: ResultView['blue']): TeamSeat[] =>
    side.map((seat) => ({
      puuid: seat.puuid,
      name: seat.name,
      nameSuffix: seat.nameSuffix ?? null,
      role: seat.role,
      // M15.5: a game played not rated moved nobody: the seat keeps its Rating (the lobby's), no delta.
      rating:
        seat.rAfter !== null
          ? displayKustom(seat.rAfter)
          : notRated
            ? (members.get(seat.puuid)?.rating ?? null)
            : null,
      offRole: false,
      ratedGames: members.get(seat.puuid)?.ratedGames ?? null,
      delta: seat.rBefore === null || seat.rAfter === null ? null : displayDelta(seat.rBefore, seat.rAfter),
      reason: breakdown?.reasons.get(seat.puuid) ?? null,
    }));

  // M21.7: the game page's rule (`gameReceiptOf`): the bot's receipt when its teams played (turned
  // round on swapped sides), pre-game odds when they changed, nothing for a not-rated changed game.
  const played = resultReceipt(result, teams);
  // An unrolled remake reaches the poster (no teams block to fall back on): no winner, no receipt.
  const remake = isRemake(result.durationS);
  const receipt = remake ? null : played.kind === 'rolled' && teams !== null ? (
    <FairnessReceipt
      variant="finished"
      winner={result.winningSide}
      // M14.45: the strip's `RED WINS` already names the winner; the poster says the odds only.
      winnerShown
      splits={played.splits}
      names={names}
      // Lead ruling (M14.41 design round 1): Tonight's poster counts main roles the way the
      // balanced receipt did minutes earlier. The game page and history print the stored count.
      noMain={noMainCount(teams, members)}
      calibration={calibration}
      oddsGap={odds === null ? null : oddsGapSentence(odds, result.winningSide)}
    />
  ) : played.kind === 'pre-game' ? (
    <PreGameReceipt
      ratingsBefore={played.ratingsBefore}
      ratingBlueWinProb={played.kickoffBlueWinProb ?? odds?.ratingBlueWinProb ?? null}
      reason={played.reason}
      winner={result.winningSide}
      winnerShown
      rolled={played.rolled === null ? undefined : { splits: played.rolled, names }}
      calibration={calibration}
    />
  ) : (
    <p className="text-sm text-muted-foreground">{NO_ODDS}</p>
  );

  return (
    <>
      {aiRecap}
      {receipt}
      {result.award === null ? null : <AwardLine award={result.award} group={group} />}
      {yourNight}
      <div className="grid gap-4 md:grid-cols-2 md:gap-5">
        <TeamCard
          side="blue"
          seats={seats(result.blue)}
          viewerPuuid={viewerPuuid}
          won={!remake && result.winningSide === 100}
          group={group}
        />
        <TeamCard
          side="red"
          seats={seats(result.red)}
          viewerPuuid={viewerPuuid}
          won={!remake && result.winningSide === 200}
          group={group}
        />
      </div>
      {teams === null ? null : (
        <SitOutCard
          sitters={teams.sitters}
          viewerSits={viewerPuuid !== null && teams.sitters.some((member) => member.puuid === viewerPuuid)}
          finished
        />
      )}
    </>
  );
}

/**
 * The mirror host line while a lobby fills (M15.16, back since the 2026-10-04 QA fix; 05-design
 * §10, dashed note, lead in 700): the lobby already exists and may be the Draft Pick one, so it
 * says what to do then. Not a control. Spin never hands an open lobby mirror (`lib/mode/spin.ts`);
 * this is for a mirror picked by hand, or picked before the lobby was made by hand.
 */
function MirrorFillingLine() {
  return (
    <p
      data-slot="mirror-host-line"
      className="rounded-control border border-dashed border-border-strong bg-transparent px-3 py-2.5 text-sm"
    >
      <b className="font-bold">{MIRROR_HOST_LEAD}</b> {MIRROR_HOST_FILLING_REST}
    </p>
  );
}

/**
 * The mirror host line on idle and finished (M22.11): no lobby is open, and the host makes the next
 * one, so it says to make it Blind Pick (05-design 14.13 item 6). The filling line's look (dashed note).
 */
function MirrorMakeBlindLine() {
  return (
    <p
      data-slot="mirror-host-line"
      className="rounded-control border border-dashed border-border-strong bg-transparent px-3 py-2.5 text-sm"
    >
      <b className="font-bold">{MIRROR_HOST_LEAD}</b> {MIRROR_HOST_IDLE_REST}
    </p>
  );
}

/**
 * `Full scoreboard` (M14.41, scene-walk gap 5, [NEW COPY]): the finished poster's link to this
 * game's own page, where the scoreboard and the full receipt live. A standalone link, 44px tall.
 */
function FullScoreboardLink({ group, gameId }: { group: PageGroup; gameId: string }) {
  const href = groupHref(group, { page: 'game', gameId });
  if (href === null) return null;
  return (
    <Link prefetch={false} href={href} className="st-link">
      {FULL_SCOREBOARD}
    </Link>
  );
}

/**
 * `Missed the invite? The lobby is Customs 09 Sep #1, password 4821.` (M4.10): for a signed-in
 * viewer matched to a player row only; the link gets forwarded, and a password handed to whoever
 * opens it invites a stranger in. Nothing at all for anyone else, and nothing with no lobby name.
 */
function MissedInvite({ lobby, linked }: { lobby: LobbyView; linked: boolean }) {
  if (!linked || lobby.lobbyName === null) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {MISSED_INVITE_LEAD}
      <span className="num font-semibold text-foreground [overflow-wrap:anywhere]">{lobby.lobbyName}</span>
      {lobby.lobbyPassword === null ? null : (
        <>
          {MISSED_INVITE_PASSWORD}
          <span className="num font-semibold text-foreground select-all">{lobby.lobbyPassword}</span>
        </>
      )}
      {MISSED_INVITE_END}
    </p>
  );
}
