// You: your own fight poster. Tonight first and where you stand. Then every card that hangs on everybody else's page, the very same ones
// (fighters-page.tsx), and between them two that only you have: what else of yours is still open, and the one thing worth chasing.
// Nobody known yet: one press on your name, no account. The account itself is small and at the foot, and says one true sentence for
// each of its four states.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useKept } from '../ui/kept';
import './you.css';
import { cx, Tape, tight, type Side } from '../ui/kit';
import { Bake, dotInk, picture, ready } from '../ui/paint';
import { FaceOff } from '../ui/faceoff';
import { Face } from '../ui/face';
import { letters, useNames, WhoAreYou } from '../ui/who';
import { NEW } from '../ui/late';
import { belt, BELT, BELT_RATIO, beltFile } from '../ui/title';
import { useNight, type Night } from '../night';
import { signIn, useLive } from '../live';
import { choose, KNOWN, MINE, mayTie, TAPPED, tie } from '../data/me';
import { laneNow, narrow, own, results, usePool, type Own, type Pick } from '../data/pool';
import { listSay } from '../data/laps';
import {
  board,
  day,
  demo,
  entries,
  headToHead,
  holder,
  LANES,
  LIVE,
  looks,
  nightDate,
  nights,
  player,
  reigns,
  rounds,
  score,
  SETTLED,
  signed,
  START,
  TIED,
  type Lane,
  type Player,
} from '../data/facts';
import {
  artFile,
  BRIGHT,
  calm,
  CREAM,
  facing,
  homeCorner,
  INK,
  Leaf,
  list,
  nextAs,
  nowAs,
  nth,
  opening,
  Pasted,
  printed,
  recordOf,
  shot,
  shout,
  Stack,
  tallyOf,
  tapeOf,
  tear,
  times,
  turnTo,
  usePictures,
  useRestless,
  useSeen,
  useStage,
  type Look,
  type Pt,
  type Spot,
} from './fighters-kit';
import { Switches } from './you-switches';
import { Finest, Onward, Rivals, Ten, TheBelt, Three } from './fighters-page';
import { Lanes } from './person-lanes';

const n1 = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`,
  rds = (n: number) => n1(n, 'round');
const GOLD: Look = {
    side: 'red',
    stops: [
      [0, '#ffe768'],
      [0.42, '#ffc629'],
      [0.78, '#ff9a17'],
      [1, '#ff5f1a'],
    ],
    n: 34,
    ink: '#b2430a',
    fold: 0.4,
    dots: [0.45, 1.3],
  },
  NIGHT: Look = { ...INK, sun: [0.24, 0.5] };
/** Whoever is looking. `null`: nobody told us, or the site has no round and no name of theirs yet. */
const ME: Player | null = (() => {
  if (!MINE) return null;
  try {
    return player(MINE);
  } catch {
    return null;
  }
})();

/* ------------------------------------------------------------------ what is true right now */

/** Two big lines and one sentence. */
interface Bill {
  tape: string;
  hot?: boolean;
  head: [string, string?];
  say: string;
  go?: [to: string, text: string];
  side?: Side /** the headline is the place already */;
  place?: boolean;
}
interface Seat {
  side: Side /** `null`: nobody said it, and here a lane is never guessed */;
  lane: Lane | null /** only when both lanes are known */;
  rival: Player | null;
  mates: string[];
  foes: string[];
}
/** Where you play in the round that is on. */
function seatNow(id: string): Seat | null {
  const all = LIVE
      ? LIVE.seats?.map((s) => ({
          id: s.id,
          side: (s.side ? 'red' : 'blue') as Side,
          lane: s.sure && s.lane !== null ? LANES[s.lane]! : null,
        }))
      : demo.round.all.map((e) => ({ id: e.player, side: e.side, lane: e.lane })),
    me = all?.find((s) => s.id === id);
  if (!all || !me) return null;
  const foe = me.lane && all.find((s) => s.side !== me.side && s.lane === me.lane),
    names = (l: typeof all) => l.map((s) => player(s.id).name);
  return {
    side: me.side,
    lane: me.lane,
    rival: foe ? player(foe.id) : null,
    mates: names(all.filter((s) => s.side === me.side && s.id !== id)),
    foes: names(all.filter((s) => s.side !== me.side)),
  };
}
/** Your place, and how far it is to the next one. */
function standing(p: Player) {
  const rows = board(),
    i = rows.findIndex((r) => r.player === p.id),
    row = rows[i],
    up = rows[i - 1],
    down = rows[i + 1];
  if (!row) return null;
  const gap = up ? up.rating - row.rating : down ? row.rating - down.rating : 0;
  return {
    place: row.place,
    of: rows.length,
    up: up ?? null,
    gap,
    line: up
      ? gap
        ? `${gap} rating below ${nth(up.place)}`
        : `Level with ${nth(up.place)}`
      : `${gap} rating ahead`,
  };
}
/** How the last evening you played went, in one sentence. */
function lastTime(p: Player): string {
  const e = entries(p.id).at(-1);
  if (!e) return '';
  const no = rounds[e.round - 1]!.night,
    night = nights[no - 1]!,
    mine = night.scores.find((s) => s.player === p.id)!;
  return `${no === nights.length ? 'Last time,' : 'You last played'} on ${day(night.date, 'full')}: ${mine.won} won, ${mine.lost} lost${mine.gained ? `, ${signed(mine.gained)} rating` : ''}.`;
}
const meet = (p: Player, o: Player) => {
  const { won, lost, games } = headToHead(p.id, o.id).lane;
  return !games
    ? `The first time you and ${o.name} meet in lane.`
    : won === lost
      ? `${won} each in lane so far.`
      : won > lost
        ? `You lead ${won} to ${lost} in lane.`
        : `${o.name} leads ${lost} to ${won} in lane.`;
};
const FIRST: Bill = {
  tape: 'Nobody is in the lobby yet',
  head: ['Round one', 'is next'],
  say: 'Play one round with us and this poster fills up: your numbers, your champions, whom you keep meeting in lane.',
};

function billOf(p: Player, n: Night): Bill {
  const r = demo.round,
    no = `Round ${r.inNight}`,
    here = n.here.length,
    inside = n.here.includes(p.id),
    stand = standing(p),
    seat = n.phase === 'quiet' || n.phase === 'door' ? null : seatNow(p.id),
    left = SETTLED - p.games;
  if (n.phase === 'door')
    return inside
      ? {
          tape: `${here} of 10 are here`,
          hot: true,
          head: ['You are in', here < 10 ? `${10 - here} more to come` : 'All ten are here'],
          say: `${here < 10 ? 'When ten are here, sit' : 'Sit'} five and five in the lobby. Then the teams are on Tonight.`,
        }
      : {
          tape: `${here} of 10 are here`,
          hot: true,
          head: [`${here} are here`, here < 10 ? 'Room for you' : 'This one is full'],
          say:
            here < 10
              ? 'Join the lobby in League. Your name turns up here by itself.'
              : 'Ten are here already. The next round has room again.',
        };
  if (n.phase === 'teams' && seat && !(seat.lane && n.drawn.includes(seat.lane)))
    return {
      tape: no,
      hot: true,
      head: ['The draw', 'is on'],
      say: 'Lane by lane, and yours comes last.',
      go: ['#tonight', 'Watch it'],
    };
  if (n.phase === 'teams' || n.phase === 'ready' || n.phase === 'on') {
    if (!seat)
      return LIVE && !LIVE.seats
        ? {
            tape: `${no} is on`,
            hot: true,
            head: ['A round', 'is on'],
            say: 'Nobody told the site the teams. The result is here as soon as it is over.',
            go: ['#tonight', 'Look at Tonight'],
          }
        : {
            tape: `${no} is on`,
            hot: true,
            head: ['You sit', 'this one out'],
            say: 'Ten others are playing it. From the stands you can still throw things at them.',
            go: ['#tonight', 'Watch from the stands'],
          };
    if (!seat.lane)
      return {
        tape: `${no}, ${seat.side} side`,
        hot: true,
        side: seat.side,
        head: [no, 'You are in it'],
        say: `With ${list(seat.mates)}. Which lane is yours? Say it on Tonight, then everybody sees whom you play against.`,
        go: ['#tonight', 'Say your lane'],
      };
    const o = seat.rival;
    return {
      tape: `${no}, ${seat.side} side`,
      hot: true,
      side: seat.side,
      head: [`You play ${seat.lane}`, o ? `against ${o.name}` : undefined],
      say: `${o ? meet(p, o) : `With ${list(seat.mates)}. Nobody has said yet who plays against you.`}${o?.belt.has ? ` ${o.name} has the belt: win this round and it is yours.` : p.belt.has ? ' You have the belt: win this round and you keep it.' : ''}`.trim(),
      go: o ? [tapeOf(p.name, o.name), 'The two of you'] : ['#tonight', 'See both teams'],
    };
  }
  if (n.phase === 'over' || n.phase === 'again') {
    const e = r.all.find((x) => x.player === p.id),
      took = demo.belt.result !== 'defended' && demo.belt.after.player === p.id;
    if (!e)
      return {
        tape: `${no} is over`,
        hot: true,
        head: [no, 'is over'],
        say: `The ${r.winner} side won it in ${r.minutes} minutes. Join the lobby for the next one.`,
        go: ['#tonight', 'See how it went'],
      };
    const how = `${e.won ? 'Won' : 'Lost'} as ${e.champ.name}, ${score(e)}${e.change === null ? '. This round does not count for the rating' : e.won && !took ? '' : `, ${signed(e.change)} rating`}.`;
    return {
      tape: `${no} is over`,
      hot: true,
      side: e.side,
      head: took
        ? ['You took', 'the belt']
        : e.won
          ? ['You won', e.change === null ? 'that one' : `${signed(e.change)} rating`]
          : [no, 'is over'],
      say: `${how}${took ? ` It was ${demo.belt.before.name}'s, now it is yours until you lose in lane.` : ''}`,
      go: ['#tonight', 'See the whole round'],
    };
  }
  const tape = 'Nobody is in the lobby yet';
  if (p.belt.has)
    return {
      tape,
      head: ['You have', 'the belt'],
      say: `${holder.how === 'lane' ? `You beat ${holder.fromName} in lane for it` : 'You got it as the best of the round'} on ${day(holder.date)}${holder.kept ? ` and kept it ${times(holder.kept)}` : ''}. Whoever beats you in lane has it next.`,
    };
  if (!p.fought) return FIRST;
  return stand
    ? { tape, place: true, head: [`${nth(stand.place)} of ${stand.of}`, stand.line], say: lastTime(p) }
    : {
        tape,
        place: true,
        head: [`${left} more ${left === 1 ? 'round' : 'rounds'}`, 'for a place'],
        say: `Ten rated rounds and you are on the list with everybody else. ${lastTime(p)}`,
      };
}

/* ------------------------------------------------------------------ the poster */

/** You, cut out and huge, as somebody you really played. Another one each time, and while you look. No round yet: the mystery figure, as everywhere here. */
function Man({ champ, spot, label }: { champ: string; spot: Spot; label: string }) {
  const host = useRef<HTMLDivElement>(null),
    came = useRef(false),
    ok = usePictures([artFile(champ)]);
  useLayoutEffect(() => {
    const e = host.current!,
      s = shot(champ, spot);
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
  }, [champ, ok, spot]);
  return <div ref={host} className="yu-man" role="img" aria-label={label} />;
}
function Hero({ p, W }: { p: Player | null; W: number }) {
  const n = useNight(),
    tall = W < 760,
    [ref, { h: H }] = useStage<HTMLElement>(),
    b = useMemo(() => (p ? billOf(p, n) : FIRST), [n.phase, n.here.join(), n.drawn.length]),
    has = !!p?.belt.has;
  const side: Side = b.side ?? (p?.fought ? homeCorner(p.id).side : 'red'),
    look = has && !b.side ? GOLD : p?.fought || b.side ? BRIGHT[side] : GOLD,
    at: Pt = tall ? [W * 0.57, 146] : [W * 0.74, H * 0.36],
    r = tall ? 82 : Math.min(H * 0.185, W * 0.13),
    nh = tall ? 62 : Math.max(88, Math.min(170, W * 0.076)),
    spot = useMemo<Spot>(
      () => ({
        side: 'red',
        w: W,
        h: H,
        at,
        r,
        most: (tall ? 0.86 : H / 778) * 1.04,
        floor: H,
        ink: look.ink ?? dotInk[side],
        ...(p?.fought ? {} : { clear: tall ? 224 : H - 110 - nh }),
      }),
      [W, H, side],
    );
  const [, again] = useState(0),
    as = p?.fought ? nowAs(p.id) : null,
    many = !!p && looks(p.id).length > 1,
    w = tall ? W - 64 : Math.min(620, Math.max(430, W * 0.36)),
    size = tall ? 74 : Math.min(150, W * 0.082),
    stand = p && standing(p),
    all = p && tallyOf(p.id),
    name = p?.name ?? 'New here';
  // nobody belongs to one champion: the next one comes by itself, when its picture is there
  useRestless(7000, () => {
    if (!p || !many) return;
    const f = artFile(nextAs(p.id).champ.key);
    if (!ready(f)) {
      void picture(f).catch(() => {});
      return false;
    }
    turnTo(p.id);
    again((x) => x + 1);
  }, [as]);
  const cells: [string | number, string][] =
    !p || !all?.rounds
      ? [[p?.rating ?? START, 'rating to start with']]
      : [
          b.place
            ? [all.rounds, all.rounds === 1 ? 'round' : 'rounds']
            : stand
              ? [nth(stand.place), `of ${stand.of}`]
              : [SETTLED - p.games, 'more for a place'],
          [p.rating, 'rating'],
          [all.won, 'won'],
          [all.lost, 'lost'],
        ];
  return (
    <section ref={ref} className="yu-hero">
      {H > 0 && (
        <>
          <Bake
            className="fill"
            w={W}
            h={H}
            on={[look, W]}
            draw={(g) =>
              printed(g, look.side, W, H, {
                stops: look.stops,
                sun: at,
                n: 30,
                dots: look.dots ?? [0.5, 1.2],
                ink: look.ink,
                fold: 0.42,
                step: tall ? 7 : 11,
              })
            }
          />
          <Man
            champ={as?.champ.key ?? NEW.key}
            spot={spot}
            label={as ? `${name} as ${as.champ.name}` : 'A fighter with a question mark'}
          />
        </>
      )}
      <div className="yu-bill">
        <Leaf seed={name.length * 3 + 2} tilt={tall ? 0 : -1} className="slam">
          <div style={{ width: w }}>
            <Tape tone={b.hot ? 'gold' : 'ink'} tilt={0}>
              {b.tape}
            </Tape>
            <Stack
              w={w}
              gap={tall ? 10 : 14}
              lines={b.head.filter((x): x is string => !!x).map((t, i) => [shout(t), i ? size * 0.86 : size])}
            />
            {b.say && <p className="yu-say">{b.say}</p>}
            <div className="yu-cells">
              {cells.map(([x, y]) => (
                <div key={y}>
                  <b>{x}</b>
                  <span>{y}</span>
                </div>
              ))}
            </div>
            {b.go && (
              <a className="btn" href={b.go[0]}>
                {b.go[1]}
              </a>
            )}
          </div>
        </Leaf>
      </div>
      <div className="yu-name">
        <h1 style={{ height: nh }}>
          <Pasted
            className="slam"
            x={-22}
            y={0}
            w={W + (tall ? 28 : 44)}
            hug={!!p?.fought}
            h={nh}
            tone={has ? 'gold' : side}
            seed={name.length * 3 + 2}
            tilt={-1.1}
            fill={0.72}
          >
            {shout(name)}
          </Pasted>
        </h1>
        <p>
          {as && (
            <Tape tone="ink" tilt={-0.6}>{`as ${as.champ.name}${as.games ? `, ${recordOf(as)}` : ''}`}</Tape>
          )}
          {TAPPED && (
            <button type="button" onClick={() => choose(null)}>
              Not you?
            </button>
          )}
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ paper that is as long as what is on it */

function Layer({
  look,
  seed,
  tilt = 10,
  className,
  children,
}: {
  look: Look;
  seed: number;
  tilt?: number;
  className?: string;
  children: ReactNode;
}) {
  const [ref, { w, h }] = useStage<HTMLElement>(),
    up = 46,
    top = (o: number, s: number): Pt[] =>
      tear(
        [
          [-14, up - 14 + tilt - o],
          [w * 0.37, up - 14 - o],
          [w * 0.7, up - 12 + tilt * 0.4 - o],
          [w + 14, up - 14 - tilt - o],
        ],
        s,
        0.8,
      );
  return (
    <section ref={ref} className={cx('yu-layer', className)}>
      {w > 0 && h > 0 && (
        <Bake
          w={w}
          h={h + up}
          style={{ top: -up }}
          on={[seed, look]}
          draw={(g) => {
            const end: Pt[] = [
              [w + 14, h + up + 9],
              [-14, h + up + 9],
            ];
            printed(g, look.side, w, h + up, {
              shape: [...top(0, seed), ...end],
              core: [...top(8, seed + 60), ...end],
              stops: look.stops,
              sun: look.sun ? [look.sun[0] * w, up + look.sun[1] * h] : undefined,
              n: look.n,
              dots: look.dots,
              ink: look.ink,
              wear: look.wear,
              fold: look.fold,
              step: w < 760 ? 7 : 11,
            });
          }}
        />
      )}
      <div className="yu-in">{children}</div>
    </section>
  );
}
const Title = ({
  W,
  children,
  tone = 'ink',
  seed,
}: {
  W: number;
  children: string;
  tone?: 'ink' | 'paper' | 'gold';
  seed: number;
}) => {
  const h = W < 760 ? 50 : 72;
  return (
    <h2 className="yu-title" style={{ height: h }}>
      <Pasted
        x={W < 760 ? -14 : -22}
        y={0}
        w={W < 760 ? W * 0.96 : Math.min(W * 0.78, 1240)}
        hug
        h={h}
        tone={tone}
        seed={seed}
        tilt={-0.8}
      >
        {shout(children)}
      </Pasted>
    </h2>
  );
};

/* ------------------------------------------------------------------ what you play */

/** Who took it, and when. */
const goneBy = (x: Pick): [who: string | null, rest: string] => {
  const g = x.gone!,
    by = g.by[0],
    when =
      g.round &&
      (g.round.date === nightDate() ? ` in round ${g.round.inNight}` : `, ${day(g.round.date, 'short')}`);
  return !g.round
    ? [null, 'gone']
    : !by
      ? [null, `gone${when}`]
      : by.player === MINE
        ? [null, `you took it${when}`]
        : [by.name, ` took it${when}`];
};
/** Whoever took it: the name whole on its line, however small the card is. */
const Took = ({ x, room }: { x: Pick; room: number }) => {
  const [who, rest] = goneBy(x);
  return (
    <em>
      {who && (
        <span className="yu-nm" style={letters(who, room, 16)}>
          {who}
        </span>
      )}
      {rest}
    </em>
  );
};
const Tile = ({
  o,
  x,
  size,
  room = 0,
}: {
  o: Own;
  x?: Pick;
  size: number /** beside the face, for a name */;
  room?: number;
}) => {
  const gone = !!x && !x.open;
  return (
    <li className={cx('yu-tile', gone && 'gone')}>
      <Face champ={o.champ.key} size={size} gone={gone} />
      <span>
        <b className={tight(o.champ.name)}>{o.champ.name}</b>
        <i>{results(o)}</i>
        {gone ? <Took x={x} room={room} /> : x?.barred ? <em>not in this round</em> : null}
      </span>
    </li>
  );
};
function Plays({ p, W }: { p: Player | null; W: number }) {
  const pool = usePool(),
    tall = W < 760,
    [more, show] = useKept('you.more', false),
    all = own(p?.id),
    large = useMemo(() => new Set(p?.fought ? p.champs.map((c) => c.champ.key) : []), [p?.id]),
    small = (o: Own) => !large.has(o.champ.key),
    by = useMemo(() => new Map(pool.picks.map((x) => [x.champ.key, x])), [pool]),
    banned = pool.fearless && pool.known,
    state = (o: Own) => by.get(o.champ.key),
    open = all.filter((o) => {
      const x = state(o);
      return !x || (x.open && !x.barred);
    }),
    gone = all.filter((o) => !open.includes(o)),
    left = open.filter(small),
    lost = gone.filter(small);
  const { lane, sure } = laneNow(),
    rest = useMemo(
      () => narrow(pool.open, lane).filter((x) => !all.some((o) => o.champ.key === x.champ.key)),
      [pool, lane],
    ),
    few = tall ? 6 : 10,
    size = tall ? 58 : 76,
    fit = !banned && !pool.rule;
  const inner = tall ? W - 28 : W * 0.92,
    cols = tall ? 2 : Math.floor((inner + 10) / 222),
    room = tall ? (inner - 8) / 2 - 69 : (inner - 10 * (cols - 1)) / cols - 81; // what a small card has left beside the face, as in you.css
  useNames(
    useMemo(
      () => [
        ...new Set(
          gone.flatMap((o) => {
            const who = goneBy(state(o)!)[0];
            return who ? [who] : [];
          }),
        ),
      ],
      [pool],
    ),
  );
  // the ones you play most hang above this as large pictures, so here are the others
  const head = fit
    ? left.length
      ? `${left.length} more you played here`
      : 'Everything is open'
    : left.length
      ? `${left.length} more of yours still open`
      : lane && rest.length
        ? `${rest.length} still open for ${lane}`
        : `${pool.open.length} champions still open`;
  const none =
    !all.length || open.length
      ? ''
      : all.length === 1
        ? 'The one champion you played here is gone. '
        : `All ${all.length} champions you played here are gone. `;
  const say = !pool.known
    ? 'The list of what is still open could not be read just now. This is what you played here.'
    : pool.rule
      ? `This round has a rule: ${pool.rule}.`
      : banned
        ? `${none}${pool.words.rule} ${listSay(pool).join('')} ${pool.gone.length ? `${pool.open.length} of ${pool.picks.length} are left.` : `All ${pool.picks.length} are open right now.`}`
        : 'The group plays Normal now, so nothing is banned. Play what you like.';
  return (
    <Layer look={CREAM} seed={59} tilt={8} className="yu-plays">
      <Title W={W} seed={63}>
        {head}
      </Title>
      <p className="yu-say">{say}</p>
      {left.length > 0 && (
        <ul className="yu-tiles">
          {(more || !fit ? left : left.slice(0, few * 2)).map((o) => (
            <Tile key={o.champ.key} o={o} x={state(o)} size={size} />
          ))}
        </ul>
      )}
      {!fit && rest.length > 0 && open.length < few && (
        <>
          {(left.length > 0 || !lane) && (
            <h3>
              {lane
                ? `Also open ${sure ? 'for your lane tonight' : 'where you play most'}, ${lane}`
                : 'Open right now'}
            </h3>
          )}
          <ul className="yu-tiles small">
            {rest.slice(0, tall ? 8 : 15).map((x) => (
              <li key={x.champ.key} className="yu-tile new">
                <Face champ={x.champ.key} size={tall ? 48 : 54} />
                <span>
                  <b className={tight(x.champ.name)}>{x.champ.name}</b>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="yu-do">
        <a className="btn" href="#picks">
          {fit ? 'Look at all champions' : `See all ${pool.open.length} that are open`}
        </a>
      </div>
      {lost.length > 0 && (
        <>
          <h3>{`Gone: ${lost.length}${lost.length < gone.length ? ' more' : ''} you played here`}</h3>
          <ul className="yu-tiles small">
            {(more ? lost : lost.slice(0, few)).map((o) => (
              <Tile key={o.champ.key} o={o} x={state(o)} size={tall ? 48 : 54} room={room} />
            ))}
          </ul>
        </>
      )}
      {!more && (lost.length > few || (fit && left.length > few * 2)) && (
        <div className="yu-do">
          <button
            className="btn"
            onClick={() => show(true)}
          >{`Show the other ${fit ? left.length - few * 2 : lost.length - few}`}</button>
        </div>
      )}
    </Layer>
  );
}

/* ------------------------------------------------------------------ the one thing worth chasing */

type Aim =
  | { kind: 'keep' }
  | { kind: 'belt'; who: Player; now: boolean }
  | { kind: 'rival'; who: Player; now: boolean };
/** You have the belt: keep it. Else whoever stands against you tonight and has it or leads; else the holder. (Whoever beats you most has a card of their own.) */
function aimOf(p: Player | null, n: Night): Aim {
  const h = player(holder.player);
  if (p?.belt.has) return { kind: 'keep' };
  if (!p) return { kind: 'belt', who: h, now: false };
  const o =
    ['teams', 'ready', 'on'].includes(n.phase) && (n.phase !== 'teams' || n.drawn.length === 5)
      ? (seatNow(p.id)?.rival ?? null)
      : null;
  if (o?.belt.has) return { kind: 'belt', who: o, now: true };
  const t = o && headToHead(p.id, o.id).lane;
  if (o && t && t.lost > t.won) return { kind: 'rival', who: o, now: true };
  return { kind: 'belt', who: h, now: false };
}
function BeltPic({ w, name, style }: { w: number; name: string; style?: CSSProperties }) {
  const m = 34,
    file = beltFile(w),
    h = w / BELT_RATIO;
  return (
    <Bake
      w={w + m * 2}
      h={h + m * 2}
      need={[BELT[file]]}
      on={[name]}
      label={`The belt, with the name ${name} on it`}
      style={style}
      draw={(g) => {
        const d = g.getTransform().a;
        g.save();
        g.shadowColor = 'rgba(0,0,0,.6)';
        g.shadowBlur = 18 * d;
        g.shadowOffsetY = 9 * d;
        belt(g, m, m, w, undefined, file);
        g.restore();
        belt(g, m, m, w, name, file);
      }}
    />
  );
}
function Chase({ p, W }: { p: Player | null; W: number }) {
  const n = useNight(),
    aim = useMemo(() => aimOf(p, n), [n.phase, n.drawn.length]),
    tall = W < 760,
    [ref, seen] = useSeen<HTMLDivElement>(),
    pw = tall ? W - 28 : Math.min(W * 0.5, 1120),
    ph = pw * (tall ? 0.8 : 0.62),
    w = tall ? W - 36 : Math.min(W * 0.36, 820),
    a = tall ? 78 : W * 0.075,
    b = tall ? 50 : W * 0.046;
  const who = aim.kind === 'keep' ? null : aim.who,
    t = p && who ? headToHead(p.id, who.id).lane : null,
    top = aim.kind === 'keep' ? reigns.reduce((x, r) => (r.kept > x.kept ? r : x)) : null,
    f = useMemo(() => (p?.fought && who ? facing(p.id, who.id, 1) : null), [who?.id]);
  const lines: [string, number, string?][] =
    aim.kind === 'keep'
      ? [
          ['KEEP IT', a, 'gold'],
          ['ONE MORE ROUND', b],
        ]
      : aim.kind === 'belt'
        ? [
            [aim.now ? 'WIN THIS ROUND' : `BEAT ${shout(who!.name)}`, a, 'gold'],
            ['AND THE BELT IS YOURS', b],
          ]
        : [
            [`${shout(who!.name)} LEADS`, a, 'gold'],
            [`${t!.lost} TO ${t!.won} IN LANE`, b],
          ];
  const last = f?.from,
    since =
      last &&
      `Last time${f.lane ? '' : ' in opposite corners'}, on ${day(last.date)}: ${last.won ? 'you' : who!.name} won, your ${f.mine.name} against ${f.theirs.name}.`;
  const say =
    aim.kind === 'keep'
      ? [
          'Win your next round and the belt stays with you. Lose it, and whoever stood against you in lane has it.',
          top!.kept
            ? `Nobody kept it longer than ${top!.player === MINE ? 'you' : top!.name}: ${rds(top!.kept)} in a row. You are at ${holder.kept}.`
            : '',
        ]
      : aim.kind === 'belt'
        ? [
            `There is one belt, and ${who!.name} has it. Win a round against ${who!.name} in lane and it is yours.`,
            t?.games
              ? `In lane so far: you ${t.won}, ${who!.name} ${t.lost}. ${since}`
              : p?.fought
                ? `The two of you never met in lane.${since ? ` ${since}` : ''}`
                : 'You can do that in your very first round.',
          ]
        : [`Win the next one and it is ${t!.lost} to ${t!.won + 1}.`, since ?? ''];
  return (
    <Layer look={NIGHT} seed={51} className="yu-chase">
      <div ref={ref} className="yu-two">
        <div
          className={seen ? 'slam' : 'yu-wait'}
          style={{
            width: pw,
            height: who && p?.fought ? ph : (pw - 68) / BELT_RATIO + 68,
            position: 'relative',
          }}
        >
          {!who ? (
            <BeltPic w={pw - 68} name={p!.name} />
          ) : p?.fought ? (
            <a
              className="yu-pair"
              href={tapeOf(p.name, who.name)}
              aria-label={`You against ${who.name}. Every round of the two of you`}
            >
              <FaceOff
                seed={11}
                blue={{ name: shout(p.name), champ: f!.mine.key }}
                red={{ name: shout(who.name), champ: f!.theirs.key }}
                prize={
                  aim.kind === 'belt'
                    ? (x, y, up) => (
                        <BeltPic
                          w={up ? x * 0.4 : x * 0.24}
                          name={who.name}
                          style={{
                            left: (up ? x * 0.3 : x * 0.38) - 34,
                            top: (up ? y * 0.42 : y * 0.34) - 34,
                          }}
                        />
                      )
                    : undefined
                }
              />
            </a>
          ) : (
            <BeltPic w={pw - 68} name={who.name} />
          )}
        </div>
        <div style={{ width: w }}>
          <h2>
            {seen ? (
              <Stack w={w} gap={tall ? 12 : 18} lines={lines} />
            ) : (
              <span className="yu-sr">{lines.map((l) => l[0]).join(' ')}</span>
            )}
          </h2>
          {say.filter(Boolean).map((x) => (
            <p key={x} className="yu-say">
              {x}
            </p>
          ))}
          <div className="yu-do">
            {p?.fought && who ? (
              <a className="btn gold" href={tapeOf(p.name, who.name)}>
                {t!.games ? 'Every round of the two of you' : 'Compare the two of you'}
              </a>
            ) : (
              <a className="btn gold" href="#belt">
                Everybody who had it
              </a>
            )}
          </div>
        </div>
      </div>
    </Layer>
  );
}

/* ------------------------------------------------------------------ the account: four states, one sentence each */

const Out = () => (
  <form action="/auth/signout" method="post">
    <input type="hidden" name="next" value="/g/customs" />
    <button type="submit" className="btn dim">
      Sign out
    </button>
  </form>
);
const Say = ({ head, text, children }: { head: string; text: string; children: ReactNode }) => (
  <section className="yu-account">
    <h2>{head}</h2>
    <p>{text}</p>
    <div>{children}</div>
  </section>
);
export function Account() {
  const l = useLive() ?? LIVE,
    [said, say] = useState<string | null>(null),
    [busy, set] = useState(false),
    [done, end] = useState(false),
    name = ME?.name ?? null;
  if (!l) return null;
  const host = l.admin && (
    <>
      <a className="btn dim" href="/g/customs/admin">
        Host tools
      </a>
      <a className="btn dim" href="/g/customs/admin/hosts">
        Pair the desktop app
      </a>
    </>
  );
  if (!l.signedIn)
    return (
      <Say
        head="You do not need an account"
        text={`${name ? `This browser knows you are ${name}, and that is enough` : 'Pressing your name is enough'} for everything here. Signing in with Discord is only for two things: your name on every phone and computer you use, and the buttons of a host.`}
      >
        <button className="btn dim" onClick={signIn}>
          Sign in with Discord
        </button>
      </Say>
    );
  if (TIED || done)
    return (
      <Say
        head={name ? `Signed in as ${name}` : 'You are signed in'}
        text={`Your Discord account and ${name ?? 'your player'} belong together, on every phone and computer where you sign in. Wrong name? A host can undo it.`}
      >
        <a className="btn dim" href="/g/customs/you?full=1">
          What the AI writes about you
        </a>
        {host}
        <Out />
      </Say>
    );
  if (!KNOWN)
    return (
      <Say
        head="You are signed in with Discord"
        text="Only one thing is missing: which player you are. Press your name above."
      >
        {host}
        <Out />
      </Say>
    );
  if (mayTie(MINE))
    return (
      <Say
        head="Keep your name on every device"
        text={`You are signed in with Discord. This browser knows you are ${name}, your account does not know it yet. One press, and it is ${name} on every phone and computer where you sign in.`}
      >
        <button
          className="btn gold"
          disabled={busy}
          onClick={() => {
            set(true);
            say(null);
            void tie(MINE!).then((x) => {
              set(false);
              if (x) say(x);
              else end(true);
            });
          }}
        >{`Yes, I am ${name}`}</button>
        {host}
        <Out />
        {said && (
          <p role="alert" className="yu-said">
            {said}
          </p>
        )}
      </Say>
    );
  return (
    <Say
      head="Signed in, one step left"
      text={`You are signed in with Discord. This browser knows you are ${name}, your account does not know it yet. Play one round: for twelve hours after it, the button that ties the two together is here. Or ask a host.`}
    >
      {host}
      <Out />
    </Say>
  );
}

/* ------------------------------------------------------------------ nobody known yet */

function Stranger() {
  // on a PC the figure has a room of its own under the words, so it can never stand in front of them
  const [ref, { w: W, h: H }] = useStage<HTMLElement>(),
    tall = W < 760,
    w = tall ? W - 32 : Math.min(W * 0.4, 860),
    at: Pt = tall ? [W * 0.8, 120] : [W * 0.24, H * 0.62];
  return (
    <section ref={ref} className="yu-who">
      {W > 0 && (
        <>
          <Bake
            className="fill"
            w={W}
            h={H}
            on={[]}
            draw={(g) =>
              printed(g, 'red', W, H, {
                stops: GOLD.stops,
                sun: at,
                n: 36,
                ink: GOLD.ink,
                dots: GOLD.dots,
                fold: 0.45,
                step: tall ? 7 : 11,
              })
            }
          />
          <div className="yu-ask" style={{ width: w }}>
            <h1>
              <Stack
                w={w}
                gap={tall ? 10 : 18}
                className="print"
                lines={[
                  ['WHO ARE', tall ? 92 : W * 0.092],
                  ['YOU?', tall ? 92 : W * 0.092],
                ]}
              />
            </h1>
            {!tall && <Nobody w={w} />}
          </div>
        </>
      )}
      <div className="yu-sheet">
        <Leaf seed={17} tilt={0} className="slam">
          <WhoAreYou
            head={null}
            text="Press your name once. This browser remembers it, and every page is about you: your lane, your open champions, who to beat. No account needed."
            first={tall ? 10 : 21}
            onDone={() => scrollTo(0, 0)}
          />
        </Leaf>
      </div>
    </section>
  );
}
function Nobody({ w }: { w: number }) {
  const [room, { h }] = useStage<HTMLDivElement>(),
    fh = Math.min(h, w * 0.8),
    spot = useMemo<Spot>(
      () => ({ side: 'red', w, h: fh, at: [w / 2, fh * 0.2], r: 60, most: 1, clear: fh, ink: GOLD.ink! }),
      [w, fh],
    );
  return (
    <div ref={room} className="yu-nobody">
      {fh > 90 && (
        <div style={{ height: fh }}>
          <Man champ={NEW.key} spot={spot} label="A fighter with a question mark" />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the page */

export function You() {
  useState(() => opening('you'));
  const [ref, { w: W }] = useStage<HTMLDivElement>();
  return (
    <article className="yu" ref={ref}>
      {!KNOWN ? (
        <Stranger />
      ) : (
        W > 0 && (
          <>
            <Hero p={ME} W={W} />
            {ME?.fought ? <Three p={ME} W={W} me /> : null}
            <Plays p={ME} W={W} />
            {ME?.fought ? <Lanes p={ME} W={W} me /> : null}
            <Chase p={ME} W={W} />
            {ME?.fought ? (
              <>
                <Rivals p={ME} W={W} me />
                <Finest p={ME} W={W} me />
                {ME.belt.times > 0 && <TheBelt p={ME} W={W} me />}
                <Ten p={ME} W={W} />
                <Onward p={ME} />
              </>
            ) : null}
            <Switches />
          </>
        )
      )}
      <Account />
    </article>
  );
}
