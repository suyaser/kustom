import { describe, expect, it } from 'vitest';
import { formatMinutes } from '../games/duration';
import { puuidOf, rosterFor, type Seat, statsGame } from '../testing/statsFixtures';
import { LANES_EMPTY, LANES_HEADING } from '../versus/copy';
import type { HeadToHead, LaneMatchup, VersusView } from '../versus/types';
import { versusView } from '../versus/view';
import { NO_DRAFT_BANS } from './copy';
import {
  csCountLine,
  damageLine,
  gamesCountLine,
  goldLine,
  kdaLine,
  kdaRatioLine,
  kpLine,
  MOST_PICKED_EMPTY,
  spreeLine,
  WINGS_PICKED_BANNED,
  WINGS_PICKED_ONLY,
} from './funCopy';
import { assembleFunFacts } from './funView';
import {
  championsSaying,
  championsStage,
  fitSay,
  plaqueRecords,
  plaqueValue,
  rivalPairs,
  versusStage,
} from './stage';
import type { FunChampRow, FunFactsView, FunFearBan, FunPoolRow, PlayerRef, StatsGame } from './types';

const ROLES = ['top', 'jungle', 'mid', 'adc', 'support'] as const;
const BLUE = ['hana', 'iris', 'omar', 'lena', 'theo'];
const RED = ['yuki', 'mira', 'rami', 'sara', 'noor'];

/** Twelve Rift games of the same ten in the same lanes: five lane series of twelve meetings. */
function month(): StatsGame[] {
  return Array.from({ length: 12 }, (_, g) => {
    const seat = (key: string, i: number, side: 0 | 1): Seat => ({
      key,
      role: ROLES[i],
      championId: 1 + ((g * 10 + i + side * 5) % 60),
      kills: (g + i) % 9,
      deaths: 1 + ((g + i + side) % 7),
      assists: (g * 3 + i) % 15,
      gold: 9_000 + i * 500,
      damageToChamps: 10_000 + ((g * 977 + i * 331) % 20_000),
      cs: 100 + i * 20,
    });
    return statsGame({
      id: `game-${g}`,
      at: `2026-09-${String(g + 2).padStart(2, '0')}T20:00:00Z`,
      winner: g % 3 === 0 ? 200 : 100,
      blue: BLUE.map((key, i) => seat(key, i, 0)),
      red: RED.map((key, i) => seat(key, i, 1)),
    });
  });
}

function input() {
  const games = month();
  return {
    window: 'all-time' as const,
    games,
    players: rosterFor(games),
    range: { start: null, end: null },
    capped: false,
    cap: 2_000,
  };
}

const links = {
  player: (puuid: string) => `/g/x/p/${puuid}`,
  game: (id: string) => `/g/x/games/${id}`,
};

describe('plaqueValue', () => {
  it.each([
    [kdaLine(34, 9, 12), '34/9/12', null],
    [spreeLine(7), '7', 'kills in a row'],
    [kdaRatioLine(12, 11, 1, 13), '12', 'KDA'],
    [kdaRatioLine(4.5, 7, 4, 11), '4.50', 'KDA'],
    [`${kdaLine(0, 12, 3)} · still a win`, '0/12/3', 'and still won'],
    [`${kdaLine(14, 2, 9)} · still a loss`, '14/2/9', 'and still lost'],
    [damageLine(54_321), '54,321', 'damage'],
    [goldLine(18_400), '18,400', 'gold'],
    [csCountLine(45), '45', 'CS'],
    [`${csCountLine(12)} · ${kdaLine(0, 3, 1)}`, '12', 'CS'],
    [kpLine(23), '23%', 'of the team’s kills'],
    [formatMinutes(52 * 60), '52', 'min'],
    [gamesCountLine(40), '40', 'customs'],
  ])('cuts %s into %s and %s', (label, value, unit) => {
    expect(plaqueValue(label)).toEqual({ value, unit });
  });
});

describe('plaqueRecords', () => {
  const fun = assembleFunFacts(input(), 'sr');

  it('is every record with a holder, in the page’s order, each with its place in the list', () => {
    const held = fun.records.filter((record) => record.holders.length > 0);
    const plaque = plaqueRecords(fun.records, links);
    expect(held.length).toBeGreaterThan(5);
    expect(plaque.map((one) => one.id)).toEqual(held.map((record) => record.id));
    expect(plaque.map((one) => one.at)).toEqual(held.map((_, index) => `${index + 1} of ${held.length}`));
    expect(plaque.every((one) => !one.you)).toBe(true);
  });

  it('carries the record’s own words: the holder, the night with a comma, the game', () => {
    const [first] = plaqueRecords(fun.records, links);
    const record = fun.records[0];
    const holder = record?.holders[0];
    expect(first?.title).toBe(record?.title);
    expect(first?.by).toBe(holder?.name);
    expect(first?.byHref).toBe(`/g/x/p/${holder?.puuid}`);
    expect(holder?.detail).toMatch(/^\d{1,2} \w{3} · \d+ min$/);
    expect(first?.when).toBe(holder?.detail?.replace(' · ', ', '));
    expect(first?.gameHref).toBe(`/g/x/games/${holder?.game?.id}`);
    expect(`${first?.value}${first?.unit ?? ''}`).not.toContain('·');
  });

  it('has no night and no game for a habit, which no one game holds', () => {
    const habit = plaqueRecords(fun.records, links).find((one) => one.id === 'attendance');
    expect(habit).toMatchObject({ value: '12', unit: 'customs', when: null, gameHref: null });
  });

  it('opens on the viewer’s own records, and leaves the rest in the page’s order', () => {
    const plain = plaqueRecords(fun.records, links);
    const viewer = fun.records.find((record) => record.id === 'damage')?.holders[0]?.puuid ?? '';
    const mine = plaqueRecords(fun.records, links, viewer);
    const own = plain.filter((one) => one.byHref === `/g/x/p/${viewer}`).map((one) => one.id);
    expect(own.length).toBeGreaterThan(0);
    expect(mine.slice(0, own.length).map((one) => one.id)).toEqual(own);
    expect(mine.slice(0, own.length).every((one) => one.you)).toBe(true);
    expect(mine.slice(own.length).map((one) => one.id)).toEqual(
      plain.filter((one) => !own.includes(one.id)).map((one) => one.id),
    );
    expect(mine.map((one) => one.at)).toEqual(plain.map((one) => one.at));
  });
});

describe('fitSay', () => {
  it('goes by length, as the shared sizes do', () => {
    expect(fitSay('No games yet.')).toBe('xl');
    expect(fitSay('They ban your Leona.')).toBe('l');
    expect(fitSay('Nobody has faced the same role often enough yet.')).toBe('m');
  });

  it('steps down until the widest word fits the screen', () => {
    expect(fitSay('They ban Ramzyinhović’s Jhin.')).toBe('m');
    expect(fitSay('They ban SYNDROMEAXESXXXX’s Leona.')).toBe('s');
  });
});

const section = <T>(rows: T[], empty = '') => ({ title: '', intro: '', rows, empty });
const champ = (champion: string, count: number, noun = 'picks'): FunChampRow => ({
  championId: count,
  champion,
  count,
  valueLabel: `${count} ${noun}`,
});
const person = (key: string, name: string): PlayerRef => ({ puuid: puuidOf(key), name });

function facts(
  over: Partial<Pick<FunFactsView, 'games' | 'fearBans' | 'mostBanned' | 'mostPicked' | 'pools'>> = {},
) {
  return {
    games: 40,
    fearBans: section<FunFearBan>([]),
    mostBanned: section<FunChampRow>([]),
    mostPicked: section<FunChampRow>([], MOST_PICKED_EMPTY),
    pools: [],
    ...over,
  };
}

const ban = (key: string, name: string, champion: string): FunFearBan => ({
  player: person(key, name),
  champion,
  banned: 4,
  available: 10,
  rate: 40,
  line: '',
});

const pool = (rows: FunPoolRow[]) => ({ id: 'otp', title: '', intro: '', rule: '', rows, empty: '' });

describe('championsSaying', () => {
  const bans = section([ban('hana', 'Hana', 'Zac'), ban('yuki', 'Yuki', 'Shen')]);
  const picked = section([champ('Shen', 12), champ('Zac', 9)]);

  it('is about the viewer first: their own Fear Ban row', () => {
    expect(championsSaying(facts({ fearBans: bans, mostPicked: picked }), puuidOf('yuki'))).toEqual({
      say: 'They ban your Shen.',
      line: 'The other side banned it in 4 of your 10 games.',
    });
  });

  it('then the champion the viewer plays most, when one leads', () => {
    const mine: FunPoolRow = {
      ...person('omar', 'Omar'),
      valueLabel: '',
      champs: [champ('Zed', 6), champ('Ahri', 3), champ('Lux', 1)],
    };
    expect(championsSaying(facts({ fearBans: bans, pools: [pool([mine])] }), puuidOf('omar'))).toEqual({
      say: 'You play Zed most.',
      line: 'In 6 of your 10 games.',
    });
    // Two champions level at the top: no champion is "most", so the window's own line stands.
    const level = { ...mine, champs: [champ('Zed', 4), champ('Ahri', 4)] };
    expect(championsSaying(facts({ fearBans: bans, pools: [pool([level])] }), puuidOf('omar')).say).toBe(
      'They ban Hana’s Zac.',
    );
  });

  it('then the top Fear Ban row, for anyone', () => {
    expect(championsSaying(facts({ fearBans: bans, mostPicked: picked }), null)).toEqual({
      say: 'They ban Hana’s Zac.',
      line: 'The other side banned it in 4 of their 10 games.',
    });
  });

  it('moves a name too long for the big type down into the line', () => {
    const long = section([ban('theo', 'SYNDROMEAXESXXXX', 'Leona')]);
    expect(championsSaying(facts({ fearBans: long }), null)).toEqual({
      say: 'Leona gets banned.',
      line: 'The other side banned SYNDROMEAXESXXXX’s Leona in 4 of their 10 games.',
    });
  });

  it('then the most picked champion, counted in times, and last the list’s own empty sentence', () => {
    expect(championsSaying(facts({ mostPicked: picked }), puuidOf('yuki'))).toEqual({
      say: 'Shen, picked 12 times in 40 games.',
      line: null,
    });
    expect(championsSaying(facts(), null)).toEqual({ say: MOST_PICKED_EMPTY, line: null });
  });
});

describe('championsStage', () => {
  it('puts the five most picked on the left and the five most banned on the right, all dark', () => {
    const many = ['Shen', 'Zac', 'Lux', 'Ashe', 'Jhin', 'Fizz', 'Urgot'].map((name, i) =>
      champ(name, 20 - i),
    );
    const stage = championsStage(
      facts({ mostPicked: section(many), mostBanned: section([champ('Yasuo', 9, 'bans')]) }),
      null,
    );
    expect(stage.left.map((row) => [row.name, row.num])).toEqual([
      ['Shen', '20 picks'],
      ['Zac', '19 picks'],
      ['Lux', '18 picks'],
      ['Ashe', '17 picks'],
      ['Jhin', '16 picks'],
    ]);
    // Fewer than five: the rest of the wing is dark and empty.
    expect(stage.right.map((row) => row.name)).toEqual(['Yasuo', '', '', '', '']);
    expect(stage.right[0]?.num).toBe('9 bans');
    expect([...stage.left, ...stage.right].every((row) => row.fill === 'dark')).toBe(true);
    expect(stage.small).toBe(WINGS_PICKED_BANNED);
    expect(stage.scene).toMatchObject({ place: 'games', mine: -1 });
    expect(stage.scene.seats).toEqual(Array.from({ length: 10 }, () => 'off'));
  });

  it('says so when the window has no draft bans, and nothing when it has no picks either', () => {
    const noBans = championsStage(facts({ mostPicked: section([champ('Shen', 12)]) }), null);
    expect(noBans.small).toBe(`${WINGS_PICKED_ONLY} ${NO_DRAFT_BANS}`);
    expect(noBans.right.map((row) => row.name)).toEqual(['', '', '', '', '']);
    expect(championsStage(facts(), null).small).toBeNull();
  });
});

const matchup = (
  role: LaneMatchup['role'],
  a: string,
  b: string,
  aWins: number,
  bWins: number,
): LaneMatchup => ({
  role,
  a: person(a, a),
  b: person(b, b),
  games: aWins + bWins,
  aWins,
  bWins,
  winRate: null,
  tied: aWins === bWins,
});

function versusOf(over: Partial<VersusView> = {}): VersusView {
  return {
    window: 'all-time',
    range: 'first game 2 Sep 2026',
    games: 12,
    players: 10,
    capped: false,
    cap: 2_000,
    noRoleGames: 0,
    roster: [],
    pick: { kind: 'idle' },
    lanes: ROLES.map((role) => ({ role, entries: [] })),
    tyrants: [],
    heats: [],
    ...over,
  };
}

const boards = (...rows: LaneMatchup[]): VersusView['lanes'] =>
  ROLES.map((role) => ({ role, entries: rows.filter((row) => row.role === role) }));

function seriesOf(over: Partial<HeadToHead>): HeadToHead {
  return {
    a: person('hana', 'Hana'),
    b: person('yuki', 'Yuki'),
    enemies: 0,
    aWins: 0,
    bWins: 0,
    allies: 0,
    allyWins: 0,
    allyLosses: 0,
    allyWinRate: null,
    lanes: [],
    aKda: null,
    bKda: null,
    aChamp: null,
    bChamp: null,
    lastMeeting: null,
    streak: null,
    form: [],
    verdict: 'They only ever play together.',
    ...over,
  };
}

describe('rivalPairs', () => {
  const top = matchup('top', 'hana', 'yuki', 7, 4);
  const mid = matchup('mid', 'omar', 'rami', 3, 3);
  const adc = matchup('adc', 'lena', 'sara', 9, 5);

  it('is every lane series on the page once, the longest first', () => {
    const pairs = rivalPairs({ lanes: boards(top, mid, adc), tyrants: [adc], heats: [mid] }, null);
    expect(pairs).toEqual([adc, top, mid]);
  });

  it('counts two people who met in two lanes as one pair: the lane they met in most', () => {
    const again = matchup('jungle', 'yuki', 'hana', 2, 1);
    expect(rivalPairs({ lanes: boards(top, again, mid), tyrants: [], heats: [] }, null)).toEqual([top, mid]);
  });

  it('puts the viewer’s own series first', () => {
    const pairs = rivalPairs({ lanes: boards(top, mid, adc), tyrants: [], heats: [] }, puuidOf('rami'));
    expect(pairs).toEqual([mid, adc, top]);
  });
});

describe('versusStage', () => {
  const top = matchup('top', 'hana', 'yuki', 7, 4);
  const mid = matchup('mid', 'omar', 'rami', 3, 3);
  const adc = matchup('adc', 'lena', 'sara', 9, 5);
  const page = versusOf({ lanes: boards(top, mid, adc) });

  it('with nobody picked, shows the first lane series: two white panels at the lane’s row', () => {
    const stage = versusStage(page, null, links);
    expect(stage.rows).toHaveLength(10);
    const lit = stage.rows.flatMap((row, index) => (row.fill === 'white' ? [index] : []));
    // adc is the fourth lane: row 3 on the left wing, row 3 on the right.
    expect(lit).toEqual([3, 8]);
    expect(stage.rows[3]).toMatchObject({ name: 'lena', sub: 'ADC', href: `/g/x/p/${puuidOf('lena')}` });
    expect(stage.rows[8]).toMatchObject({ name: 'sara', sub: 'ADC' });
    expect(stage.rows.filter((row) => row.fill === 'dark').every((row) => row.name === '')).toBe(true);
    expect(stage.pair).toEqual({ a: 'lena', b: 'sara' });
    expect(stage.score).toBe('9 : 5');
    expect(stage.line).toBe('ADC against ADC, 14 games.');
    expect(stage.scene).toMatchObject({ place: 'games', mine: -1 });
    expect(stage.scene.seats?.filter((seat) => seat === 'white')).toHaveLength(2);
  });

  it('steps round the list by the pairs’ own URLs', () => {
    expect(versusStage(page, null, links).step).toEqual({
      before: [puuidOf('omar'), puuidOf('rami')],
      next: [puuidOf('hana'), puuidOf('yuki')],
      label: '1 of 3',
    });
    // One pair on the page: nowhere to step to.
    expect(versusStage(versusOf({ lanes: boards(top) }), null, links).step).toBeNull();
  });

  it('shows the picked pair’s own series: its score, and the lane only when every meeting was in it', () => {
    const lane = matchup('top', 'hana', 'yuki', 7, 4);
    const allTop = seriesOf({ enemies: 11, aWins: 7, bWins: 4, lanes: [lane] });
    const picked = versusStage(versusOf({ ...page, pick: { kind: 'ready', series: allTop } }), null, links);
    expect(picked.score).toBe('7 : 4');
    expect(picked.line).toBe('Top against top, 11 games.');
    expect(picked.rows[0]?.name).toBe('Hana');
    expect(picked.rows[5]?.name).toBe('Yuki');
    expect(picked.step?.label).toBe('2 of 3');

    const mixed = seriesOf({ enemies: 18, aWins: 11, bWins: 7, lanes: [lane] });
    const wider = versusStage(versusOf({ ...page, pick: { kind: 'ready', series: mixed } }), null, links);
    expect(wider.score).toBe('11 : 7');
    expect(wider.line).toBe('On opposite sides, 18 games.');
    // Still on the lane they met in most.
    expect(wider.rows[0]?.sub).toBe('Top');
  });

  it('says the series’ own sentence for a pair who never met on opposite sides', () => {
    const stage = versusStage(
      versusOf({ ...page, pick: { kind: 'ready', series: seriesOf({}) } }),
      null,
      links,
    );
    expect(stage.score).toBeNull();
    expect(stage.words).toBe('They only ever play together.');
    expect(stage.line).toBeNull();
    // No lane in common: the middle row, no lane on the panel.
    expect(stage.rows[2]).toMatchObject({ name: 'Hana', fill: 'white', sub: null });
    expect(stage.rows[7]).toMatchObject({ name: 'Yuki', fill: 'white', sub: null });
  });

  it('steps into the list from a picked pair that is not in it', () => {
    const others = seriesOf({
      a: person('iris', 'Iris'),
      b: person('noor', 'Noor'),
      enemies: 2,
      aWins: 1,
      bWins: 1,
    });
    const stage = versusStage(versusOf({ ...page, pick: { kind: 'ready', series: others } }), null, links);
    expect(stage.step).toEqual({
      before: [puuidOf('omar'), puuidOf('rami')],
      next: [puuidOf('lena'), puuidOf('sara')],
      label: LANES_HEADING,
    });
  });

  it('lights the viewer’s own desk and reads their panel out as theirs', () => {
    const stage = versusStage(page, puuidOf('rami'), links);
    // Their series is first, and mid is the third lane.
    expect(stage.rows[7]).toMatchObject({ name: 'rami', you: true });
    expect(stage.rows[2]?.you).toBe(false);
    expect(stage.scene.mine).toBe(7);
  });

  it('says so in one sentence when the window has no lane series', () => {
    const stage = versusStage(versusOf(), null, links);
    expect(stage).toMatchObject({ pair: null, score: null, words: LANES_EMPTY, line: null, step: null });
    expect(stage.rows.every((row) => row.fill === 'dark' && row.name === '')).toBe(true);
  });

  it('reads the real fold: twelve games of the same lanes are five pairs', () => {
    const versus = versusView(input());
    const stage = versusStage(versus, null, links);
    expect(rivalPairs(versus, null)).toHaveLength(5);
    expect(stage.step?.label).toBe('1 of 5');
    expect(stage.line).toMatch(/^\w+ against \w+, 12 games\.$/);
    const [left, right] = (stage.score ?? '').split(' : ').map(Number);
    expect((left ?? 0) + (right ?? 0)).toBe(12);
  });
});
