// The stands: for everybody who does not play this round, and for whoever has not told the site their name. The ten faces, every
// hit the moment it lands, what is at stake, how long it is on; and a press on any face is a throw of your own.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { demo, LANES, LIVE } from '../data/facts';
import { KNOWN, MINE } from '../data/me';
import { askWho } from '../ui/who';
import { BLIND, lanePair, seatOf, seats, useNight, type Night, type Seat, type Thrown } from '../night';
import { sound } from '../sound/sound';
import { calm, viewOf, type Size } from './bits';
import { boothReady } from './still';
import { Fit, Floor, FLOOR, Paper } from './pieces';
import { Head, HEAD } from './head';
import { Go } from './go';
import { aimed, hitLine, On } from './on';
import { Ten } from './ten';
import type { Rect } from './shot';
import { cap, minutes, ROUND, stake, stood, word, type Words } from './say';

const box = globalThis as { __AIM?: { to: string; at: number } },
  at = (id: string) => (id === MINE ? 'you' : seatOf(id).name);
/** Nobody told the site the teams, but whoever is in the lobby while the round is on plays it: they get the dark window like everybody who plays. */
export const PLAYS_BLIND = BLIND && !!LIVE?.me && LIVE.here.includes(LIVE.me);
export function Stands({ w, h }: Size) {
  return PLAYS_BLIND ? <On w={w} h={h} /> : <Watch w={w} h={h} />;
}

/** What there is to say while nothing flies. Real numbers only: this round's hits, the lanes, the belt, who is on a run. */
function talk(n: Night): Words[] {
  const out: Words[] = [],
    took = Object.entries(n.hits).sort((a, b) => b[1] - a[1])[0],
    arms = new Map<string, number>();
  for (const f of Object.values(n.from))
    for (const [id, k] of Object.entries(f)) arms.set(id, (arms.get(id) ?? 0) + k);
  if (took && took[1] > 4) {
    const top = Object.entries(n.from[took[0]] ?? {}).sort((a, b) => b[1] - a[1])[0];
    out.push({
      big: [`Most hit: ${at(took[0])}, ${took[1]}.`],
      small: top ? [`${top[1]} of them from ${at(top[0])}.`] : ['So far.'],
    });
  }
  const arm = [...arms].sort((a, b) => b[1] - a[1])[0];
  if (arm && arm[1] > 4)
    out.push({ big: [`Best arm: ${at(arm[0])}.`], small: [`${arm[1]} hits this round so far.`] });
  if (n.best && n.best.hits > 4 && arms.size > 1)
    out.push({
      big: [
        `Best single count: ${at(n.best.by)}, ${n.best.hits}.`,
        `Best count: ${at(n.best.by)}, ${n.best.hits}.`,
      ],
      small: [`All of it on ${at(n.best.to)}.`],
    });
  if (BLIND) {
    out.push({
      big: ['The teams were made in the game.', 'Teams made in the game.'],
      small: ['So nobody knows here who is with whom.', 'So no corners here.'],
    });
    return out;
  }
  out.push(stake);
  for (const lane of LANES) {
    const { blue, red } = lanePair(lane),
      s = stood(blue, red);
    if (blue.sure && red.sure)
      out.push({
        big: [`${lane}: ${blue.name} against ${red.name}.`, `${blue.name} against ${red.name}.`],
        small: s.big,
      });
  }
  for (const s of seats) {
    const p = demo.before[s.id];
    if (p && p.runNow > 2)
      out.push({
        big: [`${s.name} won the last ${word(p.runNow)} rounds.`],
        small: [`In the ${s.side} corner now.`],
      });
  }
  return out;
}
/** A throw is news for a few seconds, then the talk goes on, a line every seven. */
function useTalk(n: Night, ref: RefObject<HTMLElement | null>): Words {
  const [i, next] = useState(0),
    [news, tell] = useState<Thrown | null>(null),
    last = useRef(n.log[0]),
    lines = useMemo(() => talk(n), [n]);
  useEffect(() => {
    const t = n.log[0];
    if (t && t !== last.current) {
      last.current = t;
      tell(t);
    }
  }, [n]);
  useEffect(() => {
    const v = viewOf(ref.current),
      t = v.setTimeout(() => (news ? tell(null) : next((x) => x + 1)), news ? 5200 : 7000);
    return () => v.clearTimeout(t);
  }, [news, i]);
  if (news) {
    return {
      big: [hitLine(news, MINE)],
      small:
        news.by === news.to
          ? ['Own fault.']
          : [`${cap(at(news.to))} took ${n.hits[news.to] ?? news.hits} so far.`],
    };
  }
  return lines.length
    ? lines[i % lines.length]!
    : { big: [`Round ${ROUND} is on.`], small: ['Nobody has thrown anything so far.'] };
}

function Watch({ w, h }: Size) {
  const n = useNight(),
    ref = useRef<HTMLDivElement>(null),
    [aim, set] = useState<{ seat: Seat; from?: Rect; keys: boolean } | null>(() => {
      const id = KNOWN ? aimed() : null,
        ok = id && (BLIND ? n.here.includes(id) : seats.some((s) => s.id === id));
      return ok ? { seat: seatOf(id!), keys: false } : null;
    }),
    [go, count] = useState(0),
    [touched, touch] = useState(KNOWN),
    [m, clock] = useState(minutes),
    say = useTalk(n, ref),
    head = HEAD(h),
    foot = FLOOR(h);
  useEffect(() => {
    void boothReady(BLIND ? n.here.map((id) => seatOf(id).champ) : seats.map((s) => s.champ));
    const v = viewOf(ref.current),
      t = v.setInterval(() => clock(minutes()), 15_000);
    return () => v.clearInterval(t);
  }, []);
  const press = (seat: Seat, from: Rect | undefined, keys: boolean) => {
    sound.unlock();
    touch(true);
    if (!KNOWN) {
      box.__AIM = { to: seat.id, at: Date.now() };
      askWho(ref.current);
      return;
    }
    set({ seat, from, keys });
  };
  const time =
      m === null ? '' : m === 0 ? 'It just began. ' : m === 1 ? 'One minute in. ' : `${m} minutes in. `,
    how = [`${time}Press a face and throw at it.`, `${time}Press a face to throw.`, 'Press a face to throw.'];
  return (
    <div ref={ref} className="cr-scene cr-stands">
      <Ten
        w={w}
        h={h - head - foot}
        y={head}
        n={n}
        live={!aim}
        quiet={!touched || calm(ref.current)}
        press={press}
      />
      <Head w={w} h={h} big={`ROUND ${ROUND} IS ON`} say={how} />
      {KNOWN ? (
        <Floor w={w} h={h} say={say} />
      ) : (
        <Paper y={h - foot} w={w} h={foot} tone="ink" seed={15} className="cm-floor">
          <button
            type="button"
            className="cr-tell"
            onClick={() => {
              sound.unlock();
              askWho(ref.current);
            }}
          >
            <Fit
              say={['Playing this round? Press your name.', 'Playing? Press your name.']}
              w={w - 40}
              size={Math.min(20, foot * (foot < 58 ? 0.4 : 0.33))}
            />
            {foot >= 58 && (
              <Fit
                say={['Then this goes dark until you are dead.', 'It goes dark until you are dead.']}
                w={w - 40}
                size={15}
                weight={600}
              />
            )}
          </button>
        </Paper>
      )}
      {aim && (
        <Go
          key={go}
          w={w}
          h={h}
          seat={aim.seat}
          from={aim.from}
          keys={aim.keys}
          stop="Stop"
          done={() => {
            count((x) => x + 1);
            set(null);
          }}
        />
      )}
    </div>
  );
}
