// Whoever plays and picked no role in the League lobby, or the same one as somebody else of their side, is asked once, right under the
// stage. One press on the own lane, and it stands on all the open screens. Our guess is the gold one. Nothing here reads the game.
import { LANES } from '../data/facts';
import { cx } from '../ui/kit';
import { lit } from '../corner/ask';
import { BLIND, CLASH, ME, PICKED, PLAYING, seatOf, seats, useNight } from '../night';
import { sayLanes } from '../live';
import { sound } from '../sound/sound';

export function AskLane() {
  const p = useNight().phase;
  if (!PLAYING || BLIND || ME.sure || (p !== 'ready' && p !== 'on')) return null;
  const side = ME.side === 'red' ? 'Red' : 'Blue',
    taken = new Set(seats.filter((s) => s.side === ME.side && s.sure).map((s) => s.lane)),
    same = CLASH?.ids.includes(ME.id)
      ? CLASH.ids.filter((id) => id !== ME.id).map((id) => seatOf(id).name)
      : [];
  return (
    <div className="ask-lanes tn-ask" role="group" aria-label="Which lane is yours?">
      <p>
        <b>
          {same.length
            ? `You and ${same.join(' and ')} both picked ${CLASH!.lane}.`
            : PICKED
              ? 'You picked no role in the League lobby.'
              : `You sit on ${side}.`}
        </b>{' '}
        Which lane is yours?
      </p>
      <div>
        {LANES.map((l) => {
          const guess = l === ME.lane;
          return (
            <button
              key={l}
              type="button"
              data-lane={l}
              className={cx(guess ? 'guess' : taken.has(l) && 'taken')}
              aria-label={guess ? `${l}, that is our guess` : l}
              onClick={(e) => {
                lit(e.currentTarget);
                sound.unlock();
                sayLanes({ [ME.id]: l });
              }}
            >
              {l}
              {guess && <i>?</i>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
