// The round is over. The winning corner storms the page from its side, the belt goes over, the five fights stand below.
import { useMemo } from 'react';
import { cx, Line, torn, type Side } from '../ui/kit';
import { Bake, sheet, strip, trace } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import type { Seat } from '../night';
import { demo, LANES, score, signed } from '../data/facts';
import {
  bust,
  Carved,
  Cut,
  INK,
  photo,
  roof,
  Scrap,
  setLine,
  slip,
  useFont,
  useReady,
  valley,
  within,
  type Placed,
} from './tonight-press';
import { WEAR } from './tonight-tex';
import { bigSheet, Burst, css, Dom, team, useCues, useKnock, type Box } from './tonight-kit';
import { Belt } from './tonight-belt';
import { beltDid, isMe, LANED } from './tonight-words';
import { DomMark } from '../ui/dom';
import { inward, isDom, movedSay, theDom, worthSay } from '../corner/dom-say';

/** x, y of the face and its size, in parts of the stage. Whoever has the belt stands in front, in the middle. */
const WIDE: [number, number, number][] = [
    [0.275, 0.52, 0.09],
    [0.735, 0.53, 0.104],
    [0.085, 0.47, 0.106],
    [0.915, 0.47, 0.098],
  ],
  TALL: [number, number, number][] = [
    [0.17, 0.3, 0.05],
    [0.83, 0.3, 0.05],
    [0.13, 0.445, 0.043],
    [0.87, 0.445, 0.043],
  ];
const named = (s: Seat, o: Seat) => {
  const dom = [s, o].find((x) => isDom(x, true));
  return `${LANED ? `${s.lane}: ` : ''}${s.name} ${score(s.entry)} beat ${o.name} ${score(o.entry)}${dom ? `. ${dom.name} is ${theDom(dom.lane)}` : ''}`;
};

/** One of the five on the page: where the face is, the scissors' line around it, and how the painting lies for that. */
interface Man {
  s: Seat;
  at: [number, number];
  r: number;
  z: number;
  crop?: [number, number][];
  p: Placed | null;
}

/** What a fight ended like: the winner on bright paper, below whoever stood on the other side. Both names can be read. */
function Result({ s, o, w, h, i }: { s: Seat; o: Seat; w: number; h: number; i: number }) {
  const f = useFont(s.name + o.name + '0123456789/YOU'),
    a = h * 0.56,
    b = h * 0.4,
    belt = s.id === demo.belt.after.player,
    mvp = s.entry.mark === 'MVP';
  return (
    <Bake
      w={w + 40}
      h={h + 40}
      need={[WEAR]}
      on={[f, s.name, o.name]}
      style={{ left: -20, top: -20 }}
      label={named(s, o)}
      draw={(g) => {
        g.save();
        g.translate(20 + w * 0.03, 20 + a * 1.02);
        g.rotate(0.01 * (i % 2 ? 1 : -1));
        g.translate(-26, -24);
        strip(g, o.side, w * 0.95 + 52, b + 48, 60 + i);
        g.translate(26, 24);
        g.fillStyle = INK;
        setLine(g, o.name.toUpperCase(), w * 0.04, b * 0.27, w * 0.52, b * 0.44, 0.6);
        setLine(g, score(o.entry), w * 0.62, b * 0.27, w * 0.29, b * 0.44);
        g.restore();
        g.save();
        g.translate(20, 20);
        g.rotate(0.01 * (i % 2 ? -1 : 1));
        g.translate(-26, -24);
        strip(g, s.side, w + 52, a + 48, 20 + i);
        bigSheet(g, w + 52, a + 48, s.name.toUpperCase(), {
          x: 26 + w * 0.045,
          y: 24 + a * 0.12,
          w: w * 0.91,
          cap: a * 0.38,
        });
        bigSheet(g, w + 52, a + 48, score(s.entry), {
          x: 26 + w * 0.045,
          y: 24 + a * 0.6,
          w: w * (belt && !mvp ? 0.91 : 0.6),
          cap: a * 0.28,
        });
        if (mvp) {
          g.fillStyle = INK;
          g.fillRect(26 + w * 0.7, 24 + a * 0.57, w * 0.25, a * 0.34);
          g.fillStyle = '#ffd21a';
          setLine(g, 'MVP', 26 + w * 0.73, 24 + a * 0.64, w * 0.19, a * 0.2);
        }
        g.restore();
      }}
    />
  );
}
/** The same on a phone: one line for each fight. */
function Row({ s, o, w, h, i }: { s: Seat; o: Seat; w: number; h: number; i: number }) {
  const f = useFont(s.name + o.name + '0123456789/YOU');
  return (
    <Bake
      w={w + 52}
      h={h + 48}
      need={[WEAR]}
      on={[f, s.name]}
      style={{ left: -26, top: -24 }}
      label={named(s, o)}
      draw={(g) => {
        g.save();
        g.translate(w * 0.48, 2);
        strip(g, o.side, w * 0.52 + 52, h + 44, 60 + i);
        g.restore();
        strip(g, s.side, w * 0.53 + 34, h + 48, 20 + i);
        const y = 24 + h * 0.3,
          c = h * 0.4;
        const who = (x: Seat, x0: number, k: number) => {
          if (isMe(x.id)) {
            g.fillStyle = '#e4002e';
            g.fillRect(26 + x0, 24 + h * 0.17, k, h * 0.66);
            g.fillStyle = '#fffdf6';
            setLine(g, 'YOU', 26 + x0 + k * 0.24, y, k * 0.52, c);
          } else {
            g.fillStyle = INK;
            setLine(g, x.name.toUpperCase(), 26 + x0, y, k, c, 0.6);
          }
        };
        who(s, 8, w * 0.315);
        who(o, w * 0.745, w * 0.24);
        g.fillStyle = INK;
        setLine(g, score(s.entry), 26 + w * 0.355, y, w * 0.15, c);
        setLine(g, score(o.entry), 26 + w * 0.57, y, w * 0.15, c);
      }}
    />
  );
}

export function Over({ w, h, tall }: Box) {
  const W: Side = demo.round.winner,
    L: Side = W === 'red' ? 'blue' : 'red',
    won = team(W),
    lost = team(L),
    mid = Math.max(
      0,
      won.findIndex((s) => s.id === demo.belt.after.player),
    ),
    says = beltDid(demo.round),
    me = [...won, ...lost].find((s) => isMe(s.id)) ?? null;
  const files = won.map((s) => cutFile(s.champ)),
    ok = useReady([...files, WEAR]),
    title = `${W === 'red' ? 'RED' : 'BLUE'} CORNER WINS`,
    font = useFont(title),
    side = won.filter((_, i) => i !== mid),
    zone = tall ? Math.max(178, h * 0.325) : h * 0.285,
    floor = h - zone * 0.45;
  const men = useMemo(() => {
    const P = tall ? TALL : WIDE;
    const all = [
      ...side.map((s, i) => {
        const [x, y, r] = P[i]!;
        return { s, at: [w * x, h * y] as [number, number], r: h * r, z: i < 2 ? 1 : 2 };
      }),
      {
        s: won[mid]!,
        at: [w * 0.5, h * (tall ? 0.275 : 0.33)] as [number, number],
        r: h * (tall ? 0.082 : 0.138),
        z: 0,
      },
    ];
    // The one in the middle stands free, the others are cut out with straight scissors. A painting that ends early would pull its face away from here: that one is cut below the chest too.
    const put = (m: (typeof all)[number], tight = false): Man => {
      const c = m.s.champ,
        line = (down?: number) =>
          m.z
            ? bust(m.at, m.r, LANES.indexOf(m.s.lane) + 3, tall ? 2.2 : 2.5, photo(c) ? 2.4 : 3.1, down)
            : bust(m.at, m.r, 5, 2.4, 2.5, down),
        cut = (crop?: [number, number][]) => ({
          ...m,
          crop,
          p: ok ? within(c, W, w, h, m.at, m.r, floor, crop) : null,
        }),
        one = cut(m.z || photo(c) ? line() : undefined);
      return tight || (one.p && slip(c, one.p, m.at, m.r) > 0.7) ? cut(line(3.1)) : one;
    };
    // Whoever stands in front of the big line steps back until every letter of it can be seen.
    return all.map((m) => {
      if (!ok || tall || m.z) return put(m);
      let to = put(m);
      for (const tight of [false, true])
        for (const s of [1, 0.9, 0.82, 0.74, 0.66, 0.58, 0.5]) {
          to = put({ ...m, at: [m.at[0], m.at[1] + m.r * (1 - s)], r: m.r * s }, tight);
          if (!to.p) return to;
          const f = roof(m.s.champ, to.p, to.crop);
          let hid = 0;
          for (let i = 0; i < 80; i++) if (f(((i + 0.5) / 80) * w) < h * 0.13) hid += 1 / 80;
          if (hid < 0.04) return to;
        }
      return to;
    });
  }, [w, h, tall, ok]);
  // the note: on one line, or on two when the letters would get too small
  const line = me
      ? `${me.entry.won ? 'You won' : 'You lost'}, ${score(me.entry)}.${me.entry.change !== null ? ` Rating ${signed(me.entry.change)}, now ${me.entry.after}.` : ''}`
      : null,
    bl = tall ? w * 0.94 : 430,
    room = bl - 40,
    own = !!line && !tall,
    two = says.length * 0.57 * (tall ? 15 : 17) > room,
    px = Math.min(
      tall ? 17 : 21,
      ((two ? 1.75 : 1) * room) / (says.length * 0.57),
      own ? room / (line!.length * 0.57) : 99,
    ),
    news = useMemo(movedSay, []),
    np = Math.max(15, Math.min(px, tall ? 17 : 19)),
    tight = (t: string, r = room) => Math.max(70, Math.min(100, (100 * r) / (t.length * np * 0.57))),
    worth = useMemo(worthSay, [])?.reduce((x, t) => (tight(x) > 70 ? x : t)) ?? null,
    more = Math.round((news.length + (worth ? 1 : 0)) * np * 1.3),
    nh = Math.round(((two ? 2 : 1) + (own ? 1 : 0)) * px * 1.24 + 24) + more,
    nx = tall ? w * 0.03 : Math.min(w - bl - 24, w * 0.655),
    ny = tall ? h - zone - nh - 10 : h * 0.17;
  const low = useMemo(
    () =>
      ok
        ? valley(
            men.map((m): [string, Placed | null, [number, number][]?] => [m.s.champ, m.p, m.crop]),
            w,
            8,
            h * 0.4,
            h * (tall ? 0.1 : 0.15),
            0.04,
            0.5,
            tall ? undefined : (x) => (x > nx - 8 && x < nx + bl + 8 ? ny + 26 : 9999),
          )
        : () => h * 0.2,
    [ok, men, w, h],
  );
  const knock = useKnock<HTMLDivElement>([], 300, 1.5, ok),
    bw = tall ? w * 0.56 : Math.min(w * 0.3, h * 0.52),
    bx = w / 2 - bw / 2,
    by = tall ? h * 0.435 - more : h * 0.5;
  useCues(
    [
      [120, me?.entry.won ? 'win' : 'end'],
      ...(demo.belt.after.player === demo.belt.before.player ? [] : ([[2300, 'gold']] as [number, 'gold'][])),
    ],
    [],
    ok && font,
  );
  if (!ok || !font) return <Bake className="tn-under" w={w} h={h} on={[]} draw={(g) => sheet(g, L, w, h)} />;
  const cw = (w - 28) / 5,
    order = tall ? [] : [0, 1, 2, 3, 4],
    rh = zone / 5 - 4,
    dz = Math.max(26, Math.min(40, zone * 0.15)); // dz: the star of a dominator, inside its own column because the papers beside it lie over the edge
  return (
    <div ref={knock} className="tn-fill tn-over">
      <Bake className="tn-under" w={w} h={h} on={[]} draw={(g) => sheet(g, L, w, h, { fold: 0.4 })} />
      <div className="tn-storm">
        <Bake
          w={w + 80}
          h={h + 40}
          style={{ left: 0, top: -20 }}
          on={[]}
          draw={(g) => {
            const d = g.getTransform().a,
              a: [number, number][] = tall
                ? torn(w * 0.09, -20, w * 0.02, h + 60, 9, 0.8)
                : torn(w * 0.05, -20, w * 0.012, h + 60, 9, 1),
              out: [number, number][] = [
                [w + 90, h + 60],
                [w + 90, -20],
              ];
            g.save();
            g.shadowColor = 'rgba(0,0,0,.55)';
            g.shadowBlur = 16 * d;
            g.shadowOffsetX = -5 * d;
            g.fillStyle = '#fff';
            g.beginPath();
            trace(g, [...a.map(([x, y]): [number, number] => [x - 9, y]), ...out]);
            g.fill();
            g.restore();
            g.save();
            g.beginPath();
            trace(g, [...a, ...out]);
            g.clip();
            g.translate(0, 20);
            sheet(g, W, w + 80, h + 20, {
              x: w / 2,
              y: h * 0.42,
              n: 30,
              fold: 0.4,
              stops:
                W === 'red'
                  ? [
                      [0, '#ffd91f'],
                      [0.3, '#ffa31a'],
                      [0.62, '#ff4a1f'],
                      [1, '#d4002c'],
                    ]
                  : [
                      [0, '#3ff0ff'],
                      [0.3, '#19c0ff'],
                      [0.62, '#1673ff'],
                      [1, '#1b22c8'],
                    ],
              dots: [0.45, 1.25],
            });
            g.restore();
          }}
        />
      </div>
      {tall ? (
        <Scrap
          className="tn-pop"
          tone="paper"
          seed={4}
          w={w * 0.95}
          h={62}
          x={w * 0.025}
          y={8}
          tilt={-1.1}
          style={css({ '--d': '.5s', zIndex: 8 })}
        >
          <Line size={50} max={130} style={{ width: w * 0.86 }}>
            {title}
          </Line>
        </Scrap>
      ) : (
        <Carved
          text={title}
          w={w * 0.925}
          h={h}
          top={() => 16}
          bottom={(x) => low(x + w * 0.058)}
          on={[w, h]}
          className="tn-over-name"
        />
      )}
      {men.map((m, i) => {
        const d = [0.26, 0.34, 0.42, 0.5, 0.62][i]!;
        return (
          <div key={m.s.id} className="tn-fill tn-rush" style={css({ zIndex: m.z + 1, '--d': d + 's' })}>
            <Cut
              champ={m.s.champ}
              side={W}
              w={w}
              h={h}
              at={m.at}
              r={m.r}
              floor={floor}
              crop={m.crop}
              label={`${m.s.name}, ${m.s.champName}`}
            />
          </div>
        );
      })}
      <Belt
        r={demo.belt.after}
        big={1.1}
        w={bw}
        className="tn-handover"
        style={css({ left: bx, top: by, zIndex: 7, '--fx': '0px', '--fy': h * (tall ? 0.2 : 0.3) + 'px' })}
      />
      <div className="tn-results" style={{ height: zone, zIndex: 6 }}>
        {tall
          ? LANES.map((l, i) => (
              <div
                key={l}
                className="tn-paste"
                style={css({
                  position: 'absolute',
                  left: 8,
                  top: i * (rh + 4),
                  width: w - 16,
                  height: rh,
                  '--d': 0.95 + i * 0.07 + 's',
                })}
              >
                <Row s={won[i]!} o={lost[i]!} w={w - 16} h={rh} i={i} />
                {[won[i]!, lost[i]!].map(
                  (s, k) =>
                    isDom(s, true) && (
                      <Dom
                        key={k}
                        lane={l}
                        size={18}
                        x={k ? w - 16 - 15 - inward(s) * w * 0.24 : -3 + inward(s) * w * 0.3}
                        y={-6}
                      />
                    ),
                )}
              </div>
            ))
          : order.map((i) => {
              const c = spread(mid)[i]!,
                mineWon = isMe(won[i]!.id),
                mineLost = isMe(lost[i]!.id);
              return (
                <div
                  key={i}
                  className="tn-paste"
                  style={css({
                    position: 'absolute',
                    left: 14 + c * cw + 5,
                    top: 0,
                    width: cw - 10,
                    height: zone - 12,
                    '--d': 0.95 + c * 0.07 + 's',
                  })}
                >
                  <Result s={won[i]!} o={lost[i]!} w={cw - 10} h={zone - 12} i={i} />
                  {[won[i]!, lost[i]!].map(
                    (s, k) =>
                      isDom(s, true) && (
                        <Dom
                          key={k}
                          lane={s.lane}
                          size={dz}
                          x={cw - 20 - dz}
                          y={(k ? (zone - 12) * 0.571 : 0) - dz * (k ? 0.5 : 0.62)}
                        />
                      ),
                  )}
                  {(mineWon || mineLost) && (
                    <span className="tn-you box" style={mineLost ? { top: (zone - 12) * 0.52 } : undefined}>
                      You
                    </span>
                  )}
                </div>
              );
            })}
      </div>
      <Scrap
        className="tn-pop"
        tone="ink"
        seed={5}
        w={bl}
        h={nh}
        x={nx}
        y={ny}
        tilt={tall ? -0.8 : 1.8}
        style={css({ '--d': '2.55s', zIndex: 9 })}
      >
        <p className="tn-stake tn-wrap" style={{ maxWidth: bl - 26, fontSize: px, lineHeight: 1.24 }}>
          {says}
          {own && (
            <>
              <br />
              <span className="tn-mine">{line}</span>
            </>
          )}
          {worth && (
            <span
              className="tn-newdom tn-mine"
              style={{ fontSize: np, lineHeight: 1.3, fontStretch: tight(worth) + '%' }}
            >
              {worth}
            </span>
          )}
          {news.map((x) => (
            <span
              key={x.lane}
              className={cx('tn-newdom', isMe(x.id) && 'tn-mine')}
              style={{ fontSize: np, lineHeight: 1.3, fontStretch: tight(x.say, room - np * 1.6) + '%' }}
            >
              <DomMark size={np * 1.2} />
              {x.say}
            </span>
          ))}
        </p>
      </Scrap>
      <Burst
        x={w / 2}
        y={by + bw / 5}
        d={2.28}
        n={22}
        far={w * 0.2}
        tones={['#ffc629', '#ffe88a', '#fffdf6']}
        seed={71}
      />
    </div>
  );
}
/** Which of the five places a fight hangs in: the holder's in the middle, the others from the middle outward. */
const spread = (mid: number) => {
  const at = [0, 0, 0, 0, 0],
    rest = [1, 3, 0, 4];
  let k = 0;
  for (let i = 0; i < 5; i++) at[i] = i === mid ? 2 : rest[k++]!;
  return at;
};
