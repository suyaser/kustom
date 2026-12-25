import type { RoleValue } from '@customs/db';

/**
 * The hall's shortest words: lanes, sides, and the line under a roll (docs/05-design.md 16.2, M24). Alone
 * in this file because the pieces that run in the browser say them too, and they must not bring the rest
 * of Tonight, or the database's schemas, along (`lib/clientGraph.test.ts`).
 */

/** A lane in a sentence: `You're Blue ADC.`, `You're Red mid.` */
export function laneSaid(role: RoleValue): string {
  return role === 'adc' ? 'ADC' : role;
}

/** A lane on its own, on a panel or a button. */
export const LANE_WORD: Record<RoleValue, string> = {
  top: 'Top',
  jungle: 'Jungle',
  mid: 'Mid',
  adc: 'ADC',
  support: 'Support',
};

/** The same, where five have to fit a phone. */
export const LANE_SHORT: Record<RoleValue, string> = { ...LANE_WORD, jungle: 'Jgl', support: 'Sup' };

export const SIDE_WORD = { blue: 'Blue', red: 'Red' } as const;

export const ROLLING_LINE = 'The bot is making the teams.';
