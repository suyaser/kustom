// The fearless rounds. On top the one they are playing: how many champions are gone and which, stuck into an album that fills up, and who leads it.
// Under it the last one that got done, as a poster: the MVP of all of it and the best of each lane. Then the older ones, and what counts.
// Everything comes from data/laps.ts, nothing is counted here.
import { useMemo, type CSSProperties } from 'react';
import { asset, cx } from '../ui/kit';
import { Bake, dots, folds, paper, specks, trace, type G } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { DomMark, small, titleOf } from '../ui/dom';
import { Face, nameOf, SmallFace } from '../ui/face';
import { useKept } from '../ui/kept';
import { day, LANES, type Lane, type Round } from '../data/facts';
import { usePool } from '../data/pool';
import { besides, ENOUGH, STOOD, useLaps, type Lap, type Laps, type Star } from '../data/laps';
import { bust, Cut, photo, sun, useReady } from './tonight-press';
import { WALL } from './tonight-tex';
import { Flyer } from './tonight-kit';
import { BRIGHT, Fit, Leaf, pageOf, Pasted, shout, tear, useSeen, useStage, type Pt } from './fighters-kit';
import { COUNT, has, Head, isMe, went } from './lanes';
import { EVEN } from '../data/doms';
import './lanes.css';
import './fearless.css';

/* ------------------------------------------------------------------ words */

const many = (n: number, one: string) => `${n}\u00a0${n === 1 ? one : `${one}s`}`;
/** "on 26 Dec", "from 24 Dec to 26 Dec" */
const span = (l: readonly Round[]): string => {
  const a = l[0]!.date,
    b = l[l.length - 1]!.date;
  return a === b ? `on ${day(b, 'short')}` : `from ${day(a, 'short')} to ${day(b, 'short')}`;
};
const mvps = (s: Star): string => (s.mvps ? `, MVP in ${many(s.mvps, 'round')}` : '');
/** "Won 9 of 11, played better in 8, MVP in 3 rounds". `brief`: without the middle, for a strip on a phone. */
const how = (s: Star, brief?: boolean): string =>
  (brief ? `${isMe(s.player) ? 'You won' : 'Won'} ${s.won} of ${s.fought}` : went(s, isMe(s.player))) +
  mvps(s);
/** Somebody has more in one lane than the MVP has in all of it: one sentence says why. */
const aside = (l: Lap): string | null => {
  const b = besides(l);
  if (!b) return null;
  const m = l.mvp!,
    you = isMe(m.player),
    than =
      b.by === 'mvps'
        ? `${you ? 'were' : 'was'} the MVP of more rounds`
        : b.by === 'won'
          ? `won more of ${you ? 'your' : 'their'} rounds`
          : 'gained more rating',
    it = `${isMe(b.star.player) ? 'You have' : `${b.star.name} has`} ${has(b.star.score)} in ${small(b.lane)}`;
  return b.by === 'few'
    ? `${it}, but played only ${b.fought} of the ${l.rounds.length} rounds. The MVP needs half of them.`
    : `${it}, but ${has(b.all)} over all lanes.${b.by ? ` ${you ? 'You have' : `${m.name} has`} that too, and ${than}.` : ''}`;
};
const called = (s: Star): string => (isMe(s.player) ? 'You' : s.name),
  hrefOf = (s: Star) => (isMe(s.player) ? '#you' : pageOf(s.name));

/* ------------------------------------------------------------------ paper */

/** A sheet across the page, torn above and below. */
function across(
  g: G,
  w: number,
  h: number,
  seed: number,
  look: { stops: [number, string][]; ray: string; ink: string; x: number; y: number; fold: number },
) {
  const box = (o: number, s: number): Pt[] => [
      ...tear(
        [
          [-14, 16 - o],
          [w * 0.4, 12 - o],
          [w + 14, 18 - o],
        ],
        s,
        0.6,
      ),
      ...tear(
        [
          [w + 14, h - 17 + o],
          [w * 0.55, h - 12 + o],
          [-14, h - 18 + o],
        ],
        s + 21,
        0.6,
      ),
    ],
    d = g.getTransform().a || 1;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 14 * d;
  g.shadowOffsetY = 5 * d;
  g.fillStyle = '#fffdf6';
  g.beginPath();
  trace(g, box(4, seed));
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, box(-5, seed + 40));
  g.clip();
  const l = g.createLinearGradient(0, 0, 0, h);
  look.stops.forEach(([a, c]) => l.addColorStop(a, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  sun(g, look.x, look.y, Math.hypot(w, h), 26, look.ray, 0.07);
  dots(g, 0, 0, w, h, Math.max(7, Math.min(w, h) / 58), look.ink, 0.52, 1.3);
  paper(g, w, h, 0.8);
  specks(g, w, h, 0.3);
  folds(g, w, h, look.fold);
  g.restore();
}
const GOLD: [number, string][] = [
  [0, '#ffdf5a'],
  [0.45, '#ffc629'],
  [1, '#ff971a'],
];

/* ------------------------------------------------------------------ the one being played */

/** The album: a place for everybody there is. As big as the room allows, whoever is gone sticks in it in the order they were taken. */
interface Album {
  cols: number;
  rows: number;
  s: number;
  gap: number;
  w: number;
  h: number;
}
function album(n: number, w: number, h: number): Album {
  let best: Album | null = null;
  for (let cols = 8; cols <= 40; cols++) {
    const rows = Math.ceil(n / cols),
      gap = w > 700 ? 4 : 3,
      s = Math.floor(Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows));
    if (s > 8 && (!best || s > best.s))
      best = { cols, rows, s, gap, w: cols * (s + gap) - gap, h: rows * (s + gap) - gap };
  }
  return (
    best ?? {
      cols: 14,
      rows: Math.ceil(n / 14),
      s: 20,
      gap: 3,
      w: 14 * 23 - 3,
      h: Math.ceil(n / 14) * 23 - 3,
    }
  );
}
/** Who leads: the MVP of all of it, then Top to Support. */
const LEAD: (Lane | null)[] = [null, ...LANES];
const Lead = ({ lap, tall }: { lap: Lap; tall: boolean }) => (
  <ul className={cx('fr-lead', tall && 'tall')}>
    {LEAD.map((l, i) => {
      const s = l ? lap.lanes[i - 1]! : lap.mvp,
        size = tall ? 44 : 48;
      return (
        <li key={l ?? 'mvp'} className={cx(!l && 'mvp', s && isMe(s.player) && 'me')}>
          {(() => {
            const row = (
              <>
                <DomMark size={tall ? 42 : 44} lane={l ?? undefined} />
                {s ? (
                  <Face champ={s.as.champ.key} size={size} />
                ) : (
                  <i className="fr-free" style={{ width: size, height: size }} />
                )}
                <span>
                  <small>{l ?? 'MVP so far'}</small>
                  <b className={cx(s && called(s).length > 12 && 'long')}>{s ? called(s) : 'Nobody yet'}</b>
                </span>
                {s && <em>{has(s.score)}</em>}
              </>
            );
            return s ? (
              <a href={hrefOf(s)} title={l ? went(s) : how(s)}>
                {row}
              </a>
            ) : (
              <span className="fr-none">{row}</span>
            );
          })()}
        </li>
      );
    })}
  </ul>
);

function Running({
  lap,
  on,
  known,
}: {
  lap: Lap;
  on: boolean /** false: the site's list could not be read */;
  known: boolean;
}) {
  const [ref, { w, h }] = useStage<HTMLDivElement>(),
    n = usePool().picks.length,
    gone = lap.gone.length,
    tall = w < 1000,
    pad = tall ? 16 : Math.max(40, w / 2 - 900),
    room = w - pad * 2,
    left = tall ? room : Math.min(560, room * 0.3);
  const start = useReady([]),
    top = tall ? 34 : 46,
    ofs = Math.min(66, h * 0.115),
    first = lap.rounds[0],
    low = tall ? 0 : 26,
    split = tall && gone > 0,
    say = !known
      ? 'The site’s list could not be read just now. This is counted from the rounds.'
      : !on
        ? 'The group is on Normal now. This one goes on with the next Fearless round.'
        : !first
          ? 'It begins with the next round.'
          : `Since round ${first.inNight} on ${day(first.date)}, ${many(lap.rounds.length, 'round')} so far. It is done when the list starts over.`,
    // the number is as big as the lines around it leave room for
    big = tall
      ? 116
      : Math.max(
          84,
          Math.min(
            230,
            h - top - 74 - 18 - ofs * 0.74 - 15 - 20 - 25 * Math.ceil((say.length * 9) / (left - 26)) - 26,
          ),
        ),
    a = useMemo(
      () => (w > 0 ? album(n, tall ? room : room - left - 44, tall ? 1e4 : h - top - low - 22) : null),
      [w, h, n],
    );
  // on a phone the album is as wide as the sheet, twelve or more side by side, and the sheet as high as that needs
  const b =
    a && tall
      ? (() => {
          const cols = Math.max(12, Math.round(room / 31)),
            gap = 3,
            s = Math.floor((room - gap * (cols - 1)) / cols),
            rows = Math.ceil(n / cols);
          return { cols, rows, s, gap, w: cols * (s + gap) - gap, h: rows * (s + gap) - gap };
        })()
      : a;
  const cap = top + 66 + 33 + 11 + 17 + 22 * Math.ceil((say.length * 8.4) / (left * 0.5 - 22)) + 24,
    ay = split ? 30 : tall ? cap : top,
    H = !b ? 0 : split ? cap : tall ? ay + b.h + 34 : h,
    ax = b ? (tall ? (w - b.w) / 2 : w - pad - b.w) : 0,
    lines = b
      ? Array.from({ length: Math.ceil(gone / b.cols) }, (_, r) =>
          lap.gone.slice(r * b.cols, (r + 1) * b.cols),
        )
      : [];
  const cells = (g: G) => {
    if (!b) return;
    g.fillStyle = 'rgba(8,10,60,.5)';
    for (let i = 0; i < n; i++)
      g.fillRect(ax + (i % b.cols) * (b.s + b.gap), ay + Math.floor(i / b.cols) * (b.s + b.gap), b.s, b.s);
  };
  const blue = (g: G, h1: number, seed: number) =>
    across(g, w, h1, seed, {
      stops: BRIGHT.blue.stops,
      ray: 'rgba(16,40,220,.34)',
      ink: '#0a0f86',
      x: pad + left * 0.45,
      y: Math.min(h1 * 0.6, top + big * 0.6),
      fold: 0.4,
    });
  const stuck = b && (
    <div
      className="fr-album"
      role="img"
      aria-label={gone ? `Played so far: ${lap.gone.map(nameOf).join(', ')}` : 'Nobody is gone yet'}
      style={{ left: ax, top: ay, width: b.w, height: b.h }}
    >
      {lines.map((l, r) => (
        <div
          key={r}
          className="fr-line"
          style={{ top: r * (b.s + b.gap), gap: b.gap, '--i': r } as CSSProperties}
        >
          {l.map((c) => (
            <SmallFace key={c} champ={c} size={b.s} />
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <section className="fr-now" aria-label={`Fearless ${lap.no}, the one you are playing`}>
      <div ref={ref} className="fr-sheet" style={tall && H ? { height: H } : undefined}>
        {b && H > 0 && (
          <>
            <Bake
              w={w}
              h={H}
              on={[H, n, start, split]}
              style={{ left: 0, top: 0 }}
              draw={(g) => {
                blue(g, H, 5);
                if (!split) cells(g);
              }}
            />
            <div className="fr-count" style={{ left: pad, top, width: left }}>
              <Pasted
                className="fr-tag"
                x={tall ? -26 : -14}
                y={0}
                w={tall ? 230 : Math.min(left, 340)}
                h={tall ? 38 : 50}
                tone="ink"
                seed={12}
                tilt={-1}
                fill={0.6}
                hug
              >{`FEARLESS ${lap.no}`}</Pasted>
              <div className="fr-ten" style={{ top: tall ? 54 : 74 }}>
                <Fit w={tall ? left * 0.46 : left} size={big / 0.74} min={66} max={100}>
                  {String(gone)}
                </Fit>
              </div>
              <div
                className="fr-of"
                style={
                  tall
                    ? { left: left * 0.5, top: 66, width: left * 0.5 }
                    : { left: 0, top: 74 + big + 18, width: left }
                }
              >
                <Fit w={tall ? left * 0.5 : left} size={tall ? 44 : ofs} max={118}>{`OF ${n} PLAYED`}</Fit>
                <p>{say}</p>
              </div>
            </div>
            {!split && stuck}
          </>
        )}
      </div>
      {gone > 0 && (
        <div className="fr-so">
          <Lead lap={lap} tall={tall} />
          <Aside l={lap} />
        </div>
      )}
      {split && b && (
        <div className="fr-sheet fr-rest" style={{ height: b.h + 62 }}>
          <Bake
            w={w}
            h={b.h + 62}
            on={[n, start, b.h]}
            style={{ left: 0, top: 0 }}
            draw={(g) => {
              blue(g, b.h + 62, 9);
              cells(g);
            }}
          />
          {stuck}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ the ones that are done */

/** Its evenings, the first and the last: each leads to that evening. */
const Facts = ({ l }: { l: Lap }) => {
  const a = l.rounds[0]!,
    b = l.rounds[l.rounds.length - 1]!,
    to = (r: Round) => <a href={`#nights/${r.night}`}>{day(r.date, 'short')}</a>;
  return (
    <span className="fr-days">
      {to(a)}
      {a.night !== b.night && <> to {to(b)}</>}
    </span>
  );
};
const Aside = ({ l }: { l: Lap }) => {
  const t = aside(l);
  return t ? <p className="fr-aside">{t}</p> : null;
};
/** Five lines, Top to Support. */
const Five = ({ l }: { l: Lap }) => (
  <ul className="fr-five">
    {LANES.map((x, i) => {
      const s = l.lanes[i]!;
      return (
        <li key={x} className={cx(s && isMe(s.player) && 'me')}>
          {s ? (
            <a href={hrefOf(s)} aria-label={`${titleOf(x)} of Fearless ${l.no}: ${called(s)}. ${went(s)}`}>
              <DomMark size={42} lane={x} />
              <Face champ={s.as.champ.key} size={44} />
              <span>
                <b>{called(s)}</b>
                {went(s)}
              </span>
              <em>{has(s.score)}</em>
            </a>
          ) : (
            <span className="fr-none">
              <DomMark size={42} lane={x} />
              <b>Nobody stood out</b>
            </span>
          )}
        </li>
      );
    })}
  </ul>
);

/** The last one that got done: its MVP cut out of the sheet, five small posters beside. */
function Latest({ l }: { l: Lap }) {
  const [ref, { w, h }] = useStage<HTMLDivElement>(),
    [seen, near] = useSeen<HTMLElement>('60% 0px'),
    m = l.mvp,
    tall = w < 1000,
    pad = tall ? 16 : Math.max(40, w / 2 - 900),
    room = w - pad * 2,
    col = tall ? room : room * 0.32,
    champ = m?.as.champ.key ?? null,
    here = useReady(near && champ ? [cutFile(champ)] : []);
  const at: Pt = tall ? [w * 0.71, h * 0.37] : [pad + col * 0.48, h * 0.36],
    r = tall ? Math.min(60, h * 0.14, w * 0.15) : Math.min(108, h * 0.155, col * 0.21),
    seed = 60 + l.no,
    crop = champ ? bust(at, r, seed, photo(champ) ? 1.9 : 2.2, photo(champ) ? 2 : 2.4) : undefined,
    x0 = pad + col + 34,
    rw = w - pad - x0,
    fw = Math.min(232, (rw - 4 * 20) / 5),
    fh = Math.round(fw * 1.42),
    head = tall ? 58 : Math.min(118, h * 0.17),
    strip = tall ? 62 : Math.min(104, h * 0.15);
  return (
    <section ref={seen} className="fr-last" aria-label={`Fearless ${l.no}`}>
      <div ref={ref} className="fr-poster">
        {w > 0 && h > 0 && near && (
          <>
            <Bake
              w={w}
              h={h}
              on={[h]}
              style={{ left: 0, top: 0 }}
              draw={(g) =>
                across(g, w, h, 17, {
                  stops: GOLD,
                  ray: 'rgba(255,250,214,.5)',
                  ink: '#f0560f',
                  x: at[0],
                  y: at[1],
                  fold: 0.4,
                })
              }
            />
            <div className="fr-man">
              {champ && here && (
                <Cut
                  className="ln-in"
                  champ={champ}
                  side={tall ? 'red' : 'blue'}
                  w={tall ? w : pad + col + 40}
                  h={h - 14}
                  at={at}
                  r={r}
                  air={0}
                  crop={crop}
                  label={`${m!.name} as ${m!.as.champ.name}`}
                />
              )}
            </div>
            {tall ? (
              <>
                <Pasted
                  className="fr-tag"
                  x={-6}
                  y={30}
                  w={w * 0.72}
                  h={head}
                  tone="ink"
                  seed={seed + 11}
                  tilt={-0.8}
                  node={
                    <h2>
                      <Fit
                        w={w * 0.72 - 50}
                        size={(head * 0.62) / 0.74}
                        min={62}
                        max={118}
                      >{`FEARLESS ${l.no}`}</Fit>
                    </h2>
                  }
                />
                <p className="fr-when" style={{ left: pad, top: 30 + head + 14 }}>
                  <Facts l={l} />
                  <span>{many(l.rounds.length, 'round')}</span>
                  <span>{l.gone.length} champions</span>
                </p>
                {m && (
                  <>
                    <Pasted
                      x={-6}
                      y={h - strip - 82}
                      w={w + 12}
                      h={strip}
                      seed={seed}
                      tilt={-0.7}
                      node={
                        <Fit w={room - 88} size={(strip * 0.66) / 0.74} style={{ marginRight: 'auto' }}>
                          {isMe(m.player) ? 'YOU' : shout(m.name)}
                        </Fit>
                      }
                    />
                    <Pasted
                      x={w - 84}
                      y={h - strip - 72}
                      w={74}
                      h={44}
                      tone="gold"
                      seed={seed + 4}
                      tilt={3}
                      fill={0.62}
                    >
                      {has(m.score)}
                    </Pasted>
                    <Pasted x={-6} y={h - 74} w={w * 0.96} h={36} tone="ink" seed={seed + 2} fill={0.56} hug>
                      {shout(how(m, true))}
                    </Pasted>
                    <Pasted
                      className="fr-tag"
                      x={-6}
                      y={h - strip - 120}
                      w={w * 0.7}
                      h={36}
                      tone="ink"
                      seed={seed + 9}
                      tilt={-1}
                      fill={0.58}
                      hug
                    >
                      THE MVP
                    </Pasted>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="fr-side" style={{ left: x0, top: 48, width: rw }}>
                  <h2>
                    <Fit w={rw * 0.72} size={head / 0.74} min={62} max={104}>{`FEARLESS ${l.no}`}</Fit>
                  </h2>
                  <div className="fr-top">
                    <p className="fr-when">
                      <Facts l={l} />
                      <span>{many(l.rounds.length, 'round')}</span>
                      <span>{l.gone.length} champions</span>
                    </p>
                    <Aside l={l} />
                  </div>
                  <ul className="fr-row" style={{ gap: (rw - fw * 5) / 4 }}>
                    {LANES.map((x, i) => {
                      const s = l.lanes[i]!;
                      return (
                        <li key={x} className={cx(s && isMe(s.player) && 'me')} style={{ width: fw }}>
                          {s ? (
                            <a
                              href={hrefOf(s)}
                              aria-label={`${titleOf(x)} of Fearless ${l.no}: ${called(s)}. ${went(s)}`}
                            >
                              <span
                                className="tn-five-p"
                                style={{
                                  width: fw,
                                  height: fh,
                                  rotate: `${[-1.2, 0.8, -0.5, 1.1, -0.9][i]}deg`,
                                }}
                              >
                                <Flyer
                                  w={fw}
                                  h={fh}
                                  champ={s.as.champ.key}
                                  name=" "
                                  print="paper"
                                  side={i % 2 ? 'red' : 'blue'}
                                  seed={80 + i + l.no}
                                  face={0.24}
                                  at={[0.52, 0.36]}
                                />
                                <span className="tn-five-n">
                                  <Fit w={fw * 0.84} size={fh * 0.135} min={62} max={100}>
                                    {shout(called(s))}
                                  </Fit>
                                </span>
                                <DomMark size={Math.min(66, fw * 0.4)} lane={x} rim />
                              </span>
                              <span className="fr-cap">
                                <b>{has(s.score)}</b>
                                {went(s)}
                              </span>
                            </a>
                          ) : (
                            <span className="fr-cap">
                              <DomMark size={56} lane={x} />
                              <b>Nobody</b>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                {m && (
                  <a
                    className="fr-mvp"
                    href={hrefOf(m)}
                    aria-label={`The MVP of Fearless ${l.no}: ${called(m)}. ${how(m)}`}
                  >
                    <Pasted
                      x={-8}
                      y={h - strip - 94}
                      w={pad + col + 8}
                      h={strip}
                      seed={seed}
                      tilt={-0.8}
                      node={
                        <Fit
                          w={col - 142}
                          size={(strip * 0.66) / 0.74}
                          style={{ marginLeft: pad - 18, marginRight: 'auto' }}
                        >
                          {isMe(m.player) ? 'YOU' : shout(m.name)}
                        </Fit>
                      }
                    />
                    <Pasted
                      x={pad + col - 118}
                      y={h - strip - 80}
                      w={108}
                      h={strip * 0.68}
                      tone="gold"
                      seed={seed + 4}
                      tilt={3}
                      fill={0.62}
                    >
                      {has(m.score)}
                    </Pasted>
                    <Pasted x={-8} y={h - 86} w={pad + col} h={46} tone="ink" seed={seed + 2} fill={0.56} hug>
                      {shout(how(m))}
                    </Pasted>
                    <Pasted
                      className="fr-tag"
                      x={-8}
                      y={h - strip - 144}
                      w={pad + col * 0.86}
                      h={46}
                      tone="ink"
                      seed={seed + 9}
                      tilt={-1.2}
                      fill={0.58}
                      hug
                    >{`MVP OF FEARLESS ${l.no}`}</Pasted>
                  </a>
                )}
              </>
            )}
          </>
        )}
      </div>
      {tall && (
        <div className="fr-under">
          <Leaf seed={seed + 7} className="ln-bill">
            {m && (
              <p>
                {called(m)}: {how(m).replace(/^You won|^Won/, 'won')}.
              </p>
            )}
            <h3>Best of each lane</h3>
            <Five l={l} />
            <Aside l={l} />
          </Leaf>
        </div>
      )}
    </section>
  );
}

/** An older one: a sheet with a small poster of its MVP. */
function Older({ l }: { l: Lap }) {
  const m = l.mvp;
  return (
    <Leaf seed={30 + l.no * 5} className="ln-bill fr-old">
      <header>
        <h2>FEARLESS {l.no}</h2>
        <p>
          <Facts l={l} />: {many(l.rounds.length, 'round')}, {l.gone.length} champions
        </p>
      </header>
      {m && (
        <a
          className={cx('fr-best', isMe(m.player) && 'me')}
          href={hrefOf(m)}
          aria-label={`The MVP of Fearless ${l.no}: ${called(m)}. ${how(m)}`}
        >
          <span
            className="tn-five-p"
            style={{ width: 164, height: 232, rotate: `${l.no % 2 ? -1.2 : 1}deg` }}
          >
            <Flyer
              w={164}
              h={232}
              champ={m.as.champ.key}
              name=" "
              print="gold"
              side={l.no % 2 ? 'blue' : 'red'}
              seed={44 + l.no}
              face={0.24}
              at={[0.52, 0.36]}
            />
            <span className="tn-five-n">
              <Fit w={138} size={31} min={62} max={100}>
                {shout(called(m))}
              </Fit>
            </span>
          </span>
          <span className="fr-cap">
            <b>MVP, {has(m.score)}</b>
            {how(m)}
          </span>
        </a>
      )}
      <div>
        <Five l={l} />
        <Aside l={l} />
      </div>
    </Leaf>
  );
}
const FEW = 4;

/* ------------------------------------------------------------------ the page */

const Rule = ({ cut, done, now }: Laps) => {
  const n = cut.reduce((x, l) => x + l.rounds.length, 0),
    last = done[done.length - 1];
  return (
    <Leaf seed={89} tone="ink" className="ln-bill ln-rule fr-rule">
      <h2>HOW IT COUNTS</h2>
      <p>It counts like the lane points, only everybody starts every Fearless at 0.</p>
      <ul>
        {COUNT}
        <li>
          <b>+{EVEN}</b>
          <span>more for every round you were the MVP of</span>
        </li>
      </ul>
      <p>
        The MVP of all of it: the highest number over all lanes, from everybody who played at least half of
        the rounds. The same number: whoever won more of their rounds goes first, then whoever was the MVP
        more often.
      </p>
      <p>
        The best of a lane: the highest number there, from everybody who stood there for at least {STOOD}{' '}
        rounds, without the MVPs.
      </p>
      <p>Who played better is the site’s own score, the one that picks the MVP of a round.</p>
      <p>
        The list starts over when a host does it, or when a round brings back three champions that were gone.
        With {ENOUGH} gone or more that was one Fearless. Sooner, and it gets no number.
      </p>
      {n > 0 && (
        <p>
          {last ? `Between Fearless ${last.no} and ${now.no}` : `Before Fearless ${now.no}`} there{' '}
          {n === 1 ? 'was 1 more round' : `were ${n} more rounds`}, {span(cut.flatMap((l) => l.rounds))}.{' '}
          {cut.length === 1
            ? `That list started over after ${cut[0]!.gone} champions.`
            : 'Those lists started over too soon.'}
        </p>
      )}
    </Leaf>
  );
};

export function Fearless() {
  const [ref, { w }] = useStage<HTMLDivElement>(),
    laps = useLaps(),
    { done, now } = laps,
    pool = usePool(),
    wall = useMemo(() => `url(${asset(WALL)})`, []),
    [all, open] = useKept('fearless.all', false),
    back = [...done].reverse(),
    last = back[0],
    older = back.slice(1),
    shown = all ? older : older.slice(0, FEW);
  return (
    <div ref={ref} className="ln fr" style={{ backgroundImage: wall }}>
      <Head
        w={w}
        at="fearless"
        title="FEARLESS ROUNDS"
        say="One runs from a full list of champions until the list starts over."
      />
      <Running lap={now} on={pool.fearless} known={pool.known} />
      {last && <Latest l={last} />}
      <div className="fr-more">
        {shown.map((l) => (
          <Older key={l.no} l={l} />
        ))}
        <Rule {...laps} />
        {!all && older.length > FEW && (
          <button type="button" className="btn" onClick={() => open(true)}>
            Show all {done.length}
          </button>
        )}
      </div>
    </div>
  );
}
