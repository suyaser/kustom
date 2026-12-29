/**
 * The Rift Duel as the server tells it to whoever is looking (`packages/core/src/duel/board.ts`). Everything is in the
 * board: which buttons there are, until when, whose move it is, what changed hands. Nothing here works anything out.
 *
 * It changes without the page starting again: whoever shows it uses {@link useDuel}. `null`: there is no such mode here.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import type {
  DuelBoard,
  DuelFighter,
  DuelGame,
  DuelPress,
  DuelRivals,
  DuelView,
} from '../../../packages/core/src/duel/board';
import type { DuelCard, DuelPlayedCard, DuelSide, DuelWay } from '../../../packages/core/src/duel/model';
import { LIVE, TIED } from './facts';

export type {
  DuelBoard,
  DuelCard,
  DuelFighter,
  DuelGame,
  DuelPlayedCard,
  DuelPress,
  DuelRivals,
  DuelSide,
  DuelView,
  DuelWay,
};
export type {
  DuelLadderRow,
  DuelMove,
  DuelOutcome,
  DuelReign,
  DuelTitle,
} from '../../../packages/core/src/duel/season';
export {
  DUEL_CARDS,
  DUEL_K_RANGE,
  DUEL_PLAYED_CARDS,
  DUEL_RANKS,
  DUEL_START,
  DUEL_TITLES,
  DUEL_UNDO_MS,
  DUEL_WAYS,
  type DuelTitleId,
} from '../../../packages/core/src/duel/model';

interface Page {
  __FIGHT?: { duel?: DuelBoard | null; env?: { group: string } };
}
const W = window as unknown as Page;

let board: DuelBoard | null = W.__FIGHT?.duel ?? null;
/** What the clock of this device says less than the server's. */
let off = board ? board.at - Date.now() : 0;
const subs = new Set<() => void>();
let timer = 0;

export const duels = (): DuelBoard | null => board;
export const useDuel = (): DuelBoard | null =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => board,
  );

/** Now, as the server's clock has it. */
export const serverNow = (): number => Date.now() + off;
/** The same, again every `ms`. For what counts down; `ms: 0` stands still. */
export function useServerNow(ms: number): number {
  const [now, set] = useState(serverNow);
  useEffect(() => {
    if (!ms) return;
    set(serverNow());
    const t = window.setInterval(() => set(serverNow()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function take(next: DuelBoard | null): void {
  // An answer that was on its way for longer than a newer one is old news.
  if (next && board && next.at < board.at) return;
  board = next;
  if (W.__FIGHT) W.__FIGHT.duel = next;
  if (next) off = next.at - Date.now();
  plan();
  for (const f of [...subs]) f();
}
/** The clock changes something by itself (five seconds to undo, 48 hours to answer): ask again right after it. */
function plan(): void {
  clearTimeout(timer);
  if (!board?.next) return;
  const ms = Math.max(400, board.next - serverNow() + 300);
  if (ms < 2_000_000_000) timer = window.setTimeout(() => void askDuel(), ms);
}

let asking = false;
let again = false;
/** What is true now. A failed read keeps what is on screen. */
export async function askDuel(): Promise<void> {
  if (!LIVE) return;
  if (asking) {
    again = true;
    return;
  }
  asking = true;
  try {
    const r = await fetch('/fight/duel', { cache: 'no-store' });
    if (r.ok) take(((await r.json()) as { board: DuelBoard | null }).board);
  } catch (e) {
    console.warn('duel: could not ask', e);
  } finally {
    asking = false;
    if (again) {
      again = false;
      void askDuel();
    }
  }
}
/** This program goes, the next one plans for itself. */
export const stopDuel = (): void => {
  clearTimeout(timer);
  subs.clear();
};
plan();

export type DuelBody =
  | { do: 'callout'; b: string | null; card: DuelCard; crown: boolean }
  | { do: 'revenge'; id: string }
  | { do: 'k'; k: number }
  | { do: 'accept' | 'refuse' | 'withdraw' | 'leave' | 'undo' | 'again' | 'ask'; id: string }
  | { do: 'lock'; id: string; champ: string }
  | { do: 'say'; id: string; won: DuelSide; way: DuelWay }
  | { do: 'answer'; id: string; right: boolean }
  | { do: 'decide'; id: string; won: DuelSide | null; way: DuelWay }
  | { do: 'call'; id: string; won: DuelSide };

/** One press. The server decides; `id` is the duel it made or changed, `error` a sentence for whoever pressed. */
export async function pressDuel(body: DuelBody): Promise<{ id: string } | { error: string }> {
  try {
    const r = await fetch('/api/me/duel', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ groupId: W.__FIGHT?.env?.group, ...body }),
    });
    const j = (await r.json().catch(() => null)) as {
      id?: string;
      board?: DuelBoard | null;
      error?: unknown;
      message?: unknown;
    } | null;
    if (r.ok && j) {
      take(j.board ?? null);
      return { id: j.id ?? '' };
    }
    void askDuel();
    const said = typeof j?.message === 'string' ? j.message : j?.error;
    // what the server says about its own trouble is not for people
    return {
      error: r.status < 500 && typeof said === 'string' ? said : 'That did not work. Try once more.',
    };
  } catch {
    return { error: 'No connection. Try once more.' };
  }
}

/** What is missing before somebody can press anything: the Discord sign-in, or saying which player they are. */
export const missing = (): 'signin' | 'who' | null =>
  !LIVE ? null : TIED ? null : LIVE.signedIn ? 'who' : 'signin';

/* ---- the news somebody has not seen yet ---- */

const SEEN = 'kustom-duel-seen';
const DAY = 86_400_000;
/** Somebody who opens this for the first time starts with the last day, not with all of history. */
function seenUntil(): number {
  try {
    const n = Number(localStorage.getItem(SEEN));
    if (n > 0) return n;
  } catch {
    /* no storage: the last day */
  }
  return serverNow() - DAY;
}
/** How much a result changed: the crown, a new number one, a title, a new rank, an ordinary duel. The biggest first. */
export function weight(view: DuelView): number {
  const moved = view.outcome?.moved ?? [];
  if (moved.some((m) => m.what === 'crown')) return 4;
  if (moved.some((m) => m.what === 'first')) return 3;
  if (moved.some((m) => m.what === 'title' && m.to !== null)) return 2;
  return view.outcome?.up ? 1 : 0;
}
/** Results this device has not shown yet: the biggest first, then the newest. */
export function unseen(b: DuelBoard): DuelView[] {
  const until = seenUntil();
  return b.news
    .flatMap((id) => b.duels[id] ?? [])
    .filter((view) => view.since > until)
    .sort((x, y) => weight(y) - weight(x) || y.since - x.since);
}
/** All of these have been on screen. */
export function sawNews(views: readonly DuelView[]): void {
  const last = Math.max(0, ...views.map((view) => view.since));
  try {
    if (last > seenUntil()) localStorage.setItem(SEEN, String(last));
  } catch {
    /* no storage: it shows again next time */
  }
}
