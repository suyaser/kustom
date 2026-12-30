// Kustom fight night: the whole site, one page.
import { wound } from './ui/clock'; // before React
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { asset } from './ui/kit';
import './ui/kit.css';
import './ui/shell.css';
import './app.css';
import { go, Shell, useRoute, type Tab } from './ui/shell';
import { sound } from './sound/sound';
import { FILE } from './sound/kit';
import { night, type Phase, PHASES } from './night';
import { Tonight } from './pages/tonight';
import { PicksPage } from './pages/picks';
import { Fighters, FighterPage, Tape } from './pages/fighters';
import { You } from './pages/you';
import { useAlerts } from './pages/you-switches';
import { Nights, NightPage } from './pages/nights';
import { Belt } from './pages/belt';
import { Lanes } from './pages/lanes';
import { Fearless } from './pages/fearless';
import { CupPage } from './duel/cup';
import { Front } from './duel/front';
import { DuelPage } from './duel/page';
import { Person } from './duel/person';
import { Hello } from './pages/hello';
import { Corner } from './corner/corner';
import { Safe, Standing } from './ui/safe';
import { WhoSheet } from './ui/who';
import { letGo, openCorner, openOwn, takeOver } from './corner/open';
import { Own } from './corner/own';
import { arrive, hang, stepAside } from './ui/swap';
import { lies } from './ui/back';
import { connect, disconnect } from './live';
import { useDuel } from './data/duel';
import { LIVE, player, rounds } from './data/facts';
import { hands } from './sound/hands';
import { evening } from './sound/evening';
import { feel, leave } from './ui/kept';

const q = new URLSearchParams(location.search);
/** On a phone the window is a panel over the page. A new round starts the page again in place: the panel stays up. */
const keep = globalThis as { __PANEL?: boolean };
/** A name out of the address. One that cannot be read stays as it came. */
const un = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
/** `#round/<id of the game>`: the address the old game pages and Discord's posts lead to. It opens that night. */
const nightOf = (id: string) => rounds.find((r) => r.id === id)?.night ?? null;
/** A round that is not one of ours here (an ARAM, a remake, one that landed this second) still has its own page. */
function Elsewhere({ to }: { to: string }) {
  useEffect(() => {
    if (LIVE) location.replace(to);
  }, [to]);
  return <Nights />;
}
function App() {
  useAlerts();
  const [tab, x, y] = useRoute(),
    duel = useDuel(),
    [panel, show] = useState(() => !!keep.__PANEL || lies() === 'window'),
    setPanel = (up: boolean) => {
      keep.__PANEL = up;
      show(up);
    },
    corner = () => {
      sound.unlock();
      if (LIVE && openOwn()) return;
      if (night.get().phase === 'quiet') night.go('door');
      openCorner(<Corner />).then((how) => {
        if (how !== 'page') return;
        if (lies() !== 'window')
          history.pushState({ ...(history.state as object | null), over: 'window' }, '');
        setPanel(true);
      });
    };
  useEffect(() => hands(), []);
  useEffect(() => evening(), []);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel) back.current?.focus();
  }, [panel]);
  // the panel is a step of its own: Back puts it away, and Back from a page somebody went to out of it brings it up again
  useEffect(() => {
    const f = () => {
      if (lies() !== 'who') setPanel(lies() === 'window');
    };
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);
  let page: ReactNode,
    at: Tab = (tab as Tab) || 'tonight';
  if (tab === 'picks') page = <PicksPage />;
  else if (tab === 'round') {
    at = 'nights';
    const no = nightOf(x ?? '');
    page = no ? (
      <NightPage no={no} round={x} />
    ) : x ? (
      <Elsewhere to={`/g/customs/games/${encodeURIComponent(un(x))}?full=1`} />
    ) : (
      <Nights />
    );
  } else if (tab === 'fighters') page = x ? <FighterPage who={un(x)} /> : <Fighters />;
  else if (tab === 'tape') {
    at = 'fighters';
    page = <Tape a={un(x ?? '')} b={un(y ?? '')} />;
  } else if (tab === 'nights') page = x ? <NightPage no={+x} /> : <Nights />;
  else if (tab === 'lanes') page = x === 'fearless' ? <Fearless /> : <Lanes at={x} />;
  else if (tab === 'belt') page = <Belt />;
  else if (tab === 'duel' && duel)
    page =
      x === 'p' && y ? (
        <Person who={un(y)} />
      ) : x === 'cup' ? (
        <CupPage id={y ? un(y) : undefined} />
      ) : x ? (
        <DuelPage id={un(x)} />
      ) : (
        <Front />
      );
  else if (tab === 'you') page = <You />;
  else if (tab === 'hello') {
    at = 'you';
    page = <Hello who={x ? un(x) : undefined} onCorner={corner} />;
  } else {
    at = 'tonight';
    page = <Tonight onCorner={corner} />;
  }
  if (tab === 'corner')
    return x === 'own' ? (
      <Own />
    ) : (
      <div className="only-corner">
        <Corner />
      </div>
    );
  return (
    <>
      <Shell tab={at} onCorner={corner}>
        <div className="page" key={tab === 'lanes' && x !== 'fearless' ? tab : location.hash}>
          <Safe>{page}</Safe>
        </div>
      </Shell>
      {panel && (
        <div className="panel" role="dialog" aria-label="Kustom window">
          <div className="panel-in">
            <Corner />
          </div>
          <button
            ref={back}
            className="btn gold panel-x"
            onClick={() => {
              if (lies() === 'window') history.back();
              else setPanel(false);
            }}
          >
            Back to the site
          </button>
        </div>
      )}
      <WhoSheet at="page" />
    </>
  );
}
// the first visit of somebody who plays here opens on their own poster, once, and never while a round is being drawn or played
if (LIVE?.me && (LIVE.phase === 'quiet' || LIVE.phase === 'door') && !location.hash)
  try {
    const k = 'kustom-hello:' + LIVE.me;
    if (!localStorage.getItem(k)) {
      localStorage.setItem(k, '1');
      if (player(LIVE.me).fought > 0) history.replaceState(null, '', '#hello');
    }
  } catch {
    /* no storage: straight to Tonight */
  }
sound.from(asset(FILE));
sound.early();
feel(document);
if (q.has('at'))
  night.go(PHASES.includes(q.get('at') as Phase) ? (q.get('at') as Phase) : 'quiet', q.get('run') === '1');
// the live site starts the page again in place when a new round begins: what was there goes first, the small window stays open
const W = window as { __STOP?: () => void; __SRC?: string },
  here = document.currentScript as HTMLScriptElement | null;
if (here?.src) W.__SRC = here.src;
const box = document.getElementById('app')!,
  root = hang(box);
wound();
root.render(
  <Standing>
    <App />
  </Standing>,
);
arrive(box);
W.__STOP = () => {
  leave();
  night.stop();
  disconnect();
  stepAside(box, root);
  letGo();
};
takeOver(<Corner />);
if (LIVE) connect();
export { go };
