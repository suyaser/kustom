import type { RoleValue } from '@customs/db';
import { gamesLabel, winLossLabel } from '../board/copy';

/**
 * Every word `/stats` says (M5.4), in one file, the way product spelled them in the brief and
 * in `05-design.md`'s copy table — the same arrangement `lib/board/copy.ts` has for the two
 * board pages, and for the same reason: the awards are printed on a page **and** in a Discord
 * post, and one of them saying `Cursed duo` while the other said `Worst duo` is a bug nobody
 * would find until somebody won it.
 *
 * **Every string here is product's**, including the seven the brief did not write: they were
 * written against the brief's "print a not-enough-yet line here", ruled on 2026-09-10 and are
 * now a table of their own in `05-design.md` ("Copy — `/stats`, the strings the brief did not
 * write"). Five were kept as written, two were replaced — `On a streak now` and `Nobody is on a
 * streak of 3 or more.` — and the page's own noun for a run is **streak**, everywhere.
 *
 * The window's own words — the five labels, the empty sentences, the slot — are the board's and
 * are imported, never retyped: `/stats` mounts the same picker and prints the same slot.
 */

/**
 * The page's noun: the nav tab, the heading beside the window's name, the `<title>`.
 *
 * One word, and it is the word the milestone, the route and the nav list already use — the
 * `Leaderboard` rule (`05-design.md`: one thing, one name).
 */
export const STATS_LABEL = 'Stats';

/* ---------------------------------------------------------------------------
 * The minimums. Every one of them is five games or more, which is why this page
 * opens on `All time` and not on the board's `This week` (M14.42).
 * ------------------------------------------------------------------------- */

/**
 * How many rows at a role before a percentage is printed, and — on this page — before a player
 * appears in that role's list at all.
 *
 * Product's number, and the same one for a side record: under five games a record prints
 * without a percentage, so nobody is "100% mid" off one game.
 */
export const MIN_RECORD_GAMES = 5;

/** How many games together before a pair is worth looking at. The award's bar is higher. */
export const MIN_DUO_GAMES = 5;

/**
 * A streak worth naming on the page: three (product's brief, `/stats` section 6).
 *
 * **The sentence below interpolates it**, so a change here changes the line the page prints and
 * cannot leave the words and the filter saying two different numbers.
 */
export const ON_A_STREAK_GAMES = 3;

/* ---------------------------------------------------------------------------
 * The group's two numbers, and the cap.
 * ------------------------------------------------------------------------- */

/**
 * `Blue wins 53% of the time.` (product, 2026-09-11, M5.22 — was `… · 214 games`).
 *
 * **The count is gone from both group statements and the full stop arrives with its
 * departure.** The slot above them already prints it, and all three numbers are the same
 * number by construction — the slot's, this line's and the average's are one `countedGames`
 * length passed from one field — so `· 214 games` here was the slot retyped a few lines under
 * itself, which this product refuses on the other page twice already. The trailing count was
 * also what made this a legend rather than a sentence; the card's third line
 * ({@link playersLine}) has been a stopped sentence since M5.4.
 *
 * **The group's side rate is the only group-wide rate on this page**, and it is meaningful
 * precisely because a group-wide *role* rate is not: every game has a blue top and a red top,
 * so any group-level role rate is 50.0% by construction.
 */
export function blueWinLine(percent: number): string {
  return `Blue wins ${percent}% of the time.`;
}

/**
 * `Average game 32 min.` (product, 2026-09-11, M5.22 — was `… · 214 games`).
 *
 * The same ruling and the same stop as {@link blueWinLine}, and it makes this **byte for byte
 * the per-player line on `/p/[puuid]`** — one function on two pages, so the answer to "why does
 * the group's average carry a count and mine does not" is that neither does. Never `0 min`:
 * zero counted games prints no line on either page.
 */
export function averageGameLine(minutes: number): string {
  return `Average game ${minutes} min.`;
}

/**
 * `12 players played.` (product, 2026-09-10) — the third fact the brief's page order asks the
 * header for, and the one the slot's pinned line has no room for.
 *
 * It sits with the two group statements rather than in the slot, because the slot is fixed byte
 * for byte by M5.10's post. The zero case never renders: an empty window prints its own sentence
 * and draws no card.
 */
export function playersLine(players: number): string {
  return players === 1 ? '1 player played.' : `${players} players played.`;
}

/**
 * `Showing the most recent 2000 games.` (product, `05-design.md`'s copy table).
 *
 * The number is interpolated from the cap the read actually applied, so the line cannot promise
 * a number the page did not use.
 */
export function capLine(cap: number): string {
  return `Showing the most recent ${cap} games.`;
}

/* ---------------------------------------------------------------------------
 * By role.
 * ------------------------------------------------------------------------- */

/**
 * `12 games are not in the role numbers: the client did not record who played where.
 * Backfilled games never do.` (product), under the role section and **only above zero**.
 *
 * The count goes through `gamesLabel` and **the verb follows it** — `1 game is not in the role
 * numbers` — which product ruled on 2026-09-10: the brief wrote the plural only, and everything
 * after the colon is theirs, unchanged. The colon was a dash until M24 (docs/05-design.md 16: no
 * dash in anything a page prints).
 */
export function noRoleFootnote(games: number): string {
  const verb = games === 1 ? 'is' : 'are';
  return `${gamesLabel(games)} ${verb} not in the role numbers: the client did not record who played where. Backfilled games never do.`;
}

/**
 * `Nobody has 5 games on jungle yet.` (product, 2026-09-10).
 *
 * The role in the app's own lower-case word, and the `5` from the constant the list filters on,
 * so the sentence and the bar cannot drift. `yet`, because it is a running count.
 */
export function noRoleEntries(role: RoleValue): string {
  return `Nobody has ${MIN_RECORD_GAMES} games on ${role} yet.`;
}

/* ---------------------------------------------------------------------------
 * Duos and streaks.
 * ------------------------------------------------------------------------- */

/** The section, and its two lists. Product's brief names all three. */
export const DUOS_HEADING = 'Duos';
export const BEST_TOGETHER = 'Best together';
export const WORST_TOGETHER = 'Worst together';

/**
 * `No pair has 5 games together yet.` (product, 2026-09-10) — deliberately the award's own noun
 * with the browsing table's number in it, so a reader who meets both lines reads one rule at two
 * bars rather than two rules.
 */
export const NO_DUOS = `No pair has ${MIN_DUO_GAMES} games together yet.` as const;

/** How many of each list the page prints: the five best and the five worst (product). */
export const DUOS_SHOWN = 5;

/** `Yuki and Theo` — a pair, named. The same shape in the award line and in the two lists. */
export function pairLabel(a: string, b: string): string {
  return `${a} and ${b}`;
}

export const STREAKS_HEADING = 'Streaks';

/**
 * The two the window holds, with their holders (product, 2026-09-10): the brief's own words,
 * promoted to labels. `losing`, not `loss` — it is the streak a person is on, not a column head.
 */
export const LONGEST_WIN = 'Longest win streak';
export const LONGEST_LOSS = 'Longest losing streak';

/**
 * Anyone on three or more right now (product, 2026-09-10, replacing `On a run now`).
 *
 * **`streak`, not `run`**: the card above it is `Streaks`, the two labels above it end in
 * `streak`, and the leaderboard row prints `W3`. One thing, one name — the rule that turned
 * `standings` into `Leaderboard`.
 */
export const ON_A_STREAK = 'On a streak now';

/**
 * The quiet week's answer for that block (product, 2026-09-10, replacing `Nobody is on a run of
 * three or more.`). The digit is {@link ON_A_STREAK_GAMES}, interpolated: spelled out it can
 * drift from the list it is about, and the page's other two "not enough yet" lines already
 * print their minimum as a digit.
 */
export const NOBODY_ON_A_STREAK = `Nobody is on a streak of ${ON_A_STREAK_GAMES} or more.` as const;

/** `71%`. The one place a rate becomes words, so every list prints it the same way. */
export function percentLabel(percent: number): string {
  return `${percent}%`;
}

/* ---------------------------------------------------------------------------
 * The per-player sections on `/p/[puuid]` (M5.20).
 *
 * **Every string here is product's** (ruled 2026-09-11; `05-design.md`, "Copy — the per-player
 * sections on `/p/[puuid]`"). Eight were written against the brief's "print a not-enough-yet
 * line here": seven kept as written and became product's, and one was replaced — `blue` / `red`
 * are `Blue` / `Red`. This file is that table's code half, the way it is for the two above it,
 * and nothing below may be re-typed into `PlayerStats.tsx`.
 *
 * Everything these sections say that product **has** already written is imported and not
 * re-worded: the window's five labels and five empty sentences, `By role`, `Streaks`,
 * `Best together`, `Worst together`, `Longest win streak`, `Longest losing streak`, the no-role
 * footnote, the cap line, `13W 15L`, `71%` and `W3`. One page, one vocabulary.
 * ------------------------------------------------------------------------- */

/**
 * `By side` — the card under `By role` on a person's page (product, 2026-09-11).
 *
 * The group's blue rate is `/stats`'s headline and is not repeated here, so this card is the
 * one place in the product where a side is a record rather than a colour on a team, and it
 * takes the same two words as the card above it: a preposition and the thing.
 */
export const SIDE_RECORD_HEADING = 'By side';

/**
 * `Blue` and `Red` as the two rows of that card (product, 2026-09-11, replacing the lower-case
 * `blue` / `red` this file shipped first).
 *
 * **Capitalised, because every side this product prints to a friend is**: the teams embed's
 * `Blue · 7695`, the result's `Blue was favored 54%.`, the team card's header, and `/stats`'s
 * own `Blue wins 69% of the time.` one tab away. Roles are lower case in every surface — `top`
 * is the word's form, not a list convention — so the mono lower-case exception stays theirs
 * alone, and a side is **a name read as language and set in Archivo** like the partner names in
 * the card below it.
 *
 * **The dress is the designer's, 2026-09-11**: the two words print in the team colours
 * (`text-team-blue` / `text-team-red` since 2.0) rather than muted, because this is the one card in the product where a side is the
 * subject of a row rather than a team, so the colour is the content. It is **on the word**: no
 * tint, no border, no chip — the team card's marks mean "which team" and this card is a record.
 */
export const SIDE_LABELS: Readonly<Record<100 | 200, string>> = { 100: 'Blue', 200: 'Red' };

/**
 * `Partners` — the card of the three best and three worst (product, 2026-09-11).
 *
 * `/stats` calls its own section `Duos` because every row there is a pair of other people; each
 * row here is **one** other person, read from the page owner's side of it, and `Duos` over a
 * list of single names would be the page asking the reader to do the subtraction. Two things
 * with two names is not the `Leaderboard` rule broken.
 */
export const PARTNERS_HEADING = 'Partners';

/**
 * Nobody has reached the five (product, 2026-09-11).
 *
 * The shape of the page's other two "not enough yet" lines, with the minimum as a digit and
 * `yet` because it is a running count. `them`, third person, is this page's own pronoun
 * (M3.26): the page is about somebody who is usually not the reader.
 */
export const NO_PARTNERS = `Nobody has ${MIN_DUO_GAMES} games with them yet.` as const;

/**
 * The first row of `Streaks` on a person's page (product, 2026-09-11): the run ending at their
 * most recent counted game, product's own name for it in the M5.4 brief ("**Current streak**:
 * the run ending at their most recent counted game, printed `W3` / `L2`"), promoted to a label
 * beside {@link LONGEST_WIN} and {@link LONGEST_LOSS}, which are already labels.
 *
 * It does not collide with {@link ON_A_STREAK}: that block is everyone on three or more and
 * needs a bar to exist, this row is one person's run and prints `W1` as readily as `W8`.
 */
export const CURRENT_STREAK = 'Current streak';

/*
 * `playerAverageGameLine` stood here until M5.22 (2026-09-11).
 *
 * Product dropped the count from the group's two statements in the same pass, which makes
 * `Average game 32 min.` the same sentence on both pages — so `/p/[puuid]` calls
 * {@link averageGameLine} and there is no second constant to drift from it.
 */

/**
 * `Cursed duo, week of 1 Sep.` — one line for a player who won
 * an award in a closed window (product, `05-design.md`'s copy table, 2026-09-10).
 *
 * **No badge and no icon**, and no rule, no delta and no percentage: the award's own line, with
 * all of that in it, is on `/stats` and in the Sunday post. This says which award and which
 * calendar, and the reader taps through for the rest.
 *
 * The label is the award's own (`BEST_OFF_ROLE`, `CURSED_DUO`), so the two
 * cannot drift from the block they were won in.
 */
export function awardWonLine(label: string, period: string): string {
  return `${label}, ${period}.`;
}

/**
 * `week of 1 Sep` — the second half of that line on the two week windows (product's `week of 1
 * Sep`, from the copy table).
 *
 * The day is the window's own Sunday (M5.34), formatted on the server in the fixed locale and
 * the configured zone like every other date on a public page.
 */
export function weekOfLabel(day: string): string {
  return `week of ${day}`;
}

/* ---------------------------------------------------------------------------
 * The awards (product's words, brief 2026-09-09, amended for windows 2026-09-10).
 *
 * The period is interpolated, a noun and three numbers. Since M14.48 dropped the month windows the
 * week is the only one; the type stays so the strings keep naming their calendar.
 * ------------------------------------------------------------------------- */

/** Which calendar an award is about. `All time` has none and is not one of these. */
export type AwardPeriod = 'week';

/**
 * The section's name on the page **and** the field name in the Discord post (`AWARDS_FIELD` in
 * `lib/discord/embeds.ts`, which shipped with M5.10). One word for one thing.
 */
export const AWARDS_HEADING = 'Awards';

/** `Two awards for the week. Nobody votes; the numbers pick.` (M14.57 retired the third.) */
export function awardsIntro(period: AwardPeriod): string {
  return `Two awards for the ${period}. Nobody votes; the numbers pick.`;
}

/**
 * `Awards are handed out when the week ends.` — the whole of the block on a window that is
 * still running, because an award that changes every night is a statistic, not an award.
 */
export function awardsPending(period: AwardPeriod): string {
  return `Awards are handed out when the ${period} ends.`;
}

export const BEST_OFF_ROLE = 'Best off-role';
export const CURSED_DUO = 'Cursed duo';

/**
 * The three minimums, **two numbers per award in one table keyed by window kind** (product):
 * not a formula and not a fraction of the window's games, because a threshold nobody can recite
 * is a threshold the group will argue with.
 *
 * A regular plays five to fifteen games a week, so six crowns somebody who was actually there
 * all week and never the friend who showed up once and won. `All time` has no row because it
 * has no awards.
 */
export const AWARD_MINIMUMS: Readonly<Record<AwardPeriod, { bestOffRole: number; cursedDuo: number }>> = {
  week: { bestOffRole: 4, cursedDuo: 4 },
};

/** `Best record away from their main role, over at least 10 of those games.` */
export function bestOffRoleRule(minimum: number): string {
  return `Best record away from their main role, over at least ${minimum} of those games.`;
}

/**
 * `Omar · 9W 3L · 75% · their main is top`.
 *
 * **`their`, and product's copy table supersedes the brief's `his`** (2026-09-10): the database
 * holds a PUUID, a name that can change between two page loads, and no pronoun. It is the same
 * pronoun the board pages settled on for the same reason (M3.26).
 */
export function bestOffRoleLine(
  name: string,
  wins: number,
  losses: number,
  percent: number,
  mainRole: RoleValue,
): string {
  return `${name} · ${winLossLabel(wins, losses)} · ${percentLabel(percent)} · their main is ${mainRole}`;
}

/** `Nobody spent 4 games off their main. That is the balancer doing its job.` */
export function bestOffRoleNobody(minimum: number): string {
  return `Nobody spent ${minimum} games off their main. That is the balancer doing its job.`;
}

/**
 * Under the off-role award whenever anybody in the window has no main role — which since M5.17
 * means anybody the inference calls *flexible*.
 */
export const NO_MAIN_ROLE_NOTE = 'Players with no main role are not in this one — every role is theirs.';

/** `The pair with the worst record on the same team, over at least 8 games together.` */
export function cursedDuoRule(minimum: number): string {
  return `The pair with the worst record on the same team, over at least ${minimum} games together.`;
}

/** `Yuki and Theo · 2W 9L · 18%` */
export function cursedDuoLine(pair: string, wins: number, losses: number, percent: number): string {
  return `${pair} · ${winLossLabel(wins, losses)} · ${percentLabel(percent)}`;
}

/** `No pair played 4 games together this week.` */
export function cursedDuoNobody(minimum: number, period: AwardPeriod): string {
  return `No pair played ${minimum} games together this ${period}.`;
}

/* ---------------------------------------------------------------------------
 * Won against the odds (M8.2) — the two numbers behind `/fun`'s newest section.
 *
 * They belong with "The minimums" at the top of this file and are written here, at the end,
 * only so that two people adding a `/fun` section in the same week are not editing one
 * paragraph. Nothing else about them is different: they are the section's whole arithmetic,
 * the words that print them interpolate them (`lib/stats/funCopy.ts`), and the fold filters on
 * them, so the rule a friend reads and the rule the page applied cannot drift.
 * ------------------------------------------------------------------------- */

/**
 * The chance a side had to have been given for beating it to be "against the odds": **0.45**,
 * product's number.
 *
 * It is a probability because `splits.blue_win_prob` is one. The comparison the fold makes is on
 * the **whole percent** below, not on this — see {@link AGAINST_THE_ODDS_PERCENT}.
 */
export const AGAINST_THE_ODDS_MAX = 0.45;

/**
 * The same threshold as the number a friend actually saw: `45`.
 *
 * **The filter compares percents, not probabilities**, and that is deliberate. The chance the
 * group was shown on the night — in the teams embed, in the result embed, on the tonight page and
 * on the recent-games row — is `Math.round(p * 100)` with red as `100 − blue` (`sideWinChance`).
 * A split stored at `0.449` was posted as `45%`, so counting it here would put a `45%` row under
 * a heading that says "under 45%" and the page would be arguing with itself. The stored
 * probability is still the only source; this is the rounding every surface already applies to it.
 */
export const AGAINST_THE_ODDS_PERCENT = Math.round(AGAINST_THE_ODDS_MAX * 100);

/**
 * How many such wins before somebody is on the ranked list: **two** (product).
 *
 * The same instinct as every other floor on `/fun` — one fluke is not a trophy. The one-game
 * record under the list has no minimum, because it is about a game and not about a person.
 */
export const MIN_AGAINST_THE_ODDS_WINS = 2;

/* -------------------------------------------------------------------------------------------
 * Kustom 2.0 (M14.17): Stats with three segments, Records · Champions · 1v1.
 * ----------------------------------------------------------------------------------------- */

export type StatsSegment = 'records' | 'champions' | 'versus';

export const SEGMENT_LABELS: Readonly<Record<StatsSegment, string>> = {
  records: 'Records',
  champions: 'Champions',
  versus: '1v1',
};

/** The segmented control's accessible name, and the pickers'. */
export const SEGMENTS_LABEL = 'Section';
export const WINDOW_PICKER_LABEL = 'Window';
export const MODE_PICKER_LABEL = 'Map';

/** Each list shows this many rows; `Show all` opens the rest of that one list. */
export const STATS_ROWS_SHOWN = 10;
/** Each row lists this many games; the rest are on the Games list filtered to that player. */
export const STATS_OPENINGS_SHOWN = 5;

export function showAllLabel(total: number): string {
  return `Show all ${total}`;
}

export const SHOW_FEWER = 'Show fewer';

/** `See games (12)`. */
export function seeGamesLabel(count: number): string {
  return `See games (${count})`;
}

/** `See champs (6)`. */
export function seeChampsLabel(count: number): string {
  return `See champs (${count})`;
}

/** `7 more in Games`: the rest of a row's games, on the Games list filtered to that player. */
export function moreGamesLabel(count: number): string {
  return `${count} more in Games`;
}

/** Records under ARAM: the rating sections are Rift-only, so they say so instead of vanishing. */
export const RIFT_ONLY_NOTE =
  'Awards, roles and streaks count every map together, so they live on the Rift view.';

/** Champions on a window with no draft bans: one line instead of two empty cards. */
export const NO_DRAFT_BANS = 'No draft bans in this window.';

/** The empty window's one action (05-design 5.7). */
export const SEE_ALL_TIME = 'See all time';

/** Each Records section's one rules disclosure (design round 1). */
export const HOW_THESE_COUNT = 'How these count';

/** A record two or more people share: `+1 tied`. */
export function tiedLabel(others: number): string {
  return `+${others} tied`;
}

/** A museum row with more than one game: its latest. */
export function latestLabel(what: string): string {
  return `Latest: ${what}`;
}

/** The one row of `By role` in a group whose front page has the lanes (`StatsLinks.lanes`). */
export const LANES_ROW = 'Who is best in each lane';
export const LANES_ROW_LINE = 'A ladder for every lane, on the Lanes page.';

/** By role on Records shows this many per role (the lead's ruling, M14.17 design round 1). */
export const ROLE_TOP_SHOWN = 3;

/** `See all 12 at mid`: the rest of one role's list. */
export function seeAllRoleLabel(role: string, total: number): string {
  return `See all ${total} at ${role}`;
}

/* -------------------------------------------------------------------------------------------
 * The Stats tab in the hall (M24; docs/05-design.md 16.3): the plaque beside the cup on Records,
 * the three screens on Champions and 1v1. Records' and Champions' own sentences are in
 * `funCopy.ts`; what the tab shares, and 1v1's, are here.
 * ----------------------------------------------------------------------------------------- */

/** `3 of 14`: where the plaque, or the pair on the screens, stands in its list. [NEW COPY] */
export function stepCount(at: number, total: number): string {
  return `${at} of ${total}`;
}

/** `7 : 4` on the middle screen and in the series; the two names are read out around it. [NEW COPY] */
export function scoreSaid(left: number, right: number): string {
  return `${left} : ${right}`;
}

/**
 * `Mid against mid, 11 games.` under the score. [NEW COPY] `lane` as a panel says it, `said` as a
 * sentence does (`lib/tonight/saying.ts` has both; this file takes them as words so it imports nothing
 * of Tonight's).
 */
export function laneAgainstLine(lane: string, said: string, games: number): string {
  return `${lane} against ${said}, ${gamesLabel(games)}.`;
}

/** `On opposite sides, 11 games.`: a picked pair whose meetings were not all in one lane. [NEW COPY] */
export function oppositeSidesLine(games: number): string {
  return `On opposite sides, ${gamesLabel(games)}.`;
}

/** The step between two pairs, read out. [NEW COPY] */
export const PAIR_BEFORE = 'The pair before';
export const PAIR_NEXT = 'The next pair';

/** `22 Aug · 23 min, Hana won`: the last meeting, with one dot in the line. [NEW COPY] */
export function lastMeetingWon(when: string, winner: string): string {
  return `${when}, ${winner} won`;
}
