// Choosing a champion in secret: a field to find one, the faces, the ones they really played here first. Roulette lays three
// big cards on the table instead. One tap chooses, and the page's own button locks it.
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { DuelBoard, DuelSide, DuelView } from '../data/duel';
import { champs } from '../data/facts';
import { lanesOf, narrow, own, type Pick } from '../data/pool';
import { cutout, PAPER, photo, plain, setLine, stand, useFont } from '../pages/tonight-press';
import { nameOf, SmallFace, smallSheet } from '../ui/face';
import { cutFile } from '../ui/fighter';
import { cx, type Side, useBox } from '../ui/kit';
import { Bake, paper, sheet, specks } from '../ui/paint';
import { nameIn, other, whoIs } from './words';

export const INKS: Record<DuelSide, Side> = { a: 'blue', b: 'red' };

/* ------------------------------------------------------------------ the front of a card */

/** Takes the colour out of everything that is painted there, and touches nothing else. */
function bleach(g: CanvasRenderingContext2D): void {
  const { canvas } = g,
    was = document.createElement('canvas');
  was.width = canvas.width;
  was.height = canvas.height;
  was.getContext('2d')?.drawImage(canvas, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'saturation';
  g.fillStyle = '#808080';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(was, 0, 0);
  g.restore();
}

const M = 18;
/** A playing card with a champion on it, their head over its upper edge and their name printed below. `title`: another name
 *  than the champion's. `grey`: an old one, the colour has gone out of it and nothing looks over its edge. */
export function Front({
  champ,
  side,
  w,
  h,
  title,
  grey,
  label,
}: {
  champ: string;
  side: DuelSide;
  w: number;
  h: number;
  title?: string;
  grey?: boolean;
  label?: string;
}) {
  const name = (title ?? nameOf(champ)).toLocaleUpperCase('en'),
    font = useFont(name),
    file = cutFile(champ),
    up = Math.round(h * 0.1),
    bar = Math.round(h * 0.145),
    m = Math.max(4, w * 0.04);
  return (
    <Bake
      label={label}
      w={w + M * 2}
      h={h + up + M * 2}
      need={[file]}
      on={[champ, side, font, name, grey]}
      style={{ left: -M, top: -M - up }}
      draw={(g) => {
        const d = g.getTransform().a || 1,
          ph = h - m - bar;
        g.translate(M, M + up);
        g.save();
        g.shadowColor = 'rgba(0,0,0,.5)';
        g.shadowBlur = 12 * d;
        g.shadowOffsetY = 6 * d;
        g.fillStyle = PAPER;
        g.fillRect(0, 0, w, h);
        g.restore();
        g.save();
        g.beginPath();
        g.rect(m, m, w - m * 2, ph - m);
        g.clip();
        sheet(g, INKS[side], w, ph, { x: w / 2, y: ph * 0.44, n: 20, step: Math.max(4, w / 32), fold: 0.25 });
        g.restore();
        const at: [number, number] = [w * 0.5, ph * (grey ? 0.42 : 0.37)],
          r = Math.min(w * 0.245, ph * 0.21),
          [fx, fy] = at,
          flat = photo(champ),
          p = flat ? plain(champ, at, r) : stand(champ, INKS[side], w, ph, at, r, ph),
          lift = Math.max(5, w * 0.03);
        if (p) {
          g.save();
          g.beginPath();
          g.rect(m, m, w - m * 2, ph - m);
          g.clip();
          cutout(g, champ, p, { lift });
          g.restore();
          // over the upper edge of the frame goes only the head, cut out with scissors
          if (!flat && !grey) {
            const top = Math.max(-up - M + 4, fy - r * 2.45);
            g.save();
            g.beginPath();
            g.rect(-M, -up - M, w + M * 2, up + M + m + 2);
            g.clip();
            cutout(g, champ, p, {
              lift,
              crop: [
                [fx - r * 2.3, ph],
                [fx - r * 2.2, m + 4],
                [fx - r * 1.75, fy - r * 1.55],
                [fx - r * 0.95, top + r * 0.2],
                [fx + r * 0.45, top],
                [fx + r * 1.5, top + r * 0.45],
                [fx + r * 2.1, m + 2],
                [fx + r * 2.2, ph],
              ],
            });
            g.restore();
          }
        }
        g.fillStyle = '#0d0b0c';
        setLine(g, name, m * 1.6, h - bar + bar * 0.2, w - m * 3.2, bar * 0.5, 0.66);
        g.save();
        g.beginPath();
        g.rect(0, h - bar, w, bar);
        g.clip();
        paper(g, w, h, 0.5);
        specks(g, w, h, 0.18);
        g.restore();
        if (grey) bleach(g);
      }}
    />
  );
}

/* ------------------------------------------------------------------ the faces */

const ALL: Pick[] = champs
  .map(
    (champ): Pick => ({
      champ,
      lanes: lanesOf(champ.key),
      open: true,
      gone: null,
      barred: false,
      only: null,
    }),
  )
  .sort((x, y) => x.champ.name.localeCompare(y.champ.name, 'en'));

/** What somebody has played here: the champions they do best with in duels, then the ones of the rounds, most rounds first. */
export function playedBy(board: DuelBoard, who: string | null): string[] {
  if (who === null) return [];
  const known = new Set(ALL.map((pick) => pick.champ.key));
  return [
    ...new Set([
      ...(board.people[who]?.champs ?? []).map((x) => x.champ),
      ...own(who).map((x) => x.champ.key),
    ]),
  ].filter((key) => known.has(key));
}
/** With fewer than this of their own the others stand there from the start. */
const ENOUGH = 8;

/** The one picture with all the faces. If it does not come, every face brings its own. */
function useSheet(): boolean {
  const [broken, set] = useState(false);
  useEffect(() => {
    const i = new Image();
    i.onerror = () => set(true);
    i.src = smallSheet();
    return () => {
      i.onerror = null;
    };
  }, []);
  return broken;
}

function Faces({
  board,
  who,
  them,
  chosen,
  choose,
}: {
  board: DuelBoard;
  who: string | null;
  /** Enemy's Choice: the name of the one who has to play it. */
  them: string | null;
  chosen: string | null;
  choose: (champ: string) => void;
}) {
  const [text, type] = useState(''),
    [all, open] = useState(false),
    [ref, { w }] = useBox<HTMLDivElement>(),
    box = useRef<HTMLDivElement>(null),
    broken = useSheet();
  const first = useMemo(() => playedBy(board, who), [who]),
    rest = useMemo(() => {
      const mine = new Set(first);
      return ALL.map((pick) => pick.champ.key).filter((key) => !mine.has(key));
    }, [first]),
    found = useMemo(
      () => (text.trim() ? narrow(ALL, null, text).map((pick) => pick.champ.key) : null),
      [text],
    );
  const gap = 5,
    cols = Math.max(4, Math.floor((w + gap) / (62 + gap))),
    size = w > 0 ? Math.floor((w - gap * (cols - 1)) / cols) : 0,
    shut = them !== null && first.length >= ENOUGH && !all,
    lists: { say: string; keys: string[] }[] = found
      ? [{ say: '', keys: found }]
      : [
          ...(first.length > 0
            ? [{ say: them ? `${them} has played these here` : 'You have played these here', keys: first }]
            : []),
          ...(shut
            ? []
            : [
                {
                  say: them
                    ? `All the others. ${them} may not own them`
                    : first.length > 0
                      ? 'All the others'
                      : 'All champions',
                  keys: rest,
                },
              ]),
        ],
    line = lists.flatMap((list) => list.keys),
    stop = chosen !== null && line.includes(chosen) ? chosen : line[0];

  /** The faces are one stop for the Tab key, the arrows walk over them. */
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (step === undefined || !box.current) return;
    const buttons = [...box.current.querySelectorAll<HTMLButtonElement>('.dp-face')],
      at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    buttons[Math.min(buttons.length - 1, Math.max(0, at + step))]?.focus();
  };
  return (
    <div className="dp-choose">
      <label className="dp-find">
        <span>Find a champion</span>
        <input
          type="search"
          value={text}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            const [hit] = found ?? [];
            if (e.key === 'Enter' && hit && !e.repeat) {
              e.preventDefault();
              choose(hit);
            }
          }}
        />
      </label>
      <div ref={box} className="dp-faces" onKeyDown={walk}>
        <div ref={ref}>
          {size > 0 &&
            lists.map(({ say, keys }) => (
              <section key={say} aria-label={say || 'Found'}>
                {say && <h3>{say}</h3>}
                <div className="dp-grid" style={{ gridTemplateColumns: `repeat(${cols},${size}px)`, gap }}>
                  {keys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={cx('dp-face', key === chosen && 'on')}
                      aria-pressed={key === chosen}
                      aria-label={nameOf(key)}
                      title={nameOf(key)}
                      tabIndex={key === stop ? 0 : -1}
                      onClick={() => choose(key)}
                    >
                      <SmallFace champ={key} size={size} broken={broken} />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          {found?.length === 0 && (
            <p className="dp-none">No champion is called “{text.trim().slice(0, 18)}”.</p>
          )}
          {!found && shut && (
            <button type="button" className="dp-more" onClick={() => open(true)}>
              Show all champions
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Roulette: the three the site gave, as three cards. */
function Three({
  offer,
  side,
  chosen,
  choose,
}: {
  offer: readonly string[];
  side: DuelSide;
  chosen: string | null;
  choose: (champ: string) => void;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    gap = w < 480 ? 9 : 18,
    cw = Math.floor(Math.min(262, (w - gap * 2 - 4) / 3, (h * 0.84) / 1.52)),
    // where there is height left the cards are longer, up to a poster on a phone
    ch = Math.floor(Math.min(cw * (w < 480 ? 2.25 : 1.76), Math.max(cw * 1.52, h * 0.82)));
  return (
    <div ref={ref} className="dp-three" role="group" aria-label="Your three champions" style={{ gap }}>
      {cw > 40 &&
        offer.map((champ, i) => (
          <button
            key={champ}
            type="button"
            className={cx('dp-one', champ === chosen && 'on')}
            style={{ width: cw, height: ch, rotate: `${[-1.6, 0.7, 1.8][i] ?? 0}deg` }}
            aria-pressed={champ === chosen}
            aria-label={nameOf(champ)}
            onClick={() => choose(champ)}
          >
            <Front champ={champ} side={side} w={cw} h={ch} />
          </button>
        ))}
    </div>
  );
}

/** What there is to choose from, for whoever still has to lock. */
export function Choose({
  board,
  view,
  side,
  chosen,
  choose,
}: {
  board: DuelBoard;
  view: DuelView;
  side: DuelSide;
  chosen: string | null;
  choose: (champ: string) => void;
}) {
  if (view.offer) return <Three offer={view.offer} side={side} chosen={chosen} choose={choose} />;
  const theirs = view.plays === 'choice';
  return (
    <Faces
      board={board}
      who={whoIs(view, theirs ? other(side) : side)}
      them={theirs ? nameIn(board, view, other(side)) : null}
      chosen={chosen}
      choose={choose}
    />
  );
}
