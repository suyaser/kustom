// The records, as fight posters: who kept the belt longest, who had it most often, who kept it for most rounds in all, then the four best single rounds.
// Counted from the rounds every time; nobody is on here for doing badly.
import { useMemo, type CSSProperties } from 'react';
import { records, score, type Champ, type Reign } from '../data/facts';
import { when } from './belt-words';
import type { Side } from '../ui/kit';
import { dots } from '../ui/paint';
import type { G } from '../ui/paint';
import { ground, INKS, pasted, ROOM, slip, sun, type InkName } from './nights-posters';
import { cutOf, FACES, fit, line, man, mat, Near, needs, plain, smallFace, write } from './nights-press';

interface Held {
  key: string;
  num: string;
  unit: string;
  name: string;
  text: string;
  champ: Champ;
  side: Side;
  ink: InkName;
  href: string;
  wide?: boolean;
}
const top = <T,>(list: T[], v: (x: T) => number) => list.reduce((a, b) => (v(b) > v(a) ? b : a));
function held(list: Reign[]): Held[] {
  const out: Held[] = [],
    per = new Map<string, Reign[]>();
  for (const r of list) per.set(r.player, [...(per.get(r.player) ?? []), r]);
  const who = [...per.values()],
    kept = (l: Reign[]) => l.reduce((n, r) => n + r.kept, 0);
  const long = top(list, (r) => r.kept),
    most = top(who, (l) => l.length),
    def = top(who, kept),
    other = top(
      def.filter((r) => r !== long).length ? def.filter((r) => r !== long) : def,
      (r) => r.kept + (cutOf(r.entry.champ.key) ? 0.5 : 0),
    );
  if (long.kept > 0)
    out.push({
      key: 'long',
      num: String(long.kept),
      unit: long.kept === 1 ? 'round kept' : 'rounds kept',
      name: long.name,
      text: `Kept it longest. ${when(long.date)}${long.lostDate ? ` to ${when(long.lostDate)}` : ' until today'}, ${long.entry.champ.name}`,
      champ: long.entry.champ,
      side: long.entry.side,
      ink: 'gold',
      href: `#belt/plate/${long.no}`,
      wide: true,
    });
  if (most.length > 1)
    out.push({
      key: 'most',
      num: String(most.length),
      unit: 'times with the belt',
      name: most[0]!.name,
      text: 'Nobody has had it more often',
      champ: most[0]!.entry.champ,
      side: most[0]!.entry.side,
      ink: 'sea',
      href: `#belt/${encodeURIComponent(most[0]!.player)}`,
    });
  if (kept(def) > 0)
    out.push({
      key: 'def',
      num: String(kept(def)),
      unit: 'rounds kept in all',
      name: def[0]!.name,
      text: 'All times with it together',
      champ: other.entry.champ,
      side: other.entry.side,
      ink: 'fire',
      href: `#belt/${encodeURIComponent(def[0]!.player)}`,
    });
  const say = {
      kills: 'kills, one round',
      assists: 'assists, one round',
      damage: 'damage, one round',
      jump: 'rating, one round',
    } as const,
    ink = { kills: 'day', assists: 'mint', damage: 'dusk', jump: 'lime' } as const;
  for (const k of ['kills', 'assists', 'damage', 'jump'] as const) {
    const r = records.find((x) => x.key === k);
    if (!r?.entry || !r.champ || !r.round) continue;
    out.push({
      key: k,
      num: r.show,
      unit: say[k],
      name: r.who[0]!.name,
      text: `${when(r.date)}, ${r.champ.name}, ${score(r.entry)}`,
      champ: r.champ,
      side: r.entry.side,
      ink: ink[k],
      href: `#round/${encodeURIComponent(r.round.id)}`,
    });
  }
  return out;
}
function draw(g: G, w: number, h: number, r: Held) {
  const k = INKS[r.ink],
    m = w * 0.055,
    foot = 46,
    sh = h * 0.14,
    z = Math.max(15.5, Math.min(20, w * 0.045)),
    wide = w > h * 1.05;
  ground(g, w, h, k);
  const fx = wide ? 0.72 : 0.6,
    fy = wide ? 0.42 : 0.5;
  sun(g, w * fx, h * fy, Math.max(w, h) * 1.2, 22, k.ray);
  dots(g, 0, 0, w, h, Math.max(8, w / 34), k.dot, 0.5, 1.45);
  const nw = wide ? w * 0.42 : w - m * 2,
    s = fit(g, r.num, nw, wide ? h * 0.5 : h * 0.31, { pull: 1.3 });
  const front = !wide;
  if (wide) {
    g.fillStyle = '#0d0b0c';
    write(g, r.num, s, m, m + s.cap);
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h - foot);
  g.clip();
  if (cutOf(r.champ.key))
    man(g, r.champ.key, r.side, 0, 0, w, h, [fx, wide ? 0.36 : 0.53], wide ? h * 0.17 : w * 0.16, h, false);
  else {
    const q = Math.min(190, w * 0.5),
      S = g.getTransform().a || 1;
    g.translate(w * fx, h * (wide ? 0.4 : 0.49));
    g.rotate(0.05);
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 12 * S;
    g.shadowOffsetY = 6 * S;
    g.fillStyle = '#fffdf6';
    g.fillRect(-q / 2 - 9, -q / 2 - 9, q + 18, q + 30);
    g.shadowColor = 'transparent';
    smallFace(g, r.champ.key, -q / 2, -q / 2, q);
  }
  g.restore();
  if (front) {
    g.save();
    g.fillStyle = '#0d0b0c';
    write(g, r.num, s, m + 4, m + s.cap + 4);
    g.fillStyle = '#fffdf6';
    write(g, r.num, s, m, m + s.cap);
    g.restore();
  }
  const uh = h * 0.085,
    bw = wide ? w * 0.42 : w * 0.74,
    uy = h - foot - sh - uh - 7;
  g.save();
  g.translate(0, uy + uh);
  g.rotate(-0.018);
  g.fillStyle = '#0d0b0c';
  g.fillRect(-6, -uh, bw + 6, uh);
  g.fillStyle = '#fffdf6';
  line(g, r.unit.toUpperCase(), m, -uh + uh * 0.24, bw - m * 1.6, uh * 0.52, { pull: 1.25 });
  g.restore();
  const red = k.strip[0] === '#e4002e';
  slip(g, r.name.toUpperCase(), -8, h - foot - sh, w + 16, sh, r.num.length + r.name.length * 7, k.strip, {
    tilt: -1.1,
    color: red ? '#fffdf6' : '#0d0b0c',
  });
  g.fillStyle = '#0d0b0c';
  g.fillRect(0, h - foot, w, foot + 1);
  g.fillStyle = '#fffdf6';
  plain(g, r.text, w / 2, h - foot / 2 + z * 0.35, z, { align: 'center', max: w * 0.92, weight: 700 });
}
export function Records({ list, page }: { list: Reign[]; page: number }) {
  const all = useMemo(() => held(list), [list]),
    phone = page < 760,
    m = phone ? 6 : Math.max(24, page * 0.03),
    cols = phone ? 1 : page < 1100 ? 3 : 4,
    cw = Math.floor((page - m * 2) / cols),
    h = phone ? 430 : Math.round(cw * 1.36);
  return (
    <section className="bl-records" style={{ paddingInline: m }} aria-label="Records">
      <h2>The records</h2>
      <ul>
        {all.map((r, i) => {
          const w = r.wide && cols > 2 ? cw * 2 : cw,
            hh = phone ? (r.wide ? 330 : h) : h;
          return (
            <li
              key={r.key}
              style={{ rotate: `${[-0.7, 0.9, -0.5, 0.8, -0.9, 0.6, -0.6][i % 7]}deg` } as CSSProperties}
            >
              <a href={r.href} aria-label={`${r.name}: ${r.num} ${r.unit}. ${r.text}.`}>
                <Near
                  w={w}
                  h={hh}
                  need={[
                    mat('wrinkle'),
                    'ui/tex/paper.webp',
                    'ui/tex/speck.webp',
                    'ui/tex/fold.webp',
                    FACES,
                    ...needs(r.champ.key, w),
                  ]}
                  on={[r]}
                  draw={(g, a, b) =>
                    pasted(g, a, b, ROOM, i * 11 + 3, 0.05, (q, c, d) => draw(q, c, d, r), { tear: 0 })
                  }
                />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
