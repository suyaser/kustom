'use client';

import { useState } from 'react';
import { useDevicePref, writeDevicePref } from '@/lib/devicePrefs';
import { useHydrated } from './useTheme';

/**
 * This device's alerts (`lib/tonight/away.ts`): off until somebody presses, then the browser is asked
 * once. Allowed once and taken back in the browser: the switch says what is true.
 */
export function useAlertsSwitch(): {
  supported: boolean;
  on: boolean;
  /** The browser said no: only its own settings can change that. */
  blocked: boolean;
  flip: () => Promise<void>;
} {
  const wanted = useDevicePref('alerts');
  const hydrated = useHydrated();
  const [blocked, setBlocked] = useState(false);
  const supported = !hydrated || 'Notification' in window;
  const on = wanted && hydrated && supported && Notification.permission === 'granted';

  const flip = async (): Promise<void> => {
    setBlocked(false);
    if (on) {
      writeDevicePref('alerts', false);
      return;
    }
    const answer = await Notification.requestPermission();
    writeDevicePref('alerts', answer === 'granted');
    setBlocked(answer === 'denied');
  };

  return { supported, on, blocked, flip };
}
