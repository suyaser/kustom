// One line of paper on top of the picks: what is going on this very moment, in plain words. It is never empty.
// A press turns the window over to the evening.
import { useEffect, useRef, useState } from 'react';
import { demo } from '../data/facts';
import { HOLDER, LOOSE, ME, NEW_HOLDER, RIVAL, useNight, type Night, type Seat } from '../night';
import { cx, Line, torn, type Side } from '../ui/kit';
import { Bake, sheet, trace, type G } from '../ui/paint';
import { cutFile, stamp } from '../ui/fighter';
import { placeIn, poster, stock, viewOf } from './bits';
import { Face } from '../ui/face';
import { Fit, painted, useDraw } from './pieces';
import { IN, momentOf, ROUND } from './say';

const H = 48;
/** What is printed on the block at the left: a face, or a number. */
interface Badge {
  tone: Side | 'gold' | 'ink' | 'both';
  champ?: string;
  side?: Side;
  text?: string;
}
const face = (s: Seat, tone: Badge['tone'], champ = poster(s.id)): Badge => ({ tone, champ, side: 'blue' });
function badge(n: Night): Badge {
  if (n.phase === 'quiet') return face(NEW_HOLDER, 'gold');
  if (n.phase === 'door') return { tone: 'ink', text: String(n.here.length) };
  if (n.phase === 'over') return face(NEW_HOLDER, demo.round.winner, NEW_HOLDER.champ);
  if (n.phase === 'again') return { tone: 'ink', text: String(n.back.length) };
  if (n.phase === 'on') return { tone: 'both', text: String(ROUND) };
  if (n.phase === 'teams' && !n.drawn.includes(ME.lane)) return { tone: 'both', text: '?' };
  if (IN) return ME.sure ? face(RIVAL, RIVAL.side) : { tone: ME.side, text: ME.side.toUpperCase() };
  return LOOSE ? { tone: 'both', text: String(ROUND) } : face(HOLDER, HOLDER.side);
}
export function Strip({ w, onPress }: { w: number; onPress?: () => void }) {
  const n = useNight(),
    ref = useRef<HTMLButtonElement>(null),
    [, tick] = useState(0),
    on = n.phase === 'on';
  useEffect(() => {
    if (!on) return;
    const v = viewOf(ref.current),
      t = v.setInterval(() => tick((x) => x + 1), 20000);
    return () => v.clearInterval(t);
  }, [on]);
  // ten are in and a host is looking: then this is the button that draws the teams, and it does it right here
  const roll = useDraw(),
    draws = n.phase === 'door' ? roll : null,
    say = momentOf(n),
    b = badge(n),
    B = 62,
    room = w - B - 40;
  return (
    <button
      ref={ref}
      type="button"
      className={cx('cm-strip', draws && 'cm-draws')}
      style={{ width: w, height: H }}
      disabled={draws?.busy}
      onClick={draws ? draws.go : onPress}
      aria-label={draws ? 'Draw the teams' : `${say.big[0]} ${say.small[0] ?? ''} Show the evening.`}
    >
      <Bake
        w={w}
        h={H + 10}
        need={b.champ ? [cutFile(b.champ)] : []}
        on={[b.tone, b.champ, b.text, !!draws]}
        draw={(g) => draw(g, w, B, b, !!draws)}
      />
      {draws && (
        <span className="cm-shine">
          <i />
        </span>
      )}
      {b.champ && !painted(b.champ) && (
        <span className="cm-num" style={{ left: 6, top: 3 }}>
          <Face champ={b.champ} size={40} now />
        </span>
      )}
      {b.text && (
        <Line
          size={(b.text.length > 2 ? 19 : 34) / 0.74}
          min={50}
          max={b.text.length > 1 ? 100 : 125}
          className={b.tone === 'ink' ? 'cm-num cm-gold' : 'cm-num'}
          style={{ left: 7, width: B - 18, top: b.text.length > 2 ? 14 : 7, textAlign: 'center' }}
        >
          {b.text}
        </Line>
      )}
      {draws ? (
        <span className="cm-lines" style={{ left: B + 6, width: room, right: 'auto' }}>
          <Line size={18 / 0.74} min={50} max={115}>
            {draws.busy ? 'ONE MOMENT' : 'DRAW THE TEAMS'}
          </Line>
          <Fit
            say={draws.wrong ? [draws.wrong] : [`${say.big[0]} One press is enough.`, say.big[0]!]}
            w={room}
            size={15}
            weight={700}
          />
        </span>
      ) : (
        <span className="cm-lines" style={{ left: B + 6, width: room, right: 'auto' }}>
          <Fit say={say.big} w={room} size={18} />
          <Fit say={say.small} w={room} size={15} weight={600} />
        </span>
      )}
      <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden>
        <path d="M2 2l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="3.4" />
      </svg>
    </button>
  );
}
function draw(g: G, w: number, B: number, b: Badge, loud: boolean) {
  const d = g.getTransform().a || 1;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 7 * d;
  g.shadowOffsetY = 2 * d;
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, [[-12, -12], [w + 12, -12], ...torn(w + 12, H + 0.5, -12, H + 0.5, 22, 0.35)]);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  trace(g, [[-12, -12], [w + 12, -12], ...torn(w + 12, H - 2, -12, H - 2, 23, 0.35)]);
  g.clip();
  stock(g, loud ? 'gold' : 'paper', w, H, w * 0.8, H * 0.5, { dots: null, n: 26 });
  g.fillStyle = '#fff';
  g.beginPath();
  trace(g, [[-5, -5], ...torn(B + 3, -5, B - 7, H + 5, 24, 0.3), [-5, H + 5]]);
  g.fill();
  g.beginPath();
  trace(g, [[-5, -5], ...torn(B, -5, B - 10, H + 5, 25, 0.3), [-5, H + 5]]);
  g.clip();
  if (b.tone === 'ink') {
    g.fillStyle = '#141011';
    g.fillRect(0, 0, B + 8, H);
  } else if (b.tone === 'gold') stock(g, 'gold', B + 8, H, B * 0.45, H * 0.45, { dots: null, n: 18 });
  else {
    sheet(g, b.tone === 'both' ? 'blue' : b.tone, B + 8, H, {
      x: B * 0.45,
      y: H * 0.45,
      dots: null,
      fold: 0,
      wear: 0.15,
      n: 18,
    });
    if (b.tone === 'both') {
      g.save();
      g.beginPath();
      trace(g, [
        [B * 0.72, -4],
        [B + 10, -4],
        [B + 10, H + 4],
        [B * 0.12, H + 4],
      ]);
      g.clip();
      sheet(g, 'red', B + 8, H, { x: B * 0.45, y: H * 0.45, dots: null, fold: 0, wear: 0.15, n: 18 });
      g.restore();
    }
  }
  if (b.champ) {
    const f = placeIn(b.champ, b.side ?? 'blue', [0, 0, B, H], [B * 0.44, H * 0.47], H * 0.31);
    if (f) stamp(g, b.champ, f);
  }
  g.restore();
}
