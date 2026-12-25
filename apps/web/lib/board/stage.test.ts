import type { Route } from 'next';
import { describe, expect, it } from 'vitest';
import {
  emptyWindowBoard,
  settlingRow,
  workedBoard,
  workedBoardRows,
  workedWindowBoard,
  workedWindowRows,
} from '../testing/boardFixtures';
import { workedPuuid } from '../testing/workedExample';
import { placeSaid, ratedGamesWords, wingLabel } from './copy';
import {
  boardSaying,
  boardStage,
  rowNumber,
  STAGE_ROWS,
  sayFit,
  stageLines,
  stagePillars,
  standingRows,
  wingSaid,
} from './stage';
import type { BoardRow, BoardView } from './types';

/**
 * The Board tab's stage (docs/05-design.md 16.2, M24): the sentence, the wings and the pillars, for every
 * state of the board. The worked ten on All time: Lena 2088, Bilal 1713, Rami 1638, Iris 1578, Karim 1551,
 * Omar 1469, Hana 1434, Theo 1419, Nadia 1266, Yuki 1134.
 */

const me = (name: string) => workedPuuid(name);

/** A week with different points: Lena first, then two points a place. */
function week(window: 'this-week' | 'last-week', points: (index: number) => number): BoardView {
  return {
    ...workedWindowBoard(window),
    rows: workedWindowRows(window).map((row, index) => ({ ...row, points: points(index) })),
  };
}

/** A real-shaped long board: `Player 1` on 2000, three points a place. */
function long(count: number): BoardView {
  const template = workedBoardRows()[0] as BoardRow;
  return workedBoard({
    rows: Array.from({ length: count }, (_, index) => ({
      ...template,
      puuid: `puuid-${index + 1}`,
      name: `Player ${index + 1}`,
      rating: 2_000 - index * 3,
      sortKey: 2_000 - index * 3,
    })),
  });
}

/** The worked ten with Nadia (4 games) and Yuki (9) under ten rated games. */
function withSettling(): BoardView {
  return workedBoard({
    rows: workedBoardRows().map((row) =>
      row.name === 'Nadia' ? settlingRow(row, 4) : row.name === 'Yuki' ? settlingRow(row, 9) : row,
    ),
  });
}

/** Everybody under ten rated games: a new group, or the day after a `Reset ratings`. */
function nobodyPlaced(overrides: Partial<BoardView> = {}): BoardView {
  return workedBoard({ rows: workedBoardRows().map((row, index) => settlingRow(row, index)), ...overrides });
}

describe('the sentence, for the viewer', () => {
  it('says their place and how far the row above is, in the number the board is sorted on', () => {
    expect(boardSaying(workedBoard(), me('Hana'))).toEqual({
      say: 'You’re 7th.',
      line: '35 points behind Omar.',
    });
    expect(
      boardSaying(
        week('this-week', (index) => 40 - index * 2),
        me('Bilal'),
      ),
    ).toEqual({
      say: 'You’re 2nd.',
      line: '2 points behind Lena.',
    });
  });

  it('says one point in the singular', () => {
    expect(
      boardSaying(
        week('this-week', (index) => 9 - index),
        me('Rami'),
      ).line,
    ).toBe('1 point behind Bilal.');
  });

  it('says nobody is above the first place', () => {
    expect(boardSaying(workedBoard(), me('Lena'))).toEqual({ say: 'You’re 1st.', line: 'Nobody above you.' });
  });

  it('says a closed week in the past, and that first place won it', () => {
    const last = week('last-week', (index) => 40 - index * 2);
    expect(boardSaying(last, me('Hana'))).toEqual({
      say: 'You finished 7th.',
      line: '2 points behind Omar.',
    });
    expect(boardSaying(last, me('Lena'))).toEqual({ say: 'You won it.', line: '+40 from 6 games.' });
  });

  it('says level, never a gap of 0, when the printed numbers are the same', () => {
    // The worked week: everyone on +58, ordered by the board's tie-break.
    expect(boardSaying(workedWindowBoard('this-week'), me('Hana'))).toEqual({
      say: 'You’re 7th.',
      line: 'Level with Omar.',
    });
    expect(boardSaying(workedWindowBoard('this-week'), me('Lena'))).toEqual({
      say: 'You’re 1st.',
      line: 'Level with Bilal.',
    });
    // Level at the top of a closed week is first place on the tie-break, not a win.
    expect(boardSaying(workedWindowBoard('last-week'), me('Lena'))).toEqual({
      say: 'You finished 1st.',
      line: 'Level with Bilal.',
    });
  });

  it('gives no place before ten rated games, and says how many are left', () => {
    expect(boardSaying(withSettling(), me('Nadia'))).toEqual({
      say: 'Still settling.',
      line: '6 more rated games and you get a place.',
    });
    expect(boardSaying(withSettling(), me('Yuki')).line).toBe('1 more rated game and you get a place.');
  });

  it('places everybody on a week, as the list numbers them', () => {
    const rows = workedWindowRows('this-week').map((row, index) => ({
      ...row,
      points: 40 - index * 2,
      // A newcomer on the week board carries the chip, and still has a number there.
      ...(row.name === 'Rami' ? { ratedGames: 3, settlingChip: true } : {}),
    }));
    expect(boardSaying({ ...workedWindowBoard('this-week'), rows }, me('Rami')).say).toBe('You’re 3rd.');
  });
});

describe('the sentence, for a visitor or a viewer who is not on this board', () => {
  it('names the first row and its own numbers', () => {
    expect(boardSaying(workedBoard(), null)).toEqual({
      say: 'Lena leads.',
      line: 'Rating 2088 after 41 games.',
    });
    expect(boardSaying(workedBoard(), 'somebody-else')).toEqual(boardSaying(workedBoard(), null));
    expect(
      boardSaying(
        week('this-week', (index) => 40 - index * 2),
        null,
      ),
    ).toEqual({
      say: 'Lena leads.',
      line: '+40 from 6 games.',
    });
  });

  it('says won it for a closed week', () => {
    expect(
      boardSaying(
        week('last-week', (index) => 40 - index * 2),
        null,
      ),
    ).toEqual({
      say: 'Lena won it.',
      line: '+40 from 6 games.',
    });
  });

  it('never says leads or won when first and second are level', () => {
    expect(boardSaying(workedWindowBoard('this-week'), null)).toEqual({
      say: 'Lena is first.',
      line: '+58 from 6 games, level with Bilal.',
    });
    expect(boardSaying(workedWindowBoard('last-week'), null)).toEqual({
      say: 'Lena finished first.',
      line: '+58 from 6 games, level with Bilal.',
    });
  });

  it('prints losing points with a real minus and zero as plus or minus', () => {
    expect(
      boardSaying(
        week('this-week', (index) => -3 - index),
        null,
      ).line,
    ).toBe('−3 from 6 games.');
    expect(
      boardSaying(
        week('this-week', (index) => 0 - index),
        null,
      ).line,
    ).toBe('±0 from 6 games.');
  });

  it('keeps the same-name label on the name', () => {
    const rows = workedBoardRows().map((row, index) => (index === 0 ? { ...row, nameSuffix: '#EUW' } : row));
    expect(boardSaying(workedBoard({ rows }), null).say).toBe('Lena #EUW leads.');
  });

  it('says nobody has a place yet, with the reset day once there was a reset', () => {
    expect(boardSaying(nobodyPlaced(), null)).toEqual({
      say: 'Still settling.',
      line: 'Nobody has played 10 rated games yet.',
    });
    expect(boardSaying(nobodyPlaced({ resetDay: '5 Nov' }), null).line).toBe(
      'Nobody has played 10 rated games since 5 Nov.',
    );
  });
});

describe('the sentence, with nothing in the window', () => {
  it('says the window is empty in one sentence', () => {
    expect(boardSaying(emptyWindowBoard('this-week'), me('Hana'))).toEqual({
      say: 'No games this week yet.',
      line: null,
    });
    expect(boardSaying(emptyWindowBoard('last-week'), null).say).toBe('No games last week.');
    expect(boardSaying(emptyWindowBoard('all-time'), null).say).toBe('No games yet.');
  });

  it('says the board fills in for a group with no rated game', () => {
    expect(boardSaying({ ...emptyWindowBoard('this-week'), everRated: false }, null)).toEqual({
      say: 'No rated games yet.',
      line: "The board fills in after your first Summoner's Rift game.",
    });
  });
});

describe('the wings', () => {
  it('holds the first eighteen rows in the order of the board, with their places', () => {
    const lines = stageLines(long(30), null);
    expect(lines).toHaveLength(STAGE_ROWS);
    expect(lines.map((line) => line.rank)).toEqual(Array.from({ length: 18 }, (_, index) => index + 1));
    expect(lines.map((line) => line.row.name)).toEqual(
      Array.from({ length: 18 }, (_, index) => `Player ${index + 1}`),
    );
  });

  it('gives the last line to a viewer from further down, with their real place', () => {
    const lines = stageLines(long(30), 'puuid-23');
    expect(lines).toHaveLength(STAGE_ROWS);
    expect(lines.slice(0, 17).map((line) => line.rank)).toEqual(
      Array.from({ length: 17 }, (_, index) => index + 1),
    );
    expect(lines[17]).toMatchObject({ rank: 23, row: { name: 'Player 23' } });
    // The eighteenth is theirs already: nothing is replaced.
    expect(stageLines(long(30), 'puuid-18')[17]).toMatchObject({ rank: 18, row: { name: 'Player 18' } });
  });

  it('puts the settling rows after the places, with no number', () => {
    const lines = stageLines(withSettling(), null);
    expect(lines.map((line) => line.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, null, null]);
    expect(lines.slice(8).map((line) => line.row.name)).toEqual(['Nadia', 'Yuki']);
  });

  it('brings a settling viewer up too, still with no number', () => {
    const board = long(30);
    const rows = board.rows.map((row) => (row.puuid === 'puuid-5' ? settlingRow(row, 2) : row));
    const lines = stageLines({ ...board, rows }, 'puuid-5');
    expect(lines[17]).toMatchObject({ rank: null, row: { name: 'Player 5' } });
    expect(lines[16]).toMatchObject({ rank: 17, row: { name: 'Player 18' } });
  });

  it('prints the record and the number the list prints, and marks the viewer', () => {
    const href = (puuid: string) => `/g/customs/p/${puuid}` as Route;
    const rows = standingRows(stageLines(withSettling(), me('Hana')), me('Hana'), href);
    expect(rows[6]).toEqual({
      key: me('Hana'),
      rank: 7,
      name: 'Hana',
      suffix: null,
      sub: '19W 18L',
      num: '1434',
      you: true,
      href: `/g/customs/p/${me('Hana')}`,
    });
    expect(rows[0]).toMatchObject({ rank: 1, name: 'Lena', you: false });
    // No place: how far along, where a placed row has its record.
    expect(rows[8]).toMatchObject({ rank: null, name: 'Nadia', sub: '4 of 10', num: '1266' });
  });

  it('prints a nameless row as the list does', () => {
    const rows = workedBoardRows().map((row, index) => (index === 0 ? { ...row, name: null } : row));
    const href = (puuid: string) => `/p/${puuid}` as Route;
    expect(standingRows(stageLines(workedBoard({ rows }), null), null, href)[0]?.name).toBe('Someone');
  });

  it('signs week points, with a real minus and plus or minus for zero', () => {
    const [row] = workedWindowRows('this-week') as [BoardRow];
    expect(rowNumber({ ...row, points: 36 })).toBe('+36');
    expect(rowNumber({ ...row, points: -12 })).toBe('−12');
    expect(rowNumber({ ...row, points: 0 })).toBe('±0');
    expect(rowNumber(workedBoardRows()[0] as BoardRow)).toBe('2088');
  });

  it('is called what is on it when read out', () => {
    const full = stageLines(long(30), null);
    expect(wingSaid(full.slice(0, 9))).toBe('Places 1 to 9');
    expect(wingSaid(full.slice(9))).toBe('Places 10 to 18');
    expect(wingSaid(stageLines(long(30), 'puuid-23').slice(9))).toBe('Places 10 to 17, then you in 23rd');
    expect(wingSaid(stageLines(workedBoard(), null).slice(9))).toBe('Place 10');
    expect(wingSaid(stageLines(withSettling(), null).slice(0, 9))).toBe('Places 1 to 8, then still settling');
    expect(wingSaid(stageLines(withSettling(), null).slice(9))).toBe('Still settling');
    expect(wingLabel(10, 17, 23, true)).toBe('Places 10 to 17, then you in 23rd, then still settling');
  });
});

describe('the pillars', () => {
  it('stands one a row, the first at full height and the last at the floor, never rising', () => {
    const { heights, mine } = stagePillars(stageLines(workedBoard(), null), null);
    expect(heights).toHaveLength(10);
    expect(heights[0]).toBe(1);
    expect(heights[9]).toBe(0.08);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(heights.every((height) => height >= 0.08 && height <= 1)).toBe(true);
    expect(mine).toBe(-1);
  });

  it('follows the printed number: level rows are level, and a week uses its points', () => {
    const board = week('this-week', (index) => [30, 30, 10, 10, 10, 0, -5, -5, -20, -50][index] ?? 0);
    const { heights } = stagePillars(stageLines(board, null), null);
    expect(heights[0]).toBe(heights[1]);
    expect(heights[2]).toBe(heights[4]);
    expect(heights[9]).toBe(0.08);
    // Every row level (the worked week): one height, the full one.
    expect(new Set(stagePillars(stageLines(workedWindowBoard('this-week'), null), null).heights)).toEqual(
      new Set([1]),
    );
  });

  it("points at the viewer's own pillar, also when their row was brought up", () => {
    expect(stagePillars(stageLines(workedBoard(), me('Hana')), me('Hana')).mine).toBe(6);
    const far = stagePillars(stageLines(long(30), 'puuid-23'), 'puuid-23');
    expect(far.mine).toBe(17);
    // Their pillar is their own number's, the lowest of the eighteen shown.
    expect(far.heights[17]).toBe(0.08);
    expect(stagePillars(stageLines(workedBoard(), 'somebody-else'), 'somebody-else').mine).toBe(-1);
  });

  it('has none on an empty board', () => {
    expect(boardStage(emptyWindowBoard('this-week'), null)).toMatchObject({
      lines: [],
      pillars: { heights: [], mine: -1 },
    });
  });
});

describe('the words', () => {
  it('says a place as people do', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 123].map(placeSaid)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
      '123rd',
    ]);
  });

  it('names what a count of rated games is of', () => {
    expect(ratedGamesWords(6, 'this-week', null)).toBe('rated games this week');
    expect(ratedGamesWords(1, 'last-week', null)).toBe('rated game last week');
    expect(ratedGamesWords(312, 'all-time', null)).toBe('rated games');
    expect(ratedGamesWords(14, 'all-time', '5 Nov')).toBe('rated games since 5 Nov');
  });

  it('sets the h1 as big as two lines and its longest word allow', () => {
    expect(sayFit('You’re 13th.')).toBe('xl');
    expect(sayFit('Lena leads.')).toBe('xl');
    expect(sayFit('Still settling.')).toBe('l');
    expect(sayFit('You finished 13th.')).toBe('l');
    expect(sayFit('No games this week yet.')).toBe('l');
    // Too wide for two lines of `l`.
    expect(sayFit('Wolfgang Amadeus finished first.')).toBe('m');
    // One long word cannot wrap, so the whole sentence steps down.
    expect(sayFit('MANOOOOOOOO leads.')).toBe('m');
    expect(sayFit('Wwwwwwwwwwwwwwww leads.')).toBe('s');
  });
});
