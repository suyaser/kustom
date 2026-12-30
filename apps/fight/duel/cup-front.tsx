// The tournament on the front page of the Rift Duel. A blue banner across the whole wall, the paper cup in front of it, and a
// string of paper flags over it: one for everybody who is in. It says the one thing that matters today: sign up, play your
// match, who has the cup, or that nobody has it yet.
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type CupMatch,
  type CupRules,
  type CupView,
  type DuelBoard,
  type DuelSide,
  type DuelView,
  missing,
  serverNow,
  useServerNow,
} from '../data/duel';
import { Fit, faceFile, Name, type Pt, photo, printed, shout, tear } from '../pages/fighters-kit';
import { sound } from '../sound/sound';
import { Face, nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, rnd, torn, useBox } from '../ui/kit';
import { Bake, dots, type G, paper, trace } from '../ui/paint';
import { endsOf, Paper, put } from './callout';
import { CupArt } from './cup-kit';
import {
  CUP_FRONT,
  CUP_NEW,
  cardIn,
  cupAt,
  cupMine,
  cupName,
  gamesOf,
  LIVES,
  needsYes,
  running,
} from './cup-words';
import { champOf, Left, Stamp, usePress } from './kit';
import { ago, called, cardOf, duelAt, nameIn, other, sideOf } from './words';
import './cup-front.css';

const INK = '#0d0b0c',
  PAPER = '#fffdf6';

/** It takes sign-ups or is on: then it hangs high up on the page. */
export const cupIsOn = (board: DuelBoard): boolean => {
  const cup = board.cup === null ? undefined : board.cups[board.cup];
  return cup?.step === 'open' || cup?.step === 'on';
};

export function CupFront({ board }: { board: DuelBoard }) {
  const cup = board.cup === null ? undefined : board.cups[board.cup];
  if (cup?.step === 'open') return <SignUp board={board} cup={cup} />;
  if (cup?.step === 'on') return <Running board={board} cup={cup} />;
  if (cup?.won) return <Holder board={board} cup={cup} won={cup.won} />;
  return <Nobody board={board} />;
}

/* ------------------------------------------------------------------ the banner */

export const NAVY: [number, string][] = [
  [0, '#1a5eff'],
  [0.5, '#1440e6'],
  [1, '#0f22b4'],
];
/** Its upper edge, from the left to the right. `o`: so far outside of it. */
const upper = (w: number, seed: number, o = 0): Pt[] =>
  tear(
    [
      [-14, 12 - o],
      [w * 0.42, 2 - o],
      [w + 14, -6 - o],
    ],
    seed,
    0.8,
  );
/** Its lower edge, from the right to the left. */
const lower = (w: number, h: number, seed: number, o = 0): Pt[] =>
  tear(
    [
      [w + 14, h - 12 + o],
      [w * 0.55, h - 2 + o],
      [-14, h + 6 + o],
    ],
    seed + 20,
    0.8,
  );
const moved = (p: Pt[], y: number): Pt[] => p.map(([a, b]) => [a, b + y]);
/** Blue paper from one end of the wall to the other, torn above and below. The light comes from behind the cup. */
const Sheet = ({ w, h, sun, seed }: { w: number; h: number; sun: Pt; seed: number }) => {
  const up = 30;
  return (
    <Bake
      w={w}
      h={h + up * 2}
      style={{ top: -up }}
      on={[sun[0], sun[1], seed]}
      draw={(g) => {
        const line = (o: number, s: number): Pt[] => moved([...upper(w, s, o), ...lower(w, h, s, o)], up);
        printed(g, 'blue', w, h + up * 2, {
          core: line(8, seed + 60),
          shape: line(0, seed),
          stops: NAVY,
          sun: [sun[0], sun[1] + up],
          n: 26,
          dots: [0.4, 1.3],
          step: w < 760 ? 7 : 11,
          wear: 0.22,
          fold: 0.3,
        });
      }}
    />
  );
};

/* ------------------------------------------------------------------ flags on a string */

interface FlagOf {
  who: string;
  /** They are out: the lower half is torn off and the picture has lost its colour. */
  out?: boolean;
}
const PLAIN = ['#ffc629', PAPER, '#e4002e', PAPER, '#1a5eff', PAPER];
/** The picture on a flag `w` wide: how far from its edges, and how tall. */
const picIn = (w: number, slim: boolean) => {
  const m = Math.max(4, w * 0.065);
  return { m, tall: (w - m * 2) * (slim ? 0.78 : 1) };
};
/** One flag, hanging from the middle of its upper edge at 0, 0. `plain`: nobody's, only its colour. */
function paintFlag(
  g: G,
  w: number,
  h: number,
  {
    champ,
    out,
    mine,
    plain,
    slim = false,
    seed,
  }: { champ?: string; out?: boolean; mine?: boolean; plain?: string; slim?: boolean; seed: number },
): void {
  const d = g.getTransform().a || 1,
    r = rnd(seed),
    off = () => (r() - 0.5) * 2.4,
    { m, tall } = picIn(w, slim),
    // torn off below the name
    rag = m + tall + 33,
    shape: Pt[] = out
      ? [[-w / 2 + off(), 0], [w / 2 + off(), 0], ...torn(w / 2, rag - 5, -w / 2, rag + 5, seed, 0.5)]
      : [
          [-w / 2 + off(), 0],
          [w / 2 + off(), 0],
          [w / 2 + off(), h * 0.83],
          [off(), h],
          [-w / 2 + off(), h * 0.83],
        ];
  g.save();
  g.shadowColor = 'rgba(4,6,40,.5)';
  g.shadowBlur = 7 * d;
  g.shadowOffsetX = 2 * d;
  g.shadowOffsetY = 5 * d;
  g.fillStyle = plain ?? (mine ? '#ffc629' : out ? '#e9e2d2' : PAPER);
  g.beginPath();
  trace(g, shape);
  g.fill();
  g.restore();
  g.save();
  g.clip();
  if (champ) {
    const s = w - m * 2;
    photo(g, champ, -w / 2 + m, m + 3, s, tall);
    if (out) {
      g.globalCompositeOperation = 'saturation';
      g.fillStyle = '#808080';
      g.fillRect(-w / 2 + m, m + 3, s, tall);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(233,226,210,.42)';
      g.fillRect(-w / 2 + m, m + 3, s, tall);
    }
  }
  g.save();
  g.translate(-w / 2 - 4, -4);
  paper(g, w + 8, h + 8, 0.55);
  g.restore();
  // the fold over the string
  g.fillStyle = 'rgba(13,11,12,.16)';
  g.fillRect(-w / 2 - 3, 0, w + 6, 3);
  g.restore();
}

/** How big the flags are, and how many hang on one string. */
const flagsIn = (w: number, many: number) => {
  const slim = w < 700,
    // four on a phone: then also the longest name stands on its flag in one piece
    fw = slim ? Math.floor((w - 20) / 4) - 7 : many > 11 ? 74 : w < 1100 ? 80 : 88,
    gap = slim ? 7 : 9;
  return { slim, fw, fh: Math.round(fw * (slim ? 1.4 : 1.52)), gap, per: Math.floor((w - 12) / (fw + gap)) };
};
/** `from`: left of it the string runs behind the cup, and only plain flags hang there. */
function Flags({
  w,
  from,
  list,
  board,
  label,
}: {
  w: number;
  from: number;
  list: FlagOf[];
  board: DuelBoard;
  label: string;
}) {
  const { slim, fw, fh, gap, per } = flagsIn(w, list.length),
    pitch = fw + gap,
    left = (w - per * pitch + gap) / 2 + fw / 2,
    sag = slim ? 15 : 30,
    down = slim ? fh + 12 : 0,
    rope = (x: number, row: number) => 7 + row * down + sag * 4 * (x / w) * (1 - x / w),
    lean = (x: number) => (Math.atan((sag * 4 * (1 - (2 * x) / w)) / w) * 180) / Math.PI,
    rows = slim ? Math.min(2, Math.max(1, Math.ceil(list.length / per))) : 1,
    spots = Array.from({ length: rows * per }, (_, i) => ({
      x: left + (i % per) * pitch,
      row: Math.floor(i / per),
    })),
    free = spots.filter((s) => s.x - fw / 2 >= from - 6),
    // the last flag counts those there is no room for
    fit = list.length > free.length ? free.length - 1 : list.length,
    shown = list.slice(0, fit),
    more = list.length - fit,
    named = new Set(free.slice(0, fit + (more ? 1 : 0))),
    tall = 7 + (rows - 1) * down + sag + fh + 10,
    pic = picIn(fw, slim),
    seen = useRef(new Set(list.map((f) => f.who)));
  // whoever signs up while somebody looks: their flag is hung up in front of them
  useEffect(() => {
    for (const f of list) seen.current.add(f.who);
  }, [list]);
  const plain = spots.filter((s) => !named.has(s));
  return (
    <div className="cf-flags" style={{ height: tall }}>
      <Bake
        w={w}
        h={tall + 14}
        on={[fw, plain.map((s) => Math.round(s.x) + s.row * 9999).join()]}
        draw={(g) => {
          const d = g.getTransform().a || 1;
          for (let row = 0; row < rows; row++) {
            g.save();
            g.shadowColor = 'rgba(0,0,0,.5)';
            g.shadowBlur = 4 * d;
            g.shadowOffsetY = 3 * d;
            g.strokeStyle = '#f3dfa2';
            g.lineWidth = 4;
            g.beginPath();
            for (let x = -10; x <= w + 10; x += 10) g.lineTo(x, rope(x, row));
            g.stroke();
            g.restore();
            g.strokeStyle = 'rgba(120,70,10,.55)';
            g.lineWidth = 1.2;
            g.setLineDash([4, 5]);
            g.beginPath();
            for (let x = -10; x <= w + 10; x += 10) g.lineTo(x, rope(x, row));
            g.stroke();
            g.setLineDash([]);
          }
          for (const s of plain) {
            const i = spots.indexOf(s);
            g.save();
            g.translate(s.x, rope(s.x, s.row) - 2);
            g.rotate(((lean(s.x) + ((i * 7) % 5) - 2) * Math.PI) / 180);
            paintFlag(g, fw, fh, { plain: PLAIN[i % PLAIN.length] ?? PAPER, seed: 40 + i });
            g.restore();
          }
        }}
      />
      <ul aria-label={label}>
        {shown.map((f, i) => {
          const s = free[i];
          if (!s) return null;
          const champ = champOf(board, f.who),
            mine = f.who === board.me,
            name = called(board, f.who),
            m = 12;
          return (
            <li
              key={f.who}
              className={cx(f.out && 'out', !seen.current.has(f.who) && 'new')}
              style={
                {
                  left: s.x - fw / 2,
                  top: rope(s.x, s.row) - 2,
                  width: fw,
                  height: fh,
                  '--t': `${(lean(s.x) + (((i * 11) % 5) - 2) * 0.9).toFixed(2)}deg`,
                } as CSSProperties
              }
            >
              <a href={cardOf(f.who)} aria-label={f.out ? `${name}, out` : name}>
                <Bake
                  w={fw + m * 2}
                  h={fh + m * 2}
                  style={{ left: -m, top: -m }}
                  need={[faceFile(champ)]}
                  on={[champ, f.out, mine]}
                  draw={(g) => {
                    g.translate(m + fw / 2, m);
                    paintFlag(g, fw, fh, {
                      champ,
                      seed: 70 + i,
                      slim,
                      ...(f.out && { out: true }),
                      ...(mine && { mine: true }),
                    });
                  }}
                />
                <span className="cf-flag-name" style={{ top: pic.m + pic.tall + 4, height: f.out ? 24 : 32 }}>
                  <Name w={fw - 8} h={f.out ? 26 : 32} least={0} flat={!!f.out}>
                    {name}
                  </Name>
                </span>
              </a>
            </li>
          );
        })}
        {more > 0 &&
          (() => {
            const s = free[fit];
            return (
              s && (
                <li
                  style={
                    {
                      left: s.x - fw / 2,
                      top: rope(s.x, s.row) - 2,
                      width: fw,
                      height: fh,
                      '--t': `${lean(s.x) - 1}deg`,
                    } as CSSProperties
                  }
                >
                  <a href={CUP_FRONT} aria-label={`And ${more} more`}>
                    <Bake
                      w={fw + 24}
                      h={fh + 24}
                      style={{ left: -12, top: -12 }}
                      on={[]}
                      draw={(g) => {
                        g.translate(12 + fw / 2, 12);
                        paintFlag(g, fw, fh, { plain: INK, seed: 99 });
                      }}
                    />
                    <span className="cf-flag-more">+{more}</span>
                  </a>
                </li>
              )
            );
          })()}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ what all of its states share */

/** How wide a column is. `on`: the width of all of it. When that changes the column is measured in the same moment, so no line
 *  is ever drawn as long as its old room was. */
export function useRoom(on: unknown) {
  const ref = useRef<HTMLDivElement>(null),
    [w, set] = useState(0);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const go = () => set(e.clientWidth);
    go();
    const o = new ResizeObserver(go);
    o.observe(e);
    return () => o.disconnect();
  }, [on]);
  return [ref, w] as const;
}
/** The width of the page's wall. It keeps the last one there was, so nothing is taken down while the wall is out of sight. */
export function useWide() {
  const [ref, { w }] = useBox<HTMLElement>(),
    last = useRef(0);
  if (w > 0) last.current = w;
  return [ref, last.current] as const;
}

interface BannerProps {
  board: DuelBoard;
  /** What the section is called. */
  name: string;
  no?: number;
  flags?: FlagOf[];
  who?: string;
  kind: string;
  children: (room: { w: number; slim: boolean }) => ReactNode;
  aside?: (room: { w: number; slim: boolean }) => ReactNode;
  /** Under the words. On a phone at the end, as wide as the screen. */
  foot?: ReactNode;
}
/** The banner with the cup in front of it. `flags` over its upper edge, the words beside the cup, `aside` at the right.
 *  What is in it comes once its width is known: then every line has its right size from the first moment. */
function Banner(props: BannerProps) {
  const [ref, w] = useWide(),
    slim = w > 0 && w < 700,
    size = slim ? 176 : Math.round(Math.min(470, Math.max(270, w * 0.3)));
  return (
    <section
      ref={ref}
      className={cx('cf', props.kind, slim && 'slim')}
      aria-label={props.name}
      style={{ '--cup': `${size}px` } as CSSProperties}
    >
      {w > 0 && <InBanner {...props} w={w} slim={slim} size={size} />}
    </section>
  );
}
function InBanner({
  board,
  no,
  flags = [],
  who = '',
  children,
  aside,
  foot,
  w,
  slim,
  size,
}: BannerProps & { w: number; slim: boolean; size: number }) {
  const [body, { w: bw, h: bh }] = useBox<HTMLDivElement>(),
    [words, ww] = useRoom(w),
    [side, sw] = useRoom(w);
  return (
    <>
      <Flags w={w} from={slim ? 0 : size * 0.86} list={flags} board={board} label={who} />
      <div ref={body} className="cf-body">
        {bw > 0 && bh > 0 && (
          <Sheet w={bw} h={bh} sun={slim ? [size * 0.46, size * 0.42] : [size * 0.5, bh * 0.36]} seed={33} />
        )}
        <CupArt size={size} no={no} className="cf-cup" />
        <div ref={words} className="cf-words">
          {ww > 0 && children({ w: ww, slim })}
          {!slim && foot}
        </div>
        {aside && (
          <div ref={side} className="cf-aside">
            {sw > 0 && aside({ w: sw, slim })}
          </div>
        )}
        {slim && foot && <div className="cf-foot">{foot}</div>}
      </div>
    </>
  );
}
/** "RIFT CUP 1", as big as there is room for. Where that is narrow it stands beside the cup in two lines. */
const Title = ({ children, w, slim }: { children: string; w: number; slim: boolean }) => {
  const text = shout(children),
    cut = text.lastIndexOf(' ', text.length - 3),
    size = slim ? 76 : 122;
  return (
    <h2 className="cf-title">
      {w < 420 && cut > 0 ? (
        <>
          <Fit w={w} size={size} min={56}>
            {text.slice(0, cut)}
          </Fit>{' '}
          <Fit w={w} size={size} min={56}>
            {text.slice(cut + 1)}
          </Fit>
        </>
      ) : (
        <Fit w={w} size={slim ? 72 : 190} min={56}>
          {text}
        </Fit>
      )}
    </h2>
  );
};

/* ------------------------------------------------------------------ it takes sign-ups */

const DAY = 86_400_000;
/** The day and the hour somebody has to be there, in their own time: "Today", "21:00". */
export function cupWhen(at: number, now = serverNow()): { day: string; time: string } {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0),
    days = Math.round((start(at) - start(now)) / DAY),
    date = new Date(at);
  return {
    day:
      days === 0
        ? 'Today'
        : days === 1
          ? 'Tomorrow'
          : new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(date),
    time: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(
      date,
    ),
  };
}
/** How it is played, as short as it goes. */
const played = ({ lives, card, games }: CupRules): string =>
  [
    LIVES[lives].rule,
    card === 'spin' ? '' : `${cardIn(card).name}:`,
    cardIn(card).rule,
    gamesOf(games, lives).rule,
  ]
    .filter(Boolean)
    .join(' ');

function SignUp({ board, cup }: { board: DuelBoard; cup: CupView }) {
  const { press, busy, said } = usePress(),
    [fresh, joined] = useState(false),
    now = useServerNow(30_000),
    { me } = board,
    many = cup.players.length,
    isIn = me !== null && cup.players.some((p) => p.who === me),
    lack = cup.least - many,
    // somebody who is not signed in sees the button too: the press takes them there
    can = cup.does.includes('join') || (me === null && missing() !== null && many < cup.most),
    flags = useMemo(() => {
      const all = cup.players.map(({ who }) => ({ who }));
      return isIn ? [{ who: me as string }, ...all.filter((f) => f.who !== me)] : all;
    }, [cup.players, isIn, me]),
    when = cup.until === null ? null : cupWhen(cup.until, now);
  return (
    <Banner
      board={board}
      name={cupName(cup)}
      no={cup.no}
      kind="open"
      flags={flags}
      who="Who is in"
      aside={({ w, slim }) => (
        <>
          {when && cup.until !== null && (
            <Paper key={w} className={cx('cf-date', isIn && 'in')} seed={52} rough={0.4}>
              <p>
                <span className="only-read">It starts </span>
                <Fit w={w - 48} size={slim ? 40 : 50} min={56} as="div">
                  {shout(when.day)}
                </Fit>{' '}
                <Fit w={w - 48} size={slim ? 104 : 138} min={56} as="div">
                  {when.time}
                </Fit>
              </p>
              <p className="cf-left">
                {many < cup.least ? 'It can start in ' : 'It starts in '}
                <Left until={cup.until} />.
              </p>
              {isIn && (
                <Stamp
                  className={cx('cf-in', fresh && 'land')}
                  w={slim ? 158 : 196}
                  h={slim ? 58 : 70}
                  tilt={-9}
                >
                  YOU ARE IN
                </Stamp>
              )}
            </Paper>
          )}
          <div className="cf-do">
            {can ? (
              <button
                type="button"
                className="btn gold big"
                disabled={busy}
                onClick={(e) =>
                  void press({ do: 'join', id: cup.id }, e.currentTarget).then((id) => {
                    if (id === null) return;
                    sound.play('yes');
                    joined(true);
                  })
                }
              >
                {busy ? 'One moment' : "I'm in"}
              </button>
            ) : (
              <a className="btn gold big" href={CUP_FRONT}>
                See who is in
              </a>
            )}
            {isIn && cup.does.includes('quit') && (
              <button
                type="button"
                className="cf-quiet"
                disabled={busy}
                onClick={(e) =>
                  void press({ do: 'quit', id: cup.id }, e.currentTarget).then(() => joined(false))
                }
              >
                Take me out
              </button>
            )}
            {can && (
              <a className="cf-quiet" href={CUP_FRONT}>
                How it is played
              </a>
            )}
            {said && (
              <p role="alert" className="cf-said">
                {said}
              </p>
            )}
          </div>
        </>
      )}
    >
      {({ w, slim }) => (
        <>
          <Title w={w} slim={slim}>
            {cupName(cup)}
          </Title>
          <p className="cf-lead" role="status">
            {many === 1
              ? `${isIn ? 'You are' : `${called(board, cup.players[0]?.who ?? cup.by)} is`} the first one in.`
              : many >= cup.most
                ? `All ${cup.most} places are taken.`
                : `${many} people are in${isIn ? ', and you are one of them' : ''}.`}{' '}
            {lack > 0 && `It takes ${lack} more to start.`}
          </p>
          <p className="cf-say">{played(cup.rules)}</p>
        </>
      )}
    </Banner>
  );
}

/* ------------------------------------------------------------------ it is on */

/** The matches people play right now, the furthest round first, yours before all of them. */
const nowOn = (board: DuelBoard, cup: CupView): CupMatch[] =>
  running(cup).sort(
    (x, y) => Number(isMine(board, y)) - Number(isMine(board, x)) || y.round - x.round || x.no - y.no,
  );
const isMine = (board: DuelBoard, m: CupMatch): boolean =>
  board.me !== null && (m.who.a === board.me || m.who.b === board.me);
/** Which round it is: the one the matches that are on belong to. */
function roundOf(cup: CupView): string {
  const open = cup.matches.filter((m) => m.at === null),
    first = open[0];
  if (!first) return 'It is on';
  if (first.part === 'final') return 'The final is on';
  if (cup.rules.lives === 2) return 'It is on';
  return first.name.startsWith('Round')
    ? `The ${first.name.toLowerCase()} is on`
    : `The ${first.name.toLowerCase()}s are on`;
}
/** Somebody's match, said to them: what they do next, and the word on the way there. */
function todo(board: DuelBoard, view: DuelView): { say: ReactNode; go: string } {
  const me = sideOf(view, board.me),
    them = me ? nameIn(board, view, other(me)) : '',
    can = (x: string) => (view.does as string[]).includes(x),
    time = view.until !== null && (
      <>
        {' '}
        <Left until={view.until} /> left.
      </>
    );
  if (can('answer'))
    return {
      say: (
        <>
          {them} says they won. Is that right?{time}
        </>
      ),
      go: 'Answer',
    };
  if (can('lock'))
    return {
      say: (
        <>
          {view.locked[me ? other(me) : 'a'] ? `${them} has picked. Now you.` : 'Both pick in secret.'}
          {time}
        </>
      ),
      go: 'Pick your champion',
    };
  if (can('say')) return { say: 'Play it, then one of you says who won.', go: 'Go to your match' };
  switch (view.step) {
    case 'pick':
      return {
        say: (
          <>
            You have picked. {them} still has to.{time}
          </>
        ),
        go: 'See your match',
      };
    case 'said':
      return {
        // "I lost" needs no yes, it counts a moment later
        say:
          view.said?.won !== me ? (
            `You said ${them} won.`
          ) : view.said?.by !== me ? (
            `${them} said you won.`
          ) : (
            <>
              You said you won. {them} has to say yes.{time}
            </>
          ),
        go: 'See your match',
      };
    case 'split':
      return { say: 'You do not agree on who won. Play it again, or ask a host.', go: 'Settle it' };
    default:
      return { say: 'A host decides who won.', go: 'See your match' };
  }
}
const SAY: Partial<Record<DuelView['step'], string>> = {
  pick: 'They are picking in secret.',
  play: 'The game is on.',
  said: 'The result is in. It has to be confirmed.',
  split: 'They do not agree on who won.',
  host: 'A host decides who won.',
};

function Running({ board, cup }: { board: DuelBoard; cup: CupView }) {
  const { me } = board,
    now = useServerNow(60_000),
    alive = cup.players.filter((p) => p.lives > 0).length,
    match = nowOn(board, cup)[0],
    mine = cupMine(board, cup, now),
    flags = useMemo(() => {
      const of = (x: boolean) =>
          cup.players
            .filter((p) => p.lives > 0 === x)
            .sort((p, q) => Number(q.who === me) - Number(p.who === me)),
        [on, gone] = [of(true), of(false)];
      return [...on.map(({ who }) => ({ who })), ...gone.map(({ who }) => ({ who, out: true }))];
    }, [cup.players, me]);
  return (
    <Banner
      board={board}
      name={cupName(cup)}
      no={cup.no}
      kind="on"
      flags={flags}
      who="Who is still in, and who is out"
      aside={match && (({ w, slim }) => <Fight board={board} match={match} w={w} slim={slim} />)}
      foot={
        <a className={cx('btn big', !(match && isMine(board, match)) && 'gold')} href={CUP_FRONT}>
          See the bracket
        </a>
      }
    >
      {({ w, slim }) => (
        <>
          <Title w={w} slim={slim}>
            {cupName(cup)}
          </Title>
          <p className="cf-lead">{roundOf(cup)}.</p>
          <p className="cf-say" role="status">
            {mine && `${mine.say} `}
            {alive === cup.players.length ? `All ${alive}` : `${alive} of ${cup.players.length}`} are still
            in.
          </p>
        </>
      )}
    </Banner>
  );
}
/** Two people on a scrap of paper: yours with what you have to do, else the one that matters most right now. */
function Fight({ board, match, w, slim }: { board: DuelBoard; match: CupMatch; w: number; slim: boolean }) {
  const view = match.duel === null ? undefined : board.duels[match.duel],
    mine = isMine(board, match),
    // you stand on the left of your own match
    sides: DuelSide[] = mine && match.who.b === board.me ? ['b', 'a'] : ['a', 'b'],
    is = view && mine ? todo(board, view) : null,
    pic = slim ? 84 : 104,
    room = Math.floor((w - 56 - pic) * 1);
  return (
    <Paper key={w} className="cf-fight" seed={57} rough={0.4}>
      <h3 className="cf-what">
        {!mine
          ? match.name
          : /^\w+ half/.test(match.name)
            ? `Your match: ${match.name.toLowerCase()}`
            : `Your ${match.name.toLowerCase()}`}
        {match.score.a + match.score.b > 0 && (
          <b>
            {match.score[sides[0] ?? 'a']}:{match.score[sides[1] ?? 'b']}
          </b>
        )}
      </h3>
      <ul>
        {sides.map((side, i) => {
          const who = match.who[side],
            pick = view?.picks?.[side],
            champ = pick ?? champOf(board, who);
          return (
            <li key={side} className={side === 'a' ? 'blue' : 'red'}>
              <Face
                champ={champ}
                size={pic}
                label={pick ? nameOf(pick) : undefined}
                now
                className="cf-face"
              />
              <span className="cf-name">
                <Fit w={room} size={slim ? 40 : 46} min={56} grow={1.2}>
                  {shout(who === board.me ? 'You' : called(board, who))}
                </Fit>
              </span>
              {i === 0 && <span className="only-read"> against </span>}
            </li>
          );
        })}
      </ul>
      <p className="cf-todo">
        {is
          ? is.say
          : view
            ? view.step === 'said' && !needsYes(view)
              ? 'The result is in.'
              : SAY[view.step]
            : ''}
      </p>
      {view && (
        <a className={mine ? 'btn gold big' : 'cf-link'} href={duelAt(view.id)}>
          {is ? is.go : 'See the match'}
        </a>
      )}
    </Paper>
  );
}

/* ------------------------------------------------------------------ somebody has it */

function Holder(props: { board: DuelBoard; cup: CupView; won: string }) {
  const [ref, w] = useWide(),
    slim = w > 0 && w < 700;
  return (
    <section ref={ref} className={cx('cf won', slim && 'slim')} aria-label="Who has the cup">
      {w > 0 && <Winner {...props} w={w} slim={slim} />}
    </section>
  );
}
function Winner({
  board,
  cup,
  won,
  w,
  slim,
}: {
  board: DuelBoard;
  cup: CupView;
  won: string;
  w: number;
  slim: boolean;
}) {
  const now = useServerNow(60_000),
    me = won === board.me,
    name = called(board, won),
    champ = champOf(board, won),
    [words, ww] = useRoom(w),
    [body, { w: bw, h: bh }] = useBox<HTMLDivElement>(),
    // they stand out over the upper edge of the banner by `up`, and end where its lower edge is torn
    pw = slim ? w : Math.round(Math.min(700, w * 0.46)),
    up = slim ? 56 : 92,
    ph = slim ? 262 : bh,
    size = slim ? 176 : Math.round(Math.min(330, w * 0.24));
  return (
    <div ref={body} className="cf-body">
      {bw > 0 && bh > 0 && (
        <Sheet w={bw} h={bh} sun={slim ? [w * 0.42, 130] : [pw * 0.44, bh * 0.36]} seed={41} />
      )}
      <div className="cf-hero" style={{ width: pw, height: slim ? ph : undefined }}>
        {bh > 0 && (
          <Bake
            w={pw}
            h={ph + up + 10}
            style={{ top: -up }}
            need={[cutFile(champ)]}
            on={[champ, bw, up]}
            label={`${name} as ${nameOf(champ)}`}
            draw={(g) => {
              g.translate(0, up);
              // a painting that stops above their head ends where the banner is torn
              const stops = endsOf(champ).t,
                top: Pt[] = stops
                  ? upper(bw, 41, -1)
                  : [
                      [-14, -up],
                      [bw + 14, -up],
                    ],
                end: Pt[] = slim
                  ? [
                      [bw + 14, ph + 20],
                      [-14, ph + 20],
                    ]
                  : lower(bw, bh, 41, -1);
              g.beginPath();
              trace(g, [...top, ...end]);
              g.clip();
              const room = {
                x0: 0,
                y0: stops ? -18 : 0,
                x1: pw - (slim ? 0 : 26),
                y1: ph + (slim ? 0 : 10),
              };
              put(g, champ, 'blue', room, slim ? [pw * 0.36, 82] : [pw * 0.4, ph * 0.33], slim ? 50 : 80, {
                air: up - 8,
                lift: 14,
              });
              // whatever of the picture is further right is torn off, along a line that goes on behind the cup
              const x = pw + (slim ? -4 : 10) - size * 0.5,
                foot = ph + (slim ? 14 : 46),
                off = tear(
                  [
                    [pw - 16, -up - 20],
                    [pw - 34, ph * 0.22],
                    [x + size * 0.27, foot - size * 0.8],
                    [x + size * 0.1, foot - size * 0.46],
                    [x, foot - size * 0.34],
                    [x, ph + 40],
                  ],
                  63,
                  0.7,
                );
              g.globalCompositeOperation = 'source-atop';
              g.strokeStyle = '#fffefa';
              g.lineWidth = slim ? 12 : 18;
              g.beginPath();
              for (const [a, b] of off) g.lineTo(a, b);
              g.stroke();
              g.globalCompositeOperation = 'destination-in';
              g.beginPath();
              trace(g, [...off, [-20, ph + 40], [-20, -up - 20]]);
              g.fill();
              if (!slim) return;
              // on a phone they go into the blue in printer's dots
              g.globalCompositeOperation = 'destination-out';
              dots(g, 0, ph - 96, pw, 110, 7, '#000', 0, 0.78);
            }}
          />
        )}
        <CupArt size={size} no={cup.no} tilt={9} className="cf-cup" />
      </div>
      <div ref={words} className="cf-words">
        {ww > 0 && (
          <>
            <h2 className="cf-title">
              <Fit w={ww} size={slim ? 84 : 176} min={56}>
                {shout(me ? 'The cup' : name)}
              </Fit>{' '}
              <Fit className="cf-gold" w={ww} size={slim ? 54 : 96} min={56}>
                {me ? 'IS YOURS' : 'HAS THE CUP'}
              </Fit>
            </h2>
            <p className="cf-say">
              {me ? 'You' : 'They'} won{' '}
              {cup.second === null
                ? cupName(cup)
                : `the final of ${cupName(cup)} against ${called(board, cup.second)}`}
              , {ago(now - cup.since)}. {`${cup.players.length}\u00a0people were in.`}
            </p>
            <div className="cf-do">
              {board.canCup && (
                <a className="btn gold big" href={CUP_NEW}>
                  Open the next one
                </a>
              )}
              <a className="cf-quiet" href={cupAt(cup.id)}>
                See the bracket
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ nobody has it */

function Nobody({ board }: { board: DuelBoard }) {
  return (
    <Banner
      board={board}
      name="The tournament"
      kind="never"
      foot={
        <a className="btn gold big" href={CUP_FRONT}>
          Open the first one
        </a>
      }
    >
      {({ w, slim }) => (
        <>
          <h2 className="cf-title">
            <Fit w={w} size={slim ? 60 : 150} min={56}>
              NOBODY
            </Fit>{' '}
            <Fit className="cf-gold" w={w} size={slim ? 44 : 104} min={56}>
              HAS IT YET
            </Fit>
          </h2>
          <p className="cf-say">
            The cup is for whoever wins a tournament. Everybody signs up with one tap, and the site draws who
            meets whom.
          </p>
        </>
      )}
    </Banner>
  );
}
