import type { Duel, DuelCard, DuelView } from '@customs/core';
import type { DuelRequest } from '@customs/db/schemas';
import { afterResponse, type Scheduler } from '../afterResponse';
import { loadPostGroup, type PostGroup, postIdentity } from '../discord/assemble';
import { noticeEmbed, type PlayerName, renderName, type WebhookPayload } from '../discord/embeds';
import { postToWebhook, type WebhookOptions } from '../discord/webhook';
import { groupPageUrl } from '../siteUrl';
import type { ServiceClient } from '../supabase';
import type { DuelGroup, DuelPressed } from './service';
import type { DuelStore } from './store';

/** `false` switches all of this off: no call-out and nothing about a tournament (`tellCup.ts`) is posted to Discord. */
export const TELLS_DISCORD: boolean = true;

/**
 * Somebody is called out, and the group's Discord channel hears it: one message, and a ping for the one person who was
 * called, because they are the one who has to answer. Nothing else about a duel is posted. The rest is on the site.
 * What it hears of a tournament is in `tellCup.ts`.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/**
 * The same two are no news again before that: somebody takes a call back and sends it once more. Nor is somebody who
 * calls off a tournament and opens another one.
 */
export const AGAIN_MS = 30 * MINUTE;
/** So many messages one person can set off in an hour. */
export const MOST_AN_HOUR = 5;

/** The cards in the words of the page (`CARDS` in `apps/fight/duel/words.ts`, which this app cannot import). */
export const CARD_WORDS: Record<DuelCard, string> = {
  classic: 'Classic. Play what you want.',
  mirror: 'Mirror. Both play the same champion. The site draws it.',
  roulette: 'Roulette. The site gives you three champions. Pick one.',
  choice: "Enemy's Choice. You pick what the other one has to play.",
  spin: 'Spin. The site picks one of the four for you.',
};
/** "Enemy's Choice". */
export const cardName = (card: DuelCard): string => CARD_WORDS[card].split('.', 1).join();

/** The duel as it was called. When the message is made, somebody may have taken it already. */
export type CallOut = Pick<DuelView, 'id' | 'a' | 'b' | 'card' | 'crown' | 'revenge'>;

/** Discord pings from `content` alone, and here only whoever `users` names. */
export interface CallOutPost extends WebhookPayload {
  allowed_mentions: { parse: []; users?: [string] };
}

export interface CallOutWords {
  group: PostGroup | null;
  origin: string | null;
  caller: PlayerName;
  called: PlayerName;
  /** `players.discord_id` of whoever was called. `null`: their name has to do. */
  discordId: string | null;
}

/** The message. Pure. */
export function callOutPost(call: CallOut, words: CallOutWords): CallOutPost {
  const { group, origin } = words;
  const [caller, called] = [renderName(words.caller), renderName(words.called)];
  const page = group === null ? undefined : groupPageUrl(origin, group.slug);
  const whom = call.revenge === null ? `calls out ${called}` : `wants revenge on ${called}`;
  const post = noticeEmbed({
    identity: postIdentity(group, origin),
    title: `${caller} ${call.b === null ? 'calls out anybody' : whom}`,
    // `duelAt` in `apps/fight/duel/words.ts`.
    url: page === undefined ? undefined : `${page}#duel/${call.id}`,
    description: [
      CARD_WORDS[call.card],
      ...(call.crown ? ['For the crown, best of three.'] : []),
      call.b === null ? 'The first one who takes it plays.' : '48 hours to answer.',
    ].join(' '),
  });
  if (call.b === null) return { ...post, allowed_mentions: { parse: [] } };
  // A name stands in `content` only here. With the gap no name reads as `@everyone`, whatever is allowed below.
  const who = words.discordId === null ? called.replaceAll('@', '@\u200b') : `<@${words.discordId}>`;
  return {
    ...post,
    content: `${who}, you have been called out.`,
    allowed_mentions: { parse: [], ...(words.discordId === null ? {} : { users: [words.discordId] }) },
  };
}

/**
 * Whether this duel's call is posted, worked out from the duels alone: they are gone through in the order they were
 * called, and each is weighed against those that were posted before it. Whoever keeps calling is quiet for a while and
 * not for ever. A match of a tournament is nobody's call-out. Pure.
 */
export function isTold(duels: readonly Duel[], id: string, same: DuelGroup['same'] = {}): boolean {
  const main = (who: string): string => same[who] ?? who;
  /** The two of them, whoever called. A call nobody has taken is about the one who made it. */
  const about = ({ a, b }: Duel): string => (b === null ? main(a) : [main(a), main(b)].sort().join(' '));
  let told: Duel[] = [];
  for (const duel of duels.filter(({ cup }) => cup === undefined).sort((x, y) => x.at - y.at)) {
    told = told.filter((before) => duel.at - before.at < HOUR);
    const again = told.some((before) => duel.at - before.at < AGAIN_MS && about(before) === about(duel));
    const often = told.filter((before) => main(before.a) === main(duel.a)).length >= MOST_AN_HOUR;
    const tells = !again && !often;
    if (duel.id === id) return tells;
    if (tells) told.push(duel);
  }
  return false;
}

export interface TellPlace {
  client: ServiceClient;
  groupId: string;
  store: DuelStore;
  group: DuelGroup;
  /** `siteOrigin(request)`, for the link. */
  origin: string | null;
}

/** For the tests: another Discord, and another way to run something later. */
export interface TellOptions extends WebhookOptions {
  schedule?: Scheduler;
}

/**
 * A press that counted. When it called somebody out, the channel hears it once the answer is on its way, so whoever
 * pressed never waits for Discord and never sees that it is down. It writes nothing, so it is no part of the live signal
 * (`lib/live/bump.ts`), which has gone out before.
 */
export function tellCallOut(
  press: DuelRequest,
  { id, board }: Extract<DuelPressed, { ok: true }>,
  place: TellPlace,
  { schedule = afterResponse, ...webhook }: TellOptions = {},
): void {
  if (!TELLS_DISCORD || (press.do !== 'callout' && press.do !== 'revenge')) return;
  const call = id === null ? undefined : board.duels[id];
  if (call !== undefined) schedule(() => postCallOut(call, place, webhook));
}

async function postCallOut(
  call: CallOut,
  { client, groupId, store, group, origin }: TellPlace,
  webhook: WebhookOptions,
): Promise<void> {
  const duels = (await store.read())?.duels.map(({ duel }) => duel) ?? [];
  if (!isTold(duels, call.id, group.same)) return;
  const [home, told] = await Promise.all([
    loadPostGroup(client, groupId),
    loadTold(client, call.b === null ? [] : [call.b], group.same),
  ]);
  const called = call.b === null ? undefined : told[call.b];
  const nameOf = (who: string): PlayerName => group.members[who]?.name ?? null;
  const post = callOutPost(call, {
    group: home,
    origin,
    caller: nameOf(call.a),
    called: call.b === null ? null : (nameOf(call.b) ?? called?.name ?? null),
    discordId: called?.discordId ?? null,
  });
  await postToWebhook(client, post, 'call-out embed', { ...webhook, groupId });
}

/** What Discord calls a person. Anything else in `users` and it refuses the whole message. */
const SNOWFLAKE = /^\d{5,25}$/;

/** Somebody the channel hears of. */
export interface Told {
  name: PlayerName;
  /** Whom to ping. `null`: they have never signed in, so their name has to do. */
  discordId: string | null;
}

/**
 * Whom to ping, and the names of those who have left the group. Somebody with two accounts may have signed in on either,
 * and the main one comes first. The ids go to Discord and nowhere else: not into an answer, not into a log.
 */
export async function loadTold(
  client: ServiceClient,
  people: readonly string[],
  same: DuelGroup['same'] = {},
): Promise<Record<string, Told>> {
  if (people.length === 0) return {};
  const accountsOf = (who: string) => [who, ...Object.keys(same).filter((old) => same[old] === who)];
  const { data, error } = await client
    .from('players')
    .select('puuid, discord_id, display_name, game_name')
    .in('puuid', people.flatMap(accountsOf));
  if (error) {
    console.error(`duel: reading whom to ping failed, posting without a ping: ${error.message}`);
    return {};
  }
  return Object.fromEntries(
    people.map((who): [string, Told] => {
      const rows = accountsOf(who).flatMap((puuid) => data.filter((row) => row.puuid === puuid));
      return [
        who,
        {
          name: rows[0]?.display_name ?? rows[0]?.game_name ?? null,
          discordId: rows.find(({ discord_id }) => SNOWFLAKE.test(discord_id ?? ''))?.discord_id ?? null,
        },
      ];
    }),
  );
}
