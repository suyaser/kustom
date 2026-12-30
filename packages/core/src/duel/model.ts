import type { DuelInCup } from './cup-model';

/**
 * The Rift Duel: one member of a group against another, arranged on the site and played in a normal custom game.
 *
 * One duel is one document ({@link Duel}). Everything else, the crown, the ladder, the titles, the rivals and the news,
 * is worked out from the list of them (`season.ts`), so no number can ever say something else than the duels do.
 * Pure: the clock, the dice and the calendar come in from outside.
 *
 * It has nothing to do with the group's Rating, the lane points, the lane titles or the belt. Those are about 5v5.
 */

/** `a` called, `b` was called. */
export type DuelSide = 'a' | 'b';

export const DUEL_CARDS = ['classic', 'mirror', 'roulette', 'choice', 'spin'] as const;
export type DuelCard = (typeof DUEL_CARDS)[number];
/** What is really played. Spin lands on one of these. */
export const DUEL_PLAYED_CARDS = ['classic', 'mirror', 'roulette', 'choice'] as const;
export type DuelPlayedCard = (typeof DUEL_PLAYED_CARDS)[number];

/** First blood, the first tower or 100 CS: whoever has one of them first wins. */
export const DUEL_WAYS = ['blood', 'tower', 'cs'] as const;
export type DuelWay = (typeof DUEL_WAYS)[number];
/** `gaveup`: the game ended before any of the three, or somebody left a crown duel half way. Nobody presses this one. */
export type DuelEnd = DuelWay | 'gaveup';

export interface DuelResult {
  won: DuelSide;
  way: DuelEnd;
  at: number;
  /** Who said so: the two of them, the group's PC app, or a host. */
  by: 'players' | 'app' | 'host';
  /** `games.id` and its length, when the PC app caught it. */
  game?: string;
  seconds?: number;
}

/** One game. A duel has one, a duel for the crown up to three. */
export interface DuelRound {
  /** The champions the site gave: one for both (Mirror), or three each (Roulette). */
  offer?: Record<DuelSide, string[]>;
  /** What each of them locked. Under Enemy's Choice that is the champion the OTHER one has to play. */
  lock: Partial<Record<DuelSide, { champ: string; at: number }>>;
  result?: DuelResult;
}

/** `late`: somebody let the time run out. `left`: after they had accepted. */
export type DuelOff = 'refused' | 'withdrawn' | 'late' | 'left' | 'host';

export interface DuelSaid {
  by: DuelSide;
  won: DuelSide;
  way: DuelWay;
}

export type DuelStep =
  /** Waits for an answer: `b`, or anybody. */
  | { name: 'called'; since: number }
  /** Both lock a champion in secret. */
  | { name: 'pick'; since: number }
  /** Both are locked and everybody sees the poster. `quits`: who wants to call it off, while the other one has not said so. */
  | { name: 'play'; since: number; quits?: DuelSide }
  /** Somebody pressed who won. The loser's word counts after {@link DUEL_UNDO_MS}, the winner's needs a yes. */
  | ({
      name: 'said';
      since: number;
      k: number;
      /** Since when they were on the poster. */
      from: number;
      /** The game that comes once the loser's word counts, drawn when they pressed. */
      next?: DuelRound;
    } & DuelSaid)
  /** "That is not what happened." Both can play it again, or one of them asks a host. */
  | { name: 'split'; since: number; again: DuelSide[]; said: DuelSaid }
  /** A host has to say it, or both of them want to play it again. `said`: what one of them claims and the other one does not. */
  | { name: 'host'; since: number; said?: DuelSaid; again?: DuelSide[] }
  /** `k` is the ladder's K of that moment, so changing it later rewrites nothing. */
  | { name: 'done'; since: number; won: DuelSide; k: number }
  /** Over without a result. `by`: whose doing it was. */
  | { name: 'off'; since: number; why: DuelOff; by: DuelSide | null };

export interface Duel {
  id: string;
  a: string;
  /** `null` while anybody can take it. */
  b: string | null;
  card: DuelCard;
  /** Missing until somebody accepts: only then Spin says what it landed on. */
  plays?: DuelPlayedCard;
  crown: boolean;
  /** Which of them is the king. Missing when it is no crown duel, or when nobody has the crown. */
  king?: DuelSide;
  /** The duel it is the revenge for. */
  revenge?: string;
  /** It is a match of a tournament (`cup-model.ts`). Those begin with the pick: both have said yes by signing up. */
  cup?: DuelInCup;
  /** When it was called. */
  at: number;
  rounds: DuelRound[];
  /** Who the others think wins, by puuid. */
  calls: Record<string, DuelSide>;
  step: DuelStep;
}

const HOUR = 3_600_000;
/** To answer a call, to lock, to confirm. */
export const DUEL_ANSWER_MS = 48 * HOUR;
/** "I lost" pressed by mistake can be taken back this long. */
export const DUEL_UNDO_MS = 5_000;
export const DUEL_REVENGE_MS = 24 * HOUR;
/** Once both champions are on the poster the others can still say who wins, until the game has begun. */
export const DUEL_CALLS_MS = 4 * 60_000;
/** A host who never comes must not keep two people, or the crown, waiting for ever. */
export const DUEL_HOST_MS = 7 * 24 * HOUR;
/** After this many in one reign the crown is free. */
export const DUEL_DODGES = 2;
/** Whoever called the king out and then let it come to nothing leaves the crown to the others this long. */
export const DUEL_CROWN_WAIT_MS = 48 * HOUR;
/** A call taken back this soon was a mistake, and costs nothing. */
export const DUEL_OOPS_MS = 10 * 60_000;

export const DUEL_START = 1200;
export const DUEL_K = 32;
export const DUEL_K_RANGE = [8, 64] as const;

/** From the bottom to the top. `from`: the first number of points that has it. */
export const DUEL_RANKS = [
  { name: 'Training Dummy', from: 0 },
  { name: 'Challenger', from: 1100 },
  { name: 'Gladiator', from: 1200 },
  { name: 'Executioner', from: 1275 },
  { name: 'Duel Master', from: 1350 },
  { name: 'Rift God', from: 1425 },
] as const;
export type DuelRankName = (typeof DUEL_RANKS)[number]['name'];
/** 0 to 5. */
export const duelRank = (points: number): number =>
  Math.max(
    0,
    DUEL_RANKS.findLastIndex((rank) => points >= rank.from),
  );

/** `least`: what the first owner has to reach. */
export const DUEL_TITLES = [
  { id: 'blood', name: 'First Blood King', how: 'Most first bloods in a row', least: 2 },
  { id: 'giant', name: 'Giant Slayer', how: 'Beat somebody the furthest above you', least: 15 },
  { id: 'alive', name: 'The Untouchable', how: 'Most duels in a row without dying', least: 3 },
  { id: 'trick', name: 'One Trick God', how: 'Longest winning streak on one champion', least: 2 },
  { id: 'counter', name: 'Counterproof', how: "Most Enemy's Choice wins in a row", least: 2 },
  { id: 'farmer', name: 'The Farmer', how: 'Fastest win by 100 CS', least: 0 },
  { id: 'boss', name: 'The Final Boss', how: 'Most crown defenses in one reign', least: 1 },
  { id: 'inter', name: 'Certified Inter', how: 'Longest losing streak. One win gets rid of it', least: 2 },
] as const;
export type DuelTitleId = (typeof DUEL_TITLES)[number]['id'];

export const duelOther = (side: DuelSide): DuelSide => (side === 'a' ? 'b' : 'a');
/** Which of the two somebody is, or `null` for everybody else. */
export const duelSideOf = (duel: Duel, who: string | null): DuelSide | null =>
  who === null ? null : duel.a === who ? 'a' : duel.b === who ? 'b' : null;
/** Games won. Whoever comes unbeaten into the final of a tournament with two lives has one from the start. */
export const duelWins = (duel: Duel): Record<DuelSide, number> => {
  const of = (side: DuelSide) =>
    duel.rounds.filter((round) => round.result?.won === side).length + (duel.cup?.lead === side ? 1 : 0);
  return { a: of('a'), b: of('b') };
};
/** Games somebody has to win. */
export const duelNeeds = (duel: Pick<Duel, 'crown' | 'cup'>): number =>
  duel.cup?.needs ?? (duel.crown ? 2 : 1);
export const duelOver = (duel: Duel): boolean => duel.step.name === 'done' || duel.step.name === 'off';

/** The champion each of them plays. `undefined` until the one who decides about it has locked. */
export function duelChamps(
  duel: Pick<Duel, 'plays'>,
  round: Pick<DuelRound, 'lock'>,
): Record<DuelSide, string | undefined> {
  const { a, b } = round.lock;
  return duel.plays === 'choice' ? { a: b?.champ, b: a?.champ } : { a: a?.champ, b: b?.champ };
}
