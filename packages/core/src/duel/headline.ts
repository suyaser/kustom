import type { DuelEnd, DuelPlayedCard } from './model';

/**
 * One headline per result, made from what really happened. Playful, never mean: the joke is on the lane, the crown or
 * the odds, and whoever lost can laugh about it too.
 *
 * `{W}` and `{L}` are the winner and the loser, `{WC}` and `{LC}` what they played; the page puts the names in.
 * Which line it is depends on the duel's own id, so everybody reads the same one, for good.
 */
export interface DuelStory {
  id: string;
  way: DuelEnd;
  plays: DuelPlayedCard;
  /** Took it from the king, picked it up when nobody had it, or kept it. */
  crown: 'taken' | 'found' | 'kept' | null;
  /** How often this king has kept it by now, and for how many whole days the old one had it. */
  defenses: number;
  days: number;
  /** Games of the winner and of the loser. */
  games: readonly [number, number];
  /** How far the loser stood above the winner before it. */
  gap: number;
  /** Wins in a row, this one included. */
  run: number;
  /** Wins in a row that ended here, and losses in a row that ended here. */
  ended: number;
  slump: number;
  /** `won`: whoever asked for revenge got it. */
  revenge: 'won' | 'lost' | null;
  /** The score between the two, winner first, this one included. */
  between: readonly [number, number];
  /** The first duel anybody finished here. */
  first: boolean;
  /** Length of the game, when the PC app saw it. */
  seconds: number | null;
}

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** The lines that fit, the rarest thing that happened first. */
export function headlinesFor(s: DuelStory): string[] {
  const [w, l] = s.between;
  const three = s.games[1] > 0;
  if (s.first && s.crown === null)
    return [
      'The first Rift Duel ever goes to {W}.',
      'History is made. {W} wins the first duel in this house.',
    ];
  if (s.crown === 'taken')
    return [
      'The king is gone. Long live {W}.',
      '{W} takes the crown. {L} keeps the memories.',
      ...(three
        ? ['It took three games. The crown has a new head: {W}.']
        : ['Two games, no debate. {W} is king.']),
      ...(s.days > 1 ? [`{L} was king for ${s.days} days. Then came {W}.`] : []),
    ];
  if (s.crown === 'found')
    return [
      'The crown was lying around. {W} picked it up.',
      '{W} is king. Somebody had to be.',
      'An empty throne, two people, one chair. {W} sits.',
    ];
  if (s.crown === 'kept')
    return [
      '{L} came for the crown. {W} said no.',
      'Still the king: {W}.',
      '{L} got a very close look at the crown. It stays with {W}.',
      ...(s.defenses > 1 ? [`${s.defenses} came, ${s.defenses} left. {W} is still king.`] : []),
      ...(three ? ['Three games, one crown, same king. {W} keeps it.'] : []),
    ];
  if (s.ended >= 3)
    return [
      `{L} had won ${s.ended} in a row. Then came {W}.`,
      `${s.ended} wins in a row, and the bus stops at {W}.`,
      `{W} ends it: {L} was on ${s.ended} straight.`,
    ];
  if (s.gap >= 75)
    return [
      `{W} stood ${s.gap} points below {L}. Stood.`,
      `Nobody told {W} that {L} is ${s.gap} points better.`,
      `${s.gap} points between them, and the wrong one won. {W} does not mind.`,
    ];
  if (s.revenge === 'won')
    return [
      '{W} asked for revenge and got it.',
      'Same card, other ending. {W} gets even.',
      '{W} went home, thought about it, came back and won.',
    ];
  if (s.revenge === 'lost')
    return [
      '{L} wanted revenge. {W} had other plans.',
      'The rematch looks a lot like the first one. {W} again.',
      'Revenge is postponed. {W} wins that one too.',
    ];
  if (s.run >= 3)
    return [
      `{W} makes it ${s.run} in a row.`,
      `That is ${s.run} in a row. Who wants to try {W} next?`,
      `Somebody stop {W}. ${s.run} in a row now.`,
      `{W} is on ${s.run} straight and still queueing.`,
    ];
  if (s.slump >= 3)
    return [
      `${s.slump} losses in a row, and then this. {W} is back.`,
      '{W} remembers how it works. Welcome back.',
      `After ${s.slump} losses the drought is over. It rains on {L}.`,
    ];
  if (w === l && w > 1)
    return [`{W} makes it ${w} all against {L}.`, `${w} to ${l}. {W} and {L} can start again from zero.`];
  if (l === 0 && w >= 3)
    return [
      `{W} against {L}: ${w} to 0 now.`,
      `${w} to 0. {L} is collecting experience, {W} is collecting wins.`,
    ];

  const lines: string[] = [];
  if (s.plays === 'mirror')
    lines.push(
      'Two of {WC} walked into mid. {W} walked out.',
      'Same champion, other hands. {W} wins the {WC} mirror.',
      'There can only be one {WC}. It is {W}.',
    );
  if (s.plays === 'choice')
    lines.push(
      '{L} picked {WC} for {W}. That was the mistake.',
      '{W} got {WC} as a punishment and won with it.',
      '{L}, next time do not hand {W} {WC}.',
    );
  if (s.plays === 'roulette')
    lines.push(
      'Out of three champions {W} took {WC}. Good call.',
      'The site dealt {WC}. {W} said thank you.',
      'Luck gave {W} {WC}. The rest was {W}.',
    );
  if (lines.length) return lines;

  if (s.way === 'blood')
    return [
      'One kill was enough. {WC} beats {LC}.',
      'First blood, last blood. {W} wins.',
      '{L} blinked. {W} did not.',
      '{W} needed one kill and took it.',
      '{LC} went in. {WC} was already there.',
      '{W} on {WC}: one fight, one winner.',
    ];
  if (s.way === 'tower')
    return [
      '{W} took the tower. {L} took notes.',
      'The tower fell before {L} did.',
      '{WC} knocked on the tower until it opened.',
      'No kill, no problem. {W} takes the tower.',
      '{W} came for the bricks and left with the duel.',
    ];
  if (s.way === 'cs')
    return [
      '100 minions gave their lives for {W}.',
      '{W} farmed the win. Literally.',
      '{W} came for the minions and left with the duel.',
      'First to 100 CS: {W}. The minions had no chance.',
      ...(s.seconds ? [`100 minions in ${clock(s.seconds)}. {W} had a plan.`] : []),
    ];
  return ['{L} had somewhere to be. {W} takes it.', '{W} stayed longer. That counts.'];
}

/** The same duel always gets the same line. */
export function duelHeadline(story: DuelStory): string {
  const lines = headlinesFor(story);
  let n = 2_166_136_261;
  for (const c of story.id) n = Math.imul(n ^ c.charCodeAt(0), 16_777_619) >>> 0;
  return lines[n % lines.length] ?? '{W} wins.';
}

/** Two dodges and the crown is on the floor. `{L}` was the king. */
export function freeHeadline(id: string): string {
  const lines = [
    '{L} did not show up, twice. The crown is free.',
    'The throne is empty: two dodges and {L} is out.',
    '{L} left the crown on the table. First come, first served.',
  ];
  return lines[id.charCodeAt(0) % lines.length] ?? 'The crown is free.';
}

/** Somebody has won a tournament. `{W}` and `{L}` were in the final. `free`: nobody had to play it. */
export function cupHeadline(id: string, no: number, how: 'played' | 'host' | 'free'): string {
  const lines = {
    played: [
      `{W} wins Rift Cup ${no}. {L} had the best seat in the house.`,
      `Rift Cup ${no} goes home with {W}. {L} holds the door.`,
      'One cup, two hands. Both belong to {W}.',
      `Everybody signed up for Rift Cup ${no}. {W} came to win it.`,
    ],
    host: [`Rift Cup ${no} goes to {W}. A host had the last word.`],
    free: [`{W} wins Rift Cup ${no}. The final was over before it began.`],
  }[how];
  let n = 2_166_136_261;
  for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16_777_619) >>> 0;
  return lines[n % lines.length] ?? `{W} wins Rift Cup ${no}.`;
}
