// What a tournament is doing at a moment, and what of it the small window shows then. Nothing in here knows a screen or a name.
import type { CupMatch, CupView } from '../../../packages/core/src/duel/cup-model';

const MIN = 60_000,
  HOUR = 60 * MIN,
  /** So long before the start the window opens on it, when no 5v5 is going on. */
  SOON = HOUR,
  /** Whoever won it stays in front for so long, and can be turned to for the rest of that night. */
  FRESH = 30 * MIN,
  KEPT = 12 * HOUR,
  /** How a match went stays on its card for so long. */
  TOLD = 12_000;

/** The matches that are being picked for or played, in the order of the bracket. */
export const running = (cup: CupView): CupMatch[] =>
  cup.step === 'on' ? cup.matches.filter((match) => match.how === null && match.duel !== null) : [];
/** Matches that are not decided yet, the ones nobody is in yet among them. */
export const toGo = (cup: CupView): number => cup.matches.filter((match) => match.how === null).length;

/** The window has a side for it. One that was called off is gone at once. */
export const shown = (cup: CupView, now: number): boolean =>
  cup.step === 'open' || cup.step === 'on' || (cup.step === 'done' && now - cup.since < KEPT);
/** It is what everybody looks at now: it is on, it is about to start, or somebody has just won it. */
export const inFront = (cup: CupView, now: number): boolean =>
  cup.step === 'on' ||
  (cup.step === 'open' && cup.until !== null && cup.until - now < SOON) ||
  (cup.step === 'done' && now - cup.since < FRESH);

/** What stands beside the word "Cup" at the foot of the window. */
export function word(cup: CupView): string {
  if (cup.step === 'open') return `${cup.players.length} in`;
  if (cup.step === 'on') return `${running(cup).length || 'it is'} on`;
  return cup.won ? 'won' : 'over';
}

const justOver = (match: CupMatch, now: number): boolean =>
  match.duel !== null && match.at !== null && now - match.at < TOLD;
/** The posters over the bracket: what is on, whoever looks first. A match that has just been decided stays where it was for a moment, so that
 *  everybody sees how it went. */
export const posters = (cup: CupView, me: string | null, now: number): CupMatch[] => {
  const mine = ({ who }: CupMatch): number => Number(me !== null && (who.a === me || who.b === me)),
    on = running(cup);
  return cup.step === 'on'
    ? cup.matches
        .filter((match) => on.includes(match) || justOver(match, now))
        .sort((x, y) => mine(y) - mine(x) || x.no - y.no)
    : [];
};
/** Something about it changes within seconds: it is about to start, or a result is still up. */
export const busy = (cup: CupView, now: number): boolean =>
  cup.step === 'open'
    ? cup.until !== null && cup.until - now < 3 * MIN
    : cup.step === 'on' && cup.matches.some((match) => justOver(match, now - 2000));
