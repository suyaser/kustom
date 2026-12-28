// The small window hangs on a little browser window of its own, so the site itself can be closed. The first press ("Open the window") brings that
// one up, with the Corner in it. The second press, in there, puts the Corner on top of the game (open.ts); what stays behind is a card that says
// what it is for. Closed with its X, the one on top takes the card with it. Its "back to tab" brings the Corner back into this window.
import { useEffect, useSyncExternalStore } from 'react';
import { Corner } from './corner';
import { canPin, closeCorner, cornerIsNear, openCorner, wantedBack, watchCorner } from './open';
import { sound } from '../sound/sound';
import './own.css';

const BIG = [456, 800] as const,
  CARD = [380, 330] as const;
/** The whole window, frame and all, never larger than the screen. Only when it changes: a new round starts the page again in place, and a window that lies
 *  minimised stays there. */
const G = globalThis as { __CARD?: boolean },
  size = (card: boolean) => {
    if (!!G.__CARD === card) return;
    G.__CARD = card;
    const [w, h] = card ? CARD : BIG;
    try {
      window.resizeTo(w, Math.min(h, screen.availHeight));
    } catch {
      /* not ours to size */
    }
  };

export function Own() {
  const up = useSyncExternalStore(watchCorner, cornerIsNear, () => false);
  useEffect(() => {
    document.title = up ? 'Kustom: keep me open' : 'Kustom window';
    if (up) {
      size(true);
      return;
    }
    if (!G.__CARD) {
      if (window.outerWidth < 400 && window.name === 'kustom-window') {
        G.__CARD = true;
        size(false);
      }
      return;
    } // somebody pressed reload while it was a card
    if (wantedBack()) size(false);
    else window.close();
  }, [up]);
  const pin = () => {
    sound.unlock();
    void openCorner(<Corner />);
  };
  if (up)
    return (
      <div className="own-card">
        <h1>It is on top now</h1>
        <p>
          You can close the website. <b>Minimise this little window, but do not close it:</b> the one on top
          hangs on it.
        </p>
        <button type="button" className="btn gold" onClick={closeCorner}>
          Bring it back in here
        </button>
      </div>
    );
  return (
    <div className="only-corner own">
      {canPin() && (
        <button type="button" className="own-pin" onClick={pin}>
          Keep it on top of the game
        </button>
      )}
      <div className="own-in">
        <Corner />
      </div>
    </div>
  );
}
