// The draw. Lane by lane two of them are thrown at each other, eye to eye, until only the middle lane is left. That one is
// for the belt: it tears the page in two and is the whole screen. It stays there, the belt drops in, and that is the staredown.
import { useEffect, useRef } from 'react';
import { cx, torn, type Side } from '../ui/kit';
import { Bake, sheet, strip, trace, type G } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { FaceOff } from '../ui/faceoff';
import { lanePair, ME, PLAYING, RIVAL, useNight, type Seat } from '../night';
import { demo, LANES, LIVE, type Lane } from '../data/facts';
import { cutout, GOLD, INK, Scrap, setLine, stand, useFont, useReady } from './tonight-press';
import { WEAR } from './tonight-tex';
import { opensLane } from '../sound/evening';
import { bigSheet, Burst, css, Dom, finalLane, forBelt, useCues, useKnock, type Box } from './tonight-kit';
import { Hanging } from './tonight-belt';
import { fixed, isMe, laneSay, met, nameSay } from './tonight-words';
import { inward, isDom, theDom, titleSay } from '../corner/dom-say';

const M = 34,
  BRIGHT = {
    blue: [
      [0, '#1d5dff'],
      [0.45, '#19a9ff'],
      [1, '#19e3ff'],
    ],
    red: [
      [0, '#ff3d1c'],
      [0.45, '#ff8a1c'],
      [1, '#ffd21a'],
    ],
  } as Record<Side, [number, string][]>;

/** Half of a torn band: the paper of that corner, the face right up at the tear, the name on a strip. */
function half(
  g: G,
  s: Seat,
  W: number,
  H: number,
  seam: number,
  slant: number,
  seed: number,
  names: boolean,
) {
  const d = g.getTransform().a || 1,
    L = s.side === 'blue',
    out = L ? -30 : W + 30,
    T = M,
    B = M + H,
    top = seam + slant,
    low = seam - slant,
    i = 6;
  const edge = (q: number, k: number): [number, number][] =>
    L
      ? [
          ...torn(out, T + q, top - q, T + q, seed + k, 0.6),
          ...torn(top - q, T + q, low - q, B - q, seed + k + 1, 0.8),
          ...torn(low - q, B - q, out, B - q, seed + k + 2, 0.6),
        ]
      : [
          ...torn(top + q, T + q, out, T + q, seed + k, 0.6),
          ...torn(out, B - q, low + q, B - q, seed + k + 1, 0.6),
          ...torn(low + q, B - q, top + q, T + q, seed + k + 2, 0.8),
        ];
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)';
  g.shadowBlur = 12 * d;
  g.shadowOffsetY = 6 * d;
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, edge(0, 0));
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, edge(i, 10));
  g.clip();
  const r = H * (names ? 0.37 : 0.33),
    fx = L ? seam - r * 1.95 : seam + r * 1.95,
    fy = T + H * (names ? 0.5 : 0.42);
  g.save();
  g.translate(0, T);
  sheet(g, s.side, W, H, {
    x: fx,
    y: H / 2,
    n: 20,
    stops: BRIGHT[s.side],
    step: 7,
    dots: [0.55, 1.7],
    fold: 0,
    wear: 0.25,
  });
  g.restore();
  const p = stand(s.champ, s.side, W, B, [fx, fy], r, B);
  if (p) cutout(g, s.champ, p, { lift: 8 });
  g.restore();
}
function Band({
  lane,
  y,
  h,
  w,
  i,
  tall,
}: {
  lane: Lane;
  y: number;
  h: number;
  w: number;
  i: number;
  tall: boolean;
}) {
  const pair = lanePair(lane),
    seam = w / 2 + (i % 2 ? 1 : -1) * w * 0.012,
    slant = (i % 2 ? -1 : 1) * Math.min(26, w * 0.03),
    H = h + 26,
    seed = 31 + i * 17,
    need = [cutFile(pair.blue.champ), cutFile(pair.red.champ)],
    ok = useReady([...need, WEAR]),
    font = useFont(pair.blue.name + pair.red.name);
  const knock = useKnock<HTMLDivElement>([], 190, 1.1, ok),
    nw = tall ? w * 0.47 : w * 0.285,
    nh = tall ? h * 0.27 : h * 0.5,
    ny = tall ? h - nh - 2 : (h - nh) / 2;
  if (!ok) return null;
  const name = (s: Seat) => (
    <div
      className={cx('tn-tag', s.side === 'blue' ? 'tn-in-left' : 'tn-in-right')}
      style={css({
        left: s.side === 'blue' ? (tall ? 0 : w * 0.012) : w - nw - (tall ? 0 : w * 0.012),
        top: ny,
        width: nw,
        height: nh,
        '--d': '.09s',
        rotate: (s.side === 'blue' ? -1.4 : 1.2) + 'deg',
      })}
    >
      <Bake
        label={`${s.name}, ${s.side} corner`}
        w={nw + 52}
        h={nh + 48}
        need={[WEAR]}
        on={[font, s.name]}
        style={{ left: -26, top: -24 }}
        draw={(g) => {
          strip(g, s.side, nw + 52, nh + 48, seed + (s.side === 'blue' ? 3 : 5));
          bigSheet(g, nw + 52, nh + 48, s.name.toUpperCase(), {
            x: 26 + nw * 0.045,
            y: 24 + nh * 0.17,
            w: nw * 0.91,
            cap: nh * 0.66,
          });
        }}
      />
    </div>
  );
  return (
    <div ref={knock} className="tn-band" style={{ top: y - 13, height: H, width: w }}>
      {(['blue', 'red'] as Side[]).map((side) => (
        <div key={side} className={side === 'blue' ? 'tn-in-left' : 'tn-in-right'}>
          <Bake
            w={w}
            h={H + M * 2}
            need={need}
            on={[lane]}
            style={{ top: -M }}
            draw={(g) => half(g, pair[side], w, H, seam, slant, seed + (side === 'red' ? 50 : 0), !tall)}
          />
        </div>
      ))}
      {name(pair.blue)}
      {name(pair.red)}
      <span
        className="tn-lane box tn-pop"
        style={css({ left: seam, top: tall ? 6 : 8, '--d': '.24s', rotate: (i % 2 ? 3 : -3) + 'deg' })}
      >
        {laneSay(lane)}
        {fixed(lane) && forBelt(lane) ? ', for the belt' : ''}
      </span>
      <Burst x={seam} y={H / 2} seed={i + 40} d={0.18} n={16} far={w * 0.16} />
    </div>
  );
}

export function Draw({ w, h, tall }: Box) {
  const n = useNight(),
    final = finalLane(),
    rest = LANES.filter((l) => l !== final),
    belt = forBelt(final) && fixed(final),
    NAME = final.toUpperCase(),
    sign =
      PLAYING && isMe(lanePair(final).blue.id) !== isMe(lanePair(final).red.id)
        ? tall
          ? 'YOU ARE LAST'
          : belt
            ? 'YOU ARE LAST. IT IS FOR THE BELT'
            : 'YOU ARE LAST'
        : belt
          ? tall
            ? `${NAME} IS LAST: THE BELT`
            : `${NAME} IS LAST. IT IS FOR THE BELT`
          : `${NAME} IS LAST`,
    done = n.drawn.includes(final),
    was = useRef(done).current,
    midH = Math.max(tall ? 84 : 96, h * 0.135),
    rh = (h - midH) / 4,
    y = (r: number) => (r < 2 ? r * rh : 2 * rh + midH + (r - 2) * rh),
    font = useFont('WHO GETS WHO? ' + sign),
    ok = useReady([WEAR]);
  const words = tall ? ['WHO', 'GETS', 'WHO?'] : ['WHO GETS', 'WHO?'],
    knock = useKnock<HTMLDivElement>([], 130, 1.2, ok && font);
  const begun = useRef(n.drawn.length).current;
  useCues(opensLane(n.drawn.length, 190), [n.drawn.length], !done && n.drawn.length > begun);
  useCues([[160, 'set']], [done], done && !was);
  if (was || !ok || !font) return null;
  const bands = (rows: number[]) =>
    rows.map((r) =>
      rest[r] && n.drawn.includes(rest[r]!) ? (
        <Band key={r} lane={rest[r]!} i={r} y={y(r)} h={rh} w={w} tall={tall} />
      ) : null,
    );
  return (
    <div ref={knock} className={cx('tn-fill tn-draw', done && 'tn-torn-open')}>
      {!done && (
        <Bake
          className="tn-under"
          w={w}
          h={h}
          need={[WEAR]}
          on={[tall]}
          draw={(g) => {
            const l = g.createLinearGradient(0, 0, 0, h);
            l.addColorStop(0, '#ffd23a');
            l.addColorStop(1, '#ffb814');
            g.fillStyle = l;
            g.fillRect(0, 0, w, h);
            const k = words.length,
              ch = h / k;
            words.forEach((t, i) =>
              bigSheet(g, w, h, t, { x: w * 0.02, y: ch * i + ch * 0.07, w: w * 0.96, cap: ch * 0.86 }),
            );
          }}
        />
      )}
      <div className="tn-up">{bands([0, 1])}</div>
      <div className="tn-down">{bands([2, 3])}</div>
      <div className="tn-mid" style={{ top: 2 * rh, height: midH }}>
        <Bake
          className="tn-in-left"
          w={w}
          h={midH + M * 2}
          need={[WEAR]}
          on={[tall]}
          style={css({ top: -M, '--d': '.35s' })}
          draw={(g) => {
            g.save();
            g.translate(-34, 0);
            strip(g, 'ink', w + 68, midH + M * 2, 77);
            g.restore();
            g.save();
            bigSheet(g, w, midH + M * 2, sign, {
              x: w * 0.03,
              y: M + midH * 0.2,
              w: w * 0.94,
              cap: midH * 0.6,
              ink: GOLD,
            });
            g.restore();
          }}
          label={sign}
        />
      </div>
    </div>
  );
}

/** The other four fights, as tickets under the big one. */
function Ticket({ lane, w, h, tall }: { lane: Lane; w: number; h: number; tall: boolean }) {
  const { blue, red } = lanePair(lane),
    need = [cutFile(blue.champ), cutFile(red.champ)],
    font = useFont(blue.name + red.name + '?'),
    m = 14,
    bar = h * (tall ? 0.42 : 0.25),
    cap = h * (tall ? 0.26 : 0.14),
    air = tall ? 3 : 7;
  // whoever has the title of this lane: the star on the outer corner of their name
  const dom = isDom(blue) ? blue : isDom(red) ? red : null,
    z = tall ? 18 : Math.max(22, Math.min(34, h * 0.26)),
    there = useReady([...need, WEAR]),
    in_ = dom ? inward(dom) * (w - h * (tall ? 0.46 : 0.62) - 8) * 0.5 : 0;
  return (
    <>
      <Bake
        className="tn-ticket"
        label={`${laneSay(lane)}: ${blue.name} against ${red.name}${dom ? `. ${dom.name} is ${theDom(lane)}` : ''}`}
        w={w + m * 2}
        h={h + m * 2}
        need={[...need, WEAR]}
        on={[lane, font]}
        style={{ left: -m, top: -m }}
        draw={(g) => {
          const d = g.getTransform().a || 1,
            stub = h * (tall ? 0.46 : 0.62),
            notch = 5.5,
            path = () => {
              g.beginPath();
              g.moveTo(m, m);
              g.lineTo(m + w, m);
              for (let y = m; y < m + h - 1; y += notch * 2) {
                g.arc(m + w, y + notch, notch * 0.72, -Math.PI / 2, Math.PI / 2, true);
              }
              g.lineTo(m + w, m + h);
              g.lineTo(m, m + h);
              for (let y = m + h; y > m + 1; y -= notch * 2)
                g.arc(m, y - notch, notch * 0.72, Math.PI / 2, -Math.PI / 2, true);
              g.closePath();
            };
          g.save();
          g.shadowColor = 'rgba(0,0,0,.5)';
          g.shadowBlur = 8 * d;
          g.shadowOffsetY = 4 * d;
          g.fillStyle = '#fbf3dc';
          path();
          g.fill();
          g.restore();
          g.save();
          path();
          g.clip();
          const x0 = m + stub,
            hw = (w - stub - 8) / 2;
          ([blue, red] as Seat[]).forEach((s, k) => {
            g.save();
            g.beginPath();
            g.rect(x0 + k * hw, m + 7, hw, h - 14);
            g.clip();
            g.translate(x0 + k * hw, m + 7);
            sheet(g, s.side, hw, h - 14, {
              stops: BRIGHT[s.side],
              x: hw / 2,
              y: h * 0.4,
              n: 14,
              step: 5,
              fold: 0,
              wear: 0.2,
            });
            const p = stand(
              s.champ,
              s.side,
              hw,
              h - 14,
              [hw * 0.5, h * (tall ? 0.28 : 0.36)],
              h * (tall ? 0.21 : 0.24),
              h,
            );
            if (p) cutout(g, s.champ, p, { lift: 4 });
            g.fillStyle = s.side === 'blue' ? '#19e3ff' : '#ffd21a';
            g.fillRect(0, h - 14 - bar, hw, bar);
            g.fillStyle = INK;
            setLine(g, nameSay(s).toUpperCase(), air, h - 14 - bar + (bar - cap) / 2, hw - air * 2, cap);
            g.restore();
          });
          g.fillStyle = INK;
          g.save();
          g.translate(m + stub * 0.5, m + h / 2);
          g.rotate(-Math.PI / 2);
          g.font = `${h * 0.2}px Box`;
          g.textAlign = 'center';
          const t = laneSay(lane).toUpperCase(),
            z = Math.min(1, (h * 0.86) / g.measureText(t).width);
          g.scale(z, 1);
          g.fillText(t, 0, h * 0.07);
          g.restore();
          g.setLineDash([4, 5]);
          g.strokeStyle = INK;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(m + stub - 5, m + 6);
          g.lineTo(m + stub - 5, m + h - 6);
          g.stroke();
          g.restore();
        }}
      />
      {dom && there && (
        <Dom
          lane={lane}
          size={z}
          x={dom === blue ? h * (tall ? 0.46 : 0.62) - z * 0.12 + in_ : w - 8 - z * 0.88 - in_}
          y={h - 7 - bar - z * 1.02}
        />
      )}
    </>
  );
}

/** The page starts again in place whenever somebody says a lane. What hung here a moment ago stays as it is, and only a new fight is pasted up. */
const wall = globalThis as { __STARE?: string[] },
  bill = (l: Lane) => {
    const { blue, red } = lanePair(l);
    return [LIVE?.lobby, demo.round.no, l, blue.id, red.id].join();
  },
  hung = new Set(LIVE ? wall.__STARE : []);
/** How wide a line is in the very letters it is printed in: the paper under it is cut to that, on every screen. */
const ruler = document.createElement('canvas').getContext('2d')!,
  wide = (t: string, px: number) => {
    ruler.font = `800 ${px}px Arc`;
    return ruler.measureText(t).width * 1.03;
  };
/** A sentence on `k` lines that are as even as they can be. */
const broken = (t: string, k: number, px: number): string[] => {
  const w = t.split(' ');
  let best = [t],
    top = Infinity;
  const go = (from: number, out: string[]) => {
    if (out.length === k - 1) {
      const all = [...out, w.slice(from).join(' ')],
        m = Math.max(...all.map((x) => wide(x, px)));
      if (m < top) {
        top = m;
        best = all;
      }
      return;
    }
    for (let i = from + 1; i < w.length; i++) go(i, [...out, w.slice(from, i).join(' ')]);
  };
  go(0, []);
  return best;
};
export function Stare({ w, h, tall }: Box) {
  const n = useNight(),
    set = n.phase === 'ready',
    came = useRef(set ? 'ready' : 'draw').current,
    final = finalLane(),
    sure = fixed(final),
    belt = sure && forBelt(final),
    fresh = !hung.has(bill(final)),
    pair = lanePair(final),
    ok = useReady([cutFile(pair.blue.champ), cutFile(pair.red.champ), WEAR]);
  const tk = tall ? h * 0.19 : Math.max(112, h * 0.16),
    fh = h - tk * (tall ? 0.94 : 0.9),
    lanes = LANES.filter((l) => l !== final),
    tw = tall ? (w - 26) / 2 : (w - 62) / 4,
    th = tall ? (tk - 22) / 2 : tk - 26,
    mine = isMe(pair.blue.id) || isMe(pair.red.id);
  const line = met(pair.blue.id, pair.red.id, tall, pair.blue.sure && pair.red.sure),
    no = `Round ${demo.round.inNight}.`,
    your = mine && !tall;
  // the own lane is known as soon as you said it. Then only the other name is our guess
  const title =
      sure || (mine && ME.sure)
        ? `${your ? `Your lane, ${final === 'ADC' ? final : final.toLowerCase()}` : final}. ${!sure ? `Against ${RIVAL.name}?` : belt ? 'For the belt.' : no}`
        : `${your ? 'Your lane: ' : ''}${final}? ${no}`,
    font = useFont(title + line + (mine ? (titleSay()?.say.join('') ?? '') : ''));
  const large = w >= 1700,
    gs0 = tall ? 24 : !large ? 24 : h >= 1000 ? 34 : 28,
    gs = tall ? Math.max(16, Math.min(gs0, (gs0 * (w * 0.88 - 30)) / wide(title, gs0))) : gs0,
    gw = wide(title, gs) + (tall ? 30 : 60),
    ls = tall ? 16 : !large ? 19 : h >= 1000 ? 26 : 22,
    // has one of you two the title of your lane, or does this round give it to one of you: the note says that first. On the phone it says only that, on short lines beside the face
    ti = mine ? titleSay() : null,
    room = tall ? w * 0.64 - 36 - Math.min(w * 0.2, fh * 0.115) * 0.72 : w * 0.56,
    most = (l: string[]) => Math.max(...l.map((x) => wide(x, ls))),
    ks = !tall ? [1] : belt ? [2] : [2, 3],
    ways = !ti
      ? []
      : ti.moves
        ? ti.say.flatMap((t) => ks.map((k) => broken(t, k, ls)))
        : ks.flatMap((k) => ti.say.map((t) => broken(t, k, ls))),
    told = ways.find((l) => most(l) <= room) ?? ways[ways.length - 1] ?? null,
    lw = Math.min(
      w - 10,
      (told ? Math.max(most(told), tall ? 0 : wide(line, ls * 0.86)) : wide(line, ls)) + (tall ? 30 : 54),
    ),
    nh = tall ? 20 + 18 * (told?.length ?? 1) + (told ? 4 : 0) : ls * (told ? 2.5 : 1.3) + 21;
  // on the phone the belt hangs between the title and the note. With two lines on the note it gets a little smaller, so that the name on its plate stays free
  const noteY = (H: number) => H * 0.292 + 38 - nh + (told && belt ? 4 : 0),
    hang = (W: number, H: number): [number, number] => {
      const y = noteY(H),
        bw = told ? Math.min(W * 0.42, (y - 46) / 0.57) : W * 0.42;
      return [told ? Math.min(H * 0.183, y - 0.27 * bw - 2) : H * 0.183, bw];
    };
  useEffect(() => {
    if (ok) wall.__STARE = LANES.map(bill);
  }, [ok]);
  if (!ok || !font) return null;
  return (
    <div className="tn-fill tn-stare">
      <div className="tn-stare-top" style={{ height: fh }}>
        <FaceOff
          enter={fresh}
          seed={5}
          blue={{ name: pair.blue.name.toUpperCase(), champ: pair.blue.champ }}
          red={{ name: pair.red.name.toUpperCase(), champ: pair.red.champ }}
          prize={(W, H, t) =>
            set && belt ? (
              <Hanging
                key="belt"
                r={demo.belt.before}
                x={t ? W * 0.74 : W * 0.5}
                y={t ? hang(W, H)[0] : H * 0.44}
                w={t ? hang(W, H)[1] : Math.min(W * 0.25, H * 0.56)}
              />
            ) : null
          }
          over={(W, H, t) => (
            <>
              <Scrap
                key="title"
                className={cx(fresh && 'tn-pop')}
                tone="ink"
                seed={8}
                w={gw}
                h={t ? 42 : gs * 1.5 + 24}
                x={t ? W - gw - 5 : (W - gw) / 2}
                y={t ? 12 : 18}
                tilt={-1.6}
                style={css({ '--d': '.5s', zIndex: 5 })}
              >
                <p className="tn-stake tn-gold" style={{ fontSize: gs }}>
                  {title}
                </p>
              </Scrap>
              {set && (
                <Scrap
                  key="line"
                  className={cx(fresh && 'tn-pop')}
                  tone="paper"
                  seed={9}
                  w={lw}
                  h={nh}
                  x={t ? Math.max(4, W - lw - 6) : (W - lw) / 2}
                  y={t ? noteY(H) : H * 0.44 + Math.min(W * 0.25, H * 0.56) * 0.3 + 26 + ls * 1.3 - nh}
                  tilt={1.2}
                  style={css({ '--d': '1.1s', zIndex: 5 })}
                >
                  <p className="tn-say" style={{ fontSize: ls }}>
                    {!told ? (
                      line
                    ) : (
                      <>
                        {told.map((x) => (
                          <span key={x}>{x} </span>
                        ))}
                        {!t && <small>{line}</small>}
                      </>
                    )}
                  </p>
                </Scrap>
              )}
              {[pair.blue, pair.red].map((s) => {
                if (!isDom(s)) return null;
                const L = s.side === 'blue',
                  z = t ? Math.max(44, Math.min(54, H * 0.085)) : Math.max(48, Math.min(76, H * 0.105)),
                  nh = t ? H * 0.115 : Math.min(H * 0.235, W * 0.15); // on the phone at the end of the paper, else on its outer upper corner
                return (
                  <Dom
                    key={s.id}
                    lane={final}
                    size={z}
                    word
                    say
                    d={0.95}
                    className={fresh ? 'tn-pop' : undefined}
                    x={
                      t
                        ? L
                          ? W * 0.8
                          : W * 0.14 - z
                        : L
                          ? 10 + inward(s) * W * 0.46
                          : W - z - 10 - inward(s) * W * 0.46
                    }
                    y={
                      t
                        ? (L ? H * 0.395 + nh / 2 - 8 : H * 0.97 - nh / 2 + 6) - z / 2
                        : H * 0.955 - nh * 0.93 - z
                    }
                  />
                );
              })}
            </>
          )}
        />
      </div>
      <div className="tn-tickets" style={{ height: tk }}>
        {lanes.map((l, i) => (
          <div
            key={l}
            className={cx(!hung.has(bill(l)) && 'tn-paste')}
            style={css({
              position: 'absolute',
              left: tall ? 9 + (i % 2) * (tw + 8) : 16 + i * (tw + 10),
              top: tall ? 9 + Math.floor(i / 2) * (th + 8) : 13,
              width: tw,
              height: th,
              rotate: [-0.8, 0.7, -0.5, 0.9][i] + 'deg',
              '--d': (came === 'draw' ? 0.62 : 0.55) + i * 0.08 + 's',
            })}
          >
            <Ticket lane={l} w={tw} h={th} tall={tall} />
          </div>
        ))}
      </div>
    </div>
  );
}
