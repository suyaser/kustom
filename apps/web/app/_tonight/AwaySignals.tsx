'use client';

import { useEffect, useRef } from 'react';
import { useDevicePref } from '@/lib/devicePrefs';
import type { NightMoment } from '@/lib/tonight/away';
import { smallWindowOpen } from '@/lib/tonight/smallWindow';

/**
 * What Tonight does for somebody who is not looking at it. It renders nothing.
 *
 * - **The tab** carries the state in front of its usual title (`6 in the lobby · Tonight · …`), always.
 * - **Alerts**, only if this device switched them on (You, `Alerts`; off until then): one quiet system
 *   notification per moment (`lib/tonight/away.ts`), with no sound, never for what was already true
 *   when the page opened, and never while the page or its small window is showing the same thing.
 * - **The screen** of a phone that switched it on stays awake from the lobby opening to the game starting.
 *
 * No push, no service worker, nothing stored on a server: all of it is this open tab.
 */
export function AwaySignals({
  tab,
  moment,
  awake,
}: {
  /** The tab's first words, or `null` for the plain title. */
  tab: string | null;
  moment: NightMoment | null;
  /** A lobby is on and its game has not started. */
  awake: boolean;
}) {
  useTabState(tab);
  useAlerts(moment);
  useAwake(awake);
  return null;
}

/**
 * The state goes in front of whatever the title is. The mode panel names the tab while it is open and
 * puts the old name back when it closes (`ModeOverlay`), so the title is watched: every state this page
 * has printed is taken off first, and the current one goes on.
 */
function useTabState(tab: string | null): void {
  const printed = useRef<Set<string>>(new Set());

  useEffect(() => {
    const plain = (): string => {
      const title = document.title;
      const ours = [...printed.current].find((one) => title.startsWith(`${one} · `));
      return ours === undefined ? title : title.slice(ours.length + 3);
    };
    const print = (title: string): void => {
      if (document.title !== title) document.title = title;
    };
    if (tab === null) {
      print(plain());
      return;
    }
    // `document.title` reads back with its spaces collapsed, so it is compared the way it will read.
    const apply = (): void => print(`${tab} · ${plain()}`.replace(/\s+/g, ' ').trim());
    printed.current.add(tab);
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      watch.disconnect();
      print(plain());
    };
  }, [tab]);
}

/** The page is in front of the person, or its small window is: they can see it happen. */
function inSight(): boolean {
  return smallWindowOpen() || (document.visibilityState === 'visible' && document.hasFocus());
}

function useAlerts(moment: NightMoment | null): void {
  const on = useDevicePref('alerts');
  const said = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (said.current === null) {
      said.current = new Set(moment === null ? [] : [moment.key]);
      return;
    }
    if (moment === null || said.current.has(moment.key)) return;
    // Marked whether or not it is shown: a moment seen on the page is not news a minute later.
    said.current.add(moment.key);
    if (!on || inSight() || typeof Notification === 'undefined' || Notification.permission !== 'granted')
      return;
    try {
      const alert = new Notification(moment.title, {
        body: moment.body,
        tag: 'kustom-tonight',
        silent: true,
      });
      alert.onclick = () => {
        window.focus();
        alert.close();
      };
    } catch {
      /* Android has the word but not the constructor; the switch is not offered there. */
    }
  }, [moment, on]);
}

function useAwake(awake: boolean): void {
  const on = useDevicePref('awake');

  useEffect(() => {
    if (!on || !awake || !('wakeLock' in navigator)) return;
    let held: WakeLockSentinel | null = null;
    let done = false;
    // The browser drops the lock whenever the page is hidden, so it is asked for again on return.
    const ask = (): void => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (lock) => {
          if (done) void lock.release();
          else held = lock;
        },
        () => {
          /* low battery, or refused: the phone sleeps as usual */
        },
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', ask);
      void held?.release();
    };
  }, [on, awake]);
}
