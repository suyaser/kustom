// The page of a tournament. While people sign up it is a poster that fills with them, while it is on it is the bracket on the wall,
// and when it is over it belongs to whoever won it. `#duel/cup` is the one of now, `#duel/cup/<id>` a certain one.
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cupPlan } from '../../../packages/core/src/duel/cup-plan';
import {
  type CupMatch,
  type CupSpot,
  type CupView,
  type DuelBoard,
  type DuelBody,
  type DuelSide,
  missing,
  useDuel,
  useServerNow,
} from '../data/duel';
import { useNight } from '../night';
import { calm, Fit, Name, shout } from '../pages/fighters-kit';
import { bust, cutout, photo, plain, scrap, sun, type Tone, WEARS, within } from '../pages/tonight-press';
import { sound } from '../sound/sound';
import { Face, nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, type Side, torn, useBox } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, dots, folds, type G, paper, sheet, specks, trace } from '../ui/paint';
import { go } from '../ui/shell';
import { colour, put } from './callout';
import { Bracket, finalOf, type Light, useTurn, useWide, waySay, whatNow } from './cup-bracket';
import { CupArt } from './cup-kit';
import { EditCup, OpenCup } from './cup-open';
import { cupWhen } from './cup-time';
import {
  CUP_FRONT,
  CUP_NEW,
  cupAt,
  cupMine,
  cupName,
  cupStanding,
  decidedSay,
  needsYes,
  rulesOf,
  toGo,
} from './cup-words';
import { champOf, Left, Stamp, usePress } from './kit';
import { some } from './wall';
import { ago, called, cardOf, DUEL_FRONT, duelAt, left, nameIn, other, sideOf } from './words';
import './cup.css';

type Pt = [number, number];
const INK = '#0d0b0c',
  PAPER = '#fffdf6';

export function CupPage({ id }: { id: string | undefined }): ReactNode {
  const board = useDuel(),
    round = useNight().phase === 'on';
  if (!board) return null;
  const now = board.cup === null ? undefined : board.cups[board.cup],
    asks = id !== undefined && cupAt(id) === CUP_NEW,
    // whoever comes to open the next one sees only that, as long as they can
    opens = asks && board.canCup,
    // an old link leads to the one that takes sign-ups or is on
    going = now?.step === 'open' || now?.step === 'on' ? now : undefined,
    cup = opens ? undefined : id === undefined || asks ? newest(board) : (board.cups[id] ?? going),
    // nothing moves by itself while somebody plays
    still = round || board.open.some((one) => board.duels[one]?.step === 'play' && isMine(board, one));
  return (
    <div className={cx('dk-wall cu', cup?.step, still && 'still')}>
      <nav className="cu-back" aria-label="Back">
        <a href={DUEL_FRONT}>The Rift Duel</a>
        {id !== undefined && now && now !== cup && (
          <a href={CUP_FRONT}>{now.won ? 'The last tournament' : 'The tournament of now'}</a>
        )}
      </nav>
      {cup ? (
        <Cup key={cup.id} board={board} cup={cup} still={still} />
      ) : (
        <None board={board} lost={id !== undefined && !asks} />
      )}
    </div>
  );
}
const isMine = (board: DuelBoard, id: string): boolean => {
  const view = board.duels[id];
  return view !== undefined && board.me !== null && sideOf(view, board.me) !== null;
};
/** The one of now. When the last one was called off and none was ever won, that one: whoever was in it wants to know. */
const newest = (board: DuelBoard): CupView | undefined =>
  board.cup === null ? Object.values(board.cups).sort((x, y) => y.at - x.at)[0] : board.cups[board.cup];

interface Face_ {
  board: DuelBoard;
  cup: CupView;
  still: boolean;
}
function Cup(props: Face_) {
  const { cup } = props;
  if (cup.step === 'open') return <SignUps {...props} />;
  if (cup.step === 'on') return <Running {...props} />;
  if (cup.step === 'done' && cup.won !== null) return <Over {...props} won={cup.won} />;
  return <Off {...props} />;
}

/** Paper as big as what is on it. It keeps its size while the window has none, like when it is put away for a moment. */
function Sheet({
  tone = 'paper',
  seed,
  rough,
  under,
  className,
  children,
}: {
  tone?: Tone;
  seed: number;
  rough: number;
  /** An older sheet looks out from below it. */
  under?: boolean;
  className: string;
  children: ReactNode;
}) {
  const [ref, box] = useBox<HTMLDivElement>(),
    last = useRef(box);
  if (box.w > 0 && innerWidth > 200) last.current = box;
  const { w, h } = last.current,
    m = 24,
    M = 44;
  return (
    <div ref={ref} className={cx('dl-paper', className)}>
      {w > 0 && under && (
        <Bake
          w={w + M * 2}
          h={h + M * 2}
          on={[seed]}
          style={{ left: -M, top: -M }}
          draw={(g, W, H) => {
            g.translate(W / 2, H / 2);
            g.rotate(0.018);
            g.translate(-W / 2, -H / 2);
            scrap(g, W, H, { seed: seed + 9, tone: 'ink', m: M - 5, rough: 0.8 });
          }}
        />
      )}
      {w > 0 && (
        <Bake
          w={w + m * 2}
          h={h + m * 2}
          on={[tone, seed]}
          style={{ left: -m, top: -m }}
          draw={(g, W, H) => scrap(g, W, H, { seed, tone, m, rough })}
        />
      )}
      <div className="dl-paper-in">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ the crowd */

interface Place {
  /** `null`: the place that is kept for whoever looks. */
  who: string | null;
  champ: string;
  side: Side;
  x: number;
  y: number;
  r: number;
  z: number;
  /** How far they go down behind those in front, in heads. */
  down: number;
  /** The room for their name, and for a name of one long word, which has no place to go on in a second line. */
  tag: [number, number];
}
/** Whoever is in stands left and right of the cup and looks at it, those who came first in front. As many rows as make them
 *  biggest. `area`: as high as there is room for. */
function crowdOf(
  board: DuelBoard,
  cup: CupView,
  w: number,
  gap: number,
  area: number,
  slim: boolean,
): { list: Place[]; h: number; more: string[] } {
  const all: (string | null)[] = cup.players.map((p) => p.who),
    mine = board.me !== null && all.includes(board.me),
    // whoever is not in yet has a place already, cut out of black paper
    free = !mine && all.length < cup.most && (cup.does.includes('join') || missing() !== null),
    line = mine ? [board.me, ...all.filter((who) => who !== board.me)] : free ? [null, ...all] : all,
    shown = slim ? line.slice(0, 8) : line,
    more = line.slice(shown.length).filter((who): who is string => who !== null),
    region = slim ? w - 12 : (w - gap) / 2 - 22,
    a = slim ? shown.length : Math.ceil(shown.length / 2);
  let best = { r: 0, rows: 1, per: 1, step: region };
  for (let rows = 1; rows <= Math.min(a, 5); rows++) {
    const per = Math.ceil(a / rows),
      wide = per - 1 + (rows > 1 ? 0.5 : 0),
      // shoulders go behind each other, faces and names never do
      r = Math.min(
        region / (wide * 2.35 + (slim ? 2.8 : 2.6)),
        (area - 40 - 30 * (rows - 1)) / (3.75 + 2.2 * (rows - 1)),
        slim ? 44 : 78,
      );
    if (r > best.r + 0.5)
      best = { r, rows, per, step: wide ? Math.min((region - r * (slim ? 2.8 : 2.6)) / wide, r * 2.9) : 0 };
  }
  const { r, rows, per, step } = best,
    pitch = r * 2.2 + 30,
    top = r * 2.3,
    tag = Math.round(slim ? Math.min(66, step - 16) : Math.max(64, r * 2.05 - 10)),
    long = Math.round(slim ? Math.min(92, step * 2 - tag - 6) : Math.max(88, tag));
  const list = shown.map((who, i): Place => {
    const k = slim ? i : Math.floor(i / 2),
      row = Math.floor(k / per),
      col = k % per,
      many = Math.min(per, a - row * per),
      left = slim ? col < many / 2 : i % 2 === 0,
      off = r * 1.2 + (col + (row % 2 ? 0.5 : 0)) * step,
      x = slim ? w / 2 + (col - (many - 1) / 2) * step : left ? w / 2 - gap / 2 - off : w / 2 + gap / 2 + off;
    return {
      who,
      champ: champOf(board, who ?? board.me),
      side: left ? 'blue' : 'red',
      x,
      y: top + (rows - 1 - row) * pitch,
      r,
      z: (rows - row) * 10 + per - col,
      down: 2.6 + (row * pitch) / r,
      tag: [tag, long],
    };
  });
  return { list, more, h: top + (rows - 1) * pitch + r * 1.3 + 40 };
}
/** One of the crowd: head and shoulders, cut out close, so that nobody hides the face beside them. `shape`: only black paper. */
function paintOne(
  g: G,
  champ: string,
  side: Side,
  w: number,
  h: number,
  at: Pt,
  r: number,
  seed: number,
  down: number,
  shape: boolean,
): void {
  const riot = photo(champ),
    art = META[champ],
    // a painting that ends close under the face: the scissors end there too, else the face would slide down behind the others
    deep = !riot && art?.cut?.includes('b') ? (1.5 * (art.h - art.face[1])) / art.face[2] : down,
    crop = bust(at, r, seed, riot ? 1.42 : 1.95, riot ? 1.75 : 2.35, deep < down ? deep : down + 1),
    p = riot
      ? plain(champ, at, r)
      : within(champ, side, w, h, at, r, deep < down ? at[1] + deep * r : h, crop);
  if (!p) return;
  if (!shape) {
    cutout(g, champ, p, { lift: Math.max(5, r * 0.14), crop });
    return;
  }
  // the rim the scissors leave, and the black paper on it
  for (let i = 0; i < 12; i++) {
    g.save();
    g.translate(Math.cos(i * 0.5236) * 4.5, Math.sin(i * 0.5236) * 4.5);
    cutout(g, champ, p, { lift: 0, crop, ink: PAPER });
    g.restore();
  }
  cutout(g, champ, p, { lift: 0, crop, ink: INK });
}
/** Their picture, as soon as it is their turn: the names stand from the first moment on. */
function One({
  place: { who, champ, side, x, r, z, down },
  w,
  h,
  at,
}: {
  place: Place;
  w: number;
  h: number;
  at: Pt;
}) {
  const paint = useTurn(who === null);
  return paint ? (
    <Bake
      w={w}
      h={h}
      style={{ zIndex: z }}
      need={[cutFile(champ)]}
      on={[champ, who === null, r, h]}
      draw={(g) => paintOne(g, champ, side, w, h, at, r, x | 0, down, who === null)}
    />
  ) : null;
}
function Crowd({ board, list, mine }: { board: DuelBoard; list: Place[]; mine: string | null }) {
  const known = useRef<Set<string | null> | null>(null),
    ref = useRef<HTMLUListElement>(null),
    key = list.map((p) => p.who ?? '').join();
  // whoever comes while the page is open steps into their place
  useLayoutEffect(() => {
    const was = known.current,
      now = list.map((p) => p.who);
    known.current = new Set(now);
    if (!was || calm()) return;
    for (const [i, who] of now.entries())
      if (who !== null && !was.has(who))
        ref.current?.children[i]?.animate(
          [
            { transform: 'translateY(46px) scale(.86)', opacity: 0 },
            { transform: 'translateY(-7px) scale(1.04)', opacity: 1, offset: 0.7 },
            { transform: 'none' },
          ],
          { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' },
        );
  }, [key]);
  return (
    <ul ref={ref} className="cu-crowd" aria-label="Who is in">
      {list.map((place) => {
        const { who, x, y, r, down, tag } = place,
          w = Math.round(r * 5),
          h = Math.round(r * (3 + down)),
          at: Pt = [w / 2, r * 3],
          name = who === null ? 'You?' : called(board, who),
          long = name.length > 9 && !/\s|\p{Ll}\p{Lu}/u.test(name);
        return (
          <li key={who ?? 'you'} style={{ left: x - w / 2, top: y - at[1], width: w, height: h }}>
            <One place={place} w={w} h={h} at={at} />
            <span
              className={cx('cu-name', who !== null && who === mine && 'me', who === null && 'you')}
              style={{ top: at[1] + r * 1.24, rotate: `${(((x * 7) | 0) % 5) - 2}deg` }}
            >
              <Name w={tag[long ? 1 : 0]} h={26} least={14}>
                {name}
              </Name>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ it takes sign-ups */

/** The torn lower end of the poster, `o` below or above it. */
const footOf = (w: number, h: number, o: number): Pt[] => torn(w + 20, h - 6 + o, -20, h - 24 + o, 61, 0.8);
/** Two sheets, blue and red, torn where they meet, from one end of the wall to the other. The light comes from behind the cup. */
function paintPoster(g: G, w: number, h: number, light: Pt, step: number, between: number | null): void {
  const d = g.getTransform().a || 1,
    foot = (o: number): Pt[] => footOf(w, h, o),
    // where the title is one line, they meet between its two words
    top = between ?? w * 0.53,
    gap = between === null ? 1 : 0.4,
    middle = (o: number, s: number): Pt[] =>
      torn(top + o * gap, -30, w * (between === null ? 0.47 : 0.5) + o * gap, h + 30, s, 0.9 * gap);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 18 * d;
  g.shadowOffsetY = 8 * d;
  g.fillStyle = PAPER;
  g.beginPath();
  trace(g, [[-20, -40], [w + 20, -40], ...foot(8)]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [[-20, -40], [w + 20, -40], ...foot(0)]);
  g.clip();
  for (const side of ['blue', 'red'] as const) {
    g.save();
    g.beginPath();
    trace(
      g,
      side === 'blue'
        ? [[-40, -40], ...middle(-5, 17), [-40, h + 40]]
        : [[w + 40, -40], ...middle(5, 23), [w + 40, h + 40]],
    );
    g.clip();
    sheet(g, side, w, h, { x: light[0], y: light[1], n: 44, step, fold: 0.3, wear: 0.24 });
    g.restore();
  }
  dots(g, -20, h * 0.7, w + 40, h * 0.32, step, INK, 0, 0.7);
  g.restore();
}

function SignUps({ board, cup }: Face_) {
  const [ref, w] = useWide<HTMLElement>(),
    [edits, edit] = useState<'on' | 'saved' | null>(null),
    slim = w > 0 && w < 700,
    size = Math.round(slim ? Math.min(250, w * 0.6) : Math.min(500, w * 0.35)),
    gap = slim ? 0 : size * 0.58,
    // the letters, and under them the crowd. Whoever has a low window has the button on the first screen all the same.
    head = slim ? 132 : 66 + Math.min(148, w * 0.1),
    many = cup.players.length,
    room = slim
      ? 250
      : Math.max(330, Math.min(470, innerHeight - 60 - head - 250)) + Math.max(0, many - 14) * 9,
    { list, h, more } = useMemo(
      () => crowdOf(board, cup, w, gap, room, slim),
      [board, cup, w, gap, room, slim],
    ),
    feet = slim ? head + size * 0.33 + h : head + Math.max(h, size * 0.72),
    H = Math.round(feet + 44),
    stands = slim ? head + size * 0.84 : feet,
    // the crowd is cut off along the same line as the poster
    ends = useMemo(
      () =>
        `polygon(${[[-60, -600], [w + 60, -600], [w + 60, H - 6], ...footOf(w, H, 0), [-60, H - 24]]
          .map(([x = 0, y = 0]) => `${x.toFixed(1)}px ${(y - feet + h).toFixed(1)}px`)
          .join()})`,
      [w, H, feet, h],
    );
  return (
    <>
      <section ref={ref} className={cx('cu-open', slim && 'slim')} aria-label={cupName(cup)}>
        {w > 0 && (
          <>
            <div className="cu-poster" style={{ height: H }}>
              <Bake
                w={w}
                h={H + 34}
                on={[w, H, stands]}
                draw={(g) =>
                  paintPoster(
                    g,
                    w,
                    H,
                    [w / 2, stands - size * 0.5],
                    slim ? 7 : 11,
                    slim ? 16 + (w - 32) * (cup.no > 9 ? 0.375 : 0.415) : null,
                  )
                }
              />
              <Title
                no={cup.no}
                w={w - (slim ? 32 : 72)}
                gap={slim ? 0 : size * 0.74}
                size={slim ? 104 : Math.min(200, Math.round(w * 0.139))}
              />
              <CupArt
                size={size}
                no={cup.no}
                className="cu-cup"
                style={{ left: w / 2 - size * 0.485, top: stands - size * 0.892 }}
              />
              <div className="cu-stand" style={{ top: feet - h, height: h, clipPath: ends }}>
                <Crowd board={board} list={list} mine={board.me} />
              </div>
            </div>
            <Join board={board} cup={cup} slim={slim} w={w} edits={edits} edit={edit} />
            {edits === 'on' && cup.does.includes('edit') && (
              <EditCup cup={cup} onDone={(saved) => edit(saved ? 'saved' : null)} />
            )}
            {more.length > 0 && (
              <div className="cu-more">
                <p>And {some(more.length, 'more').replace(/s$/, '')}:</p>
                <ul>
                  {more.map((who) => (
                    <li key={who}>
                      <Face champ={champOf(board, who)} size={36} />
                      {called(board, who)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
      <List board={board} cup={cup} />
    </>
  );
}
/** "RIFT CUP 1": in one line, or in two halves with room for the cup between them. */
function Title({ no, w, gap = 0, size }: { no: number; w: number; gap?: number; size: number }) {
  return (
    <h1 className={cx('cu-title', gap > 0 && 'halves')} aria-label={`Rift Cup ${no}`}>
      {gap > 0 ? (
        <>
          <Fit w={(w - gap) / 2} size={size} min={60}>
            RIFT
          </Fit>
          <Fit w={(w - gap) / 2} size={size} min={60}>
            {`CUP ${no}`}
          </Fit>
        </>
      ) : (
        <Fit w={w} size={size} min={56}>
          {`RIFT CUP ${no}`}
        </Fit>
      )}
    </h1>
  );
}

/** White paper under the poster: when, how it is played, and the button. */
function Join({
  board,
  cup,
  slim,
  w,
  edits,
  edit,
}: {
  board: DuelBoard;
  cup: CupView;
  slim: boolean;
  w: number;
  /** Whoever runs it is changing it, or has just done so. */
  edits: 'on' | 'saved' | null;
  edit: (to: 'on' | null) => void;
}) {
  const { press, busy, said } = usePress(),
    pen = useRef<HTMLButtonElement>(null),
    was = useRef(edits),
    [fresh, joined] = useState(false),
    soon = cup.until !== null && cup.until - Date.now() < 200_000,
    now = useServerNow(soon ? 1000 : 15_000),
    { me } = board,
    many = cup.players.length,
    isIn = me !== null && cup.players.some((p) => p.who === me),
    /** I opened it. */
    mine = me !== null && cup.by === me,
    can = cup.does.includes('join') || (!isIn && missing() !== null && many < cup.most),
    lack = cup.least - many,
    when = cup.until === null ? null : cupWhen(cup.until, now);
  // the sheet is folded away again: back to the button it came from
  useEffect(() => {
    if (was.current === 'on' && edits !== 'on') {
      pen.current?.focus({ preventScroll: true });
      pen.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
    }
    was.current = edits;
  }, [edits]);
  return (
    <Sheet className="cu-band" seed={74} rough={0.6}>
      <div className="cu-when">
        {when && cup.until !== null && (
          <>
            <Fit w={slim ? w - 72 : Math.min(500, w * 0.36)} size={slim ? 62 : 96} min={56}>
              {shout(`In ${left(cup.until - now)}`)}
            </Fit>
            <p>
              {many < cup.least ? 'It can start ' : 'It starts '}
              {when.day.replace(/^To/, 'to')} at {when.time}.
            </p>
            {cup.edited && (
              <p>
                {called(board, cup.edited.by)} changed it {ago(now - cup.edited.at)}.
              </p>
            )}
          </>
        )}
        <p role="status">
          {many === 1
            ? `${isIn ? 'You are' : `${called(board, cup.players[0]?.who ?? cup.by)} is`} the first one in.`
            : many >= cup.most
              ? `All ${cup.most} places are taken.`
              : isIn
                ? `You are in, with ${many - 1} more.`
                : `${many} are in.`}{' '}
          {lack > 0 && `It takes ${lack} more to start.`}
        </p>
      </div>
      <div className="cu-do">
        {can ? (
          <button
            type="button"
            className="btn gold cu-in"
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
          isIn && (
            <Stamp className={cx(fresh && 'land')} w={slim ? 236 : 300} h={slim ? 78 : 96} tilt={-4}>
              YOU ARE IN
            </Stamp>
          )
        )}
        {(isIn || mine || cup.does.includes('edit')) && (
          <div className="cu-tools">
            {(isIn || mine) && <Invite cup={cup} />}
            {cup.does.includes('edit') && (
              <button
                ref={pen}
                type="button"
                className="btn"
                aria-expanded={edits === 'on'}
                onClick={() => edit(edits === 'on' ? null : 'on')}
              >
                {edits === 'on' ? 'Stop editing' : 'Edit the tournament'}
              </button>
            )}
            {edits === 'saved' && <p role="status">Saved. This is how it is played now.</p>}
          </div>
        )}
        {((isIn && cup.does.includes('quit')) || (mine && cup.does.includes('stop'))) && (
          <div className="cu-out">
            {isIn && cup.does.includes('quit') && (
              <button
                type="button"
                className="cu-quiet"
                disabled={busy}
                onClick={(e) =>
                  void press({ do: 'quit', id: cup.id }, e.currentTarget).then(() => joined(false))
                }
              >
                {busy ? 'One moment' : 'Take me out'}
              </button>
            )}
            {/* whoever opened it looks for this here, not at the end of the page */}
            {mine && cup.does.includes('stop') && (
              <Sure
                busy={busy}
                say="The list is gone, and nobody plays. Whoever is in reads that it is off."
                yes="Call it off"
                onYes={(e) => void press({ do: 'stop', id: cup.id }, e)}
              >
                Call the tournament off
              </Sure>
            )}
          </div>
        )}
        {said && (
          <p role="alert" className="cu-said">
            {said}
          </p>
        )}
      </div>
      {edits !== 'on' && <Rules cup={cup} />}
    </Sheet>
  );
}
/** One line for the group chat. The Discord channel hears of a tournament by itself, nobody is pinged and no other chat hears of it. */
function Invite({ cup }: { cup: CupView }) {
  const [done, set] = useState<'copied' | 'by hand' | null>(null),
    link = `${location.origin}${location.pathname}${CUP_FRONT}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Rift Cup ${cup.no} is open. Sign up with one tap: ${link}`);
      set('copied');
    } catch {
      // the browser does not let a page copy: they do it themselves
      set('by hand');
    }
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => void copy()}>
        Copy the invite link
      </button>
      <p role="status">
        {done === 'copied' ? 'Copied. Send it to your group chat.' : done === 'by hand' ? link : ''}
      </p>
    </>
  );
}
/** How it is played, in plain words. */
const Rules = ({ cup }: { cup: CupView }) => (
  <dl className="cu-rules">
    {rulesOf(cup.rules).map(({ what, name, rule }) => (
      <div key={what}>
        <dt>{what}</dt>
        <dd>
          <b>{name}.</b> {rule}
        </dd>
      </div>
    ))}
  </dl>
);

/* ------------------------------------------------------------------ what whoever runs it can do */

/** A press that cannot be taken back: the same place asks once more. */
function Sure({
  children,
  say,
  yes,
  busy,
  onYes,
  className,
}: {
  children: string;
  say: string;
  yes: string;
  busy: boolean;
  onYes: (from: Element) => void;
  className?: string;
}) {
  const [open, set] = useState(false),
    first = useRef<HTMLButtonElement>(null),
    back = useRef<HTMLButtonElement>(null),
    was = useRef(false);
  useEffect(() => {
    if (open) first.current?.focus();
    else if (was.current) back.current?.focus();
    was.current = open;
  }, [open]);
  return open ? (
    <div className="cu-sure" role="group" aria-label={children}>
      <p>{say}</p>
      <button
        ref={first}
        type="button"
        className="btn red"
        disabled={busy}
        onClick={(e) => onYes(e.currentTarget)}
      >
        {busy ? 'One moment' : yes}
      </button>
      <button type="button" className="btn" disabled={busy} onClick={() => set(false)}>
        No
      </button>
    </div>
  ) : (
    <button ref={back} type="button" className={cx('cu-quiet', className)} onClick={() => set(true)}>
      {children}
    </button>
  );
}
/** Sends one press after the other for a list of buttons. `at`: which one the server is answering, or said no to. */
function useOne() {
  const { press, busy, said } = usePress(),
    [at, set] = useState('');
  return {
    busy,
    at,
    said,
    send: (key: string, body: DuelBody, from: Element, cue: 'yes' | 'set' | null = 'set') => {
      set(key);
      return press(body, from).then((id) => {
        if (id !== null && cue) sound.play(cue);
        return id;
      });
    },
  };
}

/** While people sign up: the list, for whoever runs it. */
function List({ board, cup }: { board: DuelBoard; cup: CupView }) {
  const { send, busy, said, at } = useOne(),
    can = (x: CupView['does'][number]) => cup.does.includes(x),
    lack = cup.least - cup.players.length,
    hand = can('move'),
    plan = useMemo(() => cupPlan(cup.players.length, cup.rules.lives), [cup.players.length, cup.rules.lives]);
  if (!can('stop')) return null;
  const whoAt = (seed: number) => cup.players[seed - 1]?.who ?? null;
  /** Whom somebody with this number meets first, out of the empty bracket. */
  const meets = (seed: number): string => {
    const inIt = ({ a, b }: CupSpot) => [a, b].flatMap((from) => ('seed' in from ? [from.seed] : [])),
      first = plan.find((spot) => inIt(spot).includes(seed)),
      foe = first ? whoAt(inIt(first).find((one) => one !== seed) ?? 0) : null;
    if (foe) return `Meets ${called(board, foe)} first.`;
    const next = plan.find(
        ({ part, a, b }) => part !== 'down' && [a, b].some((from) => 'won' in from && from.won === first?.no),
      ),
      from = next && [next.a, next.b].find((one) => !('won' in one && one.won === first?.no)),
      before = from && 'won' in from ? plan.find((spot) => spot.no === from.won) : undefined,
      them = before ? inIt(before).flatMap((one) => whoAt(one) ?? []) : [];
    if (them.length === 2)
      return `Waits for the winner of ${them.map((one) => called(board, one)).join(' against ')}.`;
    return them[0]
      ? `Meets ${called(board, them[0])} first, a round later.`
      : 'Goes through the first round.';
  };
  return (
    <section className="cu-run" aria-label="You run it">
      <Sheet className="cu-sheet" seed={91} rough={0.5} under>
        <h2>{cup.by === board.me ? 'You run it' : 'You are a host'}</h2>
        <p>
          {hand
            ? 'Put the list in order. The first and the last on it meet first, the first two at the very end.'
            : 'It starts by itself when the time is up, or as soon as you say so.'}
        </p>
        <ol className={cx('cu-list', hand && 'hand')}>
          {cup.players.map(({ who }, i) => (
            <li key={who}>
              {hand && <b>{i + 1}</b>}
              <Face champ={champOf(board, who)} size={40} />
              <span className="cu-list-name">
                {called(board, who)}
                {hand && <i>{meets(i + 1)}</i>}
              </span>
              {hand && (
                <span className="cu-list-move">
                  <button
                    type="button"
                    disabled={busy || i === 0}
                    aria-label={`${called(board, who)} one up`}
                    onClick={(e) =>
                      void send(who, { do: 'move', id: cup.id, who, to: i - 1 }, e.currentTarget, null)
                    }
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    disabled={busy || i === cup.players.length - 1}
                    aria-label={`${called(board, who)} one down`}
                    onClick={(e) =>
                      void send(who, { do: 'move', id: cup.id, who, to: i + 1 }, e.currentTarget, null)
                    }
                  >
                    Down
                  </button>
                </span>
              )}
              {can('kick') && who !== board.me && (
                <Sure
                  busy={busy}
                  say={`${called(board, who)} is taken off the list. They can sign up again.`}
                  yes="Take them out"
                  onYes={(e) => void send(who, { do: 'kick', id: cup.id, who }, e)}
                >
                  Take out
                </Sure>
              )}
            </li>
          ))}
        </ol>
        {said && (
          <p role="alert" className="cu-said">
            {said}
          </p>
        )}
        <div className="cu-run-end">
          {can('start') ? (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={(e) => void send('start', { do: 'start', id: cup.id }, e.currentTarget)}
            >
              {busy && at === 'start' ? 'Starting it' : `Start it now with ${cup.players.length}`}
            </button>
          ) : (
            lack > 0 && <p>It takes {lack} more before you can start it.</p>
          )}
          <Sure
            busy={busy}
            say="The list is gone, and nobody plays. Whoever is in reads that it is off."
            yes="Call it off"
            onYes={(e) => void send('stop', { do: 'stop', id: cup.id }, e)}
          >
            Call the tournament off
          </Sure>
        </div>
      </Sheet>
    </section>
  );
}

/** While it is on: what a host decides. Closed until somebody needs it. */
function Hosts({ board, cup }: { board: DuelBoard; cup: CupView }) {
  const { send, busy, said } = useOne(),
    [ask, set] = useState<{ no: number; won: string | null } | null>(null),
    puts = cup.matches.filter((match) => match.puts),
    kick = cup.does.includes('kick'),
    stop = cup.does.includes('stop'),
    waits = (match: CupMatch) => match.duel !== null && board.duels[match.duel]?.step === 'host',
    first = puts.filter(waits),
    rest = puts.filter((match) => !waits(match)),
    asked = first.length > 0,
    alive = cup.players.filter((p) => p.lives > 0 && p.who !== board.me);
  if (!puts.length && !kick && !stop) return null;
  const puttings = (match: CupMatch): ReactNode => {
    const at = ask?.no === match.no ? ask : null,
      name = at?.won ? called(board, at.won) : null;
    return (
      <li key={match.no}>
        <p>
          <b>{match.name}</b>{' '}
          {match.how === null
            ? `${called(board, match.who.a)} against ${called(board, match.who.b)}.${waits(match) ? ' They do not agree.' : ''}`
            : decidedSay(board, match)}
        </p>
        {at ? (
          <div className="cu-sure" role="group" aria-label="Are you sure?">
            <p>
              {name
                ? `${name} ${match.part === 'final' ? 'gets the cup' : 'goes through'} by your word. What they have played in it counts for nothing on the ladder.`
                : `Neither of them ${match.part === 'final' ? 'gets the cup' : 'goes through'}.`}
            </p>
            <button
              type="button"
              className="btn red"
              disabled={busy}
              onClick={(e) =>
                void send(
                  `${match.no}`,
                  { do: 'put', id: cup.id, no: match.no, won: at.won },
                  e.currentTarget,
                ).then((id) => id !== null && set(null))
              }
            >
              {busy ? 'One moment' : name ? `Yes, ${name}` : 'Yes, neither'}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => set(null)}>
              No
            </button>
          </div>
        ) : (
          <span className="cu-puts">
            {(['a', 'b'] as const).map((side) => {
              const who = match.who[side],
                // nothing to say about whoever is through already. Unless they gave up since: then they are back in.
                there =
                  match.won === side &&
                  cup.players.some((one) => one.who === who && (one.lives > 0 || cup.won === who));
              return (
                who !== null &&
                !there && (
                  <button
                    key={side}
                    type="button"
                    className={side}
                    onClick={() => set({ no: match.no, won: who })}
                  >
                    {called(board, who)} goes through
                  </button>
                )
              );
            })}
            {(match.how === null || match.won !== null) && (
              <button type="button" onClick={() => set({ no: match.no, won: null })}>
                Neither of them
              </button>
            )}
          </span>
        )}
      </li>
    );
  };
  return (
    <section className="cu-run" aria-label="For hosts">
      <Sheet className="cu-sheet" seed={95} rough={0.5} under>
        <details open={asked}>
          <summary>
            <h2>{asked ? 'A match waits for your word' : 'For hosts'}</h2>
            <span>
              {list([
                puts.length > 0 && (cup.step === 'done' ? 'correct a match' : 'put somebody through'),
                kick && alive.length > 0 && 'take somebody out',
                stop && 'call it off',
              ])}
            </span>
          </summary>
          {asked && <ul className="cu-matches">{first.map(puttings)}</ul>}
          {asked && rest.length > 0 && <h3>Any other match</h3>}
          {rest.length > 0 && <ul className="cu-matches">{rest.map(puttings)}</ul>}
          {kick && alive.length > 0 && (
            <>
              <h3>Take somebody out</h3>
              <ul className="cu-list">
                {alive.map(({ who }) => (
                  <li key={who}>
                    <Face champ={champOf(board, who)} size={40} />
                    <span className="cu-list-name">{called(board, who)}</span>
                    <Sure
                      busy={busy}
                      say={`${called(board, who)} is out for good. Whoever they play goes through.`}
                      yes="Take them out"
                      onYes={(e) => void send(who, { do: 'kick', id: cup.id, who }, e)}
                    >
                      Take out
                    </Sure>
                  </li>
                ))}
              </ul>
            </>
          )}
          {said && (
            <p role="alert" className="cu-said">
              {said}
            </p>
          )}
          {stop && (
            <div className="cu-run-end">
              <Sure
                busy={busy}
                say="Every match that is on stops, and nobody gets the cup."
                yes="Call it off"
                onYes={(e) => void send('stop', { do: 'stop', id: cup.id }, e)}
              >
                Call the tournament off
              </Sure>
            </div>
          )}
        </details>
      </Sheet>
    </section>
  );
}
/** "Put somebody through, take somebody out or call it off" */
const list = (all: (string | false)[]): string => {
  const real = all.filter((x): x is string => !!x),
    text = real.length > 1 ? `${real.slice(0, -1).join(', ')} or ${real.at(-1)}` : (real[0] ?? '');
  return `${text.slice(0, 1).toUpperCase()}${text.slice(1)}.`;
};

/* ------------------------------------------------------------------ it is on */

function useLight(): Light {
  const [kept, set] = useState<string | null>(null),
    [at, point] = useState<string | null>(null);
  return useMemo(
    () => ({ who: at ?? kept, kept, point, keep: (who) => set((was) => (was === who ? null : who)) }),
    [at, kept],
  );
}
/** How high the bracket may be, so that the title and all of it are on one screen where that is possible. */
function useTallWall(): number {
  const ask = () => Math.round(Math.max(540, Math.min(800, innerHeight - 356))),
    [h, set] = useState(ask);
  useEffect(() => {
    const f = () => set(ask());
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);
  return h;
}
function Running({ board, cup, still }: Face_) {
  const [ref, w] = useWide<HTMLDivElement>(),
    light = useLight(),
    tall = useTallWall(),
    slim = w > 0 && w < 760,
    two = cup.rules.lives === 2,
    way = (
      <Way who={slim || two ? null : light.who}>
        {light.who && !slim && !two ? waySay(board, cup, light.who) : how(cup)}
      </Way>
    );
  return (
    <>
      <div
        ref={ref}
        className={cx('cu-on', slim && 'slim', two && 'two', w >= 1100 && 'roomy')}
        style={{ '--line': `${Math.min(156, w * 0.106) * 0.74}px` } as CSSProperties}
      >
        {w > 0 && (
          <>
            <Title
              no={cup.no}
              w={two && !slim ? w * 0.72 : w}
              size={slim ? 104 : Math.min(156, w * 0.106)}
              gap={slim || two ? 0 : w * 0.27}
            />
            <Mine board={board} cup={cup} />
            {!slim && way}
            <Bracket board={board} cup={cup} light={light} tall={tall} still={still} clear={w < 1240} />
            {slim && way}
            {(slim || two) && <Told board={board} cup={cup} light={light} />}
          </>
        )}
      </div>
      {cup.does.includes('quit') && <GiveUp cup={cup} />}
      <Hosts board={board} cup={cup} />
    </>
  );
}
/** Whose way is lit, in words. While nobody is, how it is played. */
const Way = ({ who, children }: { who: string | null; children: string }) => (
  <p className={cx('cu-way', who !== null && 'lit')} role="status">
    {children}
  </p>
);
/** Where the bracket is higher than the window: the words come along at its lower edge. */
const Told = ({ board, cup, light: { who } }: { board: DuelBoard; cup: CupView; light: Light }) => (
  <p className="cu-told" role="status">
    {who && <span>{waySay(board, cup, who)}</span>}
  </p>
);
/** How it is played, as short as it goes, over the bracket. */
function how(cup: CupView): string {
  const [lives, card, games] = rulesOf(cup.rules);
  return [
    lives?.rule,
    `${card?.name}: ${card?.rule}`,
    games?.rule,
    cup.rules.lives === 2 && 'Whoever comes into the final unbeaten starts it one game up.',
  ]
    .filter(Boolean)
    .join(' ');
}
/** One sentence about what is next for whoever looks, and the way there. */
function Mine({ board, cup }: { board: DuelBoard; cup: CupView }) {
  const now = useServerNow(20_000),
    mine = cupMine(board, cup, now),
    view = mine?.duel ? board.duels[mine.duel] : undefined,
    to = view ? duelAt(view.id) : null,
    asked = view?.said && view.does.includes('answer') ? nameIn(board, view, view.said.by) : null;
  return (
    <Sheet className={cx('cu-mine', to && 'hot')} tone={to ? 'gold' : 'paper'} seed={63} rough={0.4}>
      <p role="status">
        {asked ? `${asked} says they won. Is that right?` : mine ? mine.say : cupStanding(board, cup, now)}
      </p>
      {view && to && (
        <>
          {view.until !== null && (view.step !== 'said' || needsYes(view)) && (
            <span>
              <Left until={view.until} /> left.
            </span>
          )}
          <a className="btn" href={to}>
            {whatNow(view)}
          </a>
        </>
      )}
      {!mine && toGo(cup) > 0 && missing() === null && <span>You are not in this one.</span>}
    </Sheet>
  );
}
function GiveUp({ cup }: { cup: CupView }) {
  const { send, busy, said } = useOne();
  return (
    <div className="cu-giveup">
      <Sure
        busy={busy}
        say="You are out for good, and whoever you play goes through."
        yes="Give up"
        onYes={(e) => void send('quit', { do: 'quit', id: cup.id }, e, null)}
      >
        Give up in this tournament
      </Sure>
      {said && (
        <p role="alert" className="cu-said">
          {said}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ it is over */

function Over({ board, cup, won, still }: Face_ & { won: string }) {
  const [ref, w] = useWide<HTMLDivElement>(),
    light = useLight(),
    tall = useTallWall(),
    now = useServerNow(60_000),
    low = w < 760 || cup.rules.lives === 2,
    last = finalOf(cup);
  return (
    <>
      <div ref={ref} className="cu-over">
        {w > 0 && <Winner board={board} cup={cup} won={won} last={last} w={w} ago={ago(now - cup.since)} />}
        <h2 className="cu-h">How it went</h2>
        <Way who={low ? null : light.who}>
          {waySay(board, cup, (low ? null : light.who) ?? won, low || light.who === null)}
        </Way>
        {w > 0 && <Bracket board={board} cup={cup} light={light} tall={tall} still={still} clear />}
        {low && <Told board={board} cup={cup} light={light} />}
      </div>
      <Hosts board={board} cup={cup} />
      <Next board={board} cup={cup} />
    </>
  );
}
/** Night-black paper with gold rays: whoever won it, as big as it goes, and the cup beside them. */
function Winner({
  board,
  cup,
  won,
  last,
  w,
  ago: when,
}: {
  board: DuelBoard;
  cup: CupView;
  won: string;
  last: CupMatch;
  w: number;
  ago: string;
}) {
  const slim = w < 760,
    // second and third stand beside the letters, or in a row of their own
    beside = w >= 1080,
    champ = champOf(board, won),
    name = called(board, won),
    // under the letters there is room for one or two sentences and for whoever came next
    h = slim ? 470 : Math.round(Math.min(690, Math.max(560, innerHeight - 190))),
    r = slim ? 58 : Math.min(112, h * 0.165),
    x = slim ? w * 0.36 : w * 0.3,
    y = slim ? 150 : h * 0.37,
    size = slim ? 214 : Math.round(Math.min(480, w * 0.35, h * 0.74)),
    side: DuelSide | null = last.won,
    foe = side ? last.who[other(side)] : null,
    air = 40,
    rest = [
      ...(cup.second === null ? [] : [{ who: cup.second, say: 'Second' }]),
      ...cup.third.map((who) => ({ who, say: 'Third' })),
    ].slice(0, 3),
    small = Math.round(Math.min(124, w * 0.088)),
    letters = slim
      ? w - 28
      : w - 34 - (beside && rest.length ? 26 + 44 + rest.length * (small + 26) + 32 : 40);
  return (
    <section className={cx('cu-won', slim && 'slim')} aria-label={`${name} won ${cupName(cup)}`}>
      <div className="cu-won-pic" style={{ height: h }}>
        <Bake
          w={w + 48}
          h={h + air + 24}
          style={{ left: -24, top: -air }}
          need={[cutFile(champ), ...WEARS]}
          on={[champ, w, h]}
          label={`${name} as ${nameOf(champ)}`}
          draw={(g) => {
            const d = g.getTransform().a || 1,
              foot = (o: number): Pt[] => torn(w + 20, h - 8 + o, -20, h - 24 + o, 44, 0.8),
              top = (o: number): Pt[] => torn(-20, 14 - o, w + 20, 4 - o, 47, 0.7);
            g.translate(24, air);
            g.save();
            g.shadowColor = 'rgba(0,0,0,.6)';
            g.shadowBlur = 18 * d;
            g.shadowOffsetY = 8 * d;
            g.fillStyle = PAPER;
            g.beginPath();
            trace(g, [...top(7), ...foot(8)]);
            g.fill();
            g.restore();
            g.save();
            g.beginPath();
            trace(g, [...top(0), ...foot(0)]);
            g.clip();
            g.fillStyle = '#1d1517';
            g.fillRect(-30, -10, w + 60, h + 30);
            sun(
              g,
              slim ? w * 0.5 : w * 0.42,
              y + r * 0.6,
              Math.hypot(w, h),
              34,
              'rgba(255,198,41,.66)',
              0.05,
            );
            dots(g, -20, 0, w + 40, h, slim ? 6 : 11, INK, 0.1, 0.7);
            paper(g, w + 40, h + 20, 0.4);
            specks(g, w + 40, h + 20, 0.16);
            folds(g, w + 40, h + 20, 0.3);
            g.restore();
            g.save();
            g.beginPath();
            trace(g, [[-20, -air], [w + 20, -air], ...foot(0)]);
            g.clip();
            put(g, champ, 'blue', { x0: 0, y0: 6, x1: slim ? w * 0.86 : w * 0.62, y1: h }, [x, y], r, {
              air: air - 6,
              lift: 16,
            });
            // further down they go into the black, and there stand the letters
            dots(g, -20, h * 0.5, w + 40, h * 0.52, slim ? 6 : 11, INK, 0, 1);
            g.restore();
          }}
        />
        <CupArt
          size={size}
          no={cup.no}
          tilt={8}
          className="cu-won-cup"
          style={
            slim ? { right: -14, top: 40 } : { left: w * 0.61 - size * 0.5, top: h * 0.61 - size * 0.892 }
          }
        />
        {beside && rest.length > 0 && (
          <ol className="cu-next" start={2}>
            {rest.map((one, i) => (
              <Runner
                key={one.who}
                board={board}
                {...one}
                s={i ? small : small + 32}
                side={i ? 'blue' : 'red'}
              />
            ))}
          </ol>
        )}
        <h1 className="cu-won-name">
          <Fit w={letters} size={slim ? 110 : 230} min={56}>
            {shout(name)}
          </Fit>{' '}
          <Fit w={letters} size={slim ? 48 : 74} min={56}>
            {`WON RIFT CUP ${cup.no}`}
          </Fit>
        </h1>
      </div>
      <Sheet className="cu-won-say" seed={68} rough={0.4}>
        <p>
          <b>
            {decidedSay(board, last).replace(
              /\.$/,
              foe !== null && last.how === 'played' ? ' in the final.' : '.',
            )}
          </b>{' '}
          {some(cup.players.length, 'person').replace('persons', 'people')} played for it, {when}.
        </p>
        <a href={cardOf(won)}>{board.me === won ? 'Your duel card' : `See ${name} on the ladder`}</a>
      </Sheet>
      {!beside && rest.length > 0 && (
        <ol className="cu-next under" start={2}>
          {rest.map((one, i) => (
            <Runner
              key={one.who}
              board={board}
              {...one}
              s={Math.round(Math.min(i ? 130 : 160, (w - 40) / rest.length - 14))}
              side={i ? 'blue' : 'red'}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
/** Whoever came second or third, on a scrap pasted over the edge of the poster. */
function Runner({
  board,
  who,
  say,
  s,
  side,
}: {
  board: DuelBoard;
  who: string;
  say: string;
  s: number;
  side: Side;
}) {
  const champ = champOf(board, who),
    up = s * 0.2;
  return (
    <li style={{ width: s }}>
      <span className="cu-snap" style={{ width: s, height: s }}>
        <Bake
          w={s + 40}
          h={s + up + 30}
          style={{ left: -20, top: -up }}
          need={[cutFile(champ)]}
          on={[champ]}
          draw={(g) => {
            colour(g, side, { x0: 20, y0: up, x1: 20 + s, y1: up + s }, [20 + s * 0.5, up + s * 0.4], s | 0);
            put(
              g,
              champ,
              side,
              { x0: 22, y0: up + 2, x1: 18 + s, y1: up + s - 2 },
              [20 + s * 0.5, up + s * 0.42],
              s * 0.2,
              { air: up - 4 },
            );
          }}
        />
      </span>
      <span className="cu-snap-name">
        <Name w={s + 6} h={30} poster least={14}>
          {called(board, who)}
        </Name>
      </span>
      <span className="cu-snap-say">{say}</span>
    </li>
  );
}
/** Under one that is over: the next one, and the ones before. */
function Next({ board, cup }: { board: DuelBoard; cup: CupView | null }) {
  const before = board.champions.filter((one) => one.cup !== cup?.id),
    [open, set] = useState(false),
    at = useRef<HTMLDivElement>(null),
    now = useServerNow(60_000),
    shown = open || cup === null;
  useEffect(() => {
    if (open) at.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  }, [open]);
  return (
    <>
      {board.canCup && (
        <div ref={at} className="cu-another">
          {shown ? (
            <OpenCup onDone={(id) => go(cupAt(id).slice(1))} />
          ) : (
            <button type="button" className="btn gold cu-in long" onClick={() => set(true)}>
              Open the next one
            </button>
          )}
        </div>
      )}
      {before.length > 0 && (
        <section className="cu-before" aria-labelledby="cu-before">
          <h2 id="cu-before" className="cu-h">
            Who won before
          </h2>
          <ol>
            {before.map((one) => {
              const inside = (
                <>
                  <b>{one.no}</b>
                  <Face champ={champOf(board, one.who)} size={64} />
                  <span className="cu-before-name">{called(board, one.who)}</span>
                  <span>
                    {one.players} played, {ago(now - one.at)}
                  </span>
                </>
              );
              return (
                <li key={one.cup}>
                  {board.cups[one.cup] ? (
                    <a
                      href={cupAt(one.cup)}
                      aria-label={`Rift Cup ${one.no}, won by ${called(board, one.who)}. See the bracket`}
                    >
                      {inside}
                    </a>
                  ) : (
                    <div>{inside}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ it never came to an end, or there is none */

function Off({ board, cup, still }: Face_) {
  const [ref, w] = useWide<HTMLDivElement>(),
    now = useServerNow(60_000),
    light = useLight(),
    slim = w > 0 && w < 760,
    low = slim || cup.rules.lives === 2,
    size = slim ? 200 : 300,
    played = cup.matches.length > 0;
  return (
    <>
      <div ref={ref} className={cx('cu-off', slim && 'slim')}>
        {w > 0 && (
          <>
            <Title no={cup.no} w={w} size={slim ? 104 : 190} />
            <div className="cu-off-mid">
              <CupArt size={size} no={cup.no} tilt={0} className="cu-off-cup" />
              <Sheet className="cu-mine" seed={71} rough={0.4}>
                {cup.step === 'off' && (
                  <Stamp w={slim ? 218 : 316} h={slim ? 72 : 100} tilt={-3}>
                    CALLED OFF
                  </Stamp>
                )}
                <p>{cupStanding(board, cup, now)}</p>
                <span>{ago(now - cup.since).replace(/^./, (c) => c.toUpperCase())}.</span>
              </Sheet>
            </div>
          </>
        )}
        {played && w > 0 && (
          <>
            <h2 className="cu-h">How far it came</h2>
            <Way who={low ? null : light.who}>
              {light.who && !low ? waySay(board, cup, light.who) : how(cup)}
            </Way>
            <Bracket board={board} cup={cup} light={light} still={still} clear />
            {low && <Told board={board} cup={cup} light={light} />}
          </>
        )}
      </div>
      <Hosts board={board} cup={cup} />
      <Next board={board} cup={cup.step === 'off' ? null : cup} />
    </>
  );
}
function None({ board, lost }: { board: DuelBoard; lost: boolean }) {
  if (lost)
    return (
      <div className="cu-none">
        <h1>That tournament is not here</h1>
        <p>Only the last few are kept with their brackets. It may also never have been one.</p>
        <a className="btn gold" href={CUP_FRONT}>
          The tournament of now
        </a>
      </div>
    );
  if (!board.canCup)
    return (
      <div className="cu-none">
        <CupArt size={300} />
        <h1>Nobody has the cup yet</h1>
        <p>
          Everybody signs up with one tap, the site draws who meets whom, and whoever is left at the end has
          the cup.
          {missing() === 'signin' && ' Sign in to open the first one.'}
        </p>
        <a className="btn gold" href={DUEL_FRONT}>
          Back to the Rift Duel
        </a>
      </div>
    );
  return (
    <>
      <h1 className="only-read">The tournament</h1>
      <Next board={board} cup={null} />
    </>
  );
}
