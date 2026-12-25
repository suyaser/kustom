import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeDevicePref } from '@/lib/devicePrefs';
import { ALERTS_BLOCKED, ALERTS_UNSUPPORTED } from '@/lib/tonight/awayCopy';
import { DeviceSwitches } from './DeviceSwitches';

/** The browser's Notification, with the answer it would give. */
function browserThatSays(answer: NotificationPermission, before: NotificationPermission = 'default') {
  const fake = { permission: before, requestPermission: vi.fn(async () => (fake.permission = answer)) };
  vi.stubGlobal('Notification', fake);
  return fake;
}

const alerts = () => screen.getByRole('switch', { name: 'Alerts' });
const press = async (el: HTMLElement) => act(async () => void fireEvent.click(el));

beforeEach(() => {
  localStorage.clear();
  writeDevicePref('alerts', false);
  writeDevicePref('awake', false);
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('the device switches', () => {
  it('start off, and ask the browser nothing until pressed', () => {
    const browser = browserThatSays('granted');
    render(<DeviceSwitches />);
    expect(alerts()).toHaveAttribute('aria-checked', 'false');
    expect(browser.requestPermission).not.toHaveBeenCalled();
  });

  it('turn alerts on once the browser allows them, and off again', async () => {
    browserThatSays('granted');
    render(<DeviceSwitches />);
    await press(alerts());
    expect(alerts()).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('cn-alerts')).toBe('on');
    await press(alerts());
    expect(alerts()).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('cn-alerts')).toBe('off');
  });

  it('stay off and say why when the browser blocks them', async () => {
    browserThatSays('denied');
    render(<DeviceSwitches />);
    await press(alerts());
    expect(alerts()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('alert')).toHaveTextContent(ALERTS_BLOCKED);
  });

  it('read off when the permission was taken back in the browser', () => {
    browserThatSays('denied', 'denied');
    writeDevicePref('alerts', true);
    render(<DeviceSwitches />);
    expect(alerts()).toHaveAttribute('aria-checked', 'false');
  });

  it('offer no switch where the browser has no alerts', () => {
    render(<DeviceSwitches />);
    expect('Notification' in window).toBe(false);
    expect(screen.queryByRole('switch', { name: 'Alerts' })).toBeNull();
    expect(screen.getByText(ALERTS_UNSUPPORTED)).toBeInTheDocument();
  });

  it('print the same bytes every time (You is compared byte for byte)', () => {
    const one = render(<DeviceSwitches />).container.innerHTML;
    expect(render(<DeviceSwitches />).container.innerHTML).toBe(one);
  });
});
