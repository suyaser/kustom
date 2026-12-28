import { createHash, randomUUID } from 'node:crypto';
import type { Database } from '@customs/db';
import { companionLobbyPayloadSchema } from '@customs/db/schemas';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mintCompanionToken } from '@/lib/companionAuth';
import { ingestLobby } from '@/lib/ingest/lobby';
import { ensurePlayers } from '@/lib/ingest/players';
import { rebuildRatings } from '@/lib/ingest/rebuild';
import { eogBody, testGameId, testPuuids } from '@/lib/testing/fixtures';
import { createTestGroups, deleteTestGroups, setTestMembership } from '@/lib/testing/groups';
import { resolveLocalStack } from '@/lib/testing/localStack';
import { rollForTest } from '@/lib/testing/roll';
import { installWriteRecorder } from '@/lib/testing/writeRecorder';
import type { SameAccount } from './sameAccounts';

/**
 * Two accounts of one person against the local stack: rounds played on both, through the real companion route,
 * become one record with the numbers that person would have had on one account all along (a second group where
 * they played every round on the main one says which), and come apart again.
 *
 * It touches only its own groups. Skipped, not failed, when the stack is not running (`pnpm db:start`).
 */

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('./sameAccounts', () => ({ SAME_ACCOUNTS: list }));

const stack = await resolveLocalStack();

if (stack === null) {
  describe.skip('one record for two accounts, against the local Supabase stack', () => {
    it('needs the local stack: run `pnpm db:start`', () => {
      expect(true).toBe(true);
    });
  });
} else {
  process.env.NEXT_PUBLIC_SUPABASE_URL = stack.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = stack.serviceRoleKey;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = stack.anonKey;
  process.env.BOOTSTRAP_ADMIN_PUUID = '';
  process.env.DISCORD_WEBHOOK_URL = '';

  const writes = installWriteRecorder(stack.url);
  const { POST: postGame } = await import('@/app/api/companion/game/route');
  const { readFightFacts } = await import('../fight/facts');
  const { loadGameDetail } = await import('../games/detail');
  const { moveRounds } = await import('./moveRounds');
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const db = createClient<Database>(stack.url, stack.serviceRoleKey, options);
  const anon = createClient<Database>(stack.url, stack.anonKey, options);

  const runId = randomUUID().slice(0, 8);
  const ten = testPuuids(runId);
  const old = ten[2] as string;
  const main = `it-${runId}-main`;
  const everyone = [...ten, main];
  const onMain = ten.map((puuid) => (puuid === old ? main : puuid));
  const both = ten.map((puuid, index) => (index === 7 ? main : puuid));
  const partyId = `it-${runId}-party`;
  const base = testGameId();
  const sha = (puuid: string) => createHash('sha256').update(puuid).digest('hex');
  const entry = (together: boolean): SameAccount => ({ from: sha(old), to: sha(main), together });
  const setList = (...entries: SameAccount[]) => list.splice(0, list.length, ...entries);

  type Key = 'apart' | 'truth' | 'shared';
  let groups: Record<Key, string> = { apart: '', truth: '', shared: '' };
  let ids: ReadonlyMap<string, string> = new Map();
  const tokens = new Map<string, string>();
  const used: number[] = [];

  /** One round through the companion's route. Its number is also its place in time. */
  async function play(
    group: Key,
    round: number,
    seats: readonly string[],
    more: { partyId?: string; roles?: readonly string[]; oldName?: string } = {},
  ) {
    const gameId = base + round + { apart: 0, truth: 100, shared: 200 }[group];
    if (!used.includes(gameId)) used.push(gameId);
    const body = eogBody({
      gameId,
      puuids: seats,
      partyId: more.partyId ?? null,
      winningSide: round % 3 === 0 ? 200 : 100,
      startedAt: `2026-09-0${round}T20:00:00.000Z`,
      durationS: 1_800 + round,
      performanceStats: true,
      ...(more.roles === undefined ? {} : { roles: more.roles }),
      raw: {
        gameMode: 'CLASSIC',
        teams: [100, 200].map((teamId, side) => ({
          teamId,
          players: seats.slice(side * 5, side * 5 + 5).map((puuid, index) => ({
            puuid,
            championName: `Champion of ${puuid}`,
            stats: {
              VISION_SCORE: 10 + (side * 5 + index) * 3,
              TOTAL_DAMAGE_SELF_MITIGATED: 5_000 + (side * 5 + index) * 750,
              TOTAL_DAMAGE_DEALT_TO_OBJECTIVES: 2_000 + (side * 5 + index) * 900,
            },
          })),
        })),
      },
    }) as { participants: Record<string, unknown>[] };
    const named = body.participants.map((one) =>
      one.puuid === old && more.oldName !== undefined
        ? { ...one, gameName: more.oldName, tagLine: 'TWO' }
        : one,
    );
    const response = await postGame(
      new Request('http://localhost/api/companion/game', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens.get(groups[group])}` },
        body: JSON.stringify({ ...body, participants: named }),
      }),
    );
    return { status: response.status, ...((await response.json()) as Record<string, unknown>) };
  }

  /** The ten in a custom lobby and a rolled draw for them, everybody a mid main: eight are filled. */
  async function draw(seats: readonly string[]) {
    await db.from('players').update({ main_role: 'mid', secondary_role: null }).in('puuid', everyone);
    const lobby = companionLobbyPayloadSchema.parse({
      partyId,
      lobbyName: 'customs night',
      members: seats.map((puuid, index) => ({
        puuid,
        gameName: `Player ${index}`,
        tagLine: 'EUW',
        summonerId: 3_000 + index,
        side: index < 5 ? 100 : 200,
        isSpectator: false,
      })),
    });
    const { lobbyId } = await ingestLobby(db, lobby, ids.get(ten[0] as string) ?? '', {
      groupId: groups.apart,
      now: new Date(),
    });
    const rolled = await rollForTest(db, lobbyId, { timeZone: 'Africa/Cairo' });
    if (rolled.outcome !== 'rolled') throw new Error('the lobby did not balance');
    const drawn = [...rolled.balance.split.blue, ...rolled.balance.split.red];
    return { seats: drawn.map((seat) => seat.puuid), roles: drawn.map((seat) => seat.role) };
  }

  /** The guard refuses rounds from the last fifteen minutes, and these were posted just now. */
  async function age() {
    const { error } = await db
      .from('games')
      .update({ created_at: new Date(Date.now() - 60 * 60_000).toISOString() })
      .in('lcu_game_id', used);
    if (error) throw new Error(error.message);
  }

  const who = (puuid: string) => (puuid === old ? 'old' : puuid === main ? 'main' : puuid.slice(-2));

  /** Round number to the ten who have a row in it, and who of them was marked as filled. */
  async function rowsOf(group: Key) {
    const { data, error } = await db
      .from('game_players')
      .select('counts_for_role_inference, games!inner(started_at), players!inner(puuid)')
      .eq('group_id', groups[group]);
    if (error) throw new Error(error.message);
    const rounds: Record<string, { seats: string[]; filled: string[] }> = {};
    for (const row of data) {
      rounds[row.games.started_at.slice(8, 10)] ??= { seats: [], filled: [] };
      const round = rounds[row.games.started_at.slice(8, 10)] as { seats: string[]; filled: string[] };
      round.seats.push(who(row.players.puuid));
      if (!row.counts_for_role_inference) round.filled.push(who(row.players.puuid));
    }
    for (const round of Object.values(rounds)) {
      round.seats.sort();
      round.filled.sort();
    }
    return rounds;
  }

  async function ratingsOf(group: Key) {
    const { data, error } = await db
      .from('ratings')
      .select('r, mu, sigma, games, wins, players!inner(puuid)')
      .eq('group_id', groups[group]);
    if (error) throw new Error(error.message);
    // Nine digits: two chains of the same fold drift apart in the last ones (`RATING_EPSILON`).
    const near = (value: number | null) => (value === null ? null : Number(value.toPrecision(9)));
    return Object.fromEntries(
      data.map(({ r, mu, sigma, games, wins, players }) => [
        who(players.puuid),
        { r: near(r), mu: near(mu), sigma: near(sigma), games, wins },
      ]),
    );
  }

  /** What a visitor sees of the played rounds, apart from the Ratings: every seat, and what the draw had posted. */
  async function pagesOf(group: Key) {
    const facts = await readFightFacts(anon, groups[group], 'Africa/Cairo');
    const fight = facts.rounds.map((round) =>
      round[6].map(([person, side, lane, champion, ...line]) =>
        [who(facts.people[person]?.[0] ?? ''), side, lane, champion, ...line.slice(0, 7)].join(' '),
      ),
    );
    const { data: games } = await db
      .from('games')
      .select('id')
      .eq('group_id', groups[group])
      .order('started_at');
    const pages = await Promise.all(
      (games ?? []).map(({ id: gameId }) =>
        loadGameDetail(anon, { gameId, groupId: groups[group], viewerPuuid: null, timeZone: 'Africa/Cairo' }),
      ),
    );
    return {
      fight,
      pages: pages.map((page) => ({
        seats: [...(page?.blue.seats ?? []), ...(page?.red.seats ?? [])].map((seat) =>
          [who(seat.puuid), seat.role, seat.champion, seat.kda, seat.goldLabel, seat.vision].join(' '),
        ),
        drawn: page?.receipt.kind === 'rolled' ? page.receipt.chosen.blueWinProb : null,
      })),
      drawnAs: pages[2]?.names[old],
    };
  }
  const asMain = (text: string) => text.replace(/"old /g, '"main ');

  /** What `rebuild-ratings --dry-run` would change now: nothing, when every number is the fold's. */
  async function drift(group: Key) {
    const result = await rebuildRatings(db, { groupId: groups[group], dryRun: true, force: true });
    if (!result.ok) throw new Error(result.message);
    const { gamePlayerRowsChanged, ratingRowsChanged, orphanRatings, fillFlagsReleased, problems } =
      result.report;
    return { gamePlayerRowsChanged, ratingRowsChanged, orphanRatings, fillFlagsReleased, problems };
  }
  const NO_DRIFT = {
    gamePlayerRowsChanged: 0,
    ratingRowsChanged: 0,
    orphanRatings: 0,
    fillFlagsReleased: 0,
    problems: [],
  };

  const run = (more: Partial<Parameters<typeof moveRounds>[1]> = {}) =>
    moveRounds(db, { elapsedMs: () => 0, startBudgetMs: 30_000, ...more });
  const line = (group: Key, status: string, rounds: number) =>
    expect.objectContaining({ groupId: groups[group], status, rounds });

  let filledInDraw: string[] = [];

  beforeAll(async () => {
    ids = await ensurePlayers(
      db,
      everyone.map((puuid) => ({
        puuid,
        gameName: puuid === main ? 'First' : `N ${who(puuid)}`,
        tagLine: 'ONE',
      })),
    );
    groups = await createTestGroups(db, runId, ['apart', 'truth', 'shared'] as const);
    for (const groupId of Object.values(groups)) {
      await setTestMembership(db, groupId, ids.get(ten[0] as string) ?? '', 'admin');
      const { token, tokenHash } = mintCompanionToken();
      const { error } = await db.from('companion_tokens').insert({
        group_id: groupId,
        player_id: ids.get(ten[0] as string) ?? '',
        token_hash: tokenHash,
        label: `it-${runId}-people`,
      });
      if (error) throw new Error(error.message);
      tokens.set(groupId, token);
    }

    // Nobody is on the list yet, as on every night before this shipped.
    await play('apart', 1, ten);
    await play('apart', 2, onMain);
    const third = await draw(ten);
    await play('apart', 3, third.seats, { partyId, roles: third.roles });
    await play('apart', 4, onMain);
    const thirdOnMain = third.seats.map((puuid) => (puuid === old ? main : puuid));
    await play('truth', 1, onMain);
    await play('truth', 2, onMain);
    await play('truth', 3, thirdOnMain, { roles: third.roles });
    await play('truth', 4, onMain);
    await play('shared', 1, ten);
    await play('shared', 2, both);
    filledInDraw = (await rowsOf('apart'))['03']?.filled ?? [];
  }, 60_000);

  afterAll(async () => {
    writes.restore();
    const problems: string[] = [];
    const attempt = async (what: string, step: () => PromiseLike<unknown>) => {
      try {
        const result = (await step()) as { error?: { message?: string } | null } | null;
        if (result?.error) problems.push(`${what}: ${result.error.message ?? 'failed'}`);
      } catch (thrown) {
        problems.push(`${what}: ${thrown instanceof Error ? thrown.message : String(thrown)}`);
      }
    };
    await attempt('daily games', () =>
      db.from('daily_mysteries').delete().in('group_id', Object.values(groups)),
    );
    await attempt('games', () => db.from('games').delete().in('lcu_game_id', used));
    await attempt('groups', () => deleteTestGroups(db, Object.values(groups)));
    await attempt('players', () => db.from('players').delete().in('puuid', everyone));
    if (problems.length > 0) throw new Error(`same accounts cleanup: ${problems.join('; ')}`);
  });

  describe('one record for two accounts, against the local Supabase stack', () => {
    it('starts with two people on the Board, and the draw of round three marked its fills', async () => {
      expect(Object.keys(await ratingsOf('apart'))).toHaveLength(11);
      expect(filledInDraw).toHaveLength(8);
      expect(await drift('apart')).toEqual(NO_DRIFT);
    });

    it('waits while the rounds are fresh', async () => {
      setList(entry(true));
      expect(await run()).toEqual(
        expect.arrayContaining([line('apart', 'blocked', 0), line('shared', 'blocked', 0)]),
      );
      await age();
    });

    it('waits for the running daily game about one of the rounds, and only in that group', async () => {
      const { data: game } = await db
        .from('games')
        .select('id')
        .eq('lcu_game_id', base + 1)
        .single();
      const { error } = await db.from('daily_mysteries').insert({
        group_id: groups.apart,
        game_id: game?.id ?? '',
        mystery_player_id: ids.get(old) ?? '',
        suspect_ids: [ids.get(old) ?? '', ids.get(main) ?? ''],
        category: 'ghost',
        challenge_number: 1,
        day: '2026-09-01',
        hook: {},
        interesting_score: 1,
        active_from: new Date(Date.now() - 60_000).toISOString(),
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      });
      if (error) throw new Error(error.message);

      const lines = await run();
      expect(lines).toEqual(
        expect.arrayContaining([line('apart', 'blocked', 0), line('shared', 'moved', 1)]),
      );
      // The round both sat in was two people's: the old account keeps its row there, and a Rating.
      const shared = await rowsOf('shared');
      expect(shared['01']?.seats).toContain('main');
      expect(shared['02']?.seats).toEqual(expect.arrayContaining(['main', 'old']));
      expect((await ratingsOf('shared')).old).toMatchObject({ games: 1 });
      expect(await drift('shared')).toEqual(NO_DRIFT);
      await db.from('daily_mysteries').delete().eq('group_id', groups.apart);
    });

    it('puts everything back when the fold fails after it has written', async () => {
      const before = { rows: await rowsOf('apart'), ratings: await ratingsOf('apart') };
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      let folds = 0;
      const lines = await run({
        rebuild: async (client, groupId) => {
          folds += 1;
          const result = await rebuildRatings(client, { groupId, force: true });
          if (folds === 1) throw new Error('cut off');
          return result;
        },
      });
      error.mockRestore();
      expect(lines).toEqual([line('apart', 'failed', 0)]);
      expect(folds).toBe(2);
      expect({ rows: await rowsOf('apart'), ratings: await ratingsOf('apart') }).toEqual(before);
      expect(await drift('apart')).toEqual(NO_DRIFT);
    });

    it('makes one record, with the numbers of somebody who only ever had one account', async () => {
      const before = await pagesOf('apart');
      expect(before.pages.map(({ drawn }) => drawn === null)).toEqual([true, true, false, true]);
      expect(await run()).toEqual([line('apart', 'moved', 2)]);

      // Every page of every round is what it was, with one name in place of the other: the champion, the lane
      // and the stats only the stored block has, and the odds that were posted for that draw.
      const after = await pagesOf('apart');
      expect(JSON.stringify([before.fight, before.pages])).toContain('"old ');
      expect([after.fight, after.pages]).toEqual(
        JSON.parse(asMain(JSON.stringify([before.fight, before.pages]))),
      );
      expect([before.drawnAs, after.drawnAs]).toEqual(['Player 2', 'First']);

      const rounds = await rowsOf('apart');
      for (const round of ['01', '02', '03', '04']) {
        expect(rounds[round]?.seats).toHaveLength(10);
        expect(rounds[round]?.seats).toContain('main');
        expect(rounds[round]?.seats).not.toContain('old');
      }
      expect(await ratingsOf('apart')).toEqual(await ratingsOf('truth'));
      expect(await drift('apart')).toEqual(NO_DRIFT);
      // The draw still names the old account, and nobody's fill mark is lost over it.
      expect(rounds['03']?.filled).toEqual(
        filledInDraw.map((name) => (name === 'old' ? 'main' : name)).sort(),
      );
    });

    it('has nothing left to do, and writes nothing', async () => {
      const mark = writes.mark();
      expect(await run()).toEqual([]);
      expect(writes.since(mark)).toEqual([]);
    });

    it('shows the page one person, and where the old link leads', async () => {
      const facts = await readFightFacts(anon, groups.apart, 'Africa/Cairo');
      expect(facts.rounds).toHaveLength(4);
      expect(facts.people).toHaveLength(10);
      const one = facts.people.find(([puuid]) => puuid === main);
      expect(one?.[1]).toBe('First');
      expect((one?.[4] ?? 0) + (one?.[5] ?? 0)).toBe(4);
      expect(facts.people.some(([puuid]) => puuid === old)).toBe(false);
      expect(facts.same).toEqual([[old, main]]);
      expect((await readFightFacts(anon, groups.truth, 'Africa/Cairo')).same).toBeUndefined();
    });

    it('takes a repeated post of a moved round as the no-op it is', async () => {
      const before = await rowsOf('apart');
      expect(await play('apart', 1, ten)).toMatchObject({ status: 200, created: false, participants: 10 });
      expect(await rowsOf('apart')).toEqual(before);
    });

    it('writes a new round on the old account for the main one, and rates it so', async () => {
      const fifth = await draw(ten);
      const played = await play('apart', 5, fifth.seats, { partyId, roles: fifth.roles, oldName: 'Second' });
      expect(played).toMatchObject({ status: 200, created: true, rated: true, participants: 10 });
      await play(
        'truth',
        5,
        fifth.seats.map((puuid) => (puuid === old ? main : puuid)),
        { roles: fifth.roles },
      );
      const rounds = await rowsOf('apart');
      expect(rounds['05']?.seats).toContain('main');
      expect(rounds['05']?.seats).not.toContain('old');
      expect(rounds['05']?.filled).toHaveLength(8);
      expect(await ratingsOf('apart')).toEqual(await ratingsOf('truth'));

      const { data } = await db.from('players').select('puuid, game_name, tag_line').in('puuid', [old, main]);
      expect(data).toEqual(
        expect.arrayContaining([
          { puuid: old, game_name: 'Second', tag_line: 'TWO' },
          { puuid: main, game_name: 'First', tag_line: 'ONE' },
        ]),
      );
      expect(await run()).toEqual([]);
    });

    it('gives the old account exactly its own rounds back', async () => {
      await age();
      setList(entry(false));
      expect(await run()).toEqual(
        expect.arrayContaining([line('apart', 'returned', 3), line('shared', 'returned', 1)]),
      );
      const rounds = await rowsOf('apart');
      const holder = Object.fromEntries(
        Object.entries(rounds).map(([round, { seats }]) => [
          round,
          seats.filter((name) => /old|main/.test(name)),
        ]),
      );
      expect(holder).toEqual({ '01': ['old'], '02': ['main'], '03': ['old'], '04': ['main'], '05': ['old'] });
      expect(rounds['03']?.filled).toEqual(filledInDraw);
      const ratings = await ratingsOf('apart');
      expect([ratings.old?.games, ratings.main?.games]).toEqual([3, 2]);
      expect(await drift('apart')).toEqual(NO_DRIFT);
      expect(await drift('shared')).toEqual(NO_DRIFT);
      expect((await readFightFacts(anon, groups.apart, 'Africa/Cairo')).same).toBeUndefined();

      const mark = writes.mark();
      expect(await run()).toEqual([]);
      expect(writes.since(mark)).toEqual([]);
    });
  });
}
