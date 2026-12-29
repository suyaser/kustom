// The live site: one line to the other nine screens. It hears "something changed" and asks the server what is true now,
// and it carries the throws. Nothing here reads the game: everything comes from the site's own server and from clicks.
import { useSyncExternalStore } from 'react';
import { RealtimeClient } from '@supabase/realtime-js';
import { champs, LANES, LATE, LIVE, player, seen, type Lane, type LiveNow } from './data/facts';
import { fetchLate } from './ui/late';
import { SAVED_KEY } from './data/saved';
import { forget, merge, pack, picked, say } from './data/lanes';
import { drop, resting, going } from './ui/kept';
import { night, seats } from './night';
import { askDuel, stopDuel } from './data/duel';

interface Env {
  url: string;
  key: string;
  group: string;
}
interface Hub {
  throw: (p: unknown) => void;
  lanes: (p: unknown) => void;
  /** `kind`: what the server says changed; nothing for "look again, whatever it was". */
  changed: (kind?: string) => void /** to the other windows */;
  post: (event: 'throw' | 'lanes', p: unknown) => void /** the line is open */;
  open?: boolean /** the lobby this tab has asked about */;
  asked?: string | null;
  telling?: number /** something changed, and no answer of the server has been taken in since. A new start in place throws away what was on its way, so it asks again */;
  due?: boolean /** what came in while one program had gone and the next was not there yet */;
  missed?: ['throw' | 'lanes', unknown][];
}
interface Page {
  __FIGHT?: { facts: unknown; live: LiveNow; env: Env };
  __HUB?: Hub;
  __STOP?: () => void;
  __SRC?: string;
  __SEND?: (t: unknown) => void;
  __AGAIN?: () => void;
  __ASK?: () => void;
}
const W = window as unknown as Page;

let now: LiveNow | null = LIVE;
const subs = new Set<() => void>();
export const useLive = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => now,
  );

/** What the pictures on screen are built from. When this changes, the page starts again with the new truth, in place. `sides`: all of it but the lanes.
 *  A lane that is a guess says why it is one, so what was picked in League counts too. */
const sides = (l: LiveNow) =>
  [
    l.phase === 'on' ? 'teams' : l.phase,
    l.lobby,
    (l.seats ?? [])
      .map((s) => s.id + s.side)
      .sort()
      .join(),
    l.game,
    l.me,
    l.tied,
    l.signedIn,
  ].join('|');
const shape = (l: LiveNow) =>
  [sides(l), ...(l.seats ?? []).map((s) => s.id + s.lane + (s.sure ? '' : `?${s.pick ?? ''}`)).sort()].join(
    '|',
  );
const known = (l: LiveNow) =>
  l.here.every((id) => {
    try {
      player(id);
      return true;
    } catch {
      return false;
    }
  });

/** The teams are how everybody sits in the League lobby. People change sides one after the other, so for a moment they sit four and six. What the
 *  lobby says counts once it stood still: two teams soon, and back to "people arrive" only when it is no change of places any more. Two who swap
 *  their roles there do it one after the other too, so for a moment both have the same one: that is over in a breath. */
const STILL = { teams: 4000, door: 15000, lanes: 1200 },
  early = (l: LiveNow) => l.phase === 'door' || l.phase === 'teams';
let still: { what: string; at: number } | null = null,
  later = 0;
function stood(what: string, ms: number): boolean {
  const t = Date.now();
  if (still?.what !== what) still = { what, at: t };
  const left = still.at + ms - t;
  if (left <= 0) return true;
  clearTimeout(later);
  later = window.setTimeout(() => void ask(), left + 40);
  return false;
}
/** Whoever stands in another lane now than a moment ago, because of the role they picked in the League lobby. */
const repicked = (was: LiveNow, l: LiveNow): string[] => {
  const old = new Map((was.seats ?? []).map((s) => [s.id, s]));
  return (l.seats ?? [])
    .filter((s) => {
      const o = old.get(s.id);
      return (
        !!o && s.sure && s.pick === s.lane && (o.lane !== s.lane || !o.sure || (o.pick ?? null) !== s.pick)
      );
    })
    .map((s) => s.id);
};
/** What the server said, for the next start in place. */
const keep = (live: LiveNow) => {
  W.__FIGHT = { ...W.__FIGHT!, live };
};

let asking = false,
  again = false,
  over = 0;
async function ask() {
  if (asking) {
    again = true;
    return;
  }
  asking = true;
  const hub = W.__HUB;
  if (hub) hub.due = true;
  try {
    const r = await fetch('/fight/state', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const raw = (await r.json()) as LiveNow;
    if (!now) return;
    if (now.phase === 'on' && raw.phase !== 'on') forget();
    const l = seen(raw),
      moved = shape(l) !== shape(now),
      roles = moved && l.from !== 'draw' && sides(l) === sides(now),
      sits = moved && !roles && early(l) && early(now) && l.lobby === now.lobby && l.from !== 'draw';
    if (!known(l) || (moved && !roles && !sits)) {
      await restart();
      return;
    }
    if (sits && stood(sides(l), STILL[l.phase === 'door' ? 'door' : 'teams'])) {
      if (hub) hub.due = false;
      keep(raw);
      startAgain();
      return;
    } // nothing new in the list of rounds, so nothing has to be fetched
    const set = roles && (l.phase === 'on' || stood(shape(l), STILL.lanes));
    if (set) {
      const ids = repicked(now, l);
      if (ids.length) picked(l.lobby!, ids);
    }
    if (!moved || set) {
      still = null;
      if (hub) hub.due = false;
      keep(raw);
      now = l;
    } else {
      const { here, roll, reroll, pool } = raw;
      keep({ ...W.__FIGHT!.live, here, roll, reroll, pool });
      now = { ...now, here, roll, reroll, pool };
    }
    night.now({ here: l.here, ...(l.phase === 'on' ? { phase: 'on' } : {}) });
    subs.forEach((f) => f());
    if (set) heardLanes();
  } catch (e) {
    console.warn('fight: could not ask', e);
  } finally {
    asking = false;
    if (again) {
      again = false;
      void ask();
    }
  }
}
/** The same page, the same small window, the new round: nothing is loaded again but the numbers. */
async function restart() {
  const r = await fetch('/fight/data', { cache: 'no-store' });
  if (!r.ok) return;
  const d = (await r.json()) as { facts: { rounds: [string][] }; live: LiveNow };
  // the result is known a moment before the list of rounds has it: wait for it, a round without its scoreboard is no news. A page that already says so (LATE) has nothing to start again for
  if (
    d.live.phase === 'over' &&
    d.live.game &&
    !d.facts.rounds.some((x) => x[0] === d.live.game) &&
    (LATE || over < 12)
  ) {
    over += 1;
    window.setTimeout(() => void ask(), over < 12 ? 2500 : 10000);
    return;
  }
  if (W.__HUB) W.__HUB.due = false;
  W.__FIGHT = { ...W.__FIGHT!, ...d };
  startAgain();
}
/** The program once more over the same page: the truth, or who is looking at it, is another one. Every program goes once. */
let gone = false;
function startAgain() {
  if (gone) return;
  gone = true;
  const stop = W.__STOP;
  W.__STOP = undefined;
  stop?.();
  load();
}
function load() {
  const s = document.createElement('script');
  s.src = W.__SRC!;
  s.onerror = () => {
    s.remove();
    window.setTimeout(load, 4000);
  };
  s.onload = () => s.remove();
  document.body.append(s);
}

/* ---- who plays which lane: what somebody here said goes from window to window ---- */

/** Everything this window heard, to the others: at once, or after a moment that is another one in every window, so that one answers and not all ten. */
const tell = (ms: number) => {
  const h = W.__HUB;
  if (!h) return;
  clearTimeout(h.telling);
  const go = () => {
    const l = W.__FIGHT?.live.lobby,
      said = l ? pack(l) : [];
    if (said.length) h.post('lanes', { lobby: l, said });
  };
  if (ms) h.telling = window.setTimeout(go, ms);
  else go();
};
const inAMoment = () => 150 + Math.random() * 900,
  sitting = (l: LiveNow | null | undefined) =>
    !!l?.lobby && !!l.seats && (l.phase === 'teams' || l.phase === 'on');
/** Somebody may have said something before this window was there, or while it slept. */
const askLanes = () => {
  const l = W.__FIGHT?.live;
  if (W.__HUB?.open && sitting(l)) {
    W.__HUB.asked = l!.lobby;
    W.__HUB.post('lanes', { lobby: l!.lobby, ask: true });
  }
};
function hearLanes(p: unknown) {
  const m = p as { lobby?: unknown; ask?: unknown; said?: unknown } | null;
  if (!sitting(now) || m?.lobby !== now!.lobby) return;
  if (m.ask) {
    tell(inAMoment());
    return;
  }
  const { changed, more } = merge(now!.lobby!, m.said);
  if (more) tell(inAMoment());
  else clearTimeout(W.__HUB?.telling);
  if (changed) heardLanes();
}
/** Which side of the small window is up. `null`: it is not open. */
let side: 'picks' | 'tonight' | null = null;
export const shows = (x: 'picks' | 'tonight' | null): void => {
  side = x;
};
/** The lanes of all ten are in front of somebody: in the window, or on the page, when that is not behind something. */
const watched = () =>
  side === 'tonight' ||
  (!document.hidden &&
    !document.querySelector('.panel') &&
    ['tonight', 'belt'].includes(location.hash.slice(1).split('/')[0] || 'tonight'));
/** What every other screen says about the lanes: yours, and who stands opposite. As long as nobody has said yours, only that nobody has. */
const stand = (l: LiveNow) => {
  const s = l.me ? l.seats?.find((x) => x.id === l.me) : undefined,
    o = s?.sure ? l.seats!.find((x) => x.side !== s.side && x.lane === s.lane) : undefined;
  return !s ? '' : !s.sure ? 'open' : [s.lane, o?.id, o?.sure].join();
};
/** Somebody else said a lane, or picked another role in the League lobby. The page starts again with it, and never under a hand: a word half typed or a finger on its way to a button comes first.
 *  Whoever has the lanes in front of them waits for half a second of rest, four seconds at most. Whoever is somewhere else is left alone until they rest. */
let waits = 0;
function heardLanes() {
  now = { ...now!, seats: seen(W.__FIGHT!.live).seats };
  subs.forEach((f) => f());
  if (waits) return;
  const from = Date.now();
  const look = () => {
    waits = 0;
    if (!now) return;
    const near = watched() || stand(now) !== stand(LIVE!);
    if (resting() > (near ? 500 : 4000) || (near && Date.now() - from > 4000)) startAgain();
    else waits = window.setTimeout(look, 150);
  };
  waits = window.setTimeout(look, 90); // ten people press in the same breath: that is one start, not ten
}
/** Somebody here says who plays which lane. From now on it is so on all the screens, until somebody says otherwise. */
export function sayLanes(lanes: Record<string, Lane>): void {
  if (!sitting(now)) return;
  say(
    now!.lobby!,
    Object.fromEntries(Object.entries(lanes).map(([id, l]) => [id, LANES.indexOf(l)])),
    now!.me ?? '',
    Object.fromEntries(now!.seats!.map((s) => [s.id, s.pick ?? null])),
    now!.v,
  );
  tell(0);
  drop('lanes.');
  startAgain();
}

let heard = false,
  soon = 0,
  duel = 0;
/** A duel is no evening: it does not ask for that one again. A game can be both. */
const changed = (kind?: string) => {
  if (!kind || kind === 'duel' || kind === 'game') {
    clearTimeout(duel);
    duel = window.setTimeout(() => void askDuel(), 250);
  }
  if (kind === 'duel') return;
  if (W.__HUB) W.__HUB.due = true;
  clearTimeout(soon);
  soon = window.setTimeout(() => void ask(), 350);
};
export function connect() {
  const env = W.__FIGHT?.env;
  if (!LIVE || !env) return;
  if (!W.__HUB) {
    // once per tab, it outlives every new start
    const hub: Hub = { throw: () => {}, lanes: () => {}, changed: () => {}, post: () => {} };
    W.__HUB = hub;
    try {
      const c = new RealtimeClient(env.url.replace(/^http/, 'ws') + '/realtime/v1', {
          params: { apikey: env.key },
          accessToken: () => Promise.resolve(env.key),
        }),
        ch = c.channel('fight:' + env.group, { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'throw' }, (m: { payload?: unknown }) => hub.throw(m.payload));
      ch.on('broadcast', { event: 'lanes' }, (m: { payload?: unknown }) => hub.lanes(m.payload));
      ch.on(
        'postgres_changes' as never,
        { event: '*', schema: 'public', table: 'group_live', filter: 'group_id=eq.' + env.group } as never,
        ((m: { new?: { kind?: string } }) => hub.changed(m?.new?.kind)) as never,
      );
      hub.post = (event, p) =>
        void ch.send({ type: 'broadcast', event, payload: p as Record<string, unknown> });
      ch.subscribe((status: string) => {
        hub.open = status === 'SUBSCRIBED';
        if (hub.open) {
          hub.changed();
          askLanes();
        }
      });
    } catch (e) {
      console.warn('fight: no live line', e);
    }
    addEventListener('online', () => hub.changed());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        hub.changed();
        askLanes();
      }
    });
    window.setInterval(() => hub.changed(), 45000);
  }
  W.__HUB.throw = (p) => {
    const t = p as { by?: unknown; to?: unknown; hits?: unknown; marks?: unknown; lobby?: unknown };
    if (t && typeof t.by === 'string' && typeof t.to === 'string' && t.lobby === LIVE!.lobby)
      night.got({ by: t.by, to: t.to, hits: Number(t.hits), marks: t.marks });
  };
  W.__AGAIN = startAgain;
  W.__ASK = () => {
    asking = false;
    void ask();
  };
  if (!heard) {
    heard = true;
    addEventListener(
      'storage',
      (e) => {
        if (e.key === SAVED_KEY && now && now.me !== seen({ ...now, me: null }).me) startAgain();
      },
      { signal: going },
    );
  }
  // somebody played a champion this build has no painting of: Riot's own takes the place of the mystery figure
  void fetchLate(champs).then(
    (any) => {
      if (any && now) startAgain();
    },
    () => {},
  );
  W.__HUB.changed = changed;
  W.__HUB.lanes = hearLanes;
  W.__SEND = (t) => W.__HUB!.post('throw', { ...(t as object), lobby: LIVE!.lobby });
  if (W.__HUB.asked !== LIVE.lobby) askLanes();
  if (W.__HUB.due) changed();
  const missed = W.__HUB.missed ?? [];
  W.__HUB.missed = [];
  for (const [to, p] of missed) W.__HUB[to](p);
  // a draw is news for a moment, then the teams are how everybody sits, and nothing tells us when that is
  if (LIVE.from === 'draw') later = window.setTimeout(changed, 47_000);
}
/** This program goes. What comes in before the next one listens is laid aside for it. */
export const disconnect = () => {
  clearTimeout(soon);
  clearTimeout(duel);
  clearTimeout(later);
  clearTimeout(waits);
  stopDuel();
  now = null;
  subs.clear();
  const h = W.__HUB;
  if (h)
    for (const to of ['throw', 'lanes'] as const)
      h[to] = (p) => {
        (h.missed ??= []).push([to, p]);
      };
};

/** A host's press: draw the teams, or draw other ones. The site's own route, with its own checks. */
export async function press(p: { url: string; body: unknown }): Promise<string | null> {
  try {
    const r = await fetch(p.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(p.body),
    });
    changed();
    if (r.ok) return null;
    const j = (await r.json().catch(() => null)) as { error?: unknown; message?: unknown } | null;
    return typeof j?.message === 'string'
      ? j.message
      : typeof j?.error === 'string'
        ? j.error
        : 'That did not work. Try once more.';
  } catch {
    return 'No connection. Try once more.';
  }
}
/** Sign in with Discord: the site's own form, back to this page after. */
export function signIn() {
  const f = document.createElement('form');
  f.method = 'post';
  f.action = '/auth/signin';
  const i = document.createElement('input');
  i.type = 'hidden';
  i.name = 'next';
  i.value = '/g/customs';
  f.append(i);
  document.body.append(f);
  window.focus();
  f.submit();
}
export const inRound = (id: string) => seats.some((s) => s.id === id);
