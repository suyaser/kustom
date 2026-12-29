import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ moveRounds: vi.fn(), invalidateGroup: vi.fn(), flushed: vi.fn() }));
vi.mock('./moveRounds', () => ({ moveRounds: mocks.moveRounds }));
vi.mock('../supabase', () => ({ getServiceClient: () => 'the database' }));
vi.mock('../cache/tags', () => ({ invalidateGroup: mocks.invalidateGroup }));
vi.mock('../live/bump', () => ({
  withLiveSignal: async (_: unknown, run: (live: string) => Promise<unknown>) => {
    try {
      return await run('live');
    } finally {
      mocks.flushed();
    }
  },
}));

/** A server that has just started. `visit` is one page view, with the work after its answer. */
async function server() {
  vi.resetModules();
  const { moveWaitingRounds, UNTIL } = await import('./moveWaiting');
  const { settleDetached } = await import('../afterResponse');
  const visit = async (headers: Record<string, string> = { host: 'kustom.example' }) => {
    moveWaitingRounds(new Request('https://a-server/fight', { headers }));
    await settleDetached();
  };
  return { visit, UNTIL };
}

describe('moveWaitingRounds', () => {
  // The first server reads every module behind it from the disk, which takes a slow machine longer than one test may.
  beforeAll(server, 60_000);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://kustom.example');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.moveRounds.mockReset().mockResolvedValue([]);
    mocks.invalidateGroup.mockReset();
    mocks.flushed.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('looks with the first visit of a server and never again there', async () => {
    const one = await server();
    await one.visit();
    await one.visit();
    expect(mocks.moveRounds).toHaveBeenCalledTimes(1);
    expect(mocks.moveRounds).toHaveBeenCalledWith(
      'the database',
      expect.objectContaining({ startBudgetMs: 30_000, live: 'live', onlyWaiting: true }),
    );
    expect(mocks.invalidateGroup).not.toHaveBeenCalled();
    await (await server()).visit();
    expect(mocks.moveRounds).toHaveBeenCalledTimes(2);
  });

  it('drops the cached numbers of the group it moved rounds in, and tells the open pages', async () => {
    mocks.moveRounds.mockResolvedValue([{ groupId: 'grp', status: 'moved', rounds: 5, reason: null }]);
    await (await server()).visit();
    expect(mocks.invalidateGroup.mock.calls).toEqual([['grp', ['stats', 'games']]]);
    expect(mocks.flushed).toHaveBeenCalledTimes(1);
  });

  it('does nothing at any other address, and still looks when the real one is asked for', async () => {
    const { visit } = await server();
    await visit({ host: 'kustom-git-a-branch.vercel.example' });
    await visit({ host: 'kustom.example', 'x-forwarded-host': 'kustom-git-a-branch.vercel.example' });
    await visit({});
    expect(mocks.moveRounds).not.toHaveBeenCalled();
    await visit({ host: '10.0.0.1', 'x-forwarded-host': 'kustom.example' });
    expect(mocks.moveRounds).toHaveBeenCalledTimes(1);
  });

  it('is over on 12 January', async () => {
    const { visit, UNTIL } = await server();
    expect(new Date(UNTIL).toISOString()).toBe('2027-01-12T00:00:00.000Z');
    vi.setSystemTime(UNTIL);
    await visit();
    expect(mocks.moveRounds).not.toHaveBeenCalled();
    vi.setSystemTime(UNTIL - 1);
    await visit();
    expect(mocks.moveRounds).toHaveBeenCalledTimes(1);
  });

  it('never fails a visit', async () => {
    mocks.moveRounds.mockRejectedValue(new Error('database down'));
    await expect((await server()).visit()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
