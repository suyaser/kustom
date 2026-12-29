/**
 * People who played here under two League accounts and asked for one record.
 *
 * Accounts are the SHA-256 (hex) of the PUUID: this repo is public, and who is who is theirs to tell.
 *
 * - `together: true`: the nightly step (`moveRounds.ts`) moves the old account's rounds to the main one, and
 *   ingest writes any later round on the old account for the main one (`rowOwners.ts`).
 * - `together: false`: the way back. The next nightly step gives the old account its own rounds again. Take
 *   the entry out only after that: without it, a repeated post of a moved round would add an eleventh row.
 * - No entry: nothing happens to anybody.
 */
export interface SameAccount {
  /** The account they no longer play on. */
  from: string;
  /** The account that carries all their rounds. */
  to: string;
  together: boolean;
}

export const SAME_ACCOUNTS: readonly SameAccount[] = [
  {
    from: 'a2f6c5a1623084545aa6a8ff47cae8417316403200456762f5261bf12e91afcf',
    to: 'cd28f8275354e489259bf297ada232938ad1c94c2cacc118907c9af2edb3e408',
    together: true,
  },
  {
    from: 'f6e758c53e3b5682d6d62ad6b56fc0c7cfa7fd1a0c67ed18c81c97fcaf56998f',
    to: '4fe0ec7d7e465927a5a4768497a73edf1bda5cfca03f187c64986d88cf1584f6',
    together: true,
  },
];
