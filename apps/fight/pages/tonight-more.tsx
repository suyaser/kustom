// Under the stage. First one line about the picks, always inside the first screen. Then what a friend asks next, as bills on the wall
// in the order of the moment: the five fights or the five dominators, the last round, you, the belt, the small window.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { asset, cx, useBox } from '../ui/kit';
import { Bake } from '../ui/paint';
import { Face } from '../ui/face';
import { askWho, ThatIsYou } from '../ui/who';
import {
  board,
  day,
  demo,
  entries,
  entryIn,
  headToHead,
  holder,
  LANES,
  LATE,
  LIVE,
  nights,
  player,
  rounds,
  score,
  signed,
  type Round,
} from '../data/facts';
import { KNOWN, MINE } from '../data/me';
import { laneNow, own, results, usePool, type Own } from '../data/pool';
import { news } from '../data/lanes';
import { sound } from '../sound/sound';
import { canPin } from '../corner/open';
import { press, sayLanes, useLive } from '../live';
import { useKept } from '../ui/kept';
import {
  CERTAIN,
  CLASH,
  lanePair,
  ME,
  PICKED,
  PLAYING,
  RIVAL,
  seats,
  SITTING,
  useNight,
  type Phase,
  type Seat,
} from '../night';
import { scrap, type Tone } from './tonight-press';
import { WALL } from './tonight-tex';
import { Flyer, nameOf, word } from './tonight-kit';
import { postersOf, rankOf, titles } from '../data/doms';
import { DomMark, titleOf } from '../ui/dom';
import { FEARLESS, has, placeOf, went } from './lanes';
import { lapsOf, useLaps, type Star } from '../data/laps';
import { Fit } from './fighters-kit';
import { RULE } from './tonight-quiet';
import {
  against,
  beltDid,
  cap,
  fixed,
  isMe,
  LANED,
  laneIs,
  laneSay,
  listed,
  met,
  nameSay,
  stake,
} from './tonight-words';

/* ------------------------------------------------------------------ the picks */

/** What the one who is looking plays best and can still pick: the lane of tonight first, when it is known. */
function useMine() {
  const pool = usePool();
  return useMemo(() => {
    const { lane, sure } = laneNow(),
      by = new Map(pool.picks.map((p) => [p.champ.key, p])),
      good = (o: Own) => (o.won + 1) / (o.games + 2),
      left0 = own(MINE)
        .filter((o) => {
          const p = by.get(o.champ.key);
          return !!p && p.open && !p.barred;
        })
        .sort((a, b) => good(b) - good(a) || b.games - a.games),
      winners = left0.filter((o) => o.won > 0),
      all = winners.length ? winners : left0;
    const there = new Set(
        sure && lane && MINE
          ? entries(MINE)
              .filter((e) => e.lane === lane)
              .map((e) => e.champ.key)
          : [],
      ),
      here = all.filter((o) => there.has(o.champ.key)),
      left = sure && lane ? pool.left[lane] : 0;
    return {
      pool,
      lane: sure ? lane : null,
      left,
      head: `${winners.length ? 'Your best' : 'You played'}${pool.fearless ? (winners.length ? ' still open' : ', still open') : ''}`,
      inLane: here.length > 0,
      list: here.length ? here : all,
    };
  }, [pool]);
}
export function PickBar() {
  const { pool, list, lane, inLane, head: mine } = useMine(),
    n = pool.open.length,
    all = pool.picks.length;
  const head = !pool.known ? null : pool.rule || pool.fearless ? n : all,
    line = !pool.known
      ? 'The list of picks did not load.'
      : pool.rule
        ? `still open. This round: ${pool.rule}.`
        : pool.fearless && pool.gone.length
          ? 'champions still open'
          : 'champions, nothing is gone';
  const why =
    pool.known && pool.fearless && !pool.rule ? `Fearless ${lapsOf().now.no}. ${pool.words.short}` : null;
  return (
    <div className="tn-picks">
      <a className="tn-picks-n" href="#picks">
        {head !== null && <b>{head}</b>}
        <span>
          <i className="tn-wide">{line}</i>
          <i className="tn-small">
            {head === null ? 'No list' : pool.rule || pool.fearless ? 'still open' : 'all open'}
          </i>
          {why && <small>{why}</small>}
        </span>
      </a>
      {!KNOWN ? (
        <button type="button" className="tn-picks-who" onClick={(e) => askWho(e.currentTarget)}>
          <b className="tn-wide">Which ones do you play?</b>
          <i>Show mine</i>
        </button>
      ) : (
        list.length > 0 &&
        pool.known && (
          <a className="tn-picks-mine" href="#picks">
            <span className="tn-wide">
              {mine}
              {lane && inLane ? ` ${laneIs(lane)}` : ''}
            </span>
            <span className="tn-picks-list">
              {list.slice(0, 8).map((o) => (
                <i key={o.champ.key} title={`${o.champ.name}: ${results(o)}`}>
                  <Face champ={o.champ.key} size={44} label={`${o.champ.name}, ${results(o)}`} />
                  <b>{o.champ.name}</b>
                </i>
              ))}
            </span>
          </a>
        )
      )}
      <a className="tn-picks-go" href="#picks">
        <span className="tn-wide">See all picks</span>
        <span className="tn-small">All picks</span>
      </a>
    </div>
  );
}

/* ------------------------------------------------------------------ the host */

/** The host's own button, large, exactly when it can be pressed. Nobody else ever sees it. */
export function Host({
  kind,
  className,
  note,
}: {
  kind: 'roll' | 'reroll';
  className?: string;
  note?: string;
}) {
  const l = useLive(),
    p = l?.admin ? l[kind] : null,
    [busy, set] = useState(false),
    [said, say] = useState<string | null>(null);
  if (!p) return null;
  return (
    <div className={cx('tn-host', className)}>
      <button
        type="button"
        className="btn red"
        disabled={busy}
        onClick={() => {
          set(true);
          say(null);
          void press(p).then((x) => {
            say(x);
            set(false);
          });
        }}
      >
        {busy ? 'One moment' : kind === 'roll' ? 'Draw the teams' : 'Draw other teams'}
      </button>
      {said ? <p role="alert">{said}</p> : note && <p className="tn-note">{note}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ the bills */

function Card({
  head,
  tone = 'paper',
  seed,
  wide,
  children,
  className,
}: {
  head: string;
  tone?: Tone;
  seed: number;
  wide?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [ref, { w, h }] = useBox<HTMLElement>();
  return (
    <section ref={ref} className={cx('tn-card', wide && 'wide', tone === 'ink' && 'ink', className)}>
      {w > 0 && (
        <Bake
          className="tn-card-bg"
          w={w + 40}
          h={h + 40}
          on={[seed, tone]}
          style={{ left: -20, top: -20 }}
          draw={(g) => scrap(g, w + 40, h + 40, { seed, tone, m: 20, rough: 0.6, fibre: 5, lift: 9 })}
        />
      )}
      <h2>{head}</h2>
      {children}
    </section>
  );
}
const Go = ({ to, children }: { to: string; children: ReactNode }) => (
  <a className="tn-go" href={'#' + to}>
    {children}
  </a>
);
const tape = (a: string, b: string) => `#tape/${encodeURIComponent(a)}/${encodeURIComponent(b)}`;

/** A long name gets narrower letters, so that it stays one word on a phone. */
const long = (n: string, me = false) => (me || n.length < 9 ? null : n.length < 13 ? 'long' : 'longer');
/** "TopGap picked mid", as far as they have a role in the League lobby now. */
const picking = (ids: string[]): string => {
  const all = ids.flatMap((id) => {
    const k = LIVE?.seats?.find((s) => s.id === id)?.pick ?? null,
      l = k === null ? null : LANES[k]!;
    return l ? [`${id === MINE ? 'you' : nameOf(id)} picked ${l === 'ADC' ? l : l.toLowerCase()}`] : [];
  });
  return !all.length
    ? ''
    : all.length > 3
      ? 'The roles in the League lobby have changed.'
      : `${cap(listed(all))} in the League lobby.`;
};
/** Where the lanes come from, as long as one can still change them in the League lobby. */
const source = (): string => {
  const them = PLAYING ? 'you' : 'they';
  return LANED
    ? PICKED && SITTING
      ? 'Sides and lanes are from the League lobby. Change them there and they change here.'
      : ''
    : CLASH
      ? `${cap(listed([...CLASH.ids].sort((a) => (a === MINE ? -1 : 1)).map((id) => (id === MINE ? 'you' : nameOf(id)))))} picked ${CLASH.lane === 'ADC' ? CLASH.lane : CLASH.lane.toLowerCase()} in the League lobby. What has a question mark is our guess.`
      : PICKED
        ? 'Not everybody picked a role in the League lobby. What has a question mark is our guess.'
        : `The sides are how ${them} sit in the lobby. The lanes are our guess.`;
};
/** Somebody said a lane a moment ago, or picked another role in League: who it was, and what is different now. Gone after a few seconds. */
function useSaid(): { ids: string[]; text: string } | null {
  const [x, set] = useState(() => {
    const n = LIVE ? news(LIVE.lobby) : null;
    return n?.ids.length && Date.now() - n.at < 7000 ? n : null;
  });
  useEffect(() => {
    if (!x) return;
    const t = setTimeout(() => set(null), 7000);
    return () => clearTimeout(t);
  }, [x]);
  if (x?.league) {
    const text = picking(x.ids);
    return text ? { ids: x.ids, text } : null;
  }
  return (
    x && {
      ids: x.ids,
      text: `${x.by === MINE ? 'You' : x.by && seats.some((s) => s.id === x.by) ? nameOf(x.by) : 'Somebody'} put ${
        x.ids.length > 5
          ? 'all ten in their lanes'
          : listed(
              x.ids.map((id) => {
                const s = seats.find((y) => y.id === id),
                  who = id !== MINE ? nameOf(id) : x.by === MINE ? 'yourself' : 'you';
                return s ? `${who} ${laneIs(s.lane)}` : who;
              }),
            )
      }.`,
    }
  );
}
/** The five fights and how the two in each stood against each other so far. Every line opens the two side by side. As long as a lane is our
 *  guess the names are what one presses: two of one side, and they swap, on everybody's screen. */
function Fights() {
  const p = useNight().phase,
    [wrong, open] = useKept('lanes.wrong', false),
    [one, mark] = useKept<string | null>('lanes.one', null),
    said = useSaid(),
    can = !!LIVE?.seats && (p === 'ready' || p === 'on'),
    swap = can && (!LANED || wrong),
    first = seats.find((s) => s.id === one) ?? null;
  const press = (s: Seat, e: { currentTarget: Element }) => {
    if (!KNOWN) {
      askWho(e.currentTarget);
      return;
    }
    if (first && first.id !== s.id && first.side === s.side) {
      e.currentTarget.setAttribute('aria-pressed', 'true');
      sayLanes({ [first.id]: s.lane, [s.id]: first.lane });
      return;
    }
    mark(one === s.id ? null : s.id);
  };
  const who = (s: Seat) => {
    const me = isMe(s.id),
      c = cx(
        s.side === 'red' ? 're' : 'bl',
        long(s.name, me),
        said && said.ids.length < 6 && said.ids.includes(s.id) && 'new',
      );
    return swap ? (
      <button
        type="button"
        data-seat={s.id}
        aria-pressed={one === s.id}
        className={c}
        onClick={(e) => press(s, e)}
      >
        {me ? 'You' : nameSay(s)}
      </button>
    ) : (
      <b className={c}>{me ? 'You' : nameSay(s)}</b>
    );
  };
  return (
    <Card head="WHO AGAINST WHOM" seed={11} wide>
      {can && (p === 'ready' || !LANED) && source() && <p>{source()}</p>}
      {swap && (
        <p className="tn-fix" role="status">
          {first ? (
            <b>Press who {isMe(first.id) ? 'you swap' : `${first.name} swaps`} lanes with.</b>
          ) : KNOWN ? (
            <>
              <b>Press two names of one side and they swap.</b> Everybody sees it.
            </>
          ) : (
            <>
              <b>Do you know better?</b> Press your name first.
            </>
          )}
        </p>
      )}
      {!swap && <p>How often each of them won when they met in lane. New: the first time.</p>}
      {said && !first && (
        <p className="tn-said" role="status">
          {said.text}
        </p>
      )}
      <ul className={cx('tn-fights', swap && first && `of-${first.side}`)}>
        {LANES.map((l) => {
          const { blue, red } = lanePair(l);
          if (!blue || !red) return null;
          const h = headToHead(blue.id, red.id, demo.round.no).lane,
            belt = fixed(l) && (blue.id === holder.player || red.id === holder.player),
            you = isMe(blue.id) || isMe(red.id),
            row = (
              <>
                <small>
                  {laneSay(l)}
                  {belt && <em>for the belt</em>}
                </small>
                {who(blue)}
                <strong>{h.games ? `${h.won} : ${h.lost}` : 'new'}</strong>
                {who(red)}
              </>
            );
          return (
            <li key={l}>
              {swap ? (
                <div className={cx('row', you && 'you')}>{row}</div>
              ) : (
                <a href={tape(blue.name, red.name)} className={cx(you && 'you')}>
                  {row}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {swap && <p>The numbers: how often each of them won when they met in lane.</p>}
      {swap &&
        (LANED ? (
          <button
            type="button"
            className="tn-go"
            onClick={() => {
              open(false);
              mark(null);
            }}
          >
            Leave them as they are
          </button>
        ) : KNOWN ? (
          <button
            type="button"
            className="btn"
            data-right
            onClick={() => {
              sound.unlock();
              sayLanes(Object.fromEntries(seats.map((s) => [s.id, s.lane])));
            }}
          >
            They are right
          </button>
        ) : (
          <button type="button" className="btn" onClick={ask}>
            Press your name
          </button>
        ))}
      {can && !swap && KNOWN && (
        <button type="button" className="tn-go" onClick={() => open(true)}>
          A lane is wrong
        </button>
      )}
    </Card>
  );
}

/** The best of each lane: five small posters where there is room, five lines on a phone. Each leads to its lane. */
function Doms() {
  const five = useMemo(titles, []),
    men = useMemo(() => postersOf(five), [five]),
    [ref, { w }] = useBox<HTMLUListElement>(),
    row = w >= 560,
    fw = Math.floor((w - 4 * 18) / 5),
    fh = Math.round(fw * 1.42);
  return (
    <Card head="THE DOMINATORS" seed={23} wide className="tn-five">
      <p>The best of each lane of all time, with their points there. Press one and see how.</p>
      <ul ref={ref} className={cx(row && 'row')}>
        {w > 0 &&
          LANES.map((l, i) => {
            const t = five[i],
              e = men[i],
              you = !!t && isMe(t.player),
              k = t && rankOf(t.player, l);
            return (
              <li key={l}>
                <a
                  href={placeOf(l)}
                  aria-label={`${titleOf(l)}: ${t ? (you ? 'you' : t.name) : 'nobody yet'}${k ? `. ${went(k)}` : ''}`}
                >
                  {row ? (
                    <span
                      className="tn-five-p"
                      style={{ width: fw, height: fh, rotate: `${[-1.4, 0.9, -0.6, 1.3, -1][i]}deg` }}
                    >
                      {e && (
                        <Flyer
                          w={fw}
                          h={fh}
                          champ={e.champ.key}
                          name=" "
                          print="gold"
                          side="red"
                          seed={30 + i}
                          face={0.24}
                          at={[0.52, 0.36]}
                        />
                      )}
                      <span className={cx('tn-five-n', !e && 'free')}>
                        <Fit w={fw * 0.84} size={fh * 0.135} min={62} max={100}>
                          {t ? (you ? 'YOU' : t.name.toUpperCase()) : 'NOBODY YET'}
                        </Fit>
                      </span>
                      <DomMark size={Math.min(64, fw * 0.4)} lane={l} rim />
                    </span>
                  ) : (
                    <>
                      <DomMark size={46} lane={l} />
                      {e && <Face champ={e.champ.key} size={48} />}
                      <b className={cx('tn-five-w', !!t && !you && t.name.length > 13 && 'long')}>
                        {t ? (you ? 'You' : t.name) : 'Nobody yet'}
                      </b>
                    </>
                  )}
                  {k && (
                    <span className="tn-five-c">
                      <b>{has(k.score)}</b>
                      {row && `Won ${k.won} of ${k.fought}`}
                    </span>
                  )}
                </a>
              </li>
            );
          })}
      </ul>
    </Card>
  );
}

const colour = (s: 'blue' | 'red') => (s === 'red' ? 'Red' : 'Blue');
/** One finished round, in four lines. */
function Finished({ r, head, seed }: { r: Round; head: string; seed: number }) {
  const m = r.best,
    mine = MINE ? entryIn(MINE, r) : null;
  return (
    <Card head={head} seed={seed}>
      <p className="tn-big">
        {mine?.won ? `You won in the ${mine.side} corner` : `${colour(r.winner)} corner won`}, {r.minutes}{' '}
        minutes.
      </p>
      <p className="tn-man">
        <Face champ={m.champ.key} size={52} />
        <span>
          <b>
            {isMe(m.player) ? 'You were' : `${m.name} was`} {r.mvp ? 'the MVP' : 'the best of the winners'}
          </b>
          {m.champ.name}, {score(m)}
        </span>
      </p>
      {mine && mine.player !== m.player && (
        <p className="tn-man">
          <Face champ={mine.champ.key} size={52} />
          <span>
            <b>You</b>
            {mine.champ.name}, {score(mine)}
            {mine.change !== null ? `, rating ${signed(mine.change)}` : ''}
          </span>
        </p>
      )}
      <p>{beltDid(r)}</p>
      <Go
        to={`nights/${r.night}`}
      >{`All rounds of ${r.night === nights.length ? 'this evening' : day(r.date)}`}</Go>
    </Card>
  );
}
/** The last evening that was played, or this one so far. */
function Evening() {
  const t = nights[nights.length - 1];
  if (!t) return null;
  const best = t.star ? [t.star, ...t.tied] : [],
    n = t.rounds.length;
  return (
    <Card head={day(t.date, 'full').toUpperCase()} seed={13}>
      <p className="tn-big">
        {cap(word(n))} round{n === 1 ? '' : 's'}.
        {best.length
          ? ` ${listed(best.map((b) => (isMe(b.player) ? 'you' : b.name)))} gained most, ${signed(best[0]!.gained)} rating${best.length > 1 ? ' each' : ''}.`
          : ''}
      </p>
      <ul className="tn-rounds">
        {t.rounds.map((r) => (
          <li key={r.no}>
            <a href={`#nights/${t.no}`}>
              <small>Round {r.inNight}</small>
              <i className={r.winner} />
              <b>{colour(r.winner)} won</b>
              <span>
                {isMe(r.best.player) ? 'you were' : r.best.name} {r.mvp ? 'MVP' : 'best'}, {r.best.champ.name}{' '}
                {score(r.best)}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <Go to={`nights/${t.no}`}>The whole evening</Go>
    </Card>
  );
}
const ask = (e: { currentTarget: Element }) => askWho(e.currentTarget);
/** The fearless round they are in: how far it is and who leads. One that just got done shows its result as long as the new one is empty. */
function Lap() {
  const { done, now } = useLaps(),
    pool = usePool(),
    last = done[done.length - 1],
    n = pool.picks.length,
    who = (s: Star) => (isMe(s.player) ? 'You' : s.name),
    over = !now.rounds.length && last ? last : null,
    l = over ?? now,
    five = LANES.flatMap((x, i) => {
      const s = l.lanes[i];
      return s ? [{ x, s }] : [];
    });
  return (
    <Card head={over ? `FEARLESS ${over.no} IS DONE` : `FEARLESS ${now.no}`} seed={24} className="tn-lap">
      <p className="tn-big">
        {over
          ? `${many(over.rounds.length, 'round')}, ${over.gone.length} champions.`
          : `${now.gone.length} of ${n} champions played.`}
      </p>
      {l.mvp && (
        <p>
          {over ? 'The MVP of all of it' : 'The MVP so far'}: <b>{who(l.mvp)}</b>.
        </p>
      )}
      {five.length > 0 && (
        <>
          <p>The best of each lane in it:</p>
          <ul className="tn-lead">
            {five.map(({ x, s }) => (
              <li key={x} title={`${titleOf(x)}: ${who(s)}, ${went(s)}`}>
                <DomMark size={38} lane={x} label={x} />
                <Face champ={s.as.champ.key} size={36} />
                <b>{who(s)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      {!over && last?.mvp && (
        <p>
          The MVP of Fearless {last.no}: <b>{who(last.mvp)}</b>.
        </p>
      )}
      <Go to={FEARLESS.slice(1)}>All fearless rounds</Go>
    </Card>
  );
}
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** The one who is looking. Unknown: one press on a name, and the page talks to you. */
function You({ p }: { p: Phase }) {
  const n = useNight(),
    { list, pool, lane, left, inLane, head } = useMine();
  if (!KNOWN)
    return (
      <Card head="WHICH ONE ARE YOU?" tone="gold" seed={14}>
        <p>
          Press your name once. Then this page shows your opponent, your picks that are still open, and what
          the round did to your rating.
        </p>
        <p>No sign in needed.</p>
        <button type="button" className="btn" onClick={ask}>
          Press your name
        </button>
      </Card>
    );
  const me = player(MINE!),
    rows = board(),
    at = rows.findIndex((r) => r.player === me.id),
    up = at > 0 ? rows[at - 1]! : null,
    e = p === 'over' ? entryIn(me.id, demo.round) : null,
    passed = e ? demo.board.passed.map((x) => x.name) : [],
    b = me.belt;
  // after a round the line above has the rating already
  const told = !!e && e.change !== null,
    place =
      at < 0
        ? me.fought
          ? `${told ? '' : `Rating ${me.rating}. `}After ten rated rounds you get a place on the board, you have ${me.games ? word(me.games) : 'none'} so far.`
          : 'You have not played here yet. Your first round puts you on the list.'
        : told
          ? `Place ${at + 1} of ${rows.length} on the Board.`
          : `Rating ${me.rating}, place ${at + 1} of ${rows.length}.`;
  return (
    <Card head={me.name.toUpperCase()} tone="gold" seed={14}>
      {e ? (
        <p className="tn-big">
          {e.won ? 'You won' : 'You'}: {score(e)} as {e.champ.name}.
          {e.change !== null ? ` Rating ${signed(e.change)}, now ${e.after}.` : ' This round was not rated.'}
          {passed.length ? ` You passed ${listed(passed)}.` : ''}
        </p>
      ) : (p === 'teams' || p === 'ready') && PLAYING ? (
        <p className="tn-big">
          {CERTAIN
            ? `You stand against ${RIVAL.name} ${laneIs(ME.lane)}.`
            : ME.sure
              ? `You play ${laneIs(ME.lane)}, maybe against ${RIVAL.name}.`
              : `You sit on ${colour(ME.side)}. Our guess: ${laneIs(ME.lane)}, against ${RIVAL.name}.`}{' '}
          {met(ME.id, RIVAL.id)}
        </p>
      ) : p === 'door' && !n.here.includes(me.id) ? (
        <p className="tn-big">You are not in the lobby. Join it in the game and your poster hangs here.</p>
      ) : null}
      <p>
        {place}
        {up && !e
          ? ` Next above you: ${up.name}, ${up.rating === me.rating ? 'the same rating' : `rating ${up.rating}`}.`
          : ''}
      </p>
      {!e && (
        <p>
          {b.has
            ? LATE
              ? 'You had the belt before this round.'
              : 'You have the belt.'
            : b.times
              ? `You had the belt ${b.times === 1 ? 'once' : b.times === 2 ? 'twice' : `${word(b.times)} times`}.`
              : me.fought
                ? 'You never had the belt so far.'
                : ''}
        </p>
      )}
      {pool.known && list.length > 0 && !e && (
        <>
          <p className="tn-sub">
            {head}
            {lane && inLane ? ` ${laneIs(lane)}` : ''}
          </p>
          <ul className="tn-best">
            {list.slice(0, 4).map((o) => (
              <li key={o.champ.key}>
                <Face champ={o.champ.key} size={44} />
                <span>
                  <b>{o.champ.name}</b>
                  {results(o)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {lane && !e && left > 0 && (
        <p>
          {left} champions are open {laneIs(lane)}.
        </p>
      )}
      <Go to="you">Everything about you</Go>
      <ThatIsYou className="tn-that" />
    </Card>
  );
}
/** The belt: who has it, and the whole rule. */
function BeltBill({ p }: { p: Phase }) {
  const you = isMe(holder.player),
    live = p === 'teams' || p === 'ready' || p === 'on',
    rival = live ? against(holder.player) : null;
  return (
    <Card head="THE BELT" seed={15}>
      <p className="tn-big">
        {live
          ? stake()
          : LATE
            ? `${you ? 'You' : holder.name} had it before this round.`
            : you
              ? `You have it since ${day(holder.date)}.`
              : `${holder.name} has it since ${day(holder.date)}.`}
      </p>
      {!live && <p>{RULE}</p>}
      {rival && <p>{met(holder.player, rival.id)}</p>}
      <p className="tn-sub">Every round decides who has it</p>
      <ul className="tn-rule">
        <li>
          <b>The holder wins:</b> it stays.
        </li>
        <li>
          <b>The holder loses:</b> the opponent in the same lane has it.
        </li>
        <li>
          <b>The holder does not play:</b> the MVP of the round gets it.
        </li>
      </ul>
      <Go to="belt">Everybody who had it</Go>
    </Card>
  );
}
/** The small window, said in plain words. */
/** On a phone it opens as a page of its own (corner/open.tsx). */
const PHONE = matchMedia('(pointer: coarse) and (max-width: 900px)').matches;
const CornerBill = ({ onCorner }: { onCorner?: () => void }) => (
  <Card head="THE WINDOW" tone="ink" seed={16} className="last">
    <div className="tn-win">
      <p className="tn-big">
        {PHONE
          ? 'On a phone it fills the screen. Put it next to your keyboard.'
          : 'A small window that stays on top of your game.'}
      </p>
      <div>
        <p>
          It shows what is still open to pick, the teams and who you stand against. When you go down in the
          round, you throw tomatoes at whoever got you until you are back. It does not read your game and does
          not touch it.
        </p>
        {!PHONE && (
          <p>
            {canPin() && 'Press “Keep it on top of the game” in it, then you can close this website. '}The
            game hides the window? Set League to Borderless, in its video settings.
          </p>
        )}
      </div>
      <button type="button" className="btn gold" onClick={onCorner}>
        Open the window
      </button>
    </div>
  </Card>
);

/** What matters most in this moment hangs first. */
export function More({ onCorner }: { onCorner?: () => void }) {
  const n = useNight(),
    p = n.phase,
    last = p === 'over' ? null : (demo.earlier[demo.earlier.length - 1] ?? null),
    bg = useMemo(() => `url(${asset(WALL)})`, []),
    fights = <Fights key="f" />,
    doms = <Doms key="d" />,
    lap = <Lap key="r" />;
  const you = <You key="y" p={p} />,
    belt = <BeltBill key="b" p={p} />,
    corner = <CornerBill key="c" onCorner={onCorner} />,
    before = last ? <Finished key="l" r={last} head="THE LAST ROUND" seed={17} /> : <Evening key="e" />,
    blind = LIVE?.phase === 'on' && !LIVE.seats;
  const list: Partial<Record<Phase, ReactNode[]>> = {
    quiet: [doms, lap, you, <Evening key="e" />, belt, corner],
    door: last ? [before, you, belt, corner] : [you, belt, before, corner],
    teams: [fights, you, belt, corner],
    ready: [fights, you, belt, corner],
    on: blind ? [you, belt, before, corner] : [fights, belt, before, you, corner],
    over: [
      you,
      <Finished
        key="n"
        r={rounds.find((r) => r.no === demo.round.no) ?? demo.round}
        head={`ROUND ${demo.round.inNight}`}
        seed={18}
      />,
      lap,
      belt,
      corner,
    ],
    again: [you, belt, corner],
  };
  // the last bill takes what is left of its row, so that the wall never ends in a hole
  const used = list[p]!.reduce<number>((k, x) => k + (x === fights || x === doms ? 2 : 1), -1),
    rest = (c: number) => c - (used % c);
  return (
    <div
      className="tn-more"
      style={{ backgroundImage: bg, '--s2': rest(2), '--s3': rest(3), '--s4': rest(4) } as CSSProperties}
    >
      <h2 className="tn-hide">More about tonight</h2>
      {list[p]}
    </div>
  );
}
