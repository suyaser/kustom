'use client';

import { ROLES } from '@customs/core';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LANE_WORD, ROLLING_LINE } from '@/lib/tonight/words';
import { useHall } from '../_hall/hall';
import { Mid, Say, Wing } from '../_hall/parts';
import { Stage } from '../_hall/Stage';
import type { PanelRow, Scene, Tint } from '../_hall/types';

/** What kind of night it is, for the moments between two of them. */
export type NightStep = 'idle' | 'filling' | 'teams' | 'in-game' | 'result' | 'over';

export interface TonightStageProps {
  step: NightStep;
  /** The split on screen: a new one is a new roll. */
  roll: string | null;
  /** Ten panels, 0 to 4 on the left wing, 5 to 9 on the right. */
  rows: readonly PanelRow[];
  scene: Scene;
  /** What each wing is called when it is read out. */
  labels: { left: string; right: string };
  winner: 'blue' | 'red' | null;
  /** The middle screen: the h1, its line and the one control. */
  children: ReactNode;
}

interface Roll {
  /** Lanes that have stopped turning: 0 to 5. */
  lock: number;
  /** The name each turning panel shows right now. */
  spin: string[];
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Tonight on the hall's three screens (docs/05-design.md 16.2, M24), and the moments between two states
 * when a live update brings them:
 *
 * - a friend sits down: their desk flares;
 * - the teams are rolled: the hall goes dark, the ten panels turn, and the lanes stop one by one, top to
 *   support. Yours holds a beat longer, then says so. The real teams are already in the page: the show
 *   is over in six seconds, and it is never the only way to read them (the announcer says them at once);
 * - the game ends: the winners' colour comes up.
 *
 * All of it is skipped on a first load, in a hidden tab, with less motion and while the 3D is not there.
 * It changes nothing and asks nobody anything: the bot has already picked.
 */
export function TonightStage({ step, roll, rows, scene, labels, winner, children }: TonightStageProps) {
  const hall = useHall();
  const [show, setShow] = useState<Roll | null>(null);
  const was = useRef<{ step: NightStep; roll: string | null; here: number } | null>(null);
  const latest = useRef(rows);
  latest.current = rows;
  const here = scene.here?.filter(Boolean).length ?? 0;

  useIsoLayoutEffect(() => {
    const before = was.current;
    was.current = { step, roll, here };
    if (before === null) return;
    const live = document.hidden ? null : hall.show();
    const rolled =
      step === 'teams' && (before.step === 'filling' || (before.step === 'teams' && before.roll !== roll));

    if (before.step !== step || before.roll !== roll) {
      live?.quiet();
      setShow(null);
    }
    if (step === 'result' && before.step !== 'result' && winner !== null && !document.hidden) {
      hall.party(winner);
      return;
    }
    if (live === null) return;
    if (step === 'filling' && before.step === 'filling' && here > before.here) {
      for (let arrival = before.here; arrival < here; arrival += 1) live.hit(chair(arrival), 'white');
      return;
    }
    if (!rolled) return;

    const names = latest.current.map((row) => row.name);
    const draw = (): string => names[Math.floor(Math.random() * names.length)] ?? '';
    setShow({ lock: 0, spin: names.map(draw) });
    live.blackout();

    const mine = latest.current.findIndex((row) => row.you) % 5;
    const stops: number[] = [];
    let at = 1.75;
    for (let lane = 0; lane < 5; lane += 1) {
      stops.push(at);
      at += lane === mine ? 1.25 : 0.68;
    }
    const start = live.now();
    const flip = (seat: number): void => {
      const stop = start + (stops[seat % 5] ?? 0);
      if (live.now() + 0.2 >= stop) return;
      live.turn(seat < 5 ? 'L' : 'R', seat % 5, 0.17, () =>
        setShow((now) =>
          now === null
            ? null
            : { ...now, spin: now.spin.map((name, index) => (index === seat ? draw() : name)) },
        ),
      );
      live.after(0.19 + (seat % 5) * 0.012, () => flip(seat));
    };
    for (let seat = 0; seat < 10; seat += 1) live.after(0.45 + (seat % 5) * 0.05, () => flip(seat));
    stops.forEach((stop, lane) => {
      live.after(stop, () => {
        live.turn('L', lane, 0.46, () => {
          setShow((now) => (now === null ? null : { ...now, lock: lane + 1 }));
          live.hit(lane, 'blue');
          live.hit(lane + 5, 'red');
        });
        live.turn('R', lane, 0.46);
      });
    });
    live.after(at + 0.35, () => setShow(null));
  }, [step, roll, here, winner, hall]);

  useIsoLayoutEffect(() => () => hall.show()?.quiet(), [hall]);

  const mineRow = rows.findIndex((row) => row.you) % 5;
  const shown =
    show === null ? rows : rows.map((row, seat) => (seat % 5 < show.lock ? row : turning(show, seat)));
  // Your own lane has stopped: the middle screen says it while the others still turn.
  const told = show === null || (mineRow >= 0 && show.lock > mineRow);

  return (
    <Stage
      scene={show === null ? scene : rollScene(shown, show.lock)}
      center={
        told ? (
          children
        ) : (
          <Mid>
            <Say size="xxl">{LANE_WORD[ROLES[Math.min(4, show.lock)] ?? 'support']}</Say>
            <p className="st-line">{ROLLING_LINE}</p>
          </Mid>
        )
      }
      left={<Wing side="L" rows={shown.slice(0, 5)} label={labels.left} />}
      right={<Wing side="R" rows={shown.slice(5, 10)} label={labels.right} />}
    />
  );
}

/** `chairOf` (`lib/tonight/panels.ts`), without its imports: left, right, left, right. */
function chair(arrival: number): number {
  return arrival % 2 === 1 ? 5 + (arrival - 1) / 2 : arrival / 2;
}

function turning(show: Roll, seat: number): PanelRow {
  return { name: show.spin[seat] ?? '', fill: 'dim' };
}

function rollScene(rows: readonly PanelRow[], lock: number): Scene {
  return {
    place: 'tonight',
    seats: rows.map(
      (row): Tint => (row.fill === 'white' || row.fill === 'blue' || row.fill === 'red' ? row.fill : 'off'),
    ),
    left: lock > 0 ? 'blue' : 'off',
    right: lock > 0 ? 'red' : 'off',
    power: 0.04 + lock * 0.1,
    cup: 0,
    names: rows.map((row) => (row.fill === 'dim' ? '' : row.name)),
    here: Array.from({ length: 10 }, () => true),
  };
}
