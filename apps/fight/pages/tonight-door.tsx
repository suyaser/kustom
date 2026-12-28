// People arrive. The wall in the street fills up: everybody is held up to your face first, then slammed on the wall.
// Between two rounds the ten of the last one keep their places: whoever is not back yet hangs there as a black paper shape.
import { useMemo, useRef } from 'react';
import { cx } from '../ui/kit';
import { Bake, trace } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { BLIND, seatOf, useNight } from '../night';
import { useLive } from '../live';
import { demo } from '../data/facts';
import {
  cutout,
  PAPER,
  photo,
  scrap,
  scrapLine,
  setLine,
  stand,
  useFont,
  useReady,
  Scrap,
} from './tonight-press';
import { WALL, WEAR } from './tonight-tex';
import { arrival } from '../sound/evening';
import {
  artOf,
  bigSheet,
  Burst,
  css,
  Flyer,
  nameOf,
  useCues,
  useKnock,
  wall,
  word,
  type Box,
} from './tonight-kit';
import { Belt } from './tonight-belt';
import { Host } from './tonight-more';
import { cap, isMe, listed } from './tonight-words';
import { KNOWN, MINE } from '../data/me';

interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}
/** Ten places around the number, hung by somebody in a hurry. Fractions of the stage, middle of the poster. All of them hang whole. */
const WIDE: [number, number, number, number][] = [
  [0.262, 0.265, 1.26, -3],
  [0.738, 0.28, 1.24, 2.4],
  [0.09, 0.505, 1, 2],
  [0.912, 0.505, 1, -2.2],
  [0.264, 0.745, 1.24, 2.2],
  [0.738, 0.755, 1.26, -1.8],
  [0.088, 0.175, 0.97, -2.4],
  [0.912, 0.832, 0.97, 2.4],
  [0.914, 0.178, 0.97, 1.8],
  [0.09, 0.832, 0.97, -1.6],
];
const TALL: [number, number, number, number][] = [
  [0.168, 0.13, 1, -2],
  [0.832, 0.132, 1, 1.8],
  [0.5, 0.126, 1, 0.8],
  [0.165, 0.376, 1, 1.8],
  [0.835, 0.378, 1, -1.8],
  [0.168, 0.624, 1, -1.6],
  [0.832, 0.626, 1, 2],
  [0.17, 0.872, 1, 1.4],
  [0.83, 0.872, 1, -1.8],
  [0.5, 0.872, 1, -0.8],
];

/** Somebody of the last round who is not back: the shape in black paper, so that everybody knows whom to call. */
function Gone({ id, w, h, seed }: { id: string; w: number; h: number; seed: number }) {
  const s = seatOf(id),
    as = artOf(id),
    champ = photo(as) ? 'New' : as,
    name = s.name.toUpperCase(),
    f = useFont(name),
    m = 24,
    bar = h * 0.155,
    e = Math.max(5, w * 0.04);
  return (
    <Bake
      w={w + m * 2}
      h={h + m * 2}
      need={[]}
      on={[f, champ, useReady([cutFile(champ)])]}
      style={{ left: -m, top: -m }}
      label={`${s.name} is not back yet`}
      draw={(g) => {
        const line = () => {
          g.beginPath();
          trace(
            g,
            scrapLine(w + 28, h + 28, 14, seed, 0.16).map(([x, y]): [number, number] => [
              x + m - 14,
              y + m - 14,
            ]),
          );
        };
        g.save();
        g.shadowColor = 'rgba(0,0,0,.35)';
        g.shadowBlur = 8;
        g.shadowOffsetY = 4;
        g.fillStyle = '#cbbfa2';
        line();
        g.fill();
        g.restore();
        g.save();
        line();
        g.clip();
        g.translate(m, m);
        g.beginPath();
        g.rect(e, e, w - e * 2, h - e * 2);
        g.clip();
        g.fillStyle = '#b7a988';
        g.fillRect(0, 0, w, h);
        const p = stand(
          champ,
          seed % 2 ? 'blue' : 'red',
          w,
          h - bar,
          [w * 0.5, h * 0.4],
          Math.min(w, h * 0.78) * 0.25,
          h - bar,
        );
        if (p) cutout(g, champ, p, { ink: '#1a1516', lift: 0 });
        g.fillStyle = '#1a1516';
        g.fillRect(0, h - bar - e, w, bar + e);
        g.fillStyle = PAPER;
        setLine(g, name, e + w * 0.035, h - bar - e + bar * 0.17, w - e * 2 - w * 0.07, bar * 0.68);
        g.fillStyle = '#ffc629';
        g.fillRect(0, h * 0.63, w, h * 0.125);
        g.fillStyle = '#0d0b0c';
        g.font = `800 ${Math.max(11, Math.min(h * 0.085, w * 0.13))}px Arc`;
        g.textAlign = 'center';
        g.fillText('not back yet', w / 2, h * 0.63 + h * 0.09);
        g.restore();
      }}
    />
  );
}
/** A place that is still free: what is left of the bill that somebody ripped off there. */
function Free({ w, h, seed }: { w: number; h: number; seed: number }) {
  return (
    <Bake
      w={w + 20}
      h={h + 20}
      on={[seed]}
      style={{ left: -10, top: -10 }}
      draw={(g) => {
        g.translate(10, 10);
        g.save();
        g.fillStyle = 'rgba(255,250,232,.5)';
        g.beginPath();
        trace(
          g,
          scrapLine(w + 16, h + 16, 8, seed + 7, 0.35).map(([x, y]): [number, number] => [x - 8, y - 8]),
        );
        g.fill();
        g.restore();
        g.save();
        g.shadowColor = 'rgba(0,0,0,.4)';
        g.shadowBlur = 5;
        g.shadowOffsetY = 2;
        g.fillStyle = '#f7eed8';
        const M = 6;
        for (const [x, y, a, b] of [
          [0.02, 0.02, 0.42, 0.16],
          [0.7, 0.03, 0.27, 0.2],
          [0.03, 0.8, 0.25, 0.17],
          [0.52, 0.85, 0.45, 0.12],
        ] as const) {
          const W = w * a,
            H = h * b;
          g.save();
          g.translate(w * x, h * y);
          g.beginPath();
          trace(g, scrapLine(W + M * 2, H + M * 2, M, seed + Math.round(x * 90 + y * 40), 0.9));
          g.fill();
          g.restore();
        }
        g.restore();
      }}
    />
  );
}

export function Door({ w, h, tall }: Box) {
  const n = useNight(),
    live = useLive(),
    here = n.here.slice(0, 10),
    c = n.here.length,
    has = demo.belt.before,
    ok = useReady([WALL, WEAR, ...here.map((id) => cutFile(artOf(id)))]),
    font = useFont('0123456789 THE LOBBY IS OPEN ROUND');
  // who came since the last picture, and the numbers that hung here before
  const mem = useRef({ here, c, fresh: null as string | null, top: [c] }).current;
  if (mem.here.join() !== here.join() || mem.c !== c) {
    mem.fresh = here.filter((id) => !mem.here.includes(id)).pop() ?? null;
    mem.here = here;
    if (mem.c !== c) mem.top = [...mem.top.slice(-2), c];
    mem.c = c;
  }
  const slots = useMemo<Slot[]>(() => {
    const pw = tall ? Math.min(w * 0.3, h * 0.172) : Math.min(w * 0.148, h * 0.226),
      a = tall ? 1.4 : 1.36;
    return (tall ? TALL : WIDE).map(([x, y, k, t]) => ({
      x: x * w - (pw * k) / 2,
      y: y * h - (pw * a * k) / 2,
      w: pw * k,
      h: pw * a * k,
      tilt: t,
    }));
  }, [w, h, tall]);
  // the ten of the round before keep their places, somebody new takes the last one that is free
  const { at, away } = useMemo(() => {
    const old = (demo.earlier[demo.earlier.length - 1]?.all ?? []).map((e) => e.player),
      at = new Map<string, number>(),
      free = new Set(slots.map((_, i) => i)),
      put = (id: string, i: number) => {
        at.set(id, i);
        free.delete(i);
      };
    for (const id of here) {
      const i = old.indexOf(id);
      if (i >= 0) put(id, i);
    }
    for (const id of here)
      if (!at.has(id)) put(id, old.length ? ([...free].pop() ?? 0) : ([...free][0] ?? 0));
    return { at, away: BLIND ? [] : old.filter((id, i) => !at.has(id) && free.has(i) && (put(id, i), true)) };
  }, [here.join(), slots]);
  const full = c >= 10,
    late = mem.fresh !== null,
    last = mem.fresh ? slots[at.get(mem.fresh)!]! : null,
    sw = tall ? w * 0.36 : Math.min(w * 0.27, h * 0.56),
    sh = tall ? h * 0.3 : h * 0.72,
    sx = (w - sw) / 2,
    sy = tall ? h * 0.247 : h * 0.07;
  useCues(late ? arrival(c, 320) : [], [mem.fresh, ok], ok);
  const knock = useKnock<HTMLDivElement>([mem.fresh], late ? 430 : 120, late ? 1 : 1.3, ok),
    missing = 10 - c,
    host = !!live?.admin && !!live.roll,
    gone = away.filter((id) => !isMe(id)).map(nameOf),
    mine = away.some(isMe),
    outside = KNOWN && !BLIND && !n.here.includes(MINE!);
  // one line, the one that helps right now
  const says = BLIND
    ? 'Nobody told the site the teams, so nobody here knows who is with whom. The result comes by itself.'
    : !c
      ? 'Whoever joins it in the game hangs here.'
      : host
        ? null
        : full
          ? `${c > 10 ? `${cap(word(c))} are here, ten play.` : 'All ten are here.'} Sit five and five in the lobby, then the teams hang here.`
          : outside
            ? `${isMe(has.player) ? 'You have the belt.' : mine && !gone.length ? 'Everybody is back, only you are missing.' : mine ? 'You are not back yet.' : 'You are not here yet.'} Join the lobby in the game.`
            : gone.length && gone.length < 4
              ? `Not back yet: ${listed(gone)}.`
              : gone.length
                ? `${cap(word(gone.length))} from the last round are not back yet.`
                : n.here.includes(has.player)
                  ? `${isMe(has.player) ? 'You have' : `${nameOf(has.player)} has`} the belt.`
                  : `${nameOf(has.player)} has the belt and is not here yet.`;
  const free = tall ? sw : slots[1]!.x - slots[0]!.x - slots[0]!.w - 26,
    big = w > 1700 && h > 900 ? 1.35 : 1,
    tw = tall ? sw + 6 : Math.min(460 * big, free),
    rows = says ? Math.ceil((says.length * 10.4 * big) / (tw - 40)) : 1,
    th = tall ? h * 0.196 : (30 + rows * 27) * big,
    ty = tall ? sy + sh + h * 0.012 : Math.min(h - th - 14, sy + sh + 16);
  const print = (g: Parameters<Parameters<typeof Bake>[0]['draw']>[0], x: number, i: number) => {
    const W = sw + 60,
      H = sh + 60,
      lines = BLIND ? ['ROUND', String(demo.round.inNight)] : ['THE', 'LOBBY', 'IS OPEN'];
    scrap(g, W, H, {
      seed: x * 7 + 3 + i,
      tone: x >= 10 ? 'gold' : 'paper',
      m: 30,
      rough: 0.6,
      fibre: 5,
      lift: 12,
    });
    if (BLIND) {
      bigSheet(g, W, H, lines[0]!, { x: 30 + sw * 0.07, y: 30 + sh * 0.07, w: sw * 0.86, cap: sh * 0.2 });
      bigSheet(g, W, H, lines[1]!, { x: 30 + sw * 0.12, y: 30 + sh * 0.31, w: sw * 0.76, cap: sh * 0.46 });
    } else if (x)
      bigSheet(g, W, H, String(x), {
        x: 30 + sw * 0.07,
        y: 30 + sh * 0.065,
        w: sw * 0.86,
        cap: sh * (tall ? 0.52 : 0.6),
      });
    else
      lines.forEach((t, j) =>
        bigSheet(g, W, H, t, {
          x: 30 + sw * 0.08,
          y: 30 + sh * (0.08 + j * 0.3),
          w: sw * 0.84,
          cap: sh * 0.24,
        }),
      );
  };
  return (
    <div className="tn-door">
      <Bake className="tn-under" w={w} h={h} need={[WALL]} on={[]} draw={(g) => wall(g, w, h, 1, 0.45)} />
      {ok && (
        <div ref={knock} className="tn-fill">
          {slots.map((s, i) =>
            ![...at.values()].includes(i) && !BLIND ? (
              <div
                key={'free' + i}
                className="tn-spot"
                style={{ left: s.x, top: s.y, width: s.w, height: s.h, rotate: s.tilt + 'deg' }}
              >
                <Free w={s.w} h={s.h} seed={i * 13 + 5} />
              </div>
            ) : null,
          )}
          {away.map((id) => {
            const s = slots[at.get(id)!]!;
            return (
              <div
                key={'gone' + id}
                className="tn-spot tn-paste"
                style={css({
                  left: s.x,
                  top: s.y,
                  width: s.w,
                  height: s.h,
                  rotate: s.tilt + 'deg',
                  zIndex: isMe(id) ? 8 : undefined,
                  '--d': '.1s',
                })}
              >
                <Gone id={id} w={s.w} h={s.h} seed={at.get(id)! + 2} />
                {isMe(id) && <span className="tn-you box">You</span>}
              </div>
            );
          })}
          {here.map((id, j) => {
            const i = at.get(id)!,
              s = slots[i]!,
              now = late && id === mem.fresh,
              name = nameOf(id),
              belt = id === has.player,
              me = isMe(id);
            return (
              <div
                key={id}
                className={cx('tn-spot', now ? 'tn-arrive' : !late && 'tn-paste')}
                style={css({
                  left: s.x,
                  top: s.y,
                  width: s.w,
                  height: s.h,
                  rotate: s.tilt + 'deg',
                  zIndex: now ? 9 : me ? 8 : 1 + (i % 3),
                  '--dx': w / 2 - s.x - s.w / 2 + 'px',
                  '--dy': h / 2 - s.y - s.h / 2 + 'px',
                  '--big': Math.min((h * 0.98) / s.h, (w * 0.9) / s.w),
                  '--d': now ? '0s' : j * 0.05 + 's',
                })}
              >
                <Flyer
                  w={s.w}
                  h={s.h}
                  champ={artOf(id)}
                  name={name}
                  print={belt || i % 2 === 0 ? 'gold' : 'paper'}
                  seed={i + 2}
                  label={`${name} is here${belt ? ' and has the belt' : ''}`}
                />
                {belt && (
                  <Belt
                    r={has}
                    w={s.w * 0.74}
                    style={{ left: s.w * 0.13, top: s.h * 0.655 - (s.w * 0.74) / 5.2 }}
                  />
                )}
                {me && <span className="tn-you box">You</span>}
              </div>
            );
          })}
          {late && last && (
            <Burst
              x={last.x + last.w / 2}
              y={last.y + last.h / 2}
              seed={c}
              d={0.42}
              n={18}
              far={Math.min(260, w * 0.3)}
              tones={['#efe7d3', '#d8cbb0', '#2fa28c', '#a59b8b']}
            />
          )}
          <div
            className="tn-count"
            style={{ left: sx - 30, top: sy - 30, width: sw + 60, height: sh + 60 }}
            role="status"
          >
            {mem.top.map((x, i) => {
              const top = i === mem.top.length - 1;
              return (
                <div
                  key={i + ':' + x}
                  className={cx('tn-fill', top && 'tn-paste')}
                  style={css({ rotate: ((x * 37) % 7) - 3 + 'deg', '--d': late ? '.6s' : '.5s' })}
                >
                  <Bake w={sw + 60} h={sh + 60} need={[WEAR]} on={[x, font]} draw={(g) => print(g, x, i)} />
                  {(x > 0 || BLIND) && (
                    <p
                      className="tn-of"
                      style={{
                        bottom: 30 + sh * 0.055,
                        fontSize: Math.max(tall ? 17 : 20, sw * (tall ? 0.118 : 0.088)),
                      }}
                    >
                      {BLIND ? (
                        <>is being played</>
                      ) : x > 10 ? (
                        <>
                          are here.<b>Ten play</b>
                        </>
                      ) : x === 10 ? (
                        <>
                          of 10.<b>We are on</b>
                        </>
                      ) : (
                        <>
                          of 10 are here.<b>{10 - x} missing</b>
                        </>
                      )}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {says ? (
            <Scrap
              className="tn-paste"
              seed={12}
              tone="ink"
              w={tw}
              h={th}
              x={(w - tw) / 2}
              y={ty}
              tilt={tall ? -0.8 : -1.2}
              style={css({ '--d': '.75s', zIndex: 12 })}
            >
              <p
                className="tn-stake tn-wrap"
                style={{
                  maxWidth: tw - (tall ? 16 : 36),
                  fontSize: tall ? Math.max(15.5, Math.min(19, w * 0.043)) : undefined,
                }}
              >
                {says}
              </p>
            </Scrap>
          ) : (
            host && (
              <div
                className="tn-paste"
                style={css({
                  position: 'absolute',
                  left: (w - tw) / 2,
                  width: tw,
                  top: ty,
                  zIndex: 12,
                  '--d': '.75s',
                })}
              >
                <Host
                  kind="roll"
                  className="big"
                  note={
                    tall
                      ? 'Or sit five and five.'
                      : 'Or sit five and five in the lobby, then the teams hang here by themselves.'
                  }
                />
              </div>
            )
          )}
          {missing > 0 && c > 0 && (
            <span className="tn-hide" role="status">
              {missing} missing
            </span>
          )}
        </div>
      )}
    </div>
  );
}
