import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { ON_TOP_BUTTON, ON_TOP_CLOSE, ON_TOP_FAILED } from '@/lib/tonight/awayCopy';
import { ROLL_LABEL } from '@/lib/tonight/copy';
import { resetLiveState, setLiveState } from '@/lib/tonight/live';
import { OFFLINE_CLOSE_MS, SET_CLOSE_MS, smallWindowOpen } from '@/lib/tonight/smallWindow';
import { ADMIN_VIEWER, MEMBER_VIEWER, type TonightStateKey, tonightStateFixture } from './fixtures';
import { KeepOnTop } from './KeepOnTop';
import { TonightView } from './TonightView';

/** The browser's small window: a second document of this page, as Chrome hands one over. */
function smallWindow() {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const win = frame.contentWindow as Window;
  const close = vi.fn(() => {
    win.dispatchEvent(new Event('pagehide'));
    frame.remove();
  });
  Object.defineProperty(win, 'close', { value: close, configurable: true });
  return { win, close, body: () => within(win.document.body) };
}

function chrome() {
  const small = smallWindow();
  const requestWindow = vi.fn(async (_size?: { width?: number; height?: number }) => small.win);
  vi.stubGlobal('documentPictureInPicture', { requestWindow });
  return { ...small, requestWindow };
}

const press = async (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const page = (key: TonightStateKey, viewer = MEMBER_VIEWER) => (
  <TonightView {...tonightStateFixture(key, { realNames: true })} viewer={viewer} group={ORIGINAL_GROUP} />
);

beforeEach(() => setLiveState({ connection: 'live', lobbyLive: true, mounted: true }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetLiveState();
  for (const frame of document.querySelectorAll('iframe')) frame.remove();
});

describe('Small window', () => {
  it('is offered only between a lobby opening and its game starting', () => {
    chrome();
    const offered = (key: TonightStateKey) => {
      const { unmount } = render(page(key));
      const found = screen.queryByRole('button', { name: ON_TOP_BUTTON }) !== null;
      unmount();
      return found;
    };
    expect(offered('filling')).toBe(true);
    expect(offered('balanced')).toBe(true);
    for (const key of [
      'idle',
      'empty',
      'in-game',
      'in-game-custom',
      'in-game-unrolled',
      'finished',
    ] as const) {
      expect(offered(key), key).toBe(false);
    }
  });

  it('is one button, in the first line of the sheet', () => {
    chrome();
    render(page('filling'));
    const buttons = screen.getAllByRole('button', { name: ON_TOP_BUTTON });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[data-slot="sheet"] .sheet-peek')).toContainElement(
      buttons[0] as HTMLElement,
    );
    // Not on the stage: the window shows the middle screen, and must not offer itself inside itself.
    expect(document.querySelector('[data-slot="stage"]')).not.toContainElement(buttons[0] as HTMLElement);
  });

  it('shows the middle screen itself, and nothing else of the page', async () => {
    const { body, win } = chrome();
    render(page('balanced'));
    await press(ON_TOP_BUTTON);
    // The very words the page's middle screen has: the one sentence, as the window's only heading.
    expect(body().getByRole('heading', { level: 1 })).toHaveTextContent('You’re Blue support.');
    expect(body().getAllByRole('heading')).toHaveLength(1);
    expect(win.document.querySelector('.st-mid')?.textContent).toBe(
      document.querySelector('[data-slot="stage"] [data-screen="C"] .st-mid')?.textContent,
    );
    // The page keeps its own: one h1 there too, not two.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    // Nothing else of the page: no wings, no cards, and never the lobby's password.
    expect(body().queryAllByRole('list')).toHaveLength(0);
    expect(body().queryAllByRole('region')).toHaveLength(0);
    expect(win.document.body.textContent).not.toContain('4821');
    // No champion is ever drawn or named in it: the pool stays on the site (00-product.md).
    expect(win.document.querySelectorAll('[data-slot=champ-icon], img')).toHaveLength(0);
    expect(body().getByRole('link', { name: "What's open for support" })).toBeInTheDocument();
    expect(smallWindowOpen()).toBe(true);
  });

  it('follows the page, and is gone the moment the game starts', async () => {
    const { body, close } = chrome();
    const { rerender } = render(page('filling'));
    await press(ON_TOP_BUTTON);
    expect(body().getByRole('heading', { level: 1 })).toHaveTextContent('6 in. 4 to go.');
    rerender(page('balanced'));
    expect(body().getByRole('heading', { level: 1 })).toHaveTextContent('You’re Blue support.');
    expect(close).not.toHaveBeenCalled();
    rerender(page('in-game'));
    expect(close).toHaveBeenCalled();
    expect(smallWindowOpen()).toBe(false);
  });

  it('carries this viewer’s own press and nobody else’s: Roll teams for the admin who holds it, the same form', async () => {
    const admin = chrome();
    const first = render(page('over-ten', ADMIN_VIEWER));
    await press(ON_TOP_BUTTON);
    const roll = admin.body().getByRole('button', { name: ROLL_LABEL });
    expect(roll.closest('form')).toHaveAttribute('action', '/api/admin/lobbies/lobby-1/roll');
    expect(roll.closest('form')).toHaveAttribute('method', 'post');
    first.unmount();
    const member = chrome();
    render(page('over-ten', MEMBER_VIEWER));
    await press(ON_TOP_BUTTON);
    expect(member.body().queryByRole('button', { name: ROLL_LABEL })).toBeNull();
    expect(member.win.document.querySelector('form[action*="/api/admin/"]')).toBeNull();
  });

  const height = (call: ReturnType<typeof chrome>['requestWindow']) => call.mock.calls[0]?.[0]?.height ?? 0;

  it('opens one row taller for the viewer who holds Roll teams', async () => {
    const member = chrome();
    const { unmount } = render(page('over-ten', MEMBER_VIEWER));
    await press(ON_TOP_BUTTON);
    unmount();
    const admin = chrome();
    render(page('over-ten', ADMIN_VIEWER));
    await press(ON_TOP_BUTTON);
    expect(height(admin.requestWindow)).toBeGreaterThan(height(member.requestWindow));
  });

  /*
   * The window is opened while the lobby fills, before the tenth is in, and a browser will not let a
   * page resize it later. So an admin's window has room for `Roll teams` from the start, whatever the
   * count is when they open it.
   */
  it('gives an admin a taller window, for the Roll teams row', async () => {
    const { requestWindow } = chrome();
    const { unmount } = render(page('filling'));
    await press(ON_TOP_BUTTON);
    unmount();
    const second = chrome();
    render(page('filling', ADMIN_VIEWER));
    await press(ON_TOP_BUTTON);
    expect(height(second.requestWindow)).toBeGreaterThan(height(requestWindow));
  });

  it('closes by its own button, and by the window’s own X', async () => {
    const first = chrome();
    render(page('filling'));
    await press(ON_TOP_BUTTON);
    // The same button, pressed: it says what a second press does.
    expect(screen.queryByRole('button', { name: ON_TOP_BUTTON })).toBeNull();
    expect(screen.getByRole('button', { name: ON_TOP_CLOSE })).toHaveAttribute('aria-pressed', 'true');
    await press(ON_TOP_CLOSE);
    expect(first.close).toHaveBeenCalled();
    const second = chrome();
    await press(ON_TOP_BUTTON);
    act(() => void second.win.dispatchEvent(new Event('pagehide')));
    expect(screen.getByRole('button', { name: ON_TOP_BUTTON })).toHaveAttribute('aria-pressed', 'false');
  });

  it('never outlasts a page that lost the night: offline with teams set, or just too long', async () => {
    vi.useFakeTimers();
    const lost = chrome();
    const { unmount } = render(
      <KeepOnTop phase="set" title="Customs Night" rolls={false}>
        <h1>You’re Blue support.</h1>
      </KeepOnTop>,
    );
    await press(ON_TOP_BUTTON);
    act(() => setLiveState({ connection: 'reconnecting' }));
    act(() => void vi.advanceTimersByTime(OFFLINE_CLOSE_MS - 1));
    expect(lost.close).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(lost.close).toHaveBeenCalled();
    unmount();

    act(() => setLiveState({ connection: 'live' }));
    const late = chrome();
    render(
      <KeepOnTop phase="set" title="Customs Night" rolls={false}>
        <h1>You’re Blue support.</h1>
      </KeepOnTop>,
    );
    await press(ON_TOP_BUTTON);
    act(() => void vi.advanceTimersByTime(SET_CLOSE_MS));
    expect(late.close).toHaveBeenCalled();
  });

  it('draws nothing where the browser has no such window, and says so when the browser refuses', async () => {
    const { unmount } = render(page('filling'));
    expect(screen.queryByRole('button', { name: ON_TOP_BUTTON })).toBeNull();
    // Nothing in its place: no dead button, and no sentence about what this browser cannot do.
    expect(document.querySelector('[data-slot="keep-on-top"]')?.textContent).toBe('');
    expect(document.querySelector('[data-slot="keep-on-top"] button')).toBeNull();
    unmount();
    vi.stubGlobal('documentPictureInPicture', {
      requestWindow: vi.fn(async () => Promise.reject(new Error('no'))),
    });
    render(page('filling'));
    await press(ON_TOP_BUTTON);
    expect(screen.getByText(ON_TOP_FAILED)).toHaveAttribute('role', 'alert');
    // The button stays, to try again; no window is counted as open.
    expect(screen.getByRole('button', { name: ON_TOP_BUTTON })).toHaveAttribute('aria-pressed', 'false');
    expect(smallWindowOpen()).toBe(false);
  });

  it('is never there before the page knows the browser: no button a person could press and get nothing', () => {
    // Server render and first paint: the place is kept, hidden, so nothing moves when it appears.
    const html = renderToString(
      <KeepOnTop phase="filling" title="Customs Night" rolls={false}>
        <h1>6 in. 4 to go.</h1>
      </KeepOnTop>,
    );
    expect(html).toContain('visibility:hidden');
    expect(html).not.toContain('6 in. 4 to go.');
  });
});
