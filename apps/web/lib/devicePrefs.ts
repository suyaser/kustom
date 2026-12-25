import { useSyncExternalStore } from 'react';

/**
 * The two things a person can switch on for **this device** (You, beside Theme): alerts from the open
 * tab, and a phone that stays awake while a lobby is on. Both are off until switched on, kept in
 * localStorage like the theme, and never sent anywhere.
 */
const KEYS = { alerts: 'cn-alerts', awake: 'cn-awake' } as const;

export type DevicePref = keyof typeof KEYS;

/** Private mode can refuse localStorage: the switch then holds until the tab closes. */
const held = new Map<DevicePref, boolean>();
const listeners = new Set<() => void>();

export function readDevicePref(pref: DevicePref): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = localStorage.getItem(KEYS[pref]);
    if (stored !== null) return stored === 'on';
  } catch {
    /* falls through to what this tab holds */
  }
  return held.get(pref) ?? false;
}

export function writeDevicePref(pref: DevicePref, on: boolean): void {
  held.set(pref, on);
  try {
    localStorage.setItem(KEYS[pref], on ? 'on' : 'off');
  } catch {
    /* private mode: `held` has it */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the site flipped it.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

const off = (): boolean => false;

/** Off on the server and in the first client paint; the stored answer after that. */
export function useDevicePref(pref: DevicePref): boolean {
  return useSyncExternalStore(subscribe, () => readDevicePref(pref), off);
}
