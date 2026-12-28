// The fight card of a round, the way it hangs outside: your fight on top, the four other lanes under it. A draw fills it lane by lane.
// Nobody drew the teams? Then they are how everybody sits in the League lobby, and the lanes are the roles picked there. What nobody picked is
// our guess, and two presses put a wrong one right.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LANES, LIVE, type Lane } from '../data/facts';
import { own, usePool, type Own } from '../data/pool';
import { HOLDER, lanePair, LOOSE, ME, PICKED, RIVAL, seats, type Seat } from '../night';
import { sayLanes } from '../live';
import { sound } from '../sound/sound';
import { cx, Line, torn, type Side } from '../ui/kit';
import { Bake, trace } from '../ui/paint';
import { FaceOff } from '../ui/faceoff';
import { Face } from '../ui/face';
import { Hanging } from './hanging';
import { shout, viewOf, Wall, type Size } from './bits';
import { Fit, FLOOR, Floor, painted, Paper, Photo, Plate, useDraw, vars } from './pieces';
import { useKept } from '../ui/kept';
import {
  about,
  cap as big,
  IN,
  isMe,
  justSaid,
  KNOWN,
  LANED,
  laneIn,
  laneOf,
  nameIn,
  stake,
  stood,
  unsure,
  type Words,
} from './say';
import { DomMark } from '../ui/dom';
import { inward, isDom, theDom, titleSay } from './dom-say';

/** Where everything on the card sits. The fight on top, how the two stood, what the opponent may still pick, four rows, the foot. */
export function plan(h: number, w: number) {
  const foot = FLOOR(h),
    rest = h - foot,
    facts = Math.round(Math.max(42, Math.min(60, rest * 0.098))),
    picks = IN ? Math.round(Math.max(46, Math.min(92, rest * 0.135))) : 0,
    main = Math.round(Math.min(w * 0.86, rest * (picks ? 0.395 : 0.46))),
    row = Math.floor((rest - main - facts - picks) / 4);
  return { foot, main, facts, picks, row, top: main + facts + picks };
}
/** Your lane: it is the fight on top. For somebody who has none it is the holder's. */
export const MAIN: Lane = ME.lane;
export const UNDER: Lane[] = LANES.filter((l) => l !== MAIN);
const nearest = (lane: Lane) => {
  const p = lanePair(lane);
  return isMe(p.red.id)
    ? ([p.red, p.blue] as const)
    : p.red.id === HOLDER.id && !isMe(p.blue.id)
      ? ([p.red, p.blue] as const)
      : ([p.blue, p.red] as const);
};

/** What one of the ten is called aloud. */
const aloud = (s: Seat) =>
  `${s.name}, ${s.side}, ${laneOf(s)}.${isDom(s) && s.id !== HOLDER.id ? ` ${big(theDom(s.lane))}.` : ''} ${about(s).big[0]}`;

/** Your fight, or the one for the belt. */
export function Main({
  h,
  enter,
  onPress,
  said,
}: Size & { enter?: boolean; onPress?: (s: Seat) => void; said?: string | null }) {
  const { blue, red } = lanePair(MAIN),
    lane = laneIn(blue, red),
    belt = !LOOSE && blue.sure && red.sure && (blue.id === HOLDER.id || red.id === HOLDER.id),
    cap = Math.max(17, Math.min(30, h * 0.115)),
    mine: Side | null = isMe(blue.id) ? 'blue' : isMe(red.id) ? 'red' : null,
    tag = lane.length * cap * 0.62 + 26,
    Z = Math.max(34, Math.min(44, h * 0.16));
  return (
    <div className="cm-main" style={{ height: h }}>
      <FaceOff
        blue={{ name: shout(nameIn(blue, red)), champ: blue.champ }}
        red={{ name: shout(nameIn(red, blue)), champ: red.champ }}
        enter={enter}
        seed={7}
        over={(W, H) => (
          <>
            {!painted(blue.champ) && <Photo champ={blue.champ} x={W * 0.26} y={H * 0.4} size={H * 0.52} />}
            {!painted(red.champ) && (
              <Photo champ={red.champ} x={W * 0.75} y={H * 0.4} size={H * 0.52} tilt={3} />
            )}
            {belt && (
              <Hanging
                w={W}
                h={H}
                x={0.5}
                y={Math.max(0.2, (cap + 26) / H)}
                size={Math.min(0.36, (H * 0.62) / W)}
                drop={enter}
              />
            )}
            <div
              className={cx('cm-lane', enter && 'slam')}
              style={vars({ left: W / 2 - tag / 2, width: tag, height: cap + 16, '--d': '.3s' })}
            >
              <Line size={cap / 0.74} min={70} max={125} style={{ textAlign: 'center' }}>
                {shout(lane)}
              </Line>
            </div>
            {onPress &&
              [blue, red].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="cm-half"
                  data-seat={s.id}
                  data-said={said === s.id || undefined}
                  style={{ [s.side === 'blue' ? 'left' : 'right']: 0 }}
                  onClick={() => onPress(s)}
                  aria-label={aloud(s)}
                />
              ))}
            {/* on the upper edge of their own name, at the outer end: nobody's face and no letter is there */}
            {[blue, red].map(
              (s) =>
                isDom(s) && (
                  <DomMark
                    key={s.id}
                    size={Z}
                    lane={MAIN}
                    rim
                    label={onPress ? undefined : theDom(MAIN)}
                    className={cx('cm-dom', enter && 'slam')}
                    style={vars({
                      [s.side === 'blue' ? 'left' : 'right']: 3 + inward(s) * W * 0.46,
                      top: H * 0.955 - Math.min(H * 0.235, W * 0.15) - Z,
                      '--d': '.55s',
                    })}
                  />
                ),
            )}
            {mine && (
              <b className="cm-you cm-you-big" style={{ [mine === 'blue' ? 'left' : 'right']: 8, top: 10 }}>
                YOU
              </b>
            )}
          </>
        )}
      />
    </div>
  );
}
/** How the two of the top fight stood before tonight's round. Has one of you two the title of your lane, or does this round give it to one of you, then the second line says that. */
export const Facts = ({ y, w, h, enter }: Size & { y: number; enter?: boolean }) => {
  const [a, b] = nearest(MAIN),
    s = stood(a, b),
    title = isMe(a.id) ? titleSay() : null,
    size = Math.max(18, Math.min(23, h * 0.42));
  return (
    <Paper
      y={y}
      w={w}
      h={h}
      seed={8}
      foot
      className={cx(enter && 'cm-up')}
      style={vars({ zIndex: 4, '--d': '.5s' })}
    >
      <div className="cm-lines">
        <Fit say={s.big} w={w - 28} size={size} />
        <Fit say={title?.say ?? s.small} w={w - 28} size={Math.max(14, size * 0.78)} weight={600} />
      </div>
    </Paper>
  );
};
/** What the opponent may still pick: the champions they played here before, as far as nobody took them. */
export function Plays({ y, w, h, enter }: Size & { y: number; enter?: boolean }) {
  const pool = usePool(),
    all = own(RIVAL.id),
    open = new Set(pool.open.map((p) => p.champ.key)),
    list: Own[] = pool.fearless ? all.filter((o) => open.has(o.champ.key)) : all,
    few = list.slice(0, w > 380 ? 3 : 3),
    L = Math.max(82, Math.min(96, w * 0.225)),
    W = (w - L - 14) / 3,
    F = Math.min(h - 12, W * 0.46, 64);
  const none = !few.length;
  return (
    <div className={cx('cm-plays', enter && 'cm-up')} style={vars({ top: y, height: h, '--d': '.62s' })}>
      {none ? (
        <div className="cm-lines">
          <Fit
            say={
              all.length
                ? [`Everything ${RIVAL.name} played here is gone.`, 'All they played here is gone.']
                : [`Nobody knows what ${RIVAL.name} plays.`, 'Nobody knows what they play.']
            }
            w={w - 28}
            size={17}
            className="cm-gold"
          />
          <Fit
            say={all.length ? ['So it will be something new.'] : ['No round here so far.']}
            w={w - 28}
            size={15}
            weight={600}
          />
        </div>
      ) : (
        <>
          <span className="cm-plays-l" style={{ width: L }}>
            <Fit say={[pool.fearless ? 'Still open' : 'Played']} w={L - 14} size={15} min={70} />
            <Fit say={[pool.fearless ? 'for them:' : 'most here:']} w={L - 14} size={15} min={70} />
          </span>
          {few.map((o, i) => (
            <span key={o.champ.key} className="cm-play" style={{ left: L + i * W, width: W }}>
              <Face champ={o.champ.key} size={F} label={o.champ.name} />
              <span>
                <Fit say={[o.champ.name]} w={W - F - 12} size={16} min={66} />
                <Fit
                  say={[`${o.games} ${o.games === 1 ? 'round' : 'rounds'}`, `${o.games}x`]}
                  w={W - F - 12}
                  size={14}
                  weight={600}
                  min={66}
                />
              </span>
            </span>
          ))}
        </>
      )}
    </div>
  );
}
/** One of the other lanes: blue at the left, red at the right, like everywhere. `null`: not drawn yet. */
export function Row({
  lane,
  y,
  w,
  h,
  fresh,
  blank,
  onPress,
  said,
}: Size & {
  lane: Lane;
  y: number;
  fresh?: boolean;
  blank?: boolean;
  onPress?: (s: Seat) => void;
  said?: string | null;
}) {
  const p = lanePair(lane),
    mid = Math.max(58, Math.min(86, w * 0.18)),
    W = (w - mid) / 2 + 4,
    H = h - Math.max(5, h * 0.14),
    up = Math.min(18, h * 0.2),
    i = LANES.indexOf(lane);
  const plate = (s: Seat, red: boolean) => (
    <Plate
      champ={s.champ}
      side={s.side}
      tone={s.side}
      name={nameIn(s, red ? p.blue : p.red)}
      w={W}
      h={H}
      flip={red}
      up={up}
      seed={i * 4 + (red ? 2 : 1)}
      you={isMe(s.id)}
      belt={s.id === HOLDER.id ? HOLDER.name : undefined}
      dom={isDom(s) ? lane : undefined}
      className={fresh ? (red ? 'cm-in-r' : 'cm-in-l') : undefined}
    />
  );
  return (
    <div className="cm-row" style={{ top: y, height: h }}>
      {blank ? (
        <>
          <Blank w={W} h={H} seed={i * 4 + 1} style={{ left: -4 }} />
          <Blank w={W} h={H} seed={i * 4 + 2} style={{ right: -4 }} />
        </>
      ) : (
        <>
          <button
            type="button"
            className="cm-press"
            data-seat={p.blue.id}
            data-said={said === p.blue.id || undefined}
            style={{ left: -4, width: W, height: H }}
            onClick={() => onPress?.(p.blue)}
            aria-label={aloud(p.blue)}
          >
            {plate(p.blue, false)}
          </button>
          <button
            type="button"
            className="cm-press"
            data-seat={p.red.id}
            data-said={said === p.red.id || undefined}
            style={{ right: -4, width: W, height: H }}
            onClick={() => onPress?.(p.red)}
            aria-label={aloud(p.red)}
          >
            {plate(p.red, true)}
          </button>
        </>
      )}
      <b className="cm-mid" style={{ left: (w - mid) / 2, width: mid, height: H }}>
        <Fit
          say={[blank ? lane : laneIn(p.blue, p.red)]}
          w={mid - 8}
          size={Math.max(15, Math.min(20, h * 0.3))}
          min={72}
        />
      </b>
    </div>
  );
}
/** A place on the card nobody has yet. */
const Blank = ({ w, h, seed, style }: Size & { seed: number; style: React.CSSProperties }) => (
  <div style={{ ...style, position: 'absolute', top: 0, width: w, height: h }}>
    <Bake
      w={w}
      h={h}
      on={[seed]}
      style={{ left: 0, top: 0 }}
      draw={(g) => {
        g.beginPath();
        trace(g, [...torn(0, 3, w, 3, seed, 0.3), ...torn(w, h - 3, 0, h - 3, seed + 1, 0.3)]);
        g.fillStyle = 'rgba(28,22,24,.78)';
        g.fill();
        g.strokeStyle = 'rgba(255,248,230,.55)';
        g.lineWidth = 1.6;
        g.setLineDash([7, 6]);
        g.stroke();
      }}
    />
    <b className="cm-q" style={{ fontSize: Math.min(30, h * 0.62) }}>
      ?
    </b>
  </div>
);

/** The whole card. `top` stands in the place of your fight while it is not drawn yet. */
export function Card({
  w,
  h,
  shown,
  fresh = [],
  top,
  say,
  enter,
}: Size & {
  shown: Lane[] /** these have just come in */;
  fresh?: Lane[];
  top?: ReactNode;
  say?: Words;
  enter?: boolean;
}) {
  const p = plan(h, w),
    ref = useRef<HTMLElement>(null),
    [said, set] = useKept<string | null>('lanes.card', null),
    who = said ? (seats.find((s) => s.id === said) ?? null) : null,
    can = KNOWN && !!LIVE && !top,
    [hand, turn] = useKept('lanes.fix', false),
    fix = !LANED || hand,
    host = useDraw(),
    [draws, asks] = useState(false),
    [, tick] = useState(0),
    news = said || draws ? null : justSaid();
  useEffect(() => {
    if (!news) return;
    const v = viewOf(ref.current),
      t = v.setTimeout(() => tick((x) => x + 1), 7100);
    return () => v.clearTimeout(t);
  }, [!!news]);
  // two of one side swap their lanes, on every open window. When all lanes are known a press only says how the two of you stood, until somebody says that one is wrong
  const press = (s: Seat) => {
    sound.unlock();
    asks(false);
    if (can && fix && who && who.id !== s.id && who.side === s.side) {
      ref.current?.ownerDocument.querySelectorAll<HTMLElement>(`[data-seat="${s.id}"]`).forEach((e) => {
        e.dataset.said = '';
      });
      sayLanes({ [who.id]: s.lane, [s.id]: who.lane });
      return;
    }
    set((x) => (x === s.id ? null : s.id));
  };
  const foot: { say: Words; act?: { label: string; press: () => void; busy?: boolean; right?: boolean } } =
    top && say
      ? { say }
      : draws && host
        ? {
            say: host.wrong
              ? { big: ['That did not work.'], small: [host.wrong] }
              : {
                  big: ['Draw teams for everybody?'],
                  small: ['All of them see it, then they take their sides.', 'All of them see it.'],
                },
            act: { label: host.busy ? 'One moment' : 'Draw', press: host.go, busy: host.busy },
          }
        : who && can && fix
          ? {
              say: {
                big: [
                  isMe(who.id) ? 'Press who you swap lanes with.' : `Press who swaps lanes with ${who.name}.`,
                  'Now press the other one.',
                ],
                small: PICKED ? ['Or change the role in the League lobby.'] : about(who).big,
              },
            }
          : who
            ? { say: about(who), ...(can ? { act: { label: 'Wrong lane?', press: () => turn(true) } } : {}) }
            : news
              ? { say: news.words }
              : !LANED && !top
                ? {
                    say: unsure(can),
                    ...(can
                      ? {
                          act: {
                            label: 'All right',
                            right: true,
                            press: () => {
                              sound.unlock();
                              sayLanes(Object.fromEntries(seats.map((s) => [s.id, s.lane])));
                            },
                          },
                        }
                      : {}),
                  }
                : { say: say ?? stake };
  return (
    <>
      <i ref={ref} hidden />
      <Wall w={w} h={h} dim={0.76} fy={0.72} />
      {top ?? (
        <>
          <Main w={w} h={p.main} enter={enter || fresh.includes(MAIN)} onPress={press} said={said} />
          <Facts y={p.main - 5} w={w} h={p.facts} enter={enter} />
          {p.picks > 0 && <Plays y={p.main + p.facts} w={w} h={p.picks} enter={enter} />}
          {host && (
            <button
              type="button"
              className="cm-hostdraw"
              style={{ [IN && ME.side === 'red' ? 'left' : 'right']: 8 }}
              aria-pressed={draws}
              onClick={() => {
                set(null);
                asks(!draws);
              }}
            >
              Draw teams
            </button>
          )}
        </>
      )}
      {UNDER.map((l, i) => (
        <Row
          key={l}
          lane={l}
          y={p.top + 4 + i * p.row}
          w={w}
          h={p.row}
          blank={!shown.includes(l)}
          fresh={fresh.includes(l) || (enter && shown.includes(l))}
          onPress={press}
          said={said}
        />
      ))}
      <Floor w={w} h={h} say={foot.say} who={top || (can && fix) ? null : said} act={foot.act} />
    </>
  );
}
