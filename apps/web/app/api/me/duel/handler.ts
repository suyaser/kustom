import { type DuelRequest, duelRequestSchema, duelResponseSchema, isAtLeast } from '@customs/db/schemas';
import type { NextResponse } from 'next/server';
import { loadDuelGroup } from '@/lib/duel/load';
import { type DuelGroup, pressDuel } from '@/lib/duel/service';
import type { DuelStore } from '@/lib/duel/store';
import { supabaseDuelStore } from '@/lib/duel/supabaseStore';
import { type TellOptions, type TellPlace, tellCallOut } from '@/lib/duel/tell';
import { tellCups } from '@/lib/duel/tellCup';
import { noteWrite, withLiveSignal } from '@/lib/live/bump';
import { DUEL_NOT_LINKED, NOT_IN_THIS_GROUP } from '@/lib/me/copy';
import type { MeContext, MeRouteOptions } from '@/lib/me/route';
import { withViewerAuth } from '@/lib/me/route';
import { siteOrigin } from '@/lib/siteUrl';

/**
 * `POST /api/me/duel` (the Rift Duel). Separate from `route.ts` for the same reason as `role-tonight`: the tests need
 * the handler with a fake session around it.
 *
 * The caller is the session, a member of the body's group, and a host when that membership says so. The body says
 * what they press and on which duel, and nothing it could say about who they are would count. Whether the press is
 * allowed is core's to decide, on what is stored at that moment.
 */

export interface DuelRouteOptions extends MeRouteOptions {
  /** Injection points for tests. The defaults are the group's tables and what the page knows about the group. */
  store?: (context: MeContext) => DuelStore;
  group?: (groupId: string) => Promise<DuelGroup>;
  /** The same for the group's Discord channel, which hears of a call-out and of a tournament after the answer. */
  tell?: TellOptions;
}

export function duelRoute(options: DuelRouteOptions = {}) {
  return withViewerAuth(duelRequestSchema, (input, context) => handle(input, context, options), {
    redirectTo: '/',
    getClient: options.getClient,
    authorize: options.authorize,
    groupRole: options.groupRole,
  });
}

async function handle(
  input: DuelRequest,
  context: MeContext,
  options: DuelRouteOptions,
): Promise<NextResponse> {
  const { client, groupId, role } = context;
  const player = context.me.player;
  if (player === null) return context.fail(403, DUEL_NOT_LINKED);
  if (role === null) return context.fail(403, NOT_IN_THIS_GROUP);

  const store = options.store ? options.store(context) : supabaseDuelStore(client, groupId);
  const group = await (options.group ? options.group(groupId) : loadDuelGroup({ id: groupId }));
  const viewer = { me: player.puuid, host: isAtLeast(role, 'admin') };
  const channel: TellPlace = { client, groupId, store, group, origin: siteOrigin(context.request) };
  const due = () => tellCups(channel, options.tell);
  const pressed = await withLiveSignal(client, (live) =>
    noteWrite(
      live,
      groupId,
      'duel',
      () => pressDuel(store, group, viewer, input, { due }),
      ({ ok }) => ok,
    ),
  );
  if (!pressed.ok) return context.fail(pressed.status, pressed.error);
  tellCallOut(input, pressed, channel, options.tell);
  return context.respond(duelResponseSchema, pressed, 'done');
}
