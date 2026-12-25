import { Stage } from '@/app/_hall/Stage';
import type { Place } from '@/app/_hall/types';
import type { MainTabKey } from '@/lib/nav';

/**
 * The pending frame for one tab (05-design.md 5.9a, M19.15; the hall since M24, 16.5). Drawn by
 * `PendingMain` in the browser when a tab tap is still pending after 300 ms; never streamed by the
 * server, so no route has a `loading.tsx` and a no-JS first load always gets the whole page (5.9).
 *
 * It is the stage of that tab with its screens dark: the camera is already walking there, and the words
 * come on when the page lands. The same size as the page's own stage, so landing moves nothing.
 *
 * **Shapes only**: no words, no spinner, no side colour. Takes the tab key and nothing else; it never
 * fetches.
 */
const PLACE: Record<MainTabKey, Place> = {
  tonight: 'tonight',
  board: 'table',
  games: 'games',
  stats: 'records',
  you: 'you',
};

/** The screens each place has. The cup and the desk monitor stand alone. */
const THREE: readonly Place[] = ['tonight', 'table', 'games'];

export function TabFrame({ tab }: { tab: MainTabKey }) {
  const place = PLACE[tab];
  const dark = <div data-fill="dark" className="st-slab" />;
  return (
    <div data-slot="tab-frame" data-tab={tab} aria-hidden="true">
      <Stage
        scene={{ place, power: 0.05, panels: place !== 'table' }}
        {...(THREE.includes(place) ? { center: <div />, left: dark, right: dark } : {})}
        {...(place === 'you' ? { monitor: <div className="st-monitor" /> } : {})}
      />
    </div>
  );
}
