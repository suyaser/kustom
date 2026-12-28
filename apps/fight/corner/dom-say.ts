// The dominators in the window and on tonight's page: who of the ten has the title of the very lane they stand in, what this round does to the title of your
// own lane, what a round was worth for you there, and which titles it has moved. The rule and every number come from `data/doms.ts`; here is only what gets said about it, in several lengths, the
// longest first. A lane that is a guess is never talked about, and nobody who only watches is ever called "you".
import { demo, LANES, LIVE, player, rounds, type Lane } from '../data/facts';
import { gain, movedIn, stake, titlesAt } from '../data/doms';
import { MINE } from '../data/me';
import { CERTAIN, lanePair, ME, PLAYING, RIVAL, type Seat } from '../night';
import { small } from '../ui/dom';

const no = demo.round.no,
  /** This round is in the books already. */ DONE = no <= rounds.length;
/** The ten are really the ten: while people still arrive, and when nobody told the site the teams, somebody else keeps their places warm. */
const REAL = DONE || !!LIVE?.seats;
const had = new Map<number, (string | undefined)[]>(),
  at = (n: number) => {
    let t = had.get(n);
    if (!t) had.set(n, (t = titlesAt(n).map((x) => x?.player)));
    return t;
  };
/** Has this one of the ten the title of the lane they stand in? Only when both of that lane are sure. `after`: as it is now that the round is over. */
export const isDom = (s: Seat, after = false): boolean => {
  if (!REAL || !s.sure) return false;
  const { blue, red } = lanePair(s.lane);
  return (
    blue.sure &&
    red.sure &&
    (s.id === blue.id || s.id === red.id) &&
    at(after ? no + 1 : no)[LANES.indexOf(s.lane)] === s.id
  );
};
/** "the mid dominator", also said aloud where only the sign can be seen. */
export const theDom = (lane: Lane): string => `the ${small(lane)} dominator`;

/** RAMZYINHOVIĆ has something standing on their last letter: there the sign moves one letter in, this part of the name's width. */
export const inward = (s: Seat): number => {
  const l = [...s.name];
  return (s.side === 'blue' ? l[0]! : l[l.length - 1]!).normalize('NFD').length > 1 ? 1 / l.length : 0;
};

/** `moves`: this round can put the title of your lane into other hands. Else one of you two has it, whoever wins. */
export interface Title {
  say: string[];
  moves: boolean;
}
let own: Title | null | undefined;
/** What the coming round does to the title of your own lane, said to you. `null`: nothing, or it is not for you. Worked out once, and only when somebody asks. */
export const titleSay = (): Title | null => (own === undefined ? (own = read()) : own);
function read(): Title | null {
  if (DONE || !REAL || !PLAYING || !CERTAIN) return null;
  const { blue, red } = lanePair(ME.lane),
    s = stake(ME.lane, blue.id, red.id),
    [win, lose] = ME.side === 'blue' ? [s.a, s.b] : [s.b, s.a],
    me = ME.id,
    foe = RIVAL.id,
    F = RIVAL.name,
    it = theDom(ME.lane),
    title = `the ${small(ME.lane)} title`;
  const say = (moves: boolean, ...t: string[]): Title => ({ say: t, moves }),
    name = (id: string) => player(id).name;
  // two things have to come together: the round is won and played better than the one opposite. Any other way it ends moves nothing
  if (s.now === me)
    return lose === me
      ? say(false, `You are ${it}, win or lose.`, `You are ${it}.`)
      : say(
          true,
          `You are ${it}. Lose and play worse, and ${lose ? `${name(lose)} has it` : 'nobody is'}.`,
          `You are ${it}.`,
        );
  if (s.now === foe)
    return win === me
      ? say(
          true,
          `${F} is ${it}. Win and play better, and you are.`,
          `Win and play better, and you are ${it}.`,
          `Your chance at ${title}.`,
        )
      : win === foe
        ? say(false, `${F} is ${it}.`)
        : say(
            true,
            `${F} is ${it}. Win and play better, and ${win ? name(win) : 'nobody'} is.`,
            `${F} is ${it}.`,
          );
  // somebody who is not in this fight has it, or nobody
  if (win === me)
    return lose === foe
      ? say(
          true,
          `Win and play better, and you are ${it}. Lose and play worse, and ${F} is.`,
          `Whoever wins and plays better is ${it}.`,
          `Your chance at ${title}.`,
        )
      : say(true, `Win and play better, and you are ${it}.`, `Your chance at ${title}.`);
  return lose === foe
    ? say(
        true,
        `Lose and play worse, and ${F} is ${it}.`,
        `${title[0]!.toUpperCase()}${title.slice(1)} is at stake.`,
      )
    : null;
}

/** What the round was worth for whoever is looking, in the lane they stood in, the longest first. Only they themselves ever read it. `null`: they were not in it, the
 *  site does not know who was opposite or how well they played, or a host has taken the round out. */
export function worthSay(): string[] | null {
  const r = DONE ? demo.round : null,
    e = r && r.state !== 'voided' && r.all.find((x) => x.player === MINE),
    foe = e && e.lane && r.all.find((x) => x.lane === e.lane && x.side !== e.side);
  if (!e || !foe || !e.duel) return null;
  const F = foe.name,
    l = small(e.lane!),
    p = gain(e),
    pt = `${l} ${Math.abs(p) === 1 ? 'point' : 'points'}`;
  return p
    ? e.won
      ? [
          `You won and played better than ${F}: +${p} ${pt}.`,
          `You played better than ${F}: +${p} ${pt}.`,
          `Won and played better: +${p} ${pt}.`,
          `+${p} ${pt}.`,
        ]
      : [
          `You lost and ${F} played better: −${-p} ${pt}.`,
          `${F} played better: −${-p} ${pt}.`,
          `Lost and played worse: −${-p} ${pt}.`,
          `−${-p} ${pt}.`,
        ]
    : e.won
      ? [
          `You won, ${F} played better: no ${l} points.`,
          `${F} played better: no ${l} points.`,
          `Won, but played worse: no ${l} points.`,
          `No ${l} points this time.`,
        ]
      : [
          `You lost but played better than ${F}: no ${l} points lost.`,
          `Lost, but played better: no ${l} points lost.`,
          `No ${l} points lost.`,
        ];
}

/** The titles this round has put into new hands, one line for each. Whoever lost one is not told so. */
export const movedSay = (): { lane: Lane; id: string; say: string }[] =>
  (DONE ? movedIn(no) : []).flatMap(({ lane, to }) =>
    to
      ? [
          {
            lane,
            id: to.player,
            say:
              to.player === MINE
                ? `You are the new ${small(lane)} dominator.`
                : `New ${small(lane)} dominator: ${to.name}.`,
          },
        ]
      : [],
  );
