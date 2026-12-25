'use client';

import { type MouseEvent, type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useHydrated, useTheme } from '@/components/shell/useTheme';
import { ON_TOP_BUTTON, ON_TOP_CLOSE, ON_TOP_FAILED, ON_TOP_LINE } from '@/lib/tonight/awayCopy';
import { useLiveState } from '@/lib/tonight/live';
import {
  dressSmallWindow,
  markSmallWindow,
  OFFLINE_CLOSE_MS,
  SET_CLOSE_MS,
  smallWindowApi,
  smallWindowSize,
} from '@/lib/tonight/smallWindow';

/** The quiet buttons in the first line of Tonight's sheet. */
export const PEEK_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center rounded-control bg-raised px-3.5 text-sm font-semibold text-foreground hover:bg-border aria-pressed:bg-primary-fill aria-pressed:text-on-primary-fill';

/**
 * `Small window`: the middle screen of Tonight in the browser's own small always-on-top window, for a
 * player who is waiting in the League client rather than on this page. PC only, and only between a lobby
 * opening and its game starting.
 *
 * **It is not a second surface.** The children are the very words and buttons the server rendered for
 * this page's middle screen (`TonightView` passes the element it draws), portalled into the window: a new
 * mode, state or word shows in both with nothing to write twice, every name still comes from the server
 * render, and `Roll teams` or a lane in it is the same button posting to the same route.
 *
 * **It never sits on a game.** It closes when the lobby goes in game (Kustom hears that at the end of
 * champ select, before the game loads); if the page goes offline with the teams set; and in any case a
 * few minutes after the teams were set. It shows no champions: `What's open for support` is a link and
 * opens the mode panel in the tab.
 */
export function KeepOnTop({
  phase,
  title,
  rolls,
  children,
}: {
  /** A lobby is filling or its teams are set; `null` in every other state: no button, no window. */
  phase: 'filling' | 'set' | null;
  /** The small window's title bar. */
  title: string;
  /**
   * This viewer rolls tonight. The window opens one row taller for the button, also while the lobby still
   * fills: a page cannot resize it when the tenth player arrives.
   */
  rolls: boolean;
  /** The middle screen this page is drawing. */
  children: ReactNode;
}) {
  const [win, setWin] = useState<Window | null>(null);
  const [failed, setFailed] = useState(false);
  const { connection } = useLiveState();
  const theme = useTheme();
  const hydrated = useHydrated();
  // Until the browser is known, the button's place is kept and nobody can press it.
  const supported = hydrated && smallWindowApi() !== null;
  const offline = connection !== 'live';

  useEffect(() => {
    if (win === null) return;
    markSmallWindow(true);
    const gone = () => setWin(null);
    win.addEventListener('pagehide', gone);
    return () => {
      win.removeEventListener('pagehide', gone);
      markSmallWindow(false);
      win.close();
    };
  }, [win]);

  useEffect(() => {
    if (win === null) return;
    if (phase === null) {
      setWin(null);
      return;
    }
    if (phase !== 'set') return;
    const late = setTimeout(() => setWin(null), SET_CLOSE_MS);
    return () => clearTimeout(late);
  }, [win, phase]);

  useEffect(() => {
    if (win === null || phase !== 'set' || !offline) return;
    const lost = setTimeout(() => setWin(null), OFFLINE_CLOSE_MS);
    return () => clearTimeout(lost);
  }, [win, phase, offline]);

  useEffect(() => {
    if (win !== null) win.document.documentElement.dataset.theme = theme;
  }, [win, theme]);

  if (phase === null) return null;

  const open = async (): Promise<void> => {
    setFailed(false);
    try {
      const opened = await smallWindowApi()?.requestWindow(smallWindowSize(rolls));
      if (opened === undefined) return;
      dressSmallWindow(opened, title);
      setWin(opened);
    } catch {
      setFailed(true);
    }
  };

  // A link in the small window opens in the tab, so the tab comes forward. The lobby switcher's chips
  // stay on this page and change both, so they do not.
  const follow = (event: MouseEvent<HTMLDivElement>): void => {
    const link = (event.target as Element).closest('a');
    if (link !== null && link.pathname !== window.location.pathname) window.focus();
  };

  return (
    <span data-slot="keep-on-top" className="hidden pointer-fine:contents">
      {hydrated && !supported ? null : (
        <button
          type="button"
          className={PEEK_BUTTON}
          style={hydrated ? undefined : { visibility: 'hidden' }}
          title={ON_TOP_LINE}
          aria-pressed={win !== null}
          onClick={() => (win === null ? void open() : setWin(null))}
        >
          {win === null ? ON_TOP_BUTTON : ON_TOP_CLOSE}
        </button>
      )}
      {failed ? (
        <span className="text-sm font-bold" role="alert">
          {ON_TOP_FAILED}
        </span>
      ) : null}
      {win === null
        ? null
        : createPortal(
            <div onClickCapture={follow} className="mini">
              {children}
            </div>,
            win.document.body,
          )}
    </span>
  );
}
