// The first visit of somebody we know, once: a press prints your own poster, your true numbers are slapped on, the camera
// steps back and you hang on the wall with everybody. Four seconds, any press skips to the end, and the end leads on.
// Silent and already over while the small window is open: nobody plays a show behind it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './hello.css';
import { cx, Line, rnd, Tape, useBox, type Side } from '../ui/kit';
import { Bake, paper, picture, sheet } from '../ui/paint';
import { cutFile, Fighter, place, stamp } from '../ui/fighter';
import { Strip } from '../ui/faceoff';
import { DomMark } from '../ui/dom';
import { domOf } from './fighters-kit';
import { cast, entries, holder, LIVE, player, players, type Player } from '../data/facts';
import { choose, MINE, TAPPED } from '../data/me';
import { useNight } from '../night';
import { cornerIsOpen } from '../corner/open';
import { sound } from '../sound/sound';

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times');
/** What is slapped on, four at most. Won and lost together are all the rounds. The title of a lane takes the place of whatever says least. */
function numbers(p: Player) {
  const all = entries(p.id),
    won = all.filter((e) => e.won).length,
    run = p.longestRun?.length ?? 0,
    best = domOf(p.id);
  return [
    all.length === 1 ? '1 round here' : `${all.length} rounds here`,
    `${won} won, ${all.length - won} lost`,
    ...(run > 1 && !(best && p.belt.times) ? [`Best run: ${run} wins in a row`] : []),
    ...(best ? [best] : []),
    ...(p.belt.has
      ? ['You have the belt']
      : p.belt.times
        ? [`You had the belt ${times(p.belt.times)}`]
        : best
          ? []
          : ['The belt: not yet']),
  ];
}
/** Somebody out of an address, or whoever is looking. Null when there is nobody, or no round of theirs. */
const known = (who?: string | null): Player | null => {
  try {
    const p = who ? player(who) : null;
    return p?.fought ? p : null;
  } catch {
    return null;
  }
};
/** The others, already hanging, each as one of the champions they really played: only as many as there is wall to see. Painted once, on two printed sheets that they share. */
function Wall({
  w,
  h,
  me,
  hole,
  up,
}: {
  w: number;
  h: number;
  me: string;
  hole: {
    x: number;
    y: number;
    w: number;
    h: number;
  } /** before that only the pictures are fetched, so that they are there when the camera steps back */;
  up: boolean;
}) {
  const pw = hole.w,
    ph = hole.h,
    hung = useMemo(() => {
      const r = rnd(4),
        gx = pw * 1.07,
        gy = ph * 1.06,
        at: { x: number; y: number; turn: number }[] = [],
        under = h * (h > w ? 0.62 : 0.76); // what is lower hangs behind the words
      for (let c = -Math.ceil(hole.x / gx); hole.x + c * gx < w; c++)
        for (let k = -Math.ceil(hole.y / gy); hole.y + k * gy < under; k++)
          if (c || k)
            at.push({
              x: hole.x + c * gx + (r() - 0.5) * pw * 0.05,
              y: hole.y + k * gy + (r() - 0.5) * ph * 0.06,
              turn: (r() - 0.5) * 0.07,
            });
      const list = players.filter((p) => p.id !== me && p.fought > 0).slice(0, at.length),
        as = cast([me, ...list.map((p) => p.id)]);
      return list.length
        ? at.map((spot, i) => {
            const p = list[i % list.length]!,
              champ = as.get(p.id)!.champ.key,
              side: Side = i % 2 ? 'red' : 'blue',
              f = place(champ, side, pw, ph, [pw * 0.5, ph * 0.38], pw * 0.15, ph);
            return { ...spot, name: p.name.toUpperCase(), champ, side, f, file: cutFile(champ, f?.w) };
          })
        : [];
    }, [w, h, me]),
    files = useMemo(() => [...new Set(hung.map((x) => x.file))], [hung]);
  useEffect(() => {
    for (const f of files) void picture(f).catch(() => {});
  }, [files]);
  if (!up) return null;
  return (
    <Bake
      className="hl-wall"
      w={w}
      h={h}
      need={files}
      on={[me]}
      draw={(g) => {
        const s = g.getTransform().a,
          blank = () => {
            const c = document.createElement('canvas');
            c.width = pw * s;
            c.height = ph * s;
            const q = c.getContext('2d')!;
            q.scale(s, s);
            return [c, q] as const;
          },
          print = (side: Side) => {
            const [c, q] = blank();
            sheet(q, side, pw, ph, { x: pw * 0.5, y: ph * 0.36, n: 16, step: pw / 30, fold: 0.2, wear: 0.2 });
            return c;
          },
          paper = { blue: print('blue'), red: print('red') };
        g.fillStyle = '#17120f';
        g.fillRect(0, 0, w, h);
        for (const { x, y, turn, name, champ, side, f, file } of hung) {
          const [c, q] = blank();
          q.drawImage(paper[side], 0, 0, pw, ph);
          if (f) stamp(q, champ, f, file);
          q.fillStyle = side === 'blue' ? '#19e3ff' : '#ffd21a';
          q.fillRect(0, ph * 0.79, pw, ph * 0.21);
          q.fillStyle = '#0d0b0c';
          q.textAlign = 'center';
          q.textBaseline = 'middle';
          q.font = `900 ${ph * 0.15}px Any`;
          const tw = q.measureText(name).width;
          q.save();
          q.translate(pw / 2, ph * 0.905);
          q.scale(Math.min(1.25, (pw * 0.92) / tw), 1);
          q.fillText(name, 0, 0);
          q.restore();
          g.save();
          g.translate(x + pw / 2, y + ph / 2);
          g.rotate(turn);
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 14 * s;
          g.shadowOffsetY = 5 * s;
          g.drawImage(c, -pw / 2, -ph / 2, pw, ph);
          g.restore();
        }
      }}
    />
  );
}
/** The show is seen once: the Back button does not lead into it again. */
const leave = (to: string) => location.replace('#' + to);
const BACK = 3400,
  LANDS = 1200;
export function Hello({ who, onCorner }: { who?: string; onCorner?: () => void }) {
  const p = known(who ?? (LIVE ? MINE : (MINE ?? holder.player)));
  useEffect(() => {
    if (!p) location.replace('#you');
  }, []);
  return p ? <Show p={p} onCorner={onCorner} /> : null;
}
function Show({ p, onCorner }: { p: Player; onCorner?: () => void }) {
  const champ = useMemo(() => cast([p.id]).get(p.id)!.champ, [p.id]),
    night = useNight(),
    [ref, { w, h }] = useBox<HTMLDivElement>(),
    still = useMemo(() => cornerIsOpen() || matchMedia('(prefers-reduced-motion:reduce)').matches, []),
    [go, start] = useState(false),
    [end, setEnd] = useState(still),
    [wall, hang] = useState(still),
    t = useRef<number[]>([]),
    first = useRef<HTMLButtonElement>(null);
  const tall = h > w,
    stick = numbers(p),
    k = tall ? 0.41 : 0.36,
    small = { w: w * k, h: h * k },
    slot = { x: (w - small.w) / 2, y: h * (tall ? 0.055 : 0.14), ...small },
    skip = () => {
      t.current.forEach(clearTimeout);
      hang(true);
      setEnd(true);
    };
  useLayoutEffect(() => {
    scrollTo(0, 0);
  }, []); // whoever pressed their name far down on a page sees the show from its top
  // The curtain stays down until the letters and the figure are here and painted. On a slow PC the show would be over before anybody saw it.
  useEffect(() => {
    if (still) return;
    let on = true;
    const up = () => {
        if (!on) return;
        on = false;
        clearTimeout(clock);
        requestAnimationFrame(() => requestAnimationFrame(() => start(true)));
      },
      clock = window.setTimeout(up, 5000);
    void Promise.allSettled([
      document.fonts.load('900 40px Any', `YOUR POSTER ${p.name.toUpperCase()}`),
      document.fonts.load('800 17px Arc', 'Press'),
      ...['ui/tex/paper.webp', 'ui/tex/speck.webp', 'ui/tex/fold.webp', cutFile(champ.key)].map(picture),
    ]).then(up);
    return () => {
      on = false;
      clearTimeout(clock);
    };
  }, []);
  // the wall is painted while the ink dries: after the roller, before the camera steps back
  useEffect(() => {
    if (still || !go) return;
    t.current = [
      window.setTimeout(() => {
        if (!document.hidden) sound.play('set');
      }, LANDS),
      window.setTimeout(() => hang(true), 2700),
      window.setTimeout(() => setEnd(true), BACK),
    ];
    return () => t.current.forEach(clearTimeout);
  }, [go]);
  useEffect(() => {
    if (end) return;
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        skip();
      }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [end]);
  useEffect(() => {
    if (end) first.current?.focus({ preventScroll: true });
  }, [end]);
  const at: [number, number] = tall ? [w * 0.52, h * 0.32] : [w * 0.63, h * 0.37],
    r = tall ? w * 0.2 : h * 0.215,
    nh = tall ? h * 0.13 : h * 0.24,
    here = night.phase === 'door' ? `${night.here.length} of 10 are here. ` : '';
  return (
    <div
      ref={ref}
      className={cx('hl', end ? 'hl-end' : go && 'hl-go')}
      onClick={() => {
        if (!end) skip();
      }}
    >
      {w > 0 && (
        <>
          <Wall w={w} h={h} me={p.id} hole={slot} up={wall} />
          <div
            className="hl-sheet"
            style={
              {
                '--k': k,
                '--x': `${slot.x + slot.w / 2 - w / 2}px`,
                '--y': `${slot.y + slot.h / 2 - h / 2}px`,
              } as never
            }
          >
            <Bake
              w={w}
              h={h}
              on={[]}
              draw={(g) => {
                g.fillStyle = '#fff';
                g.fillRect(0, 0, w, h);
                paper(g, w, h, 0.9);
              }}
            />
            {tall ? (
              <>
                <Line
                  className="hl-new"
                  size={h * 0.26}
                  style={{ width: w * 0.88, left: w * 0.06, top: h * 0.24 }}
                >
                  YOUR
                </Line>
                <Line
                  className="hl-new"
                  size={h * 0.26}
                  style={{ width: w * 0.88, left: w * 0.06, top: h * 0.48 }}
                >
                  POSTER
                </Line>
              </>
            ) : (
              <Line
                className="hl-new"
                size={h * 0.62}
                style={{ width: w * 0.92, left: w * 0.04, top: h * 0.27 }}
              >
                YOUR POSTER
              </Line>
            )}
            <div className="hl-wipe">
              <div className="hl-wiped">
                <Bake
                  w={w}
                  h={h}
                  on={[tall]}
                  draw={(g) => sheet(g, 'red', w, h, { x: at[0], y: at[1], fold: 0.3 })}
                />
              </div>
            </div>
            <Bake
              className="hl-roller"
              w={150}
              h={h + 40}
              on={[]}
              draw={(g) => {
                const l = g.createLinearGradient(0, 0, 150, 0);
                [
                  [0, '#1a1516'],
                  [0.12, '#5c5557'],
                  [0.24, '#d9d3d2'],
                  [0.34, '#7d7476'],
                  [0.6, '#2b2526'],
                  [0.82, '#8d2a1c'],
                  [1, '#17090a'],
                ].forEach(([a, c]) => l.addColorStop(a as number, c as string));
                g.fillStyle = l;
                g.shadowColor = 'rgba(0,0,0,.55)';
                g.shadowBlur = 40;
                g.fillRect(20, 0, 110, h + 40);
              }}
            />
            <div className="hl-man fill">
              <Fighter
                champ={champ.key}
                side="red"
                w={w}
                h={h}
                at={at}
                r={r}
                label={`You as ${champ.name}`}
              />
            </div>
            <Strip
              className="hl-name"
              side="red"
              name={p.name.toUpperCase()}
              x={-14}
              y={h - nh * 1.14}
              w={w + 28}
              h={nh}
              seed={9}
              tilt={-1.4}
            />
            <div
              className="hl-stick"
              style={tall ? { left: w * 0.05, top: h * 0.55 } : { left: w * 0.05, top: h * 0.14 }}
            >
              {stick.map((s, i) => (
                <Tape
                  key={s}
                  tone={i === stick.length - 1 && p.belt.times ? 'gold' : i % 2 ? 'paper' : 'ink'}
                  tilt={[-3, 2, -1.5, 2.5][i]}
                  className="hl-tape"
                  style={{ '--d': 2.05 + i * 0.18 + 's', fontSize: tall ? 19 : 28 } as never}
                >
                  {s === domOf(p.id) && (
                    <DomMark
                      size={tall ? 22 : 32}
                      style={{ verticalAlign: 'middle', margin: '-6px 9px -3px -2px' }}
                    />
                  )}
                  {s}
                </Tape>
              ))}
            </div>
          </div>
          {go && !end && <span className="hl-skip">Press anywhere to skip</span>}
          <div className="hl-foot" aria-hidden={!end || undefined}>
            <div className="hl-say">
              <Line size={tall ? 70 : 92} max={125}>{`YOU'RE ON THE WALL`}</Line>
              <p>
                Everybody who plays here has a poster, and every round changes yours.{' '}
                {p.belt.has
                  ? 'There is one belt, and you have it: whoever beats you in lane has it next.'
                  : `There is one belt. Win a round against ${holder.name} in lane and it is yours.`}
              </p>
            </div>
            <div className="hl-do">
              <button
                ref={first}
                className="btn gold"
                tabIndex={end ? 0 : -1}
                onClick={() => leave('tonight')}
              >
                {here}Go to Tonight
              </button>
              <button className="btn" tabIndex={end ? 0 : -1} onClick={() => leave('you')}>
                Your page
              </button>
              {onCorner && (
                <button
                  className="btn"
                  tabIndex={end ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCorner();
                  }}
                >
                  Open the window
                </button>
              )}
              {TAPPED && (
                <button className="hl-not" tabIndex={end ? 0 : -1} onClick={() => choose(null)}>
                  Not you?
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
