// The tale of the tape: two people and one tear. It runs from the staredown down the whole page and leans towards whoever
// is behind: number by number first, then fight by fight, so the tear itself is the score.
import { useMemo, useState } from 'react';
import { cx } from '../ui/kit';
import { Bake, ready } from '../ui/paint';
import { FaceOff } from '../ui/faceoff';
import { DomMark } from '../ui/dom';
import { day, entries, headToHead, score, type HeadToHead, type Meeting, type Player } from '../data/facts';
import { lines } from '../data/lines';
import { sound } from '../sound/sound';
import {
  Band,
  domOf,
  faceFile,
  findMan,
  Fit,
  INK,
  meNow,
  Name,
  nth,
  opening,
  pickFor,
  times,
  whose,
  pageOf,
  facing,
  roundSay,
  Pasted,
  Photos,
  Points,
  printed,
  shout,
  snapshot,
  Stack,
  tallyOf,
  tear,
  usePictures,
  useSeen,
  useStage,
  type Pt,
} from './fighters-kit';
import { FighterPage, Nobody } from './fighters-page';

interface Num {
  label: string;
  a: string;
  b: string /** above 0: the first one is ahead */;
  lead: number;
}
function numbers(p: Player, q: Player): Num[] {
  const kills = (x: Player) => {
      const e = entries(x.id);
      return e.length ? e.reduce((n, y) => n + y.k, 0) / e.length : 0;
    },
    all = { p: tallyOf(p.id), q: tallyOf(q.id) },
    share = (x: { rounds: number; won: number }) => (x.rounds ? x.won / x.rounds : 0),
    run = (x: Player) => x.longestRun?.length ?? 0,
    place = (x: Player) => (x.rank ? nth(x.rank) : 'not yet'),
    row = (label: string, a: string | number, b: string | number, lead: number): Num => ({
      label,
      a: shout(String(a)),
      b: shout(String(b)),
      lead,
    });
  return [
    row('Rating', p.rating, q.rating, p.rating - q.rating),
    row(
      p.rank && q.rank ? 'Place on the Board' : 'Place, after ten rated rounds',
      place(p),
      place(q),
      (q.rank ?? 999) - (p.rank ?? 999),
    ),
    row(
      'Won and lost',
      `${all.p.won}-${all.p.lost}`,
      `${all.q.won}-${all.q.lost}`,
      share(all.p) - share(all.q),
    ),
    row('Times with the belt', p.belt.times, q.belt.times, p.belt.times - q.belt.times),
    row('Longest run of wins', run(p), run(q), run(p) - run(q)),
    row(
      'Kills per round',
      kills(p).toFixed(1),
      kills(q).toFixed(1),
      Math.round(kills(p) * 10) - Math.round(kills(q) * 10),
    ),
  ];
}

/** Everything under the staredown: one sheet, torn once from top to bottom. */
function Long({ p, q, h, W }: { p: Player; q: Player; h: HeadToHead; W: number }) {
  const tall = W < 760,
    nums = useMemo(() => numbers(p, q), [p.id, q.id]),
    lane = h.lane.games > 0,
    fights: Meeting[] = lane ? h.lane.list : h.all.list;
  const rn = tall ? 112 : 148,
    rf = tall ? 124 : 146,
    top = tall ? 74 : 92,
    mid = top + nums.length * rn,
    head = fights.length ? (tall ? 118 : 150) : 0,
    H = mid + head + fights.length * rf + (tall ? 40 : 60);
  const state = useMemo(() => {
    let n = 0,
      won = 0;
    const steps = fights.map((f) => {
        n += f.won ? 1 : -1;
        won += f.won ? 1 : 0;
        return { f, n, won };
      }),
      most = Math.max(1, ...steps.map((s) => Math.abs(s.n))),
      k = Math.min(tall ? 0.055 : 0.06, (tall ? 0.2 : 0.24) / most);
    return steps.map((s, i) => ({
      ...s,
      lost: i + 1 - s.won,
      x: W * (0.5 + s.n * k),
      y: mid + head + rf * (i + 0.5),
    }));
  }, [h, W]);
  const nx = (n: Num) => W * (0.5 + Math.sign(n.lead) * (tall ? 0.06 : 0.075)),
    path: Pt[] = [
      [W * (tall ? 0.5 : 0.455), -14],
      ...nums.map((n, i) => [nx(n), top + rn * (i + 0.5)] as Pt),
      ...(fights.length ? [[W * 0.5, mid + head * 0.5] as Pt] : []),
      ...state.map((s) => [s.x, s.y] as Pt),
      [state.length ? state[state.length - 1]!.x : W * 0.5, H + 20],
    ],
    rest: Pt[] = [
      [W + 20, H + 20],
      [W + 20, -20],
    ];
  // the paper is there at once; the faces of the fights are pasted on it when they have come
  const files = useMemo(
    () => [...new Set(fights.flatMap((f) => [faceFile(f.mine.champ.key), faceFile(f.theirs.champ.key)]))],
    [h],
  );
  usePictures(files);
  const came = files.filter((f) => ready(f)).length;
  const big = tall ? 72 : 108,
    small = tall ? 52 : 80,
    gap = tall ? 31 : 62,
    up = 46;
  return (
    <section className="ft-band ft-long" style={{ height: H }}>
      <Bake
        w={W}
        h={H + up}
        style={{ top: -up }}
        on={[h, tall, came]}
        draw={(g) => {
          const rim = (o: number, s: number): Pt[] =>
              tear(
                [
                  [-14, up - 10 - o],
                  [W * 0.4, up - 18 - o],
                  [W * 0.72, up - 8 - o],
                  [W + 14, up - 16 - o],
                ],
                s,
                0.8,
              ),
            end: Pt[] = [
              [W + 14, H + up + 9],
              [-14, H + up + 9],
            ],
            line = tear(
              path.map(([x, y]) => [x, y + up] as Pt),
              63,
              0.7,
            ),
            core = tear(
              path.map(([x, y]) => [x - (tall ? 6 : 9), y + up] as Pt),
              71,
              0.85,
            ),
            low = rest.map(([x, y]) => [x, y + up] as Pt);
          printed(g, 'blue', W, H + up, {
            shape: [...rim(0, 51), ...end],
            core: [...rim(8, 57), ...end],
            stops: [
              [0, '#19e3ff'],
              [0.5, '#5fd8ff'],
              [1, '#2bb4ff'],
            ],
            dots: [0.72, 1.7],
            ink: '#0b6fe0',
            step: tall ? 7 : 11,
            wear: 0.22,
          });
          g.save();
          g.beginPath();
          [...rim(0, 51), ...end].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.closePath();
          g.clip();
          printed(g, 'red', W, H + up, {
            shape: [...line, ...low],
            core: [...core, ...low],
            stops: [
              [0, '#ffd21a'],
              [0.5, '#ffc21a'],
              [1, '#ff9a1c'],
            ],
            dots: [0.72, 1.7],
            ink: '#e8451a',
            step: tall ? 7 : 11,
            wear: 0.22,
          });
          g.restore();
          state.forEach(({ f, x, y }, i) => {
            const a = f.won ? big : small,
              b = f.won ? small : big,
              yy = y + up - (tall ? 14 : 0);
            snapshot(g, f.mine.champ.key, x - gap - a / 2, yy, a, -2.5 + (i % 3), tall ? 4 : 6);
            snapshot(g, f.theirs.champ.key, x + gap + b / 2, yy, b, 2.5 - (i % 4), tall ? 4 : 6);
          });
        }}
      />
      <h2 className="ft-sr">Tale of the tape</h2>
      <div className="ft-names" aria-hidden="true">
        {[p, q].map((x) => (
          <b key={x.id}>
            <Name w={W / 2 - 22} h={tall ? 36 : 44}>
              {x.name}
            </Name>
          </b>
        ))}
      </div>
      {nums.map((n, i) => (
        <Facing key={n.label} n={n} x={nx(n)} y={top + rn * i} h={rn} W={W} tall={tall} />
      ))}
      {fights.length > 0 && (
        <Pasted
          x={W * (tall ? 0.09 : 0.27)}
          y={mid + head * 0.24}
          w={W * (tall ? 0.82 : 0.46)}
          h={tall ? 56 : 80}
          tone="ink"
          seed={43}
          tilt={-1.2}
        >
          {shout(
            lane
              ? `${fights.length} ${fights.length === 1 ? 'fight' : 'fights'} in lane`
              : `${fights.length} round${fights.length === 1 ? '' : 's'} against each other`,
          )}
        </Pasted>
      )}
      {fights.length > 0 && !lane && (
        <span
          className="tape gold ft-never"
          style={{ left: W / 2, top: mid + head * 0.24 + (tall ? 50 : 74) }}
        >
          Never in the same lane
        </span>
      )}
      {state.map((s, i) => (
        <Fought
          key={i}
          s={s}
          W={W}
          h={rf}
          tall={tall}
          gap={gap}
          big={big}
          small={small}
          names={[p.name, q.name]}
        />
      ))}
    </section>
  );
}
/** One number each, face to face over the tear. The one ahead stands taller. */
function Facing({
  n,
  x,
  y,
  h,
  W,
  tall,
}: {
  n: Num;
  x: number;
  y: number;
  h: number;
  W: number;
  tall: boolean;
}) {
  const [ref, seen] = useSeen<HTMLDivElement>('-8% 0px'),
    cap = (ahead: boolean) => (tall ? (ahead ? 60 : 40) : ahead ? 106 : 64) / 0.74,
    off = tall ? 16 : 104,
    pad = tall ? 12 : 44,
    foot = tall ? 34 : 0;
  const side = (left: boolean) => {
    const ahead = left ? n.lead >= 0 : n.lead <= 0,
      w = (left ? x : W - x) - off - pad,
      size = cap(ahead);
    return (
      <div
        className={cx('ft-num', left ? 'l' : 'r', seen ? 'slam' : 'ft-wait')}
        style={{ left: left ? pad : x + off, width: w, top: foot, height: h - foot }}
      >
        <Fit w={w} size={size}>
          {left ? n.a : n.b}
        </Fit>
      </div>
    );
  };
  return (
    <div ref={ref} className="ft-facing" style={{ top: y, height: h }}>
      {side(true)}
      {side(false)}
      <span className="tape ink ft-num-label" style={{ left: x, top: tall ? 14 : h / 2 }}>
        {n.label}
      </span>
    </div>
  );
}
/** One fight: the score so far on the tear, champion and score on both sides of it. */
function Fought({
  s,
  W,
  h,
  tall,
  gap,
  big,
  small,
  names,
}: {
  s: { f: Meeting; won: number; lost: number; x: number; y: number };
  W: number;
  h: number;
  tall: boolean;
  gap: number;
  big: number;
  small: number;
  names: [string, string];
}) {
  const { f, x } = s,
    out = (mine: boolean) => {
      const won = mine === f.won,
        e = mine ? f.mine : f.theirs,
        size = won ? big : small,
        from = gap + size + (tall ? 0 : 20),
        room = (mine ? x : W - x) - from - (tall ? 0 : 24),
        w = tall ? Math.min((mine ? x : W - x) - 10, 104) : Math.min(room, 300),
        left = tall
          ? mine
            ? x - gap - size / 2 - w / 2
            : x + gap + size / 2 - w / 2
          : mine
            ? x - from - w
            : x + from;
      return (
        <div
          className={cx('ft-out', mine ? 'l' : 'r', won && 'won')}
          style={{
            left: tall ? Math.max(4, Math.min(W - w - 4, left)) : left,
            width: w,
            top: tall ? h / 2 - 14 + size / 2 + 6 : 0,
            height: tall ? undefined : h,
          }}
        >
          {!tall && (
            <Fit w={w} size={(won ? 27 : 20) / 0.74} max={112}>
              {shout(e.champ.name)}
            </Fit>
          )}
          <b>{score(e)}</b>
        </div>
      );
    };
  return (
    <div
      className="ft-fought"
      style={{ top: s.y - h / 2, height: h }}
      role="group"
      aria-label={`${day(f.date)}: ${names[f.won ? 0 : 1]} won. ${names[0]} ${f.mine.champ.name} ${score(f.mine)}, ${names[1]} ${f.theirs.champ.name} ${score(f.theirs)}. ${s.won} to ${s.lost}`}
    >
      {out(true)}
      {out(false)}
      <a
        className="ft-now"
        href={'#nights/' + entryNight(f.round)}
        style={{ left: x, top: tall ? h / 2 - 40 : h / 2 - 36 }}
        aria-label={`Fight night of ${day(f.date)}`}
      >
        <Points a={s.won} b={s.lost} size={tall ? 27 : 44} className="white" />
        <i>{day(f.date, 'short')}</i>
      </a>
    </div>
  );
}
import { nightOf } from '../data/facts';
const entryNight = (round: number) => nightOf(round).no;

function End({ p, q, h, W }: { p: Player; q: Player; h: HeadToHead; W: number }) {
  const tall = W < 760,
    { won, lost, games } = h.lane,
    me = meNow()?.id,
    mine = me === p.id || me === q.id,
    first = won > lost ? p : q,
    high = Math.max(won, lost),
    low = Math.min(won, lost),
    w = tall ? W - 36 : Math.min(1100, W * 0.76),
    story = lines.find(
      (l) =>
        l.about === 'pair' &&
        !l.spoils &&
        l.cast.length === 2 &&
        l.cast.every((c) => c.player === p.id || c.player === q.id) &&
        !/\b(he|his|him|man|men)\b/i.test(l.head + ' ' + l.text),
    );
  const head: [string, number, string?][] = story
    ? [[shout(story.head), tall ? 74 : 150, 'gold']]
    : !games
      ? [
          ['NEVER MET', tall ? 110 : 190, 'gold'],
          ['IN THE SAME LANE', tall ? 60 : 90],
        ]
      : won === lost
        ? [
            [`${won} EACH`, tall ? 130 : 230, 'gold'],
            ['NOBODY LEADS', tall ? 62 : 96],
          ]
        : first.id === me
          ? [
              ['YOU LEAD', tall ? 96 : 190, 'gold'],
              [`${high} TO ${low} IN LANE`, tall ? 60 : 96],
            ]
          : [
              [shout(first.name), tall ? 96 : 190, 'gold'],
              [`LEADS ${high} TO ${low} IN LANE`, tall ? 60 : 96],
            ];
  const rest = h.all.games - games,
    say = [
      story?.text ?? '',
      !story && rest > 0 ? `In other lanes ${mine ? 'you two' : 'they'} met ${times(rest)}.` : '',
      !story && h.together.games
        ? `On the same side ${mine ? 'you' : 'they'} won ${h.together.won} of ${h.together.games}.`
        : '',
      !h.all.games && !h.together.games
        ? mine
          ? 'You two have never been in the same round.'
          : 'They have never been in the same round.'
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  const five = [p, q].flatMap((x) =>
    domOf(x.id) ? [`${x.id === me ? 'You are' : `${x.name} is`} ${domOf(x.id, true)}.`] : [],
  );
  return (
    <Band
      W={W}
      h={(tall ? 540 : 520) + (head.length > 1 ? 60 : 0) + five.length * (tall ? 62 : 44)}
      seed={77}
      look={INK}
      className="ft-gold"
    >
      <div className="ft-end">
        <Stack w={w} gap={tall ? 12 : 22} lines={head} />
        {say && <p className="ft-say">{say}</p>}
        {five.map((t) => (
          <p key={t} className="ft-say ft-has">
            <DomMark size={28} />
            <span>{t}</span>
          </p>
        ))}
        <div className="ft-more">
          {[p, q].map((x) => (
            <a key={x.id} className="btn gold" href={x.id === me ? '#you' : pageOf(x.name)}>
              {x.id === me ? 'Your page' : `${whose(x.name)} page`}
            </a>
          ))}
          <button
            className="btn"
            onClick={() => {
              sound.unlock();
              pickFor(q.id === me ? q.id : p.id);
            }}
          >
            {mine ? 'You against somebody else' : `${p.name} against somebody else`}
          </button>
          <a className="btn" href="#fighters">
            All fighters
          </a>
        </div>
      </div>
    </Band>
  );
}

export function Tape({ a, b }: { a: string; b: string }) {
  useState(() => opening('tape'));
  const p = findMan(a),
    q = findMan(b),
    [ref, { w }] = useStage<HTMLDivElement>(),
    h = useMemo(() => (p && q && p.id !== q.id ? headToHead(p.id, q.id) : null), [p?.id, q?.id]);
  if (!p || !q) return <Nobody raw={p ? b : a} />;
  if (!h) return <FighterPage who={p.name} />;
  const f = facing(p.id, q.id),
    A = f.mine.key,
    B = f.theirs.key,
    lane = h.lane.games > 0,
    t = lane ? h.lane : h.all,
    note = lane ? 'in lane' : t.games ? 'any lane' : '';
  return (
    <article className="ft-page" ref={ref}>
      <div className="ft-hero">
        <FaceOff
          enter
          seed={5}
          blue={{ name: shout(p.name), champ: A }}
          red={{ name: shout(q.name), champ: B }}
          over={(W, H, tall) => (
            <>
              <Photos blue={A} red={B} w={W} h={H} tall={tall} />
              {t.games > 0 ? (
                <Points
                  a={t.won}
                  b={t.lost}
                  size={tall ? 62 : Math.min(H * 0.17, W * 0.09)}
                  note={note}
                  from={roundSay(f)}
                  className="slam"
                  style={{ left: tall ? W * 0.8 : W * 0.535, top: tall ? 16 : H * 0.03 }}
                />
              ) : (
                <div className="ft-score" style={{ left: tall ? W * 0.78 : W * 0.535, top: 20 }}>
                  <em className="alone">First meeting</em>
                </div>
              )}
            </>
          )}
        />
        <a className="btn ft-back" href="#fighters">
          All fighters
        </a>
      </div>
      <h1 className="ft-sr">
        {p.name} against {q.name}
      </h1>
      {w > 0 && (
        <>
          <Long p={p} q={q} h={h} W={w} />
          <End p={p} q={q} h={h} W={w} />
        </>
      )}
    </article>
  );
}
