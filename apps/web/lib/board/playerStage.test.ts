import type { Route } from 'next';
import { describe, expect, it } from 'vitest';
import {
  emptyPlayerStats,
  workedPlayer,
  workedPlayerStats,
  workedRecentGame,
} from '../testing/boardFixtures';
import { workedPuuid } from '../testing/workedExample';
import type { YouVersusRow } from '../versus/you';
import { ordinal, type PlayerStageInput, playerStage, STAGE_GAMES } from './playerStage';
import type { PlayerBoardView } from './types';

/**
 * What the monitor on a desk says (docs/05-design.md 16, M24): the sentence, its line, and the page's
 * own numbers in short. Every string here is on the first screen of the You tab or of a player's page.
 */

const stage = (player: PlayerBoardView, rest: Partial<PlayerStageInput> = {}) =>
  playerStage({
    player,
    you: false,
    gameHref: (gameId) => `/g/customs/games/${gameId}` as Route,
    timeZone: 'Africa/Cairo',
    ...rest,
  });

const versus = (name: string, wins: number, losses: number): YouVersusRow => ({
  them: { puuid: workedPuuid(name), name },
  together: { wins, losses },
  against: { wins: 0, losses: 0 },
  lanes: [],
  games: wins + losses,
});

const week = (overrides: Partial<PlayerBoardView> = {}) =>
  workedPlayer('Hana', {
    window: 'this-week',
    track: 'week',
    points: 86,
    games: 7,
    wins: 5,
    losses: 2,
    settling: false,
    rank: null,
    reference: 0,
    history: [0, 19, 3, 86],
    ...overrides,
  });

describe('ordinal', () => {
  it('ends in st, nd, rd and th, and the teens are all th', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '10th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
    ]);
  });
});

describe('the sentence and its line', () => {
  it("is the player's name on anybody else's page, with the window, the Rating and the record", () => {
    const player = workedPlayer();
    const said = stage(player);
    expect(said.say).toBe('Hana');
    expect(said.named).toBe(true);
    expect(said.line).toBe(`All time, Rating ${player.rating}. 19W 18L.`);
  });

  it('is about the viewer on their own page: the place, then their name in the line', () => {
    const player = workedPlayer();
    const said = stage(player, { you: true });
    expect(said.say).toBe('You’re 4th.');
    expect(said.named).toBe(false);
    expect(said.line).toBe(`Hana. All time, Rating ${player.rating}. 19W 18L.`);
  });

  it("adds tonight's change where the page has one, signed, with a real minus", () => {
    const player = workedPlayer();
    expect(stage(player, { you: true, tonightDelta: 38 }).line).toBe(
      `Hana. All time, Rating ${player.rating}. 19W 18L. Tonight +38.`,
    );
    expect(stage(player, { you: true, tonightDelta: -12 }).line).toMatch(/Tonight −12\.$/);
    expect(stage(player, { you: true, tonightDelta: 0 }).line).toMatch(/Tonight ±0\.$/);
  });

  it('says `Since <day>` for All time once the group has reset its ratings', () => {
    expect(stage(workedPlayer('Hana', { resetDay: '5 Nov' })).line).toMatch(/^Since 5 Nov, Rating \d+\./);
  });

  it('a place only after 10 rated games: `Still settling.` with the games so far', () => {
    const player = workedPlayer('Hana', {
      games: 4,
      wins: 3,
      losses: 1,
      ratedGames: 4,
      settling: true,
      rank: null,
    });
    const mine = stage(player, { you: true });
    expect(mine.say).toBe('Still settling.');
    expect(mine.line).toBe(`Hana. Rating ${player.rating}, 4 of 10 games before a place. 3W 1L.`);
    const theirs = stage(player);
    expect(theirs.say).toBe('Hana');
    expect(theirs.line).toBe(`Rating ${player.rating}, 4 of 10 games before a place. 3W 1L.`);
    expect(`${mine.say} ${mine.line} ${theirs.line}`).not.toMatch(/\d(st|nd|rd|th)\b/);
  });

  it('no game yet: no `0W 0L`, and nothing the sheet says in its own words', () => {
    const player = workedPlayer('Hana', {
      rating: 1200,
      games: 0,
      wins: 0,
      losses: 0,
      ratedGames: 0,
      settling: true,
      rank: null,
      history: [],
      recent: [],
    });
    const said = stage(player, { you: true });
    expect(said.say).toBe('Still settling.');
    expect(said.line).toBe('Hana. Rating 1200, 0 of 10 games before a place.');
    expect(said.chart).toBeNull();
    expect(said.games).toEqual([]);
  });

  it("a week on somebody's page: the points, the week's record, the all-time Rating", () => {
    const player = week();
    expect(stage(player).line).toBe(`This week +86. 5W 2L. Rating ${player.rating}.`);
    expect(stage(week({ window: 'last-week', points: -12 })).line).toMatch(/^Last week −12\. 5W 2L\./);
    expect(stage(week({ points: 0 })).line).toMatch(/^This week ±0\./);
  });

  it('a week on your own page: the points are the sentence', () => {
    const player = week();
    const said = stage(player, { you: true });
    expect(said.say).toBe('You’re +86 this week.');
    expect(said.line).toBe(`Hana. This week, 5W 2L. Rating ${player.rating}.`);
    expect(stage(week({ window: 'last-week', points: -12 }), { you: true }).say).toBe(
      'You were −12 last week.',
    );
  });

  it("an empty week says so once: in the sentence on your page, in the line on anybody else's", () => {
    const empty = week({ points: 0, games: 0, wins: 0, losses: 0, history: [], recent: [] });
    const mine = stage(empty, { you: true });
    expect(mine.say).toBe('No games this week yet.');
    expect(mine.line).toBe(`Hana. Rating ${empty.rating}.`);
    const theirs = stage(empty);
    expect(theirs.say).toBe('Hana');
    expect(theirs.line).toBe(`No games this week yet. Rating ${empty.rating}.`);
    expect(`${mine.line} ${theirs.line}`).not.toContain('±0');
  });

  it('a player the database has no name for is `Someone`', () => {
    expect(stage(workedPlayer('Hana', { name: null })).say).toBe('Someone');
  });
});

describe('the Rating line', () => {
  it("carries the page's own series, and the sentence the sheet prints over its chart", () => {
    const player = workedPlayer();
    expect(stage(player).chart).toEqual({
      history: player.history,
      reference: player.reference,
      window: 'all-time',
      caption: 'Started at 1200, 37 rated games since.',
    });
  });

  it('on a week is week points, and says so', () => {
    expect(stage(week()).chart?.caption).toBe('Points this week');
    expect(stage(week({ window: 'last-week' })).chart?.caption).toBe('Points last week');
  });
});

describe('the two sides', () => {
  it('are left out where the page loaded no records, or none in the window', () => {
    expect(stage(workedPlayer()).halves).toBeNull();
    expect(stage(workedPlayer(), { stats: null }).halves).toBeNull();
    expect(stage(workedPlayer(), { stats: emptyPlayerStats() }).halves).toBeNull();
  });

  it('Blue first with its word: the win rate over the record, or the bare record under five games', () => {
    expect(stage(workedPlayer(), { stats: workedPlayerStats() }).halves).toEqual([
      { side: 'blue', big: '48%', small: 'wins on Blue, 16W 17L' },
      { side: 'red', big: '3W 1L', small: 'on Red' },
    ]);
  });

  it('a side never played is `0W 0L`, still on its own half', () => {
    const blueOnly = workedPlayerStats({ sides: workedPlayerStats().sides.slice(0, 1) });
    expect(stage(workedPlayer(), { stats: blueOnly }).halves?.[1]).toEqual({
      side: 'red',
      big: '0W 0L',
      small: 'on Red',
    });
  });
});

describe('who they win with', () => {
  it("is the records' best and worst partner, in the page's voice", () => {
    expect(stage(workedPlayer(), { stats: workedPlayerStats() }).withs).toEqual([
      { label: 'Wins with', text: 'Iris, 9W 3L' },
      { label: 'Loses with', text: 'Bilal, 2W 9L' },
    ]);
    expect(
      stage(workedPlayer(), { you: true, stats: workedPlayerStats() }).withs.map((one) => one.label),
    ).toEqual(['You win with', 'You lose with']);
  });

  it('never calls a winning record somebody they lose with, or the other way round', () => {
    const partner = (name: string, wins: number, losses: number) => ({
      puuid: workedPuuid(name),
      name,
      games: wins + losses,
      wins,
      losses,
      winRate: Math.round((wins / (wins + losses)) * 100),
    });
    // Two partners, both winning records: the worse one is not somebody they lose with.
    const winning = workedPlayerStats({
      bestPartners: [partner('Iris', 9, 3)],
      worstPartners: [partner('Theo', 6, 4)],
    });
    expect(stage(workedPlayer(), { stats: winning }).withs).toEqual([
      { label: 'Wins with', text: 'Iris, 9W 3L' },
    ]);
    // An even best record is not somebody they win with.
    const even = workedPlayerStats({ bestPartners: [partner('Iris', 5, 5)], worstPartners: [] });
    expect(stage(workedPlayer(), { stats: even }).withs).toEqual([]);
    expect(
      stage(workedPlayer(), { stats: workedPlayerStats({ bestPartners: [], worstPartners: [] }) }).withs,
    ).toEqual([]);
  });

  it('on You comes from the You-vs-them rows: five games together or more, by win rate, then games', () => {
    const rows = [
      versus('Lena', 3, 0), // under five together: not counted
      versus('Iris', 9, 3), // 75%
      versus('Karim', 6, 2), // 75%, fewer games
      versus('Omar', 3, 8), // 27%
      versus('Bilal', 2, 9), // 18%
    ];
    expect(stage(workedPlayer(), { you: true, versus: rows }).withs).toEqual([
      { label: 'You win with', text: 'Iris, 9W 3L' },
      { label: 'You lose with', text: 'Bilal, 2W 9L' },
    ]);
  });

  it('on You with one partner over the bar says one thing about them, never both', () => {
    expect(stage(workedPlayer(), { you: true, versus: [versus('Iris', 9, 3)] }).withs).toEqual([
      { label: 'You win with', text: 'Iris, 9W 3L' },
    ]);
    expect(stage(workedPlayer(), { you: true, versus: [versus('Omar', 3, 8)] }).withs).toEqual([
      { label: 'You lose with', text: 'Omar, 3W 8L' },
    ]);
    expect(stage(workedPlayer(), { you: true, versus: [] }).withs).toEqual([]);
    expect(stage(workedPlayer(), { you: true, versus: null }).withs).toEqual([]);
  });

  it("the page's records win over the You-vs-them rows when it has both", () => {
    const said = stage(workedPlayer(), { stats: workedPlayerStats(), versus: [versus('Lena', 20, 0)] });
    expect(said.withs[0]?.text).toBe('Iris, 9W 3L');
  });
});

describe('the last games', () => {
  it('are the newest six, each with its result, lane, day, change and its own page', () => {
    const recent = Array.from({ length: 8 }, (_, index) => workedRecentGame({ gameId: `g${index}` }));
    const said = stage(workedPlayer('Hana', { recent }));
    expect(said.games).toHaveLength(STAGE_GAMES);
    expect(said.games[0]).toEqual({
      key: 'g0',
      result: 'Lost',
      what: 'Top, 8 Sep',
      change: '−42',
      spoken: 'lost 42',
      href: '/g/customs/games/g0',
    });
  });

  it('say Won from the player s own side, ARAM for the map, and not rated in words', () => {
    const [won, aram, noRole] = stage(
      workedPlayer('Hana', {
        recent: [
          workedRecentGame({ gameId: 'a', won: true, role: 'adc', rBefore: 1392, rAfter: 1434 }),
          workedRecentGame({ gameId: 'b', aram: true, role: null, rBefore: null, rAfter: null }),
          workedRecentGame({ gameId: 'c', role: null }),
        ],
      }),
    ).games;
    expect(won).toMatchObject({ result: 'Won', what: 'ADC, 8 Sep', change: '+42', spoken: 'gained 42' });
    expect(aram).toMatchObject({ what: 'ARAM, 8 Sep', change: 'not rated', spoken: null });
    expect(noRole?.what).toBe('8 Sep');
  });

  it('a remake names no winner', () => {
    const [remake] = stage(
      workedPlayer('Hana', {
        recent: [workedRecentGame({ durationS: 240, won: true, rBefore: null, rAfter: null })],
      }),
    ).games;
    expect(remake).toMatchObject({ result: 'Remake', change: 'not rated' });
    expect(JSON.stringify(remake)).not.toMatch(/Won|Lost/);
  });

  it("on a week print the week's own change, and say which track when read out", () => {
    const [game] = stage(week({ recent: [workedRecentGame()] })).games;
    // The fixture's weekly pair is 1200 to 1191; its all-time pair is 1434 to 1392.
    expect(game).toMatchObject({ change: '−9', spoken: 'lost 9 this week' });
  });

  it('a group with no game page yet gets rows that are not links', () => {
    const [game] = stage(workedPlayer(), { gameHref: () => null }).games;
    expect(game?.href).toBeNull();
  });
});

describe('the words', () => {
  it('carry no dash, no exclamation mark and no emoji', () => {
    const all = [
      stage(workedPlayer(), { you: true, tonightDelta: -3, stats: workedPlayerStats() }),
      stage(workedPlayer(), { stats: workedPlayerStats() }),
      stage(week(), { you: true }),
      stage(week()),
    ]
      .map((said) => JSON.stringify(said))
      .join(' ');
    // U+2212 (the minus of a change) is allowed; the en dash and the em dash are not.
    expect(all).not.toMatch(/[\u2013\u2014!]/);
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
