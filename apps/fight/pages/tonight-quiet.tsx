// Nobody is here: the holder's own fight poster, as big as the screen, the name carved around the figure. Nobody belongs to one
// champion: another poster is pulled over it again and again, each time another champion the holder really played.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cx, torn } from '../ui/kit';
import { Bake, dots, folds, paper, picture, ready, specks, trace } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { BELT_RATIO } from '../ui/title';
import { day, holder, LATE, LIVE, looks, score, type Look } from '../data/facts';
import {
  Carved,
  Cut,
  photo,
  roof,
  scrap,
  TornOff,
  stand,
  sun,
  useFont,
  useReady,
  valley,
  WEARS,
} from './tonight-press';
import { bigSheet, Burst, calm, css, useKnock, type Box } from './tonight-kit';
import { Belt, useBelt } from './tonight-belt';

export const GROUND = {
  red: [
    [0, '#ffe021'],
    [0.3, '#ffc018'],
    [0.55, '#ff7a1c'],
    [0.8, '#f5222c'],
    [1, '#c80030'],
  ],
  blue: [
    [0, '#3ff0ff'],
    [0.3, '#19c8ff'],
    [0.55, '#1673ff'],
    [0.8, '#1b3fe0'],
    [1, '#1b1fae'],
  ],
} as Record<'red' | 'blue', [number, string][]>;

/* ------------------------------------------------------------------ what is said */

/** The holder is looking at their own poster: then it is said to them. */
export const MINE = !!LIVE?.me && LIVE.me === holder.player;
/** What happens next. `LATE`: a round just ended and its result is not here yet, so nobody can say who has the belt now. */
export const RULE = LATE
  ? 'The result says who has it now.'
  : MINE
    ? 'Lose a round and your lane opponent takes it.'
    : `Win a round against ${holder.name} in lane and it is yours.`;
const since = LATE
  ? `${MINE ? 'You' : holder.name} had the belt before this round.`
  : `${MINE ? 'Since' : 'Has had the belt since'} ${day(holder.date)}${holder.how === 'lane' && holder.fromName ? `, taken from ${holder.fromName}` : holder.how === 'mvp' ? ', as MVP of the round' : ''}.`;
/** What is true about the holder as this champion. */
export const asOne = (l: Look) =>
  l.champ.key === holder.entry.champ.key
    ? `Won it as ${l.champ.name}, ${score(holder.entry)}.`
    : l.games === 1
      ? `As ${l.champ.name}: 1 round here, ${l.won ? 'won' : 'lost'}.`
      : l.games
        ? `As ${l.champ.name}: ${l.games} rounds here, ${l.won || 'none'} won.`
        : '';

/* ------------------------------------------------------------------ the pile (the small window has one too) */

export interface Up {
  no: number;
  look: Look /** somebody pressed for it, so it is heard */;
  hand: boolean /** painted, but still above the wall */;
  wait: boolean;
}
/** Where to begin: the champion after the one that hung here last time. Nothing remembered: the one the belt was won with. `now`: rather one whose picture is already here. */
function begin(all: Look[], key: string, now: boolean): Look {
  let was: string | null = null;
  try {
    was = localStorage.getItem(key);
  } catch {
    /* nothing is remembered */
  }
  const i = all.findIndex((l) => l.champ.key === was),
    from =
      i < 0
        ? Math.max(
            0,
            all.findIndex((l) => l.champ.key === holder.entry.champ.key),
          )
        : i + 1,
    turn = all.map((_, n) => all[(from + n) % all.length]!);
  return (now && turn.find((l) => l.champ.key !== was && ready(cutFile(l.champ.key)))) || turn[0]!;
}
/** The next one whose picture arrives. Null when there is no other. */
async function after(all: Look[], now: Look): Promise<Look | null> {
  const at = all.indexOf(now);
  for (let n = 1; n < all.length; n++) {
    const l = all[(at + n) % all.length]!;
    try {
      await picture(cutFile(l.champ.key));
      return l;
    } catch {
      /* this painting is missing: the one after it */
    }
  }
  return null;
}

/** Every champion the holder played, one over the other. Two sheets at most: the one everybody sees, and the next one. That one is painted
 *  above the wall while nothing moves, so a press only has to let it fall. `rest`: ms until it has landed, a press before that waits for it. */
export function usePile(key: string, rest: number, now = false, view: () => Window = () => window) {
  const all = useMemo(() => looks(holder.player), []),
    [pile, set] = useState<Up[]>(() => [{ no: 0, look: begin(all, key, now), hand: false, wait: false }]),
    last = pile[pile.length - 1]!,
    top = last.wait ? pile[pile.length - 2]! : last;
  const first = useRef(top.look).current,
    here = useReady([cutFile(first.champ.key)]),
    s = useRef({ top, painted: false, falls: false, asked: false, comes: false, gone: false }).current;
  s.top = top;
  const act = useMemo(() => {
    const fall = (hand: boolean) => {
      s.falls = true;
      s.painted = s.asked = false;
      set((l) => l.map((u) => (u.wait ? { ...u, wait: false, hand } : u)));
    };
    const next = () => {
      if (s.comes) return;
      s.comes = true;
      const { no, look } = s.top;
      void after(all, look).then((l) => {
        if (!l) s.asked = false;
        else if (!s.gone) set((p) => [p[p.length - 1]!, { no: no + 1, look: l, hand: false, wait: true }]);
      });
    };
    return {
      next,
      /** The new one lies on the wall: what was asked for meanwhile comes now. */
      landed: () => {
        s.falls = false;
        if (!s.asked) return;
        if (s.painted) fall(true);
        else next();
      },
      painted: () => {
        s.painted = true;
        if (s.asked && !s.falls) fall(true);
      },
      /** What is covered goes. */
      lies: (no: number) => {
        set((l) => (l[0]!.no < no ? l.filter((u) => u.no >= no) : l));
        if (s.asked) next();
      },
      /** True when another one comes. By itself only a painted one falls, a press waits for it. */
      pull: (hand: boolean): boolean => {
        if (all.length < 2) return false;
        if (s.painted && !s.falls) {
          fall(hand);
          return true;
        }
        if (hand) {
          s.asked = true;
          if (!s.falls) next();
        }
        return hand;
      },
    };
  }, []);
  useEffect(() => {
    s.gone = false;
    return () => {
      s.gone = true;
    };
  }, []);
  useEffect(() => {
    if (!here) return;
    try {
      localStorage.setItem(key, top.look.champ.key);
    } catch {
      /* only for this visit */
    }
    if (all.length < 2) return;
    s.comes = false;
    const v = view(),
      t: number[] = [];
    if (top.no) t.push(v.setTimeout(act.landed, calm() ? 0 : rest));
    t.push(v.setTimeout(act.next, top.no ? rest + 120 : 2000));
    return () => t.forEach((n) => v.clearTimeout(n));
  }, [here, top.no]);
  return { all, pile, top, here, ...act };
}

/* ------------------------------------------------------------------ one poster */

/** The paper on a phone is as high as its words need, also when the name in them is very long. */
const rows = (w: number) => [since, RULE].reduce((n, t) => n + Math.ceil((t.length * 8) / (w - 36)), 1),
  paperOf = (w: number, h: number) => Math.max(h * 0.3, 190 + rows(w) * 20);
/** Many letters in one line become thin: then the line is not as tall, so that the name stays a name. */
const LETTERS = [...holder.name].length,
  lowest = (w: number, deep: number, lid: number) =>
    LETTERS > 12 ? Math.min(deep, lid + (w / LETTERS) * 4) : deep;
/** On a wide screen: how wide the two columns beside the belt are, how large their words, and how much paper all of them need. */
const NOBODY = LATE ? 'The round is over.' : 'Nobody is here yet.',
  LATER = LATE ? 'The result comes in a moment.' : 'This page changes by itself when somebody comes.';
function words(w: number, h: number) {
  const big = Math.max(1, Math.min(1.7, h / 720)),
    col = Math.min(400 * big, (w - Math.min(w * 0.44, h * 0.8)) / 2 - 40),
    fit = (n: number) => Math.max(16, 15.5 * big, Math.min(17.5 * big, col / (n * 0.5))),
    high = (n: number) => Math.ceil((n * fit(n) * 0.5) / col) * fit(n) * 1.3;
  return {
    big,
    col,
    fit,
    need:
      Math.max(
        49 * big + high(since.length) + fit(since.length) * 1.3,
        high(RULE.length) + 9 + high(NOBODY.length + LATER.length),
      ) +
      26 * big,
  };
}
/** Where everything sits. The belt hangs whole, whatever the mouse does, and the chin stays over its crown. */
function plan(w: number, h: number, tall: boolean) {
  const band = tall ? paperOf(w, h) : Math.max(112, h * 0.158, words(w, h).need),
    bw = tall ? Math.min(w * 1.02, (h - band) * 0.78) : Math.min(w * 0.44, h * 0.8),
    bh = bw / 2.6,
    ph = (bw * 1.2 * 0.74) / BELT_RATIO,
    low = tall ? h - band + 46 : h - 15,
    up = low - ph * 0.94,
    chin = up + ph * 0.12;
  const r = tall ? Math.min(w * 0.215, chin * 0.26) : Math.min(h * 0.152, w * 0.087),
    at: [number, number] = [w * 0.5, tall ? chin - r : h * 0.43];
  return {
    at,
    r,
    band,
    bw,
    low,
    up,
    hang: low - ph * 0.973 + (ph - bh) / 2,
    lid: tall ? 12 : 18,
    deep: lowest(w, tall ? h * 0.36 : h * 0.62, tall ? 12 : 18),
    inset: tall ? 8 : 20,
  };
}
/** The shape of every letter stays visible: a figure whose horns or wings would stand in front of the name steps back until they do not, the chin stays where it is. */
function step(champ: string, side: 'red' | 'blue', w: number, h: number, tall: boolean) {
  const { at, r, lid, inset, deep } = plan(w, h, tall);
  let best = { at, r, cut: false },
    least = 9;
  for (const s of [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58, 0.52, 0.46]) {
    const a: [number, number] = [at[0], at[1] + r * (1 - s)],
      p = stand(champ, side, w, h, a, r * s, h);
    if (!p) break;
    const f = roof(champ, p);
    let hid = 0;
    for (let i = 0; i < 80; i++)
      if (f(inset + ((i + 0.5) / 80) * (w - inset * 2)) < Math.min(deep, lid + h * 0.105)) hid += 1 / 80;
    if (hid < least - 0.03) {
      least = hid;
      best = { at: a, r: r * s, cut: false };
    }
    if (hid < 0.07) break;
  }
  // a hammer or a wing that runs out of the picture is there at any size: the scissors go straight under the name
  return least < 0.07 ? best : { at: [at[0], at[1] + r * 0.12] as [number, number], r: r * 0.88, cut: true };
}
const Poster = memo(function Poster({
  up: { look, no, wait },
  w,
  h,
  tall,
  ok,
  lies,
  painted,
}: Box & { up: Up; ok: boolean; lies: (no: number) => void; painted: () => void }) {
  const champ = look.champ.key,
    side = look.last?.side ?? holder.entry.side,
    S = Math.min(w, h * 1.4),
    root = useRef<HTMLDivElement>(null),
    base = useMemo(() => plan(w, h, tall), [w, h, tall]),
    { lid, inset } = base;
  const whole = photo(champ),
    under = Math.min(base.deep, lid + h * (tall ? 0.135 : 0.2)),
    torn0 = under + (tall ? 14 : 22);
  // Riot's own picture is a whole rectangle: it begins below the name and reaches both sides
  const stood = useMemo(() => {
      if (!whole) return ok ? step(champ, side, w, h, tall) : base;
      const R = tall
        ? Math.min(w * 0.2, (base.up - torn0) / 2.6)
        : Math.max((w + 60) / 14.5, Math.min((base.up - torn0) / 2.3, h * 0.15));
      return { at: [w * 0.5, torn0 + R * 1.4] as [number, number], r: R };
    }, [ok, champ, side, base, whole]),
    cut = 'cut' in stood && stood.cut === true,
    at = stood.at as [number, number],
    r = stood.r,
    line = lid + h * 0.13 + (tall ? 9 : 14),
    crop = useMemo<[number, number][] | undefined>(
      () =>
        cut
          ? [
              [-90, line + 5],
              [w * 0.3, line - 3],
              [w * 0.62, line + 4],
              [w + 90, line - 4],
              [w + 90, h + 90],
              [-90, h + 90],
            ]
          : undefined,
      [cut, line, w, h],
    ),
    p = useMemo(() => (ok ? stand(champ, side, w, h, at, r, h) : null), [ok, champ, side, at, r]),
    lower = useMemo(
      () =>
        whole
          ? () => under
          : valley([[champ, p]], w, tall ? 7 : 12, base.deep, Math.min(base.deep - 1, lid + h * 0.13)),
      [p, base],
    );
  // painted in three short pieces, so nothing on the page stands still for it: the ground, the figure, the letters
  const [part, more] = useState(no ? 0 : 2);
  useEffect(() => {
    if (!no) return;
    let t = 0;
    if (part < 2) t = window.setTimeout(() => more(part + 1), 40);
    else {
      const look = () => {
        if (root.current?.querySelector<HTMLElement>('.tn-carved>canvas')?.style.width) painted();
        else t = window.setTimeout(look, 16);
      };
      look();
    }
    return () => clearTimeout(t);
  }, [part]);
  // the slam comes with the very picture in which the figure lands
  useEffect(() => {
    if (!no || wait) return;
    const still = calm();
    const t = setTimeout(() => lies(no), still ? 0 : 1500);
    return () => clearTimeout(t);
  }, [wait]);
  // what is covered gives its memory back at once
  useLayoutEffect(() => {
    const e = root.current!;
    return () =>
      e.querySelectorAll('canvas').forEach((c) => {
        c.width = c.height = 0;
      });
  }, []);
  return (
    <div
      ref={root}
      className={cx('tn-fill', no > 0 && (wait ? 'tn-q-wait' : 'tn-q-sheet'))}
      aria-hidden={wait || undefined}
      onAnimationEnd={(e) => {
        if (e.animationName === 'tn-q-pull') lies(no);
      }}
    >
      <Bake
        className="tn-under"
        w={w}
        h={h}
        on={[side]}
        draw={(g) => {
          const l = g.createLinearGradient(0, 0, 0, h);
          GROUND[side].forEach(([a, c]) => l.addColorStop(a, c));
          g.fillStyle = l;
          g.fillRect(0, 0, w, h);
          sun(
            g,
            base.at[0],
            base.at[1],
            Math.hypot(w, h),
            22,
            side === 'red' ? 'rgba(236,20,40,.5)' : 'rgba(16,40,220,.45)',
          );
          dots(g, 0, 0, w, h, Math.max(8, S / 82), side === 'red' ? '#7c0020' : '#0a0f86', 0.52, 1.25);
          paper(g, w, h);
          specks(g, w, h, 0.3);
          folds(g, w, h, 0.4);
        }}
      />
      {no > 0 && (
        <Bake
          className="tn-q-lip"
          w={w}
          h={46}
          on={[no]}
          style={{ top: h - 1 }}
          draw={(g, W) => {
            const d = g.getTransform().a || 1;
            g.shadowColor = 'rgba(0,0,0,.6)';
            g.shadowBlur = 16 * d;
            g.shadowOffsetY = 8 * d;
            g.fillStyle = '#fffaf0';
            g.beginPath();
            trace(g, [[-20, -40], [W + 20, -40], ...torn(W + 20, 14, -20, 14, 60 + (no % 7), 0.8)]);
            g.fill();
          }}
        />
      )}
      {ok && part > 1 && (
        <div className="tn-deep" style={css({ '--deep': 10 })}>
          <Carved
            className="tn-quiet-name"
            text={holder.name.toUpperCase()}
            w={w - inset * 2}
            h={h}
            top={() => lid}
            bottom={(x) => lower(x + inset)}
            on={[p, h, tall]}
          />
        </div>
      )}
      {ok && part > 0 && (
        <div className="tn-deep" style={css({ '--deep': 26 })}>
          {whole ? (
            <TornOff
              className="tn-crash"
              champ={champ}
              w={w}
              h={h}
              top={torn0}
              at={at}
              r={r}
              label={`${holder.name} as ${look.champ.name}`}
            />
          ) : (
            <Cut
              className="tn-crash"
              champ={champ}
              side={side}
              w={w}
              h={h}
              at={at}
              r={r}
              crop={crop}
              label={`${holder.name} as ${look.champ.name}`}
            />
          )}
        </div>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ the wall */

const SHOW = 8000,
  ALONE = 12,
  HEAD = LATE ? 'WHO HAS IT NOW?' : MINE ? 'YOU HAVE THE BELT' : 'THE ONE TO BEAT';
export function Quiet({ w, h, tall }: Box) {
  const { all, pile, top, here, pull, lies, painted } = usePile('kustom-look', 580),
    NAME = holder.name.toUpperCase(),
    stage = useRef<HTMLDivElement>(null),
    font = useFont(NAME + HEAD),
    worn = useReady(WEARS),
    gold = useBelt(),
    ok = here && worn && gold && font;
  const { at, band, bw, hang, up, low } = plan(w, h, tall),
    { big, col, fit } = words(w, h),
    said = asOne(top.look);
  // the first one shakes everything, a new one only the sheets: the belt and the band stay where they are
  const knock = useKnock<HTMLDivElement>([], 760, 1.5, ok),
    shove = useKnock<HTMLDivElement>([top.no], 540, 0.8, top.no > 0);

  // by itself only for somebody who is there: never in a hidden tab, never without motion, and not for ever
  const alone = useRef(0);
  useEffect(() => {
    if (!ok || all.length < 2 || calm()) return;
    let t = 0;
    const arm = (ms = SHOW) => {
      clearTimeout(t);
      if (!document.hidden && alone.current < ALONE)
        t = window.setTimeout(() => {
          if (document.hidden) return;
          if (pull(false)) alone.current += 1;
          else arm(1500);
        }, ms);
    };
    const turned = () => arm(),
      seen = () => {
        const slept = alone.current >= ALONE;
        alone.current = 0;
        if (slept) arm();
      },
      signs = ['pointermove', 'pointerdown', 'keydown'] as const;
    arm();
    document.addEventListener('visibilitychange', turned);
    signs.forEach((k) => addEventListener(k, seen, { passive: true }));
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', turned);
      signs.forEach((k) => removeEventListener(k, seen));
    };
  }, [ok, top.no]);

  // a little depth, only while the mouse moves; a new sheet already hangs where the mouse left it
  useEffect(() => {
    const e = stage.current;
    if (!e || !ok || calm() || !matchMedia('(hover: hover)').matches) return;
    let f = 0;
    const move = (m: PointerEvent) => {
      if (f) return;
      f = requestAnimationFrame(() => {
        f = 0;
        e.style.setProperty('--px', (m.clientX / innerWidth - 0.5).toFixed(3));
        e.style.setProperty('--py', (m.clientY / innerHeight - 0.5).toFixed(3));
      });
    };
    e.addEventListener('pointermove', move);
    return () => {
      e.removeEventListener('pointermove', move);
      cancelAnimationFrame(f);
    };
  }, [ok]);

  return (
    <div ref={stage} className="tn-fill tn-q">
      <div ref={knock} className="tn-fill">
        <div ref={shove} className="tn-fill">
          {pile.map((u) => (
            <Poster key={u.no} up={u} w={w} h={h} tall={tall} ok={ok} lies={lies} painted={painted} />
          ))}
        </div>
        {ok && (
          <>
            <h1 className="tn-hide">
              {LATE ? `${NOBODY} ${LATER}` : MINE ? 'You have the belt' : `${holder.name} has the belt`}
            </h1>
            {all.length > 1 && (
              <button
                type="button"
                className="tn-q-next"
                style={{ bottom: band * 0.8 }}
                aria-label={
                  MINE ? 'Show yourself as another champion' : `Show ${holder.name} as another champion`
                }
                onClick={() => pull(true)}
              />
            )}
            <div className="tn-foot tn-in-up" style={css({ height: band, '--d': '1.02s' })}>
              <Bake
                w={w + 60}
                h={band + 60}
                style={{ left: -30, top: -22 }}
                on={[]}
                draw={(g) => scrap(g, w + 60, band + 90, { seed: 19, m: 20, rough: 0.9, fibre: 6, lift: 16 })}
              />
              <div className="tn-foot-l" style={tall ? { top: 58 } : { width: col }}>
                <Bake
                  className="tn-beat"
                  w={tall ? w * 0.9 : col}
                  h={tall ? 34 : 40 * big}
                  on={[font]}
                  need={[...WEARS]}
                  label={LATE ? 'Who has it now?' : MINE ? 'You have the belt' : 'The one to beat'}
                  draw={(g, W, H) => bigSheet(g, W, H, HEAD, { x: 0, y: 2, w: W, cap: H - 5 })}
                />
                <p className="tn-q-say" style={tall ? undefined : { fontSize: fit(since.length) }}>
                  {since}
                  {said && (
                    <span key={top.no} className={top.no ? 'tn-q-new' : undefined}>
                      {said}
                    </span>
                  )}
                  {tall && RULE}
                </p>
              </div>
              <div className="tn-foot-r" style={tall ? undefined : { width: col }}>
                {tall ? (
                  <p className="tn-q-now">
                    {NOBODY}
                    {LATE ? <br /> : ' '}
                    {LATER}
                  </p>
                ) : (
                  <>
                    {!LATE && <p style={{ fontSize: fit(RULE.length) }}>{RULE}</p>}
                    <p style={{ fontSize: fit(NOBODY.length + LATER.length) * (LATE ? 1.3 : 1) }}>
                      <b>{NOBODY}</b>
                      {LATE ? <br /> : ' '}
                      {LATER}
                    </p>
                  </>
                )}
              </div>
            </div>
            <div className="tn-deep" style={css({ '--deep': 40 })}>
              <Belt className="tn-drop" r={holder} w={bw} style={{ left: at[0] - bw / 2, top: hang }} />
            </div>
            <Burst
              x={at[0]}
              y={(up + low) / 2}
              d={1.16}
              n={20}
              far={bw * 0.6}
              tones={['#ffc629', '#ffe88a', '#fffdf6']}
              seed={9}
            />
          </>
        )}
      </div>
    </div>
  );
}
