// The sound of Kustom: real recordings out of one file (kit.ts). No packages, no React.
//
//   sound.from(address);                     where the one file with all of them is. It is fetched when the page has nothing else to do, and never for somebody who is muted.
//   onClick: sound.unlock();                 the browser wants one press first. Free to call on every press.
//   sound.play('call');                      plays once. The names are in kit.ts.
//   sound.play('tap', { gain, rate, pan });  gain 1 = as mixed, rate 1.1 = a little higher, pan -1 left to 1 right
//   sound.play('gold', { delay: 1.2 });      1.2 seconds from now, on the sound card's own clock
//   sound.muted = true;                      remembered on this computer, all open windows follow
//   sound.watch(fn);                         called when muted changes, returns the un-watch (useSyncExternalStore)
//
// THE RULE: friends are talking on Discord while this is open. Heard are the moments of the evening, and one soft answer to every press
// (hands.ts). Never the mouse passing over, scrolling, or anything by itself while a round is being played. Never two in one blink: the second one
// stays silent. (The first evening had 86 sounds in a minute of looking around, which was noise. Then there were none, and nobody knew it had any.)
// When nobody has touched anything for a while the sound card is let go, so it costs the running game nothing.
import { kit, type SoundName } from './kit';
export type { SoundName } from './kit';

export interface PlayOptions {
  /** 1 = as mixed. */ gain?: number;
  /** 1 = as written, 1.2 = higher and quicker. */ rate?: number;
  /** -1 left, 0 middle, 1 right. */ pan?: number;
  /** Seconds from now. */ delay?: number;
}
export interface Playing {
  stop(fade?: number): void;
}
interface Voice {
  at: number;
  src: AudioBufferSourceNode;
  level: GainNode;
}

/** LATE: a press before the file is here is still answered when it comes within that time. AWAKE: how long the sound card stays ready after the last press. LEAD: a sleeping one swallows the first blink of a sound, so whatever wakes it comes that much later. */
const MOST = 4,
  APART = 0.07,
  REST = 6000,
  AWAKE = 45000,
  LEAD = 0.12,
  LATE = 1500,
  KEY = 'kustom.sound.muted'; // a new key: whoever switched off the noisy sounds of the first evenings has not decided about these

let ctx: AudioContext | null = null,
  master: GainNode,
  resting: ReturnType<typeof setTimeout> | undefined;
let quiet = remembered(),
  open = false,
  count = 0,
  last = -1,
  used = -1e9,
  woke = 0; // open: the browser has let us make a sound. It wants one press first.
const voices = new Set<Voice>(),
  watchers = new Set<() => void>();
const turn = new Map<SoundName, number>();
let address = '',
  loading = false,
  all: AudioBuffer | null = null,
  shift = 0,
  late: { name: SoundName; o: PlayOptions; at: number } | null = null;

/** Nobody has decided yet: a computer is heard from the first press on, a phone keeps quiet until somebody presses the switch. */
function phone(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
}
function remembered(): boolean {
  try {
    const said = localStorage.getItem(KEY);
    if (said) return said === '1';
  } catch {
    /* no storage */
  }
  return phone();
}

function build(): AudioContext {
  const c = new AudioContext({ latencyHint: 'interactive' });
  master = c.createGain();
  master.gain.value = quiet ? 0 : 1;
  master.connect(c.destination);
  return c;
}
/** Browsers disagree by up to 50 ms about where an mp3 begins. The file opens with one click at a known time: find it. */
function findShift(b: AudioBuffer): number {
  const d = b.getChannelData(0),
    to = Math.min(d.length, Math.round(b.sampleRate * (kit.sync + 0.08)));
  let top = 0,
    at = 0;
  for (let i = 0; i < to; i++) {
    const v = Math.abs(d[i]!);
    if (v > top) {
      top = v;
      at = i;
    }
  }
  return top > 0.1 ? at / b.sampleRate - kit.sync : 0;
}
async function load(): Promise<void> {
  if (all || loading || quiet || !address || typeof OfflineAudioContext === 'undefined') return;
  loading = true;
  try {
    const r = await fetch(address);
    if (!r.ok) throw new Error(String(r.status));
    const b = await (ctx ?? new OfflineAudioContext(2, 1, 48000)).decodeAudioData(await r.arrayBuffer());
    shift = findShift(b);
    all = b;
  } catch {
    /* no line just now: the next press asks again */
  } finally {
    loading = false;
  }
  const l = late;
  late = null;
  if (all && l && performance.now() - l.at < LATE) made.play(l.name, l.o);
}
const soon = () => {
  if ('requestIdleCallback' in globalThis) requestIdleCallback(() => void load(), { timeout: 2500 });
  else setTimeout(() => void load(), 400);
};
function rest(): void {
  clearTimeout(resting);
  if (!voices.size)
    resting = setTimeout(
      () => {
        if (!voices.size && ctx?.state === 'running') void ctx.suspend();
      },
      document.hidden ? REST : Math.max(REST, used + AWAKE - performance.now()),
    );
}
function wake(): void {
  if (!ctx || ctx.state === 'running') return;
  woke = ctx.currentTime;
  void ctx.resume().catch(() => {});
}
function end(v: Voice, fade: number): void {
  if (!ctx || !voices.delete(v)) return;
  const t = ctx.currentTime;
  v.level.gain.cancelScheduledValues(t);
  v.level.gain.setTargetAtTime(0, t, Math.max(0.004, fade / 4));
  try {
    v.src.stop(t + fade + 0.02);
  } catch {
    /* it never started */
  }
  rest();
}

const tell = () => {
  for (const f of [...watchers]) f();
};
const opened = () => {
  if (open) return;
  open = true;
  tell();
};

function setMuted(on: boolean, save: boolean): void {
  if (on === quiet) return;
  quiet = on;
  if (save)
    try {
      localStorage.setItem(KEY, on ? '1' : '0');
    } catch {
      /* private window: only for now */
    }
  if (ctx) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.02);
    if (on) for (const v of [...voices]) end(v, 0.12);
    rest();
  }
  if (!on) void load();
  tell();
}

const made = {
  from(where: string): void {
    address = `${where}?v=${kit.v}`;
  },
  /** Call inside a click or a key press. The first one opens the sound, the rest cost nothing. A finger that goes down is
   *  not a press for the browser yet, the same finger going up is: call it on both. */
  unlock(): void {
    if (open || quiet || typeof AudioContext === 'undefined') return; // switched off: the sound card is left alone
    ctx ??= build();
    if (!(navigator.userActivation?.isActive ?? true)) return;
    wake();
    opened();
    rest();
    void load();
  },
  /** A finger goes down somewhere: the sound card is woken now, so the answer to the press comes with the press. Costs nothing when it is awake. */
  touch(): void {
    if (!ctx || !open || quiet) return;
    used = performance.now();
    wake();
    rest();
    void load();
  },
  /** Before any press. Whoever comes from another page of this site may hear it at once, everybody else after the first press. */
  early(): void {
    if (quiet || typeof AudioContext === 'undefined' || ctx) return;
    ctx = build();
    void ctx.resume().then(
      () => {
        opened();
        rest();
      },
      () => {},
    );
    soon();
  },
  /** Plays once. Returns null when it stays silent: muted, no press yet, or another one is just starting. */
  play(name: SoundName, o: PlayOptions = {}): Playing | null {
    if (!ctx || !open || quiet) return null;
    if (!all) {
      if (!late || performance.now() - late.at > 300) late = { name, o, at: performance.now() };
      void load();
      return null;
    }
    wake();
    const at = Math.max(ctx.currentTime + Math.max(0, o.delay ?? 0), woke + LEAD);
    if (Math.abs(at - last) < APART) return null;
    if (voices.size >= MOST)
      for (const v of voices) {
        end(v, 0.05);
        break;
      } // the oldest gives way
    last = at;
    clearTimeout(resting);
    const src = ctx.createBufferSource(),
      level = ctx.createGain(),
      side = ctx.createStereoPanner();
    src.buffer = all;
    src.playbackRate.value = Math.min(2, Math.max(0.5, o.rate ?? 1));
    side.pan.value = Math.min(1, Math.max(-1, o.pan ?? 0));
    level.gain.value = Math.min(1.5, Math.max(0, o.gain ?? 1));
    const takes = kit.sounds[name],
      n = ((turn.get(name) ?? -1) + 1) % takes.length,
      [from, long] = takes[n]!;
    turn.set(name, n); // one take after the other, never the same twice in a row
    src.connect(level).connect(side).connect(master);
    src.start(at, from + shift, long);
    const v: Voice = { at, src, level };
    voices.add(v);
    count++;
    src.onended = () => {
      voices.delete(v);
      side.disconnect();
      rest();
    };
    return { stop: (fade = 0.08) => end(v, fade) };
  },
  /** Fades everything out. */
  stop(fade = 0.2): void {
    for (const v of [...voices]) end(v, fade);
  },
  /** Seconds. */
  length: (name: SoundName): number => kit.sounds[name][0]![1],
  /** True once the browser lets us make a sound at all. */
  get open(): boolean {
    return open;
  },
  /** What the switch says: open and not muted. */
  get on(): boolean {
    return open && !quiet;
  },
  /** How many were ever played. */
  get count(): number {
    return count;
  },
  /** How many are sounding now. */
  get playing(): number {
    return voices.size;
  },
  get muted(): boolean {
    return quiet;
  },
  set muted(on: boolean) {
    setMuted(on, true);
  },
  watch(f: () => void): () => void {
    watchers.add(f);
    return () => {
      watchers.delete(f);
    };
  },
};
/** One per tab: when a new round starts the page anew in place, the sound that is already open goes on. */
const W = globalThis as { __KSOUND?: typeof made };
export const sound: typeof made = (W.__KSOUND ??= made);
// only the program whose sound this is listens: it stays, the ones after it use the same one
if (sound === made && typeof addEventListener === 'function')
  addEventListener('storage', (e) => {
    if (e.key === KEY) setMuted(e.newValue === '1', false);
  });
