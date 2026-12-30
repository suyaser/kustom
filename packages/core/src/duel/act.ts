import { CUP_HOST_MS, CUP_PLAY_MS } from './cup-model';
import {
  DUEL_ANSWER_MS,
  DUEL_CALLS_MS,
  DUEL_CROWN_WAIT_MS,
  DUEL_HOST_MS,
  DUEL_OOPS_MS,
  DUEL_PLAYED_CARDS,
  DUEL_UNDO_MS,
  type Duel,
  type DuelCard,
  type DuelEnd,
  type DuelPlayedCard,
  type DuelResult,
  type DuelRound,
  type DuelSaid,
  type DuelSide,
  type DuelStep,
  type DuelWay,
  duelNeeds,
  duelOther,
  duelOver,
  duelSideOf,
  duelWins,
} from './model';

/**
 * What can happen to one duel, step by step. {@link actDuel} is the only way a duel changes, and it answers with a new
 * document or with the sentence the person who pressed gets to read. {@link settleDuel} is what the clock does on its
 * own; it writes nothing, so every reader sees the same moment without anybody having to run a job.
 */

export type DuelAction =
  /** Says yes. On a call to anybody this is also who takes it. */
  | { do: 'accept' }
  | { do: 'refuse' }
  /** The one who called takes it back, as long as nobody has answered. */
  | { do: 'withdraw' }
  | { do: 'lock'; champ: string }
  | { do: 'leave' }
  | { do: 'say'; won: DuelSide; way: DuelWay }
  | { do: 'undo' }
  | { do: 'answer'; right: boolean }
  | { do: 'again' }
  | { do: 'ask' }
  /** A host. `won: null`: nobody won, the duel is off. */
  | { do: 'decide'; won: DuelSide | null; way: DuelWay }
  /** Anybody else: who wins this? */
  | { do: 'call'; won: DuelSide };
export type DuelDo = DuelAction['do'];

/** What the site knows about champions. */
export interface DuelWorld {
  /** Every champion there is. */
  champs: readonly string[];
  /** By puuid, the champions somebody has played here: those they surely own. */
  played?: Readonly<Record<string, readonly string[]>>;
}
export interface DuelActor extends DuelWorld {
  who: string;
  /** Admin or owner of the group. */
  host: boolean;
  now: number;
  /** 0 up to but not including 1. */
  rng: () => number;
  /** The ladder's K right now. */
  k: number;
}
export type DuelAnswer = { ok: true; duel: Duel } | { ok: false; why: DuelNo };

/** Every no, as the person reads it. */
export const DUEL_NO = {
  over: 'This duel is already over.',
  notNow: 'Too late for that. Somebody was faster.',
  notYours: 'Only the two in this duel can do that.',
  yourself: 'You cannot fight yourself.',
  noChamp: 'There is no champion with that name.',
  notOffered: 'Pick one of the three champions you got.',
  locked: 'You have locked already.',
  ownCall: 'You are in this duel. Win it instead.',
  callsShut: 'The duel has started. No more calls.',
  notHost: 'Only a host can decide this.',
  ownDuel: 'You are in this duel, so another host has to decide.',
  crownTaken: 'Somebody is already fighting for the crown. Wait until that duel is over.',
  crownKing: 'Only the king can lose the crown. Call out the king.',
  crownYours: 'You are the king. The others have to call you out.',
  crownWait: 'Your last call for the crown came to nothing. Give the others 48 hours, then try again.',
  noRevenge: 'The time for revenge is over.',
  twice: 'You two already have a duel open.',
  openTwice: 'You already have a call open for anybody.',
} as const;
export type DuelNo = keyof typeof DUEL_NO;

const no = (why: DuelNo): DuelAnswer => ({ ok: false, why });
const yes = (duel: Duel): DuelAnswer => ({ ok: true, duel });
const at = (duel: Duel, step: DuelStep): Duel => ({ ...duel, step });
const last = (duel: Duel): DuelRound => duel.rounds.at(-1) ?? { lock: {} };
const withLast = (duel: Duel, patch: Partial<DuelRound>): Duel => ({
  ...duel,
  rounds: [...duel.rounds.slice(0, -1), { ...last(duel), ...patch }],
});

/** When both had locked. */
const lockedAt = (duel: Duel): number => {
  const { a, b } = last(duel).lock;
  return Math.max(a?.at ?? 0, b?.at ?? 0);
};
/** From when the game can be on. Not from the step they are in: a game they play again is not a new duel. */
const begins = (duel: Duel): number => lockedAt(duel) + DUEL_CALLS_MS;
const HOUR = 3_600_000;

/** To lock and to answer. A match of a tournament brings its own time. */
const answerMs = (duel: Duel): number => duel.cup?.ms ?? DUEL_ANSWER_MS;
/** From the poster to the result. */
const playMs = (duel: Duel): number => (duel.cup ? Math.max(duel.cup.ms, CUP_PLAY_MS) : DUEL_ANSWER_MS);

/* ---------------------------------------------------------------------------------------------- calling somebody out */

export interface DuelCallOut {
  id: string;
  a: string;
  b: string | null;
  card: DuelCard;
  crown: boolean;
  /** The king of this moment, `null` while the crown is free. */
  king: string | null;
  now: number;
  revenge?: string;
}

/** A new duel, or why there cannot be one. That only one crown duel is open at a time is the store's to check. */
export function callOut(call: DuelCallOut): DuelAnswer {
  if (call.a === call.b) return no('yourself');
  if (call.crown && call.king === call.a) return no('crownYours');
  if (call.crown && call.king !== null && call.king !== call.b) return no('crownKing');
  return yes({
    id: call.id,
    a: call.a,
    b: call.b,
    card: call.card,
    crown: call.crown,
    ...(call.crown && call.king !== null ? { king: 'b' as const } : {}),
    ...(call.revenge ? { revenge: call.revenge } : {}),
    at: call.now,
    rounds: [],
    calls: {},
    step: { name: 'called', since: call.now },
  });
}

/**
 * From when somebody can call for the crown again, `null`: right now. Only one crown duel is open at a time, so a friend
 * of the king could otherwise call, never play, and call again, and nobody else would ever get their turn.
 */
export function crownAgainFrom(duels: readonly Duel[], who: string, now: number): number | null {
  const wasted = ({ a, at, crown, king, step }: Duel): boolean => {
    if (!crown || !king || a !== who || step.name !== 'off') return false;
    if (step.why === 'withdrawn') return step.since - at > DUEL_OOPS_MS;
    return (step.why === 'late' || step.why === 'left') && step.by !== king;
  };
  const from = Math.max(0, ...duels.filter(wasted).map(({ step }) => step.since + DUEL_CROWN_WAIT_MS));
  return now < from ? from : null;
}

/* ------------------------------------------------------------------------------------------------------- the draws */

function draw<T>(list: readonly T[], n: number, rng: () => number): T[] {
  const left = [...list];
  const got: T[] = [];
  while (got.length < n && left.length > 0) {
    got.push(...left.splice(Math.min(left.length - 1, Math.floor(rng() * left.length)), 1));
  }
  return got;
}

/** Fewer champions than this that both have played here, and a Mirror would show the same ones all the time. */
const ENOUGH_SHARED = 6;

/** What they have played here, of the champions there are. */
const ownedBy = (world: DuelWorld, who: string | null): string[] =>
  (who === null ? [] : (world.played?.[who] ?? [])).filter((champ) => world.champs.includes(champ));

/** Three for each, all six different. One of the three is a champion they have played here, so nobody ends up with three they do not own. */
function threeEach(duel: Duel, gone: ReadonlySet<string>, actor: DuelActor): Record<DuelSide, string[]> {
  const used = new Set(gone);
  const take = (from: readonly string[], n: number): string[] => {
    const got = draw(
      from.filter((champ) => !used.has(champ)),
      n,
      actor.rng,
    );
    for (const champ of got) used.add(champ);
    return got;
  };
  const sure = { a: take(ownedBy(actor, duel.a), 1), b: take(ownedBy(actor, duel.b), 1) };
  const three = (side: DuelSide) =>
    draw([...sure[side], ...take(actor.champs, 3 - sure[side].length)], 3, actor.rng);
  return { a: three('a'), b: three('b') };
}

/** The next game of a duel: what the site gives, and for a Mirror that is all there is to it. */
function drawRound(duel: Duel, plays: DuelPlayedCard, actor: DuelActor): DuelRound {
  const { now, rng, champs } = actor;
  const gone = new Set(
    duel.rounds.flatMap((round) =>
      [round.lock.a, round.lock.b].flatMap((lock) => (lock ? [lock.champ] : [])),
    ),
  );
  if (plays === 'mirror') {
    const his = new Set(ownedBy(actor, duel.b));
    const both = ownedBy(actor, duel.a).filter((champ) => his.has(champ));
    const from = (both.length >= ENOUGH_SHARED ? both : champs).filter((champ) => !gone.has(champ));
    const champ = draw(from, 1, rng).join();
    const lock = { champ, at: now };
    return { offer: { a: [champ], b: [champ] }, lock: { a: lock, b: lock } };
  }
  return plays === 'roulette' ? { offer: threeEach(duel, gone, actor), lock: {} } : { lock: {} };
}

/** To the pick, or straight to the poster when the site has picked for both. */
const goTo = ({ lock }: DuelRound, since: number): DuelStep => ({
  name: lock.a && lock.b ? 'play' : 'pick',
  since,
});
const withNext = (duel: Duel, round: DuelRound, since: number): Duel => ({
  ...duel,
  rounds: [...duel.rounds, round],
  step: goTo(round, since),
});

/* -------------------------------------------------------------------------------------------- how a game is decided */

/** One game is decided: the duel is over, or the next game of a crown duel begins. */
function decided(duel: Duel, result: DuelResult, actor: DuelActor): Duel {
  const now = withLast(duel, { result });
  if (duelWins(now)[result.won] >= duelNeeds(now)) {
    return at(now, { name: 'done', since: result.at, won: result.won, k: actor.k });
  }
  const next = drawRound(now, now.plays ?? 'classic', { ...actor, now: result.at });
  return withNext(now, next, result.at);
}

/** Until when the step a duel is in can last. `null`: it is over. */
export function duelUntil(duel: Duel): number | null {
  const { step } = duel;
  switch (step.name) {
    case 'called':
    case 'split':
      return step.since + answerMs(duel);
    case 'play':
      return step.since + playMs(duel);
    case 'pick':
      // The king has 48 hours from the call, for the answer and the champion together.
      return duel.king && duel.rounds.length === 1 && !last(duel).lock[duel.king]
        ? duel.at + DUEL_ANSWER_MS
        : step.since + answerMs(duel);
    case 'said':
      return step.since + (step.by === step.won ? answerMs(duel) : DUEL_UNDO_MS);
    case 'host':
      return step.since + (duel.cup ? CUP_HOST_MS : DUEL_HOST_MS);
    default:
      return null;
  }
}

/**
 * The duel as it stands at `now`: what the clock did in the meantime is done. Nothing is written, and asking twice
 * gives the same answer, so the page, the window and the server never disagree about it.
 */
export function settleDuel(duel: Duel, now: number): Duel {
  let settled = duel;
  // One step can end long before anybody looks, and then the one after it has ended too.
  for (let next = tick(settled, now); next !== settled; next = tick(settled, now)) settled = next;
  return settled;
}

/** The one step whose time is over by `now`, or the same duel. */
function tick(duel: Duel, now: number): Duel {
  const until = duelUntil(duel);
  if (until === null || now < until) return duel;
  const { step } = duel;
  const off = (by: DuelSide | null): Duel => at(duel, { name: 'off', since: until, why: 'late', by });
  const host = (said?: DuelSaid): Duel => at(duel, { name: 'host', since: until, ...(said ? { said } : {}) });
  switch (step.name) {
    case 'called':
      return off('b');
    case 'pick': {
      const { lock } = last(duel);
      if (duel.rounds.length > 1) {
        // Half a crown duel is nobody's to throw away. In a tournament whoever stops coming has lost the match.
        if (!duel.cup || Boolean(lock.a) === Boolean(lock.b)) return host();
        return forfeit(duel, lock.a ? 'b' : 'a', { now: until, k: duel.cup.k });
      }
      const both = !lock.a && !lock.b;
      return off(duel.king && !lock[duel.king] ? duel.king : both ? null : lock.a ? 'b' : 'a');
    }
    case 'play':
      return duel.crown || duel.cup ? host() : off(null);
    case 'split':
      return at(host(step.said), { name: 'host', since: until, said: step.said, again: step.again });
    case 'said': {
      // In a tournament the others wait for this one, so a claim nobody answers counts.
      if (step.by === step.won && !duel.cup) return host({ by: step.by, won: step.won, way: step.way });
      const after = withLast(duel, { result: { won: step.won, way: step.way, at: until, by: 'players' } });
      return step.next
        ? withNext(after, step.next, until)
        : at(after, { name: 'done', since: until, won: step.won, k: step.k });
    }
    case 'host':
      return at(duel, { name: 'off', since: until, why: 'host', by: null });
    default:
      return duel;
  }
}

/* ------------------------------------------------------------------------------------------------- what people press */

/** Until when the others can say who wins, or `null` when they cannot (any more). */
export function duelCallsUntil(duel: Duel): number | null {
  if (duel.b === null || duel.rounds.length > 1) return null;
  if (duel.step.name === 'called' || duel.step.name === 'pick') return duel.step.since + answerMs(duel);
  return duel.step.name === 'play' ? begins(duel) : null;
}

/** What leaving does. `off`: it is over and nobody wins. `both`: it takes the other one as well. `lost`: the other one wins. */
export type DuelLeaving = 'off' | 'both' | 'lost';
export function duelLeaving(duel: Duel, now: number): DuelLeaving {
  if (duel.rounds.length > 1) return 'lost';
  // From here on the game can have been played, and whoever lost it must not be able to wipe it out alone.
  if (duel.step.name !== 'play' || now < begins(duel)) return 'off';
  // In a tournament nobody has to agree when somebody gives up: the other one goes through either way.
  return duel.cup ? 'lost' : 'both';
}

/** Everything somebody can press on this duel right now, `who: null` for a visitor. The buttons on screen are exactly these. */
export function duelMoves(duel: Duel, who: string | null, host: boolean, now: number): DuelDo[] {
  const { step } = duel;
  if (who === null || duelOver(duel)) return [];
  const side = duelSideOf(duel, who);
  const out: DuelDo[] = [];
  if (side === null) {
    if (step.name === 'called' && duel.b === null) out.push('accept');
    const until = duelCallsUntil(duel);
    if (until !== null && now < until) out.push('call');
    if (step.name === 'host' && host) out.push('decide');
    return out;
  }
  switch (step.name) {
    case 'called':
      return side === 'a' ? ['withdraw'] : ['accept', 'refuse'];
    case 'pick':
      return last(duel).lock[side] ? ['leave'] : ['lock', 'leave'];
    case 'play':
      return step.quits === side ? ['say'] : ['say', 'leave'];
    case 'said':
      return side === step.by ? ['undo'] : step.by === step.won ? ['answer'] : [];
    case 'split':
      return step.again.includes(side) ? ['ask'] : ['again', 'ask'];
    case 'host':
      return step.again?.includes(side) ? [] : ['again'];
    default:
      return out;
  }
}

/** One press. `duel` may be hours old: what the clock did since then comes first. */
export function actDuel(before: Duel, action: DuelAction, actor: DuelActor): DuelAnswer {
  const { who, now } = actor;
  const duel = settleDuel(before, now);
  const { step } = duel;
  if (duelOver(duel)) return no('over');
  const side = duelSideOf(duel, who);

  if (!duelMoves(duel, who, actor.host, now).includes(action.do)) {
    if (action.do === 'decide') return no(!actor.host ? 'notHost' : side ? 'ownDuel' : 'notNow');
    if (action.do === 'call') return no(side ? 'ownCall' : 'callsShut');
    if (action.do === 'accept' && side === 'a') return no('yourself');
    if (action.do === 'lock' && side && step.name === 'pick') return no('locked');
    return no(side === null && action.do !== 'accept' ? 'notYours' : 'notNow');
  }

  // Whoever is not one of the two gets no further than accept, call and decide.
  const me: DuelSide = side ?? 'b';
  switch (action.do) {
    case 'accept': {
      const [spun = 'classic'] = draw(DUEL_PLAYED_CARDS, 1, actor.rng);
      const taken: Duel = { ...duel, b: duel.b ?? who, plays: duel.card === 'spin' ? spun : duel.card };
      return yes(withNext(taken, drawRound(taken, taken.plays ?? 'classic', actor), now));
    }
    case 'refuse':
      return yes(at(duel, { name: 'off', since: now, why: 'refused', by: 'b' }));
    case 'withdraw':
      return yes(at(duel, { name: 'off', since: now, why: 'withdrawn', by: 'a' }));
    case 'lock': {
      if (!actor.champs.includes(action.champ)) return no('noChamp');
      const round = last(duel);
      if (round.offer && !round.offer[me].includes(action.champ)) return no('notOffered');
      const lock = { ...round.lock, [me]: { champ: action.champ, at: now } };
      const next = withLast(duel, { lock });
      return yes(lock.a && lock.b ? at(next, { name: 'play', since: now }) : next);
    }
    case 'leave': {
      const leaving = duelLeaving(duel, now);
      if (leaving === 'lost') return yes(forfeit(duel, me, actor));
      const off = (by: DuelSide | null) => yes(at(duel, { name: 'off', since: now, why: 'left', by }));
      // Nothing has happened yet, except that a king who leaves has dodged.
      if (leaving === 'off') return off(me);
      if (step.name !== 'play') return no('notNow');
      return step.quits ? off(null) : yes(at(duel, { ...step, quits: me }));
    }
    case 'say': {
      const { won, way } = action;
      const said = { name: 'said', since: now, k: actor.k, from: step.since, by: me, won, way } as const;
      if (won === me && !duel.cup) return yes(at(duel, said));
      // "I lost" counts by itself in five seconds, and in a tournament so does a claim nobody answers in time. The next
      // game is drawn now, so everybody sees the same one.
      const after = decided(duel, { won, way, at: now, by: 'players' }, actor);
      return yes(at(duel, duelOver(after) ? said : { ...said, next: last(after) }));
    }
    case 'undo':
      // Back to the poster with the time it had, so that nobody gets new hours out of it. One hour is left in any case.
      if (step.name !== 'said') return no('notNow');
      return yes(at(duel, { name: 'play', since: Math.max(step.from, now - playMs(duel) + HOUR) }));
    case 'answer': {
      if (step.name !== 'said') return no('notNow');
      const { by, won, way } = step;
      if (!action.right)
        return yes(at(duel, { name: 'split', since: now, again: [], said: { by, won, way } }));
      const result: DuelResult = { won, way, at: now, by: 'players' };
      if (step.next) return yes(withNext(withLast(duel, { result }), step.next, now));
      return yes(decided(duel, result, actor));
    }
    case 'again': {
      if (step.name !== 'split' && step.name !== 'host') return no('notNow');
      const again = [...(step.again ?? []), me];
      // A crown duel can wait for a host before both have locked, so it goes on where it stood.
      return yes(at(duel, again.length > 1 ? goTo(last(duel), now) : { ...step, again }));
    }
    case 'ask':
      if (step.name !== 'split') return no('notNow');
      return yes(at(duel, { name: 'host', since: now, said: step.said, again: step.again }));
    case 'decide':
      if (action.won === null) return yes(at(duel, { name: 'off', since: now, why: 'host', by: null }));
      return yes(decided(duel, { won: action.won, way: action.way, at: now, by: 'host' }, actor));
    case 'call':
      return yes({ ...duel, calls: { ...duel.calls, [who]: action.won } });
  }
}

function forfeit(duel: Duel, loser: DuelSide, { now, k }: Pick<DuelActor, 'now' | 'k'>): Duel {
  return lose(duel, loser, 'gaveup', { now, k });
}
function lose(duel: Duel, loser: DuelSide, way: DuelEnd, { now, k }: Pick<DuelActor, 'now' | 'k'>): Duel {
  const won = duelOther(loser);
  const result: DuelResult = { won, way, at: now, by: 'players' };
  return at(withLast(duel, { result }), { name: 'done', since: now, won, k });
}

/**
 * Somebody gives up a whole tournament, and with it the match they are in. Before anything can have been played it just
 * ends. After that they have lost it, so giving up is no way around a defeat, and when the other one has said already how
 * they won it, that is how. `loser: null`: both of them.
 */
export function giveUp(duel: Duel, loser: DuelSide | null, actor: Pick<DuelActor, 'now' | 'k'>): Duel {
  const { step } = duel;
  const played =
    duel.rounds.length > 1 || (step.name === 'play' ? actor.now >= begins(duel) : step.name !== 'pick');
  if (loser === null || !played) return at(duel, { name: 'off', since: actor.now, why: 'left', by: loser });
  const won = step.name === 'said' && step.won !== loser && duelWins(duel)[step.won] + 1 >= duelNeeds(duel);
  return lose(duel, loser, won ? step.way : 'gaveup', actor);
}

/* ---------------------------------------------------------------------------------- a game the group's PC app caught */

export interface CaughtSide {
  who: string;
  champ: string | null;
  won: boolean;
  firstBlood: boolean;
  tower: boolean;
  cs: number;
}
export interface CaughtGame {
  id: string;
  startedAt: number;
  endedAt: number;
  seconds: number;
  sides: readonly [CaughtSide, CaughtSide];
}

const CS = 100;

/**
 * Who won by the rules of the duel, not by whose Nexus stood at the end: whoever got first blood often leaves right
 * after it, and then the client counts them as the loser. When only one of them has any of the three it is clear.
 * With none of the three whoever stayed won. When both have something nobody can tell what came first: `null`, and the
 * two say it themselves.
 */
export function caughtWinner(game: CaughtGame): { who: string; way: DuelEnd } | null {
  const [x, y] = game.sides;
  const wayOf = (side: CaughtSide): DuelWay | null =>
    side.firstBlood ? 'blood' : side.tower ? 'tower' : side.cs >= CS ? 'cs' : null;
  const [p, q] = [wayOf(x), wayOf(y)];
  if (p && q) return null;
  if (p) return { who: x.who, way: p };
  if (q) return { who: y.who, way: q };
  if (x.won === y.won) return null;
  return { who: (x.won ? x : y).who, way: 'gaveup' };
}

/**
 * The game two people just played, taken as the result of their duel. `null`: it was not this duel (other people, other
 * champions, before both had locked, a game that counted already), or the numbers do not say who won.
 */
export function catchDuel(
  before: Duel,
  game: CaughtGame,
  actor: Omit<DuelActor, 'who' | 'host'>,
): Duel | null {
  const { now } = actor;
  const duel = settleDuel(before, now);
  if (!['play', 'said', 'split', 'host'].includes(duel.step.name)) return null;
  const round = last(duel);
  if (!round.lock.a || !round.lock.b || round.result) return null;
  if (duel.rounds.some((r) => r.result?.game === game.id)) return null;
  const mine = (side: DuelSide) => game.sides.find((s) => s.who === (side === 'a' ? duel.a : duel.b));
  const [a, b] = [mine('a'), mine('b')];
  if (!a || !b) return null;
  // A minute for two clocks that do not agree.
  if (game.startedAt < lockedAt(duel) - 60_000) return null;
  const champ =
    duel.plays === 'choice'
      ? { a: round.lock.b.champ, b: round.lock.a.champ }
      : { a: round.lock.a.champ, b: round.lock.b.champ };
  if ((a.champ && a.champ !== champ.a) || (b.champ && b.champ !== champ.b)) return null;
  const winner = caughtWinner(game);
  if (!winner) return null;
  const won: DuelSide = winner.who === duel.a ? 'a' : 'b';
  return decided(
    duel,
    { won, way: winner.way, at: now, by: 'app', game: game.id, seconds: game.seconds },
    { ...actor, who: '', host: false },
  );
}
