// The frame around every page: the black bar on top, the eight places, the switch for sound, the way into the Corner.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cx } from './kit';
import { Mute } from './mute';
import { sound } from '../sound/sound';
import { night, useNight, type Phase } from '../night';
import { demo, holder, LATE, LIVE } from '../data/facts';
import { press, useLive } from '../live';
import { useDuel } from '../data/duel';
import { KNOWN, MINE } from '../data/me';
import { askWho, Hi, mePic } from './who';
import { Face } from './face';
import { cornerIsFar, cornerIsNear, watchCorner } from '../corner/open';
export type Tab = 'tonight' | 'picks' | 'fighters' | 'nights' | 'lanes' | 'belt' | 'duel' | 'you';
export const TABS: [Tab, string][] = [
  ['tonight', 'Tonight'],
  ['picks', 'Picks'],
  ['fighters', 'Fighters'],
  ['nights', 'Nights'],
  ['lanes', 'Lanes'],
  ['belt', 'The belt'],
  ['duel', 'The Rift Duel'],
  ['you', 'You'],
];
export const go = (to: string) => {
  location.hash = to;
};
export const useRoute = () => {
  const [r, set] = useState(() => location.hash.slice(1) || 'tonight');
  useEffect(() => {
    const f = () => {
      set(location.hash.slice(1) || 'tonight');
      scrollTo(0, 0);
    };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r.split('/');
};
const RIOT =
  "Kustom isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";
const moments: [Phase, string][] = [
  ['quiet', 'Nobody here'],
  ['door', 'People arrive'],
  ['teams', 'The draw'],
  ['on', 'Round on'],
  ['over', 'Round over'],
  ['again', 'One more?'],
];
export function Shell({ tab, children, onCorner }: { tab: Tab; children: ReactNode; onCorner?: () => void }) {
  // the small window has a page of its own. Where the browser did not allow that one it lives as long as this tab does
  const up = useSyncExternalStore(watchCorner, cornerIsNear, () => false),
    out = useSyncExternalStore(watchCorner, cornerIsFar, () => false);
  const n = useNight(),
    live = n.phase !== 'quiet',
    me = mePic(),
    duel = useDuel(),
    // the Rift Duel is a place as soon as the server knows duels; the number says how many of them wait for whoever looks
    places = duel ? TABS : TABS.filter(([k]) => k !== 'duel'),
    waits = duel?.waits.length ?? 0;
  const state: Record<Phase, string> = {
    quiet: LATE
      ? 'The result is coming'
      : holder.player === MINE
        ? 'You have the belt'
        : `${holder.name} has the belt`,
    door: `${n.here.length} of 10 are here`,
    teams: 'The draw is on',
    ready: 'Teams are set',
    on: `Round ${demo.round.inNight} is on`,
    over: `Round ${demo.round.inNight} is over`,
    again: `${n.back.length} of 10 are back`,
  };
  return (
    <div className="shell">
      <header className={cx('bar', duel && 'eight', LIVE && !KNOWN && 'out')}>
        <button className="brand" onClick={() => go('tonight')}>
          KUSTOM
        </button>
        <nav aria-label="Places">
          {places.map(([k, t]) => (
            <a
              key={k}
              href={'#' + k}
              aria-current={k === tab ? 'page' : undefined}
              {...(k === 'you' && me ? { className: 'bar-me', 'aria-label': `You, ${me.p.name}` } : {})}
            >
              {k === 'you' && me ? (
                <>
                  <Face champ={me.champ} size={32} now />
                  <span className="bar-name">{me.p.name}</span>
                  <span className="bar-you">You</span>
                </>
              ) : k === 'belt' ? (
                <>
                  <i>The belt</i>
                  <i>Belt</i>
                </>
              ) : k === 'duel' ? (
                <>
                  <i>
                    <span className="bar-the">The </span>Rift Duel
                  </i>
                  <i>Duel</i>
                  {waits > 0 && (
                    <b className="bar-n">
                      {waits}
                      <span className="only-read"> waiting for you</span>
                    </b>
                  )}
                </>
              ) : (
                t
              )}
            </a>
          ))}
        </nav>
        <span className={cx('bar-state', live ? 'live' : 'calm')}>{state[n.phase]}</span>
        <Mute className="bar-sound" words />
        {LIVE && !KNOWN && (
          <button className="bar-sign" onClick={() => askWho()}>
            Who are you?
          </button>
        )}
        <button
          className="bar-corner"
          title={up ? 'The window closes with this tab' : undefined}
          onClick={() => onCorner?.()}
        >
          <span className="bar-wide">
            {up ? 'Keep this tab open' : out ? 'The window is open' : 'Open the window'}
          </span>
          <span className="bar-short">Window</span>
        </button>
      </header>
      <Hi at="page" />
      <main>{children}</main>
      <Riot />
      {LIVE ? (
        <Foot />
      ) : (
        <footer className="replay">
          <b>Replay of 24 December, round 3.</b>
          <span>Real people, teams and scores. Who threw what is made up.</span>
          <div>
            {moments.map(([p, t]) => (
              <button
                key={p}
                aria-pressed={n.phase === p}
                onClick={() => {
                  sound.unlock();
                  night.go(p);
                }}
              >
                {t}
              </button>
            ))}
            <button
              onClick={() => {
                sound.unlock();
                go('hello');
              }}
            >
              First sign-in
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
/** Riot's notice and the photo credits. On a phone one line that says the part that matters, and a press opens the rest: whole it took a quarter of the screen there. */
function Riot() {
  const [all, open] = useState(false),
    box = useRef<HTMLDivElement>(null);
  // the pressed line is gone then, so whoever reads with keys or a screen reader goes on in the text
  useEffect(() => {
    if (all) box.current?.focus({ preventScroll: true });
  }, [all]);
  return (
    <div ref={box} tabIndex={-1} className={cx('riot', all && 'all')}>
      <button type="button" className="riot-short" aria-expanded={all} onClick={() => open(true)}>
        Kustom isn't endorsed by Riot Games. <u>Full notice</u>
      </button>
      <p>
        {RIOT} Photos: tomato by{' '}
        <a href="https://commons.wikimedia.org/wiki/File:Tomato_(3667951881).jpg">xlibber</a>, slippers by{' '}
        <a href="https://www.flickr.com/photos/14529257@N03/4618667760">Steve A Johnson</a>, cut out and
        recoloured, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>.
      </p>
    </div>
  );
}
/** The live site: the host's buttons, only for hosts, and the pages that are not one of the eight places. */
function Foot() {
  const l = useLive(),
    [said, say] = useState<string | null>(null),
    [busy, set] = useState(false),
    go = (p: { url: string; body: unknown }) => {
      set(true);
      say(null);
      void press(p).then((x) => {
        say(x);
        set(false);
      });
    };
  return (
    <footer className="foot">
      {l?.admin && (
        <div className="foot-host">
          <b>Host</b>
          {l.roll && (
            <button className="btn gold" disabled={busy} onClick={() => go(l.roll!)}>
              Draw the teams
            </button>
          )}
          {l.reroll && (
            <button className="btn gold" disabled={busy} onClick={() => go(l.reroll!)}>
              Other teams
            </button>
          )}
          <a href="/g/customs/mode">Mode</a>
          <a href="/g/customs/admin">Host tools</a>
          {said && <span role="status">{said}</span>}
        </div>
      )}
      <nav aria-label="More pages">
        <a href="/g/customs/stats">Stats</a>
        <a href="/g/customs/mystery">Daily Mystery</a>
        <a href="/g/customs/how">How the bot decides</a>
        <a href="/g/customs/download">Get Kustom</a>
        <a href="/g/customs/about">What’s Kustom?</a>
      </nav>
    </footer>
  );
}
