import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { SameAccount } from './sameAccounts';
import { ofPerson, oldAccount, personKey, puuidHash, samePairs } from './samePerson';

const list = vi.hoisted(() => [] as SameAccount[]);
vi.mock('./sameAccounts', () => ({ SAME_ACCOUNTS: list }));

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
list.push(
  { from: sha('old'), to: sha('main'), together: true },
  { from: sha('older'), to: sha('main'), together: true },
  { from: sha('apart-old'), to: sha('apart-main'), together: false },
);

describe('the list that ships', () => {
  it('names accounts by their SHA-256 only, and never one account in two roles', async () => {
    const { SAME_ACCOUNTS } = await vi.importActual<typeof import('./sameAccounts')>('./sameAccounts');
    for (const { from, to } of SAME_ACCOUNTS) {
      expect(from).toMatch(/^[0-9a-f]{64}$/);
      expect(to).toMatch(/^[0-9a-f]{64}$/);
    }
    const old = SAME_ACCOUNTS.map((entry) => entry.from);
    expect(new Set(old).size).toBe(old.length);
    expect(SAME_ACCOUNTS.filter((entry) => old.includes(entry.to))).toEqual([]);
  });
});

describe('samePerson', () => {
  it('hashes a PUUID the way the list was made', () => {
    expect(puuidHash('main')).toBe(sha('main'));
    expect(puuidHash('main')).toBe(sha('main'));
  });

  it('knows an old account, and nobody else', () => {
    expect(oldAccount('old')?.to).toBe(sha('main'));
    expect(oldAccount('main')).toBeNull();
    expect(oldAccount('stranger')).toBeNull();
  });

  it('gives all accounts of one person one key, and everybody else their own PUUID', () => {
    expect(personKey('old')).toBe(personKey('main'));
    expect(personKey('older')).toBe(personKey('main'));
    expect(personKey('apart-old')).toBe(personKey('apart-main'));
    expect(personKey('main')).not.toBe(personKey('apart-main'));
    expect(personKey('stranger')).toBe('stranger');
  });

  it('finds somebody under their own account first, then under their other one', () => {
    const seats = [
      { puuid: 'old', lane: 'mid' },
      { puuid: 'stranger', lane: 'top' },
    ];
    expect(ofPerson(seats, 'main')?.lane).toBe('mid');
    expect(ofPerson([...seats, { puuid: 'main', lane: 'adc' }], 'main')?.lane).toBe('adc');
    expect(ofPerson(seats, 'nobody')).toBeUndefined();
  });

  it('pairs only accounts whose rounds are together, and only when both are known', () => {
    expect(samePairs(['main', 'stranger', 'old', 'apart-old', 'apart-main'])).toEqual([['old', 'main']]);
    expect(samePairs(['old', 'stranger'])).toEqual([]);
  });
});
