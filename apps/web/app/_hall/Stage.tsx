'use client';

import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { useHall } from './hall';
import type { Scene } from './types';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface StageProps {
  scene: Scene;
  /** The middle screen: the page's h1 and its one answer. First in the DOM, so it is read first. */
  center?: ReactNode;
  /** The two wings: ten panels (`Wing`), a list (`Standing`) or one word (`Slab`). */
  left?: ReactNode;
  right?: ReactNode;
  /** Records: the words beside the cup, instead of the three screens. */
  plaque?: ReactNode;
  /** You: the screen on your desk, instead of the three screens. */
  monitor?: ReactNode;
  /** The mode page: the champion wall on the stage floor, under the three screens. */
  tiles?: ReactNode;
}

/**
 * The first screen of every tab: the hall, with the page's words on its screens (docs/05-design.md 16).
 *
 * Words first. The server sends real HTML, and `hall.css` hangs each screen exactly where the 3D camera
 * would put it, over a still picture of the hall, so the page is whole with no JavaScript, no WebGL, or
 * a slow phone. When the 3D hall is ready it lights up behind the same elements: nothing is moved in the
 * DOM, nothing is mounted twice.
 *
 * `[data-fill]` inside a screen is a lit area: the page paints it itself until the hall does.
 * `[data-point="3"]` is a row that belongs to the table's fourth pillar.
 */
export function Stage({ scene, center, left, right, plaque, monitor, tiles }: StageProps) {
  const ref = useRef<HTMLElement>(null);
  const hall = useHall();

  // On every render: a live update changes the words on the screens, and the hall reads them back.
  useIsoLayoutEffect(() => {
    if (ref.current !== null) hall.adopt(ref.current, scene);
  });
  useIsoLayoutEffect(() => {
    const stage = ref.current;
    if (stage === null) return;
    return () => hall.release(stage);
  }, [hall]);

  return (
    <section
      ref={ref}
      data-slot="stage"
      data-place={scene.place}
      data-rest={scene.rest === true ? '' : undefined}
      className="stage"
    >
      <div className="stage-view">
        <div className="stage-cam">
          {center == null ? null : (
            <div className="screen" data-screen="C">
              {center}
            </div>
          )}
          {plaque == null ? null : (
            <div className="screen" data-screen="plaque">
              {plaque}
            </div>
          )}
          {monitor == null ? null : (
            <div className="screen" data-screen="monitor">
              {monitor}
            </div>
          )}
          {left == null ? null : (
            <div className="screen" data-screen="L">
              {left}
            </div>
          )}
          {right == null ? null : (
            <div className="screen" data-screen="R">
              {right}
            </div>
          )}
          {tiles == null ? null : (
            <div className="screen" data-screen="tiles">
              {tiles}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
