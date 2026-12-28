import { createHash } from 'node:crypto';
import { SAME_ACCOUNTS, type SameAccount } from './sameAccounts';

/**
 * Who is the same person (`sameAccounts.ts`), for the readers that put two sources side by side.
 *
 * After a move a round's row names the main account, while what was written that night (the end-of-game block,
 * the draw, the kickoff record) still names the account that played. Those comparisons ask here. Server only:
 * it hashes with `node:crypto`.
 */

const hashes = new Map<string, string>();

/** The SHA-256 (hex) of a PUUID: how the list names an account. */
export function puuidHash(puuid: string): string {
  let hash = hashes.get(puuid);
  if (hash === undefined) {
    hash = createHash('sha256').update(puuid).digest('hex');
    hashes.set(puuid, hash);
  }
  return hash;
}

/** The entry of an account somebody no longer plays on; `null` for everybody else. */
export function oldAccount(puuid: string): SameAccount | null {
  return SAME_ACCOUNTS.find((entry) => entry.from === puuidHash(puuid)) ?? null;
}

/**
 * One key per person: the same for both accounts of somebody on the list, the PUUID itself for everybody else.
 * It does not ask whether the rounds are together: they are the same person either way.
 */
export function personKey(puuid: string): string {
  const entry = SAME_ACCOUNTS.find(({ from, to }) => from === puuidHash(puuid) || to === puuidHash(puuid));
  return entry?.to ?? puuid;
}

/** The entry of `list` for this account, else the one for the same person's other account. */
export function ofPerson<T extends { puuid: string }>(list: readonly T[], puuid: string): T | undefined {
  return (
    list.find((item) => item.puuid === puuid) ??
    list.find((item) => personKey(item.puuid) === personKey(puuid))
  );
}

/** Of these accounts, the pairs whose rounds are together: the old one first, then the main one. */
export function samePairs(puuids: readonly string[]): [old: string, main: string][] {
  const byHash = new Map(puuids.map((puuid) => [puuidHash(puuid), puuid]));
  return SAME_ACCOUNTS.flatMap((entry): [string, string][] => {
    const old = byHash.get(entry.from);
    const main = byHash.get(entry.to);
    return entry.together && old !== undefined && main !== undefined ? [[old, main]] : [];
  });
}
