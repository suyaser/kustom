import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { hasMoved } from './moved';

const viewer = vi.fn<() => Promise<unknown>>();
vi.mock('@/lib/viewer', () => ({ currentViewerState: () => viewer() }));

const OTHER = { ...ORIGINAL_GROUP, id: '00000000-0000-0000-0000-000000000002' };

beforeEach(() => viewer.mockReset());

describe('hasMoved', () => {
  it('leaves every other group its pages, and asks nobody who they are', async () => {
    expect(await hasMoved(OTHER, {})).toBe(false);
    expect(await hasMoved(OTHER, { host: '1' })).toBe(false);
    expect(viewer).not.toHaveBeenCalled();
  });

  it('sends everybody on in the original group, without a session read', async () => {
    expect(await hasMoved(ORIGINAL_GROUP, {})).toBe(true);
    expect(await hasMoved(ORIGINAL_GROUP, { host: '0' })).toBe(true);
    expect(viewer).not.toHaveBeenCalled();
  });

  it('keeps the page itself for whoever asks for it whole, without a session read', async () => {
    expect(await hasMoved(ORIGINAL_GROUP, { full: '1' })).toBe(false);
    expect(await hasMoved(ORIGINAL_GROUP, { classic: '1' })).toBe(false);
    expect(await hasMoved(ORIGINAL_GROUP, { full: '0', classic: ['1', '1'] })).toBe(true);
    expect(viewer).not.toHaveBeenCalled();
  });

  it('keeps the page itself for a host who asks for it, and for nobody else', async () => {
    viewer.mockResolvedValue({ kind: 'linked', puuid: 'a', isAdmin: true });
    expect(await hasMoved(ORIGINAL_GROUP, { host: '1' })).toBe(false);
    for (const other of [
      { kind: 'linked', puuid: 'a', isAdmin: false },
      { kind: 'unlinked' },
      { kind: 'anonymous' },
    ]) {
      viewer.mockResolvedValue(other);
      expect(await hasMoved(ORIGINAL_GROUP, { host: '1' })).toBe(true);
    }
  });
});
