import type { RoleValue } from '@customs/db';
import { gamesLabel, winLossLabel } from '../board/copy';
import { formatMinutes } from '../games/duration';
import { DEFAULT_NIGHT_TIME_ZONE, DISPLAY_LOCALE, formatDayMonth, nightStart } from '../night';
import {
  AGAINST_THE_ODDS_PERCENT,
  MIN_AGAINST_THE_ODDS_WINS,
  MIN_DUO_GAMES,
  MIN_RECORD_GAMES,
  percentLabel,
} from './copy';

/**
 * Every word `/fun` says (M5.24). The page and its tests read these strings; a component
 * does not invent a second sentence for the same fact.
 */

/** The nav tab, the heading beside the window's name, the `<title>`. */
export const FUN_LABEL = 'Fun';

export const CS_HEADING = 'CS by role';
export const RECORDS_HEADING = 'One game';
export const HABITS_HEADING = 'The habit';
/** Opens the scoreboard of the counted custom a one-game record came from. */
export const THIS_GAME = 'This game';
/** Opens the list of counted customs behind a window total or a multi-kill museum row. */
export const SEE_GAMES = 'See games';

export const FIRST_BLOOD_TITLE = 'First Blood Museum';
export const FIRST_BLOOD_INTRO = 'Who drew first blood, on which champion, and which night.';
export const FIRST_BLOOD_EMPTY = 'No first blood recorded in this window.';
export const FIRST_BLOOD_MOST = 'Most first bloods';
export const FIRST_BLOOD_MOST_RULE = 'Games where the client recorded who drew first blood.';

export const FIRST_BLOOD_TAKEN_TITLE = 'First Blood Donated';
export const FIRST_BLOOD_TAKEN_INTRO =
  'Who gave up first blood, on which champion, and which night. Only games where the client recorded who died.';
export const FIRST_BLOOD_TAKEN_EMPTY =
  'No first-blood death recorded in this window. Older games only say who got the kill.';
export const FIRST_BLOOD_TAKEN_ONE = '1 first blood taken';
export const FIRST_BLOOD_TAKEN_MANY = 'first bloods taken';

export const PENTA_TITLE = 'Pentakill Museum';
export const PENTA_INTRO = 'Who got five.';
export const PENTA_EMPTY = 'No pentakill in this window.';
export const PENTA_ONE = '1 penta';
export const PENTA_MANY = 'pentas';

export const QUADRA_TITLE = 'Quadrakill Museum';
export const QUADRA_INTRO = 'Who got four.';
export const QUADRA_EMPTY = 'No quadrakill in this window.';
export const QUADRA_ONE = '1 quadra';
export const QUADRA_MANY = 'quadras';

export const TRIPLE_TITLE = 'Triple Museum';
export const TRIPLE_INTRO = 'Who got three.';
export const TRIPLE_EMPTY = 'No triple in this window.';
export const TRIPLE_ONE = '1 triple';
export const TRIPLE_MANY = 'triples';

export const DOUBLE_TITLE = 'Double Museum';
export const DOUBLE_INTRO = 'Who got two.';
export const DOUBLE_EMPTY = 'No double in this window.';
export const DOUBLE_ONE = '1 double';
export const DOUBLE_MANY = 'doubles';

export const TURRET_TITLE = 'First Turret';
export const TURRET_INTRO = 'Who took the first tower.';
export const TURRET_EMPTY = 'No first tower recorded in this window.';
export const TURRET_ONE = '1 first turret';
export const TURRET_MANY = 'first turrets';

export const DEATH_HALL_TITLE = 'Death Hall of Fame';
export const SHORTEST_LIFE = 'Shortest life';
export const SHORTEST_LIFE_RULE = 'The shortest life in one game, counting only games they died in.';
export const MOST_DEATHS_WINDOW = 'Most deaths';
export const MOST_DEATHS_WINDOW_RULE = 'Deaths summed over counted games in the window.';
export const DEATHLESS_STREAK = 'Longest deathless streak';
export const DEATHLESS_STREAK_RULE = 'Consecutive counted games with zero deaths.';
export const DEATHLESS_GAMES = 'Most games without dying';
export const DEATHLESS_GAMES_RULE = 'Counted games with zero deaths.';

export const THIEF_TITLE = 'Objective Thief';
export const MOST_STEALS = 'Most steals';
export const MOST_STEALS_RULE = 'Objectives stolen in one counted game.';
export const MOST_STEALS_WINDOW = 'Career thief';
export const MOST_STEALS_WINDOW_RULE = 'Objectives stolen, summed over the window.';
export const MOST_DRAGONS = 'Most dragons';
export const MOST_DRAGONS_RULE = 'Dragon kills in one counted game.';
export const MOST_BARONS = 'Most barons';
export const MOST_BARONS_RULE = 'Baron kills in one counted game.';
export const THIEF_EMPTY = 'Nobody stole an objective in this window.';

export const FEAR_BAN_TITLE = 'Fear Ban';
export const FEAR_BAN_INTRO =
  "How often the other side banned someone's champion while they were in the lobby.";
export const FEAR_BAN_EMPTY = 'No draft bans in this window. Blind customs do not ban.';
export const FEAR_BAN_RULE = `Their most-played champion, banned by the other side, in at least ${MIN_RECORD_GAMES} counted games.`;

export const MOST_BANNED_TITLE = 'Most banned';
export const MOST_BANNED_INTRO = 'Champions the lobby banned, regardless of who was playing them.';
export const MOST_BANNED_EMPTY = 'No draft bans in this window. Blind customs do not ban.';
export const MOST_BANNED_RULE = 'Each ban in a counted game, once.';

export const MOST_PICKED_TITLE = 'Most picked';
export const MOST_PICKED_INTRO = 'Champions taken in counted games, regardless of who locked them.';
export const MOST_PICKED_EMPTY = 'No champion id in this window.';
export const MOST_PICKED_RULE = 'Each seat in a counted game, once.';

export function fearBanLine(
  name: string,
  champion: string,
  rate: number,
  banned: number,
  available: number,
): string {
  return `${name}'s ${champion} has been banned in ${rate}% of games where they were available (${banned} of ${available}).`;
}

export function noCsAtRole(role: RoleValue): string {
  return `Nobody has a counted game on ${role} yet.`;
}

export const CS_HIGH_LABEL = 'Highest CS';
export const CS_LOW_LABEL = 'Lowest CS';

export function csValue(cs: number, perMin: number): string {
  return `${cs} CS · ${perMin.toFixed(1)}/min`;
}

export const MOST_KILLS = 'Most kills';
export const MOST_KILLS_RULE = 'One counted game.';
export const LONGEST_SPREE = 'Longest killing spree';
export const LONGEST_SPREE_RULE = 'Biggest killing spree in one game. Three or more.';
export const MOST_DEATHS = 'Most deaths';
export const MOST_DEATHS_RULE = 'One counted game.';
export const MOST_ASSISTS = 'Most assists';
export const MOST_ASSISTS_RULE = 'One counted game.';
export const CLEAN_KDA = 'Cleanest night';
export const CLEAN_KDA_RULE = 'At least 8 takedowns in one counted game.';
export const ZERO_X = 'The 0/X club';
export const ZERO_X_RULE = 'Zero kills and at least 8 deaths in one counted game.';
export const MOST_DAMAGE = 'Most damage';
export const MOST_DAMAGE_RULE = 'Damage to champions, one counted game.';
export const PAPER = 'Paper champion';
export const PAPER_RULE = 'Lowest damage in a game of 25 minutes or more, not on support.';
export const WON_UGLY = 'Won ugly';
export const WON_UGLY_RULE = 'A win with the worst KDA in the window.';
export const LOST_PRETTY = 'Lost pretty';
export const LOST_PRETTY_RULE = 'A loss with at least 6 takedowns and the best KDA.';
export const RICH_WRONG = 'Rich and wrong';
export const RICH_WRONG_RULE = 'Most gold in a defeat.';
export const LOST_JUNGLE = 'The lost jungle';
export const LOST_JUNGLE_RULE = 'Lowest jungle CS in a game of 25 minutes or more.';
export const GREEDY_SUP = 'Support who farmed';
export const GREEDY_SUP_RULE = 'Highest support CS in one counted game.';
export const FOUNTAIN = 'Fountain resident';
export const FOUNTAIN_RULE = 'Twenty minutes or more, under 30 CS, under 4 takedowns.';
export const GHOST = 'The ghost';
export const GHOST_RULE = 'Lowest kill participation in a lobby with at least 8 team kills.';
export const GLUE = 'Always in the play';
export const GLUE_RULE = 'Highest kill participation in a lobby with at least 5 team kills.';
export const LONGEST = 'Longest custom';
export const LONGEST_RULE = 'The counted game that refused to end.';
export const SHORTEST = 'Shortest scored game';
export const SHORTEST_RULE = 'The shortest counted game in the window.';
export const NEVER_MISSES = 'Never misses';
export const NEVER_MISSES_RULE = 'Most counted games in the window.';
export const POOLS_HEADING = 'Who they lock';
export const OTP_TITLE = 'One-trick';
export const OTP_INTRO = 'Highest share of counted games on one champion.';
export const OTP_RULE = `Most-played champion as a share of ${MIN_RECORD_GAMES} or more counted games.`;
export const VARIETY_TITLE = 'Always a new champ';
export const VARIETY_INTRO = 'Most distinct champions locked in counted games.';
export const VARIETY_RULE = `Distinct champions across ${MIN_RECORD_GAMES} or more counted games.`;
export const POOL_EMPTY = `Nobody has ${MIN_RECORD_GAMES} counted games with a champion in this window.`;
/** Opens one person's champion × games list. */
export const SEE_CHAMPS = 'See champs';
export const FATES_HEADING = 'Luck';
export const LUCKY_TRASH = 'Lucky trash';
export const LUCKY_TRASH_RULE = 'Lowest KDA on the winning side of a counted custom. Ranked by how often.';
export const ROBBED = 'Most robbed';
export const ROBBED_RULE = 'Highest KDA on the losing side of a counted custom. Ranked by how often.';

export const NOBODY_THIS = 'Nobody qualifies.';

/* ---------------------------------------------------------------------------
 * Friends and enemies (M8.1): nemesis and best duo.
 *
 * Both minimums are {@link MIN_DUO_GAMES} — the one `duoRecords` already applies. There is no
 * second floor on this page and there must not be one: a reader who meets the two lists meets
 * one rule twice, not two rules.
 *
 * The lines below are declared above {@link FUN_ROAST} because that table keys on them.
 * ------------------------------------------------------------------------- */

export const RIVALS_HEADING = 'Friends and enemies';

export const NEMESIS_TITLE = 'Nemesis';
export const NEMESIS_INTRO = 'The person who has beaten them most, and how often the two have met.';
/**
 * **A nemesis is one-way.** Yuki's is Lena; Lena's is somebody else. The rule says so out loud
 * because the row does not: a reader who takes the list for a table of pairs will look for the
 * mirror row and not find it.
 */
export const NEMESIS_RULE = `Losses to one person, over at least ${MIN_DUO_GAMES} counted games on opposite sides. A nemesis is one-way.`;
/** The twin of {@link NO_DUOS}, the same noun at the same bar, for the other side of the card. */
export const NO_NEMESIS = `No pair has ${MIN_DUO_GAMES} games against each other yet.` as const;

export const BEST_DUO_TITLE = 'Best duo';
export const BEST_DUO_INTRO = 'The best record on the same side — the pairs Partners already draws.';
export const BEST_DUO_RULE = `Wins on the same side, over at least ${MIN_DUO_GAMES} games together.`;

/**
 * `7 of 9` — a count and the denominator it was won over.
 *
 * **The count alone would be an attendance award**: in a group of ten who play the same ten,
 * whoever turns up most is everybody's nemesis by raw losses. The denominator is the honest half
 * of the sentence and a reader can see a rivalry from a rota with it.
 */
export function ofGamesLine(count: number, games: number): string {
  return `${count} of ${games}`;
}

/** `Lost 7 of 9 to Lena.` */
export function nemesisLine(name: string, losses: number, games: number): string {
  return `Lost ${ofGamesLine(losses, games)} to ${name}.`;
}

/** `8W 2L · 80%` — the partners line, from the two helpers `/stats` already prints it with. */
export function duoRecordLine(wins: number, losses: number, winRate: number): string {
  return `${winLossLabel(wins, losses)} · ${percentLabel(winRate)}`;
}

/* ---------------------------------------------------------------------------
 * Won against the odds (M8.2).
 *
 * Product's words, and the section's whole vocabulary. It sits above {@link FUN_ROAST} rather
 * than at the end of the file because the roast map reads {@link ODDS_TITLE} as a key, and a
 * `const` declared under the map it keys is a temporal-dead-zone crash at import.
 *
 * **No "upset", no "miracle" and no exclamation mark** (product): the bot said one thing, the
 * night said another, and the section reports that in the flattest sentence it can.
 * ------------------------------------------------------------------------- */

export const ODDS_TITLE = 'Won against the odds';

/**
 * What the number is and, in the same breath, where it came from — because the one thing a
 * reader will not believe is that the percentage was not picked afterwards to fit the result.
 */
export const ODDS_INTRO =
  'The chance the balancer posted for their side before the game, and they won anyway.';

/** `Counted customs won when their own side was given under 45%, over at least 2 of them.` */
export const ODDS_RULE = `Counted customs won when their own side was given under ${AGAINST_THE_ODDS_PERCENT}%, over at least ${MIN_AGAINST_THE_ODDS_WINS} of them.`;

/**
 * The thin-section sentence, and it is the honest one rather than a shrug: almost every custom
 * in the history was backfilled out of somebody's match history, which carries a result and no
 * lobby, so there is no posted chance to have beaten. This section fills in from the nights the
 * bot actually made the teams and says so.
 */
export const ODDS_EMPTY =
  `No counted custom in this window was won from under ${AGAINST_THE_ODDS_PERCENT}%. Backfilled games have no posted chance, so only nights the bot made the teams can be here.` as const;

/**
 * The other thin case, and it is not the same one: somebody **did** beat the odds — the record
 * under the list names them — but nobody has done it twice, which is what the list asks for.
 * Printing {@link ODDS_EMPTY} here would contradict the block directly under it.
 */
export const ODDS_NONE_TWICE =
  `Nobody has done it ${MIN_AGAINST_THE_ODDS_WINS} times in this window yet.` as const;

/** The one-game record under the list. */
export const ODDS_RECORD_TITLE = 'The longest odds';
export const ODDS_RECORD_RULE = 'The least likely win in the window, and the five who did it.';

/** `Blue won at 31%.` — the posted number, the side, nothing else (product). */
export function oddsRecordLine(side: string, percent: number): string {
  return `${side} won at ${percent}%.`;
}

/** `31% · Won · Tuesday` — one row under `See games`. */
export function oddsWinLine(percent: number, result: string, weekday: string): string {
  return `${percent}% · ${result} · ${weekday}`;
}

/** `3 wins` — how many times one person did it, on their row. */
export function oddsWinsLine(wins: number): string {
  return wins === 1 ? '1 win' : `${wins} wins`;
}

/**
 * Egyptian 3ameya roast under each English `/fun` title. Not فصحى and not a
 * translation — the line a friend would shout after the custom. The English
 * heading stays so a test and a pasted link still name the same fact.
 * Missing keys print nothing.
 */
export const FUN_ROAST: Readonly<Record<string, string>> = {
  [FIRST_BLOOD_TITLE]: 'مين فتحها',
  [FIRST_BLOOD_TAKEN_TITLE]: 'اتفتح عليه أول واحد',
  [PENTA_TITLE]: 'كنسهم كنس',
  [QUADRA_TITLE]: 'لسه واحد ويبقا بنتا',
  [TRIPLE_TITLE]: 'التريبل يا معلم',
  [DOUBLE_TITLE]: 'دبل وخلاص',
  [TURRET_TITLE]: 'خد أول تاور',
  [DEATH_HALL_TITLE]: 'اللي بيموتوا أكتر',
  [THIEF_TITLE]: 'الحرامي',
  [FEAR_BAN_TITLE]: 'خايفين منه',
  [MOST_BANNED_TITLE]: 'البطل اللي بيتبن',
  [MOST_PICKED_TITLE]: 'اللي بيتلعب أوفر',
  [CS_HEADING]: 'مين فارم ومين جعان',
  [RECORDS_HEADING]: 'في جيم واحد',
  [HABITS_HEADING]: 'كده طول عمرهم',
  [MOST_KILLS]: 'صاحب الكيلات',
  [MOST_ASSISTS]: 'مع كل كيل',
  [LONGEST_SPREE]: 'فضل يقتل وموقفش',
  [CLEAN_KDA]: 'جيم نضيف',
  [ZERO_X]: 'صفر كيل وميت',
  [MOST_DAMAGE]: 'صاحب الدامج',
  [PAPER]: 'مبيضربش',
  [WON_UGLY]: 'كسب وهو زبالة',
  [LOST_PRETTY]: 'لعب حلو وخسر',
  [RICH_WRONG]: 'فلوس وخسر',
  [LOST_JUNGLE]: 'الجانجل نام',
  [GREEDY_SUP]: 'سبورت بيفرم',
  [FOUNTAIN]: 'قعد في البيس',
  [GHOST]: 'كان فين؟',
  [GLUE]: 'في كل فايت',
  [LONGEST]: 'جيم ما بيخلصش',
  [SHORTEST]: 'خلصت بدري',
  [NEVER_MISSES]: 'عمره ما غاب',
  [POOLS_HEADING]: 'معرق ولا كرييتيف',
  [OTP_TITLE]: 'اكتر واحد معرق',
  [VARIETY_TITLE]: 'لعيب بيلعب بشامبيونات مختلفة',
  [FATES_HEADING]: 'محظوظ ومظلوم',
  [LUCKY_TRASH]: 'المحظوظ طرش',
  [ROBBED]: 'المظلوم بزيادة',
  [ODDS_TITLE]: 'كسبوا وهما خسرانين',
  [MOST_DEATHS]: 'أكتر واحد بيموت',
  [SHORTEST_LIFE]: 'نزل ومات',
  [DEATHLESS_STREAK]: 'ما بيموتش',
  [DEATHLESS_GAMES]: 'جيمات من غير موتة',
  [MOST_STEALS]: 'سرقها من تحت إيدهم',
  [MOST_STEALS_WINDOW]: 'بيسرق طول الوقت',
  [MOST_DRAGONS]: 'بياكل الدراجون',
  [MOST_BARONS]: 'بياكل البارون',
  [CS_HIGH_LABEL]: 'مكينه فارم',
  [CS_LOW_LABEL]: 'جعان',
  [RIVALS_HEADING]: 'صحابه وخصومه',
  [NEMESIS_TITLE]: 'اللي دايما بيكسبه',
  [BEST_DUO_TITLE]: 'التنائي اللي مبيخسرش',
};

export function funRoast(title: string): string | null {
  return FUN_ROAST[title] ?? null;
}

export function kdaLine(kills: number, deaths: number, assists: number): string {
  return `${kills}/${deaths}/${assists}`;
}

export function kdaRatioLine(ratio: number, kills: number, deaths: number, assists: number): string {
  return `${ratio.toFixed(2)} KDA · ${kills}/${deaths}/${assists}`;
}

export function damageLine(damage: number): string {
  return `${Math.round(damage).toLocaleString(DISPLAY_LOCALE)} damage`;
}

export function goldLine(gold: number): string {
  return `${Math.round(gold).toLocaleString(DISPLAY_LOCALE)} gold`;
}

export function csCountLine(cs: number): string {
  return `${cs} CS`;
}

export function kpLine(percent: number): string {
  return `${percent}% KP`;
}

export function spreeLine(n: number): string {
  return n === 1 ? '1 kill streak' : `${n} kill streak`;
}

/** A life span (`Shortest life`), `3:20`: seconds matter there. A game's length is `formatMinutes`. */
export function minutesLine(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

export function gamesCountLine(games: number): string {
  return games === 1 ? '1 custom' : `${games} customs`;
}

export function comfortLine(gamesOnChamp: number, games: number): string {
  return `${Math.round((gamesOnChamp / games) * 100)}% of ${games} games`;
}

export function otpLine(champion: string, gamesOnChamp: number, games: number): string {
  return `${champion} · ${comfortLine(gamesOnChamp, games)}`;
}

export function varietyLine(unique: number, games: number): string {
  const champs = unique === 1 ? '1 champion' : `${unique} champions`;
  const nights = games === 1 ? '1 game' : `${games} games`;
  return `${champs} · ${nights}`;
}

export function champTimesLine(count: number): string {
  return `× ${count}`;
}

export function timesLine(count: number): string {
  return count === 1 ? '1 time' : `${count} times`;
}

/**
 * `22 Aug · 23 min`: the night a record was set and how long the game ran (M14.17: a game's length
 * is minutes, never a clock time; the date is the server's one formatter in the group's zone, by
 * the night, never the reader's locale).
 */
export function matchDetail(
  startedAt: string,
  durationS: number,
  timeZone: string = DEFAULT_NIGHT_TIME_ZONE,
): string {
  const started = new Date(startedAt);
  return `${formatDayMonth(nightStart(started, timeZone), timeZone)} · ${formatMinutes(durationS)}`;
}

/* ---------------------------------------------------------------------------
 * Records and Champions in the hall (M24; docs/05-design.md 16.3): the plaque beside the cup, and
 * the middle screen between the most picked and the most banned. Every string below is [NEW COPY].
 * ------------------------------------------------------------------------- */

/**
 * The plaque sets a record's number huge and its unit small beside it. Keyed by the words the value
 * labels above end in, so `7 kill streak` reads `7` over `kills in a row`, and `0/12/3 · still a win`
 * reads `0/12/3` over `and still won`. A unit that is not here is set as the label has it (`damage`,
 * `gold`, `CS`, `min`, `customs`).
 */
export const PLAQUE_UNITS: Readonly<Record<string, string>> = {
  'kill streak': 'kills in a row',
  KP: 'of the team’s kills',
  'still a win': 'and still won',
  'still a loss': 'and still lost',
};

/** The plaque's two buttons, read out. */
export const RECORD_BEFORE = 'The record before';
export const RECORD_NEXT = 'The next record';

/** Games in the window, and still no record with a holder. */
export const NO_RECORDS_YET = 'No records yet.';

/** `They ban your Zac.`, when the viewer has a Fear Ban row. */
export function fearBanYours(champion: string): string {
  return `They ban your ${champion}.`;
}

/** `The other side banned it in 4 of your 10 games.` */
export function fearBanYoursLine(banned: number, games: number): string {
  return `The other side banned it in ${banned} of your ${gamesLabel(games)}.`;
}

/** `They ban Hana’s Zac.`: the top Fear Ban row, for everyone else. */
export function fearBanTheirs(name: string, champion: string): string {
  return `They ban ${name}’s ${champion}.`;
}

/** `The other side banned it in 4 of their 10 games.` */
export function fearBanTheirsLine(banned: number, games: number): string {
  return `The other side banned it in ${banned} of their ${gamesLabel(games)}.`;
}

/** `Zac gets banned.`: the same row, when the name is too long for the screen's big type. */
export function fearBanPlain(champion: string): string {
  return `${champion} gets banned.`;
}

/** `The other side banned Hana’s Zac in 4 of their 10 games.`, under {@link fearBanPlain}. */
export function fearBanNamedLine(name: string, champion: string, banned: number, games: number): string {
  return `The other side banned ${name}’s ${champion} in ${banned} of their ${gamesLabel(games)}.`;
}

/** `You play Zed most.`, when the viewer is in `Who they lock` and one champion leads. */
export function mostPlayedYours(champion: string): string {
  return `You play ${champion} most.`;
}

/** `In 6 of your 10 games.` */
export function mostPlayedYoursLine(count: number, games: number): string {
  return `In ${count} of your ${gamesLabel(games)}.`;
}

/**
 * `Shen, picked 12 times in 40 games.`: a window with no Fear Ban row and nothing about the viewer.
 * Times, not games: in a mirror match one champion is picked twice.
 */
export function topPickLine(champion: string, count: number, games: number): string {
  return `${champion}, picked ${timesLine(count)} in ${gamesLabel(games)}.`;
}

/** What the two wings hold, small under the sentence. */
export const WINGS_PICKED_BANNED = 'Most picked on the left, most banned on the right.';
export const WINGS_PICKED_ONLY = 'Most picked on the left.';
