import { type CupStand, cupCanPut, cupDuels, cupOuts, cupOver, cupRuns, cupStands } from './cup';
import {
  CUP_LEAST,
  CUP_MOST,
  type Cup,
  type CupChampion,
  type CupMatch,
  type CupPlayer,
  type CupPress,
  type CupView,
} from './cup-model';
import { cupMatchName, cupPlan } from './cup-plan';
import { cupHeadline } from './headline';
import { type Duel, type DuelSide, duelWins } from './model';
import type { DuelMove, DuelSeason } from './season';

/**
 * What one visitor gets to see of a tournament, worked out like the rest of the board: the page prints it and guesses
 * nothing. Its dice and what somebody has locked in secret are never in it.
 */

const SIDES: readonly DuelSide[] = ['a', 'b'];

/** @param cup Settled at `now` (`settleCups`). @param busy Another one takes sign-ups or is on. */
export function cupView(
  cup: Cup,
  { me, host, busy }: { me: string | null; host: boolean; busy: boolean },
  now: number,
): CupView {
  const { rules, step } = cup;
  const stands = cupStands(cup, now);
  const outs = cupOuts(cup, stands);
  const final = stands.at(-1);
  const matches = stands.flatMap((stand) => {
    const mine = me !== null && (stand.who.a === me || stand.who.b === me);
    const puts = host && !mine && step.name !== 'off' && !cupCanPut(cup, stands, stand.spot.no, now, busy);
    return matchOf(cup, stand, puts) ?? [];
  });
  const mine = matches.find((match) => match.at === null && SIDES.some((side) => match.who[side] === me));
  const won = step.name === 'done' ? step.won : null;
  return {
    id: cup.id,
    no: cup.no,
    by: cup.by,
    at: cup.at,
    rules,
    step: step.name,
    since: step.name === 'open' ? cup.at : step.since,
    until: step.name === 'open' ? cup.until : null,
    edited: step.name === 'open' && cup.edit ? { by: cup.edit.by, at: cup.edit.at } : null,
    most: CUP_MOST,
    least: CUP_LEAST,
    players: cup.in.map(({ who }): CupPlayer => {
      const lost = stands.filter((stand) => stand.lost === who).length;
      return outs.has(who)
        ? { who, lives: 0, out: outs.get(who) ?? null }
        : { who, lives: Math.max(1, rules.lives - lost), out: null };
    }),
    matches,
    mine: me === null || step.name !== 'on' ? null : (mine?.no ?? null),
    does: pressesOf(cup, me, host, outs),
    won,
    second: won === null ? null : (final?.lost ?? null),
    third: won === null ? [] : thirdOf(cup, stands),
    off: step.name === 'off' ? { why: step.why, by: step.by } : null,
  };
}

function matchOf(cup: Cup, { spot, who, duel, won, how, over }: CupStand, puts: boolean): CupMatch | null {
  const empty = { a: who.a === null, b: who.b === null };
  if (empty.a && empty.b) return null;
  return {
    ...spot,
    name: cupMatchName(spot, cup.in.length, cup.rules.lives),
    who: { a: who.a ?? null, b: who.b ?? null },
    empty,
    duel: duel?.id ?? null,
    score: duel ? duelWins(duel) : { a: 0, b: 0 },
    won: won ? (won === who.a ? 'a' : 'b') : null,
    how,
    at: over,
    puts,
  };
}

function pressesOf(
  cup: Cup,
  me: string | null,
  host: boolean,
  outs: ReadonlyMap<string, number | null>,
): CupPress[] {
  const does: CupPress[] = [];
  if (me === null || cupOver(cup)) return does;
  const isIn = cup.in.some((entry) => entry.who === me);
  if (cup.step.name === 'on') {
    if (isIn && !outs.has(me)) does.push('quit');
    if (host) does.push('stop', 'kick');
    return does;
  }
  if (isIn) does.push('quit');
  else if (cup.in.length < CUP_MOST) does.push('join');
  if (!cupRuns(cup, me, host)) return does;
  if (cup.in.length >= CUP_LEAST) does.push('start');
  does.push('stop', 'kick', 'edit');
  if (cup.rules.order === 'hand') does.push('move');
  return does;
}

/** Who lost a semi-final, or with two lives the last match of the lower bracket. */
function thirdOf(cup: Cup, stands: readonly CupStand[]): string[] {
  const final = stands.at(-1)?.spot;
  if (!final) return [];
  const from = (cup.rules.lives === 2 ? [final.b] : [final.a, final.b]).flatMap((side) =>
    'won' in side ? [side.won] : [],
  );
  return stands.flatMap(({ spot, lost }) => (lost && from.includes(spot.no) ? [lost] : []));
}

/** Every tournament somebody has won, the newest first. By its number: a host can correct an old one after the next. */
export const cupChampions = (cups: readonly Cup[]): CupChampion[] =>
  cups
    .flatMap(({ id, no, in: players, step }): CupChampion[] =>
      step.name === 'done' && step.won !== null
        ? [{ cup: id, no, who: step.won, at: step.since, players: players.length }]
        : [],
    )
    .sort((x, y) => y.no - x.no);

/**
 * A final is news twice: a duel somebody won, and a cup that has changed hands. One that was decided without a game is
 * no result for the ladder, but the cup has changed hands all the same.
 */
export function withCupNews(
  season: DuelSeason,
  cups: readonly Cup[],
  duels: ReadonlyMap<string, Duel>,
): DuelSeason {
  const outcomes = { ...season.outcomes };
  const extra: Duel[] = [];
  let from: string | null = null;
  for (const { cup: id, no, who } of cupChampions(cups).reverse()) {
    const cup = cups.find((one) => one.id === id);
    // Their last match: the final, or the one before it when nobody was left to play the final.
    const final = cup && cupDuels(cup).findLast(({ a, b }) => a === who || b === who);
    if (final) {
      const moved: DuelMove = { what: 'cup', from, to: who, cup: id, no };
      const played = outcomes[final.id];
      const last = cupPlan(cup.in.length, cup.rules.lives).length;
      const how = final.cup?.no !== last ? 'free' : played ? 'played' : cup.puts[last] ? 'host' : 'free';
      if (!played) extra.push(final);
      outcomes[final.id] = {
        ...(played ?? {
          change: 0,
          part: 0,
          points: { a: 0, b: 0 },
          ranks: { a: 0, b: 0 },
          up: false,
          moved: [],
        }),
        headline: cupHeadline(final.id, no, how),
        moved: [moved, ...(played?.moved ?? [])],
      };
    }
    from = who;
  }
  const since = (id: string): number => duels.get(id)?.step.since ?? 0;
  const news = [...season.news, ...extra.map(({ id }) => id)].sort((x, y) => since(y) - since(x));
  return { ...season, outcomes, news };
}
