import type { RoleValue } from '@customs/db';
import { isInWindow, type WindowKind, windowRange } from '@/lib/night';
import { assembleFunFacts } from '@/lib/stats/funView';
import { playerFacts, type RawBan, type RawGameFacts } from '@/lib/stats/rawFacts';
import type { StatsGame } from '@/lib/stats/types';
import { statsView } from '@/lib/stats/view';
import { puuidOf, rosterFor, type Seat, statsGame } from '@/lib/testing/statsFixtures';
import { versusView } from '@/lib/versus/view';

/**
 * Sample games for the Stats tab's dev previews (`/kit/stats`, `/kit/versus`), built with the test
 * fixtures' own builder (`lib/testing/statsFixtures.ts`) and folded by the real views, so the previews
 * draw what the pages draw. Nothing here is read by a real page.
 *
 * Forty Rift games of twelve friends, September to December 2026: two mains a lane who keep meeting,
 * and two who fill in. Draft bans, first bloods, multi-kills and posted odds are in, so every section
 * has rows. The same seed every time: a screenshot is the same picture twice.
 */

const TZ = 'Africa/Cairo';
/** The kit's "now": a Wednesday, so `Last week` is 13 to 19 December and `This week` has no game yet. */
const NOW = new Date('2026-12-23T18:00:00Z');
const LANES: readonly RoleValue[] = ['top', 'jungle', 'mid', 'adc', 'support'];

interface Person {
  /** 05-design.md 6.14's long test names. */
  name: string;
  /** Champion ids, most played first. */
  champs: readonly number[];
}

const PEOPLE: Readonly<Record<string, Person>> = {
  hana: { name: 'H4RDC0R33', champs: [98, 86, 266] },
  omar: { name: '1sec Reloading', champs: [6, 82, 83] },
  iris: { name: 'Jinxed Lad Who Wanders', champs: [64, 154, 11] },
  rami: { name: 'MANOOOOOOOO', champs: [121, 5, 154] },
  karim: { name: 'knifiy', champs: [103, 105, 99] },
  mira: { name: 'PRT Khokha', champs: [90, 61, 99] },
  noor: { name: 'Ramzyinhović', champs: [202, 22, 51] },
  lena: { name: 'TheSHADOWREAPER', champs: [222, 22, 202] },
  theo: { name: 'SYNDROMEAXESXXXX', champs: [89, 412, 25] },
  yuki: { name: 'XETA', champs: [412, 25, 99] },
  sara: { name: 'Used2BeATahmMain', champs: [61, 103, 6] },
  deniz: { name: 'Chaos', champs: [86, 266, 6] },
};

/** The two mains of each lane, top to support. */
const MAINS: readonly (readonly [string, string])[] = [
  ['hana', 'omar'],
  ['iris', 'rami'],
  ['karim', 'mira'],
  ['noor', 'lena'],
  ['theo', 'yuki'],
];

/** Champions the lobby bans when nobody's main is in the way. */
const BAN_POOL: readonly number[] = [157, 238, 53, 84, 55, 122, 17];

/** A small seeded generator: the same forty games on every load. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

function sampleGames(): StatsGame[] {
  const next = seeded(20_261_225);
  const games: StatsGame[] = [];
  for (let g = 0; g < 40; g += 1) {
    // The last six are one week in December; the rest are spread from September.
    const at =
      g >= 34
        ? new Date(Date.UTC(2026, 11, 13 + (g - 34), 19 + (g % 2), 0))
        : new Date(Date.UTC(2026, 8, 2 + Math.floor(g * 2.9), 19 + (g % 3), 0));
    const lanes = MAINS.map(([one, two], lane): [string, string] => {
      // Two regulars sit out now and then, and the two who fill take their lane.
      if (lane === 2 && g % 4 === 1) return [one, 'sara'];
      if (lane === 0 && g % 6 === 2) return ['deniz', two];
      return [one, two];
    });
    const sides = lanes.map(([one, two], lane) => ((g + lane) % 2 === 0 ? [one, two] : [two, one]));
    const blue = sides.map(([key]) => key as string);
    const red = sides.map(([, key]) => key as string);

    // Each side bans five: the other side's mains half the time, the pool's regulars otherwise.
    const bans: RawBan[] = [];
    const banned = new Set<number>();
    for (const [teamId, foes] of [
      [100, red],
      [200, blue],
    ] as const) {
      foes.forEach((key, lane) => {
        const main = PEOPLE[key]?.champs[0] ?? 0;
        const pool = BAN_POOL[(g + lane + (teamId === 100 ? 0 : 3)) % BAN_POOL.length] ?? 0;
        const championId = next() < 0.48 && !banned.has(main) ? main : pool;
        if (banned.has(championId)) return;
        banned.add(championId);
        bans.push({ championId, teamId });
      });
    }

    const taken = new Set<number>();
    const pick = (key: string): number => {
      const champs = PEOPLE[key]?.champs ?? [];
      const roll = next();
      const order = roll < 0.62 ? [0, 1, 2] : roll < 0.87 ? [1, 0, 2] : [2, 0, 1];
      const open = order.map((index) => champs[index] ?? 0).find((id) => !banned.has(id) && !taken.has(id));
      const championId = open ?? champs[0] ?? 0;
      taken.add(championId);
      return championId;
    };

    const blueWins = next() < 0.54;
    const durationS = g === 17 ? 52 * 60 + 12 : g === 28 ? 17 * 60 + 5 : Math.round(1_320 + next() * 1_440);
    const firstBlood = Math.floor(next() * 10);
    const firstDeath = (firstBlood + 5 + Math.floor(next() * 5)) % 10;
    const byPuuid: RawGameFacts['byPuuid'] = {};
    const seat = (key: string, lane: number, side: 0 | 1): Seat => {
      const won = (side === 0) === blueWins;
      const carry = lane === 2 || lane === 3 ? 1.5 : lane === 4 ? 0.35 : 1;
      const kills = Math.round(next() * 9 * carry + (won ? 2 : 0));
      const deaths = Math.round(1 + next() * 7 + (won ? 0 : 2));
      const assists = Math.round(next() * (lane === 4 ? 22 : 11) + (won ? 3 : 0));
      const index = side * 5 + lane;
      byPuuid[puuidOf(key)] = playerFacts({
        firstBloodKill: index === firstBlood,
        firstBloodDeath: index === firstDeath,
        firstTowerKill: index === (g * 3) % 10,
        largestKillingSpree: Math.min(kills, Math.round(next() * 6 + (won ? 2 : 0))),
        doubleKills: kills >= 6 && next() < 0.5 ? 1 : 0,
        tripleKills: kills >= 9 && next() < 0.35 ? 1 : 0,
        quadraKills: kills >= 12 && next() < 0.3 ? 1 : 0,
        pentaKills: kills >= 14 && next() < 0.25 ? 1 : 0,
        objectivesStolen: lane === 1 && next() < 0.12 ? 1 : 0,
        dragonKills: lane === 1 ? Math.round(next() * 3) : 0,
        baronKills: lane === 1 && won && next() < 0.4 ? 1 : 0,
        longestLivedS: Math.round(180 + next() * 900),
      });
      return {
        key,
        role: LANES[lane] ?? null,
        championId: pick(key),
        kills,
        deaths,
        assists,
        gold: Math.round((7_000 + next() * 7_500) * (lane === 4 ? 0.7 : 1) * (durationS / 1_800)),
        damageToChamps: Math.round((6_000 + next() * 26_000) * carry * (durationS / 1_800)),
        cs:
          lane === 4 ? Math.round(12 + next() * 40) : Math.round((110 + next() * 130) * (durationS / 1_800)),
        visionScore: Math.round(15 + next() * 50),
        damageSelfMitigated: Math.round(6_000 + next() * 30_000),
        damageToObjectives: Math.round(1_000 + next() * 12_000),
      };
    };
    games.push(
      statsGame({
        id: `kit-game-${g + 1}`,
        at: at.toISOString(),
        lcuGameId: `kit-${g + 1}`,
        durationS,
        winner: blueWins ? 100 : 200,
        blue: blue.map((key, lane) => seat(key, lane, 0)),
        red: red.map((key, lane) => seat(key, lane, 1)),
        gameMode: 'CLASSIC',
        rawFacts: { byPuuid, bans },
        // The bot made the teams on most nights: its posted chance for Blue.
        blueWinProb: g % 5 === 4 ? null : Math.round((0.38 + next() * 0.24) * 100) / 100,
      }),
    );
  }
  return games;
}

const GAMES = sampleGames();
const PLAYERS = rosterFor(GAMES).map((player) => {
  const key = player.playerId.replace(/^p-/, '');
  const lane = MAINS.findIndex((pair) => pair.includes(key));
  return { ...player, name: PEOPLE[key]?.name ?? player.name, mainRole: LANES[lane] ?? null };
});

/** A sample friend's puuid, for `?viewer=hana` and `?a=hana&b=omar`; anything else is nobody. */
export function kitPuuid(key: string | undefined): string | null {
  return key !== undefined && key in PEOPLE ? puuidOf(key) : null;
}

/** The three segments' views over the sample, for one window, as the loaders would hand them over. */
export function kitStats(window: WindowKind, mode: 'sr' | 'aram' = 'sr') {
  const range = windowRange(window, NOW, TZ);
  // ARAM in the kit is the empty map: nobody in the sample played one.
  const games = mode === 'aram' ? [] : GAMES.filter((game) => isInWindow(new Date(game.startedAt), range));
  const input = { window, games, players: PLAYERS, range, capped: false, cap: 2_000, timeZone: TZ };
  return {
    stats: statsView(input),
    fun: assembleFunFacts(input, mode),
    versus: (left: string | null, right: string | null) =>
      versusView({
        ...input,
        ...(left === null ? {} : { leftPuuid: left }),
        ...(right === null ? {} : { rightPuuid: right }),
      }),
  };
}
