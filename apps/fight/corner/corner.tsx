// THE CORNER: the small window that stays on top while you play. It has two sides. "Picks" is what you need before a round:
// what is still open and which of it is yours. "Tonight" is the evening itself, and it follows the evening (night.ts) alone.
// The right side comes up by itself; one press at the foot turns it over at any time. Nobody has to sign in for it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BLIND, night, PLAYING, seats, useNight, type Phase } from '../night';
import { cx, useBox } from '../ui/kit';
import { LATE, LIVE } from '../data/facts';
import { usePool } from '../data/pool';
import { duels } from '../data/duel';
import { PASTE, poster, viewOf, WALL, type Size } from './bits';
import { picture } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { SHOT } from './belt';
import { Door } from './door';
import { Draw } from './draw';
import { Ready } from './ready';
import { On } from './on';
import { Over } from './over';
import { Again } from './again';
import { Quiet } from './quiet';
import { Picks } from './picks';
import { PLAYS_BLIND, Stands } from './stands';
import { Strip } from './strip';
import { Duel, HOLDS, opensOn, useDue, word } from './duel';
import { DuelNews, Quietly } from './duel-news';
import { CUP_LINE, CupLine, useCupLine } from './cup-line';
import { CupSide, useCupSide } from './cup-side';
import { word as cupWord } from '../duel/cup-state';
import { Ask, ASK, asks } from './ask';
import { useDraw } from './pieces';
import { shows } from '../live';
import { Mute } from '../ui/mute';
import { Safe } from '../ui/safe';
import { Hi, WhoSheet } from '../ui/who';
import { hands } from '../sound/hands';
import { arrival, cue } from '../sound/evening';
import './corner.css';
import './bar.css';

/** Somebody who does not play this round has no "who got you": they sit in the stands, see every hit and throw along. */
const SCENES: Record<Phase, (s: Size) => React.ReactNode> = {
  quiet: Quiet,
  door: Door,
  teams: Draw,
  ready: Ready,
  on: PLAYING && !BLIND ? On : Stands,
  over: Over,
  again: Again,
};
/** The third side is there only while a duel of the Rift Duel waits for whoever is looking (duel.tsx), the last one as long as there is a tournament:
 *  that one is the same for everybody (cup-side.tsx). */
type Turned = 'picks' | 'tonight' | 'duel' | 'cup';
/** Which side a moment opens on. Before a round everybody needs the open champions; the draw, the round and the result are the evening's. */
const opens = (p: Phase): Turned => (p === 'teams' || p === 'on' || p === 'over' ? 'tonight' : 'picks');
/** What somebody turned to by hand holds for that moment, also when the page starts again in place. */
const kept = globalThis as { __SIDE?: { on: string; act: string; side: Turned } },
  BAR = 46,
  STRIP = 48;
const moment = () => `${LIVE?.lobby ?? ''}|${night.get().phase}`;

/** Every picture of every scene, fetched before the first one is slammed on: nothing may arrive late. */
let all: Promise<unknown> | null = null,
  warm = false;
export const fetchCorner = () =>
  (all ??= Promise.allSettled(
    [...new Set(seats.flatMap((s) => [s.champ, poster(s.id)]))]
      .map((c) => cutFile(c))
      .concat(WALL, PASTE, SHOT.small, 'ui/tex/paper.webp', 'ui/tex/speck.webp', 'ui/tex/fold.webp')
      .map(picture),
  ).then(() => {
    warm = true;
  }));

/** Fills whatever box it is put in, from 320 x 420 to 430 x 930. */
export function Corner() {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    n = useNight(),
    pool = usePool(),
    [, tidy] = useState(0),
    tour = useCupSide(ref),
    at = useSyncExternalStore(night.sub, moment),
    scene = `${n.phase}@${n.since}`;
  // nothing of a 5v5 is going on and a duel waits: that is what the window opens on
  useState(() => {
    if (n.phase === 'quiet' && opensOn(duels())) kept.__SIDE = { on: at, act: tour.act, side: 'duel' };
  });
  const last = kept.__SIDE?.on === at ? kept.__SIDE : null,
    // no 5v5 is going on, and how the last one went has been read
    idle = n.phase === 'quiet' || (n.phase === 'over' && !!last),
    // when a tournament starts or is won every window turns to it. How a duel of one's own went is still read first, but the start is for everybody
    chosen =
      last && (last.act === tour.act || (last.side === 'duel' && tour.cup?.step !== 'on')) ? last.side : null,
    duel = useDue(ref, idle, chosen === 'duel', () => turn('duel')),
    side =
      chosen && (chosen !== 'duel' || duel.due) && (chosen !== 'cup' || tour.cup)
        ? chosen
        : tour.fore && idle
          ? 'cup'
          : opens(n.phase),
    look = tour.cup && { id: tour.cup.id, turn: () => turn('cup') },
    host = useDraw(),
    dark = side === 'tonight' && n.phase === 'on' && (PLAYS_BLIND || (PLAYING && !BLIND)),
    turn = (to: Turned) => {
      kept.__SIDE = { on: at, act: tour.act, side: to };
      tidy((x) => x + 1);
    };
  // the small window is a document of its own: a press in it is answered like one on the page
  useEffect(() => {
    const v = viewOf(ref.current);
    return (v as Window) === window ? undefined : hands(v);
  }, []);
  // the result has been read: what is open for the next round is the news now, or a duel that waits. Not while somebody is still looking at it with the mouse
  useEffect(() => {
    if (n.phase !== 'over' || last) return;
    const v = viewOf(ref.current),
      read = () => turn(duel.news ? 'duel' : tour.fore ? 'cup' : 'picks');
    let t = v.setTimeout(read, 45000);
    const again = () => {
        v.clearTimeout(t);
        t = v.setTimeout(read, 45000);
      },
      e = ref.current;
    e?.addEventListener('pointerdown', again);
    return () => {
      v.clearTimeout(t);
      e?.removeEventListener('pointerdown', again);
    };
  }, [at, !!last, duel.news, tour.fore, tour.act]);
  // one more is here: heard from the picks as well (the evening's side says it with its picture)
  const most = useRef(n.here.length);
  useEffect(() => {
    if (n.phase === 'door' && side === 'picks' && n.here.length > most.current)
      arrival(n.here.length).forEach(cue);
    most.current = n.phase === 'door' ? Math.max(most.current, n.here.length) : 0;
  }, [n.here.length, n.phase]);
  // news about the lanes waits when nobody has them in front of them
  useEffect(() => {
    shows(side === 'duel' || side === 'cup' ? null : side);
    return () => shows(null);
  }, [side]);
  // a new scene is slammed over the old one; the old one goes when it is covered
  const stack = useRef<string[]>([]);
  useEffect(() => {
    if (warm) return;
    let live = true;
    const go = () => {
        warm = true;
        if (live) tidy((x) => x + 1);
      },
      v = viewOf(ref.current),
      t = v.setTimeout(go, 6000);
    void fetchCorner().then(go);
    return () => {
      live = false;
      v.clearTimeout(t);
    };
  }, []);
  if (stack.current.at(-1) !== scene) stack.current = [...stack.current.slice(-1), scene];
  useEffect(() => {
    const v = viewOf(ref.current),
      t = v.setTimeout(() => {
        if (stack.current.length > 1) {
          stack.current = stack.current.slice(-1);
          tidy((x) => x + 1);
        }
      }, 900);
    return () => v.clearTimeout(t);
  }, [scene]);
  // the Rift Cup, in one line between the two sides and the bar
  const cup = useCupLine(ref, n.phase, side);
  // on top of the picks only what cannot wait: your lane, whom you play, the host's button, the result. Everything else is one press away, and the list gets the room
  const H = Math.max(0, h - BAR - (cup.said ? CUP_LINE : 0)),
    asked = asks(n),
    top = asked
      ? ASK
      : LATE || n.phase === 'ready' || n.phase === 'over' || (n.phase === 'door' && host)
        ? STRIP
        : 0,
    here =
      n.phase === 'door'
        ? `${n.here.length} of 10`
        : n.phase === 'on'
          ? 'round on'
          : n.phase === 'over'
            ? 'result'
            : n.phase === 'teams'
              ? 'the draw'
              : n.phase === 'ready'
                ? 'teams'
                : '';
  return (
    <div ref={ref} className={cx('corner', dark && 'cr-is-dark', w > 0 && w < 350 && 'cr-tiny')}>
      {w > 0 && (
        <>
          <div className="cr-side" style={{ height: H }}>
            {side === 'duel' && duel.due ? (
              <Safe small key="duel">
                <Duel w={w} h={H} all={duel.all} due={duel.due} next={duel.next} look={look} />
              </Safe>
            ) : side === 'cup' ? (
              <Safe small key="cup">
                <CupSide w={w} h={H} duel={duel.due ? () => turn('duel') : null} />
              </Safe>
            ) : side === 'picks' ? (
              <Safe small key="picks">
                {asked ? (
                  <Ask w={w} onPress={() => turn('tonight')} />
                ) : (
                  top > 0 && <Strip w={w} onPress={() => turn('tonight')} />
                )}
                <Picks w={w} h={H - top} />
              </Safe>
            ) : warm ? (
              stack.current.map((m) => {
                const S = SCENES[m.split('@')[0] as Phase];
                return S ? (
                  <Safe small key={m}>
                    <S w={w} h={H} />
                  </Safe>
                ) : null;
              })
            ) : (
              <>
                {!dark && <div className="cr-ground" />}
                <Strip w={w} />
              </>
            )}
          </div>
          <div
            className="cr-bar"
            role="tablist"
            aria-label={`${duel.due && tour.cup ? 'Four' : duel.due || tour.cup ? 'Three' : 'Two'} sides of this window`}
            style={{ height: BAR }}
            data-duel={
              duel.due || tour.cup ? (w < (duel.due && tour.cup ? 500 : 430) ? 'narrow' : 'wide') : undefined
            }
          >
            <button type="button" role="tab" aria-selected={side === 'picks'} onClick={() => turn('picks')}>
              <b>Picks</b>
              <span>
                {!pool.known
                  ? 'no list'
                  : pool.fearless || pool.rule
                    ? `${pool.open.length} open`
                    : 'all open'}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={side === 'tonight'}
              onClick={() => turn('tonight')}
            >
              <b>Tonight</b>
              {here && <span>{here}</span>}
            </button>
            {duel.due && (
              <button
                type="button"
                role="tab"
                className="cr-duel-tab"
                data-news={(duel.news && side !== 'duel') || undefined}
                aria-selected={side === 'duel'}
                onClick={() => turn('duel')}
              >
                <b>Duel</b>
                <span>{word(duel.due, duels()?.me ?? null)}</span>
              </button>
            )}
            {tour.cup && (
              <button
                type="button"
                role="tab"
                className="cr-cup-tab"
                aria-selected={side === 'cup'}
                onClick={() => turn('cup')}
              >
                <b>Cup</b>
                {(w >= 390 || !duel.due) && <span>{cupWord(tour.cup)}</span>}
              </button>
            )}
            <Mute className="cr-bar-mute" />
          </div>
          {cup.said && (
            <Quietly>
              <CupLine w={w} bar={BAR} turn={cup} look={look?.turn ?? null} />
            </Quietly>
          )}
          {duel.on && (
            <Quietly>
              <DuelNews
                w={w}
                h={h}
                bar={BAR}
                phase={n.phase}
                scene={scene}
                held={side === 'duel' && !!duel.due && HOLDS.includes(duel.due.kind)}
                bracket={side === 'cup'}
              />
            </Quietly>
          )}
          <WhoSheet at="corner" />
          <Hi at="corner" />
        </>
      )}
    </div>
  );
}
