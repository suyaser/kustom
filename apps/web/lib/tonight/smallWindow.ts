/**
 * The browser's own small always-on-top window (Document Picture-in-Picture): Chrome and Edge 116,
 * Firefox 151. It is a page of this site in an ordinary browser window. It cannot open without a
 * click, cannot outlive the tab that opened it, and touches nothing outside the browser.
 */
interface PictureInPicture {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

export function smallWindowApi(): PictureInPicture | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as Window & { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture ?? null
  );
}

/**
 * Wide enough for `10 IN THE LOBBY` on one line, and no taller than the strip gets for this viewer: three
 * rows for a player, four for an admin, who gets `Roll teams` (5.10). It covers as little of League as it can.
 */
export const smallWindowSize = (rolls: boolean) => ({ width: 380, height: rolls ? 400 : 300 });

/**
 * Two backstops for a game that starts without this page hearing of it (the host's Kustom closed, the
 * network dropped): with the teams set, the window goes after this long offline, and in any case after
 * this long. It must never be left on top of a game.
 */
export const OFFLINE_CLOSE_MS = 20_000;
export const SET_CLOSE_MS = 12 * 60_000;

/** The page's stylesheets, fonts, language and theme, onto the empty document the browser opens. */
export function dressSmallWindow(target: Window, title: string): void {
  const page = document.documentElement;
  const root = target.document.documentElement;
  root.lang = page.lang;
  root.className = page.className;
  if (page.dataset.theme !== undefined) root.dataset.theme = page.dataset.theme;
  target.document.title = title;
  for (const sheet of document.querySelectorAll('link[rel="stylesheet"], style')) {
    target.document.head.append(target.document.importNode(sheet, true));
  }
}

let open = false;

/** Whether the small window is up: an alert for something it is already showing would be said twice. */
export const smallWindowOpen = (): boolean => open;
export const markSmallWindow = (up: boolean): void => {
  open = up;
};
