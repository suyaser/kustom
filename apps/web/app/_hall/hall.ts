'use client';

import { createContext, useContext } from 'react';
import type { Scene, Tint } from './types';

/** The live moments a page may ask for. Every one of them is a no-op until the 3D hall is up. */
export interface HallShow {
  /** Seconds on the hall's own clock. */
  now: () => number;
  /** Runs `then` after this many seconds on that clock; all of them die with `quiet()`. */
  after: (seconds: number, then: () => void) => void;
  /** Turns one panel over; `half` runs while it is edge-on, which is when its words may change. */
  turn: (side: 'L' | 'R', row: number, seconds: number, half?: () => void) => void;
  /** A desk flares: somebody sat down, or a lane was drawn. */
  hit: (seat: number, tint: Tint) => void;
  /** Every light goes out at once. */
  blackout: () => void;
  /** Stops every pending moment and squares the panels. */
  quiet: () => void;
}

export interface Hall {
  /** The page on stage: its element and what it asks of the hall. Called again on every change. */
  adopt: (stage: HTMLElement, scene: Scene) => void;
  /** The page is leaving. */
  release: (stage: HTMLElement) => void;
  /** The winners' colour falls from the roof: now, or as soon as the hall is up again after the game. */
  party: (tint: Tint) => void;
  /** `null` while there is no moving hall: before it has loaded, on a still machine, with less motion. */
  show: () => HallShow | null;
}

const NOTHING: Hall = {
  adopt: () => {},
  release: () => {},
  party: () => {},
  show: () => null,
};

export const HallContext = createContext<Hall>(NOTHING);

/** The hall behind this page, or a stand-in that does nothing (a test, a page outside the shell). */
export function useHall(): Hall {
  return useContext(HallContext);
}
