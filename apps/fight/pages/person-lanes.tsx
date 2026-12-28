// How somebody stands in each lane where they count: one sheet of blue paper, on their page and on the own one. The lane they are best in is the
// poster, the others are pasted on beside it. On somebody's page only what they can be proud of. On the own page every lane you really play, said
// as what you can do: who stands right above you there, and how much you need to pass them.
import { useMemo } from 'react';
import './person-lanes.css';
import { cx, Tape as Label, type Side } from '../ui/kit';
import { Bake, trace } from '../ui/paint';
import { Face } from '../ui/face';
import { place, stamp } from '../ui/fighter';
import { META } from '../ui/meta';
import { DomMark, small, titleOf } from '../ui/dom';
import { painted } from '../ui/late';
import { day, entries, LANES, type Lane, type Player } from '../data/facts';
import { crowns } from '../data/laps';
import {
  missing,
  PLACED,
  placed,
  postersOf,
  rankOf,
  table,
  titleIn,
  titles,
  wonAs,
  type Rank,
  type Title,
} from '../data/doms';
import { has as count, points } from './lanes';
import {
  artFile,
  BRIGHT,
  canvas,
  Fit,
  flat,
  Leaf,
  Name,
  nth,
  list as said,
  Pasted,
  printed,
  shout,
  snapshot,
  Stack,
  tapeOf,
  tear,
  useSeen,
  useStage,
  type Look,
  type Pt,
} from './fighters-kit';

/* ------------------------------------------------------------------ what is true today */

/** Somebody right above you there, and so much more until you have passed them. */
interface Near {
  rank: Rank;
  need: number;
  title: boolean;
  champ: string;
}
interface Stand {
  lane: Lane;
  rank: Rank /** they have it */;
  mine: Title | null /** whoever has it */;
  has: Title | null /** whom they hang there as: somebody they won with in that lane */;
  champ: string;
  near: Near[];
}
/** So many above you, the last place on somebody's page that is worth a poster, and the rounds in a lane from which on it is one of yours. */
const NEAR = 3,
  PLACES = 5,
  YOURS = 5;
/** Best first: the titles, then the places, then (only for themselves) the lanes without one, whoever is closest to the title first. */
function standsOf(id: string, me: boolean): Stand[] {
  const five = titles(),
    as = postersOf(five),
    taken = new Set<string>();
  return LANES.flatMap((lane): Omit<Stand, 'champ'>[] => {
    const rank = rankOf(id, lane),
      has = titleIn(lane),
      mine = has?.player === id ? has : null;
    if (!rank || (me ? !rank.place && rank.fought < YOURS : !rank.place || rank.place > PLACES)) return [];
    const above =
      me && !mine && placed(rank)
        ? table(lane)
            .filter(
              (r) =>
                r.place && r.player !== id && missing(rank, r) > 0 && (!rank.place || r.place < rank.place),
            )
            .reverse()
            .slice(0, NEAR)
        : [];
    return [
      {
        lane,
        rank,
        mine,
        has,
        near: above.map((r) => ({
          rank: r,
          need: missing(rank, r),
          title: r.place === 1,
          champ: entries(r.player)
            .filter((e) => e.lane === lane)
            .sort((x, y) => y.round - x.round)[0]!.champ.key,
        })),
      },
    ];
  })
    .sort((a, b) => (a.rank.place ?? 99) - (b.rank.place ?? 99) || b.rank.score - a.rank.score)
    .map((s) => {
      // with a title they hang here as on the page of the five; else as the last one they won with there, and not twice as the same one
      const won = wonAs(id, s.lane),
        there = won.length
          ? won
          : entries(id)
              .filter((e) => e.lane === s.lane)
              .reverse(),
        one =
          (s.mine && as[LANES.indexOf(s.lane)]) ||
          there.find((e) => !taken.has(e.champ.key) && painted(e.champ.key)) ||
          there[0]!;
      taken.add(one.champ.key);
      return { ...s, champ: one.champ.key };
    });
}
const pageOfLane = (l: Lane) => '#lanes/' + l.toLowerCase();
const head = (s: Stand) =>
  s.mine
    ? titleOf(s.lane)
    : s.rank.place
      ? `${nth(s.rank.place)} in ${small(s.lane)}`
      : `You in ${small(s.lane)}`;
/** "Won 35 of 56 in top", "played better in 40" */
const leads = ({ lane, rank: { won, fought, better } }: Stand, me?: boolean): [string, string] => [
  `${me ? 'You won' : 'Won'} ${won} of ${fought} in ${small(lane)}`,
  `played better in ${better || 'none'}`,
];
/** Who has it there, and what you have. */
const about = ({ lane, has, rank }: Stand) => {
  const top = has && rankOf(has.player, lane)!,
    n = PLACED - rank.fought;
  return `${has ? `${has.name} is` : 'Nobody is'} the ${small(lane)} dominator${top ? ` with ${points(top.score, lane)}` : ' right now'}. ${placed(rank) ? `You have ${count(rank.score)}.` : `Your placements there: ${rank.fought} of ${PLACED}, ${n} more ${n === 1 ? 'round' : 'rounds'} and you are on the ladder.`}`;
};

/* ------------------------------------------------------------------ the paper and whoever stands on it */

const UP = 46,
  SEED = 45,
  BLUE = BRIGHT.blue,
  RED: Look = {
    side: 'red',
    stops: [
      [0, '#ffd21a'],
      [0.3, '#ffab17'],
      [0.7, '#ff6a1a'],
      [1, '#f1321f'],
    ],
    dots: [0.3, 1.5],
    ink: '#c21a12',
    fold: 0.35,
    sun: [0.7, 0.1],
  };
const edge = (W: number, o: number, s: number): Pt[] =>
  tear(
    [
      [-14, UP - 22 - o],
      [W * 0.37, UP - 14 - o],
      [W * 0.7, UP - 16 - o],
      [W + 14, UP - 4 - o],
    ],
    s,
    0.8,
  );
/** One sheet, torn along its upper edge, lying over the one before it. */
const Paper = ({ W, h, look, seed, sun }: { W: number; h: number; look: Look; seed: number; sun: Pt }) => (
  <Bake
    w={W}
    h={h + UP}
    style={{ top: -UP }}
    on={[seed, ...sun]}
    draw={(g) => {
      const end: Pt[] = [
        [W + 14, h + UP + 9],
        [-14, h + UP + 9],
      ];
      printed(g, look.side, W, h + UP, {
        shape: [...edge(W, 0, seed), ...end],
        core: [...edge(W, 8, seed + 60), ...end],
        stops: look.stops,
        sun: [sun[0], UP + sun[1]],
        n: 30,
        dots: look.dots,
        ink: look.ink,
        fold: look.fold,
        step: W < 760 ? 7 : 11,
      });
    }}
  />
);
/** Whoever stands on it, cut off where the paper is torn. A painting that ends in a straight line is torn there too, or lies under the edge. */
function Figure({
  champ,
  W,
  h,
  at,
  r,
  most,
  side,
  floor,
  seen,
  label,
}: {
  champ: string;
  W: number;
  h: number;
  at: Pt;
  r: number;
  most: number;
  side: Side;
  floor: number;
  seen: boolean;
  label: string;
}) {
  return (
    <Bake
      label={label}
      className={seen ? (side === 'red' ? 'from-right' : 'from-left') : 'ft-wait'}
      w={W}
      h={h + UP}
      need={[artFile(champ)]}
      on={[champ, side, ...at, r]}
      style={{ top: -UP }}
      draw={(g) => {
        const m = META[champ],
          q = place(champ, side, W, h, at, m ? Math.min(r, m.face[2] * most) : r, floor, -UP),
          d = g.getTransform().a,
          end = q && m!.cut?.includes('b') ? Math.min(h + UP, q.y + q.h + UP - 12) : h + UP;
        g.beginPath();
        trace(g, [
          ...edge(W, 0, SEED),
          ...tear(
            [
              [W + 20, end],
              [-20, end],
            ],
            SEED + 9,
            0.8,
          ),
        ]);
        g.clip();
        g.translate(0, UP);
        if (!q) {
          snapshot(g, champ, ...at, Math.min(250, r * 2.4), -3, 9);
          return;
        }
        const c = canvas(W * d, (h + UP) * d),
          k = c.getContext('2d')!;
        k.setTransform(d, 0, 0, d, 0, UP * d);
        stamp(k, champ, q);
        g.drawImage(flat(c, BLUE.ink!, 0.5), side === 'red' ? -11 : 11, 9 - UP, W, h + UP);
        g.drawImage(c, 0, -UP, W, h + UP);
      }}
    />
  );
}

/* ------------------------------------------------------------------ the pieces */

/** One of the others on somebody's page: a piece of paper with their picture from that lane. A title is on gold. */
function Other({ s, i, w, tall, seen }: { s: Stand; i: number; w: number; tall: boolean; seen: boolean }) {
  const face = s.mine ? (tall ? 88 : 108) : tall ? 74 : 84,
    room = w - face - (tall ? 58 : 78) - (s.mine ? 14 : 0);
  return (
    <a
      className={cx('pl-other', s.mine && 'top', seen ? 'slam' : 'ft-wait')}
      href={pageOfLane(s.lane)}
      style={{ width: w, '--d': `${0.2 + i * 0.09}s` } as never}
    >
      <Leaf
        seed={11 + i * 6}
        tone={s.mine ? 'gold' : 'paper'}
        tilt={[1, -0.8, 0.7, -1.1][i % 4]}
        style={{ width: '100%' }}
      >
        <span className="ft-photo">
          <Face champ={s.champ} size={face} />
          {s.mine && <DomMark size={tall ? 46 : 54} lane={s.lane} />}
        </span>
        <span className="pl-words">
          <Fit w={room} size={s.mine ? 54 : 46} max={118}>
            {shout(head(s))}
          </Fit>
          {s.mine && <span>{`Since ${day(s.mine.date)}.`}</span>}
          <span>{leads(s).join(', ')}.</span>
        </span>
      </Leaf>
    </a>
  );
}
/** Who stands right above you in the lane you are best in, one under the other. `slim`: little room, so that the longest name still stands in one line. */
const Next = ({ s, me, slim }: { s: Stand; me: string; slim: boolean }) => (
  <ul className={cx('pl-next', slim && 'slim')}>
    {s.near.map((n) => (
      <li key={n.rank.player}>
        <a href={tapeOf(me, n.rank.name)}>
          <span className="ft-photo">
            <Face champ={n.champ} size={slim ? 54 : 72} />
          </span>
          <span>
            <b>{n.rank.name}</b> {n.title ? 'has the title' : 'stands above you'} in {small(s.lane)}.{' '}
            {points(n.need, s.lane)} more and {n.title ? 'it is yours' : 'you pass them'}.
          </span>
          <em className="pl-plus">{count(n.rank.score)}</em>
        </a>
      </li>
    ))}
  </ul>
);
/** Whoever has the title in that lane. */
const Has = ({ s }: { s: Stand }) => (
  <p className="pl-has">
    {s.has && <DomMark size={28} />}
    <span>{about(s)}</span>
  </p>
);
/** Another lane on the own page: how you stand, the people right above you, whoever has it. */
function Mine({
  s,
  i,
  w,
  low,
  me,
  tall,
  seen,
}: {
  s: Stand;
  i: number;
  w: number /** hangs this much lower than the others of its row */;
  low: number;
  me: string;
  tall: boolean;
  seen: boolean;
}) {
  const inner = w - (tall ? 32 : 52),
    mark = s.mine ? (tall ? 54 : 62) : 0,
    cell = Math.min(tall ? 128 : 150, inner / 3),
    size = Math.min(tall ? 74 : 84, cell - 18);
  return (
    <section
      className={cx('pl-mine', seen ? 'slam' : 'ft-wait')}
      style={{ width: w, marginTop: low, '--d': `${0.06 + i * 0.08}s` } as never}
    >
      <Leaf
        seed={23 + i * 6}
        tone={s.mine ? 'gold' : 'paper'}
        tilt={tall ? 0 : [-0.6, 0.7, 0.5, -0.7][i % 4]}
        style={{ width: '100%' }}
      >
        <h3>
          {s.mine && <DomMark size={mark} lane={s.lane} />}
          <Fit w={Math.min(inner, tall ? 330 : 460) - (mark ? mark + 12 : 0)} size={tall ? 46 : 58} max={125}>
            {shout(head(s))}
          </Fit>
        </h3>
        <p>{`${s.mine ? `Since ${day(s.mine.date)}. ` : ''}${leads(s, true).join(', ')}.`}</p>
        {s.near.length > 0 && (
          <>
            <p>{`Right above you in ${small(s.lane)}:`}</p>
            <ul className="pl-tiles">
              {s.near.map((n) => (
                <li key={n.rank.player} style={{ width: cell }}>
                  <a href={tapeOf(me, n.rank.name)}>
                    <span className="ft-photo">
                      <Face champ={n.champ} size={size} />
                    </span>
                    <b>
                      <Name w={cell - 8} h={36}>
                        {n.rank.name}
                      </Name>
                    </b>
                    <i>{`${count(n.rank.score)}, ${n.need} away`}</i>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        {!s.mine && <Has s={s} />}
        <a className="pl-all" href={pageOfLane(s.lane)}>{`Everybody in ${small(s.lane)}`}</a>
      </Leaf>
    </section>
  );
}

/* ------------------------------------------------------------------ the sheet */

export function Lanes({ p, W, me }: { p: Player; W: number; me?: boolean }) {
  const all = useMemo(() => standsOf(p.id, !!me), [p.id, me]);
  if (!all.length) return null;
  return (
    <>
      <Best p={p} W={W} me={me} s={all[0]!} rest={me ? [] : all.slice(1)} over={me && all.length > 1} />
      {me && all.length > 1 && <Rest W={W} me={p.name} list={all.slice(1)} />}
    </>
  );
}
/** The lane they are best in, large. `rest`: the others beside it, on somebody's page. `over`: the next sheet lies over its lower edge. */
function Best({
  p,
  W,
  me,
  s,
  rest,
  over,
}: {
  p: Player;
  W: number;
  me?: boolean;
  s: Stand;
  rest: Stand[];
  over?: boolean;
}) {
  const [ref, { h }] = useStage<HTMLElement>(),
    [top, seen] = useSeen<HTMLDivElement>(),
    tall = W < 760,
    talk = !!me && (s.near.length > 0 || !s.mine),
    more = talk || rest.length > 0,
    side = !tall && W >= 1000 && more;
  // the sign or the place beside the face, the strips under it
  const M = side ? W * 0.6 : W,
    S = tall ? 446 : Math.max(560, Math.min(740, W * 0.44)),
    hh = tall ? 62 : S * 0.185,
    hy = tall ? 214 : S * 0.5,
    sh = tall ? 38 : Math.max(42, S * 0.075),
    at: Pt = tall ? [W * 0.62, 122] : [M * (side ? 0.6 : 0.66), S * 0.3],
    r = tall ? 56 : S * 0.15,
    wide = tall ? W * 0.97 : side ? M * 0.97 : W * 0.6,
    sign = tall ? 112 : S * 0.35;
  const won = crowns(p.id)
      .map((l) => String(l.no))
      .reverse(),
    strips = [
      ...(s.mine ? [`Since ${day(s.mine.date)}`] : []),
      ...(tall ? leads(s, me) : [leads(s, me).join(', ')]),
      ...(won.length ? [`MVP of Fearless ${said(won)}`] : []),
    ],
    line = (i: number) => hy + hh + (tall ? 8 : S * 0.018) + i * (sh + (tall ? 6 : 7)),
    col = side ? W * 0.345 : tall ? W - 28 : Math.min(W * 0.92, 620),
    show = seen ? 'slam' : 'ft-wait';
  const beside = talk ? (
    <div className={cx('pl-panel', show)} style={{ width: col, '--d': '.2s' } as never}>
      <Leaf seed={15} tilt={tall ? 0 : 0.7} style={{ width: '100%' }}>
        {s.near.length > 0 && (
          <>
            <Stack w={col - (tall ? 32 : 52)} lines={[['RIGHT ABOVE YOU', tall ? 60 : 78]]} />
            <Next s={s} me={p.name} slim={col < 420} />
          </>
        )}
        {!s.mine && <Has s={s} />}
      </Leaf>
    </div>
  ) : (
    rest.map((x, i) => (
      <Other
        key={x.lane}
        s={x}
        i={i}
        w={col * (tall || x.mine ? 1 : i % 2 ? 0.9 : 0.96)}
        tall={tall}
        seen={seen}
      />
    ))
  );
  return (
    <section ref={ref} className="pl">
      {h > 0 && (
        <>
          <Paper W={W} h={h} look={BLUE} seed={SEED} sun={at} />
          <Figure
            champ={s.champ}
            W={W}
            h={h}
            at={at}
            r={r}
            most={(tall ? 0.7 : S / 778) * 1.04}
            side={side ? 'blue' : 'red'}
            floor={hy + hh * 0.7}
            seen={seen}
            label={`${p.name} in ${small(s.lane)}`}
          />
        </>
      )}
      <div ref={top}>
        <div
          className="pl-stage"
          style={{
            height: tall
              ? line(strips.length) + (more ? 76 : over ? 112 : 96)
              : Math.max(S, line(strips.length) + 62 + (over ? 58 : 14)),
          }}
        >
          <Label tone="ink" tilt={-1} className="pl-tag">
            {me ? 'You, lane by lane' : 'Lane by lane'}
          </Label>
          {s.mine ? (
            <DomMark
              className={show}
              size={sign}
              lane={s.lane}
              style={{ left: tall ? 12 : 30, top: tall ? 60 : S * 0.115, rotate: '-7deg' }}
            />
          ) : (
            s.rank.place && (
              <div
                className={cx('ft-place', show)}
                style={{ left: tall ? 16 : 34, top: tall ? 66 : S * 0.135 }}
                aria-hidden="true"
              >
                <Fit w={tall ? 88 : sign * 0.9} size={(tall ? 100 : S * 0.3) / 0.74} max={105}>
                  {String(s.rank.place)}
                </Fit>
              </div>
            )
          )}
          <h2 className={cx('pl-strip', show)} style={{ '--d': '.1s' } as never}>
            <Pasted
              x={-22}
              y={hy}
              w={wide + 22}
              hug
              h={hh}
              tone={s.mine ? 'gold' : 'paper'}
              seed={17}
              tilt={-1.1}
              fill={0.7}
            >
              {shout(head(s))}
            </Pasted>
          </h2>
          {strips.map((t, i) => {
            const last = i === strips.length - 1;
            return (
              <div key={t} className={cx('pl-strip', show)} style={{ '--d': `${0.18 + i * 0.07}s` } as never}>
                <Pasted
                  x={-14}
                  y={line(i)}
                  w={wide * (last ? 0.98 : 0.72)}
                  hug
                  h={sh}
                  tone={last && s.mine ? 'paper' : 'ink'}
                  seed={27 + i * 6}
                  tilt={i ? 0.4 : -0.6}
                  fill={0.6}
                >
                  {shout(t)}
                </Pasted>
              </div>
            );
          })}
          <a
            className="btn gold pl-go"
            href={pageOfLane(s.lane)}
            style={{ top: line(strips.length) + (tall ? 8 : 10) }}
          >{`Everybody in ${small(s.lane)}`}</a>
          {side && (
            <div className="pl-side" style={{ left: W * 0.625, width: col }}>
              {beside}
            </div>
          )}
        </div>
        {!side && more && <div className="pl-under">{beside}</div>}
      </div>
    </section>
  );
}
/** The other lanes on the own page, on a sheet of their own. */
function Rest({ W, me, list }: { W: number; me: string; list: Stand[] }) {
  const [ref, { h }] = useStage<HTMLElement>(),
    [row, seen] = useSeen<HTMLDivElement>('-6% 0px'),
    tall = W < 760,
    n = list.length,
    room = W * 0.92,
    one = !tall && n > 1 && room / n >= 420; // `one`: all of them in one row
  const wide = (i: number) =>
    tall
      ? W - 28
      : W < 940
        ? Math.min(room, 620)
        : one
          ? Math.min(680, room / n - 24) * (i % 2 ? 0.95 : 1)
          : n === 1
            ? Math.min(room * 0.6, 680)
            : room * (i === n - 1 && n % 2 ? 0.6 : [0.53, 0.45, 0.45, 0.53][i % 4]!);
  return (
    <section ref={ref} className="pl">
      {h > 0 && <Paper W={W} h={h} look={RED} seed={SEED + 20} sun={[W * 0.7, h * 0.1]} />}
      <div ref={row} className="pl-rest">
        {list.map((s, i) => (
          <Mine
            key={s.lane}
            s={s}
            i={i}
            w={wide(i)}
            low={one && n > 2 ? [0, 30, 8, 38][i % 4]! : 0}
            me={me}
            tall={tall}
            seen={seen}
          />
        ))}
      </div>
    </section>
  );
}
