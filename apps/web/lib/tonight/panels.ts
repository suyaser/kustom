import type { PanelRow, Scene, Tint } from '@/app/_hall/types';
import { isRemake } from '../games/remake';
import type { PageGroup } from '../groups/pageGroup';
import { PLAYERS_PER_GAME } from '../lobbyRules';
import { groupHref } from '../nav';
import { displayDelta, formatWebDelta } from '../ratingDisplay';
import { renderWebName } from './copy';
import type { LastGame } from './lastGame';
import { tonightRoles } from './roles';
import type { KickoffSeatView, PlayerName, ResultView, SeatView, TonightState } from './types';
import { LANE_WORD } from './words';

/**
 * The ten panels on the wings and the light on the ten desks, for every state of the night
 * (docs/05-design.md 16.2, M24). Panel and desk are the same person: rows 0 to 4 are the left wing from
 * the top, 5 to 9 the right one. Once there are teams, left is Blue, right is Red, in lane order.
 *
 * White is a friend with no side yet, and always you. A side's own colour is its light; `*mid` is the
 * side that won at rest, `*off` the side that lost.
 */
export interface TonightPanels {
  rows: PanelRow[];
  scene: Scene;
}

/** People take the ten chairs left, right, left, right, so both wings fill at the same time. */
export function chairOf(arrival: number): number {
  return arrival % 2 === 1 ? 5 + (arrival - 1) / 2 : arrival / 2;
}

const OPEN: PanelRow = { name: 'Open', fill: 'dark', quiet: true };

interface Person {
  puuid: string;
  name: PlayerName;
  nameSuffix?: string | null | undefined;
}

export function tonightPanels(
  state: TonightState,
  puuid: string | null,
  group: Pick<PageGroup, 'id' | 'slug'>,
  lastGame: LastGame | null | undefined = undefined,
): TonightPanels {
  const base = (person: Person): Pick<PanelRow, 'name' | 'suffix' | 'you' | 'href'> => ({
    name: renderWebName(person.name),
    suffix: person.nameSuffix ?? null,
    you: person.puuid === puuid,
    href: groupHref(group, { page: 'player', puuid: person.puuid }),
  });

  if (state.kind === 'idle') {
    const rows =
      lastGame == null
        ? Array.from({ length: 10 }, () => OPEN)
        : resultRows(lastGame.result, null, base, true);
    return {
      rows,
      scene: { place: 'tonight', power: 0.05, cup: 1, here: Array(10).fill(false) as boolean[] },
    };
  }

  if (state.kind === 'filling') {
    const rows: PanelRow[] = Array.from({ length: PLAYERS_PER_GAME }, () => OPEN);
    state.lobby.members.slice(0, PLAYERS_PER_GAME).forEach((member, arrival) => {
      const { main } = tonightRoles(member);
      rows[chairOf(arrival)] = {
        ...base(member),
        sub: main === null ? null : LANE_WORD[main],
        num: String(member.rating),
        fill: 'white',
      };
    });
    const count = Math.min(state.lobby.members.length, PLAYERS_PER_GAME);
    return {
      rows,
      scene: {
        ...lit(rows),
        left: 'white',
        right: 'white',
        power: count === PLAYERS_PER_GAME ? 0.62 : 0.04 + count * 0.034,
        cup: 0.35,
      },
    };
  }

  if (state.kind === 'result') return played(state.result, puuid, base);
  // A finished game the ratings did not count: the teams that played, no change beside a name.
  if (state.kind === 'teams' && state.lobby.status === 'finished' && state.lobby.result !== null) {
    return played(state.lobby.result, puuid, base);
  }

  const teams: {
    blue: readonly (SeatView | KickoffSeatView)[];
    red: readonly (SeatView | KickoffSeatView)[];
  } = state.kind === 'in-game' ? state.game : state.teams;
  const rows = five(teams.blue)
    .concat(five(teams.red))
    .map((seat, index): PanelRow => {
      const side = index < 5 ? 'blue' : 'red';
      if (seat === undefined) return { name: '', fill: `${side}off` };
      return {
        ...base(seat),
        sub: seat.role === null ? null : LANE_WORD[seat.role],
        fill: seat.puuid === puuid ? 'white' : side,
      };
    });
  const on = state.kind === 'in-game' || state.lobby.status === 'in_game';
  return {
    rows,
    scene: {
      ...lit(rows),
      seats: rows.map((_, index) => (index < 5 ? 'blue' : 'red')),
      left: 'blue',
      right: 'red',
      power: on ? 0.3 : 1,
      mine: on ? -1 : rows.findIndex((row) => row.you),
      cup: on ? 0 : 0.42,
      rest: on,
    },
  };
}

function played(
  result: ResultView,
  puuid: string | null,
  base: (person: Person) => Pick<PanelRow, 'name' | 'suffix' | 'you' | 'href'>,
): TonightPanels {
  const rows = resultRows(result, puuid, base, false);
  if (isRemake(result.durationS)) {
    return { rows, scene: { ...lit(rows), power: 0.2, cup: 0 } };
  }
  const won: Tint = result.winningSide === 100 ? 'blue' : 'red';
  return {
    rows,
    scene: {
      ...lit(rows),
      seats: rows.map((_, index) => (index < 5 === (won === 'blue') ? won : 'off')),
      left: won,
      right: won,
      power: 1,
      mine: rows.findIndex((row) => row.you && row.fill === 'white'),
      cup: 1,
    },
  };
}

/** Ten rows of a finished game. `rest`: the last game on an idle night, with the light down. */
function resultRows(
  result: ResultView,
  puuid: string | null,
  base: (person: Person) => Pick<PanelRow, 'name' | 'suffix' | 'you' | 'href'>,
  rest: boolean,
): PanelRow[] {
  const nobody = isRemake(result.durationS);
  return five(result.blue)
    .concat(five(result.red))
    .map((seat, index): PanelRow => {
      const side = index < 5 ? 'blue' : 'red';
      const won = !nobody && (result.winningSide === 100) === (side === 'blue');
      if (seat === undefined) return { name: '', fill: `${side}off` };
      const award =
        seat.puuid === result.award?.mvpPuuid ? 'MVP' : seat.puuid === result.award?.acePuuid ? 'ACE' : null;
      return {
        ...base(seat),
        sub: award ?? (seat.role === null ? null : LANE_WORD[seat.role]),
        num:
          seat.rBefore === null || seat.rAfter === null
            ? null
            : formatWebDelta(displayDelta(seat.rBefore, seat.rAfter)),
        fill: rest
          ? won
            ? `${side}mid`
            : `${side}off`
          : seat.puuid === puuid
            ? 'white'
            : won
              ? side
              : `${side}off`,
      };
    });
}

/** Five places a side, whatever came back. */
function five<T>(side: readonly T[]): (T | undefined)[] {
  return Array.from({ length: 5 }, (_, index) => side[index]);
}

/** The light and the names, straight from the panels. */
function lit(rows: readonly PanelRow[]): Scene {
  return {
    place: 'tonight',
    seats: rows.map(
      (row): Tint => (row.fill === 'white' || row.fill === 'blue' || row.fill === 'red' ? row.fill : 'off'),
    ),
    names: rows.map((row) => (row.quiet ? '' : row.name)),
    here: rows.map((row) => !row.quiet && row.name !== ''),
  };
}
