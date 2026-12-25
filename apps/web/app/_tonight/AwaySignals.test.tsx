import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeDevicePref } from '@/lib/devicePrefs';
import type { NightMoment } from '@/lib/tonight/away';
import { markSmallWindow } from '@/lib/tonight/smallWindow';
import { AwaySignals } from './AwaySignals';

const PLAIN = 'Tonight · Customs Night · Kustom';
const OPEN: NightMoment = { key: 'open:1', title: 'A lobby is open', body: '3 in so far.' };
const SET: NightMoment = { key: 'set:1', title: 'Teams are set', body: "You're on Red, support." };

let shown: { title: string; options: NotificationOptions | undefined }[] = [];

function allow(permission: NotificationPermission = 'granted') {
  shown = [];
  class Fake {
    static permission = permission;
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(title: string, options?: NotificationOptions) {
      shown.push({ title, options });
    }
  }
  vi.stubGlobal('Notification', Fake);
}
const looking = (at: boolean) => vi.spyOn(document, 'hasFocus').mockReturnValue(at);
const view = (moment: NightMoment | null, tab: string | null = null, awake = false) => (
  <AwaySignals tab={tab} moment={moment} awake={awake} />
);

beforeEach(() => {
  document.title = PLAIN;
  writeDevicePref('alerts', true);
  writeDevicePref('awake', false);
  markSmallWindow(false);
  looking(false);
  allow();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('the tab', () => {
  it('puts the state in front of the usual title, and takes it back', () => {
    const { rerender, unmount } = render(view(null, '6 in the lobby'));
    expect(document.title).toBe(`6 in the lobby · ${PLAIN}`);
    rerender(view(null, 'Teams are set'));
    expect(document.title).toBe(`Teams are set · ${PLAIN}`);
    rerender(view(null, null));
    expect(document.title).toBe(PLAIN);
    rerender(view(null, 'In game'));
    unmount();
    expect(document.title).toBe(PLAIN);
  });

  it('keeps up when the mode panel names the tab and then puts the old name back', async () => {
    const { rerender, unmount } = render(view(null, '3 in the lobby'));
    const before = document.title;
    document.title = 'Fearless | Kustom';
    await vi.waitFor(() => expect(document.title).toBe('3 in the lobby · Fearless | Kustom'));
    rerender(view(null, 'Teams are set'));
    expect(document.title).toBe('Teams are set · Fearless | Kustom');
    // The panel closes and restores the title it found, which is a state ago.
    document.title = before;
    await vi.waitFor(() => expect(document.title).toBe(`Teams are set · ${PLAIN}`));
    unmount();
    expect(document.title).toBe(PLAIN);
  });

  it('leaves a title another page has set by then', () => {
    const { unmount } = render(view(null, 'In game'));
    document.title = 'Board · Customs Night · Kustom';
    unmount();
    expect(document.title).toBe('Board · Customs Night · Kustom');
  });
});

describe('alerts', () => {
  it('say each moment once, quietly', () => {
    const { rerender } = render(view(null));
    rerender(view(OPEN));
    rerender(view({ ...OPEN, body: '5 in so far.' }));
    rerender(view(SET));
    expect(shown.map((one) => one.title)).toEqual(['A lobby is open', 'Teams are set']);
    expect(shown.every((one) => one.options?.silent === true)).toBe(true);
  });

  it('never say what was already true when the page opened', () => {
    render(view(OPEN));
    expect(shown).toHaveLength(0);
  });

  it('are quiet while you are looking at the page or its small window, and do not say it late', () => {
    looking(true);
    const { rerender } = render(view(null));
    rerender(view(OPEN));
    looking(false);
    rerender(view({ ...OPEN }));
    expect(shown).toHaveLength(0);
    markSmallWindow(true);
    rerender(view(SET));
    expect(shown).toHaveLength(0);
  });

  it('need the switch on and the browser to allow them', () => {
    writeDevicePref('alerts', false);
    const { rerender, unmount } = render(view(null));
    rerender(view(OPEN));
    unmount();
    writeDevicePref('alerts', true);
    allow('denied');
    const second = render(view(null));
    second.rerender(view(OPEN));
    expect(shown).toHaveLength(0);
  });
});

describe('the screen', () => {
  it('stays on only while a lobby is on and the switch is on', async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    const { rerender } = render(view(null, null, true));
    expect(request).not.toHaveBeenCalled();
    await act(async () => writeDevicePref('awake', true));
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => rerender(view(null, null, false)));
    expect(release).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(navigator, 'wakeLock');
  });
});
