// The dominators: who is the best of each lane. Five posters pasted over each other, one of them pulled out. Under it: against whom that one won,
// who is next, who had it before, and the whole rule. Everything comes from data/doms.ts, nothing is counted here.
// The posters are painted once. Pulling one out only moves them: a sheet, its figure and nothing else.
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { asset, cx, torn } from '../ui/kit';
import { Bake, dots, folds, paper, specks, trace, type G } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { DomMark, small, titleOf } from '../ui/dom';
import { Face } from '../ui/face';
import { askWho } from '../ui/who';
import { useKept } from '../ui/kept';
import { day, entries, LANES, type Entry, type Lane } from '../data/facts';
import {
  EVEN,
  foes,
  lanesOf,
  nextIn,
  PLACED,
  placed,
  postersOf,
  prize,
  rankOf,
  stake,
  story,
  table,
  titleIn,
  titles,
  type Rank,
  type Sum,
  type Title,
} from '../data/doms';
import { useLaps } from '../data/laps';
import { bust, Cut, photo, sun, useReady } from './tonight-press';
import { WALL } from './tonight-tex';
import {
  askFirst,
  Fit,
  Leaf,
  meNow,
  Name,
  pageOf,
  Pasted,
  shout,
  tapeOf,
  useStage,
  type Pt,
} from './fighters-kit';
import './lanes.css';

export const laneOf = (x?: string): Lane | null =>
  LANES.find((l) => l.toLowerCase() === x?.toLowerCase()) ?? null;
export const placeOf = (l: Lane) => '#lanes/' + l.toLowerCase(),
  FEARLESS = '#lanes/fearless';
/** Nobody asked for one: a lane you have, else the one you stand in most, else the one that changed hands last. */
const first = (): Lane => {
  const me = meNow(),
    own = me && lanesOf(me.id)[0];
  if (own) return own;
  if (me) {
    const n = LANES.map((l) => entries(me.id).filter((e) => e.lane === l).length),
      most = Math.max(...n);
    if (most) return LANES[n.indexOf(most)]!;
  }
  return (
    titles()
      .filter((t): t is Title => !!t)
      .sort((a, b) => b.round - a.round)[0]?.lane ?? 'Mid'
  );
};
export const isMe = (id: string) => meNow()?.id === id;
/** "Won 34 of 54, played better in 40": what every number here is made of. `you`: said to whoever it is about. */
export const went = (s: Sum, you?: boolean): string =>
  `${you ? 'You won' : 'Won'} ${s.won} of ${s.fought}, played better in\u00a0${s.better || 'none'}`;
/** What a round moved, or what somebody brought: with its sign. */
export const plus = (n: number) => (n < 0 ? `−${-n}` : n ? `+${n}` : '0');
/** What somebody has. */
export const has = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
/** "40 mid points". Always with the lane in front: the rating on the Board is one number for all lanes and something else, so nothing here is ever called just "points". */
export const points = (n: number, lane: Lane, sign?: boolean) =>
  `${sign ? plus(n) : has(n)}\u00a0${unit(n, lane)}`;
export const unit = (n: number, lane: Lane) =>
  `${small(lane)}\u00a0${Math.abs(n) === 1 ? 'point' : 'points'}`;
/** The one opposite: "the other jungler" */
const OTHER: Record<Lane, string> = {
  Top: 'top',
  Jungle: 'jungler',
  Mid: 'mid',
  ADC: 'ADC',
  Support: 'support',
};

/* ------------------------------------------------------------------ five sheets */

/** Where everything is. Wide: they lie side by side, on a phone one under the other. `c`: what one sees of a closed one, `o`: of the open one. */
interface Plan {
  tall: boolean;
  c: number;
  o: number;
  W: number;
  H: number;
  at: Pt;
  r: number;
  shut: Pt;
  strip: number;
}
const OVER = 34,
  EDGE = 26,
  INNER = { x: 14, y: 11 };
function plan(w: number, h: number): Plan {
  if (w < 1000 || h > w) {
    const c = Math.round(Math.min(104, Math.max(66, h * 0.118))),
      o = h - c * 4,
      r = Math.min(w * 0.125, o * 0.145, 84),
      at: Pt = [w * 0.755, Math.max(r * 1.75, o * 0.29)];
    return {
      tall: true,
      c,
      o,
      W: w,
      H: o + OVER,
      at,
      r,
      shut: [0, c * 0.56 - at[1]],
      strip: Math.min(78, o * 0.19),
    };
  }
  const c = Math.round(Math.min(250, Math.max(118, w * 0.132))),
    o = w - c * 4,
    r = Math.min(h * 0.14, c * 0.42, o * 0.125),
    at: Pt = [o * 0.67, h * 0.335];
  return {
    tall: false,
    c,
    o,
    W: o + OVER,
    H: h,
    at,
    r,
    shut: [c * 0.53 - at[0], 0],
    strip: Math.min(140, h * 0.185),
  };
}
/** The torn sides of a sheet: only the ones that lie over something. `k`: 0 the white fibre, 1 where the print begins. */
const side = (p: Plan, seed: number, k: 0 | 1): Pt[] =>
  (p.tall
    ? torn(EDGE - 24, EDGE + (k ? 14 : 4), EDGE + p.W + 24, EDGE + (k ? 14 : 4), seed + k * 31, 0.34)
    : torn(
        EDGE + (k ? 18 : 6),
        EDGE + p.H - (k ? 14 : 5),
        EDGE + (k ? 18 : 6),
        EDGE - 40,
        seed + k * 31,
        0.34,
      )) as Pt[];
const low = (p: Plan, seed: number, k: 0 | 1): Pt[] =>
  torn(
    EDGE + p.W + 24,
    EDGE + p.H - (k ? 14 : 5),
    p.tall ? EDGE - 24 : EDGE + (k ? 18 : 6),
    EDGE + p.H - (k ? 14 : 5),
    seed + 9 + k * 31,
    0.4,
  ) as Pt[];
const shape = (p: Plan, seed: number, k: 0 | 1): Pt[] =>
  p.tall
    ? [...side(p, seed, k), ...low(p, seed, k)]
    : [...side(p, seed, k), [EDGE + p.W + 24, EDGE - 40], ...low(p, seed, k)];
/** Black with a little gold for a closed one, gold for the one that is open. */
function ground(g: G, p: Plan, seed: number, gold: boolean) {
  const d = g.getTransform().a || 1,
    w = p.W + EDGE * 2,
    h = p.H + EDGE * 2,
    x = EDGE + p.at[0] + (gold ? 0 : p.shut[0]),
    y = EDGE + p.at[1] + (gold ? 0 : p.shut[1]);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 15 * d;
  if (p.tall) g.shadowOffsetY = -3 * d;
  else g.shadowOffsetX = -4 * d;
  g.fillStyle = '#fffdf6';
  g.beginPath();
  trace(g, shape(p, seed, 0));
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, shape(p, seed, 1));
  g.clip();
  const l = g.createLinearGradient(0, 0, 0, h);
  (gold
    ? [
        [0, '#ffdc52'],
        [0.45, '#ffc629'],
        [1, '#ff9a1a'],
      ]
    : [
        [0, '#2b2022'],
        [1, '#0d0b0c'],
      ]
  ).forEach(([a, c]) => l.addColorStop(a as number, c as string));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  sun(
    g,
    x,
    y,
    Math.hypot(w, h),
    gold ? 24 : 18,
    gold ? 'rgba(255,250,214,.5)' : 'rgba(255,198,41,.15)',
    0.09 + (seed % 5) * 0.05,
  );
  dots(
    g,
    0,
    0,
    w,
    h,
    Math.max(7, Math.min(w, h) / 56),
    gold ? '#f0560f' : '#6b4706',
    gold ? 0.5 : 0.42,
    gold ? 1.35 : 1.3,
  );
  paper(g, w, h, gold ? 0.75 : 0.35);
  specks(g, w, h, gold ? 0.3 : 0.14);
  folds(g, w, h, gold ? 0.4 : 0.3);
  g.restore();
}

interface SheetProps {
  lane: Lane;
  i: number;
  p: Plan;
  t: Title | null;
  e: Entry | null;
  on: boolean;
  gold: boolean;
  head: number;
  pull: (l: Lane) => void;
}
const Sheet = memo(function Sheet({ lane, i, p, t, e, on, gold, head, pull }: SheetProps) {
  const { tall, c, o, W, H, at, r, shut, strip } = p,
    seed = 40 + i * 13,
    champ = e?.champ.key ?? null,
    here = useReady(champ ? [cutFile(champ)] : []),
    rank = t && rankOf(t.player, lane),
    me = meNow(),
    mine = !!t && isMe(t.player);
  const crop = champ && photo(champ) ? bust(at, r, seed, 1.9, 2) : undefined,
    box = { left: -EDGE, top: -EDGE },
    w = W + EDGE * 2,
    h = H + EDGE * 2,
    name = t?.name ?? 'Nobody yet';
  const said = rank ? shout(went(rank, mine)) : 'WIN AND PLAY BETTER HERE',
    from = t && `Since ${day(t.date)}`;
  const pad = tall ? 16 : Math.max(24, o * 0.04),
    wide = (tall ? W : o) - pad * 2,
    top = tall ? 18 : head + 12,
    tag = tall ? 34 : Math.min(64, H * 0.088),
    badge = tall ? 82 : Math.min(150, H * 0.215),
    sign = Math.min(60, c * 0.76),
    bar = tall ? 34 : Math.min(58, H * 0.082),
    go = tall ? 46 : 52,
    y3 = (tall ? o : H) - go - (tall ? 9 : 22),
    y2 = y3 - bar - (tall ? 9 : 13),
    y1 = y2 - strip + (tall ? 5 : 8),
    /* the number and what it counts under it: on a small phone both have to end above the name */ big = tall
      ? Math.max(48, Math.min(104, o * 0.27, y1 - top - tag - 54))
      : Math.min(210, H * 0.27);
  return (
    <section
      className={cx('ln-sheet', on && 'on')}
      aria-label={titleOf(lane)}
      style={{ width: W, height: H, zIndex: i + 1, '--i': i } as CSSProperties}
    >
      <Bake w={w} h={h} on={[p, seed]} style={box} draw={(g) => ground(g, p, seed, false)} />
      {gold && (
        <Bake
          className="ln-gold"
          w={w}
          h={h}
          on={[p, seed]}
          style={box}
          draw={(g) => ground(g, p, seed, true)}
        />
      )}
      <div className="ln-clip" style={tall ? { top: INNER.y, bottom: 14 } : { left: INNER.x, bottom: 14 }}>
        <div
          className="ln-man"
          style={{
            left: tall ? 0 : -INNER.x,
            top: tall ? -INNER.y : 0,
            translate: on ? '0px 0px' : `${shut[0]}px ${shut[1]}px`,
          }}
        >
          {champ && here && (
            <Cut
              className="ln-in"
              champ={champ}
              side="red"
              w={W}
              h={H}
              at={at}
              r={r}
              air={0}
              crop={crop}
              label={e ? `${name} as ${e.champ.name}` : undefined}
            />
          )}
        </div>
      </div>
      {/* the torn edge lies over the figure, so that they end where the paper ends */}
      <Bake
        w={tall ? w : EDGE + 40}
        h={tall ? EDGE + 40 : h}
        on={[p, seed]}
        style={box}
        draw={(g) => {
          g.beginPath();
          trace(g, shape(p, seed, 0));
          g.clip();
          g.fillStyle = '#fffdf6';
          g.beginPath();
          trace(g, [...side(p, seed, 0), ...side(p, seed, 1).reverse()]);
          g.fill();
        }}
      />
      <div
        className="ln-shut"
        aria-hidden={on || undefined}
        style={tall ? { width: W, height: c } : { width: c, height: H }}
      >
        {tall ? (
          <>
            <Pasted
              x={46}
              y={c / 2 - 19}
              w={at[0] - r - 70}
              h={46}
              seed={seed + 3}
              node={
                <span className="ln-name" style={{ width: at[0] - r - 116, marginLeft: 26 }}>
                  <Name w={at[0] - r - 116} h={42} poster>
                    {name}
                  </Name>
                </span>
              }
            />
            {rank && (
              <span className="tape gold ln-plus" style={{ right: 0, top: c / 2 - 10 }}>
                {has(rank.score)}
              </span>
            )}
            <DomMark
              size={sign}
              lane={lane}
              style={{ position: 'absolute', left: 9, top: c / 2 - sign / 2 + 4 }}
            />
          </>
        ) : (
          <>
            <Pasted
              className="ln-word"
              x={20}
              y={head + 12}
              w={c - 26}
              h={Math.min(64, c * 0.27)}
              tone="ink"
              seed={seed + 2}
              tilt={0.8}
              fill={0.6}
            >
              {shout(lane)}
            </Pasted>
            <Pasted
              x={20}
              y={H - strip * 0.78 - 26}
              w={c + 16}
              h={strip * 0.78}
              seed={seed + 3}
              tilt={-1.2}
              node={
                <span className="ln-name" style={{ width: c - 38, marginRight: 34 }}>
                  <Name w={c - 38} h={strip * 0.7} poster>
                    {name}
                  </Name>
                </span>
              }
            />
            {rank && (
              <Pasted
                x={20}
                y={H - strip * 0.78 - 26 - 45}
                w={74}
                h={38}
                tone="gold"
                seed={seed + 5}
                tilt={1.4}
                fill={0.62}
              >
                {has(rank.score)}
              </Pasted>
            )}
          </>
        )}
      </div>
      <div className="ln-open" aria-hidden={!on || undefined} style={{ width: tall ? W : o }}>
        {rank && (
          <div className="ln-big" style={{ left: pad, top: top + tag + (tall ? 14 : 24) }}>
            <Fit w={tall ? at[0] - r - 40 : o * 0.4} size={big / 0.74} min={62} max={96}>
              {has(rank.score)}
            </Fit>
            <small>{unit(rank.score, lane)}</small>
          </div>
        )}
        <Pasted
          className="ln-word"
          x={tall ? -6 : 14}
          y={top}
          w={tall ? W * 0.62 : wide * 0.66}
          h={tag}
          tone="ink"
          seed={seed + 4}
          fill={0.6}
          tilt={-0.5}
          hug
        >
          {shout(titleOf(lane))}
        </Pasted>
        <Pasted
          x={tall ? -6 : 14}
          y={y1}
          w={(tall ? W : o) + (tall ? 16 : -4)}
          h={strip}
          seed={seed + 6}
          tilt={-0.7}
          node={
            <Fit
              w={wide - badge * (tall ? 1 : 1.1)}
              size={(strip * 0.68) / 0.74}
              style={{ marginRight: 'auto' }}
            >
              {shout(name)}
            </Fit>
          }
        />
        <Pasted
          x={tall ? -6 : 14}
          y={y2}
          w={wide * (tall ? 1.02 : 0.96) + pad}
          h={bar}
          tone="ink"
          seed={seed + 8}
          fill={0.56}
          hug
        >
          {said}
        </Pasted>
        {!tall && from && (
          <Pasted x={14} y={y3 + 2} w={o - 420} h={bar * 0.82} seed={seed + 11} fill={0.54} hug>
            {shout(from)}
          </Pasted>
        )}
        <DomMark
          size={badge}
          lane={lane}
          rim
          style={{
            position: 'absolute',
            left: (tall ? W : o) - badge - (tall ? 7 : 20),
            top: y1 + strip - badge * 1.09,
            rotate: '9deg',
          }}
        />
        {t && (
          <div className="ln-go" style={{ left: tall ? pad : undefined, right: tall ? pad : 24, top: y3 }}>
            {!on ? null : (
              <>
                <a className="btn" href={mine ? '#you' : pageOf(t.name)}>
                  {mine ? 'Your page' : 'Their page'}
                </a>
                {me && !mine && (
                  <a className="btn" href={tapeOf(me.name, t.name)}>
                    You against them
                  </a>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        className="ln-press"
        data-lane={lane}
        aria-expanded={on}
        aria-label={`${titleOf(lane)}: ${name}`}
        style={
          on
            ? {
                left: tall ? 0 : 14,
                top: top - 6,
                width: tall ? W * 0.62 : wide * 0.66,
                height: Math.max(44, tag + 12),
              }
            : tall
              ? { left: 0, top: 6, width: W, height: c }
              : { left: 6, top: head, width: c, height: H - head }
        }
        onClick={() => pull(lane)}
      />
    </section>
  );
});

/* ------------------------------------------------------------------ under it, on the wall */

const lastAs = (who: string, lane: Lane): string | null =>
  entries(who)
    .filter((e) => e.lane === lane)
    .sort((a, b) => b.round - a.round)[0]?.champ.key ?? null;
const Bill = ({
  head,
  seed,
  className,
  children,
  tone,
}: {
  head: string;
  seed: number;
  className?: string;
  children: ReactNode;
  tone?: 'ink' | 'gold';
}) => (
  <Leaf seed={seed} tone={tone} className={cx('ln-bill', className)}>
    <h2>{head}</h2>
    {children}
  </Leaf>
);

/** The whole count, and against whom: the numbers of the list together are the one above it. */
function Why({ t, r }: { t: Title; r: Rank }) {
  const you = isMe(t.player),
    l = small(t.lane);
  return (
    <Bill className="ln-why" seed={51} head={`${you ? 'YOU' : shout(t.name)} IN ${shout(l)}`}>
      <p className="ln-sum">
        <span>
          <b>{plus(r.took)}</b> from {r.up} won and better
        </span>{' '}
        <span>
          <b>{r.gave ? plus(-r.gave) : '0'}</b> from {r.down} lost and worse
        </span>{' '}
        <span>
          <i>=</i> <b className="is">{has(r.score)}</b>
        </span>
      </p>
      <p>
        {r.fought} {r.fought === 1 ? 'round' : 'rounds'} in {l}, {you && 'you '}won {r.won}, played better
        than the other {OTHER[t.lane]} in {r.better}.
      </p>
      <div className="ln-group">
        <h3>{shout(l[0]!) + l.slice(1)} points from</h3>
        <ul>
          {foes(t.player, t.lane).map((f) => (
            <li key={f.player}>
              <a className={cx(isMe(f.player) && 'me')} href={tapeOf(t.name, f.name)}>
                <Face champ={f.list[f.list.length - 1]!.theirs.champ.key} size={44} />
                <span>{isMe(f.player) ? 'You' : f.name}</span>
                <b>{plus(f.score)}</b>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Bill>
  );
}

/** What somebody can do about it who is looking. Only they themselves ever read their own numbers here. */
function mine(lane: Lane): { head: string; text: string[] } | null {
  const me = meNow();
  if (!me) return null;
  const l = small(lane),
    r = rankOf(me.id, lane),
    t = titleIn(lane),
    text: string[] = [];
  if (t?.player === me.id) {
    const n = nextIn(lane);
    return {
      head: 'You have it',
      text: [
        n ? `${n.name} is next with ${n.score}. You have ${r!.score}.` : `Nobody else is above zero in ${l}.`,
      ],
    };
  }
  if (!r)
    return {
      head: `You were never in ${l}`,
      text: [`Your first ${PLACED} rounds there are your placements. After that you are on the ladder.`],
    };
  text.push(`${went(r, true)}: ${points(r.score, lane)}.`);
  if (!placed(r)) {
    const n = PLACED - r.fought;
    return {
      head: `Placements: ${r.fought} of ${PLACED}`,
      text: [...text, `${n} more ${n === 1 ? 'round' : 'rounds'} in ${l} and you are on the ladder.`],
    };
  }
  if (t) {
    const top = rankOf(t.player, lane)!;
    text.push(
      stake(lane, me.id, t.player).a === me.id
        ? `Win against ${t.name} in ${l}, play better than them, and it is yours.`
        : `${t.name} has ${top.score}. Win and play better against them, and you take ${prize(r.score, top.score)} from them.`,
    );
  } else text.push(`${points(1 - r.score, lane)} more and it is yours.`);
  return { head: r.place ? `You are number ${r.place}` : 'You', text };
}
function Next({ lane }: { lane: Lane }) {
  const rows = table(lane)
      .filter((r) => r.place && r.place > 1)
      .slice(0, 5),
    y = mine(lane),
    l = small(lane),
    soon = table(lane)
      .filter((r) => !placed(r) && r.fought >= PLACED / 2 && !isMe(r.player))
      .slice(0, 3);
  return (
    <Bill className="ln-next" seed={63} head="NEXT IN LINE">
      {rows.length ? (
        <ol>
          {rows.map((r) => {
            const c = lastAs(r.player, lane);
            return (
              <li key={r.player}>
                <a className={cx(isMe(r.player) && 'me')} href={pageOf(r.name)}>
                  <i>{r.place}</i>
                  {c && <Face champ={c} size={44} />}
                  <span>
                    <b>{isMe(r.player) ? 'You' : r.name}</b>
                    {went(r)}
                  </span>
                  <em>{has(r.score)}</em>
                </a>
              </li>
            );
          })}
        </ol>
      ) : (
        <p>Nobody else is above zero in {l}.</p>
      )}
      {soon.length > 0 && (
        <p className="ln-soon">
          Still in their placements: {soon.map((r) => `${r.name} ${r.fought} of ${PLACED}`).join(', ')}.
        </p>
      )}
      {y ? (
        <div className="ln-you">
          <h3>{y.head}</h3>
          {y.text.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      ) : (
        askFirst() && (
          <div className="ln-you">
            <h3>And you?</h3>
            <p>Press your name and see where you stand in {l}.</p>
            <button type="button" className="btn" onClick={(e) => askWho(e.currentTarget)}>
              Press your name
            </button>
          </div>
        )
      )}
    </Bill>
  );
}
const FEW = 5;
function Before({ lane }: { lane: Lane }) {
  const [all, open] = useKept('lanes.before', false),
    s = [...story(lane)].reverse(),
    shown = all ? s : s.slice(0, FEW);
  if (!s.length) return null;
  const how = (t: Title, i: number): string => {
    const was = s[i + 1];
    return t.how === 'beat'
      ? t.there
        ? `passed ${isMe(t.from!) ? 'you' : t.fromName}`
        : `moved up, ${isMe(t.from!) ? 'you' : t.fromName} lost a round there`
      : !was
        ? `${isMe(t.player) ? 'were' : 'was'} the first`
        : was.player === t.player
          ? 'got it back'
          : 'took it, nobody had it then';
  };
  return (
    <Bill className="ln-before" seed={77} head="WHO HAD IT">
      <ol>
        {shown.map((t, i) => (
          <li key={t.round}>
            <time dateTime={t.date}>{day(t.date, 'short')}</time>
            <span>
              <b>{isMe(t.player) ? 'You' : t.name}</b>
              {how(t, i)}
            </span>
          </li>
        ))}
      </ol>
      {!all && s.length > FEW + 1 && (
        <button type="button" className="btn" onClick={() => open(true)}>
          Show all {s.length}
        </button>
      )}
    </Bill>
  );
}
/** What one round is worth. The same three lines for the dominators and for a fearless round. */
export const COUNT = (
  <>
    <li>
      <b>+{EVEN}</b>
      <span>
        when your team wins and you play better than the one opposite you. You take them from that player:
        more if they stand above you, fewer if below
      </span>
    </li>
    <li>
      <b>−{EVEN}</b>
      <span>when your team loses and they play better. Then they take them from you</span>
    </li>
    <li>
      <b>0</b>
      <span>for anything else</span>
    </li>
  </>
);
export const SCORE =
  'Who played better is the site’s own score, the one that picks the MVP: kills and assists per death, damage, gold, minions, vision, damage blocked and, for junglers, objectives.';
const Rule = () => (
  <Bill className="ln-rule" seed={89} tone="ink" head="HOW IT COUNTS">
    <p>Every lane has its own ladder, and everybody starts at 0.</p>
    <ul>{COUNT}</ul>
    <p>
      Your first {PLACED} rounds in a lane are your placements. After that you are on the ladder, and whoever
      is on top has the title. To take it you have to pass them, the same number is not enough.
    </p>
    <p>
      Against the same people {PLACED} wins out of {PLACED} end up above 30 out of 50. 5 out of 5 is still too
      early.
    </p>
    <p>{SCORE}</p>
    <h3>This is not your rating</h3>
    <p>
      The rating on the Board is one number for all lanes. It moves with your whole team and it makes the
      teams. Lane points are only between you and the one opposite you, and they change nothing there.
    </p>
  </Bill>
);

/* ------------------------------------------------------------------ the page */

/** The head of both pages, and the way between them: the best of all time here, the fearless rounds there. */
export function Head({
  w,
  at,
  title,
  say,
}: {
  w: number;
  at: 'all' | 'fearless';
  title: string;
  say: string;
}) {
  const { now } = useLaps(),
    slim = w < 1000;
  return (
    <>
      <header className="ln-head">
        {w > 0 && (
          <Pasted
            x={-10}
            y={-16}
            w={w + 20}
            h={slim ? 66 : 108}
            seed={21}
            node={
              <div className="ln-title">
                <Fit as="h1" w={slim ? w - 32 : Math.min(980, w * 0.45)} size={slim ? 46 : 82} max={132}>
                  {title}
                </Fit>
                <p>{say}</p>
              </div>
            }
          />
        )}
      </header>
      <nav className="ln-switch" aria-label="Dominators">
        <a href="#lanes" aria-current={at === 'all' ? 'page' : undefined}>
          All time
        </a>
        <a href={FEARLESS} aria-current={at === 'fearless' ? 'page' : undefined}>
          Fearless {now.no}
        </a>
      </nav>
    </>
  );
}

export function Lanes({ at }: { at?: string }) {
  const [ref, { w, h }] = useStage<HTMLDivElement>(),
    [open, set] = useState<Lane>(() => laneOf(at) ?? first()),
    five = useMemo(titles, []),
    men = useMemo(() => postersOf(five), [five]),
    p = useMemo(() => (w > 0 && h > 0 ? plan(w, h) : null), [w, h]);
  // the open one hangs first and the others follow one by one, so that a slow phone is never busy for seconds in one go. After a new start in place all five are there at once
  const [up, grow] = useKept('lanes.up', 1),
    [order] = useState(() =>
      [...LANES].sort(
        (a, b) =>
          Math.abs(LANES.indexOf(a) - LANES.indexOf(open)) - Math.abs(LANES.indexOf(b) - LANES.indexOf(open)),
      ),
    );
  useEffect(() => {
    if (!p || up >= LANES.length) return;
    const id = setTimeout(() => grow(up + 1), 30);
    return () => clearTimeout(id);
  }, [p, up]);
  const [gold, more] = useState<Lane[]>([open]),
    wall = useMemo(() => `url(${asset(WALL)})`, []),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const l = laneOf(at);
    if (l) set(l);
  }, [at]);
  // the gold of the other four is painted one after the other while nothing moves, so that each opens at once
  useEffect(() => {
    if (!p || up < LANES.length) return;
    const rest = LANES.filter((l) => !gold.includes(l));
    if (!rest.length) return;
    const id = setTimeout(() => more((x) => [...x, rest[0]!]), gold.length === 1 ? 900 : 160);
    return () => clearTimeout(id);
  }, [gold, p, up]);
  const [pull] = useState(() => (l: Lane) => {
    set(l);
    more((x) => (x.includes(l) ? x : [...x, l]));
    history.replaceState(history.state, '', placeOf(l));
  });
  const keys = (e: KeyboardEvent) => {
    const by =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!by || !(e.target as Element).closest('.ln-press')) return;
    const l = LANES[LANES.indexOf(open) + by];
    if (!l) return;
    e.preventDefault();
    pull(l);
    root.current?.querySelector<HTMLElement>(`[data-lane="${l}"]`)?.focus({ preventScroll: true });
  };
  const n = LANES.indexOf(open),
    head = p ? (p.tall ? 0 : 22) : 0,
    t = five[n]!,
    r = t && rankOf(t.player, t.lane);
  return (
    <div ref={root} className="ln" style={{ backgroundImage: wall }}>
      <Head
        w={w}
        at="all"
        title="THE DOMINATORS"
        say="The best of each lane: win the round and play better than the one opposite you."
      />
      <div ref={ref} className="ln-stage" onKeyDown={keys}>
        {p &&
          LANES.map((l, i) => {
            const x = i <= n ? i * p.c : i * p.c + p.o - p.c;
            return (
              <div
                key={l}
                className="ln-slot"
                style={
                  {
                    zIndex: i + 1,
                    translate: p.tall ? `0px ${x}px` : `${x}px 0px`,
                    '--i': i,
                  } as CSSProperties
                }
              >
                {(i === n || order.indexOf(l) < up) && (
                  <Sheet
                    lane={l}
                    i={i}
                    p={p}
                    t={five[i]!}
                    e={men[i]!}
                    on={i === n}
                    gold={gold.includes(l)}
                    head={head}
                    pull={pull}
                  />
                )}
              </div>
            );
          })}
      </div>
      {p?.tall && (
        <Bake
          className="ln-tear"
          w={w}
          h={34}
          on={[w]}
          draw={(g, W) => {
            g.shadowColor = 'rgba(0,0,0,.5)';
            g.shadowBlur = 8 * (g.getTransform().a || 1);
            g.fillStyle = '#fffdf6';
            g.beginPath();
            trace(g, [...torn(-10, 13, W + 10, 13, 5, 0.34), ...torn(W + 10, 24, -10, 24, 6, 0.34)] as Pt[]);
            g.fill();
          }}
        />
      )}
      <div key={open} className="ln-more" style={{ backgroundImage: p?.tall ? wall : undefined }}>
        <div className="ln-col">
          {t && r && <Why t={t} r={r} />}
          <Rule />
        </div>
        <div className="ln-col">
          <Next lane={open} />
          <Before lane={open} />
        </div>
      </div>
    </div>
  );
}
