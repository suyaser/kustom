import type { Duel, DuelCard, DuelSide } from './model';

/**
 * A tournament of duels. Whoever wants to signs up, the site draws the bracket, and every match in it is an ordinary
 * duel (`model.ts`): the same cards, the same poster, the same two taps for the result. It counts for the ladder, the
 * titles and the rivals like any other, and never for the crown.
 *
 * One tournament is one document ({@link Cup}) with its matches inside, so a result and the step it opens in the bracket
 * are one write: nobody can move up twice, and no match can be forgotten. Who plays whom is worked out from the plan of
 * the bracket and what has been decided so far (`cup.ts`). The clock and the calendar come in from outside; the dice are
 * in the document, so every reader sees the same draw.
 */

/** With two it is a duel. */
export const CUP_LEAST = 3;
export const CUP_MOST = 32;

/** One life: lose and you are out. Two: whoever loses once goes on in the lower bracket. */
export type CupLives = 1 | 2;

/** How many games a match has: `short` one each, `normal` one each and a final over three, `long` three and a final over five. */
export const CUP_GAMES = ['short', 'normal', 'long'] as const;
export type CupGames = (typeof CUP_GAMES)[number];
/** Games somebody has to win. */
export const CUP_NEEDS: Record<CupGames, { match: 1 | 2; final: 1 | 2 | 3 }> = {
  short: { match: 1, final: 1 },
  normal: { match: 1, final: 2 },
  long: { match: 2, final: 3 },
};

/** Who meets whom: drawn by lot, by the ladder of the month (the best ones meet last), or as whoever runs it sets the list. */
export const CUP_ORDERS = ['draw', 'ladder', 'hand'] as const;
export type CupOrder = (typeof CUP_ORDERS)[number];

/** How long somebody has to lock a champion, and to answer. An hour is enough to finish a round of five against five first. */
export const CUP_MINUTES = [30, 60, 1_440, 2_880] as const;
export type CupMinutes = (typeof CUP_MINUTES)[number];

export interface CupRules {
  lives: CupLives;
  /** Of every match. Spin draws one for each. */
  card: DuelCard;
  games: CupGames;
  order: CupOrder;
  minutes: CupMinutes;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Sign-ups are open at least and at most this long. */
export const CUP_SIGN_UP_MS = [10 * MIN, 14 * 24 * HOUR] as const;
/** From both champions to the result, however short the steps are: a game has to fit in. */
export const CUP_PLAY_MS = 2 * HOUR;
/** A host who never comes must not keep a whole tournament waiting. */
export const CUP_HOST_MS = 24 * HOUR;
/** So long a host can still correct the final. */
export const CUP_FIX_MS = 24 * HOUR;
/** A match that the clock has opened begins at its exact moment when somebody looks this soon, and else when they do. */
export const CUP_QUIET_MS = MIN;

/** What a duel knows about the tournament it is a match of. */
export interface DuelInCup {
  id: string;
  /** The number of the match in the bracket. */
  no: number;
  /** Games somebody has to win. */
  needs: number;
  /** How long each step may take. */
  ms: number;
  /** The ladder's K, for what the clock decides. */
  k: number;
  /** Who comes into the final unbeaten, when everybody had two lives: they are one game up from the start. */
  lead?: DuelSide;
}

/** Where one side of a match comes from: a place on the list (from 1), or the winner or the loser of another match. */
export type CupFrom = { seed: number } | { won: number } | { lost: number };
/** `up`: the only bracket there is, or the one of those who have not lost yet. `down`: one more loss and they are out. */
export type CupPart = 'up' | 'down' | 'final';
/** One match of the empty bracket. */
export interface CupSpot {
  /** From 1, and never before the matches its two come from. */
  no: number;
  part: CupPart;
  /** The column inside its part, from 0. */
  round: number;
  /** The place in its column from the top, from 0. */
  spot: number;
  a: CupFrom;
  b: CupFrom;
}

export interface CupEntry {
  who: string;
  at: number;
  /** The champions they had played here by then: a Roulette gives them one they surely own. */
  owns: string[];
}
/** A host has put somebody through. `who: null`: neither of the two. */
export interface CupPut {
  who: string | null;
  by: string;
  at: number;
}

/** `few`: not enough people by the time it should have started. `called`: whoever runs it, or a host, called it off. */
export type CupOff = 'few' | 'called';
export type CupStep =
  | { name: 'open' }
  | { name: 'on'; since: number }
  /** `won: null`: in the end nobody was left. */
  | { name: 'done'; since: number; won: string | null }
  | { name: 'off'; since: number; why: CupOff; by: string | null };

export interface Cup {
  /** What tells it from a duel in the table they share. */
  kind: 'cup';
  id: string;
  /** The first of the group, the second, ... One that never started leaves its number to the next. */
  no: number;
  /** Who opened it, and runs it until it starts. */
  by: string;
  at: number;
  /** Sign-ups end here, and it starts by itself. */
  until: number;
  rules: CupRules;
  /** Whoever signed up, in the order they came or as they were set. From the start on this is the order of the bracket. */
  in: CupEntry[];
  /** Where all its dice come from. Never leaves the server. */
  dice: number;
  /** Every champion there was when it opened. */
  champs: string[];
  /** The ladder's K when it opened. */
  k: number;
  /** The last change of the start or the rules. `n`: the how manieth it is that the group's Discord has to hear of. */
  edit?: { n: number; by: string; at: number };
  /** The matches that have both their people, by number. */
  duels: Record<string, Duel>;
  puts: Record<string, CupPut>;
  /** Who gave up or was taken out after the start, by puuid, and when. */
  gone: Record<string, number>;
  /** When the bracket was drawn. */
  started: number | null;
  /** What the group's Discord has heard already ({@link CupTell}). */
  told: string[];
  step: CupStep;
}

/* ------------------------------------------------------------------------------------------- what one visitor sees */

/** How a match was decided. `free`: there was nobody to play. `late`, `left`: the other one did not come, or gave up. */
export type CupHow = 'played' | 'free' | 'late' | 'left' | 'host' | 'nobody';

export interface CupMatch extends CupSpot {
  /** "Semi-final", the same words everywhere. */
  name: string;
  /** Who is in it, as far as that is known. */
  who: Record<DuelSide, string | null>;
  /** This side stays empty for good, so whoever is on the other one goes through without a game. */
  empty: Record<DuelSide, boolean>;
  /** The duel, once both are known. Its view is in `DuelBoard.duels` for the tournament that is on and the last one. */
  duel: string | null;
  score: Record<DuelSide, number>;
  /** `null` until it is decided, and when neither went through. */
  won: DuelSide | null;
  how: CupHow | null;
  /** When it was decided. */
  at: number | null;
  /** The viewer is a host who can put one of the two through, also after it was decided wrongly. */
  puts: boolean;
}

export interface CupPlayer {
  who: string;
  /** Lives they have left. 0: out. */
  lives: number;
  /** The match that put them out. */
  out: number | null;
}

export type CupPress = 'join' | 'quit' | 'start' | 'stop' | 'kick' | 'move' | 'edit';

export interface CupView {
  id: string;
  no: number;
  by: string;
  at: number;
  rules: CupRules;
  step: CupStep['name'];
  since: number;
  /** While it takes sign-ups: when it starts by itself. */
  until: number | null;
  /** While it takes sign-ups: who has changed the start or the rules last, and when. */
  edited: { by: string; at: number } | null;
  most: number;
  least: number;
  /** Before the start in the order of the list, from then on in the order of the bracket. */
  players: CupPlayer[];
  /** Every match by its number, as soon as it has started. Those that stay empty on both sides are left out. */
  matches: CupMatch[];
  /** The number of `me`'s match that is on or comes next. */
  mine: number | null;
  /** Exactly the buttons to show. */
  does: CupPress[];
  won: string | null;
  second: string | null;
  /** Whoever went out in a semi-final, or the one who lost the last match of the lower bracket. */
  third: string[];
  off: { why: CupOff; by: string | null } | null;
}

/** A tournament somebody has won. */
export interface CupChampion {
  cup: string;
  no: number;
  who: string;
  at: number;
  players: number;
}

/**
 * What the group's Discord hears of a tournament: it is open, it has changed (`e2`: for the second time), it has started,
 * a match is up, somebody has won it, it is off.
 */
export type CupTell = 'open' | `e${number}` | 'on' | `m${number}` | 'done' | 'off';
