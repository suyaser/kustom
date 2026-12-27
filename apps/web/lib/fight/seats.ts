import type { RoleValue, SideValue } from '@customs/db';
import { LANE_ORDER } from '../laneOrder';

/**
 * Who stands on which side and in which lane before the game starts, for Fight Night. Pure.
 *
 * The draw is a suggestion (decision row M21 D1), and this group rarely plays it: of its last 40 draws one was
 * played as drawn. The League lobby is what they do play. Its sides, which every companion post carries
 * (`lobby_members.side`), were the sides of the finished game in 121 of 121 games. So before the start Fight
 * Night shows how everybody sits, and a draw only while it is news or while they sit the way it says. The role
 * each of them picked in that lobby (`lobby_members.role`, since companion 1.0.3) is their lane.
 *
 * Nothing here reads champ select: the source is the lobby the companion posts anyway.
 */
export interface Sitter {
  puuid: string;
  /** `lobby_members.side`: where the client has them right now. */
  side: SideValue | null;
  isSpectator: boolean;
}

/** Top, jungle, mid, ADC, support: the place in {@link LANE_ORDER}. */
export type LaneNumber = 0 | 1 | 2 | 3 | 4;
/** The lane everybody picked in the League lobby, by puuid. Whoever picked none is not in it. */
export type LobbyPicks = ReadonlyMap<string, LaneNumber>;

export interface Sides {
  blue: readonly string[];
  red: readonly string[];
}

/** How long a draw stays up although nobody sits the way it says: everybody has to see it, and to move. */
export const DRAW_IS_NEWS_MS = 45_000;

const SIDE_SIZE = 5;
const BLUE = 100;
const RED = 200;

/** Five and five the way they sit in the League lobby, in join order. `null`: anything else, so no teams yet. */
export function sittingOf(members: readonly Sitter[]): Sides | null {
  const on = (side: SideValue): string[] =>
    members.filter((member) => !member.isSpectator && member.side === side).map((member) => member.puuid);
  const blue = on(BLUE);
  const red = on(RED);
  return blue.length === SIDE_SIZE && red.length === SIDE_SIZE ? { blue, red } : null;
}

/**
 * The roles picked in the League lobby, as they are: two of one side can have picked the same, and the page sorts
 * that out. Empty when nobody picked one and when no companion in the lobby tells them.
 */
export function picksOf(
  members: readonly { puuid: string; isSpectator: boolean; lobbyRole?: RoleValue | null | undefined }[],
): LobbyPicks {
  const picks = new Map<string, LaneNumber>();
  for (const { puuid, isSpectator, lobbyRole } of members) {
    const lane = lobbyRole ? LANE_ORDER.indexOf(lobbyRole) : -1;
    if (!isSpectator && lane >= 0) picks.set(puuid, lane as LaneNumber);
  }
  return picks;
}

/** They sit the way the draw says, on its sides or on swapped ones: the same two teams either way. */
export function sitsAs(sitting: Sides, drawn: Sides): 'drawn' | 'swapped' | null {
  if (same(sitting.blue, drawn.blue) && same(sitting.red, drawn.red)) return 'drawn';
  if (same(sitting.blue, drawn.red) && same(sitting.red, drawn.blue)) return 'swapped';
  return null;
}

/** Whether a draw nobody sits by is still up. A time that cannot be read counts as an old draw. */
export function drawIsNews(drawnAt: string | null, now: Date): boolean {
  const at = drawnAt === null ? Number.NaN : Date.parse(drawnAt);
  return now.getTime() - at < DRAW_IS_NEWS_MS;
}

function same(a: readonly string[], b: readonly string[]): boolean {
  const all = new Set(b);
  return a.length === b.length && a.every((puuid) => all.has(puuid));
}
