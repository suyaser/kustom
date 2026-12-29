import { describe, expect, it, vi } from 'vitest';
import { ingestEogGame } from '../ingest/game';
import type { ServiceClient } from '../supabase';
import { eogPayload } from '../testing/fixtures';
import { lockLobbyAtStart } from './lock';
import { applyModeRecord } from './record';

/**
 * The Mode card is for the next round, and one against one is none (2026-12-29): a host sets a rule for the five
 * against five, two people play a duel while the others are coming, and the rule is still there. The start lock, the
 * ingest and the record run as the game route runs them, over the few tables the card is in.
 */

const found = vi.hoisted(() => ({ match: {} }));
vi.mock('../cache/tags', () => ({ invalidateGroup: () => {} }));
vi.mock('../people/rowOwners', () => ({ rowOwners: async (_: unknown, _game: string, ids: unknown) => ids }));
vi.mock('../stats/gameFacts', () => ({ gameFactsInsert: () => ({}), writeGameFacts: async () => {} }));
vi.mock('../ingest/memberships', () => ({ BACKFILL_MIN_MEMBERS: 6, ensureMemberships: async () => {} }));
vi.mock('../ingest/players', () => ({
  ensurePlayers: async (_: unknown, players: { puuid: string }[]) =>
    new Map(players.map(({ puuid }) => [puuid, `player-${puuid}`])),
}));
vi.mock('../ingest/lobby', () => ({ selectGameLobby: async () => found.match }));

type Row = Record<string, unknown>;

const GROUP = 'group-1';
const COLUMNS = ['rule', 'class_tag', 'region_blue', 'region_red'] as const;
const MAGES = { pending_rule: 'class', pending_class_tag: 'Mage', rated_override: true };
const NOTHING = { pending_rule: null, pending_class_tag: null, rated_override: null };
const TWO = ['ann', 'bob'];
const TEN = Array.from({ length: 10 }, (_, n) => `p${n}`);

/** Tables in memory, and the two functions of `0047` that move a rule from the card to a lobby and back. */
function evening() {
  const card: Row = {
    group_id: GROUP,
    mode: 'normal',
    ...MAGES,
    pending_region_blue: null,
    pending_region_red: null,
    updated_at: '2026-12-10T18:00:00Z',
  };
  const tables: Record<string, Row[]> = { group_modes: [card], lobby_modes: [], lobbies: [], games: [] };
  const from = (table: string) => {
    tables[table] ??= [];
    const all = tables[table];
    let hit = all;
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        hit = hit.filter((row) => row[column] === value);
        return query;
      },
      upsert: (added: Row | Row[]) => {
        hit = [added].flat().map((row, n) => ({ id: `${table}-${all.length + n}`, ...row }));
        all.push(...hit);
        return query;
      },
      maybeSingle: async () => ({ data: hit[0] ?? null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: a supabase-js query is awaited as it is, so this one is too.
      then: (done: (answer: object) => unknown) =>
        Promise.resolve({ data: hit, count: hit.length, error: null }).then(done),
    };
    return query;
  };
  const rpc = async (name: string, args: Row) => {
    if (name === 'mode_take') {
      const lobby = tables.lobbies?.find(({ id }) => id === args.p_lobby_id) ?? {};
      for (const key of ['mode', ...COLUMNS, 'rated']) lobby[`lock_${key}`] = args[`p_lock_${key}`];
      lobby.locked_at = '2026-12-10T18:05:00Z';
      Object.assign(card, NOTHING);
      return { data: 'locked', error: null };
    }
    if (name !== 'mode_hand_back') throw new Error(`the card has no ${name} here`);
    for (const key of COLUMNS) card[`pending_${key}`] = args[`p_${key}`];
    card.rated_override = args.p_rated;
    return { data: true, error: null };
  };
  const client = { from, rpc } as unknown as ServiceClient;

  /** The game starts from a lobby with these people in it. Answers the lobby's id. */
  const start = async (who: readonly string[], watching: readonly string[] = []) => {
    const lobbyId = `lobby-${tables.lobbies?.length}`;
    tables.lobbies?.push({ id: lobbyId, lock_mode: null, lock_rule: null, lock_rated: null });
    tables.lobby_members = [...who, ...watching].map((player) => ({
      lobby_id: lobbyId,
      player_id: player,
      is_spectator: watching.includes(player),
    }));
    await lockLobbyAtStart(client, { lobbyId, groupId: GROUP, status: 'open', now: new Date() });
    return lobbyId;
  };
  /** Its end-of-game block comes in. Answers the stored game. */
  const end = async (who: readonly string[], lobbyId: string | null, durationS = 1_200) => {
    found.match =
      lobbyId === null
        ? { kind: 'none' }
        : { kind: 'matched', lobby: { id: lobbyId, groupId: GROUP, status: 'in_game' } };
    const gameId = 7_000_001 + (tables.games?.length ?? 0);
    const block = eogPayload({ gameId, puuids: [...who], durationS, raw: { gameMode: 'CLASSIC' } });
    const game = await ingestEogGame(client, block, { groupId: GROUP });
    if (game.outcome !== 'stored') throw new Error(game.outcome);
    await applyModeRecord(client, GROUP, game.modeRecord);
    return tables.games?.at(-1);
  };
  return { card, start, end, lobby: (id: string) => tables.lobbies?.find((row) => row.id === id) };
}

/** The round of ten that comes after it: it plays the rule and uses it up. */
async function theRoundGetsIt({ card, start, end }: ReturnType<typeof evening>) {
  expect(card).toMatchObject(MAGES);
  const lobby = await start(TEN);
  expect(card).toMatchObject(NOTHING);
  expect(await end(TEN, lobby)).toMatchObject({ rule: 'class', rule_class_tag: 'Mage', rated: true });
  expect(card).toMatchObject(NOTHING);
}

describe('a duel leaves the Mode card to the next round', () => {
  // Called off, over in ten minutes, and as long as a round.
  it.each([200, 600, 1_200])('after one that started and ended, %i seconds long', async (seconds) => {
    const night = evening();
    const lobby = await night.start(TWO, ['cat']);
    expect(night.lobby(lobby)?.lock_mode).toBeNull();
    const game = await night.end(TWO, lobby, seconds);
    expect(game).toMatchObject({ mode: 'normal', rule: null, rated: false, rule_checked: false });
    expect(game).not.toHaveProperty('voided_at');
    await theRoundGetsIt(night);
  });

  it('after one that both quit: there is no end-of-game block', async () => {
    const night = evening();
    const lobby = await night.start(TWO);
    expect(night.lobby(lobby)?.lock_mode).toBeNull();
    await theRoundGetsIt(night);
  });

  it('after one with no lobby row, and after one whose start nobody heard', async () => {
    const night = evening();
    expect(await night.end(TWO, null)).toMatchObject({ rule: null, rated: false });
    const lobby = await night.start(TWO);
    await night.end(TWO, lobby);
    await theRoundGetsIt(night);
  });

  it('gets back what a lobby of ten had taken before eight of them left', async () => {
    const night = evening();
    const lobby = await night.start(TEN);
    expect(night.card).toMatchObject(NOTHING);
    expect(await night.end(TWO, lobby)).toMatchObject({ rule: null, rated: false });
    await theRoundGetsIt(night);
  });

  it('a round of ten we only ever saw two of takes the rule at its end', async () => {
    const night = evening();
    const lobby = await night.start(TWO);
    expect(await night.end(TEN, lobby)).toMatchObject({ rule: 'class', rated: true });
    expect(night.card).toMatchObject(NOTHING);
  });
});
