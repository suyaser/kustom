import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RebuildResult } from '../ingest/rebuild';
import { LiveChanges } from '../live/bump';
import { playerFacts } from '../stats/rawFacts';
import { memoryDb, type Row } from '../testing/memoryDb';
import { type MoveRoundsOptions, moveRounds } from './moveRounds';
import type { SameAccount } from './sameAccounts';

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('./sameAccounts', () => ({ SAME_ACCOUNTS: list }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

const NIGHT = new Date('2026-12-28T04:15:00Z');
const LONG_AGO = '2026-10-06T20:00:00+00:00';

/** Who sat in each round. The old account played o1 to o3, the main one m1 and m2, Ana all of them. */
const ROUNDS: Record<string, string[]> = {
  o1: ['old', 'ana'],
  o2: ['old', 'ana'],
  o3: ['old', 'ana'],
  m1: ['main', 'ana'],
  m2: ['main', 'ana'],
};

/** A database after its last fold, so every Rating already says 1000 plus that account's rounds. */
function night(rounds: Record<string, Record<string, string[]>> = { grp: ROUNDS }) {
  const games = Object.entries(rounds).flatMap(([group, ids]) =>
    Object.entries(ids).map(([id, seats]) => ({ group, id, seats })),
  );
  const players = [...new Set(['old', 'main', 'ana', ...games.flatMap(({ seats }) => seats)])];
  const db = memoryDb({
    players: players.map((puuid) => ({ id: `id-${puuid}`, puuid })),
    groups: Object.keys(rounds).map((id) => ({ id, ratings_since: null })),
    games: games.map(({ group, id }) => ({
      id,
      group_id: group,
      started_at: LONG_AGO,
      created_at: LONG_AGO,
    })),
    game_facts: games.map(({ id, seats }) => ({
      game_id: id,
      facts_version: 1,
      facts: { bans: [], byPuuid: Object.fromEntries(seats.map((puuid) => [puuid, playerFacts()])) },
    })),
    game_players: games.flatMap(({ group, id, seats }) =>
      seats.map((puuid) => ({ game_id: id, group_id: group, player_id: `id-${puuid}`, r_after: null })),
    ),
    group_memberships: Object.keys(rounds).flatMap((group) =>
      ['old', 'ana'].map((puuid) => ({ group_id: group, player_id: `id-${puuid}`, role: 'member' })),
    ),
  });
  for (const group of Object.keys(rounds)) fold(db, group);
  db.calls.length = 0;
  return db;
}
type Night = ReturnType<typeof night>;

/** Stands in for the fold: every row is rated, and a Rating is 1000 plus the rounds this account has here. */
function fold(db: Night, group: string): RebuildResult {
  const mine = (db.tables.game_players ?? []).filter((row) => row.group_id === group);
  for (const row of mine) row.r_after = 1;
  for (const player of new Set(mine.map((row) => row.player_id))) {
    const ratings = (db.tables.ratings ?? []).filter(
      (row) => row.group_id !== group || row.player_id !== player,
    );
    const rounds = mine.filter((row) => row.player_id === player).length;
    db.tables.ratings = [...ratings, { group_id: group, player_id: player, r: 1000 + rounds }];
  }
  return { ok: true, report: { problems: [] } } as unknown as RebuildResult;
}

const run = (db: Night, options: Partial<MoveRoundsOptions> = {}) =>
  moveRounds(db.client, {
    elapsedMs: () => 0,
    startBudgetMs: 30_000,
    now: NIGHT,
    rebuild: async (_, group) => fold(db, group),
    ...options,
  });

const text = (rows: Row[] | undefined, print: (row: Row) => string) => (rows ?? []).map(print).sort();
/** `o1 main`: whose row each round has, and `main 1005`: everybody's Rating. */
const seats = (db: Night, group = 'grp') =>
  text(
    db.tables.game_players?.filter((row) => row.group_id === group && row.player_id !== 'id-ana'),
    (row) => `${row.game_id} ${String(row.player_id).slice(3)}`,
  );
const ratings = (db: Night, group = 'grp') =>
  text(
    db.tables.ratings?.filter((row) => row.group_id === group),
    (row) => `${String(row.player_id).slice(3)} ${row.r}`,
  );
const everything = (db: Night) => JSON.parse(JSON.stringify([seats(db), ratings(db)]));
const writes = (db: Night) => db.calls.filter((call) => !call.endsWith('select'));

const MOVED = [
  ['m1 main', 'm2 main', 'o1 main', 'o2 main', 'o3 main'],
  ['ana 1005', 'main 1005'],
];

describe('moveRounds', () => {
  beforeEach(() => {
    list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: true });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives the main account every round of the old one, and takes the old one off the Board', async () => {
    const db = night();
    expect(everything(db)).toEqual([
      ['m1 main', 'm2 main', 'o1 old', 'o2 old', 'o3 old'],
      ['ana 1005', 'main 1002', 'old 1003'],
    ]);
    const live = new LiveChanges();
    expect(await run(db, { live })).toEqual([{ groupId: 'grp', status: 'moved', rounds: 3, reason: null }]);
    expect(everything(db)).toEqual(MOVED);
    expect([...live.groups]).toEqual([['grp', 'ratings']]);
    // The account itself stays: its player row, and its place among the members.
    expect(db.tables.players).toHaveLength(3);
    expect(text(db.tables.group_memberships, (row) => String(row.player_id))).toContain('id-old');
  });

  it('has nothing to do the next night: three small reads and no write', async () => {
    const db = night();
    await run(db);
    db.calls.length = 0;
    expect(await run(db)).toEqual([]);
    expect(db.calls).toEqual(['players select', 'game_players select', 'ratings select']);
    expect(everything(db)).toEqual(MOVED);
  });

  it('leaves both rows of a round both accounts sat in', async () => {
    const db = night({ grp: { ...ROUNDS, both: ['old', 'main'] } });
    expect(await run(db)).toMatchObject([{ status: 'moved', rounds: 3 }]);
    expect(seats(db)).toContain('both main');
    expect(seats(db)).toContain('both old');
    expect(ratings(db)).toEqual(['ana 1005', 'main 1006', 'old 1001']);
    expect(await run(db)).toEqual([]);
  });

  it.each([
    ['a live lobby', { lobbies: [{ id: 'l1', group_id: 'grp', status: 'open' }] }],
    [
      'a round from ten minutes ago',
      { games: [{ id: 'new', group_id: 'grp', lcu_game_id: 9, created_at: '2026-12-28T04:05:00.000Z' }] },
    ],
    [
      'the running daily game being about one of the rounds',
      {
        daily_mysteries: [
          { group_id: 'grp', game_id: 'o2', mystery_player_id: 'id-old', expires_at: '2026-12-29T04:00:00Z' },
        ],
      },
    ],
  ])('waits a night because of %s, and writes nothing', async (_, rows) => {
    const db = night();
    for (const [table, more] of Object.entries(rows)) {
      db.tables[table] = [...(db.tables[table] ?? []), ...more];
    }
    const before = everything(db);
    expect(await run(db)).toMatchObject([{ groupId: 'grp', status: 'blocked', rounds: 0 }]);
    expect(writes(db)).toEqual([]);
    expect(everything(db)).toEqual(before);
  });

  it('does not wait for a daily game that is over, or about somebody else', async () => {
    const db = night();
    const daily = { group_id: 'grp', game_id: 'o2', expires_at: '2026-12-29T04:00:00Z' };
    db.tables.daily_mysteries = [
      { ...daily, mystery_player_id: 'id-ana' },
      { ...daily, mystery_player_id: 'id-old', expires_at: '2026-12-28T04:00:00Z' },
    ];
    expect(await run(db)).toMatchObject([{ status: 'moved' }]);
  });

  it('puts every row and every Rating back when the fold throws, and does it the next night', async () => {
    const db = night();
    const before = everything(db);
    let folds = 0;
    const rebuild = async (_: unknown, group: string) => {
      folds += 1;
      // It throws after it has written, the worst moment.
      const result = fold(db, group);
      if (folds === 1) throw new Error('database down');
      return result;
    };
    expect(await run(db, { rebuild })).toMatchObject([{ status: 'failed', rounds: 0 }]);
    expect(folds).toBe(2);
    expect(everything(db)).toEqual(before);
    expect(await run(db)).toMatchObject([{ status: 'moved', rounds: 3 }]);
    expect(everything(db)).toEqual(MOVED);
  });

  it('runs a fenced fold again twice, then puts everything back', async () => {
    const db = night();
    const before = everything(db);
    let folds = 0;
    const rebuild = async (_: unknown, group: string) => {
      folds += 1;
      const result = fold(db, group);
      return folds <= 3
        ? { ok: false as const, code: 'fence' as const, message: 'again', report: null }
        : result;
    };
    expect(await run(db, { rebuild })).toEqual([
      { groupId: 'grp', status: 'fenced', rounds: 0, reason: 'again' },
    ]);
    expect(folds).toBe(4);
    expect(everything(db)).toEqual(before);
  });

  it('puts back the part that moved when the rest does not', async () => {
    const many = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`o${index}`, ['old', 'ana']]));
    const db = night({ grp: { ...many, m1: ['main', 'ana'] } });
    const before = everything(db);
    db.fail('game_players update', { skip: 1 });
    expect(await run(db)).toMatchObject([{ status: 'failed', rounds: 0 }]);
    expect(everything(db)).toEqual(before);
    expect(await run(db)).toMatchObject([{ status: 'moved', rounds: 100 }]);
    expect(ratings(db)).toEqual(['ana 1101', 'main 1101']);
  });

  it('finishes a move that was cut off before its fold', async () => {
    const db = night();
    // The rows moved and the function was stopped: nothing was folded, the old Rating is still there.
    for (const row of db.tables.game_players ?? []) if (row.player_id === 'id-old') row.player_id = 'id-main';
    expect(await run(db)).toEqual([{ groupId: 'grp', status: 'moved', rounds: 0, reason: null }]);
    expect(everything(db)).toEqual(MOVED);
    expect(await run(db)).toEqual([]);
  });

  it('lets one of two runs at the same moment have the rounds, and the other one stops', async () => {
    const db = night();
    let folds = 0;
    const rebuild = async (_: unknown, group: string) => {
      folds += 1;
      return fold(db, group);
    };
    const both = await Promise.all([run(db, { rebuild }), run(db, { rebuild, onlyWaiting: true })]);
    expect(both.flat().map(({ status, rounds }) => `${status} ${rounds}`)).toEqual(['moved 3', 'deferred 0']);
    expect(folds).toBe(1);
    expect(everything(db)).toEqual(MOVED);
  });

  it('leaves a move without its fold alone when it was asked for waiting rounds only', async () => {
    const db = night();
    for (const row of db.tables.game_players ?? []) if (row.player_id === 'id-old') row.player_id = 'id-main';
    expect(await run(db, { onlyWaiting: true })).toEqual([]);
    expect(writes(db)).toEqual([]);
    expect(await run(db)).toMatchObject([{ status: 'moved', rounds: 0 }]);
    expect(everything(db)).toEqual(MOVED);
  });

  it('starts nothing once the run is out of time', async () => {
    const db = night();
    const before = everything(db);
    expect(await run(db, { elapsedMs: () => 30_000 })).toMatchObject([{ status: 'deferred', rounds: 0 }]);
    expect(writes(db)).toEqual([]);
    expect(everything(db)).toEqual(before);
  });

  it('does every group on its own, and makes the main account a member where it was not', async () => {
    const db = night({ grp: ROUNDS, two: { x1: ['old', 'ana'], x2: ['ana'] } });
    db.tables.lobbies = [{ id: 'l1', group_id: 'grp', status: 'in_game' }];
    expect(await run(db)).toMatchObject([
      { groupId: 'grp', status: 'blocked', rounds: 0 },
      { groupId: 'two', status: 'moved', rounds: 1 },
    ]);
    expect(ratings(db)).toContain('old 1003');
    expect(ratings(db, 'two')).toEqual(['ana 1002', 'main 1001']);
    expect(db.tables.group_memberships).toContainEqual({
      group_id: 'two',
      player_id: 'id-main',
      role: 'member',
    });
    db.tables.lobbies = [];
    expect(await run(db)).toMatchObject([{ groupId: 'grp', status: 'moved', rounds: 3 }]);
    expect(everything(db)).toEqual(MOVED);
  });

  it('says so and carries on when the database does not answer', async () => {
    const db = night();
    const before = everything(db);
    db.fail('ratings select');
    expect(await run(db)).toEqual([]);
    expect(console.error).toHaveBeenCalled();
    expect(everything(db)).toEqual(before);
  });

  it('touches nobody without an entry, or when one of the two never played here', async () => {
    const db = night();
    db.tables.players = db.tables.players?.filter((row) => row.puuid !== 'main') ?? [];
    expect(await run(db)).toEqual([]);
    list.length = 0;
    db.calls.length = 0;
    expect(await run(db)).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  describe('a second entry, with the first one long done', () => {
    const FIRST = { from: sha('old'), to: sha('main'), together: true };
    const SECOND = { from: sha('old2'), to: sha('main2'), together: true };
    /** Two rounds of the second person's old account, one of them against the first person, and one of the main one. */
    const TWO = { ...ROUNDS, p1: ['old2', 'ana'], p2: ['old2', 'main'], q1: ['main2', 'ana'] };
    const FIRST_DONE = ['m1 main', 'm2 main', 'o1 main', 'o2 main', 'o3 main', 'p2 main'];
    const WAITING = [
      [...FIRST_DONE, 'p1 old2', 'p2 old2', 'q1 main2'].sort(),
      ['ana 1007', 'main 1006', 'main2 1001', 'old2 1002'],
    ];
    const BOTH_DONE = [
      [...FIRST_DONE, 'p1 main2', 'p2 main2', 'q1 main2'].sort(),
      ['ana 1007', 'main 1006', 'main2 1003'],
    ];

    /** The first person's rounds moved days ago, then the second entry came. */
    async function laterOn() {
      const db = night({ grp: TWO });
      await run(db);
      expect(everything(db)).toEqual(WAITING);
      list.push(SECOND);
      db.calls.length = 0;
      return db;
    }

    it('moves the second person’s rounds with the first visit, and nothing at all with the next', async () => {
      const db = await laterOn();
      const visit = () => run(db, { onlyWaiting: true });
      expect(await visit()).toEqual([{ groupId: 'grp', status: 'moved', rounds: 2, reason: null }]);
      expect(everything(db)).toEqual(BOTH_DONE);
      // One hand-over, the second person's: the first entry had nothing to give.
      expect(writes(db)).toEqual(['group_memberships upsert', 'game_players update', 'ratings delete']);

      db.calls.length = 0;
      expect(await visit()).toEqual([]);
      expect(db.calls).toEqual([
        'players select',
        ...['game_players select', 'ratings select'],
        ...['game_players select', 'ratings select'],
      ]);
      expect(everything(db)).toEqual(BOTH_DONE);
    });

    it('does the same in the daily rebuild, when no visit came first', async () => {
      const db = await laterOn();
      expect(await run(db)).toEqual([{ groupId: 'grp', status: 'moved', rounds: 2, reason: null }]);
      expect(everything(db)).toEqual(BOTH_DONE);
      expect(await run(db)).toEqual([]);
    });

    it('waits for a quiet moment without touching the first person', async () => {
      const db = await laterOn();
      db.tables.lobbies = [{ id: 'l1', group_id: 'grp', status: 'open' }];
      expect(await run(db, { onlyWaiting: true })).toMatchObject([{ status: 'blocked', rounds: 0 }]);
      expect(writes(db)).toEqual([]);
      expect(everything(db)).toEqual(WAITING);
    });

    it('gives either of them their old account back, and leaves the other as they are', async () => {
      const db = await laterOn();
      await run(db);
      list.splice(0, list.length, FIRST, { ...SECOND, together: false });
      expect(await run(db)).toEqual([{ groupId: 'grp', status: 'returned', rounds: 2, reason: null }]);
      expect(everything(db)).toEqual(WAITING);
      expect(await run(db)).toEqual([]);

      list.splice(0, list.length, { ...FIRST, together: false }, SECOND);
      expect(await run(db)).toEqual([
        { groupId: 'grp', status: 'returned', rounds: 3, reason: null },
        { groupId: 'grp', status: 'moved', rounds: 2, reason: null },
      ]);
      expect(seats(db)).toEqual([
        'm1 main',
        'm2 main',
        'o1 old',
        'o2 old',
        'o3 old',
        'p1 main2',
        'p2 main',
        'p2 main2',
        'q1 main2',
      ]);
      expect(ratings(db)).toEqual(['ana 1007', 'main 1003', 'main2 1003', 'old 1003']);
      expect(await run(db)).toEqual([]);
    });
  });

  describe('the way back', () => {
    it('gives the old account its own rounds again, to the last Rating, and only those', async () => {
      const db = night();
      const before = everything(db);
      await run(db);
      expect(everything(db)).toEqual(MOVED);

      list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: false });
      expect(await run(db)).toEqual([{ groupId: 'grp', status: 'returned', rounds: 3, reason: null }]);
      expect(everything(db)).toEqual(before);
      db.calls.length = 0;
      expect(await run(db)).toEqual([]);
      expect(writes(db)).toEqual([]);
    });

    it('reads the stored block itself for a round without a facts row', async () => {
      const db = night();
      await run(db);
      db.tables.game_facts = db.tables.game_facts?.filter((row) => row.game_id !== 'o1') ?? [];
      const block = db.tables.games?.find((row) => row.id === 'o1') as Row;
      // The four paths the fallback selects, as PostgREST answers them.
      block.teams = [
        { teamId: 100, players: [{ puuid: 'old', stats: {} }] },
        { teamId: 200, players: [{ puuid: 'ana', stats: {} }] },
      ];
      list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: false });
      expect(await run(db)).toMatchObject([{ status: 'returned', rounds: 3 }]);
    });

    it('finishes a way back that was cut off before its fold', async () => {
      const db = night();
      const before = everything(db);
      await run(db);
      for (const row of db.tables.game_players ?? []) {
        if (String(row.game_id).startsWith('o') && row.player_id === 'id-main') row.player_id = 'id-old';
      }
      list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: false });
      expect(await run(db)).toEqual([{ groupId: 'grp', status: 'returned', rounds: 0, reason: null }]);
      expect(everything(db)).toEqual(before);
    });

    it('does not fold every night because of rounds from before a ratings reset', async () => {
      list.splice(0, list.length, { from: sha('old'), to: sha('main'), together: false });
      const db = night();
      db.tables.groups = [{ id: 'grp', ratings_since: '2026-11-01T00:00:00+00:00' }];
      db.tables.ratings = [];
      expect(await run(db)).toEqual([]);
      expect(writes(db)).toEqual([]);
    });
  });
});
