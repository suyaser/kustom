// The news of the Rift Duel, for everybody who has the window open. An ordinary duel is pasted over the lower half for a while. When something
// changed hands it takes the whole window: the crown flies from one head to the other. In a 5v5 lobby it is one line, during a round and during
// one's own duel it waits. Whoever opens the window later sees what they missed, once, the biggest first.
import {
  Component,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  type DuelBoard,
  type DuelMove,
  type DuelSide,
  type DuelView,
  sawNews,
  serverNow,
  unseen,
  useDuel,
  weight,
} from '../data/duel';
import { CupArt } from '../duel/cup-kit';
import { cupName, roundIn } from '../duel/cup-words';
import { champOf, Crown, crownSpot, Says } from '../duel/kit';
import {
  BY,
  called,
  DUEL_FRONT,
  duelAt,
  movedSay,
  nameIn,
  other,
  over,
  rankName,
  sideOf,
  titleName,
  titleValue,
  whoIs,
} from '../duel/words';
import { stand, useReady } from '../pages/tonight-press';
import type { Phase } from '../night';
import { once } from '../sound/evening';
import { nameOf } from '../ui/face';
import { Strip } from '../ui/faceoff';
import { cutFile, stamp } from '../ui/fighter';
import { resting } from '../ui/kept';
import { cx, torn, type Side } from '../ui/kit';
import { Bake, ready, sheet, trace } from '../ui/paint';
import { calm, placeIn, shout, stock, viewOf, type Size } from './bits';
import { cupOf, matchSay } from './cup-match';
import { COLOUR, duelling, note, played, read, Who } from './duel';
import { toSite } from './open';
import { Fit, painted, Paper, Photo } from './pieces';

/* ------------------------------------------------------------------ when, and which */

/** One thing on screen: a duel, or how many more there are. */
type Item = { view: DuelView } | { more: number };
const told = (id: string) => `told:${id}`,
  /** How long it stays, and how long a result of one's own has the window to itself. */
  STAYS = { change: 9000, duel: 12_000, line: 9000 },
  OWN = 15_000,
  AFTER = 20_000;
/** Whoever is looking has just become the king, or has just won a cup. */
const crowned = (b: DuelBoard, view: DuelView) =>
  b.me !== null &&
  !!view.outcome?.moved.some((m) => (m.what === 'crown' || m.what === 'cup') && m.to === b.me);
/** What this device has not shown yet. The two of a duel have its result in front of them, so for them it is no news. Only a new king sees their own
 *  crown fly first, and whoever wins a cup sees it come: it is the best moment there is. */
const queue = (b: DuelBoard): DuelView[] =>
  unseen(b).filter(
    (view) =>
      read()[told(view.id)] === undefined &&
      (view.won === null || sideOf(view, b.me) === null || crowned(b, view)),
  );
/** A match of the tournament that changed nothing but the bracket. */
const inBracket = (b: DuelBoard, view: DuelView) => !!view.cup && !crowned(b, view) && !theChange(b, view);
/** One's own result has just come up, or somebody has just called: that is read first. */
const justMine = (b: DuelBoard) =>
  [...b.news, ...b.open].some((id) => {
    const view = b.duels[id];
    return (
      !!view &&
      (view.won !== null || view.step === 'called') &&
      sideOf(view, b.me) !== null &&
      serverNow() - view.since < OWN
    );
  });
/** Nobody is in the middle of something in this window. */
const rests = (e: Element | null) =>
  resting() > 1500 &&
  !e?.closest('.corner')?.querySelector('[role="dialog"]') &&
  !e?.closest('.corner')?.querySelector<HTMLInputElement>('input[data-anywhere]')?.value;

/** News that breaks is no news: the window goes on without it. */
export class Quietly extends Component<{ children: ReactNode }, { broke: boolean }> {
  override state = { broke: false };
  static getDerivedStateFromError() {
    return { broke: true };
  }
  override componentDidCatch(e: unknown) {
    console.error('fight: the news of a duel broke', e);
  }
  override render() {
    return this.state.broke ? null : this.props.children;
  }
}

export function DuelNews({
  w,
  h,
  bar,
  phase,
  scene,
  held,
  bracket,
}: Size & {
  bar: number;
  phase: Phase;
  scene: string;
  /** Somebody has their own result in front of them: it stays until they put it away, and nothing comes over it. */
  held: boolean;
  /** The bracket of the tournament is in front: how a match of it went shows there by itself, so nothing is pasted over it for that. */
  bracket: boolean;
}) {
  const b = useDuel(),
    ref = useRef<HTMLDivElement>(null),
    [item, show] = useState<Item | null>(null),
    [read5, setRead] = useState(false),
    more = useRef(0),
    first = useRef(true),
    mine = !!b && duelling(b),
    // the draw and the round have the window to themselves, and so has somebody's own duel
    king =
      !!b &&
      ((!!item && 'view' in item && crowned(b, item.view)) || queue(b).some((view) => crowned(b, view))),
    wait =
      !b || mine || (held && !king) || phase === 'on' || phase === 'teams' || (phase === 'over' && !read5),
    big = phase === 'quiet' || phase === 'over';
  // the result of a 5v5 is read first
  useEffect(() => {
    setRead(false);
    if (phase !== 'over') return;
    const v = viewOf(ref.current),
      t = v.setTimeout(() => setRead(true), AFTER);
    return () => v.clearTimeout(t);
  }, [scene]);
  useEffect(() => {
    if (wait && item) show(null);
  }, [wait]);
  // the bracket itself has just told everybody how that match went
  useEffect(() => {
    if (!b || !bracket) return;
    for (const view of queue(b)) if (inBracket(b, view)) note(told(view.id), 1);
  }, [b, bracket]);
  useEffect(() => {
    if (!b || wait || item) return;
    if (!more.current && !queue(b).length) return;
    const v = viewOf(ref.current);
    let t = 0;
    const look = () => {
      if (!king && (justMine(b) || !(first.current || rests(ref.current)))) {
        t = v.setTimeout(look, 700);
        return;
      }
      first.current = false;
      if (more.current) {
        show({ more: more.current });
        more.current = 0;
        return;
      }
      const list = queue(b).sort((x, y) => Number(crowned(b, y)) - Number(crowned(b, x))),
        view = list[0];
      if (!view) return;
      // more than three: the biggest one, and one line for the rest
      const all = list.length > 3;
      for (const x of all ? list : [view]) note(told(x.id), 1);
      if (all) more.current = list.length - 1;
      if (all || list.length === 1) sawNews(unseen(b));
      show({ view });
    };
    t = v.setTimeout(look, king ? 60 : first.current ? 900 : 350);
    return () => v.clearTimeout(t);
  }, [b, wait, item, king]);
  return (
    <div ref={ref} className="cr-news" data-on={item ? '' : undefined}>
      {b && item && (
        <Shown
          key={'view' in item ? item.view.id : 'more'}
          w={w}
          h={h}
          bar={bar}
          b={b}
          item={item}
          big={big}
          gone={() => show(null)}
        />
      )}
    </div>
  );
}

/** It comes, stays for a while and goes. Whoever has the mouse or the keyboard on it keeps it. Escape, its X and a press put it away. */
function Shown({
  w,
  h,
  bar,
  b,
  item,
  big,
  gone,
}: Size & { bar: number; b: DuelBoard; item: Item; big: boolean; gone: () => void }) {
  const ref = useRef<HTMLDivElement>(null),
    [out, leave] = useState(false),
    view = 'view' in item ? item.view : null,
    change = view && big ? theChange(b, view) : null,
    kind = change ? 'change' : view && big ? 'duel' : 'line',
    files = view ? facesOf(b, view, change).map((c) => cutFile(c)) : [],
    here = useReady(files);
  useEffect(() => {
    if (!here) return;
    const e = ref.current,
      v = viewOf(e);
    let t = 0,
      held = false;
    const start = (ms: number) => {
        v.clearTimeout(t);
        t = v.setTimeout(() => leave(true), ms);
      },
      keep = () => {
        held = true;
        v.clearTimeout(t);
      },
      // it can come up under a mouse that has been lying there for an hour, and nobody is reading then
      move = (p: PointerEvent) => {
        if (p.movementX || p.movementY) keep();
      },
      free = () => {
        if (held) start(3000);
        held = false;
      },
      key = (k: KeyboardEvent) => {
        if (k.key === 'Escape') leave(true);
      };
    start(STAYS[kind]);
    e?.addEventListener('pointermove', move);
    e?.addEventListener('pointerleave', free);
    e?.addEventListener('focusin', keep);
    e?.addEventListener('focusout', free);
    v.document.addEventListener('keydown', key);
    return () => {
      v.clearTimeout(t);
      e?.removeEventListener('pointermove', move);
      e?.removeEventListener('pointerleave', free);
      e?.removeEventListener('focusin', keep);
      e?.removeEventListener('focusout', free);
      v.document.removeEventListener('keydown', key);
    };
  }, [here, kind]);
  useEffect(() => {
    if (!out) return;
    const v = viewOf(ref.current),
      t = v.setTimeout(gone, calm(ref.current) ? 0 : 260);
    return () => v.clearTimeout(t);
  }, [out]);
  const open = () => {
      toSite(view ? duelAt(view.id) : DUEL_FRONT);
      leave(true);
    },
    away = () => leave(true);
  if (!here) return null;
  return (
    <div ref={ref} className={cx('cr-news-in', `cr-news-is-${kind}`, out && 'cr-news-out')}>
      {change && view ? (
        <Change w={w} h={h} b={b} view={view} move={change} open={open} away={away} root={ref} />
      ) : view && big ? (
        <Fought w={w} h={h - bar} bar={bar} b={b} view={view} open={open} away={away} />
      ) : (
        <Brief w={w} bar={bar} b={b} item={item} open={open} away={away} />
      )}
    </div>
  );
}
const X = ({ press, y }: { press: () => void; y?: number }) => (
  <button type="button" className="cr-news-x" style={{ top: y }} aria-label="Close" onClick={press}>
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
      <path d="M3 3l14 14M17 3L3 17" fill="none" stroke="currentColor" strokeWidth="3.6" />
    </svg>
  </button>
);

/* ------------------------------------------------------------------ whom it is about */

/** The biggest thing that changed hands: a cup somebody won, the crown, then number one, then a title. */
function theChange(_b: DuelBoard, view: DuelView): DuelMove | null {
  const moved = view.outcome?.moved ?? [],
    cup = moved.find((m) => m.what === 'cup');
  if (cup) return cup;
  if (weight(view) < 2) return null;
  return (
    moved.find((m) => m.what === 'crown') ??
    moved.find((m) => m.what === 'first') ??
    moved.find((m) => m.what === 'title' && m.to !== null) ??
    null
  );
}
/** Somebody as the poster shows them: in this duel with what they played and in their colour, else as whom they are known for. */
function person(
  b: DuelBoard,
  view: DuelView,
  who: string,
): { name: string; champ: string; side: Side | null } {
  const side = sideOf(view, who);
  return {
    name: called(b, who),
    champ: side && view.won !== null ? played(b, view, side) : champOf(b, who),
    side: side && COLOUR[side],
  };
}
function facesOf(b: DuelBoard, view: DuelView, change: DuelMove | null): string[] {
  const list = change ? [change.from, change.to] : [view.a, view.b];
  return list.flatMap((who) => (who ? [person(b, view, who).champ] : [])).filter(painted);
}
/** Everything else that moved with it, in short sentences. */
const also = (b: DuelBoard, view: DuelView, but: DuelMove | null): string[] => [
  ...(view.outcome?.moved ?? []).filter((m) => m !== but).map((m) => `${movedSay(b, m)}.`),
  ...(view.outcome?.up && view.won
    ? [`${nameIn(b, view, view.won)} is ${an(rankName(view.outcome.ranks[view.won]))} now.`]
    : []),
];
const an = (word: string) => `${/^[AEIOU]/.test(word) ? 'an' : 'a'} ${word}`;
/** How the final went, also one that nobody played. */
function final(b: DuelBoard, view: DuelView): string {
  if (view.won && view.cup) {
    const [x, y] = [view.score[view.won], view.score[other(view.won)]];
    return x > 1
      ? `${nameIn(b, view, view.won)} beat ${nameIn(b, view, other(view.won))} ${x}:${y} in the final.`
      : over(b, view);
  }
  const m = cupOf(b, view.cup?.id)?.matches.find((x) => x.no === view.cup?.no),
    out = m?.won ? called(b, m.who[other(m.won)]) : null;
  if (out && m?.how === 'late') return `${out} did not come to the final.`;
  return out && m?.how === 'left' ? `${out} gave up the final.` : 'A host decided the final.';
}

/* ------------------------------------------------------------------ something changed hands */

interface Pressed {
  open: () => void;
  away: () => void;
}
/** The whole window. First whoever had it, still with the crown on; then the sheet of whoever has it now is slapped over them, and the thing itself flies
 *  from one to the other. Without somebody who had it, it falls from the sky; without somebody who gets it, it falls to the floor. */
function Change({
  w,
  h,
  b,
  view,
  move,
  open,
  away,
  root,
}: Size & {
  b: DuelBoard;
  view: DuelView;
  move: DuelMove;
  root: RefObject<HTMLElement | null>;
} & Pressed) {
  // whoever wins the cup twice in a row takes it from nobody
  const old = move.from && move.from !== move.to ? person(b, view, move.from) : null,
    now = move.to ? person(b, view, move.to) : null,
    one = now ?? old,
    two = !!old && !!now,
    crown = move.what === 'crown',
    cup = move.what === 'cup',
    F = Math.round(Math.max(78, Math.min(104, h * 0.16))),
    N = Math.round(Math.max(42, Math.min(82, h * 0.108))),
    M = Math.round(N * 0.94),
    Y = h - F - N - M - 8,
    T = two ? h * 0.35 : 0,
    // where the two faces are. A crown needs air above it
    r = two ? Math.min(w * 0.19, (Y - T) * 0.3) : Math.min(w * 0.22, Y * (crown ? 0.19 : 0.23)),
    q = Math.min(w * 0.12, T * (crown ? 0.2 : 0.27)),
    cut = T + 46;
  const spot = (
      who: { champ: string; side: Side | null },
      face: [number, number],
      size: number,
      floor: number,
    ) => {
      const p =
        painted(who.champ) && ready(cutFile(who.champ))
          ? stand(who.champ, who.side ?? 'blue', w, floor, face, size, floor)
          : null;
      return p ? crownSpot(who.champ, p) : { x: face[0], y: face[1] - size, w: size * 2 };
    },
    // somebody with high hair would wear it outside the window: they stand that much lower
    lower = (
      who: { champ: string; side: Side | null } | null,
      [x, y]: [number, number],
      size: number,
      floor: number,
      most: number,
    ): [number, number] => {
      if (!crown || !who) return [x, y];
      const s = spot(who, [x, y], size, floor);
      return [x, Math.max(y, Math.min(most, y + 12 - (s.y - s.w)))];
    },
    at = two
      ? ([w * (cup ? 0.35 : 0.42), T + (Y - T) * 0.58] as [number, number])
      : lower(one, [w * (cup ? 0.37 : 0.5), Y * (crown ? 0.62 : 0.5)], r, h - F, Y - r * 0.9),
    up = lower(two ? old : null, [w * 0.68, T * (crown ? 0.68 : 0.5)], q, cut, T - q * 0.6),
    // the paper cup stands beside whoever has it, on the strip with their name, and before that beside whoever had it
    stands = Math.min(w * 0.46, (Y - T) * (two ? 0.8 : 0.62)),
    to = cup
      ? { x: w * 0.99 - stands / 2, y: Y + N * 0.16, w: stands }
      : one
        ? spot(one, at, r, h - F)
        : { x: w / 2, y: h / 2, w: 90 },
    from =
      two && old
        ? cup
          ? { x: w * 0.27, y: T + 12, w: Math.min(w * 0.34, T * 0.6) }
          : spot(old, up, q, cut)
        : { x: to.x, y: -h * 0.12, w: to.w },
    tilt = one?.side === 'red' ? 8 : -8,
    flies = {
      '--dx': `${from.x - to.x}px`,
      '--dy': `${from.y - to.y}px`,
      '--k': (from.w / to.w).toFixed(3),
      // where it lies when nobody caught it: on the floor at the right, leaning
      '--side': `${w - 62 - to.x}px`,
      '--down': `${h - 27 - to.y}px`,
      '--lies': Math.min(1, 72 / to.w).toFixed(3),
    } as CSSProperties,
    // a title is a strip of gold paper: it hangs on the chest of whoever had it, and lands under the name of whoever has it now
    flat = {
      '--dx': two ? `${up[0] - w / 2}px` : '0px',
      '--dy': two ? `${up[1] + q * 1.3 - Y - N * 1.5}px` : `${-Y - N * 3}px`,
      '--k': two ? '0.4' : '1',
      transformOrigin: `${w / 2}px ${Y + N * 1.5}px`,
    } as CSSProperties;
  const me = b.me !== null && move.to === b.me;
  // heard when it lands, once on this computer
  useEffect(() => {
    const late = calm(root.current) ? 0 : now ? 1.88 : 1.6;
    once(`duel:${view.id}`, me && (crown || cup) ? 'win' : 'gold', { delay: late });
  }, []);
  const value =
      move.what === 'title'
        ? titleValue(move.title, move.value, move.champ)
        : move.what === 'first'
          ? `${move.points} points this month`
          : null,
    title = crown
      ? 'THE KING'
      : move.what === 'first'
        ? 'NUMBER ONE'
        : move.what === 'cup'
          ? shout(cupName(move))
          : titleName(move.title).toUpperCase(),
    // the headline counts the whole days a king had it: the note beside them says no second number
    reign = crown && move.from ? b.kings.find((k) => k.who === move.from) : null,
    days = reign ? Math.floor(((reign.to ?? view.since) - reign.from) / 86_400_000) : 0,
    was = !crown
      ? 'had it before'
      : days > 1 && !/\d days/.test(view.outcome?.headline ?? '')
        ? `was the king for ${days} days`
        : 'was the king',
    rest = also(b, view, move),
    // in ink and gold, and slammed on when the thing itself has landed. A title is the strip that flies
    slams = crown || cup,
    said = cup ? final(b, view) : null;
  return (
    <div className="cr-news-full" data-two={two || undefined} data-free={!now || undefined}>
      <button
        type="button"
        className="cr-news-all"
        onClick={open}
        aria-label={`${movedSay(b, move)}. Open the duel on the site.`}
      >
        {two && old && (
          <span className="cr-news-old">
            <Ground w={w} h={h} side={old.side} x={up[0]} y={up[1]} />
            <Who
              champ={old.champ}
              side={old.side ?? 'blue'}
              w={w}
              h={cut}
              at={up}
              r={q}
              className="cr-news-sad"
            />
            <Strip
              side={old.side ?? 'blue'}
              tone={old.side ? undefined : 'paper'}
              name={shout(old.name)}
              x={-10}
              y={cut - 22}
              w={w + 20}
              h={N}
              seed={43}
              tilt={-1.8}
            />
            {slams && (
              <Strip
                side="blue"
                tone="ink"
                name={crown ? 'THE KING' : 'HAS THE CUP'}
                x={-10}
                y={cut - 17 + N}
                w={w + 20}
                h={M}
                seed={47}
                tilt={-1.2}
                className="cr-duel-gold"
              />
            )}
            <i className="cr-news-dark" style={{ height: cut }} />
          </span>
        )}
        {one && (
          <span className="cr-news-new">
            <Ground w={w} h={h} side={one.side} x={at[0]} y={at[1]} top={T} />
            <Who champ={one.champ} side={one.side ?? 'blue'} w={w} h={h - F} at={at} r={r} />
          </span>
        )}
        {two && old && (
          <span className="cr-news-was" style={{ top: T * 0.13, width: w * 0.5 }}>
            <Strip
              side="blue"
              tone="ink"
              name={shout(old.name)}
              x={-10}
              y={0}
              w={w * 0.5}
              h={N * 0.6}
              seed={41}
              tilt={-2.4}
            />
            <em style={{ top: N * 0.6 + 12 }}>{was}</em>
          </span>
        )}
        {crown && (
          <Crown
            w={to.w}
            tilt={tilt}
            className={cx('cr-news-crown', !now && 'cr-news-falls')}
            style={{ ...flies, left: to.x - to.w * 0.75, top: to.y - to.w * 1.008 }}
          />
        )}
        {move.what === 'cup' && (
          <CupArt
            size={to.w}
            no={move.no}
            tilt={5}
            className="cr-news-crown cr-news-cup"
            style={{ ...flies, left: to.x - to.w * 0.478, top: to.y - to.w * 0.93 }}
          />
        )}
        <Strip
          side={one?.side ?? 'blue'}
          tone={one?.side ? undefined : 'paper'}
          name={me ? (cup ? 'YOU WIN' : 'YOU ARE') : now ? shout(now.name) : 'THE CROWN'}
          x={-10}
          y={Y}
          w={w + 20}
          h={N}
          seed={51}
          tilt={-1.8}
          className="cr-news-name"
        />
        <span className={cx('cr-news-prize', !slams && 'cr-news-flat')} style={slams ? undefined : flat}>
          <Strip
            side="red"
            tone={slams ? 'ink' : undefined}
            name={me ? title : crown ? (now ? 'IS THE KING' : 'IS FREE') : cup ? `WINS ${title}` : title}
            x={-10}
            y={Y + N + 5}
            w={w + 20}
            h={M}
            seed={57}
            tilt={-1.2}
            className={slams ? 'cr-duel-gold' : undefined}
          />
        </span>
        <Paper y={h - F} w={w} h={F} tone="ink" seed={15} className="cr-news-foot">
          <span className="cm-lines" style={now ? undefined : { right: 118 }}>
            <Fit
              say={
                said
                  ? [[said, ...rest].join(' '), said]
                  : value
                    ? [`${value}.`]
                    : rest.length
                      ? [rest.join(' '), rest[0] ?? '']
                      : [over(b, view)]
              }
              w={now ? w - 28 : w - 132}
              size={19}
              className="cm-gold"
            />
            <span className="cr-news-says">
              <Says board={b} view={view} />
            </span>
          </span>
        </Paper>
      </button>
      <X press={away} />
      <p className="cr-duel-hear" role="status">
        {`${movedSay(b, move)}. ${rest.join(' ')}`}
      </p>
    </div>
  );
}
/** The printed ground somebody stands on, torn off above when it lies over another one. Whoever was not in the duel stands on plain paper. */
function Ground({ w, h, side, x, y, top }: Size & { side: Side | null; x: number; y: number; top?: number }) {
  return (
    <Bake
      w={w}
      h={h}
      on={[side, x, y, top]}
      draw={(g) => {
        const d = g.getTransform().a || 1,
          line = (o: number, s: number) =>
            torn(-20, (top || -70) + o + 9, w + 20, (top || -70) + o - 9, 83 + s, 0.9);
        g.save();
        if (top) {
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 12 * d;
          g.fillStyle = '#fff';
          g.beginPath();
          trace(g, [...line(-8, 1), [w + 20, h + 20], [-20, h + 20]]);
          g.fill();
        }
        g.restore();
        g.beginPath();
        trace(g, [...line(0, 0), [w + 20, h + 20], [-20, h + 20]]);
        g.clip();
        if (side) sheet(g, side, w, h, { x, y, step: Math.max(7, w / 46), fold: 0, n: 30 });
        else stock(g, 'paper', w, h, x, y, { n: 30 });
      }}
    />
  );
}

/* ------------------------------------------------------------------ an ordinary duel */

/** Who beat whom, with what, how, and the one sentence everybody will repeat. Pasted over the lower half of the window. */
function Fought({
  w,
  h,
  bar,
  b,
  view,
  open,
  away,
}: Size & { bar: number; b: DuelBoard; view: DuelView } & Pressed) {
  const won: DuelSide = view.won ?? 'a',
    lost = other(won),
    last = view.games.at(-1),
    win = person(b, view, whoIs(view, won) ?? ''),
    out = nameIn(b, view, lost),
    N = Math.round(Math.max(38, Math.min(60, h * 0.086))),
    P = Math.round(Math.max(92, Math.min(128, h * 0.2))),
    T = Math.round(Math.max(96, Math.min(190, h * 0.24))),
    H = T + N * 1.94 + 6 + P,
    r = Math.min(w * 0.13, T * 0.34),
    // so much room above the paper has a head that comes out over its edge
    up = Math.round(T * 0.62),
    rest = also(b, view, null),
    match = view.cup,
    against = `${nameOf(played(b, view, won))} against ${nameOf(played(b, view, lost))}.`,
    // over more than one game the score says more than how the last of them went
    how =
      match && view.games.length > 1
        ? `${view.score[won]}:${view.score[lost]} in ${roundIn(match.name)}`
        : BY[last?.way ?? 'blood'];
  return (
    <div className="cr-news-paste" style={{ bottom: bar, height: H + up, width: w }}>
      <button
        type="button"
        className="cr-news-all"
        onClick={open}
        aria-label={`${over(b, view)} Open the duel on the site.`}
      >
        <span className="cr-news-sheet" style={{ top: up - 12 }}>
          <Ground w={w} h={H + 12} side={win.side} x={w * 0.3} y={12 + T * 0.5} top={20} />
        </span>
        <Who
          champ={win.champ}
          side={win.side ?? 'blue'}
          w={w}
          h={up + T + N}
          at={[w * 0.3, up + T * 0.44]}
          r={r}
        />
        <span className="cr-duel-down" style={{ left: w * 0.62, top: up + T * 0.24 }}>
          <Photo champ={played(b, view, lost)} x={T * 0.32} y={T * 0.32} size={T * 0.56} tilt={9} />
        </span>
        <Strip
          side={win.side ?? 'blue'}
          name={`${shout(win.name)} BEAT ${shout(out)}`}
          x={-10}
          y={up + T}
          w={w + 20}
          h={N}
          seed={51}
          tilt={-1.6}
        />
        <Strip
          side="blue"
          tone="ink"
          name={how.toUpperCase()}
          x={-10}
          y={up + T + N + 5}
          w={w + 20}
          h={Math.round(N * 0.94)}
          seed={57}
          tilt={-1}
          className="cr-duel-gold"
        />
        <Paper y={up + H - P} w={w} h={P} seed={33} className="cr-news-joke">
          <span>
            <span className="cr-news-says">
              <Says board={b} view={view} />
            </span>
            <Fit
              say={
                match
                  ? [
                      [`${matchSay(match)}.`, against, ...rest].join(' '),
                      `${matchSay(match)}. ${against}`,
                      `${matchSay(match)}.`,
                    ]
                  : [[against, ...rest].join(' '), rest[0] ?? against]
              }
              w={w - 32}
              size={16}
              weight={700}
            />
          </span>
        </Paper>
      </button>
      <X press={away} y={up + 6} />
      <p className="cr-duel-hear" role="status">
        {[over(b, view), ...(match ? [`${matchSay(match)}.`] : []), ...rest].join(' ')}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ one line */

const L = 50;
/** In a lobby the list of champions stays in view: one line over the foot of it. The same line says how many more there are. */
function Brief({
  w,
  bar,
  b,
  item,
  open,
  away,
}: { w: number; bar: number; b: DuelBoard; item: Item } & Pressed) {
  const view = 'view' in item ? item.view : null,
    change = view ? theChange(b, view) : null,
    who = change ? (change.to ?? change.from) : view && view.won ? whoIs(view, view.won) : null,
    face = view && who ? person(b, view, who) : null,
    n = 'more' in item ? item.more : 0,
    B = face ? 58 : 0,
    room = w - B - 14 - 48,
    big = view
      ? change
        ? [`${movedSay(b, change)}.`]
        : [over(b, view), `${nameIn(b, view, view.won ?? 'a')} won a duel.`]
      : [`And ${n} more ${n === 1 ? 'duel' : 'duels'}.`],
    small = view
      ? change
        ? [change.what === 'cup' ? final(b, view) : over(b, view), ...also(b, view, change)]
        : [
            ...(view.cup ? [`${matchSay(view.cup)}.`] : []),
            ...also(b, view, null),
            `${nameOf(played(b, view, view.won ?? 'a'))} against ${nameOf(played(b, view, other(view.won ?? 'a')))}.`,
          ]
      : ['See them all in the Rift Duel tab.', 'All of them are on the site.'];
  return (
    <div className="cr-news-line" style={{ bottom: bar, height: L, width: w }}>
      <button
        type="button"
        className="cr-news-all"
        onClick={open}
        aria-label={`${big[0]} ${small[0]} Open it on the site.`}
      >
        <Bake
          w={w}
          h={L + 12}
          need={face && painted(face.champ) ? [cutFile(face.champ)] : []}
          on={[face?.champ, face?.side, !!change]}
          style={{ top: -12 }}
          draw={(g) => {
            const d = g.getTransform().a || 1,
              edge = (o: number, s: number) => torn(-12, 10 + o, w + 12, 10 + o, 91 + s, 0.35);
            g.save();
            g.shadowColor = 'rgba(0,0,0,.6)';
            g.shadowBlur = 8 * d;
            g.fillStyle = '#fff';
            g.beginPath();
            trace(g, [...edge(-2.5, 0), [w + 12, L + 24], [-12, L + 24]]);
            g.fill();
            g.restore();
            g.save();
            g.beginPath();
            trace(g, [...edge(0, 1), [w + 12, L + 24], [-12, L + 24]]);
            g.clip();
            stock(g, change ? 'gold' : 'paper', w, L + 12, w * 0.7, L * 0.6, { dots: null, n: 26 });
            if (face) {
              g.beginPath();
              trace(g, [[-6, -6], ...torn(B + 2, -6, B - 8, L + 18, 24, 0.3), [-6, L + 18]]);
              g.fillStyle = '#fff';
              g.fill();
              g.beginPath();
              trace(g, [[-6, -6], ...torn(B - 1, -6, B - 11, L + 18, 25, 0.3), [-6, L + 18]]);
              g.clip();
              if (face.side)
                sheet(g, face.side, B + 8, L + 12, {
                  x: B * 0.45,
                  y: L * 0.6,
                  dots: null,
                  fold: 0,
                  wear: 0.15,
                  n: 18,
                });
              else stock(g, 'paper', B + 8, L + 12, B * 0.45, L * 0.6, { dots: null, n: 18 });
              const p = placeIn(
                face.champ,
                face.side ?? 'blue',
                [0, 0, B, L + 12],
                [B * 0.44, L * 0.62],
                L * 0.32,
              );
              if (p) stamp(g, face.champ, p);
            }
            g.restore();
          }}
        />
        {face && !painted(face.champ) && (
          <Photo champ={face.champ} x={B * 0.42} y={L * 0.5} size={40} tilt={-3} />
        )}
        <span className="cm-lines" style={{ left: B + 8, right: 'auto', width: room }}>
          <Fit say={big} w={room} size={18} />
          <Fit say={small} w={room} size={15} weight={600} />
        </span>
      </button>
      <X press={away} />
      <p className="cr-duel-hear" role="status">
        {big[0]}
      </p>
    </div>
  );
}
