/**
 * Who is looking. The server says it for somebody who signed in and tied their player. Everybody else taps their own name
 * once (`ui/who.tsx`), this browser keeps it, and from then on every page and the window work as if they had signed in:
 * `LIVE.me`, `ME`, `SIGNED`, `PLAYING`. Only a host's buttons need the real thing.
 */
import { LIVE, demo, TIED } from './facts';
import { save } from './saved';

/** Their id, or `null` while nobody told us. */
export const MINE: string | null = LIVE ? LIVE.me : demo.you.player;
export const KNOWN = MINE !== null;
/** Tapped here, not said by the server: they can change it with one press. */
export const TAPPED = KNOWN && !!LIVE && !TIED;
/** Signed in with Discord, but no player belongs to that account yet. */
export const LOOSE_ACCOUNT = !!LIVE?.signedIn && !TIED;
/** This account may take this player now (played with us in the last twelve hours, and nobody has them). */
export const mayTie = (id: string | null): boolean =>
  !!id && LOOSE_ACCOUNT && (LIVE!.claimable ?? []).includes(id);
const box = globalThis as { __AGAIN?: () => void; __HI?: string };
/** "That is me." Everything starts again in place, the window stays open. `null`: that was not me. */
export function choose(id: string | null): void {
  if (TIED || id === MINE) return;
  save(id);
  box.__HI = id ?? undefined;
  box.__AGAIN?.();
}
/** They said who they are a moment ago, so the page greets them by name. Said once, then it is over. */
export const isNew = () => KNOWN && box.__HI === MINE;
export const greeted = () => {
  box.__HI = undefined;
};
/** "That is me", pressed on a picture: the first time their own poster is printed, later their own page opens. */
export function become(id: string): void {
  let first = false;
  try {
    const k = 'kustom-hello:' + id;
    first = !localStorage.getItem(k);
    localStorage.setItem(k, '1');
  } catch {
    /* no storage: their page */
  }
  history.pushState(
    null,
    '',
    first && (LIVE?.phase === 'quiet' || LIVE?.phase === 'door') ? '#hello' : '#you',
  );
  choose(id);
}
/** For good, on every device: this player belongs to the Discord account that is signed in. Says what went wrong, or `null`. */
export async function tie(id: string): Promise<string | null> {
  try {
    const group = (globalThis as { __FIGHT?: { env: { group: string } } }).__FIGHT?.env.group,
      r = await fetch('/api/me/link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ groupId: group, puuid: id }),
      });
    if (r.ok) {
      save(null);
      (globalThis as { __ASK?: () => void }).__ASK?.();
      return null;
    }
    const j = (await r.json().catch(() => null)) as { error?: unknown; message?: unknown } | null;
    return typeof j?.message === 'string'
      ? j.message
      : typeof j?.error === 'string'
        ? j.error
        : 'That did not work. Try once more, or ask a host.';
  } catch {
    return 'No connection. Try once more.';
  }
}
