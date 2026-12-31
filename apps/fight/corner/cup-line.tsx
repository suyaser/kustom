// The Rift Cup at the foot of the small window, in one calm line: a tournament takes sign-ups, it starts soon, it has started, or a match of whoever is
// looking was decided without a game. It is there while people wait and talk, never during the draw, a round or a duel, and it comes and goes only
// when no hand is moving, because the list above it gets that much higher. Put away once it is gone for good.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { type CupView, type DuelBoard, serverNow, useDuel, useServerNow } from '../data/duel';
import { CupArt } from '../duel/cup-kit';
import { cupAt, cupName } from '../duel/cup-words';
import { usePress } from '../duel/kit';
import { called, left } from '../duel/words';
import type { Phase } from '../night';
import { resting } from '../ui/kept';
import { torn } from '../ui/kit';
import { Bake, trace } from '../ui/paint';
import { stock, viewOf } from './bits';
import { cupOf, goesOn, unplayed } from './cup-match';
import { duelling, note, read } from './duel';
import { toSite } from './open';
import { Fit } from './pieces';
import './cup.css';

/** How high it is. */
export const CUP_LINE = 54;
const MIN = 60_000,
  DAY = 86_400_000,
  /** So long before it begins whoever is in it hears of it. */
  SOON = 10 * MIN,
  /** What has happened stays for so long after it was first seen. */
  STAYS = 30 * MIN,
  /** "You are in." */
  THANKS = 7000;

interface Said {
  /** What this device remembers once somebody has put it away. */
  key: string;
  cup: CupView;
  big: string[];
  small: string[];
  /** The one button. `join` presses it here, `start` opens the tournament on the site. */
  does?: 'join' | 'start';
  /** It has happened: it does not wait for ever. */
  stays?: true;
}
const n = (x: number) => `${x} ${x === 1 ? 'is' : 'are'} in`;

/** A match of mine nobody played, the newest one. */
function decided(b: DuelBoard): Said | null {
  for (const id of b.fizzled) {
    const view = b.duels[id],
      cup = view?.cup ? cupOf(b, view.cup.id) : null,
      how = view && unplayed(b, view);
    if (!view?.cup || !cup || !how) continue;
    const { no } = view.cup,
      next = goesOn(b, cup, no);
    // they have played another one since then
    if (!next) return null;
    return {
      key: `cup:${cup.id}:${no}`,
      cup,
      big: [how],
      small: [next, view.cup.name],
      stays: true,
    };
  }
  return null;
}
/** It is off, and whoever signed up waits for nothing. */
function calledOff(b: DuelBoard, now: number): Said | null {
  const cup = Object.values(b.cups).find(
    (x) => x.off && now - x.since < DAY && x.off.by !== b.me && x.players.some((p) => p.who === b.me),
  );
  return cup?.off
    ? {
        key: `cup:${cup.id}:off`,
        cup,
        big: [`${cupName(cup)} is off.`],
        small: [
          cup.off.why === 'few'
            ? `Fewer than ${cup.least} were in.`
            : `${called(b, cup.off.by)} called it off.`,
        ],
        stays: true,
      }
    : null;
}
/** It has started and nothing of mine is decided yet: whom I meet first, or that I go through without a game. */
function started(b: DuelBoard, cup: CupView): Said | null {
  const mine = cup.matches.filter((m) => m.who.a === b.me || m.who.b === b.me),
    first = mine.find((m) => m.how !== 'free'),
    free = mine.some((m) => m.how === 'free');
  if (!first || first.at !== null) return null;
  const rival = first.who[first.who.a === b.me ? 'b' : 'a'],
    say = free
      ? ['You go through the first round without a game.', 'The first round is free for you.']
      : rival
        ? [`You meet ${called(b, rival)} first.`]
        : null;
  return (
    say && { key: `cup:${cup.id}:on`, cup, big: [`${cupName(cup)} has started.`], small: say, stays: true }
  );
}
/** It takes sign-ups. */
function open(b: DuelBoard, cup: CupView, now: number): Said | null {
  const until = cup.until ?? now,
    ms = Math.max(0, until - now),
    here = cup.players.length,
    few = here < cup.least,
    name = cupName(cup);
  if (cup.does.includes('join'))
    return {
      key: `cup:${cup.id}`,
      cup,
      big: [`${name} is open.`],
      small: [`${n(here)}. It starts in ${left(ms)}.`, `${n(here)}. ${left(ms)} left.`],
      does: 'join',
    };
  if (!cup.players.some((p) => p.who === b.me)) return null;
  if (cup.by === b.me && cup.does.includes('start') && read()[`cup:${cup.id}:run`] !== 0)
    return {
      key: `cup:${cup.id}:run`,
      cup,
      big: [`${n(here)} ${name}.`, `${n(here)}.`],
      small: [`It starts by itself in ${left(ms)}.`, `Starts in ${left(ms)}.`],
      does: 'start',
    };
  return ms > SOON
    ? null
    : {
        key: `cup:${cup.id}:soon`,
        cup,
        big: [`${name} starts in ${left(ms)}.`, `It starts in ${left(ms)}.`],
        small: few
          ? [`It takes ${cup.least}. ${n(here)} so far.`, `It takes ${cup.least}, ${n(here)}.`]
          : [`You are in, with ${here - 1} others.`],
      };
}
/** The one thing there is to say about it now, if there is any. */
function lineOf(b: DuelBoard, now: number): Said | null {
  if (b.me === null) return null;
  const cup = cupOf(b, b.cup),
    list = [
      decided(b),
      calledOff(b, now),
      cup?.step === 'on' ? started(b, cup) : null,
      cup?.step === 'open' ? open(b, cup, now) : null,
    ];
  return (
    list.find((x): x is Said => {
      const at = x ? read()[x.key] : 0;
      return at !== 0 && !(x?.stays && at !== undefined && now - at > STAYS);
    }) ?? null
  );
}
/** Nobody types, picks or reads here right now. */
const rests = (e: Element | null) =>
  resting() > 1500 &&
  !e?.querySelector('[role="dialog"]') &&
  !e?.querySelector<HTMLInputElement>('input[data-anywhere]')?.value;

export interface CupTurn {
  /** What stands there. `null`: the window has all its height. */
  said: Said | null;
  thanks: boolean;
  /** Somebody has put it away, or has just signed up: it does not wait for a still hand. */
  away: (key: string | null) => void;
}
/** Which line the window shows at its foot. `side`: a duel that is due has the window to itself. */
export function useCupLine(ref: RefObject<HTMLElement | null>, phase: Phase, side: string): CupTurn {
  const b = useDuel(),
    [, tidy] = useState(0),
    [thanks, thank] = useState<string | null>(null),
    [place, take] = useState(false),
    at = useRef(true),
    kept = useRef<Said | null>(null),
    cup = b ? cupOf(b, b.cup) : null,
    soon = cup?.until ? cup.until - serverNow() : null,
    now = useServerNow(soon === null ? 0 : soon < 3 * MIN ? 1000 : 20_000),
    may =
      side !== 'duel' &&
      // there it says all of this itself
      side !== 'cup' &&
      !duelling(b) &&
      (phase === 'quiet' || phase === 'door' || phase === 'again' || (phase === 'over' && side === 'picks'));
  let want: Said | null = null;
  try {
    if (b && may)
      want =
        thanks !== null && cup?.id === thanks && cup.step === 'open'
          ? {
              key: `cup:${cup.id}:in`,
              cup,
              big: ['You are in.'],
              small: [`${cupName(cup)} starts in ${left(Math.max(0, (cup.until ?? now) - now))}.`],
            }
          : lineOf(b, now);
  } catch (e) {
    console.error('fight: the line about the cup broke', e);
  }
  if (want) kept.current = want;
  const on = want !== null;
  // another moment of the evening is another picture anyway, so there it is in its place at once
  useEffect(() => {
    at.current = true;
  }, [phase, side]);
  useEffect(() => {
    if (on === place) {
      at.current = false;
      return;
    }
    const v = viewOf(ref.current);
    let t = 0;
    const look = () => {
      if (at.current || !may || rests(ref.current)) {
        at.current = false;
        take(on);
      } else t = v.setTimeout(look, 700);
    };
    look();
    return () => v.clearTimeout(t);
  }, [on, place, may]);
  useEffect(() => {
    if (thanks === null) return;
    const v = viewOf(ref.current),
      t = v.setTimeout(() => thank(null), THANKS);
    return () => v.clearTimeout(t);
  }, [thanks]);
  return {
    said: place && may ? (want ?? kept.current) : null,
    thanks: thanks !== null,
    away: (key) => {
      at.current = true;
      if (key !== null) {
        note(key, 0);
        thank(null);
      } else thank(cup?.id ?? null);
      tidy((x) => x + 1);
    },
  };
}

const B = 56;
/** The line itself. The words turn to the side of the tournament (`look`), or open it on the site where there is no such side any more. The button does
 *  the one thing there is to do, the X puts it away for good. */
export function CupLine({
  w,
  bar,
  turn,
  look,
}: {
  w: number;
  bar: number;
  turn: CupTurn;
  look: (() => void) | null;
}) {
  const { said, away } = turn,
    act = usePress(),
    does = said?.does,
    D = does ? (w < 360 ? 78 : 92) : 0,
    room = w - B - 6 - D - 54;
  useEffect(() => {
    if (said?.stays && read()[said.key] === undefined) note(said.key, serverNow());
  }, [said?.key]);
  if (!said) return null;
  const open = () => toSite(cupAt(said.cup.id)),
    { small } = said;
  return (
    <section
      className="cr-cup-line"
      style={{ bottom: bar, height: CUP_LINE, width: w }}
      aria-label={cupName(said.cup)}
    >
      <Bake
        w={w}
        h={CUP_LINE + 12}
        on={[]}
        style={{ top: -12 }}
        draw={(g) => {
          const d = g.getTransform().a || 1,
            H = CUP_LINE,
            edge = (o: number, s: number) => torn(-12, 10 + o, w + 12, 10 + o, 131 + s, 0.35);
          g.save();
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 8 * d;
          g.fillStyle = '#fff';
          g.beginPath();
          trace(g, [...edge(-2.5, 0), [w + 12, H + 24], [-12, H + 24]]);
          g.fill();
          g.restore();
          g.beginPath();
          trace(g, [...edge(0, 1), [w + 12, H + 24], [-12, H + 24]]);
          g.clip();
          stock(g, 'paper', w, H + 12, w * 0.7, H * 0.6, { dots: null, n: 26 });
          g.beginPath();
          trace(g, [[-6, -6], ...torn(B + 2, -6, B - 8, H + 18, 34, 0.3), [-6, H + 18]]);
          g.fillStyle = '#fff';
          g.fill();
          g.beginPath();
          trace(g, [[-6, -6], ...torn(B - 1, -6, B - 11, H + 18, 35, 0.3), [-6, H + 18]]);
          g.fillStyle = '#141011';
          g.fill();
        }}
      />
      <CupArt size={54} no={said.cup.no} tilt={-5} className="cr-cup-stands" />
      <button
        type="button"
        className="cr-cup-says"
        style={{ left: B, width: room + 6 }}
        onClick={look ?? open}
        aria-label={`${said.big[0]} ${said.small[0]} ${look ? 'Look at it.' : 'Open it on the site.'}`}
      >
        <span className="cm-lines" style={{ left: 6, right: 'auto', width: room }}>
          {act.said ? (
            <span className="cr-cup-no">{act.said}</span>
          ) : (
            <>
              <Fit say={said.big} w={room} size={18} min={74} />
              <Fit say={small} w={room} size={15} weight={600} min={74} />
            </>
          )}
        </span>
      </button>
      {does && (
        <button
          type="button"
          className="cr-cup-do"
          style={{ width: D }}
          data-busy={act.busy || undefined}
          aria-busy={act.busy || undefined}
          onClick={(e) => {
            if (does === 'start') return open();
            void act.press({ do: 'join', id: said.cup.id }, e.currentTarget).then((id) => {
              if (id !== null) away(null);
            });
          }}
        >
          {does === 'join' ? "I'm in" : 'Start it'}
        </button>
      )}
      <button
        type="button"
        className="cr-news-x cr-cup-x"
        aria-label={does === 'join' ? 'Not this one. Do not show it again' : 'Close'}
        onClick={() => away(said.key)}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
          <path d="M3 3l14 14M17 3L3 17" fill="none" stroke="currentColor" strokeWidth="3.6" />
        </svg>
      </button>
      <p className="cr-duel-hear" role={act.said ? 'alert' : 'status'}>
        {act.said ?? `${said.big[0]} ${small[0]}`}
      </p>
    </section>
  );
}
