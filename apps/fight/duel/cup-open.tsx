// Opening a tournament. The poster says in one sentence what will happen, and one tap on the gold button hangs it up. Whoever
// wants another start or other rules unfolds the sheet under it and presses the words there. The same sheet changes a
// tournament that is open already.
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  CUP_GAMES,
  CUP_MINUTES,
  CUP_ORDERS,
  type CupLives,
  type CupOrder,
  type CupRules,
  type CupView,
  DUEL_CARDS,
  missing,
  serverNow,
  useServerNow,
} from '../data/duel';
import { calm, Fit, type Pt, printed, shout, tear } from '../pages/fighters-kit';
import { sound } from '../sound/sound';
import { cx, useBox } from '../ui/kit';
import { Bake } from '../ui/paint';
import { go } from '../ui/shell';
import { Paper } from './callout';
import { NAVY, useRoom, useWide } from './cup-front';
import { CupArt } from './cup-kit';
import {
  clockOf,
  cupWhen,
  daysFor,
  eveOf,
  exactly,
  firstStart,
  type Start,
  startAt,
  startName,
  startNow,
  usualStarts,
} from './cup-time';
import { type Choice, CUP_FRONT, cardIn, cupName, gamesOf, LIVES, MINUTES, ORDERS } from './cup-words';
import { CardArt, usePress } from './kit';
import { left } from './words';
import './cup-open.css';

/** How it is played when nobody changes anything. */
const USUAL: CupRules = { lives: 1, card: 'spin', games: 'normal', order: 'draw', minutes: 60 };

/* ------------------------------------------------------------------ what happens, in words */

const MEET: Record<CupOrder, string> = {
  draw: 'then the site draws who meets whom',
  ladder: 'then the ladder decides who meets whom',
  hand: 'you put the list in order',
};
/** What one tap sets going. */
function plan({ lives, order }: CupRules, at: number, now: number): string {
  const { day, time } = cupWhen(at, now),
    when = `${/^To/.test(day) ? day.toLowerCase() : day} at ${time}`;
  return `Everybody can sign up until ${when}, ${MEET[order]}, and whoever loses ${lives === 2 ? 'twice ' : ''}is out.`;
}
/** With two lives the final is never one game: short and normal are the same then. */
const fitting = (rules: CupRules): CupRules =>
  rules.lives === 2 && rules.games === 'short' ? { ...rules, games: 'normal' } : rules;
const how = ({ lives, card, games, minutes }: CupRules): string =>
  `${card === 'spin' ? '' : `${cardIn(card).name}: `}${cardIn(card).rule} ${gamesOf(games, lives).rule} ${MINUTES[minutes].rule}`;

/* ------------------------------------------------------------------ the poster */

const M = 30;
/** Blue paper, torn on all four sides. The light comes from behind the cup. */
const Print = ({ w, h, sun }: { w: number; h: number; sun: Pt }) => (
  <Bake
    w={w + M * 2}
    h={h + M * 2}
    style={{ left: -M, top: -M }}
    on={[sun[0], sun[1]]}
    draw={(g, W, H) => {
      const edge = (o: number, seed: number): Pt[] => {
        const [l, t, r, b] = [M - o, M - o, W - M + o, H - M + o];
        return tear(
          [
            [l, t + 7],
            [W * 0.52, t - 2],
            [r - 3, t + 4],
            [r, b - 6],
            [W * 0.45, b + 2],
            [l + 4, b - 3],
            [l, t + 7],
          ],
          seed,
          0.7,
        );
      };
      printed(g, 'blue', W, H, {
        core: edge(8, 171),
        shape: edge(0, 117),
        stops: NAVY,
        sun: [sun[0] + M, sun[1] + M],
        n: 28,
        dots: [0.42, 1.3],
        step: w < 700 ? 7 : 11,
        wear: 0.22,
        fold: 0.35,
      });
    }}
  />
);

type Kind = 'slim' | 'mid' | 'wide';
const kindOf = (w: number): Kind => (w < 640 ? 'slim' : w < 980 ? 'mid' : 'wide');
/** What is on it comes once its width is known: then every line has its right size from the first moment. */
export function OpenCup({ onDone }: { onDone?: (id: string) => void }) {
  const [ref, w] = useWide(),
    kind = kindOf(w);
  return (
    <section ref={ref} className={cx('co', w > 0 && kind)} aria-label="Open a tournament">
      {w > 0 && <Form w={w} kind={kind} onDone={onDone} />}
    </section>
  );
}
function Form({ w, kind, onDone }: { w: number; kind: Kind; onDone: ((id: string) => void) | undefined }) {
  const [poster, { w: pw, h: ph }] = useBox<HTMLDivElement>(),
    [title, tw] = useRoom(w),
    [date, dw] = useRoom(w),
    [chosen, set] = useState(USUAL),
    [begin, setBegin] = useState<Start | null>(null),
    [open, unfold] = useState(false),
    under = useRef<HTMLDivElement>(null),
    // which of the two buttons was pressed: a no stands beside it
    [end, atEnd] = useState(false),
    { press, busy, said } = usePress(),
    now = useServerNow(20_000),
    sheet = useId(),
    need = missing(),
    start = begin ? startNow(begin, now) : firstStart(now),
    { at } = start,
    rules = fitting(chosen),
    when = cupWhen(at, now),
    slim = kind === 'slim',
    size = slim ? 178 : Math.round(kind === 'mid' ? Math.min(340, w * 0.38) : Math.min(600, w * 0.43));

  const send = (from: Element, low: boolean) => {
    atEnd(low);
    const until = (begin ? startNow(begin, serverNow()) : firstStart(serverNow())).at;
    void press({ do: 'cup', ...rules, until }, from).then((id) => {
      if (id === null) return;
      sound.play('set');
      if (onDone) onDone(id);
      else go(CUP_FRONT.slice(1));
    });
  };
  const button = (low: boolean) => (
    <>
      <button
        type="button"
        className="btn gold big"
        disabled={busy}
        onClick={(e) => send(e.currentTarget, low)}
      >
        {busy ? 'Opening it' : 'Open the tournament'}
      </button>
      {said && end === low && (
        <p role="alert" className="co-said">
          {said}
        </p>
      )}
    </>
  );

  return (
    <>
      <div ref={poster} className="co-poster" style={{ '--cup': `${size}px` } as CSSProperties}>
        {pw > 0 && ph > 0 && (
          <Print w={pw} h={ph} sun={[size * (slim ? 0.46 : 0.5), slim ? size * 0.42 : ph * 0.38]} />
        )}
        <CupArt size={size} tilt={-7} className="co-cup" />
        <div ref={title} className="co-title">
          <h2>
            {tw > 0 &&
              (slim ? (
                <>
                  <Fit w={tw} size={84} min={56}>
                    RIFT
                  </Fit>{' '}
                  <Fit w={tw} size={84} min={56}>
                    CUP
                  </Fit>
                </>
              ) : (
                <Fit w={tw} size={kind === 'mid' ? 150 : 210} min={56}>
                  RIFT CUP
                </Fit>
              ))}
          </h2>
        </div>
        <p className="co-lead">{plan(rules, at, now)}</p>
        <p className="co-say">{how(rules)}</p>
        <div ref={date} className="co-date">
          {dw > 0 && (
            <Paper key={dw} seed={52} rough={0.4}>
              <p>
                <span className="only-read">It starts </span>
                <Fit w={dw - 44} size={slim ? 44 : 50} min={56} as="div">
                  {shout(when.day)}
                </Fit>{' '}
                <Fit w={dw - 44} size={slim ? 104 : 120} min={56} as="div">
                  {when.time}
                </Fit>
              </p>
              <p className="co-early">You are in, and you can start it earlier.</p>
              <button
                type="button"
                className="co-quiet"
                aria-controls={sheet}
                onClick={() => {
                  unfold(true);
                  // the sheet is there after this render
                  requestAnimationFrame(() => bring(under.current));
                }}
              >
                Change the time
              </button>
            </Paper>
          )}
        </div>
        <div className="co-do">
          {need && (
            <p className="co-need">
              {need === 'signin'
                ? 'You are not signed in. The first tap takes you to Discord.'
                : 'Say who you are first. The first tap asks you.'}
            </p>
          )}
          {button(false)}
          <button
            type="button"
            className="co-quiet"
            aria-expanded={open}
            aria-controls={sheet}
            onClick={() => unfold(!open)}
          >
            {open ? 'Fold this up again' : 'Change how it is played'}
          </button>
        </div>
      </div>
      <div ref={under} id={sheet} className="co-under" tabIndex={-1} hidden={!open}>
        {open && (
          <Paper className="co-sheet" seed={37} rough={0.5}>
            <Questions
              rules={rules}
              change={(part) => set((all) => ({ ...all, ...part }))}
              start={start}
              pick={setBegin}
              now={now}
              kind={kind}
              w={w}
            />
            <div className="co-end">
              <p>{plan(rules, at, now)}</p>
              {button(true)}
            </div>
          </Paper>
        )}
      </div>
    </>
  );
}

/** The page goes to where something has opened, and so does whoever reads it with the keyboard. */
function bring(at: HTMLElement | null) {
  at?.focus({ preventScroll: true });
  at?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ one that is open already */

/** Another start, other rules, until it begins. Only what somebody touches is changed: a host may be at it too. */
export function EditCup({ cup, onDone }: { cup: CupView; onDone: (saved: boolean) => void }) {
  const [ref, w] = useWide(),
    kind = kindOf(w);
  return (
    <section ref={ref} className={cx('co co-edit', w > 0 && kind)} aria-label={`Edit ${cupName(cup)}`}>
      {w > 0 && <Changes cup={cup} w={w} kind={kind} onDone={onDone} />}
    </section>
  );
}
function Changes({
  cup,
  w,
  kind,
  onDone,
}: {
  cup: CupView;
  w: number;
  kind: Kind;
  onDone: (saved: boolean) => void;
}) {
  const [chosen, set] = useState<Partial<CupRules>>({}),
    [begin, setBegin] = useState<Start | null>(null),
    under = useRef<HTMLDivElement>(null),
    { press, busy, said } = usePress(),
    now = useServerNow(20_000),
    is: Start = { id: 'is', at: cup.until ?? now },
    start = begin && begin.id !== 'is' ? startNow(begin, now) : is,
    rules = fitting({ ...cup.rules, ...chosen });
  useLayoutEffect(() => bring(under.current), []);

  const save = (from: Element) => {
    const until = (begin && begin.id !== 'is' ? startNow(begin, serverNow()) : is).at;
    void press({ do: 'edit', id: cup.id, ...rules, until }, from).then((id) => {
      if (id === null) return;
      sound.play('set');
      onDone(true);
    });
  };
  return (
    <div ref={under} className="co-under" tabIndex={-1}>
      <Paper className="co-sheet" seed={37} rough={0.5}>
        <div className="co-top">
          <h2>Edit {cupName(cup)}</h2>
          <p>Whoever is in stays in.</p>
        </div>
        <Questions
          rules={rules}
          change={(part) => set((all) => ({ ...all, ...part }))}
          is={is}
          start={start}
          pick={setBegin}
          now={now}
          kind={kind}
          w={w}
        />
        <div className="co-end">
          <p>{plan(rules, start.at, now)}</p>
          <button
            type="button"
            className="btn gold big"
            disabled={busy}
            onClick={(e) => save(e.currentTarget)}
          >
            {busy ? 'Saving it' : 'Save the changes'}
          </button>
          <button type="button" className="co-quiet" disabled={busy} onClick={() => onDone(false)}>
            Leave it as it is
          </button>
          {said && (
            <p role="alert" className="co-said">
              {said}
            </p>
          )}
        </div>
      </Paper>
    </div>
  );
}

/* ------------------------------------------------------------------ the sheet under it */

interface Asked {
  rules: CupRules;
  change: (part: Partial<CupRules>) => void;
  /** The start it has already, when it is open. */
  is?: Start;
  start: Start;
  pick: (start: Start) => void;
  now: number;
  kind: Kind;
  w: number;
}
/** Everything that can be chosen about a tournament. */
function Questions({ rules, change, is, start, pick, now, kind, w }: Asked) {
  const slim = kind === 'slim',
    // one picture on the sheet: five side by side, on a phone one under the other
    pic = slim ? 92 : Math.min(200, Math.floor((w - (kind === 'mid' ? 84 : 352) - 56) / 5) - 14);
  return (
    <>
      <Begins is={is} start={start} pick={pick} now={now} />
      <Ask
        what="Lives"
        className="two"
        on={rules.lives}
        pick={(lives) => change({ lives })}
        list={([1, 2] as CupLives[]).map((id) => ({ id, ...LIVES[id] }))}
        note={
          rules.lives === 2 &&
          'The final goes to two wins at least. Whoever comes into it without a loss starts it one game up.'
        }
      />
      <Ask
        what="Champions"
        className="cards"
        on={rules.card}
        pick={(card) => change({ card })}
        list={DUEL_CARDS.map((id) => ({
          id,
          ...cardIn(id),
          art: <CardArt card={id} w={pic} h={Math.round(pic * (slim ? 0.8 : 0.76))} />,
        }))}
      />
      <Ask
        what="Games"
        on={rules.games}
        pick={(games) => change({ games })}
        list={CUP_GAMES.filter((id) => rules.lives === 1 || id !== 'short').map((id) => ({
          id,
          ...gamesOf(id, rules.lives),
        }))}
      />
      <Ask
        what="Who meets whom"
        on={rules.order}
        pick={(order) => change({ order })}
        list={CUP_ORDERS.map((id) => ({ id, ...ORDERS[id] }))}
      />
      <Ask
        what="Time for a match"
        on={rules.minutes}
        pick={(minutes) => change({ minutes })}
        list={CUP_MINUTES.map((id) => ({ id, ...MINUTES[id] }))}
      />
    </>
  );
}

/** When it starts: the usual hours to press, and any other one to type. */
function Begins({ is, start, pick, now }: Pick<Asked, 'is' | 'start' | 'pick' | 'now'>) {
  const usual = usualStarts(now).filter(({ at }) => at !== is?.at),
    // what was chosen stays on the list, also when its hour has come too close to be offered
    lost = start.id !== 'own' && start.id !== 'is' && !usual.some(({ id }) => id === start.id),
    list: Start[] = [...(is ? [is] : []), ...(lost ? [start] : []), ...usual];
  return (
    <Ask
      what="Start"
      on={start.id}
      pick={(id) => {
        const one = list.find((other) => other.id === id);
        pick(one ?? { id: 'own', at: start.at, eve: eveOf(start.at) });
      }}
      list={[
        ...list.map(({ id, at }) => ({
          id,
          name: startName(id),
          rule: exactly(id === start.id ? start.at : at),
        })),
        { id: 'own' as const, name: startName('own'), rule: 'Any hour in the next two weeks.' },
      ]}
      note={start.id === 'own' && <Own start={start} pick={pick} now={now} />}
    />
  );
}
/** Any day and hour. The browser asks for them in its own way: a wheel on a phone, a field to type into on a computer. */
function Own({ start, pick, now }: Pick<Asked, 'start' | 'pick' | 'now'>) {
  const id = useId(),
    time = useRef<HTMLInputElement>(null),
    { at, eve = eveOf(at) } = start,
    days = daysFor(clockOf(at), now),
    all = days.includes(at) ? days : [at, ...days];
  useEffect(() => time.current?.focus({ preventScroll: true }), []);
  return (
    <div className="co-own">
      <label htmlFor={`${id}time`}>
        Hour
        <input
          ref={time}
          id={`${id}time`}
          type="time"
          defaultValue={clockOf(at)}
          onChange={(e) => e.target.value && pick(startAt(e.target.value, eve, serverNow()))}
        />
      </label>
      <label htmlFor={`${id}day`}>
        Day
        <select
          id={`${id}day`}
          value={at}
          onChange={(e) => {
            const chosen = Number(e.target.value);
            pick({ id: 'own', at: chosen, eve: eveOf(chosen) });
          }}
        >
          {all.map((one) => (
            <option key={one} value={one}>
              {cupWhen(one, now).day}
            </option>
          ))}
        </select>
      </label>
      <p role="status">
        {exactly(at)}. {at > now ? `That is in ${left(at - now)}.` : 'That is over.'}
      </p>
    </div>
  );
}

/** One question, and its answers as words to press, each with what it means. */
function Ask<T extends string | number>({
  what,
  on,
  pick,
  list,
  note,
  className,
}: {
  what: string;
  on: T;
  pick: (id: T) => void;
  list: (Choice & { id: T; art?: ReactNode })[];
  note?: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx('co-ask', className)}>
      <h3 id={id}>{what}</h3>
      <div role="radiogroup" aria-labelledby={id} className="co-list">
        {list.map((one) => (
          <label key={one.id} className={cx(one.id === on && 'on')}>
            <input type="radio" name={id} checked={one.id === on} onChange={() => pick(one.id)} />
            {one.art}
            <span className="co-one">
              <b>{one.name}</b> <span>{one.rule}</span>
            </span>
          </label>
        ))}
      </div>
      {note && <div className="co-note">{note}</div>}
    </div>
  );
}
