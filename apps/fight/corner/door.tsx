// The door. Everybody who comes in is slapped on the wall, first come first, and the big number goes up. The empty places say
// who played last time and is not here yet. Nobody has a corner yet, so all of them hang on plain paper, only the holder in gold.
import { useEffect, useMemo, useRef, useState } from 'react';
import { board, demo, headToHead, nights, playerAt } from '../data/facts';
import { MINE } from '../data/me';
import { HOLDER, seatOf } from '../night';
import { cx, Line } from '../ui/kit';
import { Bake, paper, specks, trace } from '../ui/paint';
import {
  Bill,
  calm,
  cover,
  outline,
  PASTE,
  poster,
  shout,
  useHear,
  useMoment,
  viewOf,
  Wall,
  type Size,
} from './bits';
import { arrival, cue } from '../sound/evening';
import { Call, CALL, Fit, Floor, FLOOR, Plate, useDraw, vars } from './pieces';
import { about, isMe, KNOWN, roundsOf, th, Word, word, type Words } from './say';

/** Whoever played on the last two evenings, most rounds first: the people one waits for. */
const regulars = (() => {
  const n = new Map<string, number>();
  nights
    .slice(-2)
    .forEach((x, i, l) =>
      x.rounds.forEach((r) =>
        r.all.forEach((e) => n.set(e.player, (n.get(e.player) ?? 0) + (i === l.length - 1 ? 3 : 1))),
      ),
    );
  return [...n].sort((a, b) => b[1] - a[1]).map(([id]) => id);
})();
/** The ten of the round before come first: they are the ones the page waits for too. */
const before = (demo.earlier.at(-1)?.all ?? []).map((e) => e.player),
  awaited = [...before, ...regulars.filter((id) => !before.includes(id))];
/** A few words under a name: how the two of you stand, or where they are on the Board. */
function note(id: string): string[] {
  const p = playerAt(id, demo.round.no),
    row = board().find((r) => r.player === id),
    at = row
      ? [`${th(row.place)} on the Board`]
      : p.fought
        ? [`${roundsOf(p.fought)} here`]
        : ['First time here'];
  if (id === HOLDER.id) return ['has the belt'];
  if (!KNOWN || isMe(id)) return at;
  const h = headToHead(MINE!, id, demo.round.no),
    a = h.all,
    t = h.together;
  return a.games
    ? [
        a.won === a.lost
          ? `You two: ${a.won} each`
          : a.won > a.lost
            ? `You lead ${a.won} to ${a.lost}`
            : `Leads you ${a.lost} to ${a.won}`,
      ]
    : t.games
      ? [`With you: ${t.won} of ${t.games} won`]
      : at;
}
export function Door({ w, h }: Size) {
  const n = useMoment(),
    ref = useRef<HTMLDivElement>(null),
    here = n.here,
    start = useRef(here.length),
    [said, say] = useState<string | null>(null),
    full = here.length >= 10;
  const draw = useDraw(),
    f = draw ? CALL(h) : FLOOR(h),
    top = Math.round(Math.max(64, Math.min(132, h * 0.168))),
    lines = Math.max(5, Math.ceil(here.length / 2)),
    row = (h - f - top - 4) / lines,
    cw = w / 2,
    off = Math.min(14, row * 0.14),
    W = cw - 5,
    H = row * 0.8,
    up = row * 0.17;
  const spot = (i: number) => ({
      x: i % 2 ? cw + 2 : 3,
      y: top + 2 + Math.floor(i / 2) * row + up + (i % 2 ? off * 0.5 : -off * 0.3),
    }),
    missing = useMemo(() => awaited.filter((id) => !here.includes(id)), [here.join()]);
  // the newest one: first they fill the window, then they are slapped on the wall
  const newest = here.length > start.current ? here[here.length - 1]! : null,
    [hero, setHero] = useState<string | null>(null);
  useEffect(() => {
    if (!newest) return;
    say(null);
    if (calm(ref.current)) return;
    setHero(newest);
    const v = viewOf(ref.current),
      a = v.setTimeout(() => setHero(null), 720);
    return () => v.clearTimeout(a);
  }, [newest]);
  const most = useRef(here.length);
  useHear(here.length, () => {
    if (here.length > most.current) arrival(full ? 10 : here.length).forEach(cue);
    most.current = Math.max(most.current, here.length);
  });
  const at = hero ? spot(here.indexOf(hero)) : null,
    left = 10 - here.length,
    told = said ? about(seatOf(said)) : null;
  return (
    <div ref={ref} className={cx('cr-scene cm-scene', newest && !hero && 'cr-jolt')}>
      <Wall w={w} h={h} dim={0.42} />
      <Count
        key={here.length}
        n={here.length}
        w={w}
        h={top}
        fresh={!!newest}
        left={left}
        host={!!draw}
        say={draw ? told : null}
      />
      {here.map((id, i) => {
        const s = spot(i),
          seat = seatOf(id),
          wait = id === hero;
        return (
          <button
            key={id}
            type="button"
            className={cx('cm-press', wait && 'cm-wait', id === newest && !wait && 'cr-land')}
            data-said={said === id || undefined}
            style={{ left: s.x, top: s.y, width: W, height: H, rotate: `${(((i * 71) % 7) - 3) * 0.32}deg` }}
            aria-label={`${seat.name}. ${about(seat).big[0]}`}
            onClick={() => {
              say((x) => (x === id ? null : id));
            }}
          >
            <Plate
              champ={poster(id)}
              tone={id === HOLDER.id ? 'gold' : 'paper'}
              side={i % 2 ? 'red' : 'blue'}
              flip={i % 2 === 1}
              name={seat.name}
              w={W}
              h={H}
              up={up}
              seed={i + 1}
              note={note(id)}
              you={isMe(id)}
              belt={id === HOLDER.id ? HOLDER.name : undefined}
            />
          </button>
        );
      })}
      {Array.from({ length: Math.max(0, lines * 2 - here.length) }, (_, k) => {
        const s = spot(here.length + k),
          who = missing[k];
        return (
          <div
            key={'e' + (here.length + k)}
            className="cm-empty"
            style={{ left: s.x, top: s.y, width: W, height: H }}
          >
            {who && (
              <>
                <Line size={Math.min(26, H * 0.3) / 0.74} min={50} max={105}>
                  {shout(seatOf(who).name)}
                </Line>
                <Fit
                  say={[before.includes(who) ? 'not back yet' : 'not here yet']}
                  w={W - 28}
                  size={Math.min(16, Math.max(14, H * 0.2))}
                  weight={600}
                />
              </>
            )}
          </div>
        );
      })}
      {draw ? (
        <Call w={w} h={h} draw={draw} />
      ) : (
        <Floor w={w} h={h} say={told ?? stakeAtTheDoor} who={said} />
      )}
      {hero && at && (
        <div
          className="cr-hero"
          key={'h' + hero}
          style={vars({
            '--to': `translate(${at.x + W / 2 - w / 2}px, ${at.y + H / 2 - h * 0.46}px) scale(${W / (w * 0.84)})`,
            left: w * 0.08,
            top: h * 0.46 - h * 0.34,
          })}
        >
          <Bill
            tone={hero === HOLDER.id ? 'gold' : 'paper'}
            champ={poster(hero)}
            side={here.indexOf(hero) % 2 ? 'red' : 'blue'}
            name={seatOf(hero).name}
            w={w * 0.84}
            h={h * 0.68}
            seed={hero.charCodeAt(1)}
            face={0.31}
            at={[0.5, 0.38]}
            strip={0.17}
          />
        </div>
      )}
    </div>
  );
}
/** Nobody has a corner yet, so nobody can say which lane the belt is played for. */
const stakeAtTheDoor = isMe(HOLDER.id)
  ? { big: ['You have the belt.'], small: ['Lose a round and your lane opponent takes it.'] }
  : {
      big: [`${HOLDER.name} has the belt.`],
      small: [
        `Win a round against ${HOLDER.name} in lane and it is yours.`,
        'Win a round against them in lane and it is yours.',
      ],
    };
/** How many are here. Every new number is pasted over the old one. */
function Count({
  n,
  w,
  h,
  fresh,
  left,
  host,
  say,
}: {
  n: number;
  w: number;
  h: number;
  fresh: boolean;
  left: number /** the button is the loud thing now */;
  host: boolean;
  say: Words | null;
}) {
  const big = String(n),
    bw = big.length > 1 ? h * 1.16 : h * 0.82,
    x = 12,
    room = w - bw - x - 26,
    H = h - 8;
  const line =
      left > 0 ? `OF 10 ${n === 1 ? 'IS' : 'ARE'} HERE` : left === 0 ? 'ALL TEN ARE HERE' : 'ARE HERE',
    small =
      left > 0
        ? [`${Word(left)} more to come.`]
        : left === 0
          ? ['Sit five and five, then the teams hang here.', 'Sit five and five.']
          : [`Ten play, ${word(-left)} ${left === -1 ? 'sits' : 'sit'} out.`];
  return (
    <div className={cx('cm-count', fresh && 'cr-stick', host && 'cm-light')} style={{ height: H }}>
      <Bake
        w={w + 24}
        h={H + 24}
        need={[PASTE]}
        on={[n, host]}
        style={{ left: -12, top: -12 }}
        draw={(g) => {
          const d = g.getTransform().a;
          g.save();
          g.shadowColor = 'rgba(0,0,0,.6)';
          g.shadowBlur = 12 * d;
          g.shadowOffsetY = 5 * d;
          g.fillStyle = '#fff';
          g.beginPath();
          trace(g, outline(2, -10, w + 20, H + 21, 41 + n, 0.5));
          g.fill();
          g.restore();
          g.save();
          g.beginPath();
          trace(g, outline(2, -14, w + 20, H + 21, 40 + n, 0.45));
          g.clip();
          if (host) {
            g.fillStyle = '#141011';
            g.fillRect(0, 0, w + 24, H + 24);
            specks(g, w + 24, H + 24, 0.08);
            g.restore();
            return;
          }
          const l = g.createLinearGradient(0, 0, w, H);
          l.addColorStop(0, '#ff3d1c');
          l.addColorStop(1, '#ff9a26');
          g.fillStyle = l;
          g.fillRect(0, 0, w + 24, H + 24);
          paper(g, w + 24, H + 24);
          cover(g, PASTE, 0, 0, w + 24, H + 24, 0.6, 'hard-light', (n % 5) / 5);
          g.restore();
        }}
      />
      <Line
        size={(H * 0.72) / 0.74}
        min={60}
        max={130}
        className={cx('cm-head', host && 'cm-gold')}
        style={{ left: x, top: H * 0.12, width: bw - 8, textAlign: 'center' }}
      >
        {big}
      </Line>
      {say ? (
        <span className="cm-lines" style={{ left: x + bw + 5, right: 'auto', width: room }}>
          <Fit say={say.big} w={room} size={Math.max(17, Math.min(23, H * 0.24))} className="cm-gold" />
          <Fit say={say.small} w={room} size={Math.max(15, Math.min(19, H * 0.2))} weight={600} />
        </span>
      ) : (
        <>
          <Line
            size={(H * 0.32) / 0.74}
            min={62}
            max={110}
            className="cm-head"
            style={{ left: x + bw + 4, top: H * 0.17, width: room }}
          >
            {line}
          </Line>
          <span style={{ position: 'absolute', left: x + bw + 5, top: H * 0.58, width: room }}>
            <Fit say={small} w={room} size={Math.max(15, Math.min(20, H * 0.2))} weight={700} />
          </span>
        </>
      )}
    </div>
  );
}
