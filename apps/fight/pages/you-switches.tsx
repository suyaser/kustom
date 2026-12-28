// Two switches for the device you are looking at, both off until you press them. A PC tells you that the teams are set while you
// look at something else; a phone stays awake while something is on. Kept in this browser, sent nowhere, and nothing runs once the
// page is closed. `useAlerts()` is mounted once, around all pages: it does the work of both.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { cx } from '../ui/kit';
import { demo, LANES, LIVE, player } from '../data/facts';
import { MINE } from '../data/me';
import { useNight } from '../night';
import { cornerIsOpen } from '../corner/open';

/** The names the old page kept them under: whoever switched one on there still has it on. */
type Key = 'cn-alerts' | 'cn-awake';
const held = new Map<Key, boolean>(),
  subs = new Set<() => void>();
const read = (k: Key): boolean => {
  try {
    const v = localStorage.getItem(k);
    if (v !== null) return v === 'on';
  } catch {
    /* no storage: only for now */
  }
  return held.get(k) ?? false;
};
const write = (k: Key, on: boolean) => {
  held.set(k, on);
  try {
    localStorage.setItem(k, on ? 'on' : 'off');
  } catch {
    /* no storage: only for now */
  }
  subs.forEach((f) => f());
};
const useSwitch = (k: Key) =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      addEventListener('storage', f);
      return () => {
        subs.delete(f);
        removeEventListener('storage', f);
      };
    },
    () => read(k),
    () => false,
  );
const allowed = () => 'Notification' in window && Notification.permission === 'granted';

/** Where you play in the teams that are set, and only what is known: a lane that is our guess is left out. `null`: no teams, nobody known, or you sit this one out. */
export function drawnFor(id: string | null): string | null {
  const seats = LIVE?.phase === 'teams' ? LIVE.seats : null,
    me = seats?.find((s) => s.id === id);
  if (!seats || !me) return null;
  const lane = me.sure && me.lane !== null ? LANES[me.lane]! : null,
    foe = lane ? seats.find((s) => s.side !== me.side && s.lane === me.lane && s.sure) : undefined;
  return `You are in the ${me.side ? 'red' : 'blue'} corner${lane ? `, ${lane === 'ADC' ? lane : lane.toLowerCase()}` : ''}${foe ? `, against ${player(foe.id).name}` : ''}.`;
}
/** The last teams this tab knows. The program starts again in place with every change, so this stays on the page. */
const tab = globalThis as { __DRAWN?: string };
const AFTER = 20 * 60_000;

export function useAlerts(): void {
  const { phase } = useNight(),
    awake = useSwitch('cn-awake'),
    busy = !!LIVE && phase !== 'quiet',
    over = phase === 'over' || phase === 'again';
  useEffect(() => {
    if (!LIVE) return;
    const say = drawnFor(MINE),
      was = tab.__DRAWN,
      drawn = LIVE.from === 'draw',
      round = `${LIVE.lobby}:${demo.round.no}`,
      side = LIVE.seats?.find((s) => s.id === MINE)?.side,
      now = say ? `${round}:${side}${drawn ? ' drawn' : ''}` : (was ?? '');
    tab.__DRAWN = now; // another side or a draw is news, a lane somebody says is not
    // what was already so when this tab was opened is no news, and neither is what somebody is looking at, here or in the window
    if (
      was === undefined ||
      !say ||
      now === was ||
      !read('cn-alerts') ||
      !allowed() ||
      cornerIsOpen() ||
      (!document.hidden && document.hasFocus())
    )
      return;
    try {
      const a = new Notification(`Round ${demo.round.inNight}: the teams are ${drawn ? 'drawn' : 'set'}`, {
        body: say,
        tag: round,
        silent: true,
      });
      a.onclick = () => {
        window.focus();
        location.hash = 'tonight';
        a.close();
      };
    } catch {
      /* a phone has the word but not the thing: the switch is not offered there */
    }
  }, []);
  // The browser lets go by itself when the page is hidden, so it is asked again on the way back, and once more with a press if it said no.
  // Twenty minutes after a round the phone may sleep again.
  useEffect(() => {
    if (!awake || !busy || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null,
      asking = false,
      done = false,
      clock = 0;
    const ask = () => {
      if (done || asking || document.hidden || (lock && !lock.released)) return;
      asking = true;
      navigator.wakeLock.request('screen').then(
        (l) => {
          asking = false;
          if (done) void l.release();
          else lock = l;
        },
        () => {
          asking = false;
        },
      );
    };
    const stop = () => {
      done = true;
      clearTimeout(clock);
      document.removeEventListener('visibilitychange', ask);
      removeEventListener('pointerup', ask);
      void lock?.release().catch(() => {});
      lock = null;
    };
    if (over) clock = window.setTimeout(stop, AFTER);
    ask();
    document.addEventListener('visibilitychange', ask);
    addEventListener('pointerup', ask);
    return stop;
  }, [awake, busy, over]);
}

function Row({
  name,
  text,
  on,
  flip,
  note,
}: {
  name: string;
  text: string;
  on: boolean /** none: this browser cannot do it */;
  flip?: () => void;
  note?: string | null;
}) {
  return (
    <section className="yu-switch">
      <div>
        <h2 id="yu-sw">{name}</h2>
        <p>{text}</p>
        {note && (
          <p role="alert" className="yu-said">
            {note}
          </p>
        )}
      </div>
      {flip && (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="yu-sw"
          className={cx(on && 'on')}
          onClick={flip}
        >
          <i aria-hidden="true">Off</i>
          <i aria-hidden="true">On</i>
        </button>
      )}
    </section>
  );
}
/** The one that makes sense on this device: a mouse gets the message, a finger gets the screen. */
export function Switches() {
  const alerts = useSwitch('cn-alerts'),
    awake = useSwitch('cn-awake'),
    [no, block] = useState(false);
  if (!LIVE) return null;
  if (matchMedia('(pointer: coarse)').matches)
    return 'wakeLock' in navigator ? (
      <Row
        name="Keep the screen on"
        text="Your phone stays awake while a lobby or a round is on and you have this site open."
        on={awake}
        flip={() => write('cn-awake', !awake)}
      />
    ) : (
      <Row name="Keep the screen on" text="This browser cannot keep the screen on." on={false} />
    );
  if (!('Notification' in window))
    return <Row name="Alerts" text="This browser cannot show alerts." on={false} />;
  const on = alerts && allowed(),
    flip = async () => {
      block(false);
      if (on) {
        write('cn-alerts', false);
        return;
      }
      const a = await Notification.requestPermission();
      write('cn-alerts', a === 'granted');
      block(a === 'denied');
    };
  return (
    <Row
      name="Alerts"
      text="The teams are set while you look at something else: a small message tells you your corner, and your lane and opponent when they are known. It needs this site open in a tab, and it never comes during a round."
      on={on}
      flip={() => void flip()}
      note={
        no
          ? 'Your browser blocks alerts from this site. Allow them with the small sign left of the address, then press here again.'
          : null
      }
    />
  );
}
