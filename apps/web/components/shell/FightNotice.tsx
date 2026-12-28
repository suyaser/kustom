'use client';

import { useEffect, useRef, useState } from 'react';
import { RIOT_MORE_LABEL, RIOT_SHORT_LINE } from '@/lib/skin/copy';
import { RiotNotice } from './RiotNotice';

/**
 * Riot's notice at the foot of the group's pages, as on its front page: on a phone one line with the part
 * that matters, and a press opens the rest, because whole it took a quarter of the screen there. The whole
 * text is in the page's HTML either way. A wide screen, and a browser without JavaScript, show it whole
 * (`app/_skin/fight.css`).
 */
export function FightNotice() {
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The pressed line is gone now: whoever reads with the keyboard or a screen reader goes on in the text.
  useEffect(() => {
    if (all) box.current?.focus({ preventScroll: true });
  }, [all]);

  return (
    <div ref={box} tabIndex={-1} className="skin-notice" data-all={all ? '' : undefined}>
      <button type="button" aria-expanded={all} onClick={() => setAll(true)}>
        {RIOT_SHORT_LINE} <u>{RIOT_MORE_LABEL}</u>
      </button>
      <RiotNotice />
    </div>
  );
}
