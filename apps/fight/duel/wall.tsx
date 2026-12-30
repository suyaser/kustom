// The lower half of the front page of the Rift Duel: the newspaper with the latest results, the ladder of the month as one tall
// sheet, eight title posters, the photos of the kings before, and how it counts. Every part has a form of its own.
// The words are there from the first moment. The pictures are painted when they come near the screen, in the room kept for them.
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  DUEL_K_RANGE,
  DUEL_RANKS,
  DUEL_START,
  DUEL_TITLES,
  type DuelBoard,
  type DuelLadderRow,
  type DuelSide,
  type DuelTitleId,
  type DuelView,
  weight,
} from '../data/duel';
import { Face, nameOf } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, fit, torn, type Side } from '../ui/kit';
import { META } from '../ui/meta';
import { Bake, dots, folds, paper, sheet, strip, trace, type G } from '../ui/paint';
import {
  bust as cutBust,
  bustFile,
  Fit,
  flat as inkOf,
  Leaf,
  Name,
  Pasted,
  printed,
  putBust,
  shout,
  tear,
  useSeen,
  useStage,
  useType,
  whose,
  type Pt,
} from '../pages/fighters-kit';
import { bust, cutline, cutout, photo, sun, WEARS, within, type Placed } from '../pages/tonight-press';
import { paintCup } from './cup-kit';
import { cardFiles, champOf, crownSpot, paintCard, paintCrown, Says, usePress } from './kit';
import { cupAt, cupName } from './cup-words';
import { cupWon, ending, isFinal, roundOf, winnerOf } from './match';
import {
  ago,
  CARDS,
  called,
  cardOf,
  clock,
  duelAt,
  held,
  monthName,
  movedSay,
  nameIn,
  other,
  over,
  rankName,
  titleName,
  titleValue,
  whoIs,
} from './words';
import './wall.css';

export const DAY = 86_400_000;
/** Blue is the one who called, red the one who was called. */
export const CORNER: Record<DuelSide, Side> = { a: 'blue', b: 'red' };
/** "1 duel", "74 duels" */
export const some = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/* ------------------------------------------------------------------ people in pictures */

/** What the two played in the last game. Where nobody knows, whom they are shown as everywhere else. */
export function champsIn(board: DuelBoard, view: DuelView): Record<DuelSide, string> {
  const last = view.games[view.games.length - 1]?.picks ?? view.picks;
  const one = (side: DuelSide) => {
    const champ = last?.[side];
    return champ && META[champ] ? champ : champOf(board, whoIs(view, side));
  };
  return { a: one('a'), b: one('b') };
}
interface Stand {
  floor?: number;
  lift?: number;
  crown?: boolean;
  seed?: number;
  /** What the scissors leave of them. Then they can stand anywhere, also in the middle of the wall. */
  crop?: Pt[];
  /** Cut out of black paper instead: somebody who is not there yet. */
  ink?: string;
  /** How far down they have to go, because something lies over their lower end there. */
  reach?: number;
  /** The colour of the paper left around them. */
  edge?: string;
}
/** How low the middle of a figure ends. A painting that stops early, or goes away in smoke, ends higher than its frame. */
function foot(champ: string, p: Placed): number {
  const ends = [0.3, 0.4, 0.5, 0.6, 0.7].map((u) => {
    let low = 0;
    for (const line of cutline(champ).polys)
      line.forEach(([x0, y0], i) => {
        const [x1, y1] = line[(i + 1) % line.length] ?? [x0, y0];
        if (x0 <= u !== x1 <= u) low = Math.max(low, y0 + ((u - x0) / (x1 - x0)) * (y1 - y0));
      });
    return p.y + low * p.h;
  });
  return ends.sort((a, b) => a - b)[2] ?? p.y + p.h;
}
/** Somebody cut out with scissors, their face where it was asked for. Of a champion we only have Riot's picture of: head and shoulders. */
export function man(
  g: G,
  champ: string,
  side: Side,
  w: number,
  h: number,
  at: Pt,
  r: number,
  { floor = h, lift = Math.max(5, r * 0.14), crown, seed = 7, crop: line, ink, reach, edge }: Stand = {},
): Placed | null {
  const crop = photo(champ) ? bust(at, r, seed, 1.9, 2) : line;
  let p = within(champ, side, w, h, at, r, floor, crop);
  if (!p) return null;
  if (reach && !photo(champ)) {
    // first lower, then a little bigger: the face stays in the upper half
    const down = Math.min(h * 0.12, Math.max(0, reach - foot(champ, p)));
    p = { ...p, y: p.y + down };
    const more = Math.min(1.3, Math.max(1, (reach - at[1] - down) / (foot(champ, p) - at[1] - down)));
    if (more > 1)
      p = {
        ...p,
        k: p.k * more,
        x: at[0] - (at[0] - p.x) * more,
        y: at[1] + down - (at[1] + down - p.y) * more,
        w: p.w * more,
        h: p.h * more,
      };
  }
  cutout(g, champ, p, { lift, crop, ink, ...(edge && { edge }) });
  if (crown) {
    const c = crownSpot(champ, p);
    paintCrown(g, c.x, c.y, c.w, side === 'red' ? 8 : -8);
  }
  return p;
}
/** What `draw` paints, but the way a newspaper prints whoever is not on the front today: without colour. */
export function grey(g: G, draw: (q: G) => void): void {
  const layer = () => {
      const c = document.createElement('canvas');
      c.width = g.canvas.width;
      c.height = g.canvas.height;
      return [c, c.getContext('2d')!] as const;
    },
    [a, qa] = layer(),
    [b, qb] = layer();
  qa.setTransform(g.getTransform());
  draw(qa);
  qb.drawImage(a, 0, 0);
  qb.globalCompositeOperation = 'saturation';
  qb.fillStyle = '#808080';
  qb.fillRect(0, 0, b.width, b.height);
  qb.globalCompositeOperation = 'destination-in';
  qb.drawImage(a, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(b, 0, 0);
  g.restore();
}

/* ------------------------------------------------------------------ what a story says */

/** What it was worth: "15 points", "8 points, half for a second win that day". */
export function worth(view: DuelView): string | null {
  const o = view.outcome;
  if (!o || !view.won) return null;
  if (o.part === 0) return 'No points, it was the third win that day';
  return o.part === 1
    ? some(o.change, 'point')
    : `${some(o.change, 'point')}, half for the second win that day`;
}
/** How it ended, and that it was about the crown or which match of a tournament. A dodge that freed the crown is told as one. */
export function told(board: DuelBoard, view: DuelView): string {
  if (view.cup) return `${roundOf(view)}: ${view.won ? over(board, view) : ending(board, view, null)}`;
  if (!view.won) return `${over(board, view)} That was the second time.`;
  return view.crown ? over(board, view).replace(/\.$/, ' in a duel for the crown.') : over(board, view);
}
/** The card, the points and when, behind each other. */
const facts = (board: DuelBoard, view: DuelView): string => {
  const at = ago(board.at - view.since);
  // a final nobody had to play has no card and no points
  if (view.cup && !view.won) return at.replace(/^j/, 'J');
  return `${CARDS[view.card].name}${worth(view) ? `. ${worth(view)}` : ''}, ${at}`;
};

interface Piece {
  text: string;
  side?: DuelSide;
}
/** The headline word by word, the names whole and with the colour of their corner. */
function wordsOf(board: DuelBoard, view: DuelView): Piece[][] {
  // of the two in a dodge the king is the one who lost something
  const won = winnerOf(view) ?? other(view.king ?? 'b'),
    champs = champsIn(board, view),
    put: Record<string, Piece> = {
      '{W}': { text: nameIn(board, view, won), side: won },
      '{L}': { text: nameIn(board, view, other(won)), side: other(won) },
      '{WC}': { text: nameOf(champs[won]) },
      '{LC}': { text: nameOf(champs[other(won)]) },
    },
    out: Piece[][] = [[]];
  for (const part of (view.outcome?.headline ?? '').split(/(\{W\}|\{L\}|\{WC\}|\{LC\})/).filter(Boolean)) {
    const name = put[part];
    if (name) {
      out[out.length - 1]?.push(name);
      continue;
    }
    part.split(/\s+/).forEach((text, i) => {
      if (i) out.push([]);
      if (text) out[out.length - 1]?.push({ text });
    });
  }
  return out.filter((word) => word.length > 0);
}

/* ------------------------------------------------------------------ the newspaper */

const PRESS = 'The Daily Gap';
const NARROW = 760;

interface Set {
  line: Piece[][];
  size: number;
  k: number;
}
const flat = (line: Piece[][]) => line.map((word) => word.map((p) => p.text).join('')).join(' ');
/** Words over some lines so that the smallest letters are as big as they can be. */
function broken(words: Piece[][], w: number, most: number, size: number): Set[] {
  const text = (line: Piece[][]) => shout(flat(line)),
    set = (line: Piece[][], s = size): Set => ({ line, ...fit(document, text(line), w, s, 50, 118) }),
    low = (l: Set[]) => Math.min(...l.map((x) => x.size));
  let best = [set(words)];
  for (let n = 2; n <= Math.min(most, words.length); n++) {
    // the split whose longest line is the shortest
    let cut: number[] = [],
      least = Infinity;
    const go = (from: number, left: number, at: number[], so: number) => {
      if (so >= least) return;
      if (left === 1) {
        const m = Math.max(so, text(words.slice(from)).length);
        if (m < least) {
          least = m;
          cut = at;
        }
        return;
      }
      for (let i = from + 1; i <= words.length - left + 1; i++)
        go(i, left - 1, [...at, i], Math.max(so, text(words.slice(from, i)).length));
    };
    go(0, n, [], 0);
    const lines = [...cut, words.length].map((end, i) => set(words.slice(i ? cut[i - 1] : 0, end)));
    if (low(lines) > low(best) * 1.08) best = lines;
  }
  // no line shouts much louder than the others
  const top = low(best) * 1.7;
  return best.map((x) => (x.size > top ? set(x.line, top) : x));
}
function Headline({ words, w, most, size }: { words: Piece[][]; w: number; most: number; size: number }) {
  const type = useType(),
    lines = useMemo(() => broken(words, w, most, size), [words, w, most, size, type]);
  return (
    <h3 className="dw-shout" aria-label={flat(words)}>
      {lines.map(({ line, size: s, k }, i) => (
        <span key={i} aria-hidden style={{ fontSize: s, fontStretch: `${k}%` }}>
          {line.map((word, j) => (
            <span key={j}>
              {j > 0 && ' '}
              {word.map((p, n) => (
                <span key={n} className={p.side && CORNER[p.side]}>
                  {shout(p.text)}
                </span>
              ))}
            </span>
          ))}
        </span>
      ))}
    </h3>
  );
}
/** Newsprint: a little yellow, cut by a machine with teeth, folded once across the middle. A second page looks out from under it. */
function Newsprint({ w, h, seed, under = true }: { w: number; h: number; seed: number; under?: boolean }) {
  const a = 34;
  return (
    <Bake
      w={w + a * 2}
      h={h + a * 2}
      style={{ left: -a, top: -a }}
      on={[seed, under]}
      draw={(g) => {
        const d = g.getTransform().a || 1,
          W = w + a * 2,
          H = h + a * 2,
          n = Math.round(w / 7),
          shape: Pt[] = [
            ...Array.from({ length: n + 1 }, (_, i): Pt => [a + (w * i) / n, a + (i % 2 ? 0 : 4)]),
            ...Array.from({ length: n + 1 }, (_, i): Pt => [a + w - (w * i) / n, a + h - (i % 2 ? 0 : 4)]),
          ],
          page = (from: string, to: string, blur: number) => {
            g.save();
            g.shadowColor = 'rgba(20,0,6,.55)';
            g.shadowBlur = blur * d;
            g.shadowOffsetY = blur * 0.45 * d;
            const l = g.createLinearGradient(0, a, 0, a + h);
            l.addColorStop(0, from);
            l.addColorStop(1, to);
            g.fillStyle = l;
            g.beginPath();
            trace(g, shape);
            g.fill();
            g.restore();
          };
        if (under) {
          g.save();
          g.translate(W / 2, H / 2);
          g.rotate(0.011 * (seed % 2 ? 1 : -1));
          g.translate(-W / 2, -H / 2);
          page('#cfc5ad', '#bdb196', 14);
          g.restore();
        }
        page('#f4eddd', '#ebe2cd', 16);
        g.save();
        g.beginPath();
        trace(g, shape);
        g.clip();
        paper(g, W, H, 0.9);
        // old paper gets yellow from its edges
        for (const [x0, y0, x1, y1] of [
          [a, 0, a + 60, 0],
          [a + w, 0, a + w - 60, 0],
          [0, a, 0, a + 46],
          [0, a + h, 0, a + h - 70],
        ] as const) {
          const l = g.createLinearGradient(x0, y0, x1, y1);
          l.addColorStop(0, 'rgba(176,132,52,.2)');
          l.addColorStop(1, 'rgba(176,132,52,0)');
          g.fillStyle = l;
          g.fillRect(0, 0, W, H);
        }
        const y = a + Math.min(h * 0.5, 620),
          fold = g.createLinearGradient(0, y - 26, 0, y + 26);
        fold.addColorStop(0, 'rgba(60,40,10,0)');
        fold.addColorStop(0.48, 'rgba(60,40,10,.13)');
        fold.addColorStop(0.5, 'rgba(255,255,255,.75)');
        fold.addColorStop(0.54, 'rgba(255,255,255,.18)');
        fold.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = fold;
        g.fillRect(0, y - 26, W, 52);
        g.restore();
      }}
    />
  );
}
/** Whoever won, big and in colour, and the other one behind them without. In the colours of their corners. */
function LeadPhoto({
  board,
  view,
  w,
  h,
  seen,
}: {
  board: DuelBoard;
  view: DuelView;
  w: number;
  h: number;
  seen: boolean;
}) {
  const champs = champsIn(board, view),
    dodge = !winnerOf(view),
    win = winnerOf(view) ?? other(view.king ?? 'b'),
    lose = other(win),
    crown = view.crown && !dodge,
    cup = cupWon(view) !== null,
    a = Math.round(Math.min(70, w * 0.13)),
    left = win === 'a';
  return (
    <div className="dw-photo" style={{ width: w, height: h }}>
      {seen && (
        <Bake
          w={w}
          h={h + a}
          style={{ top: -a }}
          need={[cutFile(champs[win]), cutFile(champs[lose])]}
          on={[view.id, champs.a, champs.b]}
          draw={(g) => {
            const d = g.getTransform().a || 1,
              side = CORNER[win],
              foe = CORNER[lose],
              at: Pt = [w * (left ? 0.42 : 0.58), h * 0.36],
              r = Math.min(w * 0.2, h * 0.17),
              far: Pt = [w * (left ? 0.83 : 0.17), h * 0.25],
              step = Math.max(5, w / 74),
              cut = left
                ? torn(w * 0.74, -8, w * 0.6, h + 8, 5, 0.5)
                : torn(w * 0.26, -8, w * 0.4, h + 8, 5, 0.5),
              out = left ? w + 8 : -8,
              behind: Pt[] = [...cut, [out, h + 8], [out, -8]];
            g.translate(0, a);
            g.save();
            g.beginPath();
            g.rect(0, 0, w, h);
            g.clip();
            if (dodge) sheet(g, foe, w, h, { x: w / 2, y: h * 0.62, n: 22, step, fold: 0.3 });
            else {
              sheet(g, side, w, h, { x: at[0], y: at[1], n: 22, step, fold: 0.3 });
              g.save();
              g.shadowColor = 'rgba(0,0,0,.5)';
              g.shadowBlur = 9 * d;
              g.fillStyle = '#fffdf6';
              g.beginPath();
              trace(
                g,
                behind.map(([x, y]): Pt => [x + (left ? -7 : 7), y]),
              );
              g.fill();
              g.restore();
              g.save();
              g.beginPath();
              trace(g, behind);
              g.clip();
              sheet(g, foe, w, h, { x: far[0], y: far[1], n: 18, step, fold: 0 });
              g.restore();
            }
            grey(g, (q) => {
              man(q, champs[lose], foe, w, h, dodge ? [w * 0.5, h * 0.27] : far, dodge ? r * 0.8 : r * 0.56, {
                lift: 4,
              });
            });
            g.restore();
            if (dodge) paintCrown(g, w * 0.5, h * 0.93, w * 0.62, -9);
            else {
              // out of the photo over its upper edge only: the words beside it have their column for themselves
              g.beginPath();
              g.rect(0, -a, w, h + a);
              g.clip();
              man(g, champs[win], side, w, h, at, r, { lift: 13, crown });
              // the cup stands on their name, on the side of whoever did not get it
              if (cup)
                paintCup(
                  g,
                  w * (left ? 0.78 : 0.22),
                  h - Math.max(46, h * 0.17) + 16,
                  w * 0.31,
                  left ? 6 : -6,
                  true,
                  {
                    no: view.cup?.cup,
                  },
                );
            }
          }}
        />
      )}
      {!dodge && (
        <>
          <Pasted
            x={left ? w * 0.6 : -10}
            y={h * (cup ? 0.38 : 0.58)}
            w={w * 0.4 + 10}
            h={Math.max(26, h * 0.075)}
            tone={CORNER[lose]}
            seed={31}
            tilt={left ? 2 : -2}
          >
            {shout(nameIn(board, view, lose))}
          </Pasted>
          <Pasted
            x={left ? -16 : w * 0.12}
            y={h - Math.max(46, h * 0.17) + 8}
            w={w * 0.88 + 16}
            h={Math.max(46, h * 0.17)}
            tone={CORNER[win]}
            seed={12}
            tilt={left ? -2 : 1.6}
          >
            {shout(nameIn(board, view, win))}
          </Pasted>
        </>
      )}
    </div>
  );
}
const NOTHING: Piece[][] = 'Nothing happened. Yet.'.split(' ').map((text) => [{ text }]);
/** Before the first duel ever: the paper is printed, and the front page is waiting for somebody. */
function NoNews({ w, seen, phone }: { w: number; seen: boolean; phone: boolean }) {
  const pw = phone ? w : Math.round(w * 0.38),
    ph = Math.round(phone ? w * 0.62 : pw * 0.8),
    hw = phone ? w : w - pw - 44;
  return (
    <div className="dw-lead">
      <div className="dw-words" style={{ width: hw }}>
        <Headline words={NOTHING} w={hw} most={2} size={phone ? 96 : 190} />
        <p className="dw-told">The first duel gets this whole page. Call somebody out.</p>
      </div>
      <div className="dw-photo" style={{ width: pw, height: ph }}>
        {seen && (
          <Bake
            w={pw}
            h={ph + 30}
            style={{ top: -30 }}
            need={[cutFile('New')]}
            on={[]}
            draw={(g) => {
              g.translate(0, 30);
              g.save();
              g.beginPath();
              g.rect(0, 0, pw, ph);
              g.clip();
              sheet(g, 'red', pw, ph, { x: pw * 0.5, y: ph * 0.3, step: Math.max(5, pw / 74), fold: 0.3 });
              g.restore();
              man(g, 'New', 'blue', pw, ph, [pw * 0.5, ph * 0.17], ph * 0.09, { lift: 12 });
            }}
          />
        )}
      </div>
    </div>
  );
}

/** The newest big story leads: a crown or a title of the last three days beats an ordinary duel. */
function leadOf(stories: readonly DuelView[]): DuelView | undefined {
  const first = stories[0];
  return (
    first &&
    stories
      .filter((view) => first.since - view.since < 3 * DAY)
      .reduce((a, b) => (weight(b) > weight(a) ? b : a))
  );
}
/** The two of a story, small: whoever won in front. */
function Two({ board, view, size }: { board: DuelBoard; view: DuelView; size: number }) {
  const champs = champsIn(board, view),
    win = winnerOf(view) ?? other(view.king ?? 'b');
  return (
    <span className="dw-two" style={{ width: size * 1.5, height: size * 1.12 } as CSSProperties} aria-hidden>
      <Face champ={champs[other(win)]} size={Math.round(size * 0.66)} gone className={CORNER[other(win)]} />
      <Face champ={champs[win]} size={size} className={CORNER[win]} />
    </span>
  );
}
/** What else it changed: a title, a new number one. Of a final everybody knows what it was about. */
function also(board: DuelBoard, view: DuelView): string {
  const big = view.outcome?.moved.find(
    (m) => m.to !== null && m.what !== 'crown' && !(m.what === 'cup' && isFinal(view)),
  );
  return big ? `${movedSay(board, big)}.` : '';
}
function Short({
  board,
  view,
  span,
  at,
  wide,
  phone,
}: {
  board: DuelBoard;
  view: DuelView;
  span: number;
  at: string;
  wide: boolean;
  phone: boolean;
}) {
  return (
    <a
      className={cx('dw-short', wide && 'wide', at)}
      style={{ gridColumn: `span ${span}` }}
      href={duelAt(view.id)}
    >
      <Two board={board} view={view} size={phone ? 60 : wide ? 96 : span === 4 ? 68 : 78} />
      <h3>
        <Says board={board} view={{ ...view, won: winnerOf(view) }} />
      </h3>
      <p>
        {told(board, view)} {also(board, view)} <span>{facts(board, view)}</span>
      </p>
    </a>
  );
}
/** How wide each of the short stories is, in twelfths of the page: no row is like the one above it, and none has a hole. */
const SPANS: Record<'big' | 'small', number[][]> = {
  big: [[], [12], [7, 5], [5, 4, 3], [7, 5, 5, 7], [5, 4, 3, 7, 5], [5, 4, 3, 3, 4, 5]],
  small: [[], [12], [7, 5], [12, 5, 7], [7, 5, 5, 7], [12, 5, 7, 7, 5], [7, 5, 5, 7, 7, 5]],
};

function News({ board, w }: { board: DuelBoard; w: number }) {
  const [ref, seen] = useSeen<HTMLElement>('700px 0px'),
    [box, { w: bw, h: bh }] = useStage<HTMLDivElement>(),
    [all, open] = useState(false),
    phone = w < NARROW,
    stories = useMemo(() => board.news.flatMap((id) => board.duels[id] ?? []), [board]),
    lead = leadOf(stories),
    others = stories.filter((v) => v !== lead),
    few = others.slice(0, 6),
    rest = others.slice(6),
    spans = SPANS[w < 1160 ? 'small' : 'big'][few.length] ?? [],
    pad = phone ? 16 : 40,
    W = phone ? w - 16 : Math.min(1500, w - 72),
    inner = W - pad * 2,
    pw = phone ? inner : Math.round(inner * 0.37),
    ph = Math.round(phone ? inner * 0.92 : pw * 1.04),
    hw = phone ? inner : inner - pw - 44,
    words = useMemo(() => (lead ? wordsOf(board, lead) : []), [board, lead]),
    played = Object.values(board.people).reduce((n, f) => n + f.won, 0),
    today = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(
      new Date(board.at),
    );
  return (
    <section
      ref={ref}
      className={cx('dw-news', phone && 'phone')}
      style={{ width: W }}
      aria-labelledby="dw-news"
    >
      <div
        ref={box}
        className="dw-sheet"
        style={{ padding: `${phone ? 14 : 22}px ${pad}px ${phone ? 22 : 30}px` }}
      >
        {bw > 0 && <Newsprint w={bw} h={bh} seed={5} />}
        <header className="dw-mast">
          <h2 id="dw-news" style={{ fontSize: Math.min(118, inner * (phone ? 0.117 : 0.083)) }}>
            {PRESS}
            <span className="only-read">: the latest results</span>
          </h2>
          <p>
            <span>{today}</span>
            <span>{played > 0 ? `${some(played, 'duel')} so far` : 'No duel yet'}</span>
          </p>
        </header>
        {lead ? (
          <a className="dw-lead" href={duelAt(lead.id)}>
            <div className="dw-words" style={{ width: hw }}>
              <Headline words={words} w={hw} most={phone ? 4 : 3} size={phone ? 110 : 210} />
              <p className="dw-told">
                <b>{told(board, lead)}</b> {also(board, lead)} {facts(board, lead)}.
              </p>
            </div>
            <LeadPhoto board={board} view={lead} w={pw} h={ph} seen={seen} />
          </a>
        ) : (
          <NoNews w={inner} seen={seen} phone={phone} />
        )}
        {few.length > 0 && (
          <div className="dw-shorts">
            {few.map((v, i) => {
              const from = spans.slice(0, i).reduce((n, x) => n + x, 0) % 12,
                span = spans[i] ?? 12;
              return (
                <Short
                  key={v.id}
                  board={board}
                  view={v}
                  span={span}
                  at={cx(from === 0 && 'first', from + span === 12 && 'last')}
                  wide={phone || (inner * span) / 12 > 480}
                  phone={phone}
                />
              );
            })}
          </div>
        )}
        {rest.length > 0 && !all && (
          <button type="button" className="btn dw-turn" onClick={() => open(true)}>
            Turn the page: {rest.length} more
          </button>
        )}
      </div>
      {all && <Page2 board={board} rest={rest} pad={pad} phone={phone} close={() => open(false)} />}
    </section>
  );
}
/** The rest of the results, on a page of its own. */
function Page2({
  board,
  rest,
  pad,
  phone,
  close,
}: {
  board: DuelBoard;
  rest: DuelView[];
  pad: number;
  phone: boolean;
  close: () => void;
}) {
  const [box, { w, h }] = useStage<HTMLDivElement>();
  return (
    <div
      ref={box}
      className="dw-sheet dw-page2"
      style={{ padding: `${phone ? 18 : 28}px ${pad}px ${phone ? 22 : 34}px` }}
    >
      {w > 0 && <Newsprint w={w} h={h} seed={8} under={false} />}
      <h3 className="dw-page2-h">Everything else</h3>
      <ul>
        {rest.map((v) => (
          <li key={v.id}>
            <a href={duelAt(v.id)}>
              <Two board={board} view={v} size={40} />
              <span>
                <b>{told(board, v)}</b>{' '}
                {v.cup && !v.won ? facts(board, v) : `${CARDS[v.card].name}, ${ago(board.at - v.since)}`}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <button type="button" className="btn dw-turn" onClick={close}>
        Fold it up again
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ the ladder */

/** How each rank is printed, from the bottom up: from what colour to what colour, and the ink of the dots. */
const PRINTS: { side: Side; from: string; to: string; ink: string }[] = [
  { side: 'red', from: '#f8ebc6', to: '#dcc17c', ink: '#b1924a' },
  { side: 'blue', from: '#4deaff', to: '#22b4ff', ink: '#1585f2' },
  { side: 'red', from: '#ffc53d', to: '#ff8a26', ink: '#f2620f' },
  { side: 'red', from: '#2a2022', to: '#0d0b0c', ink: '#3d2a06' },
  { side: 'red', from: '#dc0c36', to: '#a20020', ink: '#74001a' },
  { side: 'red', from: '#ffef9a', to: '#ffab1a', ink: '#f0860f' },
];
const START = DUEL_RANKS.findLastIndex((rank) => rank.from <= DUEL_START);
const rankOf = (board: DuelBoard, who: string): number => board.people[who]?.rank ?? START;

/** One place in a line of people. `row` is null for you, before your first duel of the month. */
interface Seat {
  who: string;
  row: DuelLadderRow | null;
  place: number;
  x: number;
  w: number;
}
interface Line {
  y: number;
  /** How high the pictures over the strip are. */
  pic: number;
  x: number;
  w: number;
  seats: Seat[];
}
interface Rung {
  rank: number;
  y: number;
  h: number;
  /** Where its words start, and how much room they have. */
  x: number;
  w: number;
  lines: Line[];
}
interface Plan {
  rungs: Rung[];
  h: number;
  /** The upper edge of the strip with number one's name, how far they rise over the sheet, how much of its width is theirs. */
  strip: number;
  up: number;
  zone: number;
  /** Nobody is on it this month: everybody waits where they start. */
  crowd: { x: number; y: number; w: number; h: number } | null;
}
/** So many people over lines of at most `most`: no line with one left over. */
const evenly = (n: number, most: number): number[] => {
  const lines = Math.ceil(n / most);
  return Array.from({ length: lines }, (_, i) => Math.floor(n / lines) + (i < n % lines ? 1 : 0));
};
/** Where everything on the sheet goes. Ranks without anybody stay thin, the others grow with the people in them. */
function planOf(board: DuelBoard, W: number, phone: boolean): Plan {
  const { ladder, me } = board,
    edge = phone ? 7 : 11,
    m = phone ? 14 : 28,
    zone = Math.round(W * (phone ? 0.5 : 0.37)),
    first = ladder[0],
    top = first ? rankOf(board, first.who) : START,
    thin = phone ? 50 : first ? 62 : 74,
    head = phone ? 84 : 152,
    rail = phone ? 34 : 44,
    under = phone ? 62 : 84;
  let y = edge,
    strip = 0,
    crowd: Plan['crowd'] = null;
  const rungs = [5, 4, 3, 2, 1, 0].map((rank): Rung => {
    const own = rank === top,
      from = y,
      x = rank >= top ? zone + (phone ? 6 : 18) : m,
      w = W - x - m,
      lines: Line[] = [];
    let left: Omit<Seat, 'x' | 'w'>[] = ladder.flatMap((row, i) =>
      i > 0 && rankOf(board, row.who) === rank ? [{ who: row.who, row, place: i + 1 }] : [],
    );
    if (first && rank === START && me !== null && !ladder.some((row) => row.who === me))
      left.push({ who: me, row: null, place: 0 });
    if (!own && !left.length) {
      y += thin;
      return { rank, y: from, h: thin, x, w, lines };
    }
    let at = from + head;
    if (own && phone) {
      // number one has the first line of a phone for themselves
      strip = from + 204;
      at = strip + 74;
    }
    if (own && !first) {
      const h = phone ? 170 : 300;
      crowd = { x: edge, y: at - (phone ? 6 : 34), w: W - edge * 2, h };
      if (!phone) strip = crowd.y + h - 44;
      y = crowd.y + h + (phone ? 92 : 112);
      return { rank, y: from, h: y - from, x, w, lines };
    }
    const line = (n: number, x0: number, most: number) => {
      const room = W - x0 - m,
        // the higher up, the bigger
        share = Array.from({ length: n }, (_, i) => 0.965 ** i),
        all = Math.min(room, n * most),
        k = all / (share.reduce((a, b) => a + b, 0) || 1),
        pic = Math.round(Math.max(phone ? 0 : 150, k * (phone ? 0.86 : 0.88)));
      let sx = x0 + (n ? (room - all) / 2 : 0);
      const start = sx,
        seats = left.slice(0, n).map((s, i) => {
          const seat = { ...s, x: sx, w: (share[i] ?? 1) * k };
          sx += seat.w;
          return seat;
        });
      lines.push({ y: at, pic, x: start, w: sx - start, seats });
      left = left.slice(n);
      return pic;
    };
    if (own && !phone) {
      // beside number one there is less room
      const pic = line(Math.min(left.length, left.length === 4 ? 2 : 3), x, W * 0.215);
      strip = at + pic - 30;
      at += pic + rail + under + 58;
    }
    for (const n of evenly(left.length, phone ? 3 : 6))
      at += line(n, m, phone ? W * 0.36 : W * 0.235) + rail + under + (phone ? 24 : 46);
    y = at - (phone ? 8 : 20);
    return { rank, y: from, h: y - from, x, w, lines };
  });
  return {
    rungs,
    crowd,
    strip,
    zone,
    h: y + edge,
    up: Math.round(Math.max(phone ? 112 : 158, (phone ? 330 : W * 0.63) - strip)),
  };
}

/** The sheet itself: cream paper, and on it one print under the other, each torn along its upper edge. */
function paintRungs(g: G, W: number, plan: Plan, a: number, phone: boolean): void {
  const d = g.getTransform().a || 1,
    H = plan.h,
    b = phone ? 7 : 11,
    w = W - b * 2,
    edge = tear(
      [
        [a, a],
        [a + W, a],
        [a + W, a + H],
        [a, a + H],
        [a, a],
      ],
      9,
      0.6,
    );
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 20 * d;
  g.shadowOffsetY = 9 * d;
  g.fillStyle = '#fffdf6';
  g.beginPath();
  trace(g, edge);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, edge);
  g.clip();
  paper(g, W + a * 2, H + a * 2, 0.6);
  plan.rungs.forEach(({ rank, y, h, lines }, i) => {
    const print = PRINTS[rank],
      full = lines.length > 0 || (plan.crowd !== null && rank === START);
    if (!print) return;
    const hh = h + (i === plan.rungs.length - 1 ? 0 : 16),
      shape = (up: number, s: number): Pt[] => [
        ...(i
          ? torn(-3, -up, w + 3, -up, s, phone ? 0.5 : 0.8)
          : ([
              [0, 0],
              [w, 0],
            ] as Pt[])),
        [w + 3, hh],
        [-3, hh],
      ];
    g.save();
    g.translate(a + b, a + y);
    g.beginPath();
    g.rect(0, -18, w, hh + 18);
    g.clip();
    printed(g, print.side, w, hh, {
      shape: shape(0, 21 + rank * 5),
      core: i ? shape(5, 60 + rank * 5) : undefined,
      stops: [
        [0, print.from],
        [1, print.to],
      ],
      ink: print.ink,
      sun: rank === 3 ? undefined : [full && rank >= START ? plan.zone * 0.5 : w * 0.5, full ? 70 : h * 0.5],
      n: 28,
      step: phone ? 6 : 9,
      dots: rank === 3 ? null : full ? [0.35, 2.6] : [0.2, 2.2],
      wear: rank === 3 || rank === 4 ? 0.14 : 0.24,
    });
    if (rank === 3) {
      g.beginPath();
      trace(g, shape(0, 21 + rank * 5));
      g.clip();
      sun(g, w * 0.62, full ? 60 : h * 0.5, w, 40, 'rgba(228,0,46,.62)', 0.04);
      paper(g, w, hh, 0.4);
    }
    g.restore();
  });
  folds(g, W + a * 2, H + a * 2, 0.2);
  g.restore();
}
/** Head and shoulders of somebody standing in a line. Before their first duel of the month they are a hole cut out of black paper. */
function Head({ champ, w, h, gone }: { champ: string; w: number; h: number; gone?: boolean }) {
  return (
    <Bake
      w={w * 1.32}
      h={h * 1.2}
      style={{ left: -w * 0.16, top: -h * 0.2 }}
      need={[bustFile(champ, w, h)]}
      on={[champ, gone]}
      draw={(g) => {
        const b = cutBust(champ, 'red', w, h, g.getTransform().a || 1);
        putBust(g, gone ? inkOf(b, '#0d0b0c') : b, w * 0.16, h * 0.2, w, h);
      }}
    />
  );
}
/** "3 in a row", on a bit of tape. */
const Tape = ({ children, tilt = -4, top }: { children: ReactNode; tilt?: number; top?: number }) => (
  <span className="dw-tape" style={{ rotate: `${tilt}deg`, top }}>
    {children}
  </span>
);
export const record = (row: { won: number; lost: number }): string => `${row.won} won, ${row.lost} lost`;

function OnRung({
  board,
  seat,
  pic,
  phone,
  seen,
}: {
  board: DuelBoard;
  seat: Seat;
  pic: number;
  phone: boolean;
  seen: boolean;
}) {
  const { who, row, place, x, w } = seat,
    me = who === board.me,
    sh = phone ? 34 : 44,
    no = phone ? 19 : 27,
    room = w - (place > 9 ? no * 1.35 : place ? no * 0.8 : 0) - (phone ? 14 : 26);
  return (
    <li style={{ left: x, width: w }}>
      <a className={cx('dw-man', me && 'me')} href={cardOf(who)}>
        <span className="dw-man-pic" style={{ height: pic + 12 }}>
          {seen && <Head champ={champOf(board, who)} w={w} h={pic + 12} gone={!row} />}
        </span>
        {row && row.run > 1 && (
          <Tape tilt={place % 2 ? -4 : 3} top={pic - (phone ? 30 : 38)}>
            {row.run} in a row
          </Tape>
        )}
        <span className="dw-man-name" style={{ height: sh, marginTop: -12 }}>
          {me && seen && (
            <Bake
              w={w + 30}
              h={sh + 58}
              style={{ left: -15, top: -29 }}
              on={[]}
              draw={(g) => strip(g, 'red', w + 30, sh + 58, 40)}
            />
          )}
          {place > 0 && <b style={{ fontSize: no }}>{place}</b>}
          <Name w={room} h={sh}>
            {me ? 'You' : called(board, who)}
          </Name>
        </span>
        <span className="dw-man-under">
          {row ? (
            <>
              <b>{row.points}</b> <span>{record(row)}</span>
            </>
          ) : (
            <span>You start at {DUEL_START}</span>
          )}
        </span>
      </a>
    </li>
  );
}
/** The strip of paper a line of people stands behind. */
const Rail = ({ x, w, y, h, seed }: { x: number; w: number; y: number; h: number; seed: number }) => (
  <Bake
    className="dw-rail"
    w={w + 44}
    h={h + 48}
    style={{ left: x - 22, top: y - 24 }}
    on={[seed]}
    draw={(g) => strip(g, 'paper', w + 44, h + 48, seed)}
  />
);
/** Everybody in the group where they start, in rows like in a stand. In no order: nobody has won anything yet. */
function Crowd({ board, w, h, phone }: { board: DuelBoard; w: number; h: number; phone: boolean }) {
  const champs = useMemo(() => {
      const mix = (s: string) => [...s].reduce((n, c) => (n * 33 + c.charCodeAt(0)) >>> 0, 5381);
      return Object.keys(board.people)
        .filter((who) => who !== board.me)
        .sort((a, b) => mix(a) - mix(b))
        .map((who) => champOf(board, who))
        .filter((c, i, all) => c !== 'New' && all.indexOf(c) === i);
    }, [board]),
    size = phone ? 92 : 150,
    rows = [0.72, 0.85, 1].map((k, i, all) => {
      const s = size * k,
        n = Math.max(2, Math.round(w / (s * 0.84)) - (i % 2));
      return { s, n, y: h - size * 0.98 - (all.length - 1 - i) * (h - size * 1.06) * 0.46, from: 0 };
    });
  let from = 0;
  for (const row of rows) {
    row.from = from;
    from += row.n;
  }
  const files = champs.slice(0, from);
  return (
    <Bake
      w={w}
      h={h + 44}
      style={{ top: -44 }}
      need={files.map((c) => bustFile(c, size, size))}
      on={[files.join(), w, h]}
      draw={(g) => {
        const d = g.getTransform().a || 1;
        g.translate(0, 44);
        rows.forEach(({ s, n, y, from: f }, r) => {
          for (let i = 0; i < n; i++) {
            const champ = files[f + i];
            if (!champ) continue;
            const x = n > 1 ? ((w - s) * i) / (n - 1) : (w - s) / 2;
            putBust(
              g,
              cutBust(champ, i % 3 ? 'blue' : 'red', s, s, d, '#fff', 2.2),
              x,
              y + (i % 2 ? 5 : 0),
              s,
              s,
            );
          }
          if (r === rows.length - 1) return;
          // the board in front of them, torn out of the same print, a little darker the further back
          const top = y + s * 0.86,
            board = torn(-20, top, w + 20, top, 14 + r * 3, 0.5) as Pt[],
            put = (up: number, fill: string) => {
              g.fillStyle = fill;
              g.beginPath();
              trace(g, [...board.map(([x, z]): Pt => [x, z - up]), [w + 20, top + 60], [-20, top + 60]]);
              g.fill();
            };
          g.save();
          g.shadowColor = 'rgba(60,10,0,.5)';
          g.shadowBlur = 8 * d;
          put(phone ? 2 : 4, '#fffdf6');
          g.restore();
          put(0, r ? '#ff9a2c' : '#f27d18');
        });
      }}
    />
  );
}
/** Number one of the month: cut out of the sheet with scissors, and too big for it. Before the first duel nobody knows who it is. */
function NumberOne({
  board,
  W,
  over,
  plan,
  phone,
  seen,
}: {
  board: DuelBoard;
  W: number;
  over: number;
  plan: Plan;
  phone: boolean;
  seen: boolean;
}) {
  const row = board.ladder[0] ?? null,
    who = row?.who ?? null,
    // on the first day it could be you
    champ = champOf(board, who ?? board.me),
    me = who !== null && who === board.me,
    { zone, up, strip: sy } = plan,
    sh = phone ? 50 : 76,
    air = 20,
    // up to where the words of the ranks start: nothing ever lies over them
    fw = zone + over - (phone ? 2 : 4),
    fh = up + sy + sh * 0.5,
    none = champ === 'New' ? META[champ] : undefined,
    z = (up + sy) / 1190,
    r = none ? none.face[2] * z : Math.min(fw * 0.18, fh * 0.135),
    at: Pt = [fw * 0.5 + air, none ? none.face[1] * z + air : Math.max(r * 2.5, fh * 0.27) + air],
    sw = phone ? W * 0.94 : fw + 30,
    inside = (
      <>
        {seen && (
          <Bake
            w={fw + air * 2}
            h={fh + air}
            style={{ left: -over - air, top: -up - air }}
            need={[cutFile(champ)]}
            on={[champ, sy]}
            draw={(g) => {
              const x1 = fw + air,
                h = fh + air;
              man(g, champ, 'blue', x1, h, at, r, {
                lift: 14,
                reach: sy + up + air + 12,
                crop: [
                  [air * 1.6, air * 0.4],
                  [x1 * 0.74, air * 0.3],
                  [x1 - 2, h * 0.2],
                  [x1 - 9, h + 40],
                  [air * 0.5, h + 40],
                  [air * 0.8, h * 0.4],
                ],
              });
            }}
          />
        )}
        <Pasted
          x={phone ? -2 : -over - 12}
          y={sy}
          w={sw}
          h={sh}
          tone="gold"
          seed={17}
          tilt={phone ? -0.8 : -1.6}
          fill={0.64}
        >
          {shout(row ? `1 ${me ? 'You' : called(board, who)}` : 'Could be you')}
        </Pasted>
      </>
    );
  if (!row || who === null)
    return (
      <div className="dw-one">
        {inside}
        <span className="only-read">Nobody is number one yet.</span>
      </div>
    );
  return (
    <a
      className={cx('dw-one', `r${rankOf(board, who)}`)}
      href={cardOf(who)}
      aria-label={`Number one: ${called(board, who)}, ${row.points} points, ${record(row)}`}
    >
      {inside}
      <span
        className="dw-one-under"
        style={
          phone
            ? { left: zone + 8, top: sy - 112, width: W - zone - 20 }
            : { left: 24, top: sy + sh + 20, width: zone }
        }
      >
        <b>{row.points}</b>
        <span>
          {record(row)}
          {row.run > 1 && <Tape tilt={-2}>{row.run} in a row</Tape>}
        </span>
      </span>
    </a>
  );
}

function Ladder({ board, w, side }: { board: DuelBoard; w: number; side?: ReactNode }) {
  const [ref, seen] = useSeen<HTMLElement>('700px 0px'),
    phone = w < NARROW,
    T = phone ? w - 16 : Math.min(1560, w - 72),
    over = phone ? 8 : side ? Math.round(T * 0.075) : 26,
    note = side ? Math.round(Math.min(400, Math.max(300, T * 0.25))) : 0,
    W = phone ? T : T - over - note - (side ? 44 : 0),
    plan = useMemo(() => planOf(board, W, phone), [board, W, phone]),
    first = board.ladder[0],
    top = first ? rankOf(board, first.who) : START,
    a = 26,
    month = monthName(board.month, board.at),
    [year, no] = board.month.split('-').map(Number),
    next = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(
      new Date(year ?? 2026, no ?? 12, 1),
    ),
    x = plan.zone + (phone ? 6 : 18),
    rw = W - x - (phone ? 8 : 0),
    { crowd } = plan;
  return (
    <section
      ref={ref}
      className={cx('dw-ladder', phone && 'phone')}
      style={{ width: T, paddingLeft: phone ? 0 : over }}
      aria-labelledby="dw-ladder"
    >
      <div className="dw-rungs" style={{ width: W, height: plan.h, marginTop: plan.up }}>
        {seen && (
          <Bake
            w={W + a * 2}
            h={plan.h + a * 2}
            style={{ left: -a, top: -a }}
            on={[plan]}
            draw={(g) => paintRungs(g, W, plan, a, phone)}
          />
        )}
        <header style={{ left: x, width: rw, height: plan.up }}>
          <h2 id="dw-ladder" aria-label={`${whose(month)} ladder`}>
            {(phone ? [whose(month), 'ladder'] : [`${whose(month)} ladder`]).map((line) => (
              <Fit key={line} w={rw} size={phone ? 62 : 150} min={56}>
                {shout(line)}
              </Fit>
            ))}
          </h2>
          {!phone && (
            <p>
              On {next} everybody starts at {DUEL_START} again.
            </p>
          )}
        </header>
        {/* who is on it, from the top down: number one comes first, wherever they stand */}
        <NumberOne board={board} W={W} over={over} plan={plan} phone={phone} seen={seen} />
        {plan.rungs.map((rung) => {
          const { rank, y, h, lines } = rung,
            own = rank === top,
            thin = !lines.length && !own,
            from = DUEL_RANKS[rank]?.from,
            hw = rung.w - (phone ? 7 : 0);
          return (
            <section
              key={rank}
              className={cx('dw-rung', `r${rank}`, thin && 'thin', own && 'own')}
              style={{ top: y, height: h }}
            >
              <div className="dw-rung-head" style={{ left: rung.x, width: hw }}>
                <h3>
                  <Fit
                    w={
                      phone
                        ? own
                          ? hw
                          : Math.min(hw - (rank > top ? 72 : thin ? 88 : 104), thin ? 230 : 270)
                        : Math.min(hw - 160, thin ? W * 0.44 : W * 0.7)
                    }
                    size={thin ? (phone ? 28 : 48) : phone ? 58 : 118}
                    min={56}
                  >
                    {shout(rankName(rank))}
                  </Fit>
                </h3>
                <p>{rank ? `from ${from}` : `under ${DUEL_RANKS[1].from}`}</p>
              </div>
              {lines.map((line, i) => (
                <ol key={i} start={line.seats[0]?.place || undefined} style={{ top: line.y - y }}>
                  {seen && line.seats.length > 0 && (
                    <Rail
                      x={line.x}
                      w={line.w}
                      y={line.pic}
                      h={phone ? 34 : 44}
                      seed={70 + rank * 9 + i * 4}
                    />
                  )}
                  {line.seats.map((seat) => (
                    <OnRung
                      key={seat.who}
                      board={board}
                      seat={seat}
                      pic={line.pic}
                      phone={phone}
                      seen={seen}
                    />
                  ))}
                </ol>
              ))}
              {own && first && !phone && !lines[0]?.seats.length && (
                <p className="dw-alone" style={{ left: rung.x, width: rung.w, top: (lines[0]?.y ?? y) - y }}>
                  Nobody else up here yet.
                </p>
              )}
              {own && crowd && (
                <div className="dw-start" style={{ left: crowd.x, top: crowd.y - y, width: crowd.w }}>
                  <div style={{ height: crowd.h }}>
                    {seen && <Crowd board={board} w={crowd.w} h={crowd.h} phone={phone} />}
                    {seen && (
                      <Pasted
                        x={phone ? -4 : rung.x - crowd.x}
                        y={crowd.h - (phone ? 22 : 34)}
                        w={phone ? crowd.w + 8 : W - rung.x + 8}
                        h={phone ? 40 : 56}
                        seed={33}
                        tilt={0.5}
                      >
                        {`EVERYBODY STARTS HERE, AT ${DUEL_START}`}
                      </Pasted>
                    )}
                    <span className="only-read">Everybody starts here, at {DUEL_START}.</span>
                  </div>
                  <p style={{ marginLeft: rung.x - crowd.x }}>
                    <Fit w={phone ? crowd.w - 14 : W - rung.x - 30} size={phone ? 23 : 38} min={56}>
                      Win one duel and you are number one.
                    </Fit>
                  </p>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {side && (
        <div className="dw-side" style={{ width: note }}>
          {side}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ the titles */

type Spot = [x: number, y: number, w: number, h: number];
/** Where the eight posters hang, in hundredths of the wall's width: never two of the same size next to each other. */
const HANG: Record<'big' | 'mid' | 'phone', { h: number; at: Record<DuelTitleId, Spot> }> = {
  big: {
    h: 91,
    at: {
      boss: [0, 0, 31, 51],
      blood: [33, 0, 40, 24.5],
      giant: [33, 26.5, 40, 24.5],
      farmer: [75, 0, 25, 30],
      counter: [75, 32, 25, 30],
      trick: [0, 53, 44, 38],
      alive: [46, 53, 27, 38],
      inter: [75, 64, 25, 27],
    },
  },
  mid: {
    h: 163,
    at: {
      boss: [0, 0, 44, 72],
      blood: [46, 0, 54, 34],
      farmer: [46, 36, 26, 36],
      counter: [74, 36, 26, 36],
      giant: [0, 74, 56, 38],
      alive: [58, 74, 42, 56],
      trick: [0, 114, 56, 49],
      inter: [58, 132, 42, 31],
    },
  },
  phone: {
    h: 684,
    at: {
      boss: [0, 0, 100, 132],
      blood: [0, 137, 100, 84],
      farmer: [0, 226, 48.5, 100],
      counter: [51.5, 226, 48.5, 100],
      giant: [0, 331, 100, 84],
      trick: [0, 420, 100, 94],
      alive: [0, 519, 100, 88],
      inter: [0, 612, 100, 72],
    },
  },
};
const TILT: Record<DuelTitleId, number> = {
  boss: -0.7,
  blood: 0.6,
  giant: -0.5,
  farmer: 1,
  counter: -1,
  trick: 0.5,
  alive: -0.8,
  inter: 1.2,
};
/** What it takes: to be the first, or to take it from whoever has it. */
function takes(id: DuelTitleId, value: number | null, mine: boolean): string {
  const n = value === null ? (DUEL_TITLES.find((t) => t.id === id)?.least ?? 1) : value + 1,
    yours = 'and it is yours.';
  if (id === 'inter')
    return value === null ? `Lose ${n} in a row ${yours} Please do not.` : 'One win and it goes in the bin.';
  if (mine) return 'It is yours until somebody does better.';
  switch (id) {
    case 'blood':
      return `Get ${n} first bloods in a row ${yours}`;
    case 'giant':
      return `Beat somebody ${n} points above you ${yours}`;
    case 'alive':
      return `Stay alive for ${n} duels in a row ${yours}`;
    case 'trick':
      return `Win ${n} in a row on one champion ${yours}`;
    case 'counter':
      return `Win Enemy's Choice ${n} times in a row ${yours}`;
    case 'farmer':
      return value === null
        ? `Win by 100 CS ${yours} The PC app has to see the game.`
        : `Get 100 CS before ${clock(value)} ${yours} The PC app has to see the game.`;
    case 'boss':
      return `Keep the crown ${n === 1 ? 'once' : `${n} times in one reign`} ${yours}`;
  }
}
/** A poster: white paper torn by hand, the print on it, and whoever stands on it. `up`: how far they come out of it at the top. */
function Print({
  w,
  h,
  seed,
  from,
  to,
  side = 'red',
  dot,
  rays,
  files = [],
  on = [],
  up = 0,
  draw,
}: {
  w: number;
  h: number;
  seed: number;
  from: string;
  to: string;
  side?: Side;
  dot: string | null;
  /** Where the light comes from, and what colour it has. */
  rays?: [number, number, string];
  files?: string[];
  on?: unknown[];
  up?: number;
  draw?: (g: G) => void;
}) {
  const a = 24;
  return (
    <Bake
      w={w + a * 2}
      h={h + a * 2 + up}
      style={{ left: -a, top: -a - up }}
      need={files}
      on={[seed, ...on]}
      draw={(g) => {
        const d = g.getTransform().a || 1,
          b = 7,
          box = (o: number, s: number) =>
            tear(
              [
                [-o, -o],
                [w + o, -o],
                [w + o, h + o],
                [-o, h + o],
                [-o, -o],
              ],
              s,
              0.4,
            );
        g.translate(a, a + up);
        g.save();
        g.shadowColor = 'rgba(0,0,0,.55)';
        g.shadowBlur = 16 * d;
        g.shadowOffsetY = 8 * d;
        g.fillStyle = '#fffdf6';
        g.beginPath();
        trace(g, box(0, seed));
        g.fill();
        g.restore();
        g.save();
        g.beginPath();
        trace(g, box(-b, seed + 5));
        g.clip();
        printed(g, side, w, h, {
          stops: [
            [0, from],
            [1, to],
          ],
          dots: null,
        });
        if (rays) sun(g, rays[0], rays[1], Math.hypot(w, h), 26, rays[2], 0.06);
        if (dot) dots(g, 0, 0, w, h, Math.max(5, w / 62), dot, 0.4, 1.7);
        folds(g, w, h, 0.24);
        g.restore();
        draw?.(g);
      }}
    />
  );
}
/** Letters that fill their line, one under the other. */
const Lines = ({ w, size, of, min = 60 }: { w: number; size: number; of: string[]; min?: number }) => (
  <>
    {of.map((line) => (
      <Fit key={line} w={w} size={size} min={min}>
        {shout(line)}
      </Fit>
    ))}
  </>
);

function Title({
  board,
  id,
  w,
  h,
  seen,
  phone,
}: {
  board: DuelBoard;
  id: DuelTitleId;
  w: number;
  h: number;
  seen: boolean;
  phone: boolean;
}): ReactNode {
  const has = board.titles[id],
    who = has?.who ?? null,
    mine = who !== null && who === board.me,
    champ = has?.champ && META[has.champ] ? has.champ : champOf(board, who),
    name = who === null ? 'Nobody yet' : mine ? 'You' : called(board, who),
    say = has ? `${titleValue(id, has.value, has.champ)}.` : '',
    how = takes(id, has?.value ?? null, mine),
    title = titleName(id),
    file = cutFile(champ),
    on = [champ, who],
    tone = who === null ? 'paper' : 'gold',
    /** Somebody inside a part of the poster, free above it. */
    put = (g: G, c: string, side: Side, zone: Spot, at: Pt, r: number, more: Stand = {}) => {
      const [x, y, zw, zh] = zone;
      g.save();
      g.beginPath();
      g.rect(x, y - 400, zw, zh + 400);
      g.clip();
      g.translate(x, y);
      // the mystery figure whole, with the question mark
      const none = c === 'New' ? META[c] : undefined,
        z = zh / 1190;
      man(g, c, side, zw, zh, none ? [at[0], none.face[1] * z] : at, none ? none.face[2] * z : r, {
        reach: zh + 4,
        ...more,
      });
      g.restore();
    },
    words = (
      <p>
        {say && <b>{say} </b>}
        {how}
      </p>
    );
  switch (id) {
    case 'boss': {
      const zh = h * 0.63;
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={3}
              from="#2b2022"
              to="#0d0b0c"
              dot={null}
              rays={[w * 0.5, h * 0.3, 'rgba(255,198,41,.6)']}
              files={[file]}
              on={on}
              up={56}
              draw={(g) =>
                put(
                  g,
                  champ,
                  'blue',
                  [7, 0, w - 14, zh],
                  [w * 0.5, zh * 0.42],
                  Math.min(w * 0.17, zh * 0.17),
                  {
                    crown: true,
                    lift: 14,
                  },
                )
              }
            />
          )}
          <Pasted x={-10} y={zh - 30} w={w * 0.86} h={phone ? 54 : 62} tone={tone} seed={6} tilt={-1.4}>
            {shout(name)}
          </Pasted>
          <div className="dw-t-in gold" style={{ left: 24, right: 24, top: zh + (phone ? 40 : 50) }}>
            <h3>
              <Lines w={w - 48} size={phone ? 76 : 92} of={[title]} />
            </h3>
            {words}
          </div>
        </>
      );
    }
    case 'blood': {
      const half = w * 0.47;
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={14}
              from="#e80a35"
              to="#9c001f"
              dot="#6d0017"
              rays={[half * 0.5, h * 0.4, 'rgba(255,60,80,.6)']}
              files={[file]}
              on={on}
              up={40}
              draw={(g) =>
                put(g, champ, 'blue', [7, 0, half, h - 8], [half * 0.5, h * 0.4], h * 0.2, { lift: 11 })
              }
            />
          )}
          <Pasted
            x={-8}
            y={h - (phone ? 50 : 58)}
            w={half + 6}
            h={phone ? 38 : 44}
            tone={tone}
            seed={9}
            tilt={-1.5}
          >
            {shout(name)}
          </Pasted>
          <div className="dw-t-in paper" style={{ left: half + 26, right: 20, top: 24 }}>
            <h3 aria-label={title}>
              <Lines w={w - half - 46} size={h * 0.24} of={title.split(' ')} />
            </h3>
            {words}
          </div>
        </>
      );
    }
    case 'giant': {
      const duel = has ? board.duels[has.duel] : undefined,
        foe = duel ? champsIn(board, duel)[duel.a === who ? 'b' : 'a'] : 'Chogath',
        giant = foe !== 'New' && META[foe] && !photo(foe) ? foe : 'Chogath',
        zw = w * 0.4,
        // with an owner there is more to read above the figure
        zh = h * (has ? 0.38 : 0.56);
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={23}
              side="blue"
              from="#46e6ff"
              to="#1a9bff"
              dot="#0f79ee"
              rays={[w * 0.74, h * 0.4, 'rgba(255,255,255,.4)']}
              files={[file, cutFile(giant)]}
              on={[...on, giant]}
              up={26}
              draw={(g) => {
                const at: Pt = [w * 0.77, h * 0.36],
                  r = h * 0.2;
                g.save();
                g.beginPath();
                g.rect(0, -26, w - 7, h + 19);
                g.clip();
                man(g, giant, 'red', w + r, h - 7, at, r, { lift: 12, crop: bust(at, r, 23, 1.28, 1.9) });
                g.restore();
                put(g, champ, 'blue', [12, h - zh, zw, zh - 8], [zw * 0.46, zh * 0.42], zh * 0.2, {
                  lift: 9,
                });
              }}
            />
          )}
          <Pasted
            x={zw * 0.5}
            y={h - (phone ? 48 : 54)}
            w={w - zw * 0.5 + 8}
            h={phone ? 38 : 42}
            tone={tone}
            seed={19}
            tilt={1}
          >
            {shout(name)}
          </Pasted>
          <div className="dw-t-in" style={{ left: 24, width: w * 0.5 - 30, top: 24 }}>
            <h3>
              <Lines w={w * 0.5 - 30} size={phone ? 58 : 76} of={[title]} />
            </h3>
            {words}
          </div>
        </>
      );
    }
    case 'farmer':
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={31}
              from="#ffe257"
              to="#ffb41f"
              dot="#f08a10"
              rays={[w * 0.5, h * 0.2, 'rgba(255,255,230,.6)']}
              files={[file]}
              on={on}
              draw={(g) =>
                put(
                  g,
                  champ,
                  'red',
                  [7, h * (phone ? 0.7 : 0.62), w - 14, h * (phone ? 0.3 : 0.38) - 8],
                  [w * 0.52, h * (phone ? 0.13 : 0.17)],
                  h * (phone ? 0.08 : 0.1),
                  {
                    lift: 9,
                  },
                )
              }
            />
          )}
          <div className="dw-t-in" style={{ left: 18, right: 18, top: 22 }}>
            <h3>
              <Lines w={w - 36} size={phone ? 34 : 54} of={[title]} />
            </h3>
            <Fit w={w - 36} size={phone ? 88 : 128} min={70}>
              {has ? clock(has.value) : '?:??'}
            </Fit>
            <p>{how}</p>
          </div>
          <Pasted
            x={-8}
            y={h - (phone ? 46 : 54)}
            w={w * 0.9}
            h={phone ? 36 : 42}
            tone={tone}
            seed={27}
            tilt={-1.6}
          >
            {shout(name)}
          </Pasted>
        </>
      );
    case 'counter': {
      const top = h * 0.47;
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={42}
              from="#fffdf6"
              to="#f3ecda"
              dot={null}
              files={[file, ...cardFiles('choice'), ...WEARS]}
              on={on}
              up={14}
              draw={(g) => {
                const cw = w * 0.48,
                  ch = top * 0.86;
                g.save();
                g.translate(w * 0.28, top * 0.52);
                g.rotate(-0.11);
                g.shadowColor = 'rgba(0,0,0,.45)';
                g.shadowBlur = 10 * (g.getTransform().a || 1);
                g.fillStyle = '#fffdf6';
                g.fillRect(-cw / 2 - 6, -ch / 2 - 6, cw + 12, ch + 12);
                g.shadowColor = 'transparent';
                g.beginPath();
                g.rect(-cw / 2, -ch / 2, cw, ch);
                g.clip();
                g.translate(-cw / 2, -ch / 2);
                paintCard(g, 'choice', cw, ch);
                g.restore();
                put(g, champ, 'red', [w * 0.42, 0, w * 0.58 - 8, top], [w * 0.31, top * 0.46], top * 0.2, {
                  lift: 9,
                });
              }}
            />
          )}
          <Pasted
            x={w * 0.14}
            y={top - (phone ? 20 : 24)}
            w={w * 0.86 + 8}
            h={phone ? 36 : 44}
            tone={tone}
            seed={36}
            tilt={1.2}
          >
            {shout(name)}
          </Pasted>
          <div className="dw-t-in" style={{ left: 18, right: 18, top: top + (phone ? 30 : 38) }}>
            <h3>
              <Lines w={w - 36} size={phone ? 34 : 58} of={[title]} />
            </h3>
            {words}
          </div>
        </>
      );
    }
    case 'trick': {
      const zh = h * (phone ? 0.46 : 0.55);
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={55}
              from="#1d1718"
              to="#0d0b0c"
              dot={null}
              files={[file]}
              on={on}
              draw={(g) => {
                const n = 4,
                  zw = (w - 14) / n;
                (
                  [
                    ['blue', '#19e3ff', '#1673ff'],
                    ['red', '#ff5a1f', '#e4002e'],
                    ['blue', '#ffe257', '#ffb01f'],
                    ['red', '#fffdf6', '#e9dfc6'],
                  ] as const
                ).forEach(([side, a, b], i) => {
                  g.save();
                  g.beginPath();
                  g.rect(7 + zw * i, 7, zw + 0.6, zh - 7);
                  g.clip();
                  g.translate(7 + zw * i, 7);
                  printed(g, side, zw, zh, {
                    stops: [
                      [0, a],
                      [1, b],
                    ],
                    sun: [zw / 2, zh * 0.4],
                    n: 16,
                    step: Math.max(4, zw / 22),
                    dots: [0.3, 1.8],
                  });
                  const none = champ === 'New' ? META[champ] : undefined,
                    z = zh / 1190;
                  man(
                    g,
                    champ,
                    i % 2 ? 'red' : 'blue',
                    zw,
                    zh,
                    [zw / 2, none ? none.face[1] * z + 8 : zh * 0.4],
                    none ? none.face[2] * z : Math.min(zw * 0.27, zh * 0.19),
                    { lift: 7, reach: zh },
                  );
                  g.restore();
                });
              }}
            />
          )}
          <Pasted
            x={-10}
            y={zh - (phone ? 18 : 24)}
            w={w * 0.7}
            h={phone ? 40 : 52}
            tone={tone}
            seed={47}
            tilt={-1}
          >
            {shout(name)}
          </Pasted>
          <div className="dw-t-in gold" style={{ left: 22, right: 22, top: zh + (phone ? 34 : 44) }}>
            <h3>
              <Lines w={w - 44} size={phone ? 60 : 104} of={[title]} />
            </h3>
            {words}
          </div>
        </>
      );
    }
    case 'alive': {
      const zh = h * 0.72;
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={63}
              side="blue"
              from="#eafcff"
              to="#a9ecff"
              dot="#6ed4f7"
              files={[file]}
              on={on}
              draw={(g) => {
                const low = phone ? 82 : 104,
                  room = zh - low;
                g.save();
                g.beginPath();
                g.rect(0, low - 10, w, room + 10);
                g.clip();
                put(
                  g,
                  champ,
                  'blue',
                  [7, low, w - 14, room],
                  [w * 0.5, room * 0.36],
                  Math.min(w * 0.17, room * 0.19),
                  {
                    lift: 12,
                    edge: '#ffc629',
                  },
                );
                g.restore();
              }}
            />
          )}
          <div className="dw-t-in" style={{ left: 20, right: 20, top: 22 }}>
            <h3>
              <Lines w={w - 40} size={phone ? 62 : 66} of={[title]} />
            </h3>
          </div>
          <Pasted
            x={w * 0.1}
            y={zh - (phone ? 26 : 30)}
            w={w * 0.9 + 8}
            h={phone ? 42 : 48}
            tone={tone}
            seed={58}
            tilt={1.3}
          >
            {shout(name)}
          </Pasted>
          <div className="dw-t-in" style={{ left: 20, right: 20, top: zh + (phone ? 30 : 36) }}>
            {words}
          </div>
        </>
      );
    }
    case 'inter':
      return (
        <>
          {seen && (
            <Print
              w={w}
              h={h}
              seed={71}
              from="#fff8e2"
              to="#f7e7b9"
              dot={null}
              files={[bustFile(champ, 100, 100), ...WEARS]}
              on={on}
              draw={(g) => {
                g.strokeStyle = '#b8871a';
                g.lineWidth = 3;
                g.strokeRect(17, 17, w - 34, h - 34);
                g.lineWidth = 1;
                g.strokeRect(23, 23, w - 46, h - 46);
                if (who === null) return;
                const s = Math.min(w * 0.27, h * 0.3);
                putBust(
                  g,
                  cutBust(champ, 'red', s, s, g.getTransform().a || 1),
                  w - s - 30,
                  h - s - 24,
                  s,
                  s,
                );
              }}
            />
          )}
          <div className="dw-t-in cert" style={{ left: 34, right: 34, top: phone ? 32 : 36 }}>
            <h3>{title}</h3>
            {has ? (
              <p>
                This is to certify that <b>{mine ? 'you' : name}</b> lost <b>{has.value} in a row</b>. It
                happens to everybody.
              </p>
            ) : (
              <p>
                <b>Nobody has this one.</b> Keep it that way.
              </p>
            )}
            <p style={who === null ? undefined : { paddingRight: Math.min(w * 0.27, h * 0.3) + 4 }}>{how}</p>
          </div>
        </>
      );
  }
}
const ORDER: DuelTitleId[] = ['boss', 'blood', 'giant', 'farmer', 'counter', 'trick', 'alive', 'inter'];
const READ: DuelTitleId[] = ['boss', 'blood', 'farmer', 'counter', 'giant', 'trick', 'alive', 'inter'];

function Titles({ board, w }: { board: DuelBoard; w: number }) {
  const [ref, seen] = useSeen<HTMLElement>('700px 0px'),
    phone = w < NARROW,
    W = phone ? w - 24 : Math.min(1560, w - 72),
    hang = HANG[w < 900 ? 'phone' : w < 1160 ? 'mid' : 'big'],
    u = W / 100,
    free = ORDER.filter((id) => !board.titles[id]).length;
  return (
    <section
      ref={ref}
      className={cx('dw-titles', phone && 'phone')}
      style={{ width: W }}
      aria-labelledby="dw-titles"
    >
      <header>
        <h2 id="dw-titles" aria-label="Eight titles">
          <Fit w={Math.min(W, phone ? W : 760)} size={phone ? 86 : 150} min={56}>
            EIGHT TITLES
          </Fit>
        </h2>
        <p>
          {free === 8
            ? 'Nobody has one yet. Each goes to the first who does what its poster says.'
            : free > 1
              ? `${free} of them nobody has yet.`
              : free
                ? 'One of them nobody has yet.'
                : 'Every one of them can be taken.'}
        </p>
      </header>
      <ul style={{ height: hang.h * u }}>
        {(phone ? READ : ORDER).map((id) => {
          const [x, y, pw, ph] = hang.at[id],
            who = board.titles[id]?.who,
            inside = (
              <Title board={board} id={id} w={pw * u} h={ph * u} seen={seen} phone={w < 900 && w < NARROW} />
            );
          return (
            <li
              key={id}
              className={`dw-t ${id}`}
              style={{ left: x * u, top: y * u, width: pw * u, height: ph * u, rotate: `${TILT[id]}deg` }}
            >
              {who ? <a href={cardOf(who)}>{inside}</a> : <div>{inside}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ the kings before, and the number one of every month */

/** A photo with a white rim, stuck on the wall with a strip of tape. `champ: null`: the place is still free. */
function Snap({
  w,
  h,
  champ,
  side,
  seed,
  seen,
}: {
  w: number;
  h: number;
  champ: string | null;
  side: Side;
  seed: number;
  seen: boolean;
}) {
  const a = 20,
    m = 10,
    ph = Math.round(w * 0.86);
  return seen ? (
    <Bake
      w={w + a * 2}
      h={h + a * 2}
      style={{ left: -a, top: -a }}
      need={champ ? [cutFile(champ)] : []}
      on={[champ, seed]}
      draw={(g) => {
        const d = g.getTransform().a || 1,
          pw = w - m * 2;
        g.translate(a, a);
        g.save();
        g.shadowColor = 'rgba(0,0,0,.5)';
        g.shadowBlur = 12 * d;
        g.shadowOffsetY = 6 * d;
        g.fillStyle = '#fffdf6';
        g.fillRect(0, 0, w, h);
        g.restore();
        paper(g, w, h, 0.4);
        g.save();
        g.beginPath();
        g.rect(m, m, pw, ph);
        g.clip();
        g.translate(m, m);
        if (champ) {
          sheet(g, side, pw, ph, { x: pw / 2, y: ph * 0.45, n: 20, step: 5, fold: 0 });
          man(g, champ, side, pw, ph, [pw * 0.5, ph * 0.44], ph * 0.19, { lift: 7, reach: ph });
        } else {
          g.fillStyle = '#211a1b';
          g.fillRect(0, 0, pw, ph);
          sun(g, pw / 2, ph * 0.62, pw * 1.2, 22, 'rgba(255,198,41,.4)', 0.06);
          paintCrown(g, pw / 2, ph * 0.72, pw * 0.56, -8);
        }
        g.restore();
        // the tape
        g.save();
        g.translate(w * (0.38 + (seed % 3) * 0.12), 1);
        g.rotate(((seed % 5) - 2) * 0.05);
        g.fillStyle = 'rgba(255,240,178,.82)';
        g.shadowColor = 'rgba(0,0,0,.3)';
        g.shadowBlur = 3 * d;
        g.fillRect(-w * 0.2, -13, w * 0.4, 26);
        g.restore();
      }}
    />
  ) : null;
}
const LEAN = [-2.4, 1.6, -1.1, 2.2, -1.8, 1.2];

function Kings({ board, w }: { board: DuelBoard; w: number }) {
  const [ref, seen] = useSeen<HTMLElement>('700px 0px'),
    phone = w < NARROW,
    W = phone ? w : Math.min(1560, w - 72),
    cw = phone ? 178 : 218,
    ch = Math.round(cw * 0.86) + (phone ? 144 : 122),
    { kings, months, champions } = board,
    nobody = !kings.length && !months.length && !champions.length,
    row = (title: string, no: string, list: ReactNode[], kind?: 'cups') => (
      <div className={cx('dw-row', kind)}>
        <h3>{title}</h3>
        <ul>
          {list.length ? (
            list.map((one, i) => (
              <li key={i} style={{ width: cw, height: ch, rotate: `${LEAN[i % LEAN.length]}deg` }}>
                {one}
              </li>
            ))
          ) : (
            <li className="none" style={{ width: cw, height: ch, rotate: '-2deg' }}>
              <div>
                <Snap w={cw} h={ch} champ={null} side="red" seed={2} seen={seen} />
                <span className="dw-snap" style={{ top: Math.round(cw * 0.86) + 20 }}>
                  {no}
                </span>
              </div>
            </li>
          )}
        </ul>
      </div>
    ),
    photo = (who: string, i: number, side: Side, words: ReactNode, href = cardOf(who)) => (
      <a href={href}>
        <Snap w={cw} h={ch} champ={champOf(board, who)} side={side} seed={i * 7 + 3} seen={seen} />
        <span className="dw-snap" style={{ top: Math.round(cw * 0.86) + 18 }}>
          {words}
        </span>
      </a>
    );
  return (
    <section
      ref={ref}
      className={cx('dw-kings', phone && 'phone')}
      style={{ width: W }}
      aria-labelledby="dw-kings"
    >
      <h2 id="dw-kings" aria-label={nobody ? 'Who hangs here first?' : 'They were up there'}>
        <Fit w={Math.min(phone ? W - 24 : W, 900)} size={phone ? 60 : 118} min={56}>
          {nobody ? 'WHO HANGS HERE FIRST?' : 'THEY WERE UP THERE'}
        </Fit>
      </h2>
      <div className="dw-rows">
        {row(
          'Kings before',
          board.king ? 'Nobody has lost the crown yet.' : 'The first king who loses the crown hangs here.',
          kings.map((k, i) =>
            photo(
              k.who,
              i,
              i % 2 ? 'blue' : 'red',
              <>
                <b>{k.who === board.me ? 'You' : called(board, k.who)}</b>
                <span>
                  King {held((k.to ?? board.at) - k.from)}
                  {k.defenses > 0 && `, kept it ${k.defenses === 1 ? 'once' : `${k.defenses} times`}`}
                </span>
                <span>{k.by === null ? 'Dodged twice' : `${called(board, k.by)} took it`}</span>
              </>,
            ),
          ),
        )}
        {champions.length > 0 &&
          row(
            'Rift Cup winners',
            '',
            champions.map(({ cup, no, who, at, players }, i) =>
              photo(
                who,
                i + 5,
                i % 2 ? 'red' : 'blue',
                <>
                  <b>{who === board.me ? 'You' : called(board, who)}</b>
                  <span>{cupName({ no })}</span>
                  <span>
                    First of {players}, {ago(board.at - at)}
                  </span>
                </>,
                // the bracket of an old one is not here any more
                board.cups[cup] ? cupAt(cup) : cardOf(who),
              ),
            ),
            'cups',
          )}
        {row(
          'Number one of the month',
          `Whoever leads when ${monthName(board.month, board.at)} ends hangs here.`,
          months.map((m, i) =>
            photo(
              m.who,
              i + 2,
              i % 2 ? 'red' : 'blue',
              <>
                <b>{m.who === board.me ? 'You' : called(board, m.who)}</b>
                <span>{monthName(m.month, board.at)}</span>
                <span>
                  {m.points} points, {record(m)}
                </span>
              </>,
            ),
          ),
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ how it counts */

function Counts({ board }: { board: DuelBoard }) {
  return (
    <section className="dw-counts" aria-labelledby="dw-counts">
      <Leaf tone="ink" seed={8}>
        <h2 id="dw-counts">How it counts</h2>
        <dl>
          <div>
            <dt>{DUEL_START}</dt>
            <dd>Everybody starts here on the first of the month.</dd>
          </div>
          <div>
            <dt>{board.k}</dt>
            <dd>One win moves up to {board.k} points. Beat somebody above you and you get more.</dd>
          </div>
          <div>
            <dt>1/2</dt>
            <dd>The second win over the same person on a day counts half. After that it counts nothing.</dd>
          </div>
          <div>
            <dt>2</dt>
            <dd>Both of you have to agree on who won. Then it counts.</dd>
          </div>
          {(board.cup || board.champions.length > 0) && (
            <div>
              <dt>Cup</dt>
              <dd>Every match of a Rift Cup counts like any other duel.</dd>
            </div>
          )}
        </dl>
      </Leaf>
      {board.host && <Host board={board} />}
    </section>
  );
}
/** Only hosts see this: how much a win is worth from the next result on. */
function Host({ board }: { board: DuelBoard }) {
  const [k, set] = useState(board.k),
    [done, did] = useState(false),
    { press, busy, said } = usePress(),
    [low, high] = DUEL_K_RANGE,
    changed = k !== board.k;
  return (
    <Leaf tone="paper" seed={21} tilt={0.8} className="dw-host">
      <h3 id="dw-k">Only hosts see this</h3>
      <label htmlFor="dw-k-in">What one win can move</label>
      <div className="dw-k">
        <input
          id="dw-k-in"
          type="range"
          min={low}
          max={high}
          step={1}
          value={k}
          aria-valuetext={`${k} points`}
          onChange={(e) => {
            set(Number(e.currentTarget.value));
            did(false);
          }}
        />
        <output htmlFor="dw-k-in">{k}</output>
      </div>
      <p>
        One win moves up to {k} points. Between two equals it is {Math.round(k / 2)}. It counts from the next
        result on.
      </p>
      {changed && (
        <button
          type="button"
          className="btn gold"
          disabled={busy}
          onClick={(e) =>
            void press({ do: 'k', k }, e.currentTarget).then((id) => {
              if (id !== null) did(true);
            })
          }
        >
          {busy ? 'Changing it' : `Make it ${k}`}
        </button>
      )}
      <p role="status" className="dw-said">
        {said ?? (done && !changed ? `Done. It is ${board.k} now.` : '')}
      </p>
    </Leaf>
  );
}

/* ------------------------------------------------------------------ all of it */

export function Wall({ board }: { board: DuelBoard }): ReactNode {
  const [ref, { w: now }] = useStage<HTMLDivElement>(),
    last = useRef(0);
  // a window that is folded away for a moment has no width: the wall stays as it was
  if (now > 240) last.current = now;
  const w = last.current,
    // on a wide wall the rules hang beside the ladder, where they are needed; else they come last
    beside = w >= 1160;
  return (
    <div ref={ref} className="dw">
      {w > 0 && (
        <>
          <News board={board} w={w} />
          <Ladder board={board} w={w} side={beside ? <Counts board={board} /> : undefined} />
          <Titles board={board} w={w} />
          <Kings board={board} w={w} />
          {!beside && <Counts board={board} />}
        </>
      )}
    </div>
  );
}
