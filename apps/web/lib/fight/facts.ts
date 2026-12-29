import 'server-only';
import { KUSTOM_START } from '@customs/core';
import { loadBoard } from '../board/load';
import type { BoardRow } from '../board/types';
import { cachedRead } from '../cache/cached';
import { groupTag, NAMES_TAG } from '../cache/tags';
import { ddragonChampionId, ddragonChampionKeys } from '../champs/ddragon';
import { championLane } from '../champs/lanes';
import { championName } from '../champs/names';
import { gameMinutes } from '../games/duration';
import { matchesQueue } from '../games/queue';
import { isRemake } from '../games/remake';
import type { HistorySeat } from '../games/types';
import { historyGameOf } from '../games/view';
import type { PageGroup } from '../groups/pageGroup';
import { gameScores } from '../ingest/fold';
import { inLaneOrder, LANE_ORDER } from '../laneOrder';
import { printedName } from '../names/distinct';
import { loadRosterLabels, type NameLabels, readRosterInputs } from '../names/roster';
import { civilDayKey, nightStart } from '../night';
import { samePairs } from '../people/samePerson';
import { createPublicClient, type PublicClient } from '../publicClient';
import { displayDelta } from '../ratingDisplay';
import { loadWindowGames } from '../stats/load';
import type { StatsGame, StatsPlayer, StatsRow } from '../stats/types';
import { nightTimeZone } from '../tonight/night';
import { type LaneSeat, lanesOf } from './lanes';

/**
 * Everything Fight Night works from: the group's Rift rounds, oldest first, with their ten fighters, and
 * everybody who fought in them. The belt, the head to heads and the records are worked out from this in the
 * browser, never here.
 *
 * No number is made here. Every one is what the game page and the Board already print, by the same functions:
 * `historyGameOf` (lanes, MVP and ACE), `gameScores` (who played how well), `displayDelta` (the change),
 * `playedOddsOf` through the stats loader (blue's chance), `loadBoard` (Rating, place, won, lost), `nightStart`
 * (which night). Anon key only, the same answer for every viewer, and no Discord id, tag line or e-mail in it.
 *
 * One thing the game page does not know: most of the lanes that were never saved, worked out from all the other
 * rounds, and the few that only the players could tell (`lanes.ts`). Who was MVP and ACE does not change with them.
 *
 * Left out: ARAM, a remake (it has no result) and anything that was not five against five.
 */

/**
 * Player, side 0 blue 1 red, lane, champion, then the scoreboard. A lane is 0 to 4, the same plus 5 when it is only our
 * guess (`lanes.ts`), -1 when nobody knows it. A page from before that day takes a guess for unknown, as it always did.
 */
export type PackedRow = [
  player: number,
  side: 0 | 1,
  lane: number,
  champion: number,
  kills: number,
  deaths: number,
  assists: number,
  damage: number,
  gold: number,
  cs: number,
  vision: number | null,
  /** `null` when the round was not rated. */
  change: number | null,
  /** 1 MVP, 2 ACE. */
  mark: 0 | 1 | 2,
  /**
   * The performance score the MVP is picked by, times 10,000: which of the two in a lane played better. `null`
   * when nobody knows the lane, or the round has no numbers for it.
   */
  score: number | null,
];

/** Rating, place, won and lost as on the Board; no place while settling. */
export type PackedPerson = [
  puuid: string,
  name: string,
  rating: number,
  place: number | null,
  won: number,
  lost: number,
];

export type PackedRound = [
  id: string,
  /** The night it belongs to, `2026-12-24`. */
  date: string,
  minutes: number,
  winner: 0 | 1,
  /** Blue's chance before the round, in whole percent. */
  blue: number | null,
  /** 0 rated, 1 not rated, 2 voided. */
  state: 0 | 1 | 2,
  rows: PackedRow[],
  /** Only there, and 1, when it was not played in Fearless (`games.mode`): then it took nobody off the list. */
  other?: 1,
];

export interface Packed {
  about: string;
  row: string;
  /** The Data Dragon key, with the name beside it where the two differ. */
  champs: (string | [key: string, name: string])[];
  /** The usual lane of each of them, one sign a champion: 0 to 4, or `-` when nobody filed it yet. */
  lanes: string;
  /** Champions with a cut-out. It only breaks a tie for somebody's poster champion. */
  cut: string[];
  /** Most rounds first. */
  people: PackedPerson[];
  /** Oldest first. */
  rounds: PackedRound[];
  /**
   * Somebody's old account and the main one that carries its rounds, so an old link or a remembered name can lead
   * there. Absent when there is nobody like that, and while the old account still has rounds of its own.
   */
  same?: [old: string, main: string][];
}

const ABOUT = 'Packed. Do not read this by hand: import facts.ts, it unpacks it.';
const ROW =
  'player, side 0 blue 1 red, lane 0 to 4 or 5 to 9 the same as a guess or -1 unknown, champion, kills, deaths, assists, damage, gold, cs, vision, rating change, 1 MVP 2 ACE, performance score times 10000';

const CUT =
  'Ahri Akali Amumu Aphelios Ashe AurelionSol Braum Briar Corki Darius Diana DrMundo Ekko Ezreal Fizz Gangplank Gnar Janna Jhin Jinx Kaisa Karma Kassadin Katarina Kayle Kayn KSante Leona Lulu Lux Malzahar MissFortune Nocturne Orianna Pyke Qiyana Rell Rumble Samira Shaco Sivir Swain Thresh Trundle Twitch Urgot Viego Viktor Volibear Warwick Xayah Xerath Yunara Yuumi Zac Zed Zeri Ziggs Zoe Zyra'.split(
    ' ',
  );

/** Where the app's own table is shorter than the champion's name. */
const FULL_NAMES: Readonly<Record<string, string>> = { Nunu: 'Nunu & Willump' };

/** A lost race with the rating fold is on the page for two minutes at most. */
const REVALIDATE_S = 120;

const cachedFacts = cachedRead(
  'fight-facts-v6',
  (groupId: string, timeZone: string) => readFightFacts(createPublicClient(), groupId, timeZone),
  {
    tags: (groupId) => [
      groupTag('games', groupId),
      groupTag('stats', groupId),
      groupTag('roster', groupId),
      NAMES_TAG,
    ],
    revalidate: REVALIDATE_S,
  },
);

/**
 * The group's {@link Packed}, from the server cache; a stored, rated, voided or renamed something drops it.
 * Throws when a read fails (never cached): the caller decides what the page shows then.
 */
export async function loadFightFacts(group: Pick<PageGroup, 'id'>): Promise<Packed> {
  return cachedFacts(group.id, nightTimeZone());
}

/** The reads: the games with everything the game page knows of them, the Board, the names, the stamps. */
export async function readFightFacts(
  client: PublicClient,
  groupId: string,
  timeZone: string,
): Promise<Packed> {
  const window = { window: 'all-time' as const, groupId, timeZone };
  // The loader's own two switches beside the mode: lanes of old games (the facts) and blue's chance.
  const extras = { withGameMode: true, withRawFacts: true, withOdds: true };
  // The group's accounts, read once: for the names and for whose two accounts are one.
  const inputs = readRosterInputs(client, groupId);
  const [{ games, players }, board, labels, stamps, roster] = await Promise.all([
    loadWindowGames(client, window, extras),
    loadBoard(client, window),
    loadRosterLabels(client, groupId, [], { inputs }),
    readStamps(client, groupId),
    // A failed read is logged by the labels: plain names, and no old link leads anywhere for a while.
    inputs.then(({ roster }) => roster.map(({ puuid }) => puuid)).catch((): string[] => []),
  ]);
  const facts = packFightFacts({ games, players, board: board.rows, labels, ...stamps, timeZone });
  return { ...facts, ...oneRecord(facts.people, roster) };
}

/** {@link Packed.same}: the pairs of this group whose rounds have moved. */
export function oneRecord(people: readonly PackedPerson[], roster: readonly string[]): Pick<Packed, 'same'> {
  const fought = new Set(people.map(([puuid]) => puuid));
  const same = samePairs(roster).filter(([old, main]) => !fought.has(old) && fought.has(main));
  return same.length === 0 ? {} : { same };
}

export interface FightInput {
  /** Newest first, as the stats loader answers. */
  games: readonly StatsGame[];
  players: readonly StatsPlayer[];
  /** All time, in the Board's order: the ranked first, then the settling. */
  board: readonly BoardRow[];
  labels: NameLabels;
  voided: ReadonlySet<string>;
  /** The games that were not played in Fearless. */
  other: ReadonlySet<string>;
  timeZone: string;
}

/** Pure: rows in, the packed facts out. */
export function packFightFacts({
  games,
  players,
  board,
  labels,
  voided,
  other,
  timeZone,
}: FightInput): Packed {
  const roster = new Map(players.map((player) => [player.puuid, player]));
  const fights = games.filter(isFight).reverse();
  const people = packPeople(fights, roster, board, labels);
  const placeOf = new Map(people.map(([puuid], index) => [puuid, index]));
  const champions = championTable();

  const rounds = cardsOf(fights, roster, timeZone).map(({ game, rows, blue, red, guessed }): PackedRound => {
    const scores = scoresOf(game, [...blue, ...red]);
    const pack =
      (side: 0 | 1) =>
      (seat: HistorySeat): PackedRow => {
        const row = rows.get(seat.puuid);
        return [
          placeOf.get(seat.puuid) as number,
          side,
          seat.role === null
            ? -1
            : LANE_ORDER.indexOf(seat.role) + (guessed.has(seat.puuid) ? LANE_ORDER.length : 0),
          champions.indexOf(row?.championId ?? null, seat.champion),
          seat.kills,
          seat.deaths,
          seat.assists,
          asPrinted(seat.damageToChamps),
          asPrinted(seat.gold),
          seat.cs,
          seat.vision,
          changeOf(row),
          seat.award === 'mvp' ? 1 : seat.award === 'ace' ? 2 : 0,
          scores.get(seat.puuid) ?? null,
        ];
      };
    const round: PackedRound = [
      game.id,
      civilDayKey(nightStart(new Date(game.startedAt), timeZone), timeZone),
      gameMinutes(game.durationS),
      game.winningSide === 100 ? 0 : 1,
      game.blueWinProb == null ? null : Math.round(game.blueWinProb * 100),
      voided.has(game.id) ? 2 : game.rows.every((row) => row.rAfter !== null) ? 0 : 1,
      [...blue.map(pack(0)), ...red.map(pack(1))],
    ];
    if (other.has(game.id)) round.push(1);
    return round;
  });

  // After the rounds: a champion newer than the pinned version joins the list while they are packed.
  const lanes = champions.lanes.join('');
  return { about: ABOUT, row: ROW, champs: champions.list, lanes, cut: CUT, people, rounds };
}

/** A Rift game with a result and five on each side. */
function isFight(game: StatsGame): boolean {
  return (
    matchesQueue(game.gameMode, 'sr') &&
    !isRemake(game.durationS) &&
    game.rows.length === 10 &&
    game.rows.filter((row) => row.side === 100).length === 5
  );
}

interface Card {
  game: StatsGame;
  rows: ReadonlyMap<string, StatsRow>;
  /** Top to support; anybody whose lane nobody knows comes last. */
  blue: HistorySeat[];
  red: HistorySeat[];
  /** Whose lane is only our guess. */
  guessed: ReadonlySet<string>;
}

/** Every round as the game page prints it, but with the lanes of `lanes.ts`, which needs all of them at once. */
function cardsOf(
  fights: readonly StatsGame[],
  roster: ReadonlyMap<string, StatsPlayer>,
  timeZone: string,
): Card[] {
  const cards = fights.map((game): Omit<Card, 'guessed'> => {
    const { blue, red } = historyGameOf(game, roster, null, timeZone, { award: true });
    return {
      game,
      rows: new Map(game.rows.map((row) => [row.puuid, row])),
      blue: blue.seats,
      red: red.seats,
    };
  });
  const lanes = lanesOf(
    cards.map(({ game, rows, blue, red }) => {
      const seat = ({ puuid, role, champion }: HistorySeat): LaneSeat => {
        const id = rows.get(puuid)?.championId ?? null;
        return { puuid, champ: (id === null ? null : ddragonChampionId(id)) ?? champion, role };
      };
      return { id: game.id, sides: [blue.map(seat), red.map(seat)] };
    }),
  );
  return cards.map((card) => {
    const known = lanes.get(card.game.id);
    const laned = (seats: readonly HistorySeat[]) =>
      inLaneOrder(seats.map((seat) => ({ ...seat, role: known?.get(seat.puuid)?.role ?? null })));
    const guessed = new Set([...(known ?? [])].flatMap(([puuid, { guess }]) => (guess ? [puuid] : [])));
    return { ...card, blue: laned(card.blue), red: laned(card.red), guessed };
  });
}

/**
 * The performance score of everybody whose lane is known, times 10,000: the same function and the same
 * numbers that name the MVP. A score is somebody's own line against the best of the ten, weighed by their own
 * lane and by nobody else's. So one unknown lane does not cost the other nine theirs: it goes in under a
 * stand-in, and its own score is left out.
 */
function scoresOf(game: StatsGame, seats: readonly HistorySeat[]): ReadonlyMap<string, number> {
  const lanes = new Map(seats.map((seat) => [seat.puuid, seat.role]));
  const scores = gameScores(game.rows.map((row) => ({ ...row, role: lanes.get(row.puuid) ?? 'mid' })));
  return new Map(
    (scores ?? [])
      .filter(({ puuid }) => (lanes.get(puuid) ?? null) !== null)
      .map(({ puuid, score }) => [puuid, Math.round(score * 10_000)]),
  );
}

/**
 * Everybody with a round, under the name the Board prints (two people with one name are told apart there).
 * Somebody who only fought in unrated rounds is not on the Board yet: the start Rating, no place, 0 and 0.
 */
function packPeople(
  fights: readonly StatsGame[],
  roster: ReadonlyMap<string, StatsPlayer>,
  board: readonly BoardRow[],
  labels: NameLabels,
): PackedPerson[] {
  const fought = new Map<string, number>();
  for (const { rows } of fights)
    for (const { puuid } of rows) fought.set(puuid, (fought.get(puuid) ?? 0) + 1);
  const onBoard = new Map(board.map((row) => [row.puuid, row]));
  const places = new Map(board.filter((row) => !row.settling).map((row, index) => [row.puuid, index + 1]));

  return [...fought]
    .map(([puuid, count]) => {
      const row = onBoard.get(puuid);
      const person: PackedPerson = [
        puuid,
        printedName(roster.get(puuid)?.name ?? null, labels.get(puuid)),
        row?.rating ?? KUSTOM_START,
        places.get(puuid) ?? null,
        row?.wins ?? 0,
        row?.losses ?? 0,
      ];
      return { person, count, rated: row?.games ?? 0 };
    })
    .sort((a, b) => b.count - a.count || b.rated - a.rated || a.person[1].localeCompare(b.person[1], 'en'))
    .map(({ person }) => person);
}

/** The change as the page prints it, or `null` for a round that moved nothing. Never `-0`. */
function changeOf(row: StatsRow | undefined): number | null {
  if (row === undefined || row.rBefore === null || row.rAfter === null) return null;
  const change = displayDelta(row.rBefore, row.rAfter);
  return change === 0 ? 0 : change;
}

/** `29,134` is `29.1k` on every scoreboard (`formatDamage`), so it is 29100 here: one number everywhere. */
function asPrinted(value: number): number {
  return value >= 1_000 ? Math.round(Number((value / 1_000).toFixed(1)) * 1_000) : Math.round(value);
}

/**
 * Every champion of the pinned Data Dragon, in the order of its keys, and a champion's place in that list. One
 * that is newer than the pinned version goes to the end under the name the client gave it.
 */
function championTable(): {
  list: Packed['champs'];
  lanes: string[];
  indexOf: (id: number | null, printed: string | null) => number;
} {
  const list: Packed['champs'] = [];
  const lanes: string[] = [];
  const places = new Map<number | null, number>();
  const add = (id: number | null, key: string, name: string): number => {
    places.set(id, list.length);
    const lane = id === null ? null : championLane(id);
    lanes.push(lane === null ? '-' : String(LANE_ORDER.indexOf(lane)));
    return list.push(key === name ? key : [key, name]) - 1;
  };
  const known = ddragonChampionKeys().flatMap((id) => {
    const key = ddragonChampionId(id);
    return key === null ? [] : [{ id, key, order: key.toLowerCase() }];
  });
  known.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
  for (const { id, key } of known) add(id, key, FULL_NAMES[key] ?? championName(id));

  return {
    list,
    lanes,
    indexOf: (id, printed) => {
      const name = printed ?? championName(id);
      return places.get(id) ?? add(id, name.replace(/[^A-Za-z0-9]/g, ''), name);
    },
  };
}

/**
 * What a game's own row says beside its result: the ids of the voided ones (`games.void_reason`: an admin's, or
 * one that ended early), and of those that were not played in Fearless (`games.mode`, stamped by 0024's trigger).
 */
async function readStamps(
  client: PublicClient,
  groupId: string,
): Promise<Pick<FightInput, 'voided' | 'other'>> {
  const { data, error } = await client
    .from('games')
    .select('id, mode, void_reason')
    .eq('group_id', groupId)
    .or('void_reason.not.is.null,mode.neq.fearless');
  if (error) throw new Error(`fight: game stamp lookup failed: ${error.message}`);
  const rows = data ?? [];
  return {
    voided: new Set(rows.filter((row) => row.void_reason !== null).map((row) => row.id)),
    other: new Set(rows.filter((row) => row.mode !== 'fearless').map((row) => row.id)),
  };
}
