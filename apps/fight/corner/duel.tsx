// The Rift Duel in the small window, for the two who are in it, and for a host who has to decide. One thing at a time: the one that is due
// now. Which buttons there are says the board (data/duel.ts), nothing is worked out here. While nothing waits for whoever is looking there
// is no such side at all, and without duels on this server the window has never heard of it.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  askDuel,
  DUEL_WAYS,
  type DuelBoard,
  type DuelGame,
  type DuelSide,
  type DuelView,
  serverNow,
  useDuel,
  useServerNow,
} from '../data/duel';
import { CupArt } from '../duel/cup-kit';
import { cupAt, cupName, roundIn } from '../duel/cup-words';
import { CardArt, CardBack, champOf, Crown, Figure, Says, Stamp, usePress } from '../duel/kit';
import {
  BY,
  called,
  CARDS,
  duelAt,
  left,
  movedSay,
  nameIn,
  other,
  rankName,
  sideOf,
  titleName,
  WAYS,
  whoIs,
} from '../duel/words';
import { nameOf } from '../ui/face';
import { FaceOff, Strip } from '../ui/faceoff';
import { going, resting } from '../ui/kept';
import { cx, Line, type Side } from '../ui/kit';
import { Bake, sheet } from '../ui/paint';
import { shout, viewOf, type Size } from './bits';
import { behind, beside, cupOf, goesOn, nextUp, Prize, scored, Tag, unplayedBefore } from './cup-match';
import { toSite } from './open';
import { Fit, painted, Paper, Photo } from './pieces';
import './duel.css';

/* ------------------------------------------------------------------ what is due */

/** `called` they called me out · `lock` my champion is missing · `play` it is on · `lost` I said so, it counts in five seconds · `told` they said
 *  so · `claimed` I say I won · `answer` they say they won · `split` we do not agree · `host` a host decides it · `decide` I am that host ·
 *  `game` one game of a crown duel is over · `result` */
export type Kind =
  | 'called'
  | 'lock'
  | 'play'
  | 'lost'
  | 'told'
  | 'claimed'
  | 'answer'
  | 'split'
  | 'host'
  | 'decide'
  | 'game'
  | 'result';
/** The most urgent first. */
const ORDER: readonly Kind[] = [
  'lost',
  'told',
  'result',
  'game',
  'answer',
  'play',
  'claimed',
  'split',
  'lock',
  'called',
  'decide',
  'host',
];
export interface Due {
  kind: Kind;
  view: DuelView;
  /** Another one: something has happened since. */
  key: string;
}
const MIN = 60_000,
  DAY = 86_400_000,
  /** The game before this one stays for so long after it was first seen, a duel that went to a host for so long after that. */
  STAYS = 30 * MIN,
  ASKED = 10 * MIN,
  /** A Mirror for the crown goes straight on: for so long the window still shows how the last game went. */
  BETWEEN = 15_000,
  /** The next match of a cup is up and its clock runs: for so long the window still shows how the last one went. */
  READS = 90_000;
/** What has the window to itself as long as somebody has it in front of them: no news comes over it. */
export const HOLDS: readonly Kind[] = [
  'result',
  'game',
  'split',
  'answer',
  'lost',
  'told',
  'claimed',
  'play',
];

/** What this device has done with a result: when it first showed it, or 0 once somebody has put it away. */
const READ = 'kustom-duel-read',
  mind = globalThis as { __DUELREAD?: Record<string, number> };
export function read(): Record<string, number> {
  if (mind.__DUELREAD) return mind.__DUELREAD;
  try {
    mind.__DUELREAD = JSON.parse(localStorage.getItem(READ) ?? '{}') as Record<string, number>;
  } catch {
    mind.__DUELREAD = {};
  }
  return mind.__DUELREAD;
}
export function note(key: string, n: number): void {
  const all = Object.fromEntries(Object.entries({ ...read(), [key]: n }).slice(-120));
  mind.__DUELREAD = all;
  try {
    localStorage.setItem(READ, JSON.stringify(all));
  } catch {
    /* no storage: as long as this page is open */
  }
}
const game = (view: DuelView) => `${view.id}:${view.games.length}`;
/** A result nobody has put away yet. It stays until they do, for the day in which a revenge is open. */
const fresh = (view: DuelView, now: number) => {
  const at = read()[game(view)];
  return at !== 0 && now - view.since < DAY && (view.step === 'done' || at === undefined || now - at < STAYS);
};

/** They are through and the next match waits for them, and by now they have read how they got there. Or that one is being played already. */
const overtaken = (b: DuelBoard, view: DuelView, now: number) => {
  if (!view.cup) return false;
  const next = nextUp(b, view),
    at = next?.step === 'play' ? next.since : read()[game(view)];
  return (!!next && !!at && now - at > READS) || behind(b, view);
};

/** The other one wants it once more: that call-out is what the window shows from then on, not the win it answers. */
const answered = (b: DuelBoard, view: DuelView) =>
  Object.values(b.duels).some((x) => x.revenge === view.id && sideOf(x, b.me) === 'b');
function kindOf(b: DuelBoard, view: DuelView, now: number): Kind | null {
  const me = sideOf(view, b.me);
  if (!me) return view.does.includes('decide') ? 'decide' : null;
  if (view.step === 'done')
    return fresh(view, now) && !answered(b, view) && !overtaken(b, view, now) ? 'result' : null;
  // How the last game went, until they pick for the next one: once the next poster is up, that one needs a winner.
  // A Mirror has nothing to pick, so there it only stands for a moment.
  const between =
    view.step === 'pick'
      ? view.does.includes('lock')
      : view.step === 'play' && view.plays === 'mirror' && now - view.since < BETWEEN;
  if (view.games.length && between && fresh(view, now)) return 'game';
  switch (view.step) {
    case 'called':
      return view.does.includes('refuse') ? 'called' : null;
    case 'pick':
      return view.does.includes('lock') ? 'lock' : null;
    case 'play':
      return 'play';
    case 'said':
      if (!view.said) return null;
      if (view.said.by === me) return view.said.won === me ? 'claimed' : 'lost';
      return view.said.won === me ? 'told' : 'answer';
    case 'split':
      return 'split';
    case 'host':
      return now - view.since < ASKED ? 'host' : null;
    default:
      return null;
  }
}
/** Everything that is due for whoever is looking, the most urgent first. */
export function dues(b: DuelBoard | null, now = serverNow()): Due[] {
  if (!b?.me) return [];
  return [...new Set([...b.waits, ...b.open, ...b.news])]
    .flatMap((id): Due[] => {
      const view = b.duels[id],
        kind = view && kindOf(b, view, now);
      return kind ? [{ kind, view, key: `${game(view)}:${kind}:${view.again.join('')}` }] : [];
    })
    .sort(
      (x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind) || (x.view.until ?? 0) - (y.view.until ?? 0),
    );
}
/** The two are in the middle of it: nothing may move or sound by itself. Between two games of a crown duel too. */
export const duelling = (b: DuelBoard | null): boolean =>
  !!b?.me &&
  b.open.some((id) => {
    const view = b.duels[id];
    return (
      !!view &&
      sideOf(view, b.me) !== null &&
      (view.step === 'play' || view.step === 'said' || (view.step === 'pick' && view.games.length > 0))
    );
  });

/** What stands beside the word "Duel" at the foot of the window. */
export function word({ kind, view }: Due, me: string | null): string {
  const side = sideOf(view, me);
  switch (kind) {
    case 'called':
      return 'call-out';
    case 'lock':
      return 'your pick';
    case 'play':
      return scored(view) ? `${view.score.a}:${view.score.b}` : 'it is on';
    case 'lost':
    case 'told':
    case 'claimed':
      return 'one moment';
    case 'answer':
      return 'yes or no';
    case 'split':
      return 'and now?';
    case 'host':
      return 'a host';
    case 'decide':
      return 'decide';
    case 'game':
      return view.cup && side
        ? `${view.score[side]}:${view.score[other(side)]}`
        : `${view.score.a}:${view.score.b}`;
    default:
      return view.won === side ? 'you won' : 'you lost';
  }
}

/** The same for another duel that waits behind the one on screen, as a sentence. */
function waits(b: DuelBoard, { kind, view }: Due): string {
  const me = sideOf(view, b.me),
    they = nameIn(b, view, me ? other(me) : 'a'),
    it = view.cup ? 'match' : 'duel';
  switch (kind) {
    case 'called':
      return view.revenge ? `${they} wants revenge` : `${they} calls you out`;
    case 'lock':
      return view.cup ? `Your pick for ${roundIn(view.cup.name)} waits` : 'Your pick waits';
    case 'play':
      return `Your ${it} against ${they} is on`;
    case 'answer':
      return `${they} says they won`;
    case 'claimed':
      return `${they} has to say yes`;
    case 'split':
      return `${they} does not agree`;
    case 'host':
      return `A host decides your ${it}`;
    case 'decide':
      return `You decide a ${it}`;
    case 'game':
      return `Game ${view.games.length} against ${they} is over`;
    case 'result':
      return view.won === me ? `You beat ${they}` : `${they} beat you`;
    default:
      return `Your ${it} against ${they}`;
  }
}

/* ------------------------------------------------------------------ what every scene is made of */

/** The tournament this window shows, and how to turn to it (cup-side.tsx). */
export type Look = { id: string; turn: () => void } | null;
interface Scene extends Size {
  b: DuelBoard;
  view: DuelView;
  /** Which of the two is looking. `null`: a host who is not in it. */
  me: DuelSide | null;
  act: ReturnType<typeof usePress>;
  /** Its page on the site. */
  open: () => void;
  /** It has been read. */
  done: () => void;
  /** The bracket of this tournament, if this window has it itself. */
  look: Look;
}
export const COLOUR: Record<DuelSide, Side> = { a: 'blue', b: 'red' };
/** Whom somebody is shown as: what they play in this game, else what they do best with. */
const plays = ({ b, view }: Scene, side: DuelSide) => view.picks?.[side] ?? champOf(b, whoIs(view, side));
/** The same for the game that is over. */
export const played = (b: DuelBoard, view: DuelView, side: DuelSide) =>
  view.games.at(-1)?.picks?.[side] ?? champOf(b, whoIs(view, side));
/** "47 hours", again and again while it is on screen. */
function useLeft(until: number | null): string {
  const ms = (until ?? 0) - serverNow(),
    at = useServerNow(until === null ? 0 : ms < 3 * MIN ? 1000 : 20_000);
  return left((until ?? at) - at);
}

/** One person as wide as the window: their colour, their champion cut out of it, with the crown when they are the king. */
export function Hero({
  w,
  h,
  side,
  champ,
  at,
  r,
  crown,
  label,
  className,
}: Size & {
  side: Side;
  champ: string;
  at: [number, number];
  r: number;
  crown?: boolean;
  label: string;
  className?: string;
}) {
  return (
    <div className={cx('cr-duel-hero', className)} style={{ width: w, height: h }}>
      <Bake
        className="fill"
        w={w}
        h={h}
        on={[side, at.join()]}
        draw={(g) =>
          sheet(g, side, w, h, { x: at[0], y: at[1], step: Math.max(7, w / 46), fold: 0.2, n: 28 })
        }
      />
      <Who champ={champ} side={side} w={w} h={h} at={at} r={r} crown={crown} label={label} />
    </div>
  );
}
/** A champion cut out. One that has no painting yet hangs there as the photo everybody knows from picking. */
export function Who({
  champ,
  side,
  w,
  h,
  at,
  r,
  crown,
  label,
  className,
  style,
}: Size & {
  champ: string;
  side: Side;
  at: [number, number];
  r: number;
  crown?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  if (painted(champ))
    return (
      <Figure
        champ={champ}
        side={side}
        w={w}
        h={h}
        at={at}
        r={r}
        crown={crown}
        label={label}
        className={cx('cr-duel-who', className)}
        style={style}
      />
    );
  return (
    <div
      className={cx('cr-duel-who', className)}
      style={{ ...style, width: w, height: h }}
      role="img"
      aria-label={label}
    >
      <Photo champ={champ} x={at[0]} y={at[1] + r * 0.35} size={r * 2.7} />
      {crown && (
        <Crown
          w={r * 2}
          style={{ position: 'absolute', zIndex: 3, left: at[0] - r * 1.5, top: at[1] - r * 3 }}
        />
      )}
    </div>
  );
}
/** The sheet at the foot with the buttons on it. */
const Foot = ({ w, h, f, children }: Size & { f: number; children: ReactNode }) => (
  <Paper y={h - f} w={w} h={f} tone="ink" seed={15} className="cr-duel-foot">
    {children}
  </Paper>
);
/** One button. While the server has not answered it stands still, and a second press does nothing. */
function Do({
  children,
  gold,
  busy,
  note: small,
  label,
  onPress,
}: {
  children: string;
  gold?: boolean;
  busy?: boolean;
  note?: ReactNode;
  label?: string;
  onPress: (e: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      className={cx('cr-duel-do', gold && 'gold')}
      data-busy={busy || undefined}
      aria-busy={busy || undefined}
      aria-label={label}
      onClick={(e) => onPress(e.currentTarget)}
    >
      <b>{children}</b>
      {small && <span>{small}</span>}
    </button>
  );
}
/** What the server said when it did not take a press. */
const No = ({ said, y }: { said: string | null; y: number }) =>
  said ? (
    <p className="cr-duel-no" role="alert" style={{ bottom: y }}>
      {said}
    </p>
  ) : null;
/** One line that opens the duel on the site. It is as wide as the window and the only gold thing on it. */
export const LINE = (h: number) => Math.round(Math.max(76, Math.min(112, h * 0.18)));
function Open({ w, h, big, small, press }: Size & { big: string; small: string[]; press: () => void }) {
  const H = LINE(h);
  return (
    <button type="button" className="cm-call cr-duel-open" style={{ height: H }} onClick={press}>
      <Paper y={0} w={w} h={H} tone="gold" seed={71}>
        <span className="cm-lines">
          <Line size={(H * 0.4) / 0.74} min={50} max={115} style={{ textAlign: 'center' }}>
            {big}
          </Line>
          <Fit say={small} w={w - 28} size={Math.max(16, Math.min(20, H * 0.2))} weight={700} />
        </span>
      </Paper>
    </button>
  );
}

/* ------------------------------------------------------------------ the scenes */

/** Somebody calls you out: their poster over the whole window, the card they threw on it, and one line that leads to the answer. */
function Called({ w, h, b, view, open }: Scene) {
  const name = nameIn(b, view, 'a'),
    H = h - LINE(h) + 10,
    r = Math.min(w * 0.2, H * 0.155),
    cw = Math.min(w * 0.27, H * 0.24),
    time = useLeft(view.until),
    card = CARDS[view.card].name;
  return (
    <>
      <Hero
        w={w}
        h={H}
        side="blue"
        champ={champOf(b, view.a)}
        at={[w * 0.44, H * 0.33]}
        r={r}
        crown={view.king === 'a'}
        label={name}
      />
      <span className="cr-duel-card" style={{ right: w * 0.035, top: H * 0.045 }}>
        <CardArt card={view.card} w={cw} h={cw * 1.36} />
        <b>{card}</b>
      </span>
      <Strip
        side="blue"
        name={shout(name)}
        x={-10}
        y={H * 0.605}
        w={w + 20}
        h={H * 0.17}
        seed={51}
        tilt={-2.4}
        className="slam cr-d1"
      />
      <Strip
        side="blue"
        tone="ink"
        name={view.king === 'b' ? 'WANTS YOUR CROWN' : view.revenge ? 'WANTS REVENGE' : 'CALLS YOU OUT'}
        x={-10}
        y={H * 0.77}
        w={w + 20}
        h={H * 0.17}
        seed={57}
        tilt={-1.6}
        className="slam cr-d2 cr-duel-gold"
      />
      <Open
        w={w}
        h={h}
        big="OPEN THE DUEL"
        small={[`${card}. ${time} left to answer.`, `${time} left to answer.`]}
        press={open}
      />
    </>
  );
}

/** What there is to know before the champion for a match: the other one has theirs, how it stands, or what is played. */
function lockSay(b: DuelBoard, view: DuelView, side: DuelSide, card: string): string[] {
  const match = view.cup,
    they = other(side),
    name = nameIn(b, view, they);
  if (!match) return [];
  const up =
      match.lead && !view.games.length
        ? `${match.lead === side ? 'You start' : `${name} starts`} one game up.`
        : match.needs > 1
          ? `Game ${view.games.length + 1}${scored(view) ? `, ${view.score[side]}:${view.score[they]}` : ''}.`
          : null,
    locked = view.locked[they] ? `${name} is locked.` : null,
    how = view.games.length ? null : unplayedBefore(b, view);
  return [
    ...(how && !locked ? [how] : []),
    ...(locked && up ? [`${up} ${locked}`] : []),
    locked ?? up ?? `${cupName({ no: match.cup })}, ${card}.`,
    ...(locked ? ['They are locked.'] : [`${card}.`]),
  ];
}
/** Two cards on the wall, both face down: yours is still empty. */
function Lock({ w, h, b, view, me, open }: Scene) {
  const side = me ?? 'b',
    they = other(side),
    name = nameIn(b, view, they),
    H = h - LINE(h) + 10,
    cw = Math.min(w * 0.44, H * 0.5),
    time = useLeft(view.until),
    card = view.plays ?? view.card,
    won = (who: DuelSide) => view.games.filter((g) => g.won === who).length,
    about = `Game ${view.games.length + 1} for the crown${view.games.length ? `, ${won(side)}:${won(they)}` : ''}.`,
    match = view.cup,
    P = Math.min(w * 0.46, H * 0.46);
  return (
    <>
      <div className="dk-wall cr-duel-wall" />
      <span className="cr-duel-lay" style={{ right: w * 0.05, top: H * 0.07, rotate: '7deg' }}>
        <CardBack w={cw * 0.86} h={cw * 1.2} label={`The pick of ${name}`} />
        {view.locked[they] && (
          <Stamp w={cw * 0.8} h={cw * 0.26} tilt={-14} tone="#fffdf6" className="cr-duel-on">
            LOCKED
          </Stamp>
        )}
      </span>
      <span className="cr-duel-lay" style={{ left: w * 0.06, top: H * 0.12, rotate: '-6deg' }}>
        <CardBack w={cw} h={cw * 1.38} label="Your pick" />
      </span>
      {match && (
        <CupArt
          size={P}
          no={match.cup}
          tilt={4}
          label={cupName({ no: match.cup })}
          className="cr-cup-big"
          style={{ left: (w - P) / 2, top: H * 0.655 - P * 0.93 }}
        />
      )}
      <Strip
        side={COLOUR[side]}
        tone={match ? 'ink' : undefined}
        name={match ? shout(match.name) : 'YOUR PICK'}
        x={-10}
        y={H * 0.63}
        w={w * (match ? 0.8 : 0.66)}
        h={H * 0.12}
        seed={61}
        tilt={-2.4}
        className={cx('slam cr-d1', match && 'cr-duel-gold')}
      />
      <Strip
        side={COLOUR[they]}
        name={`AGAINST ${shout(name)}`}
        x={w * 0.08}
        y={H * 0.77}
        w={w * 0.95}
        h={H * 0.14}
        end={w - 9}
        seed={67}
        tilt={-1.4}
        className="slam cr-d2"
      />
      <Open
        w={w}
        h={h}
        big={card === 'choice' ? 'PICK FOR THEM' : 'LOCK YOUR CHAMPION'}
        small={
          match
            ? [...lockSay(b, view, side, CARDS[card].name).map((x) => `${x} ${time} left.`), `${time} left.`]
            : [
                `${view.locked[they] ? `${name} is locked.` : view.crown ? about : `${CARDS[card].name}.`} ${time} left.`,
                ...(view.crown ? [`${about} ${time} left.`] : []),
                `${time} left.`,
              ]
        }
        press={open}
      />
    </>
  );
}

/** The duel is on: the two of them, and under each of them the three ways to win. Everything stands still until somebody presses. */
function Play(s: Scene) {
  const { w, h, b, view, me, act, open } = s,
    [tapped, tap] = useState<string | null>(null),
    ph = Math.round(Math.max(44, Math.min(62, h * 0.094))),
    gap = Math.round(Math.max(9, Math.min(16, h * 0.022))),
    say = 40,
    F = 3 * ph + 3 * gap + say,
    T = h - F,
    crown = view.crown;
  return (
    <>
      <div className="cr-duel-stage" style={{ height: T + 12 }}>
        <FaceOff
          blue={{ name: shout(nameIn(b, view, 'a')), champ: plays(s, 'a') }}
          red={{ name: shout(nameIn(b, view, 'b')), champ: plays(s, 'b') }}
          seed={9}
          over={(x, y, tall) =>
            crown ? (
              <span className="cr-duel-score" style={{ left: x / 2, top: y * 0.03 }}>
                <Crown w={Math.min(76, x * 0.19)} tilt={-6} />
                <b>{`${view.score.a}:${view.score.b}`}</b>
              </span>
            ) : view.cup ? (
              <Prize m={view.cup} view={view} x={x} y={y} tall={tall} />
            ) : null
          }
        />
      </div>
      {me && view.quits === other(me) && (
        <button type="button" className="cr-duel-more cr-duel-more-low" onClick={open}>
          {`${nameIn(b, view, other(me))} wants to call it off`}
        </button>
      )}
      <Foot w={w} h={h} f={F}>
        {(['a', 'b'] as const).map((side) => (
          <div
            key={side}
            role="group"
            aria-label={side === me ? 'You won' : `${nameIn(b, view, side)} won, you lost`}
            className="cr-duel-ways"
            style={{ left: side === 'a' ? 0 : w / 2, width: w / 2, top: 0 }}
          >
            <Fit
              say={[side === me ? 'You won by' : 'They won by']}
              w={w / 2 - 20}
              size={19}
              className="cr-duel-by"
              style={{ height: say, lineHeight: say + 4 + 'px' }}
            />
            {DUEL_WAYS.map((way, i) => (
              <button
                key={way}
                type="button"
                className="cr-duel-way"
                data-on={tapped === side + way || undefined}
                data-busy={act.busy || undefined}
                style={{ top: say + i * (ph + gap), height: ph }}
                aria-label={`${side === me ? 'You' : nameIn(b, view, side)} won ${BY[way]}`}
                onClick={(e) => {
                  tap(side + way);
                  void act.press({ do: 'say', id: view.id, won: side, way }, e.currentTarget);
                }}
              >
                <Strip
                  side={COLOUR[side]}
                  name={WAYS[way].toUpperCase()}
                  x={13}
                  y={5}
                  w={w / 2 - 42}
                  h={ph - 10}
                  seed={71 + i * 3 + (side === 'a' ? 0 : 11)}
                />
              </button>
            ))}
          </div>
        ))}
      </Foot>
      <No said={act.said} y={F + 4} />
    </>
  );
}

/** Five seconds in which somebody can still say "wrong button". The clock is the one of the window this is in: the page behind it may be asleep. */
function useCount(ref: RefObject<Element | null>, until: number | null): number {
  const of = () => Math.max(0, Math.ceil(((until ?? 0) - serverNow()) / 1000)),
    [n, set] = useState(of);
  useEffect(() => {
    if (until === null) return;
    const v = viewOf(ref.current);
    let t = 0,
      tries = 0;
    const go = () => {
      const x = of();
      set(x);
      // it counts now, and the server knows it: ask until its answer is here
      if (x === 0 && until - serverNow() < -150 && tries++ < 6) void askDuel();
      t = v.setTimeout(go, x > 0 ? 200 : 900);
    };
    go();
    return () => v.clearTimeout(t);
  }, [until]);
  return n;
}
/** "I lost": nobody has to confirm that. It counts by itself, or it is taken back. The other one sees the same seconds without the button. */
function Lost(s: Scene) {
  const { w, h, b, view, me, act } = s,
    ref = useRef<HTMLDivElement>(null),
    n = useCount(ref, view.until),
    won = view.said?.won ?? 'a',
    mine = won === me,
    F = mine ? 92 : 150,
    H = h - F + 10,
    N = Math.round(Math.max(46, Math.min(78, h * 0.125))),
    r = Math.min(w * 0.2, H * 0.16);
  return (
    <div ref={ref} className="fill">
      <Hero
        w={w}
        h={H}
        side={COLOUR[won]}
        champ={plays(s, won)}
        at={[w * 0.36, Math.max(H * 0.35, view.cup ? 64 + r * 0.8 : 0)]}
        r={r}
        label={`${nameIn(b, view, won)} won`}
      />
      {view.cup && <Tag m={view.cup} />}
      <span className="cr-duel-count" style={{ right: w * 0.05, top: H * 0.1 }} aria-hidden>
        <Line
          key={n}
          size={Math.min(w * 0.42, H * 0.42) / 0.74}
          min={90}
          max={110}
          style={{ width: w * 0.3 }}
        >
          {String(n)}
        </Line>
      </span>
      <Won
        side={COLOUR[won]}
        who={`${mine ? 'YOU' : shout(nameIn(b, view, won))} WON`}
        way={view.said?.way ?? 'blood'}
        w={w}
        y={H - N * 1.94 - 14}
        n={N}
        still
      />
      <Foot w={w} h={h} f={F}>
        <div className="cr-duel-say" role="status">
          <b>{n > 0 ? `Counts in ${n} ${n === 1 ? 'second' : 'seconds'}` : 'It counts now'}</b>
          {mine && <span>{`${nameIn(b, view, other(won))} says so.`}</span>}
        </div>
        {!mine && (
          <div className="cr-duel-row">
            <Do
              gold
              busy={act.busy || n === 0}
              onPress={(e) => void act.press({ do: 'undo', id: view.id }, e)}
            >
              Undo
            </Do>
          </div>
        )}
      </Foot>
      <No said={act.said} y={F + 4} />
    </div>
  );
}

/** "I won": the other one has to say yes. */
function Claimed(s: Scene) {
  const { w, h, b, view, me, act } = s,
    won = me ?? 'a',
    they = nameIn(b, view, other(won)),
    F = 158,
    H = h - F + 10,
    r = Math.min(w * 0.21, H * 0.17),
    time = useLeft(view.until);
  return (
    <>
      <Hero
        w={w}
        h={H}
        side={COLOUR[won]}
        champ={plays(s, won)}
        at={beside(view.cup, w, [w * 0.5, H * 0.36], r)}
        r={r}
        label="You"
      />
      {view.cup && <Tag m={view.cup} />}
      <Strip
        side={COLOUR[won]}
        name="YOU SAY YOU WON"
        x={-10}
        y={H * 0.66}
        w={w + 20}
        h={H * 0.18}
        seed={51}
        tilt={-2.2}
      />
      <Foot w={w} h={h} f={F}>
        <div className="cr-duel-say" role="status">
          {view.cup ? (
            <>
              <Fit
                say={[`${they} has to say yes.`]}
                w={w - 32}
                size={21}
                weight={800}
                className="cr-cup-gold"
              />
              <Fit
                say={[
                  `${WAYS[view.said?.way ?? 'blood']}. Without an answer it counts in ${time}.`,
                  `Without an answer it counts in ${time}.`,
                  `No answer: it counts in ${time}.`,
                ]}
                w={w - 32}
                size={16}
                weight={600}
              />
            </>
          ) : (
            <>
              <b>{`${they} has to say yes.`}</b>
              <span>{`${WAYS[view.said?.way ?? 'blood']}. ${time} left.`}</span>
            </>
          )}
        </div>
        <div className="cr-duel-row">
          <Do busy={act.busy} onPress={(e) => void act.press({ do: 'undo', id: view.id }, e)}>
            Take it back
          </Do>
        </div>
      </Foot>
      <No said={act.said} y={F + 4} />
    </>
  );
}

/** They say they won. One question, two answers. */
function Answer(s: Scene) {
  const { w, h, b, view, act } = s,
    won = view.said?.won ?? 'a',
    name = nameIn(b, view, won),
    by = BY[view.said?.way ?? 'blood'],
    time = useLeft(view.until),
    // nobody waits for ever in a cup: there no answer is a yes, and that has to be read. A low window says it on the button
    line = !!view.cup && h >= 350,
    F = line ? 128 : 96,
    P = Math.round(Math.max(106, h * 0.26)),
    H = h - F - P + 24,
    r = Math.min(w * 0.2, H * 0.2);
  return (
    <>
      <Hero
        w={w}
        h={H}
        side={COLOUR[won]}
        champ={plays(s, won)}
        at={beside(view.cup, w, [w * 0.5, H * 0.42], r)}
        r={r}
        label={name}
      />
      {view.cup && <Tag m={view.cup} />}
      <Strip
        side={COLOUR[won]}
        name={shout(name)}
        x={-10}
        y={H * 0.72}
        w={w + 20}
        h={Math.min(66, H * 0.22)}
        seed={51}
        tilt={-2}
      />
      <Paper y={H - 14} w={w} h={P + 20} seed={33} className="cr-duel-ask">
        <h2 aria-label={`${name} says they won ${by}. Right?`}>
          <span style={{ width: w * 0.55 }}>
            <Line size={(P * 0.27) / 0.74} min={50} max={120}>
              SAYS THEY WON
            </Line>
            <Line size={(P * 0.27) / 0.74} min={50} max={120}>
              {`${by.toUpperCase()}.`}
            </Line>
          </span>
          <em style={{ width: w * 0.34 }}>
            <Line size={(P * 0.52) / 0.74} min={50} max={120}>
              RIGHT?
            </Line>
          </em>
        </h2>
      </Paper>
      <Foot w={w} h={h} f={F}>
        {line && (
          <div className="cr-duel-say cr-cup-until">
            <Fit
              say={[`Without an answer it counts in ${time}.`, `No answer: it counts in ${time}.`]}
              w={w - 28}
              size={16}
              weight={700}
            />
          </div>
        )}
        <div className="cr-duel-row cr-duel-tall">
          <Do
            gold
            busy={act.busy}
            label={`Yes, ${name} won`}
            note={view.cup && !line ? `by itself in ${time}` : undefined}
            onPress={(e) => void act.press({ do: 'answer', id: view.id, right: true }, e)}
          >
            Yes
          </Do>
          <Do
            busy={act.busy}
            label={`No, ${name} did not win`}
            onPress={(e) => void act.press({ do: 'answer', id: view.id, right: false }, e)}
          >
            No
          </Do>
        </div>
      </Foot>
      <No said={act.said} y={F + 4} />
    </>
  );
}

/** One says yes, the other no. Both can want to play it again, one of them can ask a host. */
function Split(s: Scene) {
  const { w, h, b, view, me, act } = s,
    they = me ? other(me) : 'b',
    name = nameIn(b, view, they),
    mine = !!me && view.again.includes(me),
    theirs = view.again.includes(they),
    F = 164,
    T = h - F + 12,
    S = Math.round(Math.min(54, T * 0.17));
  return (
    <>
      <div className="cr-duel-stage" style={{ height: T }}>
        <div className="cr-duel-under" style={{ top: S }}>
          <FaceOff
            blue={{ name: shout(nameIn(b, view, 'a')), champ: plays(s, 'a') }}
            red={{ name: shout(nameIn(b, view, 'b')), champ: plays(s, 'b') }}
            seed={9}
            over={(x, y, tall) =>
              view.cup ? <Prize m={view.cup} view={view} x={x} y={y} tall={tall} /> : null
            }
          />
        </div>
        <Strip
          side="red"
          tone="ink"
          name="YOU TWO DO NOT AGREE"
          x={-10}
          y={2}
          w={w + 20}
          h={S}
          seed={57}
          tilt={-1}
          className="cr-duel-gold"
        />
      </div>
      <Foot w={w} h={h} f={F}>
        <div className="cr-duel-say" role="status">
          <b>
            {theirs ? `${name} wants to play it again.` : mine ? 'You want to play it again.' : 'What now?'}
          </b>
          <span>
            {mine
              ? 'They have to want it too.'
              : theirs
                ? 'Or a host decides.'
                : 'Playing again needs both of you. Or a host decides.'}
          </span>
        </div>
        <div className="cr-duel-row">
          {view.does.includes('again') && (
            <Do gold busy={act.busy} onPress={(e) => void act.press({ do: 'again', id: view.id }, e)}>
              Play it again
            </Do>
          )}
          {view.does.includes('ask') && (
            <Do busy={act.busy} onPress={(e) => void act.press({ do: 'ask', id: view.id }, e)}>
              Ask a host
            </Do>
          )}
        </div>
      </Foot>
      <No said={act.said} y={F + 4} />
    </>
  );
}

/** Somebody has to decide it: a host opens it on the site, the two of them read that it is on its way. */
function Hosts(s: Scene) {
  const { w, h, b, view, me, open } = s,
    F = LINE(h),
    T = h - F + 12;
  return (
    <>
      <div className="cr-duel-stage" style={{ height: T }}>
        <FaceOff
          blue={{ name: shout(nameIn(b, view, 'a')), champ: plays(s, 'a') }}
          red={{ name: shout(nameIn(b, view, 'b')), champ: plays(s, 'b') }}
          seed={9}
          over={(x, y, tall) =>
            view.cup ? <Prize m={view.cup} view={view} x={x} y={y} tall={tall} /> : null
          }
        />
      </div>
      {me ? (
        <Foot w={w} h={h} f={F}>
          <div className="cr-duel-say" role="status">
            <b>A host decides who won.</b>
            <span>The result comes up here by itself.</span>
          </div>
        </Foot>
      ) : (
        <Open
          w={w}
          h={h}
          big="YOU DECIDE"
          small={[
            'They do not agree. You are a host, so you say who won.',
            'They do not agree. You say who won.',
          ]}
          press={open}
        />
      )}
    </>
  );
}

/** Who won, and under it how, in letters of the same size: that is half of the news, so it stands on a strip of its own and nothing lies on it. */
function Won({
  side,
  who,
  way,
  w,
  y,
  n,
  still,
}: {
  side: Side;
  who: string;
  way: DuelGame['way'];
  w: number;
  y: number;
  /** How high the upper one is. */
  n: number;
  still?: boolean;
}) {
  const m = Math.round(n * 0.94);
  return (
    <>
      <Strip
        side={side}
        name={who}
        x={-10}
        y={y}
        w={w + 20}
        h={n}
        seed={51}
        tilt={-1.8}
        className={cx(!still && 'slam cr-d1')}
      />
      <Strip
        side={side}
        tone="ink"
        name={BY[way].toUpperCase()}
        x={-10}
        y={y + n + 5}
        w={w + 20}
        h={m}
        seed={57}
        tilt={-1.2}
        className={cx('cr-duel-gold', !still && 'slam cr-d2')}
      />
    </>
  );
}

/** What changed hands with it, said to one of the two: "You are number one now.", "You took Giant Slayer from Bot." */
const changed = (b: DuelBoard, view: DuelView): string[] =>
  (view.outcome?.moved ?? []).flatMap((m) => {
    const mine = m.to !== null && m.to === b.me;
    // what the final did to the two of them says the sentence about the cup itself
    if (m.what === 'cup') return [];
    if (m.what !== 'title') {
      const what = m.what === 'crown' ? 'the king' : 'number one';
      return mine
        ? `You are ${what} now.`
        : m.to
          ? `${called(b, m.to)} is ${what} now.`
          : `${movedSay(b, m)}.`;
    }
    const title = titleName(m.title).replace(/^The /, '');
    if (mine) return m.from ? `You took ${title} from ${called(b, m.from)}.` : `You are the ${title} now.`;
    return m.from === b.me && m.to ? `${called(b, m.to)} took ${title} from you.` : `${movedSay(b, m)}.`;
  });
const WINS = ['', 'One win takes', 'Two wins take', 'Three wins take'];
/** It is decided: who won, how, and what it did. In a duel for the crown after every game, with the score so far, and so in a match over more than one. */
function Result(s: Scene) {
  const { w, h, b, view, me, act, open, done } = s,
    [asked, ask] = useState(false),
    last = view.games.at(-1),
    over = view.step === 'done',
    won = (over ? view.won : last?.won) ?? 'a',
    lost = other(won),
    mine = won === me,
    out = view.outcome,
    they = nameIn(b, view, me ? other(me) : lost),
    until = useLeft(view.revengeUntil),
    king = over && view.crown && (out?.moved.some((m) => m.what === 'crown') || view.king === won),
    n = view.games.length,
    match = view.cup,
    cup = cupOf(b, match?.id),
    // in a cup the first thing anybody wants to know is where it goes on
    goes = over && match ? goesOn(b, cup, match.no) : null,
    next = over ? nextUp(b, view) : null,
    time = useLeft(next?.until ?? null),
    prize =
      !!match && over && !!cup?.won && cup.won === whoIs(view, won) && cup.matches.at(-1)?.no === match.no,
    moved = over ? [...(goes ? [goes] : []), ...changed(b, view)] : [],
    // from the foot up: the buttons, the sheet with the numbers, how it was won, who won, and the rest is theirs
    F = 76,
    P = Math.round(Math.max(moved.length ? 126 : 106, Math.min(150, h * 0.205))),
    N = Math.round(Math.max(44, Math.min(74, h * 0.115))),
    Y = h - F - P - N * 1.94 - 6,
    H = Y + N,
    // a low window has no room for the sticker over whoever won: there the sentence under it says which match it was
    low = Y < 150;
  // a second win over the same person on one day counts half, a third nothing: that explains the number, so it comes before the joke
  const less =
      over && out && out.part < 1
        ? out.part
          ? 'The second win over the same person today. That counts half.'
          : 'The third win over the same person today. There are no points for that.'
        : null,
    big =
      over && out
        ? out.change
          ? `${mine ? '+' : '-'}${out.change}`
          : '0'
        : match && me
          ? `${view.score[me]}:${view.score[other(me)]}`
          : `${view.score.a}:${view.score.b}`,
    line =
      over && out && me
        ? `${out.points[me]} points now. ${out.up && mine ? 'New rank: ' : ''}${rankName(out.ranks[me])}.`
        : match
          ? `${WINS[match.needs]} ${roundIn(match.name)}.`
          : 'Two wins take the crown.',
    bracket = () => {
      if (!match) return;
      if (s.look?.id !== match.id) return toSite(cupAt(match.id));
      done();
      s.look.turn();
    };
  return (
    <>
      <Hero
        w={w}
        h={H}
        side={COLOUR[won]}
        champ={played(b, view, won)}
        at={[w * 0.36, Y * (king ? 0.7 : 0.5)]}
        r={Math.min(w * 0.18, Y * (king ? 0.2 : 0.25))}
        crown={king}
        label={`${nameIn(b, view, won)} as ${nameOf(played(b, view, won))}`}
      />
      {match && !low && <Tag m={match} style={{ '--low': `${Y - 66}px` } as CSSProperties} />}
      {match && low && !prize && Y > 56 && (
        <CupArt
          size={50}
          no={match.cup}
          tilt={6}
          label={`${match.name}, ${cupName({ no: match.cup })}`}
          className="cr-cup-low"
        />
      )}
      {prize && Y > 56 ? (
        <CupArt
          size={Math.min(w * 0.42, Y * 0.78)}
          no={match.cup}
          tilt={6}
          label={cupName({ no: match.cup })}
          className="cr-cup-big slam cr-d2"
          style={{
            left: w * 0.99 - Math.min(w * 0.42, Y * 0.78),
            top: Y - Math.min(w * 0.42, Y * 0.78) * 0.88,
          }}
        />
      ) : (
        <span className="cr-duel-down" style={{ left: w * 0.7, top: Y * 0.32 }}>
          <Photo
            champ={played(b, view, lost)}
            x={Math.min(w * 0.13, Y * 0.2)}
            y={Math.min(w * 0.13, Y * 0.2)}
            size={Math.min(w * 0.25, Y * 0.4)}
            tilt={9}
          />
        </span>
      )}
      <Paper y={h - F - P - 14} w={w} h={P + 24} seed={33} className="cr-duel-sum">
        <div className="cr-duel-big">
          <Line size={Math.min(64, P * 0.52) / 0.74} min={50} max={112} style={{ width: w * 0.27 }}>
            {big}
          </Line>
        </div>
        <div className="cr-duel-what">
          <Fit say={[line]} w={w * 0.62} size={18} weight={800} />
          <p>
            {moved.length > 0 && <b>{`${moved.slice(0, 2).join(' ')} `}</b>}
            {less ??
              (over && out ? moved.length < 2 && <Says board={b} view={view} /> : `Game ${n + 1} is next.`)}
          </p>
        </div>
      </Paper>
      <Won
        side={COLOUR[won]}
        who={`${mine ? 'YOU' : shout(nameIn(b, view, won))} WON${over ? '' : ` GAME ${n}`}`}
        way={last?.way ?? 'blood'}
        w={w}
        y={Y}
        n={N}
      />
      <Foot w={w} h={h} f={F}>
        {asked ? (
          <div className="cr-duel-row">
            <div className="cr-duel-say cr-duel-in" role="status">
              <b>{`${they} is called out.`}</b>
              <span>They have 48 hours to answer.</span>
            </div>
            <Do onPress={done}>Close</Do>
          </div>
        ) : (
          <div className="cr-duel-row">
            {view.does.includes('revenge') ? (
              <Do
                gold
                busy={act.busy}
                note={w < 370 ? `${until} left` : `open for ${until}`}
                onPress={(e) =>
                  void act.press({ do: 'revenge', id: view.id }, e).then((id) => {
                    if (id !== null) ask(true);
                  })
                }
              >
                Revenge
              </Do>
            ) : over && match ? (
              next ? (
                <Do
                  gold
                  note={`${time} left`}
                  onPress={() => {
                    done();
                    // where nobody picks, the next match is on already, and this window shows it
                    if (next.step === 'pick') toSite(duelAt(next.id));
                  }}
                >
                  {next.step !== 'pick'
                    ? 'Next match'
                    : w >= 420 && next.cup?.name === 'Final'
                      ? 'Lock for the final'
                      : 'Lock now'}
                </Do>
              ) : (
                <Do gold onPress={bracket}>
                  The bracket
                </Do>
              )
            ) : over ? null : view.does.includes('lock') ? (
              <Do
                gold
                note="on the site"
                onPress={() => {
                  done();
                  open();
                }}
              >{`Lock for game ${n + 1}`}</Do>
            ) : view.step === 'play' ? (
              <Do gold onPress={done}>{`On to game ${n + 1}`}</Do>
            ) : null}
            {over && match ? (
              next && <Do onPress={bracket}>{w < 400 ? 'Bracket' : 'The bracket'}</Do>
            ) : (
              <Do onPress={open} label="Open the duel on the site">
                {match ? 'The match' : 'The duel'}
              </Do>
            )}
            {over && <Do onPress={done}>Close</Do>}
          </div>
        )}
      </Foot>
      <No said={act.said} y={F + 4} />
      <p className="cr-duel-hear" role="status">
        {`${mine ? 'You' : nameIn(b, view, won)} won ${BY[last?.way ?? 'blood']}.`}
      </p>
    </>
  );
}

const SCENES: Record<Kind, (s: Scene) => ReactNode> = {
  called: Called,
  lock: Lock,
  play: Play,
  lost: Lost,
  told: Lost,
  claimed: Claimed,
  answer: Answer,
  split: Split,
  host: Hosts,
  decide: Hosts,
  game: Result,
  result: Result,
};
function One({ w, h, due, b, done, look }: Size & { due: Due; b: DuelBoard; done: () => void; look: Look }) {
  const act = usePress(),
    S = SCENES[due.kind];
  return (
    <S
      w={w}
      h={h}
      b={b}
      view={due.view}
      me={sideOf(due.view, b.me)}
      act={act}
      open={() => toSite(duelAt(due.view.id))}
      done={done}
      look={look}
    />
  );
}
/** The third side of the window. */
export function Duel({
  w,
  h,
  all,
  due,
  next,
  look,
}: Size & { all: Due[]; due: Due; next: (id: string | null) => void; look: Look }) {
  const b = useDuel(),
    ref = useRef<HTMLDivElement>(null),
    typed = useRef(0),
    key = useRef(due.key);
  // whoever goes through this with the keyboard finds the next question under their hands
  useEffect(() => {
    if (key.current === due.key) return;
    key.current = due.key;
    if (performance.now() - typed.current < 9000)
      ref.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [due.key]);
  useEffect(() => {
    if (due.kind === 'result' || due.kind === 'game')
      if (read()[game(due.view)] === undefined) note(game(due.view), serverNow());
  }, [due.key]);
  if (!b) return null;
  // the label leads to the next one every time, and after the last one to the first again
  const at = all.findIndex((x) => x.view.id === due.view.id),
    // the next match of a cup is on the button under how the last one went, so no label says it again
    after = due.kind === 'result' ? nextUp(b, due.view)?.id : undefined,
    more = [...all.slice(at + 1), ...all.slice(0, Math.max(0, at))].filter((x) => x.view.id !== after);
  return (
    <div
      ref={ref}
      className={cx(
        'cr-scene cr-duel',
        w < 370 && 'cr-duel-small',
        more.length > 0 &&
          (due.kind === 'result' || due.kind === 'game' ? 'cr-duel-has-more-r' : 'cr-duel-has-more'),
      )}
      onKeyDown={() => {
        typed.current = performance.now();
      }}
    >
      <One
        key={due.key}
        w={w}
        h={h}
        due={due}
        b={b}
        done={() => {
          note(game(due.view), 0);
          next(null);
        }}
        look={look}
      />
      {more.length > 0 && (
        <button
          type="button"
          className={cx(
            'cr-duel-more',
            (due.kind === 'result' || due.kind === 'game') && 'cr-duel-more-r',
            due.kind === 'split' && 'cr-duel-more-low',
          )}
          onClick={() => next(more[0]?.view.id ?? null)}
        >
          {`${more[0] ? waits(b, more[0]) : ''}${more.length > 1 ? ` and ${more.length - 1} more` : ''}`}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ when it comes up */

/** What has been up already, or was turned away. It holds as long as this page is open, also when the page starts again in place. */
const up = globalThis as { __DUELUP?: Set<string>; __DUELAT?: string | null; __CORNERS?: boolean };
const came = () => (up.__DUELUP ??= new Set());
/** Nobody types, picks or reads here: no hand has moved for a while, no word stands in the search field and no card lies open. */
const free = (e: Element | null) =>
  resting() > 15_000 &&
  !e?.querySelector('[role="dialog"]') &&
  !e?.querySelector<HTMLInputElement>('input[data-anywhere]')?.value;

/** What is due for whoever is looking. `turn` brings its side up by itself: at once in a window that has just been opened, later only when nobody is
 *  in the middle of something. A 5v5 always comes first (`idle` is false while one is going on). */
export function useDue(
  ref: RefObject<HTMLElement | null>,
  idle: boolean,
  shown: boolean,
  turn: () => void,
): { on: boolean; all: Due[]; due: Due | null; next: (id: string | null) => void; news: boolean } {
  const b = useDuel(),
    [, tidy] = useState(0),
    all = dues(b),
    due = all.find((x) => x.view.id === up.__DUELAT) ?? all[0] ?? null,
    key = due?.key ?? '';
  // a result does not stay for ever
  useServerNow(all.some((x) => x.kind === 'result' || x.kind === 'game' || x.kind === 'host') ? 30_000 : 0);
  useEffect(() => {
    up.__CORNERS = true;
    return () => {
      if (!going.aborted) up.__CORNERS = false;
    };
  }, []);
  useEffect(() => {
    if (!key) return;
    if (shown) {
      came().add(key);
      return;
    }
    if (!idle || came().has(key)) return;
    const v = viewOf(ref.current);
    let t = 0;
    const look = () => {
      if (free(ref.current)) turn();
      else t = v.setTimeout(look, 1000);
    };
    t = v.setTimeout(look, 1000);
    return () => v.clearTimeout(t);
  }, [key, idle, shown]);
  return {
    on: b !== null,
    all,
    due,
    news: !!due && !came().has(key),
    next: (id) => {
      up.__DUELAT = id;
      tidy((x) => x + 1);
    },
  };
}
/** The window is being opened and something is due: that is what it opens on. Not when the page only started again in place behind it. */
export const opensOn = (b: DuelBoard | null): boolean =>
  !up.__CORNERS && dues(b).some((x) => !came().has(x.key));
