import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { SameAccount } from '../people/sameAccounts';
import { oneRecord, type PackedPerson } from './facts';

/** Where the page leads somebody's old account (`Packed.same`), with a made-up list. */

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('../people/sameAccounts', () => ({ SAME_ACCOUNTS: list }));

describe('oneRecord', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const people = (...puuids: string[]) => puuids.map((puuid) => [puuid] as unknown as PackedPerson);
  const setTogether = (together: boolean) => {
    list.splice(0, list.length, { from: sha('old'), to: sha('main'), together });
  };

  it('leads the old account to the main one once the rounds have moved', () => {
    setTogether(true);
    expect(oneRecord(people('main', 'ana'), ['ana', 'old', 'main'])).toEqual({ same: [['old', 'main']] });
  });

  it('says nothing while the old account has rounds of its own, or none were ever played on the main one', () => {
    setTogether(true);
    expect(oneRecord(people('main', 'old'), ['old', 'main'])).toEqual({});
    expect(oneRecord(people('ana'), ['ana', 'old', 'main'])).toEqual({});
  });

  it('says nothing in a group that does not know the old account, on the way back, or without an entry', () => {
    setTogether(true);
    expect(oneRecord(people('main'), ['ana', 'main'])).toEqual({});
    setTogether(false);
    expect(oneRecord(people('main'), ['old', 'main'])).toEqual({});
    list.length = 0;
    expect(oneRecord(people('main'), ['old', 'main'])).toEqual({});
  });
});
