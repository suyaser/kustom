/**
 * Every sentence a `/api/me/*` route answers a friend with (M3.6).
 *
 * One file, because a refusal is copy: `05-design.md`, "Copy — the role tap and picking
 * yourself (M3.6, product 2026-09-10)" is the table these are typed from, and product rules
 * every one of them. Spread over the two rule modules and the handler they were four places
 * to edit and four places to drift; here a change is one file and one diff, and the route
 * tests assert **these constants** rather than literals, so a sentence cannot be edited in
 * one place and asserted in another.
 *
 * The rule for the next one, from the same section: *say what happened, then say who can undo
 * it or what to do next.* Never the database's vocabulary — a friend on a phone has no rows,
 * no ids and no player records. Never an apology. Never name a page the reader cannot open.
 *
 * **ASCII apostrophes only.** These are rendered on the page beside `That's me` and `Names
 * fill in after someone's first game.`; a typographic apostrophe in one string of twelve is a
 * typo the reader can see. This whole tree is ASCII-only on that character, so the check is a
 * grep rather than a reading.
 */

/* ---------------------------------------------------------------------------
 * `POST /api/me/role-tonight`
 * ------------------------------------------------------------------------- */

/** A non-admin body naming somebody else (403). Decided before any read. */
export const ROLE_TAP_NOT_YOURS = "That's not you. Only an admin can set somebody else's role.";

/** The lobby is finished, dropped, abandoned or gone (404, 409). */
export const ROLE_TAP_NO_LOBBY = 'That lobby is over. You can set a role when the next one opens.';

/** A linked player who is not in that lobby (409). */
export const ROLE_TAP_NOT_IN_LOBBY = 'You are not in that lobby. Join it in League and you can pick a role.';

/** A signed-in visitor with no player row tapping a role (403). The list is two blocks up. */
export const ROLE_TAP_NOT_LINKED = 'Pick yourself out of the list first, then you can set a role.';

/* ---------------------------------------------------------------------------
 * `POST /api/me/link`
 * ------------------------------------------------------------------------- */

/**
 * Product's sentence from the M3.6 brief, and pinned by its acceptance check 3. Not touched by
 * the 2026-09-10 copy pass.
 */
export const LINK_TAKEN = 'Someone is already linked to that player.';

/** A session that already has a player tapping `That's me` (409). */
export const LINK_ALREADY_LINKED =
  'You already picked yourself. An admin can undo it if it was the wrong name.';

/**
 * `That's me` on somebody outside the claim set (403): not in tonight's lobby and not in a game
 * of this group that ended in the last 12 hours (M14.34, `lib/me/claimable.ts`).
 */
export const LINK_NOT_CLAIMABLE =
  "You can only pick somebody from tonight's lobby or a game in the last 12 hours.";

/* ---------------------------------------------------------------------------
 * `POST /api/me/duel` (the Rift Duel). Every no the duel itself gives is core's `DUEL_NO`.
 * ------------------------------------------------------------------------- */

/** A signed-in visitor with no player row pressing something in a duel (403). */
export const DUEL_NOT_LINKED = 'Pick yourself out of the list first, then you can duel.';

/** Calling out somebody the group does not know (404). */
export const DUEL_NOT_A_MEMBER =
  'They are not in this group yet. Once they have played a game here you can call them out.';

/** A duel nobody has (404): an old link, or a page that has been open since before it was gone. */
export const DUEL_GONE = 'That duel is not on the list any more. Open the duels again to see what is.';

/** The same for a tournament (404). Every no the tournament itself gives is core's `CUP_NO`. */
export const CUP_GONE = 'That tournament is not on the list any more. Open the duels again to see what is.';

/** The site is there and its tables are not (404). The page hides the mode then, so this is a stale press. */
export const DUEL_NOT_HERE = 'There are no duels in this group yet.';

/** Somebody else was faster several times in a row (409). Nothing was written. */
export const DUEL_BUSY = 'Somebody pressed at the same moment. Try once more.';

/* ---------------------------------------------------------------------------
 * Every group-scoped route (M13.4)
 * ------------------------------------------------------------------------- */

/**
 * A linked player tapping a control on a group they are not in (403). The pages only draw these
 * controls for a group's own members, so this is the forged-or-stale-post answer. Playing in the
 * group's lobby is what makes somebody a member (M13.3), so that is what it says to do.
 */
export const NOT_IN_THIS_GROUP = 'You are not in this group yet. Play a game in its lobby and you will be.';

/* ---------------------------------------------------------------------------
 * Both routes
 * ------------------------------------------------------------------------- */

/**
 * A PUUID no player has (404). **Kept as the engineer wrote it** (product, 2026-09-10): the
 * page cannot produce this request, so it is the one string here no friend can reach. If it
 * ever becomes reachable it goes back to the copy table.
 */
export const UNKNOWN_PLAYER = 'No player with that id.';
