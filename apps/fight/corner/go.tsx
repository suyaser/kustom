// One go: the count to ten in the booth, then how it went. For whoever is down, and for whoever sits in the stands.
import { useEffect, useRef, useState } from 'react';
import { night, seatOf, type Seat } from '../night';
import { asset } from '../ui/kit';
import { mountBooth, type Booth, type EndReport } from './booth';
import { hear, viewOf, type Size } from './bits';
import { marksOn, MINE_ID } from './marks';
import { Score } from './score';
import { targetOf, type Rect } from './shot';

/** Whoever threw once knows how it works. */
const learnt = globalThis as { __THREW?: number };
export function Go({
  w,
  h,
  seat,
  from,
  keys,
  stop,
  done,
}: Size & {
  seat: Seat;
  from?: Rect;
  keys: boolean /** the words on the button that ends it early */;
  stop: string /** `null`: ended early */;
  done: (r: EndReport | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    booth = useRef<Booth | null>(null),
    [report, tell] = useState<EndReport | null>(null),
    round = useRef(night.get().since),
    after = useRef(done);
  after.current = done;
  // only what I threw goes out: everything else on the poster is there already
  const send = (r: EndReport) => {
    if (r.thrown) learnt.__THREW = (learnt.__THREW ?? 0) + 1;
    if (!r.hits || night.get().since !== round.current) return;
    const had = night.get().marks[r.id];
    night.threw(r.id, r.hits, [...(Array.isArray(had) ? had : []), ...r.mine]);
  };
  const leave = () => {
    const r = booth.current?.leave();
    if (r) send(r);
    after.current(null);
  };
  useEffect(() => {
    const e = box.current!,
      v = viewOf(e),
      n = night.get(),
      marks = [...marksOn(n, seat.id)],
      b = (booth.current = mountBooth(e, {
        assets: asset,
        onSound: hear,
        lightsOut: false,
        onEnd: (r) => {
          send(r);
          tell(r);
        },
      }));
    b.start(targetOf(seat, marks, n.hits[seat.id] ?? 0), {
      best: n.best?.hits ?? 0,
      from,
      keys,
      hint: learnt.__THREW ? undefined : keys ? 'SPACE THROWS' : 'HIT THE FACE',
    });
    e.querySelector('canvas')?.focus({ preventScroll: true });
    // friends who throw at the same face right now fly in from the side, with exactly what they threw
    let have = marks.length;
    const seen = new Set(n.log),
      ids: number[] = [],
      off = night.sub(() => {
        const m = night.get();
        for (const t of [...m.log].reverse()) {
          if (seen.has(t)) continue;
          seen.add(t);
          if (t.to !== seat.id) continue;
          const all = marksOn(m, seat.id),
            fresh = all.slice(have);
          have = all.length;
          if (t.by === MINE_ID) continue;
          const by = seatOf(t.by).name;
          fresh
            .slice(0, 10)
            .forEach((mark, i) => ids.push(v.setTimeout(() => b.remote({ by, mark }), 120 + i * 150)));
          b.add(fresh.slice(10));
        }
      });
    const key = (k: KeyboardEvent) => {
      if (k.key === 'Escape') {
        k.stopPropagation();
        leave();
      }
    };
    v.document.addEventListener('keydown', key);
    return () => {
      off();
      ids.forEach((x) => v.clearTimeout(x));
      v.document.removeEventListener('keydown', key);
      b.destroy();
      booth.current = null;
    };
  }, [seat.id]);
  const was = useRef(w * 10000 + h);
  useEffect(() => {
    const now = w * 10000 + h;
    if (now !== was.current) {
      was.current = now;
      booth.current?.resize();
    }
  }, [w, h]);
  return (
    <>
      <div ref={box} className="cr-booth" style={{ width: w, height: h }} />
      {report ? (
        <Score w={w} h={h} report={report} seat={seat} over={() => after.current(report)} />
      ) : (
        <button type="button" className="cr-stop" onClick={leave}>
          {stop}
        </button>
      )}
    </>
  );
}
