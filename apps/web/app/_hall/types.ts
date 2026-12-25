import type { Route } from 'next';

/**
 * The words the hall and the pages share (docs/05-design.md section 16, M24). Nothing here imports
 * three.js: a page is written against these types and works, words and all, before the hall is there.
 */

/** Where the camera stands. Each tab of a group is one place in the same hall. */
export type Place = 'tonight' | 'table' | 'games' | 'records' | 'picks' | 'you';

/** What lights a desk, or one half of the hall. White is a player with no side yet, and always you. */
export type Tint = 'off' | 'white' | 'blue' | 'red';

/**
 * How a panel on a screen is lit. `blue` / `red`: the side, full. `*mid`: the side that won, at rest.
 * `*off`: the side that lost, or a side with the light down. `dim`: a panel you point at, or not known yet.
 */
export type Fill = 'white' | 'blue' | 'red' | 'bluemid' | 'redmid' | 'blueoff' | 'redoff' | 'dark' | 'dim';

/** One of the ten panels: one player, one line. */
export interface PanelRow {
  name: string;
  /** The same-name label (`#EUW`), smaller, after the name. */
  suffix?: string | null | undefined;
  /** The lane, or the champion. */
  sub?: string | null | undefined;
  /** The number on the inner edge: a rating, a change, a score. */
  num?: string | null | undefined;
  fill: Fill;
  /** The viewer's own row: read out as `(you)`. */
  you?: boolean | undefined;
  /** An open chair: quieter type. */
  quiet?: boolean | undefined;
  href?: Route | null | undefined;
}

/** What the hall itself is asked to look like behind the words. Everything is optional but the place. */
export interface Scene {
  place: Place;
  /** Ten desks: 0 to 4 on the left, top panel first; 5 to 9 on the right. */
  seats?: readonly Tint[] | undefined;
  left?: Tint | undefined;
  right?: Tint | undefined;
  /** How much of the light is up: 0 to 1. */
  power?: number | undefined;
  /** The viewer's desk, or -1: it gets the one white beam. */
  mine?: number | undefined;
  /** The light on the cup: 0 to 1. */
  cup?: number | undefined;
  /** The names on the desks. */
  names?: readonly string[] | undefined;
  /** Which chairs have a player in them. */
  here?: readonly boolean[] | undefined;
  /** Five panels that can turn on each wing, or (false) one wall without seams, for a list. */
  panels?: boolean | undefined;
  /** The table's pillars, up to 18, in rank order; `heights` in 0 to 1. */
  pillars?: { heights: readonly number[]; mine: number } | undefined;
  /** Which way the cup is turned (records): any number, one step per record. */
  cupTurn?: number | undefined;
  /** A game is on: the hall is a picture until it ends, and nothing here uses the graphics card. */
  rest?: boolean | undefined;
}
