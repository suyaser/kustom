// The duel card of one person: a boxing poster printed in the colour of their rank. Their name is carved around the champion
// they won their last duel with, and on the counter under it is the score between the two of you and the one thing to press.
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  DUEL_WAYS,
  type DuelBoard,
  type DuelFighter,
  type DuelRivals,
  type DuelSide,
  type DuelView,
  type DuelWay,
  useDuel,
} from '../data/duel';
import { LIVE } from '../data/facts';
import { PLAYING, useNight } from '../night';
import {
  calm,
  Fit,
  Leaf,
  Name,
  nth,
  Pasted,
  type Pt,
  printed,
  shout,
  tear,
  usePictures,
  useSeen,
  useStage,
  useType,
  whose,
} from '../pages/fighters-kit';
import { bust, Carved, Cut, photo, roof, scrap, sun, valley, within } from '../pages/tonight-press';
import { Face, nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, fit, type Side, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, trace } from '../ui/paint';
import { CallOut } from './callout';
import { Front } from './champs';
import { CupArt } from './cup-kit';
import { champOf, Crown, crownSpot } from './kit';
import { roundOf } from './match';
import {
  ago,
  BY,
  called,
  DUEL_FRONT,
  duelAt,
  held,
  monthName,
  nameIn,
  other,
  rankName,
  sideOf,
  standing,
  titleName,
  titleValue,
  WAYS,
  whoIs,
} from './words';
import './person.css';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const some = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/* ------------------------------------------------------------------ what the board has about them */

/** One of their duels, told from their side. */
interface Bout {
  view: DuelView;
  side: DuelSide;
  won: boolean;
  foe: string | null;
  /** What the two of them played in the last game. */
  mine: string;
  theirs: string;
}
function boutsOf(board: DuelBoard, who: string, f: DuelFighter): Bout[] {
  return f.last.flatMap((id) => {
    const view = board.duels[id],
      side = view && sideOf(view, who);
    if (!view?.won || !side) return [];
    const picks = view.games[view.games.length - 1]?.picks ?? null,
      as = (s: DuelSide) => {
        const champ = picks?.[s];
        return champ && META[champ] ? champ : champOf(board, whoIs(view, s));
      };
    return [
      {
        view,
        side,
        won: view.won === side,
        foe: whoIs(view, other(side)),
        mine: as(side),
        theirs: as(other(side)),
      },
    ];
  });
}
/** The champion they won their last duel with, else whom they are shown as everywhere. */
const heroOf = (board: DuelBoard, who: string, bouts: Bout[]): string =>
  bouts.find((bout) => bout.won)?.mine ?? champOf(board, who);

/** How somebody stands against somebody else, `won` first. */
interface Rival {
  who: string;
  won: number;
  lost: number;
  label: DuelRivals['label'];
}
function rivalsOf(board: DuelBoard, who: string): Rival[] {
  return board.pairs.flatMap(({ x, y, won, label }) =>
    x === who
      ? [{ who: y, won: won.x, lost: won.y, label }]
      : y === who
        ? [{ who: x, won: won.y, lost: won.x, label }]
        : [],
  );
}
const EVEN: DuelRivals['label'] = 'Evenly Matched';
/** Whom they own, whom nobody can call yet, and who owns them. */
const owns = ({ won, lost, label }: Rival): -1 | 0 | 1 =>
  label === 'Dominating' || label === 'Personal Minion' ? (won > lost ? 1 : -1) : 0;

/** The best thing there is to say about somebody, and only what really happened. */
function praise(board: DuelBoard, who: string, f: DuelFighter, bouts: Bout[]): string | null {
  if (board.king?.who === who) return `King ${held(board.at - board.king.from)}`;
  if (f.place === 1) return `Number one in ${monthName(board.month, board.at)}`;
  if (f.run > 1) return `${f.run} won in a row`;
  if (f.crowns > 0) return f.crowns === 1 ? 'Had the crown' : `Had the crown ${f.crowns} times`;
  if (f.best > 1) return `Once won ${f.best} in a row`;
  const beat = bouts
    .filter((bout) => bout.won && bout.foe)
    .sort((a, b) => (board.people[b.foe ?? '']?.points ?? 0) - (board.people[a.foe ?? '']?.points ?? 0))[0];
  if (beat) return `Beat ${called(board, beat.foe)}`;
  if ((f.calls?.best ?? 0) > 1) return `Called ${f.calls?.best} right in a row`;
  return f.won + f.lost > 0 ? 'The first win is still to come' : null;
}
/** The tournaments they have won. Whoever won the last one has the cup. */
function cupsSay(board: DuelBoard, who: string, { cups }: DuelFighter): string | null {
  if (cups === 0) return null;
  if (board.champions[0]?.who === who) return cups === 1 ? 'Has the Rift Cup' : `Has the cup, ${cups} won`;
  return cups === 1 ? 'Won a Rift Cup' : `Won ${cups} Rift Cups`;
}

/* ------------------------------------------------------------------ the poster */

interface Print {
  side: Side;
  from: string;
  to: string;
  dots: string;
  rays?: string;
  /** The colour of the name on it. */
  name: string;
}
const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  GOLD = '#ffc629',
  DARK: Print = { side: 'red', from: '#2b2022', to: INK, dots: '#3d2a06', name: PAPER },
  /** Every rank has the paper it has on the ladder, from the bottom up. */
  PRINTS: Print[] = [
    { side: 'red', from: '#f8ebc6', to: '#dcc17c', dots: '#b1924a', name: INK },
    { side: 'blue', from: '#4deaff', to: '#22a4ff', dots: '#1470e6', name: INK },
    { side: 'red', from: '#ffc53d', to: '#ff7a22', dots: '#d9420a', name: INK },
    { ...DARK, rays: 'rgba(228,0,46,.62)' },
    { side: 'red', from: '#dc0c36', to: '#8e001c', dots: '#5c0014', name: PAPER },
    { side: 'red', from: '#ffef9a', to: '#ffab1a', dots: '#e5760c', name: INK },
  ],
  KING: Print = { ...DARK, rays: 'rgba(255,198,41,.6)', name: GOLD };

/** Words on a strip of paper that goes on beyond the edge of the poster. */
interface Slip {
  text: string;
  tone: Side | 'paper' | 'ink' | 'gold';
  h: number;
  /** The words are never longer than this. */
  w: number;
}
const GAP = 6;
const deep = (list: Slip[]) => list.reduce((n, s) => n + s.h + GAP, 0);
/** A pile of them, as long as their words, with its lower edge at `y`. */
function Slips({ list, right, W, y, m }: { list: Slip[]; right?: boolean; W: number; y: number; m: number }) {
  useType();
  let at = y - deep(list);
  return list.map((s, i) => {
    const top = at,
      text = shout(s.text),
      size = (s.h * 0.58) / 0.74,
      t = Math.min(s.w, size / fit(document, text, 1, 1e4, 108, 108).size),
      w = t + 14 + m * 2 + (right ? 14 : 0);
    at += s.h + GAP;
    return (
      <Pasted
        key={s.text}
        className="dc-slip"
        x={right ? W + 14 - w : -14}
        y={top}
        w={w}
        h={s.h}
        tone={s.tone}
        seed={(right ? 41 : 11) + i * 6}
        tilt={(right ? 1 : -1) * (i % 2 ? 0.55 : 0.8)}
        style={{ zIndex: list.length - i }}
        node={
          <Fit w={t} size={size}>
            {text}
          </Fit>
        }
      />
    );
  });
}

function Poster({
  board,
  who,
  f,
  champ,
  still,
  bouts,
  W,
  H,
}: {
  board: DuelBoard;
  who: string;
  f: DuelFighter;
  champ: string;
  still: boolean;
  bouts: Bout[];
  W: number;
  H: number;
}) {
  const tall = H > W * 0.95,
    king = board.king?.who === who,
    print = king ? KING : (PRINTS[f.place === null ? 2 : f.rank] ?? PRINTS[2] ?? KING),
    there = usePictures([cutFile(champ)]),
    y0 = tall ? 54 : 58,
    pad = Math.max(12, W * 0.018),
    top = y0 + (tall ? 14 : 18),
    nh = tall ? clamp(W * 0.19, 58, 150) : clamp(W * 0.088, 70, H * 0.21),
    high = top + nh,
    r = tall ? Math.min(H * 0.115, W * 0.18) : Math.min(H * 0.135, W * 0.085);
  // the figure: under the letters, and the letters end over the hair, or over the crown
  const stands = useMemo(() => {
    const cutAt = high + 10,
      line = (dy: number): Pt[] =>
        tall
          ? [
              [-60, dy + 74],
              [W * 0.17, dy + 3],
              [W * 0.8, dy - 3],
              [W + 60, dy + 66],
              [W + 60, H + 90],
              [-60, H + 90],
            ]
          : [
              [W * 0.185, dy + 150],
              [W * 0.31, dy + 4],
              [W * 0.68, dy - 2],
              [W * 0.815, dy + 160],
              [W * 0.84, H + 90],
              [W * 0.16, H + 90],
            ],
      put = (y: number) => {
        const at: Pt = [W * 0.5, y],
          crop = photo(champ) ? bust(at, r, 7, 1.9, 2) : line(cutAt);
        return { at, crop, p: within(champ, 'blue', W, H, at, r, H, crop) };
      };
    let spot = put(high + r * 2);
    for (let i = 0; i < 2 && spot.p; i++) {
      const c = crownSpot(champ, spot.p),
        up = roof(champ, spot.p),
        hair = Math.min(...[-0.6, -0.3, 0, 0.3, 0.6].map((k) => up(spot.at[0] + k * r))),
        lack = king ? high + 12 + c.w * 0.86 - c.y : high + 12 - Math.max(hair, spot.at[1] - r * 2.4);
      if (lack <= 0 && lack > -r * 0.3) break;
      spot = put(spot.at[1] + clamp(lack, -r * 0.6, r * 2.2));
    }
    return { ...spot, crown: king && spot.p ? crownSpot(champ, spot.p) : null };
  }, [champ, W, H, king, there]);
  const { at, crop, p, crown } = stands,
    low = useMemo(
      () =>
        there
          ? valley(
              [[champ, p, crop]],
              W,
              12,
              Math.min(H * (tall ? 0.42 : 0.56), high + nh * (tall ? 0.7 : 1.15)),
              high,
              0.05,
              0.6,
              crown
                ? (x) => (Math.abs(x - crown.x) < crown.w * 0.7 ? crown.y - crown.w * 0.84 : 9999)
                : undefined,
            )
          : () => high,
      [there, stands, W, H],
    );

  const fought = f.won + f.lost > 0,
    good = praise(board, who, f, bouts),
    cups = cupsSay(board, who, f),
    u = tall ? clamp(H * 0.062, 32, 58) : clamp(H * 0.1, 48, 88),
    left: Slip[] = fought
      ? [
          { text: rankName(f.rank), tone: 'ink', h: u, w: W * (tall ? 0.66 : 0.28) },
          ...(f.place === null
            ? []
            : [
                {
                  text: `${f.points} points, ${nth(f.place)} in ${monthName(board.month, board.at)}`,
                  tone: 'paper' as const,
                  h: u * 0.66,
                  w: W * (tall ? 0.78 : 0.3),
                },
              ]),
          { text: `${f.won} won, ${f.lost} lost`, tone: 'paper', h: u * 0.66, w: W * (tall ? 0.6 : 0.24) },
        ]
      : [{ text: 'No duel yet', tone: 'ink', h: u, w: W * (tall ? 0.66 : 0.28) }],
    right: Slip[] = [
      ...(cups ? [{ text: cups, tone: 'gold' as const, h: u * 0.8, w: W * (tall ? 0.8 : 0.27) }] : []),
      ...(good ? [{ text: good, tone: 'gold' as const, h: u * 0.8, w: W * (tall ? 0.8 : 0.27) }] : []),
      ...f.titles
        .filter((id) => id !== 'inter')
        .slice(0, tall ? 0 : 2)
        .flatMap((id): Slip[] => {
          const t = board.titles[id];
          if (!t) return [];
          return [
            { text: titleName(id), tone: 'ink', h: u * 0.8, w: W * 0.27 },
            { text: titleValue(id, t.value, t.champ), tone: 'paper', h: u * 0.56, w: W * 0.27 },
          ];
        }),
    ],
    foot = H - (tall ? 9 : 24),
    m = tall ? 14 : 30,
    // on a phone the cup stands on the strips, else before the champion and beside them
    cw = tall ? Math.min(W * 0.36, H * 0.22) : Math.min(W * 0.175, H * 0.37),
    cup = tall
      ? { left: W - cw - 4, top: foot - deep(left) - deep(right) - cw + 4 }
      : { left: W * 0.66 - cw, top: H - cw - 6 };
  return (
    <>
      <Bake
        w={W}
        h={H + 40}
        on={[print, at[0], at[1]]}
        draw={(g) => {
          const end: Pt[] = [
              [W + 20, H + 60],
              [-20, H + 60],
            ],
            edge = (o: number, s: number): Pt[] => [
              ...tear(
                [
                  [-20, y0 + 6 - o],
                  [W * 0.5, y0 - 3 - o],
                  [W + 20, y0 + 3 - o],
                ],
                s,
                0.8,
              ),
              ...end,
            ];
          printed(g, print.side, W, H + 40, {
            shape: edge(0, 12),
            core: edge(7, 31),
            stops: [
              [0, print.from],
              [1, print.to],
            ],
            ...(print.rays ? {} : { sun: at }),
            ink: print.dots,
            n: 30,
            step: tall ? 7 : 10,
            dots: [0.4, 1.3],
            wear: print.rays ? 0.14 : 0.28,
            fold: 0.35,
          });
          if (!print.rays) return;
          g.save();
          g.beginPath();
          trace(g, edge(0, 12));
          g.clip();
          sun(g, at[0], at[1], Math.hypot(W, H), 30, print.rays, 0.05);
          g.restore();
        }}
      />
      <div className={cx('dc-man', !still && 'slam')} style={{ transformOrigin: `${at[0]}px ${at[1]}px` }}>
        <Cut
          champ={champ}
          side="blue"
          w={W}
          h={H}
          at={at}
          r={r}
          floor={H}
          crop={crop}
          lift={16}
          label={champ === 'New' ? 'Nobody knows them yet' : `${f.name} as ${nameOf(champ)}`}
        />
        {crown && there && (
          <Crown
            w={crown.w}
            tilt={-8}
            label="The crown"
            className="dc-crown"
            style={{ left: crown.x - crown.w * 0.75, top: crown.y - crown.w * 1.008 }}
          />
        )}
      </div>
      {there && (
        <div className="dc-name" style={{ left: pad }}>
          <Carved
            text={shout(f.name)}
            w={W - pad * 2}
            h={H}
            top={() => top}
            bottom={(x) => low(x + pad)}
            on={[low, print.name]}
            ink={print.name}
            worn={0.55}
            still={still}
          />
        </div>
      )}
      {cups && (
        <CupArt
          size={cw}
          no={board.champions.find((one) => one.who === who)?.no}
          tilt={5}
          label={cups}
          className={cx('dc-cup', !still && 'slam')}
          style={cup}
        />
      )}
      <Slips list={left} W={W} y={foot} m={m} />
      <Slips list={right} right W={W} y={tall ? foot - deep(left) + 1 : foot} m={m} />
    </>
  );
}

/* ------------------------------------------------------------------ the counter: the two of you, and what to press */

function Between({ board, who, f }: { board: DuelBoard; who: string; f: DuelFighter }): ReactNode {
  const { me } = board;
  if (me === who) {
    const fought = f.won + f.lost > 0;
    return (
      <div className="dc-say">
        <p className="dc-big">{fought ? 'This is your card' : 'Your card is still empty'}</p>
        <p>{fought ? 'Everybody sees it like this.' : 'Win one duel and it says how.'}</p>
      </div>
    );
  }
  const met = me === null ? undefined : rivalsOf(board, me).find((x) => x.who === who);
  if (me !== null && met)
    return (
      <div className="dc-say">
        <p className="dc-two">
          <span>You</span>
          <b>
            {met.won}:{met.lost}
          </b>
          <span>{f.name}</span>
        </p>
        <p>
          {met.won === met.lost
            ? 'Even between you two.'
            : met.won > met.lost
              ? 'You are ahead.'
              : 'They are ahead.'}
          {met.label !== EVEN && ` ${met.label}.`}
        </p>
      </div>
    );
  const none = f.won + f.lost === 0;
  return (
    <div className="dc-say">
      <p className="dc-big">
        {none
          ? `Be the first to fight ${f.name}`
          : me === null
            ? `Do you take on ${f.name}?`
            : `You and ${f.name} have never fought`}
      </p>
      <p>First blood, the first tower or 100 CS wins.</p>
    </div>
  );
}

/** What they have open right now: each leads to its page. */
function Open({ board, who }: { board: DuelBoard; who: string }) {
  const list = board.open.flatMap((id) => board.duels[id] ?? []).filter((view) => sideOf(view, who));
  if (!list.length) return null;
  return (
    <section className="dc-open" aria-label="Open right now">
      {list.map((view, i) => {
        const a = view.picks?.a ?? champOf(board, view.a),
          b = view.b === null ? null : (view.picks?.b ?? champOf(board, view.b));
        return (
          <a key={view.id} href={duelAt(view.id)} style={{ rotate: `${i % 2 ? 0.35 : -0.45}deg` }}>
            <span className="dc-faces">
              <Face champ={a} size={56} />
              {b && <Face champ={b} size={56} />}
            </span>
            <span>
              <b>
                {nameIn(board, view, 'a')} against {view.b === null ? 'anybody' : nameIn(board, view, 'b')}
                {view.crown && ', for the crown'}
              </b>
              {view.cup && `${roundOf(view)}. `}
              {standing(board, view)}
            </span>
          </a>
        );
      })}
    </section>
  );
}

/* ------------------------------------------------------------------ how they win, and with whom */

/** The way they win most is the loudest word on the paper. Under it the champions they do best with. */
function Ways({ f, bouts, W, me }: { f: DuelFighter; bouts: Bout[]; W: number; me: boolean }) {
  const n = (way: DuelWay) =>
      bouts.reduce(
        (k, { view, side }) => k + view.games.filter((x) => x.won === side && x.way === way).length,
        0,
      ),
    ways = DUEL_WAYS.map((way) => ({ way, n: n(way) }))
      .filter((x) => x.n > 0)
      .sort((x, y) => y.n - x.n),
    most = ways[0]?.n ?? 1,
    phone = W < 760,
    champs = f.champs.filter((x) => META[x.champ]),
    best = champs.some((x) => x.won > 0) ? champs.filter((x) => x.won > 0) : champs,
    pw = phone ? W - 32 : Math.min(620, W * 0.44),
    inner = pw - (phone ? 40 : 72),
    room = phone ? W - 24 : W - pw - 110,
    size = clamp(room / (best.length || 1), 100, 260);
  if (!ways.length) return null;
  return (
    <section className={cx('dc-how', phone && 'phone')}>
      <Leaf className="dc-ways" seed={23} tilt={-0.8} style={{ width: pw }}>
        <h2>How {me ? 'you win' : `${f.name} wins`}</h2>
        {ways.map((x) => (
          <Fit
            key={x.way}
            w={inner * (0.5 + (0.5 * x.n) / most)}
            size={(phone ? 62 : 104) * (0.45 + (0.55 * x.n) / most)}
            min={56}
          >
            {`${shout(WAYS[x.way])} ${x.n}`}
          </Fit>
        ))}
        <p>Games won in the last {some(bouts.length, 'duel')}.</p>
      </Leaf>
      {best.length > 0 && (
        <ul className="dc-champs" aria-label="Their champions in duels">
          {best.map((x, i) => (
            <li key={x.champ} style={{ width: size }}>
              <div style={{ height: size * 1.06 }}>
                <Cut
                  champ={x.champ}
                  side={i % 2 ? 'red' : 'blue'}
                  w={size}
                  h={size * 1.06}
                  at={[size * 0.5, size * 0.52]}
                  r={size * 0.23}
                  floor={size * 1.06}
                  crop={bust([size * 0.5, size * 0.52], size * 0.23, 5 + i * 4, 1.72, 1.95)}
                  lift={9}
                  label={nameOf(x.champ)}
                />
              </div>
              <span>
                <Name w={size - 30} h={36}>
                  {nameOf(x.champ)}
                </Name>
                <i>{x.won > 0 ? `${x.won} won${x.lost ? `, ${x.lost} lost` : ''}` : some(x.lost, 'duel')}</i>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ rivals */

const GROUPS: { is: -1 | 0 | 1; say: (name: string | null) => string }[] = [
  { is: 1, say: (n) => (n ? `${n} owns` : 'You own') },
  { is: 0, say: () => 'Anybody could win' },
  { is: -1, say: (n) => (n ? `Own ${n}` : 'Own you') },
];
/** Photos on a rope, like in a dressing room: on the left whom they own, on the right who owns them. */
function Rivals({ board, who, f, W }: { board: DuelBoard; who: string; f: DuelFighter; W: number }) {
  const all = rivalsOf(board, who)
      .filter((x) => board.people[x.who]?.signedIn || board.people[x.who]?.name !== 'Somebody')
      .sort((x, y) => y.won + y.lost - x.won - x.lost || y.won - x.won),
    per = W < 520 ? 3 : W < 900 ? 4 : 7,
    list = GROUPS.map((group) => ({
      ...group,
      men: all.filter((x) => owns(x) === group.is).slice(0, per),
    })).filter((group) => group.men.length > 0),
    pic = W < 520 ? Math.floor((W - 32 - 28) / 3) - 12 : 132;
  // after one duel that duel says it all
  if (!list.length || f.won + f.lost < 2) return null;
  return (
    <section className="dc-rivals" aria-label="Rivals">
      {list.map((group) => (
        <div key={group.is} className="dc-rope" style={{ '--n': group.men.length } as CSSProperties}>
          <h2>{group.say(who === board.me ? null : f.name)}</h2>
          <ul>
            {group.men.map((x, i) => (
              <li key={x.who} style={{ rotate: `${[-2.2, 1.6, -0.9, 2.3, -1.5, 1.1, -2][i % 7]}deg` }}>
                <a href={`#duel/p/${x.who}`} style={{ width: pic + 12 }}>
                  <Face champ={champOf(board, x.who)} size={pic} />
                  <b>
                    {x.won}:{x.lost}
                  </b>
                  <span>
                    <Name w={pic} h={30}>
                      {x.who === board.me ? 'You' : called(board, x.who)}
                    </Name>
                  </span>
                  {x.label !== EVEN && <i>{x.label}</i>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ the last duels */

/** Whoever won is the bigger card, in colour. The other one has lost its own. */
function Last({ board, who, bouts, W }: { board: DuelBoard; who: string; bouts: Bout[]; W: number }) {
  const [ref, seen] = useSeen<HTMLElement>('900px 0px'),
    phone = W < 760,
    cols = W >= 1180 ? 4 : W >= 900 ? 3 : 2,
    gap = phone ? 14 : 30,
    inner = Math.min(W, 1440) - (phone ? 32 : 80),
    first = phone ? Math.min(inner, 260) : Math.round(inner * 0.33),
    small = Math.floor(((phone ? inner : inner - first - gap) - gap * (cols - 1)) / cols) - (phone ? 0 : 2);
  if (!bouts.length) return null;
  return (
    <section ref={ref} className="dc-last">
      <h2>{bouts.length === 1 ? 'The last duel' : `The last ${bouts.length} duels`}</h2>
      <ol
        style={{
          gridTemplateColumns: `${phone ? '' : `${first}px `}repeat(${cols}, ${small}px)`,
          columnGap: gap,
        }}
      >
        {bouts.map(({ view, side, won, foe, mine, theirs }, i) => {
          const big = i === 0,
            room = big ? first : Math.min(small, 230),
            deepest = Math.round(room * 0.55 * 1.42 * 1.09),
            way = view.games[view.games.length - 1]?.way ?? 'gaveup',
            name = foe === board.me && foe !== null ? 'you' : called(board, foe),
            cards = [
              { champ: mine, s: side, on: won },
              { champ: theirs, s: other(side), on: !won },
            ];
          return (
            <li
              key={view.id}
              className={cx(big && 'big')}
              style={
                big && !phone
                  ? { gridRow: `span ${Math.max(1, Math.ceil((bouts.length - 1) / cols))}` }
                  : undefined
              }
            >
              <a href={duelAt(view.id)}>
                <span className="dc-pair" style={{ width: room, height: deepest }}>
                  {seen &&
                    cards.map((c, n) => {
                      const w = Math.floor(room * (c.on ? 0.55 : 0.39)),
                        h = Math.round(w * 1.42);
                      return (
                        <span
                          key={n}
                          className={cx(c.on && 'on')}
                          style={{
                            left: n ? room - w - 4 : 2,
                            top: deepest - h,
                            width: w,
                            height: h,
                            rotate: `${(n ? 1 : -1) * (c.on ? 1.2 : 2)}deg`,
                          }}
                        >
                          <Front
                            champ={c.champ}
                            side={c.s}
                            w={w}
                            h={h}
                            grey={!c.on}
                            label={nameOf(c.champ)}
                          />
                        </span>
                      );
                    })}
                </span>
                <b>
                  {won ? 'Beat' : 'Lost to'} {name}
                </b>
                <span>
                  {BY[way].replace(/^b/, 'B')}
                  {view.crown ? ', for the crown' : ''}, {ago(board.at - view.since)}
                </span>
                {view.cup && <span>{roundOf(view)}</span>}
              </a>
            </li>
          );
        })}
      </ol>
      <span className="only-read">These are the last duels of {called(board, who)}.</span>
    </section>
  );
}

/* ------------------------------------------------------------------ the page */

/** A window that is folded up to nothing for a moment paints nothing anew. */
function useRoom() {
  const [ref, box] = useStage<HTMLDivElement>(),
    last = useRef(box);
  if (box.w >= 280) last.current = box;
  return [ref, last.current] as const;
}

function Card({ board, who, f }: { board: DuelBoard; who: string; f: DuelFighter }) {
  const [stage, { w, h }] = useRoom(),
    [band, box] = useBox<HTMLDivElement>(),
    [page, { w: W }] = useRoom(),
    [open, set] = useState(false),
    sheet = useRef<HTMLDivElement>(null),
    night = useNight(),
    still = calm() || (LIVE !== null && night.phase === 'on' && PLAYING),
    bouts = useMemo(() => boutsOf(board, who, f), [board, who, f]),
    champ = heroOf(board, who, bouts),
    me = who === board.me,
    ours = board.open
      .flatMap((id) => board.duels[id] ?? [])
      .find((view) => !me && sideOf(view, board.me) && sideOf(view, who)),
    tall = h > w * 0.95,
    // the titles that have no strip on the poster, on a phone with the number too
    more = f.titles.filter(
      (id, i) => id === 'inter' || tall || f.titles.slice(0, i).filter((x) => x !== 'inter').length > 1,
    );
  useEffect(() => {
    const e = sheet.current;
    if (!open || !e) return;
    e.focus({ preventScroll: true });
    e.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  }, [open]);
  return (
    <div ref={page} className={cx('dk-wall dc', still && 'still')}>
      <h1 className="only-read">{whose(f.name)} duel card</h1>
      <div className="dc-first">
        <a className="dc-back" href={DUEL_FRONT}>
          All duels
        </a>
        <div ref={stage} className="dc-stage">
          {w > 0 && h > 0 && (
            <Poster board={board} who={who} f={f} champ={champ} still={still} bouts={bouts} W={w} H={h} />
          )}
        </div>
        <div ref={band} className="dc-band">
          {box.w > 0 && (
            <Bake
              w={box.w + 80}
              h={box.h + 60}
              on={[]}
              style={{ left: -40, top: -20 }}
              draw={(g) => scrap(g, box.w + 80, box.h + 60, { seed: 27, rough: 0.55, m: 20 })}
            />
          )}
          <div className="dc-band-in">
            <Between board={board} who={who} f={f} />
            {ours ? (
              <a className="btn gold" href={duelAt(ours.id)}>
                Go to your {ours.cup ? 'match' : 'duel'}
              </a>
            ) : (
              <button type="button" className="btn gold" aria-expanded={open} onClick={() => set(!open)}>
                {open ? 'Not now' : me ? 'Call somebody out' : 'Call them out'}
              </button>
            )}
          </div>
        </div>
      </div>
      {open && !ours && (
        <div ref={sheet} className="dc-call" tabIndex={-1}>
          <CallOut {...(me ? {} : { to: who })} />
        </div>
      )}
      {W > 0 && (
        <div className="dc-wall">
          <Open board={board} who={who} />
          {more.length > 0 && (
            <ul className="dc-more" aria-label="Titles">
              {more.map((id) => {
                const t = board.titles[id];
                return (
                  t && (
                    <li key={id} className={cx(id === 'inter' && 'inter')}>
                      <b>{titleName(id)}</b>
                      <span>
                        {titleValue(id, t.value, t.champ)}
                        {id === 'inter' && '. One win gets rid of it'}
                      </span>
                    </li>
                  )
                );
              })}
            </ul>
          )}
          <Ways f={f} bouts={bouts} W={W} me={me} />
          <Rivals board={board} who={who} f={f} W={W} />
          <Last board={board} who={who} bouts={bouts} W={W} />
        </div>
      )}
    </div>
  );
}

/** Nobody here, or nobody any more. */
const Nobody = ({ children }: { children: string }) => (
  <div className="dk-wall dc dc-nobody">
    <h1>{children}</h1>
    <a className="btn gold" href={DUEL_FRONT}>
      All duels
    </a>
  </div>
);

export function Person({ who }: { who: string }) {
  const board = useDuel(),
    f = board?.people[who];
  if (!board) return <Nobody>The Rift Duel is closed right now.</Nobody>;
  if (!f) return <Nobody>Nobody here has this card.</Nobody>;
  // the board keeps the duels of somebody who left, and calls them that
  if (!f.signedIn && f.name === 'Somebody') return <Nobody>They are not in the group any more.</Nobody>;
  return <Card key={who} board={board} who={who} f={f} />;
}
