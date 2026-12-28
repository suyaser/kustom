// The ten faces of the round, corner against corner, with everything that sticks to them. What friends throw flies across, live.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LANES, player } from '../data/facts';
import { BLIND, HOLDER, lanePair, LOOSE, seatOf, type Night, type Seat, type Thrown } from '../night';
import { torn } from '../ui/kit';
import type { G } from '../ui/paint';
import { Belt } from './belt';
import { Air, chip, pack, plate, type Mark } from './booth';
import { calm, viewOf, Wall, type Size } from './bits';
import { marksOn } from './marks';
import { Shot, targetOf, type Rect, type Spot } from './shot';
import { isMe, laneOf } from './say';
import { DomMark } from '../ui/dom';
import { isDom, theDom } from './dom-say';

interface Pair {
  lane: string | null;
  a: Seat;
  b: Seat | null;
  belt: boolean;
}
const known = (id: string) => {
  try {
    return !!player(id);
  } catch {
    return false;
  }
};
/** Lane against lane, a guess with its question mark. When nobody told the sides: whoever is in the lobby, two by two. */
const pairs = (here: string[]): Pair[] => {
  if (!BLIND)
    return LANES.map((lane) => {
      const p = lanePair(lane);
      return {
        lane: laneOf(p.blue, p.red),
        a: p.blue,
        b: p.red,
        belt: p.blue.sure && p.red.sure && !LOOSE && (p.blue.id === HOLDER.id || p.red.id === HOLDER.id),
      };
    });
  const all = here.filter(known).map((id): Seat => ({ ...seatOf(id) }));
  return Array.from({ length: Math.ceil(all.length / 2) }, (_, i) => ({
    lane: null,
    a: { ...all[i * 2]!, side: 'blue' },
    b: all[i * 2 + 1] ? { ...all[i * 2 + 1]!, side: 'red' } : null,
    belt: false,
  }));
};
type Pt = [number, number];
type Seen = { marks: Mark[]; hits: number; sent: number; air: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** `y`: where it begins in the scene. `live`: things fly, somebody is looking. `quiet`: without a sound. */
export function Ten({
  w,
  h,
  y,
  n,
  live,
  quiet,
  press,
}: Size & {
  y: number;
  n: Night;
  live: boolean;
  quiet?: boolean;
  press: (s: Seat, from: Rect | undefined, keys: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    sky = useRef<HTMLCanvasElement>(null),
    air = useRef<Air | null>(null),
    spot = useRef(new Map<string, Spot>()),
    els = useRef(new Map<string, HTMLElement>()),
    [, tick] = useState(0);
  const list = useMemo(() => pairs(n.here), [BLIND ? n.here.join() : '']),
    main = h / Math.max(1, list.length) > 70 ? 1.4 : 1.22,
    base = Math.min(
      170,
      h /
        Math.max(
          1,
          list.reduce((a, p) => a + (p.belt ? main : 1), 0),
        ),
    ),
    hs = list.map((p) => (p.belt ? base * main : base)),
    y0 = (h - hs.reduce((a, x) => a + x, 0)) / 2,
    ys = hs.map((_, i) => y0 + hs.slice(0, i).reduce((a, x) => a + x, 0));
  const vis = useRef(new Map<string, Seen>()),
    seen = useRef(new Set<Thrown>(n.log)),
    look = (id: string): Seen => {
      let v = vis.current.get(id);
      if (!v) {
        const m = marksOn(n, id);
        v = { marks: [...m], hits: n.hits[id] ?? 0, sent: m.length, air: 0 };
        vis.current.set(id, v);
      }
      return v;
    };
  // the tear between the corners leans a little, like on every bill here
  const half = w / 2,
    lean = Math.min(13, w * 0.032),
    bw = half + lean + 8,
    rx = half - lean - 9,
    rw = w - rx + 2;
  /** Everything in a row that depends on how high it is. The fight for the belt is the main event and gets more room. */
  const row = (i: number) => {
    const rh = hs[i]!,
      r = Math.min(rh * 0.42, half * 0.225),
      nh = clamp(rh * 0.3, 21, 38);
    return {
      rh,
      r,
      fx: Math.max(r * 1.02, half * 0.25),
      nh,
      ny: rh - nh - Math.max(4, rh * 0.05),
      cs: clamp(rh * 0.2, 15, 25),
      bw: Math.min(w * 0.3, clamp((rh - nh - 32) * 1.5, 46, 170)),
    };
  };
  const face = (i: number, red: boolean): Pt => {
      const { fx, rh } = row(i);
      return [red ? w - fx : fx, ys[i]! + rh * 0.47];
    },
    where = new Map<string, { at: Pt; x: number; y: number; w: number; h: number }>();
  list.forEach((p, i) => {
    where.set(p.a.id, { at: face(i, false), x: 0, y: ys[i]!, w: bw, h: hs[i]! });
    if (p.b) where.set(p.b.id, { at: face(i, true), x: rx, y: ys[i]!, w: rw, h: hs[i]! });
  });
  const top = Math.max(0, ...list.flatMap((p) => [p.a, p.b]).map((s) => (s ? look(s.id).hits : 0)));

  useLayoutEffect(() => {
    const c = sky.current;
    if (!c) return;
    const a = (air.current = new Air(c, viewOf(c)));
    return () => {
      a.destroy();
      air.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    air.current?.size(w, h);
  }, [w, h]);
  useEffect(() => {
    if (!live) air.current?.settle();
  }, [live]);
  useEffect(() => {
    const v = viewOf(box.current),
      fly = live && !!air.current && !calm(box.current) && v.document.visibilityState !== 'hidden',
      news = n.log.filter((t) => !seen.current.has(t)).reverse();
    let wait = 0;
    for (const t of news) {
      seen.current.add(t);
      const e = where.get(t.to);
      if (!e) continue;
      const s = look(t.to),
        all = marksOn(n, t.to),
        fresh = all.slice(s.sent),
        place = spot.current.get(t.to);
      s.sent = all.length;
      if (!fly || isMe(t.by) || !place) continue;
      const k = clamp(t.hits, 1, 6),
        from = where.get(t.by),
        cut = (len: number, i: number) => Math.round((len * i) / k);
      for (let i = 0; i < k; i++) {
        const some = fresh.slice(cut(fresh.length, i), cut(fresh.length, i + 1)),
          more = cut(t.hits, i + 1) - cut(t.hits, i),
          m = some[0] ?? pack('tomato', 0.42 + ((i * 7) % 5) * 0.04, 0.36 + ((i * 3) % 4) * 0.03),
          [px, py] = place.at(m),
          to: Pt = [e.x + clamp(px, 12, e.w - 14), e.y + clamp(py, 8, e.h - 10)];
        s.air++;
        air.current!.send(m, from ? from.at : [half + ((i % 3) - 1) * 30, h + 26], to, {
          size: clamp(base * 0.5, 30, 62),
          wait: wait + i * 0.12,
          tag: !from && i === 0 ? seatOf(t.by).name : undefined,
          land: () => {
            s.air--;
            s.marks = [...s.marks, ...some];
            s.hits += more;
            tick((x) => x + 1);
            if (quiet) return;
            els.current
              .get(t.to)
              ?.animate?.(
                [
                  { translate: '0 0' },
                  { translate: `${from && from.at[0] > to[0] ? -4 : 4}px 2px` },
                  { translate: '-1px -1px' },
                  { translate: '0 0' },
                ],
                190,
              );
          },
        });
      }
      wait += 0.5;
    }
    // whoever has nothing in the air shows exactly what the evening knows
    let changed = false;
    for (const [id, s] of vis.current) {
      if (s.air) continue;
      const m = marksOn(n, id),
        hits = n.hits[id] ?? 0;
      if (s.hits !== hits || s.marks.length !== m.length) {
        s.marks = [...m];
        s.hits = hits;
        s.sent = m.length;
        changed = true;
      }
    }
    if (changed) tick((x) => x + 1);
  }, [n, live]);

  const one = (s: Seat, i: number, red: boolean, p: Pair) => {
    const { rh, r, fx, nh, ny, cs } = row(i),
      W = red ? rw : bw,
      v = look(s.id),
      seed = i * 8 + (red ? 5 : 1),
      t0 = red ? half + lean - rx : 0,
      t1 = red ? half - lean - rx : 0,
      rough = clamp(rh / 260, 0.16, 0.4),
      up = 3,
      dn = rh - 1.5,
      edge = (g: number): Pt[] =>
        red
          ? [
              ...torn(t0 - (g ? 0 : 5), up + g, W + 6, up + g, seed + g, rough),
              ...torn(W + 6, dn - g, t1 - (g ? 0 : 5), dn - g, seed + 9 + g, rough),
              ...torn(t1 - (g ? 0 : 5), dn - g, t0 - (g ? 0 : 5), up + g, seed + 19 + g, rough * 1.2),
            ]
          : [
              ...torn(-6, up + g, W, up + g, seed + g, rough),
              ...torn(W, dn - g, -6, dn - g, seed + 9 + g, rough),
            ];
    const nx = red ? 13 : half * 0.35,
      nw = red ? W - half * 0.35 - 13 : half - lean - 5 - nx,
      gold = v.hits > 4 && v.hits === top,
      me = isMe(s.id);
    // the sign of a dominator stands on the inner corner of their name. In a low row the word of the lane reaches down there, and in the row of the belt the belt does: then it stands right beside that
    const dom = !!p.lane && isDom(s),
      z = clamp(rh * 0.27, 16, 26),
      zy = ny - z,
      word = zy < 27 ? ((p.lane?.length ?? 0) * 8.6 + (p.belt && rh < 78 ? 72 : 20)) / 2 : 0,
      mid = Math.max(word, p.belt && rh >= 78 ? row(i).bw / 2 + 4 : 0),
      zx = red ? Math.max(nx - 3, half + mid - 2 - rx) : Math.min(nx + nw + 3, half - mid + 2) - z;
    const over = (g: G) => {
      plate(g, targetOf(s, [], 0), nx, ny, nw, nh, seed + 40, red ? 0.018 : -0.018);
      if (v.hits)
        chip(g, v.hits, red ? nx + nw - 3 : nx + 3, ny - cs * 1.42 + 1, cs, {
          right: red,
          gold,
          tilt: red ? 0.05 : -0.05,
        });
    };
    return (
      <button
        key={s.id}
        type="button"
        ref={(e) => {
          if (e) els.current.set(s.id, e);
        }}
        className="cr-one"
        style={{ left: red ? rx : 0, top: ys[i], width: W, height: rh, zIndex: red ? 3 : 2 }}
        aria-label={`${s.name}${p.lane ? `, ${p.lane}` : ''}${BLIND ? '' : `, ${s.side}`}${dom ? `, ${theDom(s.lane)}` : ''}. Hit ${v.hits} times. Throw.`}
        onClick={(e) => {
          const q = spot.current.get(s.id)?.whole;
          press(s, q && { x: (red ? rx : 0) + q.x, y: y + ys[i]! + q.y, w: q.w, h: q.h }, e.detail === 0);
        }}
      >
        <Shot
          seat={s}
          marks={v.marks}
          hits={v.hits}
          frame={{
            w: W,
            h: rh,
            mark: 0.52,
            at: [red ? W - fx : fx, rh * 0.47],
            r,
            shape: edge(3),
            under: edge(0),
          }}
          on={`${red}|${gold}|${Math.round(r)}`}
          over={over}
          spot={spot}
        />
        {dom && <DomMark size={z} rim className="cm-dom" style={{ left: zx, top: zy }} />}
        {me && (
          <b className="cm-you" style={{ [red ? 'right' : 'left']: 4, bottom: 5 }}>
            YOU
          </b>
        )}
        {!p.belt && s.id === HOLDER.id && rh > 58 && (
          <span
            className="cr-has"
            style={{
              [red ? 'left' : 'right']: red ? 18 : lean + 14,
              top: Math.max(6, ny - cs * 1.42 - rh * 0.3),
            }}
          >
            <Belt w={clamp(rh * 0.62, 40, 90)} name={HOLDER.name} label="has the belt" />
          </span>
        )}
      </button>
    );
  };
  return (
    <div ref={box} className="cr-ten" style={{ top: y, height: h }}>
      <Wall w={w} h={h} dim={0.55} fy={0.6} />
      {list.map((p, i) => (
        <div key={p.a.id}>
          {one(p.a, i, false, p)}
          {p.b && one(p.b, i, true, p)}
          {p.lane && (
            <span className="cr-mid" data-belt={p.belt || undefined} style={{ top: ys[i]! + (i ? 1 : 5) }}>
              {p.belt && hs[i]! < 78 && <Belt w={40} label="for the belt" />}
              {p.lane}
            </span>
          )}
          {p.belt && hs[i]! >= 78 && (
            <span className="cr-prize2" style={{ top: ys[i]! + (i ? 26 : 30), width: row(i).bw }}>
              <Belt w={row(i).bw} name={HOLDER.name} label={`${HOLDER.name} has the belt`} />
            </span>
          )}
        </div>
      ))}
      <canvas ref={sky} className="cr-sky" style={{ width: w, height: h }} aria-hidden />
    </div>
  );
}
