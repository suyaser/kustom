import { duelRoute } from './handler';

// The service-role client and the session lookup keep this on Node.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Everything somebody can press in the Rift Duel: calling out, answering, locking a champion, saying who won, and a
 * host's decision (`duelRequestSchema`).
 *
 * Session-gated, a linked player who is a member of the body's `groupId`. 401 without a session, 403 with no linked
 * player, not in the group or not theirs to press, 404 for a duel or a person that is not there, 409 when it is too late
 * for it, always with a sentence for whoever pressed. 200 with the duel's id and everything as they see it now.
 */
export const POST = duelRoute();
