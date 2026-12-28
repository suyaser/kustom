// The front of the site. One stage that changes with the evening: seven moments, seven pictures. Under it one line about the picks,
// always inside the first screen, and below that whatever a friend asks next.
import { useEffect, useRef } from 'react';
import { useBox } from '../ui/kit';
import { BLIND, seats, useNight, type Phase } from '../night';
import { picture } from '../ui/paint';
import { cutFile } from '../ui/fighter';
import { artOf, finalLane } from './tonight-kit';
import { WALL, WEAR } from './tonight-tex';
import { Again } from './tonight-again';
import { Door } from './tonight-door';
import { On } from './tonight-on';
import { Over } from './tonight-over';
import { Quiet } from './tonight-quiet';
import { Draw, Stare } from './tonight-teams';
import { AskLane } from './tonight-ask';
import { Host, More, PickBar } from './tonight-more';
import './tonight.css';

export function Tonight({ onCorner }: { onCorner?: () => void }) {
  const [ref, { w, h }] = useBox<HTMLDivElement>(),
    n = useNight(),
    tall = h > w * 1.02,
    box = { w, h, tall },
    p: Phase = n.phase,
    set = p === 'teams' || p === 'ready',
    duel = p === 'ready' || (p === 'teams' && n.drawn.includes(finalLane())),
    root = useRef<HTMLDivElement>(null);
  // the first screen is exactly what is left between the black bar and the strip at the foot (that strip is there in the replay only)
  useEffect(() => {
    const f = document.querySelector<HTMLElement>('.replay'),
      e = root.current;
    if (!f || !e) return;
    const go = () =>
      e.style.setProperty(
        '--tn-foot',
        (getComputedStyle(f).position === 'sticky' ? f.offsetHeight : 0) + 'px',
      );
    go();
    const o = new ResizeObserver(go);
    o.observe(f);
    return () => o.disconnect();
  }, []);
  // the pictures of the whole evening, quietly, so that every moment opens at once
  useEffect(() => {
    let on = true;
    (async () => {
      for (const f of [
        WALL,
        WEAR,
        ...new Set(seats.flatMap((s) => [cutFile(s.champ), cutFile(artOf(s.id))])),
      ]) {
        if (!on) return;
        await picture(f).catch(() => {});
      }
      Object.assign(window, { __tn: true });
    })();
    return () => {
      on = false;
    };
  }, []);
  return (
    <div ref={root} className="tn">
      <div className="tn-first">
        <section ref={ref} className="tn-stage">
          {w > 0 && h > 0 && (
            <>
              {p === 'quiet' && <Quiet {...box} />}
              {p === 'door' && <Door {...box} />}
              {duel && <Stare key="stare" {...box} />}
              {p === 'teams' && <Draw key="draw" {...box} />}
              {p === 'on' && (BLIND ? <Door {...box} /> : <On key="on" {...box} onCorner={onCorner} />)}
              {p === 'over' && <Over {...box} />}
              {p === 'again' && <Again {...box} onCorner={onCorner} />}
            </>
          )}
        </section>
        {set && (
          <>
            <Host
              kind="roll"
              className="bar-host"
              note="They sit five and five already. This draws new teams for everybody."
            />
            <Host kind="reroll" className="bar-host" />
          </>
        )}
        <AskLane />
        <PickBar />
      </div>
      <More onCorner={onCorner} />
    </div>
  );
}
