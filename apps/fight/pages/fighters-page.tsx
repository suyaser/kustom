// One fighter, a poster as a page: the name as wide as the wall, how the two of you stand, the lanes they are good in, what they play and what of it is
// still open, who beats them and whom they beat, their finest round, the belt, the last ten.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useKept } from '../ui/kept';
import { cx, Tape as Label, type Side } from '../ui/kit';
import { Bake, dotInk, picture, ready, sheet, trace, type G } from '../ui/paint';
import { own, usePool, type Own, type Pick } from '../data/pool';
import { Face } from '../ui/face';
import { askWho } from '../ui/who';
import { cutFile, place, stamp } from '../ui/fighter';
import { FaceOff } from '../ui/faceoff';
import { META } from '../ui/meta';
import { become } from '../data/me';
import { sound } from '../sound/sound';
import {
  day,
  entries,
  favourite,
  headToHead,
  holder,
  looks,
  nemesis,
  player,
  reigns,
  rivals,
  rounds,
  score,
  signed,
  type Champ,
  type Entry,
  type Player,
} from '../data/facts';
import {
  artFile,
  As,
  askFirst,
  Band,
  BRIGHT,
  calm,
  CREAM,
  faceFile,
  faceOf,
  FACES,
  findMan,
  Fit,
  homeCorner,
  INK,
  Leaf,
  meNow,
  Men,
  nth,
  pageOf,
  Pasted,
  photo,
  Photos,
  pickFor,
  Points,
  printed,
  rowOf,
  shot,
  shout,
  snapshot,
  Stack,
  whose,
  tallyOf,
  tapeOf,
  tear,
  times,
  usOf,
  ON_BOARD,
  useSeen,
  useStage,
  usePictures,
  WALL,
  type Look,
  type Pt,
  type Spot,
  facing,
  nextAs,
  nowAs,
  opening,
  recordOf,
  roundSay,
  turnTo,
  useRestless,
} from './fighters-kit';
import { Lanes } from './person-lanes';

const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/* ------------------------------------------------------------------ the fighter */

/** A figure on the page: painted once, slammed on when their page opens. */
export function Standing({
  who,
  champ,
  spot,
  label,
}: {
  who: string;
  champ?: string;
  spot: Spot;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null),
    came = useRef(false),
    key = champ ?? faceOf(who),
    ok = usePictures([artFile(key)]);
  useLayoutEffect(() => {
    const e = host.current!,
      s = shot(key, spot);
    if (!s) return;
    e.replaceChildren(s.shade, s.man);
    if (calm()) return;
    const o = {
      duration: came.current ? 300 : 380,
      delay: came.current ? 0 : 120,
      fill: 'backwards',
      easing: 'cubic-bezier(.2,.75,.25,1)',
    } as const;
    came.current = true;
    s.man.animate(
      [
        { transform: 'scale(1.2)', opacity: 0 },
        { transform: 'scale(1.1)', opacity: 1, offset: 0.3 },
        { transform: 'scale(.985)', offset: 0.7 },
        { transform: 'none' },
      ],
      o,
    );
    s.shade.animate(
      [
        { transform: 'translate(-90px,70px) scale(1.2)', opacity: 0 },
        { transform: 'translate(-6px,5px)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-11px,9px)' },
      ],
      o,
    );
  }, [key, ok, spot]);
  return <div ref={host} className="ft-man red" role="img" aria-label={label} />;
}

function Hero({ p, W, H }: { p: Player; W: number; H: number }) {
  const tall = H > W * 1.05,
    home = useMemo(() => homeCorner(p.id), [p.id]),
    look = BRIGHT[home.side],
    nh = tall ? H * 0.125 : H * 0.25,
    ny = tall ? Math.min(H * 0.44, H - 398) : H * 0.535,
    at: Pt = tall ? [W * 0.55, ny * 0.55] : [W * 0.665, H * 0.32],
    me = meNow(),
    mine = p.id === me?.id;
  // on the page they stand there as they stood on the wall, then the next one comes: by itself after a while, at once when you press
  const [, again] = useState(() => {
      turnTo(p.id);
      return 0;
    }),
    here = useRef(true),
    as = nowAs(p.id),
    many = looks(p.id).length > 1;
  // a few paintings end right under the chin: they stand behind the strip with the name, so the face never slips under it
  const spot = useMemo<Spot>(() => {
      const s: Spot = {
          side: 'red',
          w: W,
          h: H,
          at,
          r: tall ? Math.min(H * 0.12, ny * 0.28) : H * 0.165,
          most: (tall ? H / 1000 : H / 778) * 1.04,
          floor: H,
          clear: ny,
          ink: dotInk[home.side],
        },
        m = META[as.champ.key],
        q = m && place(as.champ.key, 'red', W, H, at, Math.min(s.r, m.face[2] * s.most), H);
      return m && q && q.y + (m.face[1] + m.face[2] * 0.8) * q.k > ny ? { ...s, floor: ny + nh * 0.7 } : s;
    }, [W, H, home.side, as.champ.key]),
    low = (spot.floor ?? H) < H;
  const turn = useCallback(
    (pressed: boolean) => {
      const file = artFile(nextAs(p.id).champ.key),
        on = () => {
          if (!here.current) return;
          turnTo(p.id);
          again((n) => n + 1);
        };
      if (ready(file)) {
        on();
        return true;
      }
      const coming = picture(file);
      if (pressed) void coming.then(on, () => {});
      return false;
    },
    [p.id],
  );
  useRestless(7000, () => (many ? turn(false) : undefined), [p.id, as]);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  useEffect(() => {
    if (!many) return;
    let live = true;
    const key = nextAs(p.id).champ.key,
      t = setTimeout(
        () =>
          void picture(artFile(key)).then(
            () => {
              if (live) shot(key, spot);
            },
            () => {},
          ),
        600,
      );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [as, spot]);
  const open = 10 - p.games,
    all = tallyOf(p.id),
    ha = tall ? 38 : H * 0.07,
    bw = tall ? W - 64 : Math.min(470, W * 0.31),
    size = tall ? 36 : H * 0.076,
    best = useMemo(() => Math.max(p.rating, ...entries(p.id).map((e) => e.after)), [p.id]);
  const pool = usePool(),
    free =
      pool.fearless && pool.known ? pool.picks.find((x) => x.champ.key === as.champ.key)?.open : undefined,
    us = useMemo(() => usOf(p.id), [p.id]),
    none = !all.rounds;
  const facts: [string, number, string?][] = none
    ? [
        ['No round yet', size * 1.2],
        ['the first one is still to come', size * 0.8],
      ]
    : [
        [
          p.rank
            ? `${nth(p.rank)} of ${ON_BOARD} on the Board`
            : `${open} more rated round${open === 1 ? '' : 's'} for a place`,
          size * 1.1,
        ],
        [`won ${all.won}, lost ${all.lost}`, size],
      ];
  if (!none && (!tall || H > 700))
    facts.push([best > p.rating ? `rating ${p.rating}, best ${best}` : `rating ${p.rating}`, size * 0.85]);
  return (
    <>
      <Bake
        className="fill"
        w={W}
        h={H}
        on={[home.side]}
        draw={(g) =>
          printed(g, look.side, W, H, {
            stops: look.stops,
            sun: at,
            n: 30,
            dots: [0.5, 1.2],
            ink: look.ink,
            fold: 0.42,
            step: tall ? 7 : 11,
          })
        }
      />
      <Standing who={p.id} champ={as.champ.key} spot={spot} label={`${p.name} as ${as.champ.name}`} />
      {many && (
        <button
          className="ft-turn"
          style={{ left: tall ? 0 : W * 0.38, top: 0, width: tall ? W : W * 0.62, height: ny - 6 }}
          aria-label={`${p.name} as ${as.champ.name}${as.games ? `, ${recordOf(as)}` : ''}. Show the next champion`}
          onClick={() => {
            sound.unlock();
            turn(true);
          }}
        />
      )}
      <div className="ft-state" style={{ top: ny - (tall ? 56 : 62) }}>
        {free && (
          <span key={as.champ.key} className="tape open">
            Still open
          </span>
        )}
        {many && (
          <span className="tape ink" aria-hidden="true">
            Next champion
          </span>
        )}
      </div>
      <h1 className="ft-strip">
        <Pasted
          className="slam"
          x={-22}
          y={ny}
          w={W + (tall ? 28 : 44)}
          hug={!tall && !low}
          h={nh}
          tone={home.side}
          seed={p.name.length * 3 + 2}
          tilt={-1.1}
          fill={0.72}
        >
          {shout(p.name)}
        </Pasted>
      </h1>
      {!none && (
        <As
          who={p.id}
          as={as}
          full
          x={-14}
          y={ny + nh + (tall ? 9 : H * 0.012)}
          h={ha}
          max={tall ? W * 0.96 : W * 0.56}
          seed={31}
          tilt={-0.7}
        />
      )}
      <div className="ft-facts" style={tall ? undefined : { top: H * 0.055 }}>
        <Leaf seed={p.name.length * 3 + 2} tilt={-1.2} className="slam" style={{ '--d': '.3s' } as never}>
          {!none && (
            <Label tone="ink" tilt={0}>
              {p.lane
                ? `Mostly ${p.lane === 'ADC' ? p.lane : p.lane.toLowerCase()}, ${all.rounds} round${all.rounds === 1 ? '' : 's'}`
                : `${all.rounds} round${all.rounds === 1 ? '' : 's'}`}
            </Label>
          )}
          <Stack w={bw} gap={tall ? 9 : 13} lines={facts.map(([t, x, c]) => [shout(t), x, c])} />
        </Leaf>
      </div>
      <div className="ft-more ft-hero-do">
        {mine ? (
          <button
            className="btn gold"
            onClick={() => {
              sound.unlock();
              pickFor(p.id);
            }}
          >
            Choose a rival
          </button>
        ) : (
          <>
            {me ? (
              <a className="btn gold" href={tapeOf(me.name, p.name)}>
                {tall || !us ? 'Against you' : us}
              </a>
            ) : (
              askFirst() && (
                <button
                  className="btn gold"
                  onClick={() => {
                    sound.unlock();
                    sound.play('set');
                    become(p.id);
                  }}
                >
                  That’s me
                </button>
              )
            )}
            <button
              className={me || askFirst() ? 'btn' : 'btn gold'}
              onClick={() => {
                sound.unlock();
                pickFor(p.id);
              }}
            >
              {tall && (me || askFirst()) ? 'Somebody else' : 'Against somebody else'}
            </button>
          </>
        )}
        {!tall && (
          <a className="btn" href="#fighters">
            All fighters
          </a>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ how the two of you stand */

const rds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;
/** You and the one whose page this is. The first thing a friend wants to know. */
function Us({ p, W }: { p: Player; W: number }) {
  const me = meNow(),
    h = useMemo(() => (me && me.id !== p.id ? headToHead(me.id, p.id) : null), [p.id, me?.id]),
    [ref, seen] = useSeen<HTMLDivElement>(),
    tall = W < 760;
  if (me ? !h : !askFirst()) return null;
  if (!me || !h)
    return (
      <Band W={W} h={tall ? 330 : 300} seed={51} look={INK_GOLD} className="ft-gold">
        <div ref={ref} className="ft-us ask">
          <div className="ft-us-text" style={{ width: tall ? W - 36 : W * 0.5 }}>
            <h2 className="ft-sr">The two of you</h2>
            {seen && (
              <Stack
                w={tall ? W - 36 : W * 0.5}
                gap={12}
                lines={[[shout(`You and ${p.name}`), tall ? 74 : W * 0.066, 'gold']]}
              />
            )}
            <p className="ft-say">Press your name once, and this page says how the two of you stand.</p>
            <div className="ft-more">
              <button className="btn gold" onClick={(e) => askWho(e.currentTarget)}>
                Press your name
              </button>
            </div>
          </div>
        </div>
      </Band>
    );
  const { won, lost, games } = h.lane,
    f = facing(me.id, p.id, 1),
    last = f.from,
    mine = f.mine.key,
    theirs = f.theirs.key,
    w = tall ? W - 36 : W * 0.38,
    fw = tall ? W - 28 : W * 0.47,
    fh = fw * (tall ? 0.78 : 0.64),
    big = tall ? 84 : W * 0.082,
    small = tall ? 54 : W * 0.05,
    other = h.all.games - games,
    met = h.all.games + h.together.games > 0;
  const head: [string, number, string?][] = games
    ? [
        [
          won === lost
            ? `${won} each`
            : won > lost
              ? `You lead ${won} to ${lost}`
              : `${p.name} leads ${lost} to ${won}`,
          big,
          'gold',
        ],
        ['in lane', small],
      ]
    : met
      ? [
          ['You never met', big, 'gold'],
          ['in the same lane', small],
        ]
      : [
          ['You never', big, 'gold'],
          ['played together', small],
        ];
  const how =
      last &&
      `on ${day(last.date)}: ${last.won ? 'you' : p.name} won, your ${f.mine.name} against ${f.theirs.name}.`,
    say = [
      how && f.lane && `Last time, ${how}`,
      other > 0 &&
        `${games ? 'In other lanes' : 'In opposite corners'} you met in ${rds(other)} and won ${h.all.won - won}.`,
      how && !f.lane && `The last one was ${how}`,
      h.together.games > 0 &&
        `On the same side you played ${rds(h.together.games)} and won ${h.together.won}.`,
      !met && 'The first round with the two of you is still to come.',
    ].filter((x): x is string => !!x);
  return (
    <Band
      W={W}
      h={tall ? fh + 420 : Math.max(430, fh + W * 0.055)}
      seed={51}
      look={INK_GOLD}
      className="ft-gold"
    >
      <div ref={ref} className="ft-us">
        <a
          className={cx('ft-pair', seen ? 'slam' : 'ft-wait')}
          href={tapeOf(me.name, p.name)}
          style={{ width: fw, height: fh, rotate: '-1deg' }}
          aria-label={`You against ${p.name}. Open every round of the two of you`}
        >
          <FaceOff
            seed={11}
            blue={{ name: shout(me.name), champ: mine }}
            red={{ name: shout(p.name), champ: theirs }}
            over={(a, b, t) => <Photos blue={mine} red={theirs} w={a} h={b} tall={t} />}
          />
        </a>
        <div className="ft-us-text">
          <h2 className="ft-sr">The two of you</h2>
          {seen && <Stack w={w} gap={tall ? 12 : 18} lines={head.map(([t, s, c]) => [shout(t), s, c])} />}
          {say.map((x) => (
            <p key={x} className="ft-say">
              {x}
            </p>
          ))}
          <div className="ft-more">
            <a className="btn gold" href={tapeOf(me.name, p.name)}>
              {met ? 'Every round of the two of you' : 'Compare the two'}
            </a>
          </div>
        </div>
      </div>
    </Band>
  );
}

/* ------------------------------------------------------------------ the belt */

const BELT = 'art/belt/front.webp',
  INK_GOLD: Look = { ...INK, sun: [0.24, 0.5] };
function useBelt() {
  const [ok, set] = useState(() => !!ready(BELT));
  useEffect(() => {
    let on = true;
    picture(BELT).then(
      () => on && set(true),
      () => {},
    );
    return () => {
      on = false;
    };
  }, []);
  return ok;
}
/** The belt as the photograph it is. Until it is there: nothing. */
function BeltPicture({ w, tilt = -5, dim }: { w: number; tilt?: number; dim?: boolean }) {
  const ok = useBelt();
  if (!ok) return null;
  const i = ready(BELT)!;
  return (
    <Bake
      className="ft-belt"
      w={w}
      h={(w * i.naturalHeight) / i.naturalWidth}
      on={[dim]}
      style={{ position: 'relative', rotate: tilt + 'deg' }}
      label="The belt"
      draw={(g, a, b) => {
        g.drawImage(i, 0, 0, a, b);
        if (dim) {
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = 'rgba(13,11,12,.72)';
          g.fillRect(0, 0, a, b);
        }
      }}
    />
  );
}
export function TheBelt({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  const tall = W < 760,
    [ref, seen] = useSeen<HTMLDivElement>(),
    ok = useBelt(),
    b = p.belt,
    mine = reigns.filter((r) => r.player === p.id),
    best = mine.reduce<(typeof mine)[number] | null>((x, r) => (!x || r.kept >= x.kept ? r : x), null),
    last = mine[mine.length - 1];
  const w = tall ? W - 40 : W * (ok ? 0.46 : 0.62),
    big = tall ? 150 : W * 0.15,
    small = tall ? 60 : W * 0.05;
  const head: [string, number, string?][] = b.has
    ? [
        [me ? 'You have it' : 'Has the belt', big, 'gold'],
        [b.times === 1 ? 'for the first time' : `for the ${nth(b.times)} time`, small],
      ]
    : b.times
      ? [
          [me ? 'You had the belt' : 'Had the belt', small],
          [`${b.times} time${b.times === 1 ? '' : 's'}`, big, 'gold'],
        ]
      : [
          ['Not yet', big, 'gold'],
          ['the belt is still to come', small],
        ];
  const say: string[] = !b.times
    ? [
        `${holder.name} has it now.${me ? ` Win a round against ${holder.name} in lane and it is yours.` : ''}`,
      ]
    : [];
  if (b.times) {
    if (best && best.kept > 0)
      say.push(`Longest: ${best.kept} round${best.kept === 1 ? '' : 's'} defended, from ${day(best.date)}.`);
    else if (b.has && b.times === 1)
      say.push(`Taken on ${day(last!.date)} with ${last!.entry.champ.name}, ${score(last!.entry)}.`);
    else say.push('The next round always took it away again.');
    if (!b.has && last?.lostToName) say.push(`${last.lostToName} was the last to take it away.`);
    if (b.asMvp > 0)
      say.push(
        b.asMvp === b.times
          ? `${b.times === 1 ? 'It came' : 'Every time it came'} as MVP, with the holder away.`
          : `${upper(times(b.asMvp))} it came as MVP, with the holder away.`,
      );
    if (!me) say.push('Whoever beats the holder in lane takes it.');
  }
  const from = b.from.slice(0, tall ? 4 : 6),
    row = useMemo(
      () =>
        from.length
          ? {
              ...rowOf(
                from.map((f) => f.player),
                w,
                tall ? 88 : 122,
                0.84,
                38,
              ),
              plain: true,
            }
          : null,
      [p.id, w],
    );
  return (
    <Band
      W={W}
      h={tall ? (row ? 560 : 390) + (ok ? 170 : 0) : Math.max(430, W * (row ? 0.4 : 0.31))}
      seed={71}
      look={INK_GOLD}
      className="ft-gold"
    >
      <div ref={ref} className="ft-belt-in" style={{ gap: tall ? 10 : W * 0.03 }}>
        {ok && (
          <div className={seen ? 'slam' : 'ft-wait'} style={{ width: tall ? W * 0.72 : W * 0.4 }}>
            <BeltPicture w={tall ? W * 0.72 : W * 0.4} dim={!b.times} />
          </div>
        )}
        <div style={{ width: w }}>
          <h2 className="ft-sr">The belt</h2>
          {seen && <Stack w={w} gap={tall ? 12 : 18} lines={head.map(([a, s, c]) => [shout(a), s, c])} />}
          <p className="ft-say">{say.join(' ')}</p>
          {row && (
            <div className="ft-from">
              <Label tone="gold" tilt={-1}>
                {b.inLane === 1 ? 'Taken in lane from' : `Taken in lane ${times(b.inLane)}, from`}
              </Label>
              <div
                style={{ position: 'relative', height: row.h + row.name + 14, width: row.w, marginTop: 26 }}
              >
                {seen && <Men row={row} i={1} tall={tall} />}
                {from.map(
                  (f, i) =>
                    f.times > 1 && (
                      <b key={f.player} className="ft-x" style={{ left: row.cells[i]!.x + 2 }}>
                        x{f.times}
                      </b>
                    ),
                )}
                {row.cells.map((c) => (
                  <a
                    key={c.id}
                    className="ft-link"
                    href={pageOf(player(c.id).name)}
                    aria-label={player(c.id).name}
                    style={{ left: c.x, width: c.w, height: c.h + c.name }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Band>
  );
}

/* ------------------------------------------------------------------ their three champions */

const fullFile = (c: Champ) => `art/full/${c.key}.webp`;
/** Their three as one wide picture, torn between them. */
export function Three({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  const pool = usePool(),
    tonight = pool.fearless && pool.known,
    state = (key: string) => (tonight ? pool.picks.find((x) => x.champ.key === key) : undefined),
    list = useMemo(() => own(p.id), [p.id]),
    stay = tonight ? list.filter((o) => state(o.champ.key)?.open !== false).length : 0;
  const tall = W < 760,
    n = p.champs.length,
    each = tall ? 268 : 0,
    H = tall ? each * n : Math.max(420, Math.min(660, W * 0.42)),
    files = p.champs.flatMap((c) =>
      META[c.champ.key] ? [fullFile(c.champ), cutFile(c.champ.key)] : [faceFile(c.champ.key)],
    ),
    [, up] = useState(0),
    [ref, seen] = useSeen<HTMLDivElement>();
  useEffect(() => {
    let on = true;
    Promise.allSettled(files.map(picture)).then(() => on && up((x) => x + 1));
    return () => {
      on = false;
    };
  }, [files.join()]);
  const there = files.map((f) => !!ready(f)).join(),
    split = (i: number): Pt[] =>
      tall
        ? [
            [-14, each * i + 10],
            [W + 14, each * i - 12],
          ]
        : [
            [(W * i) / n + W * 0.028, -14],
            [(W * i) / n - W * 0.028, H + 14],
          ],
    sides: Side[] = ['blue', 'red', 'blue'];
  const draw = (g: G) =>
    p.champs.forEach(({ champ }, i) => {
      const x = tall || !i ? 0 : (W * i) / n - W * 0.03,
        y = tall && i ? each * i - 14 : 0,
        w = tall ? W : W / n + W * 0.06,
        h = tall ? each + 14 : H,
        d = g.getTransform().a,
        end: Pt[] = tall
          ? [
              [W + 14, H + 14],
              [-14, H + 14],
            ]
          : [
              [W + 14, H + 14],
              [W + 14, -14],
            ];
      if (i) {
        g.save();
        g.shadowColor = 'rgba(0,0,0,.55)';
        g.shadowBlur = 12 * d;
        g.fillStyle = '#fffefa';
        g.beginPath();
        trace(g, [
          ...tear(
            split(i).map(([a, b]) => (tall ? [a, b - 9] : [a - 10, b]) as Pt),
            131 + i,
            0.9,
          ),
          ...end,
        ]);
        g.fill();
        g.restore();
      }
      g.save();
      if (i) {
        g.beginPath();
        trace(g, [...tear(split(i), 31 + i, 0.8), ...end]);
        g.clip();
      }
      const full = ready(fullFile(champ));
      if (full) {
        const k = Math.max(w / full.naturalWidth, h / full.naturalHeight) * 1.02,
          fw = full.naturalWidth * k,
          fh = full.naturalHeight * k;
        g.imageSmoothingQuality = 'high';
        g.drawImage(full, x + (w - fw) * 0.5, y + (h - fh) * 0.3, fw, fh);
      } else {
        g.translate(x, y);
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        sheet(g, sides[i]!, w, h, { x: w / 2, y: h * 0.42, n: 22, fold: 0, step: tall ? 7 : 10 });
        const m = META[champ.key],
          q = place(
            champ.key,
            i ? 'red' : 'blue',
            w,
            h,
            [w * 0.5, h * 0.4],
            m ? Math.min(h * 0.17, m.face[2] * (h / 700)) : 1,
            h,
          );
        if (q) stamp(g, champ.key, q);
        else
          snapshot(
            g,
            champ.key,
            w / 2,
            h * (tall ? 0.38 : 0.44),
            tall ? 132 : Math.min(250, h * 0.42),
            -3,
            8,
          );
      }
      g.restore();
    });
  if (!n) return null;
  const title = me ? 'What you play' : `What ${p.name} plays`,
    tw = tall ? W * 0.92 : W * 0.5,
    cut = tonight
      ? `${stay === list.length ? 'All' : stay || 'None'} of ${list.length} still open`
      : `${list.length} champion${list.length === 1 ? '' : 's'} so far`;
  return (
    <section className="ft-three" style={{ height: H }} ref={ref}>
      <Bake w={W} h={H} on={[there]} draw={draw} />
      <h2 className={cx('ft-plays', seen ? 'slam' : 'ft-wait')}>
        <Pasted x={-14} y={tall ? 18 : 28} w={tw} hug h={tall ? 48 : 66} seed={63} tilt={-0.9}>
          {shout(title)}
        </Pasted>
        <span className={cx('tape', tonight ? 'open' : 'ink')} style={{ top: tall ? 72 : 104 }}>
          {cut}
        </span>
      </h2>
      {p.champs.map((c, i) => {
        const w = tall ? W * 0.62 : (W / n) * 0.74,
          h = tall ? 46 : 62,
          x = tall ? (i % 2 ? W - w + 8 : -8) : (W * i) / n + (W / n - w) / 2 - W * 0.018,
          y = tall ? each * (i + 1) - h - (tonight ? 88 : 54) : H - h - (tonight ? 92 : 70);
        return (
          <div
            key={c.champ.key}
            className={seen ? 'slam' : 'ft-wait'}
            style={{ '--d': `${0.08 + i * 0.12}s` } as never}
          >
            <Pasted
              x={x}
              y={y}
              w={w}
              hug={n < 3}
              h={h}
              seed={12 + i * 4}
              tilt={i % 2 ? 1.2 : -1.4}
              tone={i === 1 ? 'red' : 'blue'}
            >
              {shout(c.champ.name)}
            </Pasted>
            <span className="ft-count" style={{ left: Math.max(14, x + 16), top: y + h - 2 }}>
              <span className="tape ink">
                {c.games} round{c.games === 1 ? '' : 's'}, won {c.won}
              </span>
              {tonight && <Still pick={state(c.champ.key)} />}
            </span>
          </div>
        );
      })}
    </section>
  );
}

/** Open or gone, and who took it. */
const Still = ({ pick }: { pick?: Pick }) => {
  if (!pick) return null;
  const by = pick.gone?.by[0],
    me = meNow()?.id;
  return pick.open ? (
    <span className="tape open">still open</span>
  ) : (
    <span className="tape gone">{by ? `gone, ${by.player === me ? 'you' : by.name} took it` : 'gone'}</span>
  );
};
/** Everything else they ever played here, most rounds first. On a night with a list of open champions: what is still open first, then what is gone. */
function More({ p, W }: { p: Player; W: number }) {
  const pool = usePool(),
    shut = pool.fearless && pool.known ? new Set(pool.gone.map((x) => x.champ.key)) : null,
    tall = W < 760,
    [all, show] = useKept('fp.all', false),
    rest = useMemo(() => {
      const first = new Set(p.champs.map((c) => c.champ.key));
      return own(p.id).filter((o) => !first.has(o.champ.key));
    }, [p.id]),
    [ref, seen] = useSeen<HTMLDivElement>();
  if (!rest.length) return null;
  const pad = tall ? 14 : W * 0.04,
    per = tall ? 4 : Math.max(6, Math.min(12, Math.floor((W - pad * 2) / 128))),
    cw = (W - pad * 2) / per,
    size = Math.round(tall ? cw - 18 : Math.min(112, cw - 26)),
    rowH = size + (tall ? 70 : 72),
    headH = tall ? 66 : 78,
    few = per * (tall ? 3 : 2);
  const free = shut ? rest.filter((o) => !shut.has(o.champ.key)) : rest,
    lost = shut ? rest.filter((o) => shut.has(o.champ.key)) : [],
    cut = (l: Own[], n: number) => (all || l.length <= n + 1 ? l : l.slice(0, n)),
    a = cut(free, few),
    b = cut(lost, Math.max(per, few - Math.ceil(free.length / per) * per)),
    hid = rest.length - a.length - b.length;
  const above = shut ? p.champs.filter((c) => shut.has(c.champ.key)).length : 0,
    groups = [
      {
        list: a,
        gone: false,
        head: shut ? `${free.length}${above < p.champs.length ? ' more' : ''} still open` : '',
      },
      { list: b, gone: true, head: `${lost.length}${above ? ' more' : ''} gone` },
    ].filter((x) => x.list.length),
    h = groups.reduce((n, x) => n + (x.head ? headH : 0) + Math.ceil(x.list.length / per) * rowH, 0);
  return (
    <Band W={W} h={h + (tall ? 70 : 92) + (hid || shut ? 72 : 0)} seed={59} look={CREAM} tilt={8}>
      <div ref={ref} style={{ position: 'relative', padding: `${tall ? 30 : 44}px ${pad}px 0` }}>
        {groups.map(({ list, gone, head }) => (
          <section key={String(gone)}>
            {head && (
              <h3 className="ft-tiles-head" style={{ height: headH }}>
                <span className={cx('tape', gone ? 'gone' : 'open')}>{head}</span>
              </h3>
            )}
            <div
              className="ft-tiles"
              style={{ gridTemplateColumns: `repeat(${per},1fr)`, gridAutoRows: rowH }}
            >
              {list.map((o, i) => (
                <div
                  key={o.champ.key}
                  className={cx('ft-tile', gone && 'gone', seen ? 'slam' : 'ft-wait')}
                  style={{ '--d': `${Math.min(0.5, i * 0.02)}s`, '--spin': `${(i % 3) - 1}deg` } as never}
                >
                  <span className="ft-photo" style={{ rotate: `${((i * 37) % 7) / 2.6 - 1.2}deg` }}>
                    <Face champ={o.champ.key} size={size} gone={gone} />
                  </span>
                  <b className={cx(o.champ.name.split(' ').some((x) => x.length > 9) && 'long')}>
                    {o.champ.name}
                  </b>
                  <i className={cx(o.games > 99 ? 'longest' : o.won > 9 && 'long')}>
                    {o.won} of {o.games} won
                  </i>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      {(hid > 0 || shut) && (
        <div className="ft-all">
          {hid > 0 && (
            <button className="btn" onClick={() => show(true)}>
              {tall && shut ? `${hid} more` : `Show the other ${hid}`}
            </button>
          )}
          {shut && (
            <a className="btn gold" href="#picks">
              Everything open
            </a>
          )}
        </div>
      )}
    </Band>
  );
}

/* ------------------------------------------------------------------ the finest round */

export function Finest({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  const e = p.best,
    file = e ? fullFile(e.champ) : FACES,
    face = e ? artFile(e.champ.key) : FACES,
    [, up] = useState(0),
    [ref, seen] = useSeen<HTMLDivElement>();
  useEffect(() => {
    let on = true;
    Promise.allSettled([file, face].map(picture)).then(() => on && up((x) => x + 1));
    return () => {
      on = false;
    };
  }, [file]);
  if (!e || e.k + e.a <= e.d) return null;
  const tall = W < 760,
    r = rounds[e.round - 1]!,
    foe = e.lane ? r.all.find((x) => x.side !== e.side && x.lane === e.lane) : undefined,
    H = tall ? 640 : Math.max(450, Math.min(660, W * 0.41)),
    w = tall ? W - 36 : W * 0.36,
    full = ready(file);
  return (
    <section className="ft-band ft-finest" style={{ height: H }} ref={ref}>
      <h2 className="ft-sr">The finest round</h2>
      <Bake
        w={W}
        h={H + 46}
        style={{ top: -46 }}
        on={[!!full, e.round]}
        draw={(g) => {
          const top = (o: number, s: number) =>
              tear(
                [
                  [-14, 34 - o],
                  [W * 0.4, 26 - o],
                  [W + 14, 38 - o],
                ],
                s,
                0.8,
              ),
            end: Pt[] = [
              [W + 14, H + 60],
              [-14, H + 60],
            ];
          printed(g, 'red', W, H + 46, {
            shape: [...top(0, 81), ...end],
            core: [...top(8, 85), ...end],
            stops: [
              [0, '#ffe768'],
              [0.45, '#ffc629'],
              [1, '#ff7a1a'],
            ],
            sun: [W * 0.18, H * 0.4],
            ink: '#c2520a',
            step: tall ? 7 : 11,
            wear: 0.25,
          });
          // the painting of that champion, torn in from the right (on a phone from above)
          const line: Pt[] = tall
              ? [
                  [-14, H * 0.5],
                  [W * 0.5, H * 0.53],
                  [W + 14, H * 0.47],
                ]
              : [
                  [W * 0.5, -14],
                  [W * 0.46, H * 0.5],
                  [W * 0.43, H + 60],
                ],
            rest: Pt[] = tall
              ? [
                  [W + 14, 26],
                  [-14, 30],
                ]
              : [
                  [W + 14, H + 60],
                  [W + 14, 26],
                ],
            d = g.getTransform().a,
            box = tall ? [0, 20, W, H * 0.53] : [W * 0.42, 10, W * 0.58, H + 40];
          g.save();
          g.beginPath();
          trace(g, [...top(0, 81), ...end]);
          g.clip();
          g.save();
          g.shadowColor = 'rgba(0,0,0,.5)';
          g.shadowBlur = 12 * d;
          g.fillStyle = '#fffefa';
          g.beginPath();
          trace(g, [
            ...tear(
              line.map(([x, y]) => (tall ? [x, y + 9] : [x - 11, y]) as Pt),
              89,
              1,
            ),
            ...rest,
          ]);
          g.fill();
          g.restore();
          g.beginPath();
          trace(g, [...tear(line, 93, 0.9), ...rest]);
          g.clip();
          const [x, y, bw, bh] = box as [number, number, number, number];
          if (full) {
            const k = Math.max(bw / full.naturalWidth, bh / full.naturalHeight),
              fw = full.naturalWidth * k,
              fh = full.naturalHeight * k;
            g.imageSmoothingQuality = 'high';
            g.drawImage(full, x + (bw - fw) / 2, y + (bh - fh) * 0.25, fw, fh);
          } else {
            g.translate(x, y);
            sheet(g, 'blue', bw, bh, { x: bw / 2, y: bh * 0.45, n: 24, fold: 0, step: tall ? 7 : 11 });
            const q = place(e.champ.key, 'blue', bw, bh, [bw * 0.5, bh * 0.4], bh * 0.17, bh);
            if (q) stamp(g, e.champ.key, q);
            else snapshot(g, e.champ.key, bw / 2, bh * 0.46, Math.min(250, bh * 0.5), -3, 9);
          }
          g.restore();
        }}
      />
      <div
        className="ft-finest-in"
        style={tall ? { left: 18, bottom: 52, width: w } : { left: W * 0.035, top: H * 0.12, width: w }}
      >
        <Label tone="ink" tilt={-1.4}>
          {me ? 'Your finest round' : 'The finest round'}
        </Label>
        {seen && (
          <Stack
            w={w}
            gap={tall ? 10 : 18}
            lines={[
              [score(e).replace(/\//g, ' / '), tall ? 84 : W * 0.1],
              [shout(`as ${e.champ.name}`), tall ? 48 : W * 0.055],
            ]}
          />
        )}
        <p className="ft-say dark">
          {e.k} kills, {e.d} deaths, {e.a} assists on {day(r.date)}
          {foe ? `, against ${whose(foe.name)} ${foe.champ.name}` : ''}.
          {e.change ? ` ${signed(e.change)} rating.` : ''}
        </p>
        <div className="ft-more">
          <a className="btn" href={`#nights/${r.night}`}>
            See that night
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ who beats them, whom they beat */

function Pair({
  p,
  foe,
  nth: k,
  won,
  lost,
  w,
  h,
  title,
  seed,
  tilt,
  shown,
}: {
  p: Player;
  foe: string;
  nth: number;
  won: number;
  lost: number;
  w: number;
  h: number;
  title: string;
  seed: number;
  tilt: number;
  shown: boolean;
}) {
  const o = player(foe),
    f = facing(p.id, o.id, k),
    mine = f.mine.key,
    theirs = f.theirs.key;
  return (
    <a
      className={cx('ft-pair', shown ? 'slam' : 'ft-wait')}
      href={tapeOf(p.name, o.name)}
      style={{ width: w, height: h, rotate: tilt + 'deg', '--spin': `${tilt * 3}deg` } as never}
      aria-label={`${title}: ${o.name}. ${p.name} won ${won}, lost ${lost}. Open the tape`}
    >
      <FaceOff
        seed={seed}
        blue={{ name: shout(p.name), champ: mine }}
        red={{ name: shout(o.name), champ: theirs }}
        over={(a, b, t) => (
          <>
            <Photos blue={mine} red={theirs} w={a} h={b} tall={t} />
            <Points
              a={won}
              b={lost}
              size={Math.max(44, a * 0.095)}
              note="in lane"
              from={roundSay(f)}
              style={{ left: a / 2, top: t || a < 480 ? 26 : 14 }}
            />
          </>
        )}
      />
      <b className="ft-pair-title">{title}</b>
    </a>
  );
}
export function Rivals({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  const tall = W < 760,
    [ref, seen] = useSeen<HTMLDivElement>(),
    n = nemesis(p.id),
    f = favourite(p.id);
  const pairs =
    !n && !f
      ? rivals(p.id)
          .slice(0, 2)
          .map((r) => [r, `Met ${times(r.tally.games)}`] as const)
      : [
          n && ([n, me ? 'Hardest for you' : 'Hardest to beat'] as const),
          f && ([f, me ? 'You beat them most' : 'Beaten most often'] as const),
        ].filter((x) => !!x);
  if (!pairs.length) return null;
  const w = tall ? W - 28 : pairs.length > 1 ? W * 0.455 : W * 0.6,
    h = tall ? w * 0.74 : w * 0.66;
  return (
    <Band W={W} h={tall ? pairs.length * (h + 34) + 74 : h + W * 0.075} seed={83} look={CREAM} tilt={-12}>
      <h2 className="ft-sr">Rivals</h2>
      <div ref={ref} className="ft-pairs" style={{ gap: tall ? 34 : W * 0.03 }}>
        {pairs.map(([r, title], i) => (
          <Pair
            key={r.player}
            p={p}
            foe={r.player}
            nth={i + 1}
            won={r.tally.won}
            lost={r.tally.lost}
            w={w}
            h={h}
            title={title}
            seed={7 + i * 9}
            tilt={i ? 0.9 : -1.1}
            shown={seen}
          />
        ))}
      </div>
    </Band>
  );
}

/* ------------------------------------------------------------------ the last ten and the run they are on */

export function Ten({ p, W }: { p: Player; W: number }) {
  const tall = W < 760,
    ten = useMemo(() => entries(p.id).slice(-10).reverse(), [p.id]),
    [ref, seen] = useSeen<HTMLDivElement>(),
    ok = usePictures(ten.map((e) => faceFile(e.champ.key))),
    home = homeCorner(p.id).side,
    look = BRIGHT[home === 'blue' ? 'red' : 'blue'];
  const per = tall ? 5 : 10,
    pad = tall ? 10 : W * 0.03,
    cw = Math.min(150, (W - pad * 2) / per),
    s = cw - (tall ? 12 : 24),
    th = s + (tall ? 57 : 80),
    lift = tall ? 9 : 20,
    rowH = th + lift * 2 + 18,
    lines = Math.ceil(ten.length / per),
    x0 = (W - cw * Math.min(per, ten.length)) / 2,
    won = ten.filter((e) => e.won).length;
  const n = p.runNow,
    down = p.lossesNow,
    head =
      n > 1
        ? `${n} wins in a row`
        : n === 1
          ? 'Won the last one'
          : down > 2
            ? 'Due a win'
            : ten.length > 1
              ? `Won ${won} of the last ${ten.length}`
              : 'One round so far',
    best = p.longestRun;
  const spot = (i: number) => ({
    x: x0 + (i % per) * cw,
    y: Math.floor(i / per) * rowH + lift + (ten[i]!.won ? -lift : lift) + 10,
    tilt: ((i * 37) % 7) / 2.4 - 1.3,
  });
  const ticket = (g: G, e: Entry, i: number) => {
    const q = spot(i),
      w = cw - 8;
    g.save();
    g.translate(q.x + cw / 2, q.y + th / 2);
    g.rotate((q.tilt * Math.PI) / 180);
    const m = g.getTransform(),
      k = Math.hypot(m.a, m.b);
    g.save();
    g.shadowColor = 'rgba(0,0,0,.42)';
    g.shadowBlur = 8 * k;
    g.shadowOffsetY = 5 * k;
    g.fillStyle = e.won ? '#ffc629' : '#fffdf6';
    g.beginPath();
    trace(g, [
      [-w / 2, -th / 2],
      [w / 2, -th / 2],
      ...tear(
        [
          [w / 2, th / 2],
          [-w / 2, th / 2],
        ],
        5 + i * 3,
        0.35,
      ),
    ]);
    g.fill();
    g.restore();
    photo(g, e.champ.key, -s / 2, -th / 2 + (w - s) / 2, s);
    g.restore();
  };
  return (
    <Band
      W={W}
      h={(tall ? 118 : W * 0.115) + lines * rowH + (tall ? 104 : 128)}
      seed={97}
      look={look}
      tilt={12}
    >
      <div ref={ref} className="ft-ten">
        <Fit as="h2" w={tall ? W - 32 : W * 0.72} size={tall ? 70 : W * 0.085} className="ft-ten-head">
          {shout(head)}
        </Fit>
        <div style={{ position: 'relative', height: lines * rowH, width: W }}>
          {ok && (
            <Bake
              className={seen ? 'slam' : 'ft-wait'}
              w={W}
              h={lines * rowH + 20}
              on={[p.id]}
              draw={(g) => ten.forEach((e, i) => ticket(g, e, i))}
            />
          )}
          {ten.map((e, i) => {
            const q = spot(i);
            return (
              <a
                key={e.round}
                className={cx('ft-ticket', seen ? 'slam' : 'ft-wait')}
                href={`#round/${rounds[e.round - 1]!.id}`}
                style={{ left: q.x, top: q.y, width: cw, height: th, rotate: q.tilt + 'deg' }}
                aria-label={`${e.won ? 'Won' : 'Lost'} on ${day(rounds[e.round - 1]!.date)} with ${e.champ.name}, ${score(e)}${e.change === null ? '' : ', ' + signed(e.change)}`}
              >
                <b>{e.change === null ? (e.won ? 'won' : 'lost') : signed(e.change)}</b>
                <i>{score(e)}</i>
              </a>
            );
          })}
        </div>
        <p className="ft-say on-ink">
          {best && best.length > 1
            ? best.to === entries(p.id).at(-1)!.round && best.length > 2
              ? 'A personal best, and it is not over.'
              : `Best run: ${best.length} wins in a row, up to ${day(best.until)}.`
            : 'The first run is still to come.'}
        </p>
      </div>
    </Band>
  );
}

/* ------------------------------------------------------------------ the page */

/** Where to go from here: back to everybody, or to the next one on the wall. */
export function Onward({ p }: { p: Player }) {
  const i = WALL.findIndex((x) => x.id === p.id),
    near = [WALL[i - 1], WALL[i + 1]].filter((x): x is Player => i >= 0 && !!x);
  return (
    <nav className="ft-exit" aria-label="Where to go from here">
      <a className="btn gold" href="#fighters">
        All fighters
      </a>
      {near.map((x) => (
        <a key={x.id} className="btn" href={pageOf(x.name)}>
          {x.rank ? `${nth(x.rank)}, ${x.name}` : x.name}
        </a>
      ))}
      <a className="btn" href={`/g/customs/p/${p.id}?full=1`}>
        Every number
      </a>
    </nav>
  );
}
export function Nobody({ raw }: { raw: string }) {
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {
    /* as it came */
  }
  const id = /^[\w-]{30,}$/.test(s);
  return (
    <div className="ft-nobody">
      <Leaf seed={9} tilt={-1.5}>
        <Stack
          w={300}
          gap={10}
          lines={
            id
              ? [
                  ['NO ROUNDS', 70],
                  ['HERE YET', 70],
                ]
              : [
                  ['NOBODY HERE', 70],
                  ['IS CALLED THAT', 60],
                ]
          }
        />
        <p>{id ? 'This person has not played a round here yet.' : s}</p>
        <div className="ft-more">
          <a className="btn" href="#fighters">
            Back to the wall
          </a>
          {id && (
            <a className="btn" href={`/g/customs/p/${s}?full=1`}>
              Open their page
            </a>
          )}
        </div>
      </Leaf>
    </div>
  );
}

export function FighterPage({ who }: { who: string }) {
  useState(() => opening('man'));
  const p = findMan(who),
    [ref, { w }] = useStage<HTMLDivElement>(),
    [stage, box] = useStage<HTMLDivElement>();
  if (!p) return <Nobody raw={who} />;
  return (
    <article className="ft-page" ref={ref}>
      <div className="ft-hero" ref={stage}>
        {box.w > 0 && <Hero p={p} W={box.w} H={box.h} />}
      </div>
      {w > 0 && <Rest p={p} W={w} me={p.id === meNow()?.id} />}
    </article>
  );
}
function Rest({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  if (!p.fought) return me || W >= 760 ? null : <Onward p={p} />;
  return (
    <>
      {!me && <Us p={p} W={W} />}
      <Lanes p={p} W={W} me={me} />
      <Three p={p} W={W} me={me} />
      <More p={p} W={W} />
      <Rivals p={p} W={W} me={me} />
      <Finest p={p} W={W} me={me} />
      {(p.belt.times > 0 || me) && <TheBelt p={p} W={W} me={me} />}
      <Ten p={p} W={W} />
      {!me && <Onward p={p} />}
    </>
  );
}
