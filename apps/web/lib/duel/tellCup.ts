import {
  CUP_LEAST,
  CUP_PLAY_MS,
  type Cup,
  type CupMatch,
  type CupRules,
  type CupTell,
  type CupView,
  cupTells,
  cupView,
  type Duel,
  duelOver,
  duelUntil,
  toldCup,
} from '@customs/core';
import { afterResponse } from '../afterResponse';
import { loadPostGroup, postIdentity } from '../discord/assemble';
import { joinNames, noticeEmbed, type PlayerName, renderName, type WebhookPayload } from '../discord/embeds';
import { postToWebhook, type WebhookOptions } from '../discord/webhook';
import { groupPageUrl, siteOrigin } from '../siteUrl';
import { getServiceClient } from '../supabase';
import { loadDuelGroup } from './load';
import { cupsToday, type DuelClock, type DuelGroup } from './service';
import { supabaseDuelStore } from './supabaseStore';
import {
  AGAIN_MS,
  CARD_WORDS,
  type CallOutWords,
  cardName,
  loadTold,
  TELLS_DISCORD,
  type TellOptions,
  type TellPlace,
  type Told,
} from './tell';

/**
 * The group's Discord channel hears of a tournament: it is open, it starts at another time or is played another way, it
 * has started, a match is up, somebody has won it, it is off. Only the people whose match is up are pinged, because their
 * time runs.
 *
 * Each of these once, however many servers and pages find out in the same moment: what the channel has heard is marked in
 * the tournament itself (core's `cupTells`), the marks are written before anything is posted, and only whoever's write
 * counted posts. So a post that fails is lost, and none ever comes twice.
 *
 * The same write keeps the tournament as the clock has made it by then: a match begins when it is noticed (core's
 * `cup.ts`), and this is what fixes that moment. So it is written with `TELLS_DISCORD` off too, and where a group has no
 * channel.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/* ------------------------------------------------------------------------------------------------------- the words */

const count = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
/** "30 minutes", "48 hours". A moment after it began it still says the whole time. */
const long = (ms: number): string =>
  ms > 2 * HOUR - MINUTE
    ? count(Math.round(ms / HOUR), 'hour')
    : count(Math.max(1, Math.round(ms / MINUTE)), 'minute');

/** A moment as everybody reads it in their own time: `t` "20:30", `f` with the day, `R` "in 2 hours". */
const stamp = (at: number, style: 't' | 'f' | 'R'): string => `<t:${Math.floor(at / 1000)}:${style}>`;
const isSoon = (at: number, now: number): boolean => at - now < 20 * HOUR;
const when = (at: number, now: number): string => stamp(at, isSoon(at, now) ? 't' : 'f');

const LIVES: Record<CupRules['lives'], string> = {
  1: 'One life: lose and you are out.',
  2: 'Two lives, with a lower bracket: lose twice and you are out.',
};
/** By the games somebody has to win. */
const BEST_OF: Record<number, string> = { 2: ', best of three', 3: ', best of five' };

/** A match that is up. */
interface Up {
  match: CupMatch;
  duel: Duel;
}
/** What its two have to do first. In a Mirror the site has picked for both. `null`: they are further than that already. */
function firstStep({ duel: { step, plays } }: Up): 'pick' | 'play' | null {
  if (step.name === 'pick') return 'pick';
  return step.name === 'play' && plays === 'mirror' ? 'play' : null;
}
const untilOf = ({ duel }: Up, now: number): number => duelUntil(duel) ?? now;

interface Message {
  title: string;
  lines: string[];
  /** Where it leads, after `#duel/`. By itself to the tournament of now, where whoever comes late can still sign up. */
  to?: string;
  /** What is up now: the people in it are pinged. */
  up?: Up[];
}
type NameOf = (who: string | null) => PlayerName;
/** The page of this one, also when there is another one by now. */
const pageOf = ({ id }: Cup): string => `cup/${id}`;

/** The one thing there is to say right now, whatever has happened since the last one. `null`: there is nothing. */
function messageOf(cup: Cup, tells: readonly CupTell[], nameOf: NameOf, now: number): Message | null {
  const view = cupView(cup, { me: null, host: false, busy: false }, now);
  const say = (who: string | null): string => renderName(nameOf(who));
  const called = `Rift Cup ${cup.no}`;
  const { step } = cup;
  switch (step.name) {
    case 'open':
      return {
        title: tells.includes('open') ? `${say(cup.by)} opens ${called}` : `${called} has changed`,
        lines: openLines(cup, now),
      };
    case 'off': {
      const n = view.players.length;
      const few =
        n === 0
          ? 'Nobody signed up.'
          : `Only ${count(n, 'person', 'people')} signed up. It takes ${CUP_LEAST}.`;
      return {
        title: `${called} is off`,
        lines: [step.why === 'few' ? few : `${say(step.by)} called it off.`],
      };
    }
    case 'done': {
      if (step.won === null) {
        return { title: `Nobody wins ${called}`, lines: ['Nobody was left at the end.'], to: pageOf(cup) };
      }
      const line = `${finalLine(view, say)} ${count(view.players.length, 'person', 'people')} played.`;
      return { title: `${say(step.won)} wins ${called}`, lines: [line], to: pageOf(cup) };
    }
    case 'on':
      return onMessage(cup, view, tells, { nameOf, say, called, now });
  }
}

function openLines({ rules: { lives, card, minutes }, until }: Cup, now: number): string[] {
  const time =
    card === 'mirror'
      ? `${long(Math.max(minutes * MINUTE, CUP_PLAY_MS))} to play it`
      : `${long(minutes * MINUTE)} to lock a champion`;
  return [
    `${LIVES[lives]} When your match is up, you have ${time}.`,
    card === 'spin' ? 'Spin. The site draws a card for every match.' : CARD_WORDS[card],
    `It starts ${stamp(until, 'R')}, ${isSoon(until, now) ? 'at' : 'on'} ${when(until, now)}, or earlier. Sign up with one tap.`,
  ];
}

interface Said {
  nameOf: NameOf;
  say: (who: string | null) => string;
  called: string;
  now: number;
}

/** It has started, or the next matches are up. Everything that is up in the same moment is one message. */
function onMessage(cup: Cup, view: CupView, tells: readonly CupTell[], said: Said): Message | null {
  const { nameOf, say, called, now } = said;
  const starts = tells.includes('on');
  const up = view.matches.flatMap((match): Up[] => {
    const duel = cup.duels[match.no];
    const isNew = starts || tells.includes(`m${match.no}`);
    return duel !== undefined && isNew && !duelOver(duel) ? [{ match, duel }] : [];
  });
  const [first] = up;
  if (first === undefined) return null;
  const pairOf = ({ match: { who } }: Up): string => `${say(who.a)} against ${say(who.b)}`;
  const times = timeLines(up, now);

  if (!starts && up.length === 1) {
    const { match, duel } = first;
    const { needs = 1, lead } = duel.cup ?? {};
    const ahead = lead ? ` ${say(match.who[lead])} is one game up from the start.` : '';
    return {
      title: `${match.name}: ${pairOf(first)}`,
      lines: [`${called}${BEST_OF[needs] ?? ''}.${ahead}`, CARD_WORDS[duel.plays ?? duel.card], ...times],
      to: duel.id,
      up,
    };
  }

  // Who has a place in the second round without a game often meets another one of those there, and that match is up too.
  const oneRound = up.every(({ match }) => match.name === first.match.name);
  const lines = up.map((one) => {
    const round = starts && oneRound ? '' : `${one.match.name}: `;
    const card = cup.rules.card === 'spin' && one.duel.plays ? ` (${cardName(one.duel.plays)})` : '';
    return `${round}${pairOf(one)}${card}`;
  });
  const to = pageOf(cup);
  if (!starts)
    return { title: `${called}: ${up.length} matches are up`, lines: [...lines, ...times], to, up };
  const inMatch = new Set(Object.values(cup.duels).flatMap(({ a, b }) => [a, b]));
  const free = view.players
    .filter(({ who, lives }) => lives > 0 && !inMatch.has(who))
    .map(({ who }) => nameOf(who));
  if (free.length > 0) {
    lines.push(`${joinNames(free)} ${free.length === 1 ? 'goes' : 'go'} through without a game.`);
  }
  const players = count(view.players.length, 'player');
  return { title: `${called} has started. ${players}.`, lines: [...lines, ...times], to, up };
}

/** How long the people of these matches have. Where that is not the same for all, the shortest, so nobody comes too late. */
function timeLines(up: readonly Up[], now: number): string[] {
  const until = (step: 'pick' | 'play'): string | null => {
    const all = up.filter((one) => firstStep(one) === step).map((one) => untilOf(one, now));
    return all.length === 0 ? null : when(Math.min(...all), now);
  };
  const [pick, play] = [until('pick'), until('play')];
  return [
    ...(pick === null ? [] : [`Lock a champion by ${pick}, or the other one goes through.`]),
    ...(play === null ? [] : [`In a Mirror there is nothing to lock. Play it by ${play} and say who won.`]),
  ];
}

/** How the one who won it did it. */
function finalLine({ matches, second }: CupView, say: Said['say']): string {
  const final = matches.find(({ part }) => part === 'final');
  if (second === null || !final?.won) return 'Nobody was left to meet them in the final.';
  switch (final.how) {
    case 'played': {
      const { a, b } = final.score;
      const [won, lost] = final.won === 'a' ? [a, b] : [b, a];
      // Somebody who gives up can have as many games as the winner, or more.
      return `They beat ${say(second)}${won > 1 && won > lost ? ` ${won}:${lost}` : ''} in the final.`;
    }
    case 'late':
      return `${say(second)} did not lock in time for the final.`;
    case 'left':
      return `${say(second)} gave up the final.`;
    default:
      return `A host decided the final against ${say(second)}.`;
  }
}

/* ----------------------------------------------------------------------------------------------------- the message */

/** Discord pings from `content` alone, and here only whoever `users` names. */
export interface CupPost extends WebhookPayload {
  allowed_mentions: { parse: []; users?: string[] };
}

export interface CupWords extends Pick<CallOutWords, 'group' | 'origin'> {
  now: number;
  /** Everybody this can be about, by puuid. */
  people: Readonly<Record<string, Told>>;
}

/** What the channel gets to read about a tournament when `tells` is what it has not heard yet. Pure. */
export function cupPost(cup: Cup, tells: readonly CupTell[], words: CupWords): CupPost | null {
  const { group, origin, now, people } = words;
  const message = messageOf(cup, tells, (who) => (who === null ? null : (people[who]?.name ?? null)), now);
  if (message === null) return null;
  const { title, lines, to = 'cup', up = [] } = message;
  const page = group === null ? undefined : groupPageUrl(origin, group.slug);
  return {
    ...noticeEmbed({
      identity: postIdentity(group, origin),
      title,
      // `CUP_FRONT`, `cupAt` and `duelAt` of `apps/fight/duel`.
      url: page === undefined ? undefined : `${page}#duel/${to}`,
      description: lines.join('\n'),
    }),
    ...pingsOf(up, words),
  };
}

/** Everybody who has something to do now, by what it is. Whoever has locked already is not called again. */
function pingsOf(
  up: readonly Up[],
  { people, now }: CupWords,
): Pick<CupPost, 'content' | 'allowed_mentions'> {
  const calls = new Map<string, string[]>();
  for (const one of up) {
    const step = firstStep(one);
    if (step === null) continue;
    const { a, b, rounds } = one.duel;
    const lock = step === 'pick' ? rounds.at(-1)?.lock : undefined;
    const waits = [...(lock?.a ? [] : [a]), ...(lock?.b || b === null ? [] : [b])];
    const ids = waits.flatMap((who) => people[who]?.discordId ?? []);
    if (ids.length === 0) continue;
    const time = long(untilOf(one, now) - now);
    const todo =
      step === 'pick'
        ? `You have ${time} to lock a champion.`
        : `The site has picked for you. You have ${time} to play it.`;
    calls.set(todo, [...(calls.get(todo) ?? []), ...ids]);
  }
  if (calls.size === 0) return { allowed_mentions: { parse: [] } };
  const lines = [...calls].map(
    ([todo, ids]) => `${ids.map((id) => `<@${id}>`).join(' ')}, your match is up. ${todo}`,
  );
  return {
    content: lines.join('\n'),
    // Discord refuses a message that names somebody twice.
    allowed_mentions: { parse: [], users: [...new Set([...calls.values()].flat())] },
  };
}

/* ---------------------------------------------------------------------------------------- once, and by whom */

/** So many times somebody can open one within {@link AGAIN_MS}: the rules were wrong, so it is called off and opened anew. */
const OPENINGS = 3;

/**
 * Whether the channel hears that this one is open, worked out from the tournaments alone, as `isTold` does for call-outs:
 * somebody who opens one after the other and calls them all off is quiet for a while. Pure.
 */
export function isOpeningTold(cups: readonly Cup[], id: string, same: DuelGroup['same'] = {}): boolean {
  const main = (who: string): string => same[who] ?? who;
  const told: Cup[] = [];
  for (const cup of cups.toSorted((x, y) => x.at - y.at)) {
    const again = told.filter(({ at, by }) => cup.at - at < AGAIN_MS && main(by) === main(cup.by));
    const tells = again.length < OPENINGS;
    if (cup.id === id) return tells;
    if (tells) told.push(cup);
  }
  return false;
}

/** When a tournament starts everybody in it presses at once, and all of it is one row. */
const TRIES = 20;

export type TellCupOptions = TellOptions & Pick<DuelClock, 'now'>;

/**
 * Everything the channel has not heard yet of the group's tournaments, once the answer is on its way: nobody who presses
 * or looks waits for Discord, or sees that it is down. For whoever has seen that there is something to say
 * (`DuelClock.due`). It changes nothing a page shows, so it is no part of the live signal (`lib/live/bump.ts`).
 */
export function tellCups(
  place: TellPlace,
  { schedule = afterResponse, ...options }: TellCupOptions = {},
): void {
  schedule(() => tellDue(place, options));
}

/** The same where nobody has pressed: the clock has moved a tournament, and somebody who only looked has seen it. */
export function tellCupsOf(
  groupId: string,
  request: Request,
  { schedule = afterResponse, ...options }: TellCupOptions = {},
): void {
  const origin = siteOrigin(request);
  schedule(async () => {
    const client = getServiceClient();
    const store = supabaseDuelStore(client, groupId);
    await tellDue({ client, groupId, store, group: await loadDuelGroup({ id: groupId }), origin }, options);
  });
}

async function tellDue(place: TellPlace, { now = Date.now, ...webhook }: Omit<TellCupOptions, 'schedule'>) {
  const { store, group } = place;
  for (let go = 0; go < TRIES; go += 1) {
    const kept = await store.read();
    if (kept === null) return;
    const at = now();
    const rows = cupsToday(kept, group, at);
    const cups = rows.map(({ cup }) => cup);
    let again = false;
    for (const { cup, rev } of rows) {
      const tells = cupTells(cup);
      if (tells.length === 0) continue;
      // Whoever hears that it has started knows that there is one, and will want to hear when it is called off.
      const marks: CupTell[] = tells.includes('on') ? ['open', ...tells] : tells;
      if ((await store.saveCup(toldCup(cup, marks), rev)) !== 'written') again = true;
      else if (TELLS_DISCORD && isKnown(cups, cup, group.same)) {
        await postCup(cup, tells, place, at, webhook);
      }
    }
    if (!again) return;
  }
}

/** Nobody hears that something is off when they have never heard of it. */
const isKnown = (cups: readonly Cup[], cup: Cup, same: DuelGroup['same']): boolean =>
  (cup.step.name !== 'open' && cup.step.name !== 'off') ||
  cup.told.includes('on') ||
  isOpeningTold(cups, cup.id, same);

async function postCup(
  cup: Cup,
  tells: readonly CupTell[],
  { client, groupId, group, origin }: TellPlace,
  now: number,
  webhook: WebhookOptions,
): Promise<void> {
  const stopped = cup.step.name === 'off' && cup.step.by !== null ? [cup.step.by] : [];
  const everybody = [...new Set([cup.by, ...stopped, ...cup.in.map(({ who }) => who)])];
  const [home, told] = await Promise.all([
    loadPostGroup(client, groupId),
    loadTold(client, everybody, group.same),
  ]);
  const people = Object.fromEntries(
    everybody.map((who): [string, Told] => {
      const { name = null, discordId = null } = told[who] ?? {};
      return [who, { name: group.members[who]?.name ?? name, discordId }];
    }),
  );
  const post = cupPost(cup, tells, { group: home, origin, now, people });
  if (post !== null) await postToWebhook(client, post, 'tournament embed', { ...webhook, groupId });
}
