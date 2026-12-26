import 'server-only';
import { displayKustom, KUSTOM_START } from '@customs/core';
import type { RoleValue } from '@customs/db';
import { matchesQueue } from '../games/queue';
import { isRemake } from '../games/remake';
import type { PageGroup } from '../groups/pageGroup';
import { LANE_ORDER } from '../laneOrder';
import { printedName } from '../names/distinct';
import { loadRosterLabels } from '../names/roster';
import { createPublicClient, type PublicClient } from '../publicClient';
import { getServiceClient } from '../supabase';
import { cachedRosterInputs } from '../tonight/cached';
import { lobbyPeople } from '../tonight/labels';
import { loadLiveVersionOrNone } from '../tonight/liveVersion';
import { loadTonight } from '../tonight/load';
import { nightTimeZone, tonightStart } from '../tonight/night';
import { selectedTable, withSelection } from '../tonight/selection';
import { nextRerollSplit, rollRosterKey, rollStage, tonightState } from '../tonight/state';
import type { PlayerName, TonightSnapshot, TonightState } from '../tonight/types';
import { type ViewerState, viewerIsAdmin, viewerPuuid } from '../tonight/viewer';
import { loadTableWatchersOrNone } from '../tonight/watchers';
import { currentViewerState } from '../viewer';
import { type FightPool, fightPool } from './pool';

/**
 * What Fight Night knows about the evening right now, for one viewer: the same loaders, the same table and the
 * same names as the Tonight page (`app/(group)/g/[slug]/(tonight)/page.tsx`), in one small JSON the page asks
 * for again whenever `group_live` moves.
 *
 * **What is never in it:** a Discord id, the lobby's name or password, a token, an error's text. `roll` and
 * `reroll` name a route and a body; the routes check the session and the group again, so being handed one is
 * not permission.
 */
export interface FightLive {
  /** `group_live.version`, read before everything else, so it is never newer than the rest. `null`: not known. */
  v: number | null;
  phase: 'quiet' | 'door' | 'teams' | 'on' | 'over';
  lobby: string | null;
  /** Who is in the lobby, first come first, without the spectators. */
  here: string[];
  /** Puuid, printed name, shown Rating, and three places the page fills from the facts. */
  people: [string, string, number, number | null, number, number][];
  /** The ten and their sides, or `null` when nobody told us the sides (a companion from before the kickoff record). */
  seats: FightSeat[] | null;
  /** Blue's chance in whole percent. */
  odds: number | null;
  startedAt: string | null;
  /** The finished game while `phase` is `over`. */
  game: string | null;
  /** Which champions are gone tonight, in every phase. `null`: the list could not be read. */
  pool: FightPool | null;
  me: string | null;
  signedIn: boolean;
  admin: boolean;
  /** Signed in and tied to nobody yet: the players the visitor may say they are (`lib/me/claimable.ts`). */
  claimable: string[];
  /** An admin's `Draw the teams`, only while the route would take it. */
  roll: FightPress | null;
  /** An admin's `Other teams`, only while there is another split. */
  reroll: FightPress | null;
}

export interface FightSeat {
  id: string;
  /** 0 blue, 1 red. */
  side: 0 | 1;
  /** Top, jungle, mid, ADC, support. `null`: not known until the game ends (changed teams, a lobby nobody rolled). */
  lane: 0 | 1 | 2 | 3 | 4 | null;
}

export interface FightPress {
  url: string;
  body: unknown;
}

/** How long a result stays the evening's news. After it the page is between fights. */
export const OVER_FOR_MS = 40 * 60_000;

const SIDE_SIZE = 5;

/** The evening, for whoever is asking. Never throws: what cannot be read is a quiet page and a log line. */
export async function loadFightLive(group: Pick<PageGroup, 'id'>): Promise<FightLive> {
  try {
    return await readFightLive(group);
  } catch (error) {
    console.error('fight: reading the evening failed', error);
    return { ...QUIET, ...whoIs(await currentViewerState(group.id)) };
  }
}

/** The same, throwing: for a page that is already open and would rather keep what it shows. */
export async function readFightLive(group: Pick<PageGroup, 'id'>): Promise<FightLive> {
  // Never throws (`lib/viewer.ts`): a failed session read is a visitor who is not signed in.
  const viewerRead = currentViewerState(group.id);
  const evening = await readEvening(group.id, viewerRead);
  return { ...evening, ...whoIs(await viewerRead) };
}

type Viewer = Pick<FightLive, 'me' | 'signedIn' | 'admin' | 'claimable'>;

function whoIs(viewer: ViewerState): Viewer {
  return {
    me: viewerPuuid(viewer),
    signedIn: viewer.kind !== 'anonymous',
    admin: viewerIsAdmin(viewer),
    claimable: viewer.kind === 'unlinked' ? [...viewer.claimable] : [],
  };
}

type Evening = Omit<FightLive, keyof Viewer>;

const QUIET: Evening = {
  v: null,
  phase: 'quiet',
  lobby: null,
  here: [],
  people: [],
  seats: null,
  odds: null,
  startedAt: null,
  game: null,
  pool: null,
  roll: null,
  reroll: null,
};

async function readEvening(groupId: string, viewerRead: Promise<ViewerState>): Promise<Evening> {
  const client = createPublicClient();
  // First and alone: every write moves the version last, so what is read after version N holds all of N. The
  // endless start turns off `safeLiveVersion`'s one-lower answer, which is for a version read beside the data.
  const v = await loadLiveVersionOrNone(client, groupId, Number.POSITIVE_INFINITY);

  const now = new Date();
  const rosterInputs = cachedRosterInputs(groupId);
  // Awaited through `loadRosterLabels`, which turns a failure into plain names; never unhandled.
  rosterInputs.catch(() => undefined);
  const [snapshot, viewer] = await Promise.all([
    loadTonight(client, {
      nightStart: tonightStart(),
      timeZone: nightTimeZone(),
      groupId,
      now,
      readWatchers: () => loadTableWatchersOrNone(getServiceClient(), groupId, now),
    }),
    viewerRead,
  ]);
  const selected = withSelection(snapshot, { viewerPuuid: viewerPuuid(viewer) });
  const state = tonightState(selected);
  const phase = phaseOf(state);
  const quiet = { ...QUIET, v, pool: poolOrNone(selected) };
  if (state.kind === 'idle' || phase === 'quiet') return quiet;
  // Only a round the page has in its list (`isFight` in `facts.ts`) is its news.
  if (state.kind === 'result' && seatsOf(state) === null) return quiet;
  if (state.kind === 'result' && (await isNoNews(client, state.result.gameId, now))) return quiet;

  const labels = await loadRosterLabels(client, groupId, lobbyPeople(selected), { inputs: rosterInputs });
  const people = new Map<string, FightLive['people'][number]>();
  for (const { puuid, name, rating } of everybody(state)) {
    if (people.has(puuid)) continue;
    people.set(puuid, [puuid, printedName(name, labels.get(puuid)), rating, null, 0, 0]);
  }

  return {
    ...quiet,
    phase,
    lobby: state.lobby.id,
    here: [
      ...new Set(state.lobby.members.filter((member) => !member.isSpectator).map((member) => member.puuid)),
    ],
    people: [...people.values()],
    seats: seatsOf(state),
    odds: percent(oddsOf(state)),
    startedAt: phase === 'on' ? state.lobby.startedAt : null,
    game: state.kind === 'result' ? state.result.gameId : null,
    ...pressesOf(groupId, selected, state, viewer),
  };
}

/** The list, or `null`: an evening without it is still an evening. */
function poolOrNone(snapshot: TonightSnapshot): FightPool | null {
  try {
    return fightPool(snapshot);
  } catch (error) {
    console.error('fight: the list of gone champions could not be made', error);
    return null;
  }
}

type LiveState = Exclude<TonightState, { kind: 'idle' }>;

/** Which part of the evening it is. What ended with no result to show (a remake, an ARAM) is between fights. */
function phaseOf(state: TonightState): FightLive['phase'] {
  if (state.kind === 'idle') return 'quiet';
  if (state.lobby.status === 'in_game') return 'on';
  if (state.kind === 'result') return isRemake(state.result.durationS) ? 'quiet' : 'over';
  if (state.lobby.status === 'finished') return 'quiet';
  return state.kind === 'teams' ? 'teams' : 'door';
}

/**
 * Not on the Rift (an ARAM), or it ended more than {@link OVER_FOR_MS} ago. Tonight keeps the last result up until
 * the morning.
 */
async function isNoNews(client: PublicClient, gameId: string, now: Date): Promise<boolean> {
  const { data, error } = await client
    .from('games')
    .select('started_at, duration_s, game_mode')
    .eq('id', gameId)
    .maybeSingle();
  if (error) throw new Error(`fight: the end of the last game could not be read: ${error.message}`);
  if (data === null || !matchesQueue(data.game_mode, 'sr')) return true;
  return now.getTime() - (Date.parse(data.started_at) + data.duration_s * 1_000) > OVER_FOR_MS;
}

interface Row {
  puuid: string;
  name: PlayerName;
  role: RoleValue | null;
}

/** The two teams on screen: who really started, else the draw; for a finished game its own scoreboard. */
function teamsOf(state: LiveState): { blue: readonly Row[]; red: readonly Row[] } | null {
  if (state.kind === 'in-game') return state.game;
  if (state.kind === 'result') return state.result;
  return state.kind === 'teams' ? state.teams : null;
}

/** Everybody the page may have to name: the lobby, then whoever has a seat and is not in the lobby. */
function everybody(state: LiveState): { puuid: string; name: PlayerName; rating: number }[] {
  const members = state.lobby.members.map(({ puuid, name, rating }) => ({ puuid, name, rating }));
  if (state.kind === 'in-game') return [...members, ...state.game.blue, ...state.game.red];
  if (state.kind === 'teams') return [...members, ...state.teams.blue, ...state.teams.red];
  if (state.kind === 'filling') return members;
  const played = [...state.result.blue, ...state.result.red].map(({ puuid, name, rAfter }) => ({
    puuid,
    name,
    rating: displayKustom(rAfter ?? KUSTOM_START),
  }));
  return [...members, ...played];
}

/** Ten seats, or `null` without two sides of five. */
function seatsOf(state: LiveState): FightSeat[] | null {
  const teams = teamsOf(state);
  if (teams === null) return null;
  if (teams.blue.length !== SIDE_SIZE || teams.red.length !== SIDE_SIZE) return null;
  return [...laned(teams.blue, 0), ...laned(teams.red, 1)];
}

/** One side in lane order. Every lane is taken once or none is named: half a side's lanes would read as all of it. */
function laned(rows: readonly Row[], side: 0 | 1): FightSeat[] {
  const known = LANE_ORDER.every((role) => rows.some((row) => row.role === role));
  if (!known) return rows.map((row) => ({ id: row.puuid, side, lane: null }));
  return LANE_ORDER.flatMap((role, index) =>
    rows
      .filter((row) => row.role === role)
      .map((row) => ({ id: row.puuid, side, lane: index as FightSeat['lane'] })),
  );
}

function oddsOf(state: LiveState): number | null {
  if (state.kind === 'in-game') return state.game.blueWinProb;
  if (state.kind === 'result') return state.result.blueWinProb;
  return state.kind === 'teams' ? state.teams.blueWinProb : null;
}

/** As the receipt prints it (`packages/core/src/balance/receipt.ts`). */
function percent(chance: number | null): number | null {
  return chance === null ? null : Math.round(chance * 100);
}

const NO_PRESS = { roll: null, reroll: null };

/** The admin's two presses by Tonight's own rules (`stagePress` and `rollerOf` in `TonightView`). */
function pressesOf(
  groupId: string,
  snapshot: TonightSnapshot,
  state: LiveState,
  viewer: ViewerState,
): Pick<FightLive, 'roll' | 'reroll'> {
  // 14.8: no press for a lobby no Kustom watches any more, its roster may be stale.
  if (!viewerIsAdmin(viewer) || selectedTable(snapshot)?.watched === false) return NO_PRESS;
  const route = `/api/admin/lobbies/${state.lobby.id}`;
  if (state.kind === 'filling') {
    const stage = rollStage(state.lobby);
    const rosterKey = rollRosterKey(state.lobby.members);
    if ((stage !== 'ready' && stage !== 'repair') || rosterKey === '') return NO_PRESS;
    return { roll: { url: `${route}/roll`, body: { groupId, rosterKey } }, reroll: null };
  }
  const next =
    state.kind === 'teams' && state.lobby.status === 'balanced' ? nextRerollSplit(state.teams.splits) : null;
  return {
    roll: null,
    reroll: next === null ? null : { url: `${route}/reroll`, body: { groupId, splitId: next.id } },
  };
}
