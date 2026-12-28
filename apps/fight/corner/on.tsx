// The round is on, and you play it. Alive: the lights are off, one still picture, nothing runs, nothing sounds. Dead: hit the
// window, the lights slam on, "who got you?", and you throw at that face until you are back. Nobody ever waits here.
import { memo, useEffect, useRef, useState } from 'react';
import {
  BLIND,
  CERTAIN,
  ME,
  night,
  RIVAL,
  seatOf,
  theirs,
  useNight,
  type Night,
  type Seat,
  type Thrown,
} from '../night';
import { player } from '../data/facts';
import { cx, Line } from '../ui/kit';
import { Bake, type G } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { sound } from '../sound/sound';
import { chip, plate, tag, type EndReport, type Mark } from './booth';
import { outline, viewOf, Wall, type Size } from './bits';
import { lowHalf, plan, topHalf } from './stare';
import { boothReady } from './still';
import { marksOn } from './marks';
import { Star } from './draw';
import { Fit, FLOOR } from './pieces';
import { Acts, Head, HEAD } from './head';
import { Go } from './go';
import { Shot, targetOf, type Rect, type Spot } from './shot';
import { Ten } from './ten';
import { laneOf, ROUND } from './say';
import { DomMark } from '../ui/dom';
import { isDom, theDom, titleSay } from './dom-say';

/** So long the lights stay on while nobody touches anything: before the first throw, and after one. */
const IDLE = [16_000, 9_000];
type Mode = 'off' | 'who' | 'all' | 'go';
interface Aim {
  seat: Seat;
  from?: Rect;
  keys: boolean;
}
const box = globalThis as { __AIM?: { to: string; at: number } };
/** Somebody pressed a face before we knew who they are. The name is known now, so the throw goes on. */
export const aimed = (): string | null => {
  const a = box.__AIM;
  box.__AIM = undefined;
  return a && Date.now() - a.at < 60_000 ? a.to : null;
};
const known = (id: string) => {
  try {
    return !!player(id);
  } catch {
    return false;
  }
};

export function On({ w, h }: Size) {
  const ref = useRef<HTMLDivElement>(null),
    at = useRef<[number, number]>([w / 2, h / 2]),
    keys = useRef(false),
    [gone, count] = useState(0),
    [fresh, lamp] = useState(false);
  const [foes] = useState<Seat[]>(() =>
    BLIND
      ? night
          .get()
          .here.filter((id) => id !== ME.id && known(id))
          .map(seatOf)
      : [RIVAL, ...theirs.filter((s) => s.id !== RIVAL.id)],
  );
  const [aim, set] = useState<Aim | null>(() => {
      const id = aimed(),
        s = id === ME.id ? ME : foes.find((x) => x.id === id);
      return s ? { seat: s, keys: false } : null;
    }),
    [mode, go] = useState<Mode>(aim ? 'go' : 'off');
  useEffect(() => {
    void boothReady([...foes, ME].map((s) => s.champ));
  }, []);
  // the lamp goes out by itself, without a sound: whoever left it on may be alive again
  const off = () => {
      set(null);
      count(0);
      go('off');
    },
    clock = useRef(0),
    poke = () => {
      const v = viewOf(ref.current);
      v.clearTimeout(clock.current);
      if (mode === 'who' || mode === 'all')
        clock.current = v.setTimeout(() => off(), IDLE[gone ? 1 : 0]! / night.speed);
    };
  useEffect(() => {
    poke();
    return () => viewOf(ref.current).clearTimeout(clock.current);
  }, [mode, gone]);
  useEffect(() => {
    const d = viewOf(ref.current).document,
      key = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && (mode === 'who' || mode === 'all')) off();
      };
    d.addEventListener('keydown', key);
    if (keys.current && mode !== 'go')
      ref.current
        ?.querySelector<HTMLElement>(
          mode === 'off' ? '.cr-dark' : mode === 'all' ? '.cr-ten button' : '.cr-man',
        )
        ?.focus({ preventScroll: true });
    return () => d.removeEventListener('keydown', key);
  }, [mode]);
  const hit = (x: number, y: number) => {
    sound.unlock();
    const b = ref.current!.getBoundingClientRect();
    keys.current = !x && !y;
    at.current = [x ? x - b.left : w / 2, y ? y - b.top : h / 2];
    lamp(true);
    go('who');
  };
  const throwAt = (seat: Seat, from: Rect | undefined, k: boolean) => {
    if (seat.id !== ME.id && !gone) night.down(seat.id);
    keys.current = k;
    lamp(false);
    set({ seat, from, keys: k });
    go('go');
  };
  const done = (r: EndReport | null) => {
    if (!r) {
      off();
      return;
    }
    count((x) => x + 1);
    go('who');
  };
  return (
    <div ref={ref} className="cr-scene cr-on" data-mode={mode} onPointerMove={poke} onPointerDown={poke}>
      <Dark w={w} h={h} foe={foes[0] ?? RIVAL} shown={mode === 'off'} hit={hit} />
      <Who
        w={w}
        h={h}
        foes={foes}
        lit={mode === 'who'}
        shown={mode === 'who' || mode === 'go'}
        fresh={fresh}
        gone={gone}
        last={aim?.seat ?? null}
        at={at.current}
        pick={throwAt}
        all={() => {
          lamp(false);
          go('all');
        }}
        off={off}
      />
      {mode === 'all' && (
        <All
          w={w}
          h={h}
          pick={throwAt}
          back={() => {
            go('who');
          }}
          off={off}
        />
      )}
      {aim && mode === 'go' && (
        <Go
          key={gone}
          w={w}
          h={h}
          seat={aim.seat}
          from={aim.from}
          keys={aim.keys}
          stop="I'm back"
          done={done}
        />
      )}
    </div>
  );
}

/** Lights off. Painted once. The words are printed in the ink that shines when the lamp is out. The whole window is the button. */
const Dark = memo(function Dark({
  w,
  h,
  foe,
  shown,
  hit,
}: Size & { foe: Seat; shown: boolean; hit: (x: number, y: number) => void }) {
  const p = plan(w, h),
    taken = useRef(false),
    line = BLIND
      ? [`Round ${ROUND} is on.`]
      : CERTAIN
        ? [`${ME.lane}. You against ${foe.name}.`, `You against ${foe.name}.`]
        : ME.sure
          ? [`Round ${ROUND}. You are ${ME.lane}, on ${ME.side}.`, `You are ${ME.lane}, on ${ME.side}.`]
          : [`Round ${ROUND}. You play ${ME.side}.`, `You play ${ME.side}.`],
    size = Math.max(17, Math.min(26, h * 0.04)),
    title = titleSay();
  return (
    <button
      type="button"
      className="cr-scene cr-dark"
      hidden={!shown}
      aria-label={`${line[0]}${title ? ` ${title.say[0]}` : ''} The lights are off while you are alive. Got killed? Hit me.`}
      onPointerDown={(e) => {
        if (e.button) return;
        taken.current = true;
        hit(e.clientX, e.clientY);
      }}
      onClick={() => {
        if (taken.current) {
          taken.current = false;
          return;
        }
        hit(0, 0);
      }}
    >
      <Bake
        w={w}
        h={h}
        need={[cutFile(foe.champ), cutFile(ME.champ)]}
        on={[foe.id]}
        draw={(g) => {
          topHalf(g, w, h, { seat: foe, champ: foe.champ });
          lowHalf(g, w, h, { seat: ME, champ: ME.champ });
          g.fillStyle = 'rgba(8,6,9,.85)';
          g.fillRect(0, 0, w, h);
          const l = g.createRadialGradient(w * 0.5, h * 0.32, 0, w * 0.5, h * 0.32, h * 0.75);
          l.addColorStop(0, 'rgba(8,6,9,0)');
          l.addColorStop(1, 'rgba(8,6,9,.75)');
          g.fillStyle = l;
          g.fillRect(0, 0, w, h);
        }}
      />
      <span className="cr-lum cr-lane-lum" style={{ left: w * 0.05, top: Math.max(12, h * 0.03) }}>
        <Fit say={line} w={w * 0.9} size={size} weight={800} />
        {title && (
          <Fit
            say={title.say}
            w={w * 0.9}
            size={Math.max(15, size * 0.78)}
            weight={600}
            style={{ marginTop: 3 }}
          />
        )}
      </span>
      <div className="cr-lum" style={{ left: w * 0.05, width: w * 0.9, top: p.topStrip.y, rotate: '-3deg' }}>
        <Line size={p.nh * 1.05} grow>
          GOT KILLED?
        </Line>
      </div>
      <div
        className="cr-lum cr-lum2"
        style={{ left: w * 0.05, width: w * 0.9, top: p.lowStrip.y - h * 0.03, rotate: '-2deg' }}
      >
        <Line size={p.nh * 1.6} grow>
          HIT ME.
        </Line>
      </div>
    </button>
  );
});

/** Nothing changes behind a closed eye: the wall only follows the evening while the lights are on. */
function useWhileLit(lit: boolean): Night {
  const now = useNight(),
    last = useRef(now);
  if (lit) last.current = now;
  return last.current;
}

/** How many side by side, so that the faces are as big as they can be. */
function grid(n: number, w: number, h: number) {
  let best = { cols: 3, rows: 2, pw: 0, ph: 0, cw: 0, ch: 0 };
  for (let cols = 2; cols <= n; cols++) {
    const rows = Math.ceil(n / cols),
      cw = w / cols,
      ch = h / rows,
      pw = Math.min(cw - 9, (ch - 13) / 0.92),
      ph = Math.min(ch - 13, pw * 1.42);
    if (pw * Math.min(ph, pw * 1.2) > best.pw * Math.min(best.ph, best.pw * 1.2))
      best = { cols, rows, pw, ph, cw, ch };
  }
  return best;
}

/** The faces that can have got you, and your own at the end, for whoever walked into a tower. */
const Who = memo(function Who({
  w,
  h,
  foes,
  lit,
  shown,
  fresh,
  gone,
  last,
  at,
  pick,
  all,
  off,
}: Size & {
  foes: Seat[];
  lit: boolean;
  shown: boolean /** the lamp has just gone on */;
  fresh: boolean;
  gone: number;
  last: Seat | null;
  at: [number, number];
  pick: (s: Seat, from: Rect | undefined, keys: boolean) => void;
  all: () => void;
  off: () => void;
}) {
  const n = useWhileLit(lit),
    ref = useRef<HTMLDivElement>(null),
    spot = useRef(new Map<string, Spot>()),
    lit0 = useRef(0),
    men = [...foes, ME],
    head = HEAD(h),
    foot = FLOOR(h),
    g = grid(men.length, w - 6, h - head - foot - 6),
    [, up] = useState(0),
    vis = useRef(new Map<string, { marks: Mark[]; hits: number }>());
  // what was thrown while it was dark lands now
  useEffect(() => {
    if (!lit) return;
    const v = viewOf(ref.current),
      first = lit0.current === 0;
    lit0.current = 1;
    const land = () => {
      let news = 0;
      for (const s of men) {
        const m = marksOn(n, s.id),
          k = n.hits[s.id] ?? 0,
          old = vis.current.get(s.id);
        if (old && old.hits === k && old.marks.length === m.length) continue;
        if (k > (old?.hits ?? 0)) news++;
        vis.current.set(s.id, { marks: [...m], hits: k });
      }
      if (!news) return;
      up((x) => x + 1);
    };
    if (!first || gone) {
      land();
      return;
    }
    const t = v.setTimeout(land, 240);
    return () => v.clearTimeout(t);
  }, [lit, n]);
  useEffect(() => {
    if (!shown) lit0.current = 0;
  }, [shown]);
  const born = useRef(0);
  useEffect(() => {
    if (lit) born.current = performance.now();
  }, [lit]);
  const total = last ? (n.hits[last.id] ?? 0) : 0,
    mine = last && last.id === ME.id;
  const say =
    gone && last
      ? mine
        ? ['Own fault. Anybody else?']
        : [
            `${last.name} took ${total} so far. Throw again, or go back.`,
            `${last.name} took ${total} so far. Again?`,
            `${last.name}: ${total} so far.`,
          ]
      : ['Press the face, then throw at it.', 'Press the face, then throw.'];
  return (
    <div ref={ref} className={cx('cr-scene cr-who', lit && fresh && 'cr-lit')} hidden={!shown}>
      <Wall w={w} h={h} dim={0.34} fy={0.2} />
      {men.map((s, i) => {
        const v = vis.current.get(s.id) ?? { marks: [], hits: 0 },
          inRow = i >= (g.rows - 1) * g.cols ? men.length - (g.rows - 1) * g.cols : g.cols,
          W = g.pw,
          H = g.ph,
          x = (w - inRow * g.cw) / 2 + (i % g.cols) * g.cw + (g.cw - W) / 2,
          y = head + 8 + Math.floor(i / g.cols) * g.ch + (g.ch - H - 6) * 0.5,
          me = s.id === ME.id,
          sh = Math.max(22, Math.min(40, H * 0.17)),
          free = H - sh,
          r = Math.min(W * 0.31, free * 0.37),
          cs = Math.max(16, Math.min(26, W * 0.16)),
          Z = Math.max(18, Math.min(30, W * 0.18));
        const word = me
            ? W < 122
              ? 'My fault'
              : 'My own fault'
            : BLIND
              ? ''
              : s === foes[0] && CERTAIN
                ? 'Your lane'
                : laneOf(s),
          ts = Math.max(14, Math.min(17, W * 0.1)),
          m = 2.5;
        return (
          <button
            key={s.id}
            type="button"
            className={cx('cr-man', 'cr-swing' + (i % 3))}
            style={{
              left: x,
              top: y,
              width: W,
              height: H,
              rotate: [-1.4, 1, -0.7, 1.5, -1.1, 0.8][i % 6] + 'deg',
            }}
            disabled={!lit}
            aria-label={
              me
                ? `My own fault. ${v.hits} hits on you so far.`
                : `${s.name}${isDom(s) ? `, ${theDom(s.lane)},` : ''} got me. ${v.hits} hits so far.`
            }
            onClick={(e) => {
              if (performance.now() - born.current < 260) return;
              const q = spot.current.get(s.id)?.whole;
              pick(s, q && { x: x + q.x, y: y + q.y, w: q.w, h: q.h }, e.detail === 0);
            }}
          >
            <Shot
              seat={s}
              marks={v.marks}
              hits={v.hits}
              spot={spot}
              shadow
              on={`${word}|${sh}`}
              frame={{
                w: W,
                h: H,
                at: [W * 0.5, Math.max(r * 1.2, free * 0.5)],
                r,
                mark: 0.52,
                under: outline(0, 0, W, H, 7 + i, 0.14),
                shape: outline(m, m, W - m * 2, H - m * 2, 27 + i, 0.1),
                floor: H - sh * 0.5,
              }}
              over={(c: G) => {
                plate(c, targetOf(s, [], 0), -3, H - sh * 1.04, W + 6, sh, 60 + i * 5, -0.024);
                if (word && (me || H > 118)) tag(c, word, 5, 9, ts);
                if (v.hits) chip(c, v.hits, W - 5, H - sh * 1.1 - cs * 1.42, cs, { right: true, tilt: 0.05 });
              }}
            />
            {isDom(s) && <DomMark size={Z} rim className="cm-dom" style={{ left: 2, top: H - sh - Z }} />}
            <i className="cr-nail" />
          </button>
        );
      })}
      <Head w={w} h={h} big={gone ? 'WHO ELSE?' : 'WHO GOT YOU?'} say={say} enter={lit && fresh} />
      {lit && fresh && (
        <>
          <Star w={w} at={at[1]} />
          <i className="cr-flash" />
        </>
      )}
      <Acts w={w} h={h}>
        <button type="button" onClick={all} disabled={!lit}>
          Who hit whom
        </button>
        <button type="button" onClick={off} disabled={!lit}>
          Lights off
        </button>
      </Acts>
    </div>
  );
});

/** Both corners at once: who took how much, and from whom. */
function All({
  w,
  h,
  pick,
  back,
  off,
}: Size & {
  pick: (s: Seat, from: Rect | undefined, keys: boolean) => void;
  back: () => void;
  off: () => void;
}) {
  const n = useNight(),
    [said, tell] = useState<string | null>(null),
    head = HEAD(h),
    foot = FLOOR(h),
    t = n.log[0];
  const from = (id: string) => {
    const by = Object.entries(n.from[id] ?? {}).sort((a, b) => b[1] - a[1])[0],
      name = id === ME.id ? 'You' : seatOf(id).name;
    const who =
      by &&
      (by[0] === id
        ? id === ME.id
          ? 'yourself'
          : 'themselves'
        : by[0] === ME.id
          ? 'you'
          : seatOf(by[0]).name);
    return by
      ? [`${name} took ${n.hits[id] ?? 0}, most of it from ${who}.`, `${name}: ${by[1]} from ${who}.`]
      : [`Nobody hit ${id === ME.id ? 'you' : name} so far.`];
  };
  const say = said ? from(said) : t ? [hitLine(t, ME.id)] : ['Nobody has thrown anything so far.'];
  return (
    <div className="cr-scene cr-all">
      <Ten
        w={w}
        h={h - head - foot}
        y={head}
        n={n}
        live
        quiet
        press={(s, r, k) => {
          if (BLIND || s.side !== ME.side || s.id === ME.id) pick(s, r, k);
          else {
            tell(s.id);
          }
        }}
      />
      <Head w={w} h={h} big="WHO HIT WHOM" say={say} tone="paper" />
      <Acts w={w} h={h}>
        <button type="button" onClick={back}>
          Back
        </button>
        <button type="button" onClick={off}>
          Lights off
        </button>
      </Acts>
    </div>
  );
}
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** "Bot hit TopGap twice.", seen by `me`. */
export const hitLine = (t: Thrown, me: string | null) =>
  `${t.by === me ? 'You' : seatOf(t.by).name} hit ${t.by === t.to ? (t.by === me ? 'yourself' : 'their own poster') : t.to === me ? 'you' : seatOf(t.to).name} ${times(t.hits)}.`;
