// "Which lane is yours?"  Whoever picked a role in the League lobby is never asked. Nothing picked there, or two of a side picked the same: then
// the window asks, once, on top of the picks. One press is enough, and all the open windows know it.
import { LANES, LIVE, type Lane } from '../data/facts';
import { sayings } from '../data/lanes';
import { BLIND, ME, seats, type Night } from '../night';
import { sayLanes, useLive } from '../live';
import { sound } from '../sound/sound';
import { Fit } from './pieces';
import { IN } from './say';

export const ASK = 46;
const SHORT: Partial<Record<Lane, string>> = { Jungle: 'Jgl', Support: 'Sup' };
/** The new picture hangs a moment later. The press itself shows at once. */
export const lit = (e: HTMLElement): void => {
  e.dataset.now = '';
  e.parentElement!.dataset.done = '';
};
/** Somebody else has said your lane, and neither you nor the role you picked in League says the same. */
const told = (): string | null => {
  const by = sayings(LIVE?.lobby ?? null)[ME.id]?.by,
    pick = LIVE?.seats?.find((s) => s.id === ME.id)?.pick ?? null;
  return !ME.sure || !by || by === ME.id || (pick !== null && LANES[pick] === ME.lane)
    ? null
    : (seats.find((s) => s.id === by)?.name ?? 'Somebody');
};
/** You play this round and have not said your lane yet. What somebody else said for you still waits for your press, until the round begins. A draw needs none, and neither does a role picked in League. */
export const asks = (n: Night): boolean =>
  IN &&
  !BLIND &&
  ((!ME.sure && (n.phase === 'ready' || n.phase === 'on')) || (n.phase === 'ready' && !!told()));
export function Ask({ w, onPress }: { w: number; onPress: () => void }) {
  // what the others say shows here at once, without a new start
  const five = (useLive()?.seats ?? []).filter((s) => s.side === (ME.side === 'red' ? 1 : 0)),
    me = five.find((s) => s.id === ME.id),
    taken = new Set(five.filter((s) => s.sure && s !== me && s.lane !== null).map((s) => LANES[s.lane!])),
    guess = me && me.lane !== null ? LANES[me.lane] : ME.lane,
    who = told(),
    L = Math.round(Math.max(104, Math.min(210, w * 0.29)));
  return (
    <section className="cm-asks" style={{ height: ASK }} aria-label="Which lane is yours?">
      <button
        type="button"
        className={`cm-asks-say ${ME.side}`}
        style={{ width: L }}
        onClick={onPress}
        aria-label="Show the two teams"
      >
        <Fit
          say={who ? [`${who} says:`, 'They say:'] : ['Which lane is yours?', 'Your lane?']}
          w={L - 22}
          size={17}
          min={72}
        />
      </button>
      <div className="ask-lanes" role="group" aria-label="Your lane">
        {LANES.map((l) => (
          <button
            key={l}
            type="button"
            data-lane={l}
            aria-label={l}
            className={l === guess ? 'guess' : taken.has(l) ? 'taken' : undefined}
            onClick={(e) => {
              lit(e.currentTarget);
              sound.unlock();
              sayLanes({ [ME.id]: l });
            }}
          >
            {w < 480 ? (SHORT[l] ?? l) : l}
            {l === guess && !who && <i>?</i>}
          </button>
        ))}
      </div>
    </section>
  );
}
