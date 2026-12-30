import {
  crownAgainFrom,
  type DuelDo,
  type DuelLeaving,
  type DuelWorld,
  duelCallsUntil,
  duelLeaving,
  duelMoves,
  duelUntil,
  settleDuel,
} from './act';
import { cupDuels, cupOver, settleCups } from './cup';
import { CUP_FIX_MS, type Cup, type CupChampion, type CupView } from './cup-model';
import { cupMatchName, cupPlan } from './cup-plan';
import { cupChampions, cupView, withCupNews } from './cup-view';
import {
  DUEL_ANSWER_MS,
  DUEL_REVENGE_MS,
  DUEL_START,
  DUEL_TITLES,
  type Duel,
  type DuelCard,
  type DuelEnd,
  type DuelOff,
  type DuelPlayedCard,
  type DuelResult,
  type DuelSaid,
  type DuelSide,
  type DuelStep,
  type DuelTitleId,
  duelChamps,
  duelOther,
  duelOver,
  duelRank,
  duelSideOf,
  duelWins,
} from './model';
import {
  type DuelBond,
  type DuelCaller,
  type DuelLadderRow,
  type DuelMonth,
  type DuelOutcome,
  type DuelRecord,
  type DuelReign,
  type DuelSeason,
  type DuelTitle,
  duelBond,
  duelSeason,
  pairKey,
} from './season';

/**
 * What one visitor gets to see of all this, ready to print. The page works nothing out and guesses nothing: which
 * buttons there are, until when, whose move it is and what changed, all of it is in here.
 *
 * **What is never in it:** the other one's champion before both have locked (only that they have), and an answer
 * nobody has confirmed yet, except for the two and for a host.
 */
export interface DuelBoard {
  /** The server's clock, so that a phone with a wrong one still counts down right. */
  at: number;
  /** When the clock itself changes something next. The page asks again then. */
  next: number | null;
  me: string | null;
  host: boolean;
  /** The ladder's K. Only hosts see it as something to change. */
  k: number;
  king: DuelReign | null;
  /** The open duel for the crown. There is one at a time. */
  crownDuel: string | null;
  /** From when `me` can call for the crown again, when their last call for it came to nothing. `null`: right now. */
  crownFrom: number | null;
  /** Every reign that is over, newest first. */
  kings: DuelReign[];
  month: string;
  ladder: DuelLadderRow[];
  months: DuelMonth[];
  titles: Record<DuelTitleId, DuelTitle | null>;
  /** Every duel anything here names, by id. */
  duels: Record<string, DuelView>;
  /** Ids of what is open, the one that moved last first. */
  open: string[];
  /** Ids of what waits for `me`, the most urgent first. */
  waits: string[];
  /** Ids of what `me` had going and came to nothing in the last two days: turned down, or out of time. */
  fizzled: string[];
  /** Ids of the results, and of the dodge that freed the crown. Newest first. */
  news: string[];
  /** Everybody who can be called out or is named here, by puuid. */
  people: Record<string, DuelFighter>;
  pairs: DuelRivals[];
  /** The tournament that takes sign-ups or is on, else the newest one somebody has won. `null`: there has been none. */
  cup: string | null;
  /** That one and the last few, by id. */
  cups: Record<string, CupView>;
  /** Every tournament somebody has won, newest first. The first of them has the cup now. */
  champions: CupChampion[];
  /** `me` can open one now. */
  canCup: boolean;
}

export type DuelPress = DuelDo | 'revenge';

export interface DuelView {
  id: string;
  a: string;
  b: string | null;
  card: DuelCard;
  /** What is played: what Spin landed on, once somebody has said yes. */
  plays: DuelPlayedCard | null;
  crown: boolean;
  /** Which of the two was the king when it was called. */
  king: DuelSide | null;
  revenge: string | null;
  at: number;
  step: DuelStep['name'];
  since: number;
  /** Until when this step can last. */
  until: number | null;
  /** The games that are decided. A duel has one, a crown duel up to three. */
  games: DuelGame[];
  score: Record<DuelSide, number>;
  /** The champions `me` can choose from (Roulette). `null`: all of them, or not `me`'s turn. */
  offer: string[] | null;
  locked: Record<DuelSide, boolean>;
  /** What `me` has locked. Under Enemy's Choice it is what the other one plays. */
  mine: string | null;
  /** The champion each of them plays in this game, as soon as both have locked. */
  picks: Record<DuelSide, string> | null;
  /** Who claims what. Only for the two and for a host. */
  said: DuelSaid | null;
  /** Who wants to play it again. */
  again: DuelSide[];
  /** What leaving would do right now. `null`: `me` cannot leave. */
  leaving: DuelLeaving | null;
  /** Which of the two wants to call it off, while the other one has not said so. Only for them. */
  quits: DuelSide | null;
  /** Who the others think wins. */
  calls: Record<DuelSide, string[]>;
  callsUntil: number | null;
  /** Exactly the buttons to show. */
  does: DuelPress[];
  /** Until when `me` can ask for revenge. */
  revengeUntil: number | null;
  /** Over without a result. */
  off: { why: DuelOff; by: DuelSide | null } | null;
  won: DuelSide | null;
  outcome: DuelOutcome | null;
  /** The match of a tournament it is. `null`: an ordinary duel. */
  cup: DuelMatch | null;
}
export interface DuelMatch {
  id: string;
  /** The number of the match, and the one of the tournament. */
  no: number;
  cup: number;
  /** "Semi-final" */
  name: string;
  /** Games somebody has to win. */
  needs: number;
  /** Who began it one game up. */
  lead: DuelSide | null;
}
export interface DuelGame {
  won: DuelSide;
  way: DuelEnd;
  by: DuelResult['by'];
  picks: Record<DuelSide, string> | null;
  seconds: number | null;
}

/** The duel card of one person. */
export interface DuelFighter extends DuelRecord {
  name: string;
  /** Signed in here at least once, so they can answer. */
  signedIn: boolean;
  /** This month's. */
  points: number;
  rank: number;
  /** On this month's ladder. `null`: no duel yet. */
  place: number | null;
  run: number;
  best: number;
  /** The three they do best with. */
  champs: ({ champ: string } & DuelRecord)[];
  /** Ids of their last duels, newest first. */
  last: string[];
  titles: DuelTitleId[];
  /** How often they have been the king. */
  crowns: number;
  /** Tournaments they have won. */
  cups: number;
  calls: DuelCaller | null;
}
export interface DuelRivals {
  x: string;
  y: string;
  won: { x: number; y: number };
  label: DuelBond;
}

export interface DuelViewer {
  me: string | null;
  host: boolean;
}
export interface DuelBoardInput extends DuelWorld {
  duels: readonly Duel[];
  /** The tournaments, with their matches in them. */
  cups?: readonly Cup[];
  now: number;
  viewer: DuelViewer;
  dayOf: (at: number) => string;
  k: number;
  /** Everybody in the group, by puuid. */
  members: Readonly<Record<string, { name: string; signedIn: boolean }>>;
}

/** Results on the page, and the last duels of one person. The rest is in the numbers. */
const NEWS = 40;
const LAST = 8;
/** Tournaments that are over and still have their bracket on the page. */
const OLD_CUPS = 5;

/** What needs somebody first: a yes or no, then the duel that is on, a dispute, a champion, a call-out, and other people's disputes. */
const URGENT: readonly DuelPress[] = ['answer', 'say', 'again', 'lock', 'refuse', 'decide'];
/** The two who wait for a host can play it again instead. That is only something to do once the other one wants it. */
const urgency = (view: DuelView): number =>
  view.step === 'host' && view.again.length === 0 && view.does.includes('again')
    ? -1
    : URGENT.findIndex((press) => view.does.includes(press));

export function duelBoard(input: DuelBoardInput): DuelBoard {
  const { now, viewer, members } = input;
  const { me } = viewer;
  const plain = input.duels.map((duel) => settleDuel(duel, now));
  const cups = settleCups(input.cups ?? [], plain, now, input.dayOf);
  const duels = [...plain, ...cups.flatMap(cupDuels)];
  const byId = new Map(duels.map((duel) => [duel.id, duel]));
  const season = withCupNews(duelSeason(duels, now, input.dayOf), cups, byId);
  const champions = cupChampions(cups);
  const running = cups.findLast((cup) => !cupOver(cup));
  const shown = running ?? cups.find((cup) => cup.id === champions[0]?.cup);
  const pending = duels.filter((duel) => !duelOver(duel)).sort((x, y) => y.step.since - x.step.since);
  const news = season.news.slice(0, NEWS);
  const fizzled = duels
    .filter(
      ({ step, ...duel }) =>
        me !== null &&
        (duel.a === me || duel.b === me) &&
        step.name === 'off' &&
        step.why !== 'withdrawn' &&
        // both of them called it off, so there is nothing to tell
        !(step.why === 'left' && step.by === null) &&
        now < step.since + DUEL_ANSWER_MS,
    )
    .sort((x, y) => y.step.since - x.step.since);

  const people = fightersOf(season, members, cups, champions);
  const named = new Set([
    ...(shown ? cupDuels(shown).map((duel) => duel.id) : []),
    ...pending.map((duel) => duel.id),
    ...news,
    ...fizzled.map((duel) => duel.id),
    // Whoever still has the link reads what became of it. A revenge that came to nothing is not worth a word.
    ...duels.flatMap(({ id, step, revenge }) =>
      step.name === 'off' && !revenge && now < step.since + DUEL_ANSWER_MS ? [id] : [],
    ),
    ...Object.values(people).flatMap((fighter) => fighter.last),
    ...Object.values(season.titles).flatMap((title) => (title ? [title.duel] : [])),
    ...[...season.kings, ...(season.king ? [season.king] : [])].map((reign) => reign.duel),
  ]);
  const views: Record<string, DuelView> = {};
  for (const id of named) {
    const duel = byId.get(id);
    if (!duel) continue;
    const cup = duel.cup && cups.find((one) => one.id === duel.cup?.id);
    const view = viewOf(duel, viewer, now, season, revengeOf(duel, me, now, duels), cup);
    // A call to anybody is not for somebody who has a duel open with the caller already.
    const twice = me !== null && duel.b === null && pending.some((other) => isPair(other, duel.a, me));
    views[id] = twice ? { ...view, does: view.does.filter((press) => press !== 'accept') } : view;
  }
  const waits = pending
    .flatMap((duel) => views[duel.id] ?? [])
    .filter((view) => urgency(view) >= 0)
    .sort((x, y) => urgency(x) - urgency(y) || (x.until ?? 0) - (y.until ?? 0));

  const moments = [
    ...pending.flatMap((duel) => [duelUntil(duel), duelCallsUntil(duel)]),
    ...Object.values(views).map((view) => view.revengeUntil),
    running?.step.name === 'open' ? running.until : null,
    // so long a host has buttons on one that is over
    ...cups.map(({ step }) => (viewer.host && step.name === 'done' ? step.since + CUP_FIX_MS : null)),
  ].filter((at) => at !== null && at > now) as number[];

  return {
    at: now,
    next: moments.length > 0 ? Math.min(...moments) : null,
    me,
    host: viewer.host,
    k: input.k,
    king: season.king,
    crownDuel: pending.find((duel) => duel.crown)?.id ?? null,
    crownFrom: me === null ? null : crownAgainFrom(duels, me, now),
    kings: season.kings,
    month: season.month,
    ladder: season.ladder,
    months: season.months,
    titles: season.titles,
    duels: views,
    open: pending.map((duel) => duel.id),
    waits: waits.map((view) => view.id),
    fizzled: fizzled.map((duel) => duel.id),
    news,
    people,
    pairs: Object.values(season.pairs).map(({ x, y, won }) => ({
      x,
      y,
      won,
      label: duelBond(
        won,
        pending.some((duel) => duel.revenge && duel.b !== null && pairKey(duel.a, duel.b) === pairKey(x, y)),
      ),
    })),
    cup: shown?.id ?? null,
    cups: Object.fromEntries(
      cups
        // One that never started is only of interest until there is another one.
        .filter((cup) => cup.started !== null || cup === cups.at(-1))
        .filter((cup, i, all) => cup === shown || all.length - i <= OLD_CUPS + 1)
        .map((cup) => {
          const busy = cups.some((other) => other !== cup && !cupOver(other));
          return [cup.id, cupView(cup, { ...viewer, busy }, now)];
        }),
    ),
    champions,
    canCup: me !== null && running === undefined,
  };
}

function fightersOf(
  season: DuelSeason,
  members: DuelBoardInput['members'],
  cups: readonly Cup[],
  champions: readonly CupChampion[],
): Record<string, DuelFighter> {
  const place = new Map(season.ladder.map((row, index) => [row.who, { ...row, place: index + 1 }]));
  const reigns = [...season.kings, ...(season.king ? [season.king] : [])];
  const signedUp = cups.flatMap((cup) => cup.in.map(({ who }) => who));
  const everybody = new Set([...Object.keys(members), ...Object.keys(season.people), ...signedUp]);
  return Object.fromEntries(
    [...everybody].map((who): [string, DuelFighter] => {
      const row = place.get(who);
      const person = season.people[who];
      const points = row?.points ?? DUEL_START;
      return [
        who,
        {
          name: members[who]?.name ?? 'Somebody',
          signedIn: members[who]?.signedIn ?? false,
          points,
          rank: duelRank(points),
          place: row?.place ?? null,
          won: person?.won ?? 0,
          lost: person?.lost ?? 0,
          run: person?.run ?? 0,
          best: person?.best ?? 0,
          champs: Object.entries(person?.champs ?? {})
            .map(([champ, record]) => ({ champ, ...record }))
            .sort((x, y) => y.won - x.won || x.lost - y.lost || (x.champ < y.champ ? -1 : 1))
            .slice(0, 3),
          last: (person?.duels ?? []).slice(0, LAST),
          titles: DUEL_TITLES.map((title) => title.id).filter((id) => season.titles[id]?.who === who),
          crowns: reigns.filter((reign) => reign.who === who).length,
          cups: champions.filter((champion) => champion.who === who).length,
          calls: season.callers[who] ?? null,
        },
      ];
    }),
  );
}

function viewOf(
  duel: Duel,
  viewer: DuelViewer,
  now: number,
  season: DuelSeason,
  revengeUntil: number | null,
  cup: Cup | undefined,
): DuelView {
  const { step } = duel;
  const side = duelSideOf(duel, viewer.me);
  const round = duel.rounds.at(-1);
  const lock = round?.lock ?? {};
  const both = lock.a !== undefined && lock.b !== undefined;
  const open = !duelOver(duel);
  const does: DuelPress[] = duelMoves(duel, viewer.me, viewer.host, now);
  // Sorted: a jsonb column does not keep the order they came in, and nobody's face may jump at the next look.
  const calls = (of: DuelSide) =>
    Object.keys(duel.calls)
      .filter((who) => duel.calls[who] === of)
      .sort();
  return {
    id: duel.id,
    a: duel.a,
    b: duel.b,
    card: duel.card,
    plays: duel.plays ?? null,
    crown: duel.crown,
    king: duel.king ?? null,
    revenge: duel.revenge ?? null,
    at: duel.at,
    step: step.name,
    since: step.since,
    until: duelUntil(duel),
    games: duel.rounds.flatMap((game) => {
      if (!game.result) return [];
      const { won, way, by, seconds } = game.result;
      return [{ won, way, by, picks: picksOf(duel, game.lock), seconds: seconds ?? null }];
    }),
    score: duelWins(duel),
    offer: open && side && step.name === 'pick' && !lock[side] ? (round?.offer?.[side] ?? null) : null,
    locked: { a: lock.a !== undefined, b: lock.b !== undefined },
    mine: side ? (lock[side]?.champ ?? null) : null,
    picks: both ? picksOf(duel, lock) : null,
    said: side || viewer.host ? saidIn(step) : null,
    again: step.name === 'split' || step.name === 'host' ? (step.again ?? []) : [],
    leaving: does.includes('leave') ? duelLeaving(duel, now) : null,
    quits: side && step.name === 'play' ? (step.quits ?? null) : null,
    calls: { a: calls('a'), b: calls('b') },
    callsUntil: duelCallsUntil(duel),
    does: revengeUntil === null ? does : [...does, 'revenge'],
    revengeUntil,
    off: step.name === 'off' ? { why: step.why, by: step.by } : null,
    won: step.name === 'done' ? step.won : null,
    outcome: season.outcomes[duel.id] ?? null,
    cup: cup ? matchIn(cup, duel) : null,
  };
}

/** What a match says about itself: which one it is, of which tournament, and how many games it goes over. */
function matchIn(cup: Cup, duel: Duel): DuelMatch | null {
  const { cup: match } = duel;
  const spot = match && cupPlan(cup.in.length, cup.rules.lives).find(({ no }) => no === match.no);
  if (!match || !spot) return null;
  return {
    id: cup.id,
    no: match.no,
    cup: cup.no,
    name: cupMatchName(spot, cup.in.length, cup.rules.lives),
    needs: match.needs,
    lead: match.lead ?? null,
  };
}

/** What one of them claims, as long as it is not settled. */
function saidIn(step: DuelStep): DuelSaid | null {
  if (step.name === 'said') return { by: step.by, won: step.won, way: step.way };
  return step.name === 'split' || step.name === 'host' ? (step.said ?? null) : null;
}

function picksOf(duel: Duel, lock: Duel['rounds'][number]['lock']): Record<DuelSide, string> | null {
  const { a, b } = duelChamps(duel, { lock });
  return a !== undefined && b !== undefined ? { a, b } : null;
}

/** A duel of these two that is in the way of another one. A match of a tournament never is. */
const isPair = (duel: Duel, x: string, y: string): boolean =>
  duel.b !== null && !duel.cup && pairKey(duel.a, duel.b) === pairKey(x, y);

/**
 * Until when `me` can ask for it once more. Not while the two have something open, only once per duel, and not after a
 * match of a tournament: there the bracket says what comes next.
 */
export function revengeOf(duel: Duel, me: string | null, now: number, all: readonly Duel[]): number | null {
  if (duel.step.name !== 'done' || duel.b === null || me === null || duel.cup) return null;
  const until = duel.step.since + DUEL_REVENGE_MS;
  if (now >= until || duelSideOf(duel, me) !== duelOther(duel.step.won)) return null;
  const { a, b } = duel;
  const taken = all.some((other) => other.revenge === duel.id || (!duelOver(other) && isPair(other, a, b)));
  return taken ? null : until;
}
