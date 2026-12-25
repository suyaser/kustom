import { describe, expect, it } from 'vitest';
import { RATINGS_KNOWN, RATINGS_MISSING } from '@/components/receipt/fixtures';
import { gameDetailFixture } from '@/lib/testing/gameDetailFixture';
import {
  countedLine,
  gameFactsLine,
  minutesSaid,
  oddsBeforeLine,
  REMAKE_WHY,
  scoreHeard,
  scoreSaid,
  yourShareLine,
} from './copy';
import type { DetailSeat, GameDetailView } from './detail';
import type { GameListItem, GameRowLine, GamesListView } from './list';
import { changeSaid, gameStage, laneRows, listStage, winnerPercent } from './stage';

/** The Games tab and one game on the hall's screens (M24): the pure half, state by state. */

const fixture = gameDetailFixture();

/** The fixture with its seats changed: `(seat, index 0 to 9, Blue first) => seat`. */
function game(
  change: (seat: DetailSeat, index: number) => DetailSeat = (seat) => seat,
  over: Partial<GameDetailView> = {},
): GameDetailView {
  return gameDetailFixture({
    blue: { ...fixture.blue, seats: fixture.blue.seats.map((seat, i) => change(seat, i)) },
    red: { ...fixture.red, seats: fixture.red.seats.map((seat, i) => change(seat, i + 5)) },
    ...over,
  });
}

describe('laneRows', () => {
  const seat = (id: string, role: DetailSeat['role']) => ({ id, role });
  const ids = (rows: ({ id: string } | undefined)[]) => rows.map((row) => row?.id ?? null);

  it('puts every lane on its own row, whatever order they came in', () => {
    const rows = laneRows([
      seat('s', 'support'),
      seat('t', 'top'),
      seat('a', 'adc'),
      seat('m', 'mid'),
      seat('j', 'jungle'),
    ]);
    expect(ids(rows)).toEqual(['t', 'j', 'm', 'a', 's']);
  });

  it('fills the free rows with the seats that have no lane, in the order given', () => {
    expect(ids(laneRows([seat('t', 'top'), seat('m', 'mid'), seat('x', null), seat('y', null)]))).toEqual([
      't',
      'x',
      'm',
      'y',
      null,
    ]);
    // ARAM, or an old game: no lane at all, so the scoreboard's order.
    expect(ids(laneRows(['a', 'b', 'c', 'd', 'e'].map((id) => seat(id, null))))).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  it('keeps a lane free for nobody, gives a second mid the next free row, and stops at five', () => {
    expect(ids(laneRows([seat('t', 'top'), seat('s', 'support')]))).toEqual(['t', null, null, null, 's']);
    expect(ids(laneRows([seat('m1', 'mid'), seat('m2', 'mid')]))).toEqual(['m2', null, 'm1', null, null]);
    expect(
      ids(laneRows(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => seat(id, null)))),
      'a sixth seat stays on the scoreboard',
    ).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('changeSaid', () => {
  it('is the page’s own print of a change', () => {
    expect(changeSaid(12)).toBe('+12');
    expect(changeSaid(-7)).toBe('−7');
    expect(changeSaid(0)).toBe('±0');
    expect(changeSaid(-0)).toBe('−0');
  });
});

describe('winnerPercent', () => {
  it('is the winner’s rounded share, by the receipt’s rounding', () => {
    expect(winnerPercent(0.49, 200)).toBe(51);
    expect(winnerPercent(0.49, 100)).toBe(49);
    expect(winnerPercent(0.58, 100)).toBe(58);
    expect(winnerPercent(0.58, 200)).toBe(42);
    expect(winnerPercent(0.504, 200)).toBe(50);
  });

  it('is null with no odds, or a number no receipt would draw', () => {
    expect(winnerPercent(null, 100)).toBeNull();
    expect(winnerPercent(Number.NaN, 100)).toBeNull();
    expect(winnerPercent(1.2, 100)).toBeNull();
    expect(winnerPercent(-0.1, 200)).toBeNull();
  });
});

describe('gameStage', () => {
  it('lights the side that won and its desks, as Tonight’s result does, with the cup low', () => {
    const { rows, scene } = gameStage(game());
    expect(rows.map((row) => row.fill)).toEqual([...Array(5).fill('blueoff'), ...Array(5).fill('red')]);
    expect(scene).toMatchObject({
      place: 'games',
      left: 'off',
      right: 'red',
      power: 0.75,
      cup: 0.3,
      mine: -1,
    });
    expect(scene.seats).toEqual([...Array(5).fill('off'), ...Array(5).fill('red')]);
    expect(scene.names).toEqual(rows.map((row) => row.name));
    expect(scene.here).toEqual(Array(10).fill(true));

    const blueWon = gameStage(game(undefined, { winningSide: 100 }));
    expect(blueWon.rows.map((row) => row.fill)).toEqual([
      ...Array(5).fill('blue'),
      ...Array(5).fill('redoff'),
    ]);
    expect(blueWon.scene).toMatchObject({ left: 'blue', right: 'off' });
    expect(blueWon.scene.seats).toEqual([...Array(5).fill('blue'), ...Array(5).fill('off')]);
  });

  it('a panel is a player: name, champion with the award, K / D / A, and a link in a group', () => {
    const view = game((seat, i) => ({
      ...seat,
      ...(i === 5 ? { champion: 'Shen', award: 'mvp' as const, kills: 12, deaths: 4, assists: 14 } : {}),
      ...(i === 2 ? { award: 'ace' as const } : {}),
    }));
    const { rows } = gameStage(view, { group: { id: 'g', slug: 'customs' } });
    expect(rows[5]).toEqual({
      name: 'H4RDC0R33',
      sub: 'Shen, MVP',
      num: '12 / 4 / 14',
      fill: 'red',
      you: false,
      href: '/g/customs/p/p-h4rdc0r33',
    });
    expect(rows[2]?.sub).toBe('Ahri, ACE');
    expect(rows[0]?.sub).toBe('Ahri');
    expect(gameStage(view).rows.every((row) => row.href === null)).toBe(true);
  });

  it('the viewer’s panel is white and the sentence is theirs, with the change the scoreboard prints', () => {
    const lost = gameStage(game((seat, i) => (i === 2 ? { ...seat, isViewer: true, delta: -8 } : seat)));
    expect(lost.say).toBe('You lost. −8');
    expect(lost.rows[2]).toMatchObject({ fill: 'white', you: true });
    expect(lost.rows.filter((row) => row.fill === 'white')).toHaveLength(1);
    expect(lost.scene.mine).toBe(2);
    // The desk keeps its side's light: the white beam is `mine`.
    expect(lost.scene.seats?.[2]).toBe('off');

    const won = gameStage(game((seat, i) => (i === 9 ? { ...seat, isViewer: true, delta: 0 } : seat)));
    expect(won.say).toBe('You won. ±0');
    expect(won.scene.mine).toBe(9);
    expect(won.scene.seats?.[9]).toBe('red');
  });

  it('nobody signed in, or somebody who did not play: the side that won', () => {
    expect(gameStage(game()).say).toBe('Red won.');
    expect(gameStage(game(undefined, { winningSide: 100 })).say).toBe('Blue won.');
  });

  it('a game that moved no Rating: no number beside the result, and the reason once', () => {
    const unrated = game((seat, i) => ({ ...seat, delta: null, isViewer: i === 7 }), {
      rated: false,
      ratedStamp: false,
      receipt: { kind: 'none' },
    });
    expect(gameStage(unrated)).toMatchObject({ say: 'You won.', note: 'Not rated, so no Rating change.' });
    // Rated, with no odds on record: nothing to add.
    expect(gameStage(game(undefined, { receipt: { kind: 'none' } })).note).toBeNull();
  });

  it('the line under the facts: why nothing moved first, then the odds the receipt has', () => {
    expect(gameStage(game()).note).toBe('Red was 51% before it.');
    expect(gameStage(game(undefined, { winningSide: 100 })).note).toBe(
      'Blue was 49% before it, so an upset.',
    );
    expect(gameStage(game(undefined, { voidReason: 'admin' })).note).toBe('Voided, so no Rating change.');
    expect(gameStage(game(undefined, { voidReason: 'early-end' })).note).toBe(
      'Ended early, so no Rating change.',
    );

    const preGame = (kickoffBlueWinProb: number | null, ratingsBefore = RATINGS_KNOWN): GameDetailView =>
      game(undefined, {
        receipt: { kind: 'pre-game', reason: 'no-split', ratingsBefore, rolled: null, kickoffBlueWinProb },
      });
    // The receipt's order: the kickoff record, then the fold's stored number, then the ratings going in.
    expect(gameStage(preGame(0.5)).note).toBe('Dead even before it.');
    expect(gameStage(preGame(0.38), { ratingBlueWinProb: 0.7 }).note).toBe('Red was 62% before it.');
    expect(gameStage(preGame(null), { ratingBlueWinProb: 0.71 }).note).toBe(
      'Red was 29% before it, so an upset.',
    );
    expect(gameStage(preGame(null)).note).toMatch(
      /^(Red was \d+% before it(, so an upset)?|Dead even before it)\.$/,
    );
    // A rating missing going in: the receipt says `No odds for this game.`, the stage says nothing.
    expect(gameStage(preGame(null, RATINGS_MISSING)).note).toBeNull();
    expect(gameStage(preGame(null, RATINGS_MISSING)).oddsKnown).toBe(false);
    expect(gameStage(preGame(0.5)).oddsKnown).toBe(true);
    // A voided game keeps its receipt in the sheet: the stage only says the more useful thing.
    expect(gameStage(game(undefined, { voidReason: 'admin' })).oddsKnown).toBe(true);
  });

  it('a remake names no winner: dark panels, no lit side, no award, and why (05-design.md 15.4)', () => {
    const remake = gameStage(
      game((seat, i) => ({ ...seat, delta: null, award: i === 5 ? 'mvp' : null }), {
        remake: true,
        rated: false,
        ratedStamp: false,
        durationLabel: '4 min',
      }),
    );
    expect(remake.say).toBe('Remake.');
    expect(remake.note).toBe(REMAKE_WHY);
    expect(remake.facts).toBe('Tuesday 20 October, 4 minutes. Kills: Blue 22, Red 31.');
    expect(new Set(remake.rows.map((row) => row.fill))).toEqual(new Set(['dark']));
    expect(remake.rows.map((row) => row.sub)).toEqual(Array(10).fill('Ahri'));
    expect(remake.scene).toMatchObject({ left: 'off', right: 'off', power: 0.2, cup: 0 });
    expect(remake.scene.seats).toEqual(Array(10).fill('off'));

    // White is still you, and it names no side.
    const mine = gameStage(
      game((seat, i) => ({ ...seat, delta: null, isViewer: i === 0 }), { remake: true, rated: false }),
    );
    expect(mine.say).toBe('Remake.');
    expect(mine.rows.map((row) => row.fill)).toEqual(['white', ...Array(9).fill('dark')]);
  });

  it('a side short of five leaves that panel and that desk down', () => {
    const short = gameDetailFixture({ blue: { ...fixture.blue, seats: fixture.blue.seats.slice(0, 4) } });
    const { rows, scene } = gameStage(short);
    expect(rows).toHaveLength(10);
    expect(rows[4]).toEqual({ name: '', fill: 'blueoff' });
    expect(scene.here?.[4]).toBe(false);
    expect(scene.seats?.[4]).toBe('off');

    // The winners' side short of one: no light on a chair nobody sat in.
    const shortRed = gameStage(
      gameDetailFixture({ red: { ...fixture.red, seats: fixture.red.seats.slice(1) } }),
    );
    expect(shortRed.rows[5]).toEqual({ name: '', fill: 'redoff' });
    expect(shortRed.scene.seats?.slice(5)).toEqual(['off', 'red', 'red', 'red', 'red']);
  });

  it('an old game: lanes that were never stored fill the free rows, and a lane stands in for no champion', () => {
    const old = gameStage(
      game((seat, i) => ({
        ...seat,
        role: i === 1 || i === 3 ? null : seat.role,
        champion: i === 0 ? null : seat.champion,
      })),
    );
    expect(old.rows.slice(0, 5).map((row) => row.name)).toEqual([
      'FoxHound',
      'XETA',
      'Ramzyinhović',
      'SugarPapy',
      'Used2BeATahmMain',
    ]);
    expect(old.rows[0]?.sub).toBe('Top');
    expect(old.rows[1]?.sub).toBe('Ahri');
  });

  it('ARAM has one lane: no lane word, and nobody without a name', () => {
    const aram = gameStage(
      game((seat, i) => ({ ...seat, role: null, champion: i === 3 ? null : seat.champion, delta: null }), {
        aram: true,
        rated: false,
        receipt: { kind: 'none' },
      }),
    );
    expect(aram.rows[3]?.sub).toBeNull();
    expect(aram.rows.every((row) => row.name !== '')).toBe(true);
    expect(aram.say).toBe('Red won.');
    expect(aram.note).toBe('Not rated, so no Rating change.');
  });

  it('a player with no name on record is Someone, never an empty panel', () => {
    const { rows, scene } = gameStage(game((seat, i) => (i === 6 ? { ...seat, name: null } : seat)));
    expect(rows[6]?.name).toBe('Someone');
    expect(scene.here?.[6]).toBe(true);
  });
});

const row = (id: string, over: Partial<GameListItem> = {}): GameListItem => ({
  id,
  dateLabel: '22 Sep',
  durationLabel: '21 min',
  winningSide: 100,
  remake: false,
  aram: false,
  odds: null,
  ruleNote: null,
  lines: [],
  ...over,
});

const line = (who: GameRowLine['who'], won: boolean, delta: number | null): GameRowLine => ({
  who,
  name: who === 'you' ? 'Omar' : 'Lena',
  champion: 'Leona',
  role: 'support',
  kda: '1/7/20',
  won,
  delta,
});

function list(items: GameListItem[], over: Partial<GamesListView> = {}): GamesListView {
  return {
    filters: { window: 'all-time', mode: 'sr', player: null, page: 1 },
    total: items.length,
    pages: 1,
    members: [],
    focusName: null,
    items,
    calibration: { n: 0, favoredWon: 0, actualPct: null, expectedPct: null },
    groupHasGames: true,
    ...over,
  };
}

describe('listStage', () => {
  const BASE = '/g/customs/games';

  it('counts the games on this page for the side that won them; a remake is nobody’s', () => {
    const stage = listStage(
      list([
        row('g5', { winningSide: 200 }),
        row('g4'),
        row('g3', { remake: true }),
        row('g2'),
        row('g1', { winningSide: 200, remake: true }),
      ]),
      BASE,
    );
    expect([stage.blue, stage.red]).toEqual([2, 1]);
    expect(stage.counted).toBe('All 5 games. 2 remakes count for nobody.');
    expect(stage.rows.filter((panel) => panel.name !== '')).toHaveLength(3);
  });

  it('a panel is a game: its date, its length, the viewer’s own change, a link to it', () => {
    const stage = listStage(
      list([
        row('g/4', { dateLabel: '24 Sep', durationLabel: '31 min', lines: [line('you', true, 12)] }),
        row('g3', { winningSide: 200, lines: [line('focus', true, 9), line('you', false, -8)] }),
        row('g2', { winningSide: 200, lines: [line('focus', false, -9)] }),
        row('g1', { aram: true, lines: [line('you', true, 4)] }),
        row('g0', { lines: [line('you', true, null)] }),
      ]),
      BASE,
    );
    expect(stage.rows[0]).toEqual({
      name: '24 Sep',
      sub: '31 min',
      num: '+12',
      fill: 'blue',
      href: '/g/customs/games/g%2F4',
    });
    // The filtered player's change is theirs, not the viewer's; ARAM and an unrated game have none.
    expect(stage.rows.map((panel) => panel.num ?? null)).toEqual([
      '+12',
      null,
      null,
      null,
      null,
      '−8',
      null,
      null,
      null,
      null,
    ]);
    expect(stage.rows.map((panel) => panel.fill)).toEqual([
      'blue',
      'blue',
      'blue',
      'blueoff',
      'blueoff',
      'red',
      'red',
      'redoff',
      'redoff',
      'redoff',
    ]);
    expect(stage.rows.every((panel) => panel.you === undefined)).toBe(true);
  });

  it('shows the last five a side, newest on top, and still counts them all', () => {
    const items = Array.from({ length: 25 }, (_, i) =>
      row(`g${25 - i}`, { winningSide: i % 5 === 0 ? 200 : 100, dateLabel: `${25 - i} Sep` }),
    );
    const stage = listStage(list(items, { total: 112, pages: 5 }), BASE);
    expect([stage.blue, stage.red]).toEqual([20, 5]);
    expect(stage.rows.slice(0, 5).map((panel) => panel.name)).toEqual([
      '24 Sep',
      '23 Sep',
      '22 Sep',
      '21 Sep',
      '19 Sep',
    ]);
    expect(stage.rows.slice(5).map((panel) => panel.name)).toEqual([
      '25 Sep',
      '20 Sep',
      '15 Sep',
      '10 Sep',
      '5 Sep',
    ]);
    expect(stage.counted).toBe('The last 25 games.');
  });

  it('lights each wing in its side’s colour, with nobody at the desks', () => {
    const { scene } = listStage(list([row('g2'), row('g1')]), BASE);
    expect(scene).toMatchObject({ place: 'games', left: 'blue', right: 'off', mine: -1 });
    expect(scene.seats).toEqual(['blue', 'blue', ...Array(8).fill('off')]);
    expect(scene.here).toEqual(Array(10).fill(false));
  });

  it('says the viewer’s share of the games counted, and nothing when they played none', () => {
    const mine = (won: boolean) => [line('you', won, 9)];
    expect(listStage(list([row('a'), row('b', { lines: [line('focus', true, 9)] })]), BASE).yours).toBeNull();
    expect(listStage(list([row('a', { lines: mine(true) }), row('b')]), BASE).yours).toBe(
      'You won the one you played.',
    );
    expect(
      listStage(
        list([
          row('a', { lines: mine(true) }),
          row('b', { lines: mine(false) }),
          row('c', { lines: mine(true) }),
          row('d', { remake: true, lines: mine(true) }),
        ]),
        BASE,
      ).yours,
    ).toBe('You won 2 of your 3.');
  });

  it('with no game: every screen off, nothing counted', () => {
    const stage = listStage(list([]), BASE);
    expect(stage.counted).toBeNull();
    expect(stage.yours).toBeNull();
    expect([stage.blue, stage.red]).toEqual([0, 0]);
    expect(stage.rows).toEqual(Array.from({ length: 10 }, () => ({ name: '', fill: 'dark' })));
    expect(stage.scene).toMatchObject({ left: 'off', right: 'off' });
  });
});

describe('what the stage says (lib/games/copy.ts)', () => {
  const counted = (over: Partial<Parameters<typeof countedLine>[0]>) =>
    countedLine({
      count: 25,
      page: 1,
      pages: 1,
      window: 'all-time',
      aram: false,
      player: null,
      remakes: 0,
      ...over,
    });

  it('names exactly the games counted: how many, which map, whose, when, which page', () => {
    expect(counted({ pages: 5 })).toBe('The last 25 games.');
    expect(counted({ count: 12 })).toBe('All 12 games.');
    expect(counted({ count: 9, window: 'this-week' })).toBe('All 9 games this week.');
    expect(counted({ count: 9, window: 'last-week' })).toBe('All 9 games last week.');
    expect(counted({ count: 3, window: 'tonight' })).toBe('All 3 games tonight.');
    expect(counted({ count: 1, window: 'tonight' })).toBe('The only game tonight.');
    expect(counted({ count: 4, aram: true, player: 'Lena', window: 'last-week' })).toBe(
      'All 4 ARAM games Lena played last week.',
    );
    expect(counted({ pages: 3, player: 'Lena' })).toBe('The last 25 games Lena played.');
    expect(counted({ page: 2, pages: 5 })).toBe('Page 2 of 5: 25 games.');
    expect(counted({ count: 1, page: 5, pages: 5, aram: true })).toBe('Page 5 of 5: 1 ARAM game.');
    expect(counted({ count: 3, remakes: 1, window: 'tonight' })).toBe(
      'All 3 games tonight. One remake counts for nobody.',
    );
  });

  it('says the score, the odds and the length in plain words', () => {
    expect(scoreSaid(14, 11)).toBe('14 : 11');
    expect(scoreHeard(14, 11)).toBe('Blue 14, Red 11');
    expect(oddsBeforeLine(200, 42)).toBe('Red was 42% before it, so an upset.');
    expect(oddsBeforeLine(100, 54)).toBe('Blue was 54% before it.');
    expect(oddsBeforeLine(100, 50)).toBe('Dead even before it.');
    expect(minutesSaid('31 min')).toBe('31 minutes');
    expect(minutesSaid('1 min')).toBe('1 minute');
    expect(minutesSaid('half an hour')).toBe('half an hour');
    expect(gameFactsLine('Tuesday 22 September', '31 min', 22, 31)).toBe(
      'Tuesday 22 September, 31 minutes. Kills: Blue 22, Red 31.',
    );
    expect(yourShareLine(0, 0)).toBeNull();
    expect(yourShareLine(0, 1)).toBe('You lost the one you played.');
    expect(yourShareLine(7, 12)).toBe('You won 7 of your 12.');
  });

  it('uses no dash and no exclamation mark anywhere', () => {
    const said = [
      counted({ page: 2, pages: 5, aram: true, player: 'Lena', window: 'this-week', remakes: 2 }),
      oddsBeforeLine(200, 42),
      oddsBeforeLine(100, 50),
      gameFactsLine('Tuesday 22 September', '31 min', 22, 31),
      REMAKE_WHY,
      yourShareLine(1, 1),
      scoreSaid(1, 0),
      scoreHeard(1, 0),
    ].join(' ');
    expect(said).not.toMatch(/[–—!]/);
    expect(REMAKE_WHY).toBe('A game of 5 minutes or less has no result, so no Rating change.');
  });
});
