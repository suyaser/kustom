// A plate, opened: the round in which the belt went from one to the other. Who, from whom, how, with which champions, for how
// long, and the way to that round and that person.
import { useEffect, useRef } from 'react';
import type { Reign } from '../data/facts';
import { FaceOff } from '../ui/faceoff';
import { Poster } from '../ui/poster';
import { champs, headline, howLong, isYou, roundOf, tight, when, why } from './belt-words';
export function Card({
  r,
  i,
  n,
  onStep,
  onClose,
  onAll,
  all,
}: {
  r: Reign /** place in the row on show, 0 is the newest */;
  i: number;
  n: number;
  onStep: (by: number) => void;
  onClose: () => void;
  onAll: (id: string) => void /** how often this person had it; 0 = their plates are on show already */;
  all: number;
}) {
  const box = useRef<HTMLElement>(null),
    round = roundOf(r.round),
    e = r.entry,
    old = r.beaten,
    lane = r.how === 'lane' && old !== null,
    me = isYou(r.player);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, [r.no]);
  useEffect(() => {
    const key = (k: KeyboardEvent) => {
      if (
        k.altKey ||
        k.ctrlKey ||
        k.metaKey ||
        (k.target as HTMLElement | null)?.closest?.('input,[role=dialog]:not(.bl-card)')
      )
        return;
      if (k.key === 'Escape') {
        k.preventDefault();
        onClose();
      } else if (k.key === 'ArrowLeft') {
        k.preventDefault();
        onStep(-1);
      } else if (k.key === 'ArrowRight') {
        k.preventDefault();
        onStep(1);
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const mine = { name: r.name, champ: e.champ.key },
    theirs = old && { name: r.fromName!, champ: old.champ.key };
  return (
    <section ref={box} className="bl-card" role="dialog" aria-label={headline(r)} tabIndex={-1}>
      <div className="bl-top">
        <p>
          {when(r.date)}, round {round.inNight}
        </p>
        <button type="button" className="bl-x" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="bl-face" key={r.no} aria-hidden="true">
        {lane && theirs ? (
          <FaceOff
            enter
            seed={r.no * 7 + 3}
            blue={e.side === 'blue' ? mine : theirs}
            red={e.side === 'blue' ? theirs : mine}
          />
        ) : (
          <Poster
            side={e.side}
            champ={e.champ.key}
            name={r.name}
            seed={r.no + 3}
            strip={0.24}
            face={0.3}
            at={[0.5, 0.36]}
            style={{ height: '100%' }}
          />
        )}
      </div>
      <h3 className={tight(headline(r), 15)}>{headline(r)}</h3>
      <p className="bl-champs">{champs(r)}</p>
      <p>{why(r)}</p>
      <p>{howLong(r)}</p>
      <div className="bl-go">
        <a className="btn" href={`#round/${encodeURIComponent(round.id)}`}>
          See that round
        </a>
        {all > 1 && (
          <button
            type="button"
            className="btn"
            onClick={() => onAll(r.player)}
          >{`${me ? 'Your' : 'Their'} ${all} plates`}</button>
        )}
        <a className="btn" href={`#fighters/${encodeURIComponent(r.player)}`}>
          {me ? 'Your page' : r.name.length < 13 ? `${r.name}'s page` : 'Their page'}
        </a>
      </div>
      <div className="bl-step">
        <button type="button" disabled={i <= 0} onClick={() => onStep(-1)}>
          Newer
        </button>
        <span>
          {n - i} of {n}
        </span>
        <button type="button" disabled={i >= n - 1} onClick={() => onStep(1)}>
          Older
        </button>
      </div>
    </section>
  );
}
