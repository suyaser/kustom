// "Who are you?" One press on your own name, once. No sign in, no other page: this browser keeps it.
import { lies, useBack } from './back';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { bench, cx, useBox } from './kit';
import { Face } from './face';
import { sound } from '../sound/sound';
import { entries, nights, player, players, LIVE, type Player } from '../data/facts';
import { choose, greeted, isNew, KNOWN, MINE, mayTie, TAPPED, tie } from '../data/me';
import { keep, kept, useKept } from './kept';
import './who.css';
/** Whoever is here now, then whoever played the last evening, then everybody, most rounds first. */
const order = (): Player[] => {
  const out = new Map<string, Player>(),
    add = (id: string) => {
      try {
        out.set(id, player(id));
      } catch {
        /* somebody the list does not have yet */
      }
    };
  LIVE?.here.forEach(add);
  LIVE?.seats?.forEach((s) => add(s.id));
  nights[nights.length - 1]?.scores.forEach((s) => add(s.player));
  players.forEach((p) => add(p.id));
  return [...out.values()];
};
const plain = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
/* A name stays whole. When it does not fit, its letters get narrower, then smaller, and only then it ends with three dots. */
const LEAST = 14,
  SLIM = 64,
  GAP = 8,
  /** the face and the air beside a name */ BESIDE = 61,
  wide = new Map<string, [slim: number, full: number]>();
/** How long every name is in letters of one pixel. All of them at once: the page is laid out twice, not twice for each. */
function measure(names: string[]) {
  const miss = names.filter((t) => !wide.has(t));
  if (!miss.length) return;
  const box = bench(document);
  box.style.whiteSpace = 'pre';
  box.style.font = '800 100px Arc';
  const all = miss.map((t) => {
      const s = document.createElement('span');
      s.textContent = t;
      s.style.cssText = 'position:absolute;left:0;top:0';
      box.append(s);
      return s;
    }),
    at = (k: number) => {
      box.style.fontStretch = k + '%';
      return all.map((s) => s.getBoundingClientRect().width / 100);
    };
  const slim = at(SLIM),
    full = at(100);
  box.remove();
  miss.forEach((t, i) => wide.set(t, [slim[i]!, full[i]!]));
}
/** Once the letters are loaded, each of these names knows how long it is. */
export function useNames(names: string[]) {
  const [, loaded] = useState(0),
    t = names.join('\n');
  useLayoutEffect(() => {
    let on = true;
    const go = () => {
      measure(names);
      if (on) loaded((n) => n + 1);
    };
    if (document.fonts.check('800 17px Arc', t)) go();
    else void document.fonts.load('800 17px Arc', t).then(go, () => {});
    return () => {
      on = false;
    };
  }, [t]);
}
/** The letters for a name that has this much room. */
export const letters = (t: string, room: number, SIZE = 17): CSSProperties | undefined => {
  const w = wide.get(t),
    r = room - 1;
  if (!w || r <= 0 || w[1] * SIZE <= r) return undefined;
  return w[0] * SIZE <= r
    ? { fontStretch: `${SLIM + ((100 - SLIM) * (r / SIZE - w[0])) / (w[1] - w[0])}%` }
    : { fontStretch: `${SLIM}%`, fontSize: Math.max(LEAST, r / w[0]) };
};
export function WhoAreYou({
  head = 'WHO ARE YOU?',
  text = 'Press your name. Once.',
  first = 12,
  onDone,
  className,
}: {
  head?: string | null;
  text?: string /** names shown before "Everybody" is pressed */;
  first?: number;
  onDone?: (id: string) => void;
  className?: string;
}) {
  const all = useMemo(order, []),
    as = head ? 'who.sheet' : 'who.page',
    [q, type] = useKept(as, ''),
    [more, open] = useKept(as + '.all', false),
    k = plain(q),
    list = k ? all.filter((p) => plain(p.name).includes(k)) : more ? all : all.slice(0, first);
  const [ul, { w }] = useBox<HTMLUListElement>(),
    cols = Math.max(1, Math.floor((w + GAP) / ((w < 420 ? 140 : 200) + GAP))),
    room = w ? (w - GAP * (cols - 1)) / cols - BESIDE : 0;
  useNames(useMemo(() => all.map((p) => p.name), [all]));
  return (
    <section className={cx('who', className)} aria-label="Who are you?">
      {head && <h2>{head}</h2>}
      <p>{text}</p>
      <input
        type="search"
        value={q}
        onChange={(e) => type(e.target.value)}
        placeholder="Find your name"
        aria-label="Find your name"
        autoComplete="off"
        spellCheck={false}
      />
      <ul ref={ul} style={w ? { gridTemplateColumns: `repeat(${cols},minmax(0,1fr))` } : undefined}>
        {list.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-pressed={p.id === MINE}
              onClick={() => {
                sound.unlock();
                sound.play('set');
                onDone?.(p.id);
                choose(p.id);
              }}
            >
              <Face champ={p.signature.champ.key} size={36} />
              <b style={letters(p.name, room)}>{p.name}</b>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && (
        <p className="who-none">Nobody here is called that. Whoever plays one round is on the list.</p>
      )}
      {!k && !more && all.length > first && (
        <button type="button" className="who-more" onClick={() => open(true)}>
          Everybody ({all.length})
        </button>
      )}
    </section>
  );
}
/** One line under everything that works because somebody tapped a name: who that is, and the way out. With a Discord account: keep it for good. */
export function ThatIsYou({ className }: { className?: string }) {
  const [said, say] = useState<string | null>(null),
    [busy, set] = useState(false);
  if (!KNOWN || !TAPPED) return null;
  const p = player(MINE!);
  return (
    <p className={cx('who-you', className)}>
      You are <b>{p.name}</b>.{' '}
      <button type="button" onClick={() => choose(null)}>
        Not you?
      </button>
      {mayTie(MINE) && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            set(true);
            void tie(MINE!).then((x) => {
              say(x);
              set(false);
            });
          }}
        >
          Keep it on every device
        </button>
      )}
      {said && <span role="status"> {said}</span>}
    </p>
  );
}

/** Whoever is looking, with the champion of their last round here. `null`: nobody told us. */
export const mePic = (): { p: Player; champ: string } | null => {
  try {
    if (!MINE) return null;
    const p = player(MINE),
      e = entries(p.id);
    return { p, champ: (e[e.length - 1] ?? p.signature).champ.key };
  } catch {
    return null;
  }
};
/** Right after somebody pressed their name: the site says that it knows them now, and how to take it back. */
export function Hi({ at: here }: { at: Where }) {
  const [up, set] = useState(() => isNew() && !location.hash.startsWith('#hello')),
    me = mePic();
  useEffect(() => {
    if (!up) return;
    const t = setTimeout(() => {
      greeted();
      set(false);
    }, 7000);
    return () => clearTimeout(t);
  }, [up]);
  if (!up || !me) return null;
  return (
    <div className={cx('who-hi', here === 'page' ? 'on-page' : 'on-window')} role="status">
      <Face champ={me.champ} size={46} now />
      <span>
        <b>Hi {me.p.name}!</b>{' '}
        {here === 'page' ? 'The site knows you now. Every page is about you.' : 'This window knows you now.'}
      </span>
      {TAPPED && (
        <button type="button" onClick={() => choose(null)}>
          Not you?
        </button>
      )}
    </div>
  );
}

/* The sheet over the page or over the window: whoever needs the name calls askWho(e.currentTarget). */
type Where = 'corner' | 'page';
let at = kept<Where | null>('who.at', null);
keep('who.at', at);
const subs = new Set<() => void>(),
  set = (x: Where | null) => {
    at = x;
    keep('who.at', x);
    subs.forEach((f) => f());
  };
export const askWho = (from?: Element | null): void => set(from?.closest('.corner') ? 'corner' : 'page');
export function WhoSheet({ at: here }: { at: Where }) {
  const up = useSyncExternalStore(
      (f) => {
        subs.add(f);
        return () => {
          subs.delete(f);
        };
      },
      () => at === here,
      () => false,
    ),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!up) return;
    const d = ref.current!.ownerDocument,
      was = d.activeElement as HTMLElement | null,
      key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') set(null);
      };
    ref.current!.querySelector('input')?.focus({ preventScroll: true });
    d.addEventListener('keydown', key);
    return () => {
      d.removeEventListener('keydown', key);
      was?.focus?.({ preventScroll: true });
    };
  }, [up]);
  // over the page, or over the window while that lies on the page of a phone: Back closes the sheet
  useBack(up && (here === 'page' || !!document.querySelector('.panel')), () => set(null), 'who');
  useEffect(() => {
    if (here === 'page' && !at && lies() === 'who') history.back();
  }, []);
  return up ? (
    <div
      ref={ref}
      className={cx('who-sheet', here)}
      role="dialog"
      aria-modal="true"
      aria-label="Who are you?"
    >
      <div className="who-paper">
        <button type="button" className="who-x" onClick={() => set(null)}>
          Close
        </button>
        <WhoAreYou onDone={() => set(null)} first={here === 'corner' ? 10 : 15} />
      </div>
    </div>
  ) : null;
}
