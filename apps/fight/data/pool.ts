/**
 * The picks: which champions are still open, which are gone, who took them, and what somebody played here before.
 *
 * On Fearless a champion somebody picked is gone for everybody, on the next evening too, until a host starts the list over. The site's own
 * list (`lib/fearless`) hears of that only when the host presses it there, and in December 2026 nobody did: it still counted from 4 October
 * while the group had begun a new list on the 24th. So there are two lists, and `count()` switches:
 *
 *   'played'  the list they really play by, read out of the rounds (`played` below). It is the site's own list as soon as a host presses it there.
 *   'site'    the site's own list, since a host opened every champion again.
 *
 * Who took a champion, how they did and your own rounds with it are worked out from the rounds too, so all of it follows the evening by itself.
 *
 *   usePool()                 everything about right now, and it follows the evening
 *   own('TopGap')             what they played here, most rounds first, with the result
 *   laneNow()                 the lane you stand in tonight, else the one you play most, else null
 *   narrow(picks, ...)        lane and search together
 *   spin(picks, who)          one that is open, by chance, and more likely one you know
 */
import { useMemo, useSyncExternalStore } from 'react';
import { useLive } from '../live';
import {
  champs,
  champ,
  day,
  entries,
  LANES,
  LIVE,
  mainLane,
  nightDate,
  player,
  rounds,
  type Champ,
  type Entry,
  type Lane,
  type LiveNow,
  type Round,
  type Side,
} from './facts';

/** A champion of the list. */
export interface Pick {
  champ: Champ;
  /** The usual lane first, then every other one it was really played in here, twice or more. Empty: nobody knows. */
  lanes: Lane[];
  open: boolean;
  /** Not open. `round` is `null` when the site does not have that round (ARAM, or older than the list). */
  gone: { round: Round | null; by: Entry[] /** the last round of tonight took it */; fresh: boolean } | null;
  /** A rule of this round leaves it out ("Mages only"), or allows it for one corner only. */
  barred: boolean;
  only: Side | null;
}
export interface Pool {
  /** False: the group plays Normal now, nothing is banned and everything is open. */
  fearless: boolean;
  /** False: the list could not be read. Say so, do not show an old one as the truth. */
  known: boolean;
  picks: Pick[];
  open: Pick[];
  gone: Pick[];
  /** Per lane: how many are still open whose usual lane it is. */ left: Record<Lane, number>;
  /** How many rounds took something since the list began. */ rounds: number;
  /** The same words on every page: "since 24 December" or "tonight", the whole rule, the rule in one short line, and "began on 24 December, two rounds ago". */ words: {
    when: string;
    rule: string;
    short: string;
    began: string | null;
  };
  /** The other way of counting: how many are gone there, and since when. `null`: it says the same, so there is nothing to switch. */ other: {
    gone: number;
    when: string /** for `count` */;
    to: Count;
  } | null;
  /** The ten of the last round, when that was tonight. */ fresh: Pick[];
  /** The round of tonight that began this list by itself, because it brought back champions that were gone. */ anew: Round | null;
  /** One round with a rule: "Mages only", "Region wars: Noxus against Demacia". */ rule: string | null;
}
/** One person and one champion, from the rounds they played here. */
export interface Own {
  champ: Champ;
  games: number;
  won: number;
  lost: number;
  last: Entry;
  best: Entry | null;
}

const worth = (e: Entry) => e.k + e.a - e.d;
const by = new Map<string, Own[]>();
/** Everything somebody played here, most rounds first; the same count: more wins first. Empty for somebody new. */
export function own(who: string | null | undefined): Own[] {
  if (!who) return [];
  let id: string;
  try {
    id = player(who).id;
  } catch {
    return [];
  }
  const hit = by.get(id);
  if (hit) return hit;
  const m = new Map<string, Own>();
  for (const e of entries(id)) {
    const o = m.get(e.champ.key) ?? { champ: e.champ, games: 0, won: 0, lost: 0, last: e, best: null };
    o.games += 1;
    if (e.won) {
      o.won += 1;
      if (!o.best || worth(e) > worth(o.best)) o.best = e;
    } else o.lost += 1;
    o.last = e;
    m.set(e.champ.key, o);
  }
  const out = [...m.values()].sort(
    (a, b) => b.games - a.games || b.won - a.won || b.last.round - a.last.round,
  );
  by.set(id, out);
  return out;
}
/** "9 won, 4 lost" */
export const results = (o: Own) => `${o.won} won, ${o.lost} lost`;

// where a champion was really played here: the list grows with the rounds, nobody keeps it by hand
const seenIn = new Map<string, number[]>();
for (const r of rounds)
  for (const e of r.all)
    if (e.lane) {
      const l = seenIn.get(e.champ.key) ?? [0, 0, 0, 0, 0];
      l[LANES.indexOf(e.lane)]! += 1;
      seenIn.set(e.champ.key, l);
    }
const lanesBy = new Map<string, Lane[]>();
export function lanesOf(key: string): Lane[] {
  const hit = lanesBy.get(key);
  if (hit) return hit;
  const main = mainLane.get(key) ?? null,
    n = seenIn.get(key) ?? [0, 0, 0, 0, 0];
  const more = LANES.map((l, i) => [l, n[i]!] as const)
      .filter(([l, c]) => c >= 2 && l !== main)
      .sort((a, b) => b[1] - a[1])
      .map(([l]) => l),
    out = main ? [main, ...more] : more.length ? more : LANES.filter((_, i) => n[i]);
  lanesBy.set(key, out);
  return out;
}

const roundBy = new Map(rounds.map((r) => [r.id, r]));
function named(key: string): Champ {
  try {
    return champ(key);
  } catch {
    return { key, name: key };
  }
}
/** Which of the two lists: the one they play by, or what somebody chose in this browser. */
export type Count = 'played' | 'site';
const COUNT = 'kustom-count',
  chosen = globalThis as { __COUNT?: Count },
  told = new Set<() => void>();
const choice = (): Count => {
  try {
    return localStorage.getItem(COUNT) === 'site' ? 'site' : 'played';
  } catch {
    return chosen.__COUNT ?? 'played';
  }
};
export function count(by: Count): void {
  chosen.__COUNT = by;
  try {
    localStorage.setItem(COUNT, by);
  } catch {
    /* no storage: as long as the page lasts */
  }
  told.forEach((f) => f());
}
/** With so many picks that were gone already, a round did not go by the list any more: they have started a new one. One or two are a slip, or a host who said yes. */
export const NEW = 3;
/**
 * The list they really play by, and the round that took each champion. Only Fearless rounds count: the site's own list has every pick of such a round,
 * from that round or an earlier one, and a Normal round adds nothing there. When a host starts over on the site, its list is empty, so this one is too.
 */
function played(site: ReadonlyMap<string, string | null>): {
  list: Map<
    string,
    string | null
  > /** the round that began the list by itself: it brought back champions that were gone */;
  anew: Round | null;
} {
  const at = (key: string) => {
    const id = site.get(key);
    return id === undefined ? Infinity : (id && roundBy.get(id)?.no) || 0;
  };
  let list = new Map<string, string | null>(),
    anew: Round | null = null;
  for (const r of rounds)
    if (r.fearless && r.state !== 'voided' && r.all.every((e) => at(e.champ.key) <= r.no)) {
      if (r.all.filter((e) => list.has(e.champ.key)).length >= NEW) {
        list = new Map();
        anew = r;
      }
      for (const e of r.all) if (!list.has(e.champ.key)) list.set(e.champ.key, r.id);
    }
  return { list, anew };
}
/** The list, counted one way or the other. `null`: the replay, or a server that could not read it. */
export function poolOf(live: LiveNow | null, wish: Count = choice()): Pool {
  const p = live?.pool ?? null,
    fearless = p?.on ?? false,
    rule = p?.rule ?? null,
    date = nightDate(),
    site = new Map(fearless ? p!.gone : []),
    { list: run, anew } = played(site),
    mine = wish === 'played',
    gone = mine ? run : site;
  // when a list began: its first round, or the moment a host opened them all
  const reset = p?.since ? nightDate(Date.parse(p.since)) : null,
    first = Math.min(...[...run.values()].map((id) => (id && roundBy.get(id)?.no) || Infinity)),
    begun = rounds.find((r) => r.no === first)?.date ?? reset,
    from = mine ? begun : reset,
    since = (d: string | null) => (!d ? 'for now' : d === date ? 'tonight' : `since ${day(d)}`);
  const all = [...champs, ...[...gone.keys()].filter((k) => !champs.some((c) => c.key === k)).map(named)],
    last = rounds[rounds.length - 1] ?? null,
    just = last && (last.date === date || live?.phase === 'over') ? last : null;
  const only = rule?.only ?? null,
    both = Array.isArray(only) ? new Set(only) : null,
    blue = only && !Array.isArray(only) ? new Set(only.blue) : null,
    red = only && !Array.isArray(only) ? new Set(only.red) : null;
  const picks = all
    .map((c): Pick => {
      const id = gone.get(c.key),
        closed = gone.has(c.key),
        round = id ? (roundBy.get(id) ?? null) : null,
        inBlue = blue?.has(c.key) ?? true,
        inRed = red?.has(c.key) ?? true;
      return {
        champ: c,
        lanes: lanesOf(c.key),
        open: !closed,
        gone: closed
          ? {
              round,
              by: round ? round.all.filter((e) => e.champ.key === c.key) : [],
              fresh: !!round && round === just,
            }
          : null,
        barred: (!!both && !both.has(c.key)) || (!inBlue && !inRed),
        only: blue && red && inBlue !== inRed ? (inBlue ? 'blue' : 'red') : null,
      };
    })
    .sort((a, b) => a.champ.name.localeCompare(b.champ.name, 'en'));
  const open = picks.filter((x) => x.open && !x.barred),
    left = Object.fromEntries(LANES.map((l) => [l, open.filter((x) => x.lanes[0] === l).length])) as Record<
      Lane,
      number
    >,
    took = mine ? new Set(run.values()).size : (p?.rounds ?? 0);
  const words = {
    when: since(from),
    rule: `Fearless: a champion somebody picked is gone for everybody, on the next evening too, until a host starts the list over.`,
    began:
      took && from
        ? `began ${from === date ? 'tonight' : `on ${day(from)}`}, ${took === 1 ? 'one round' : `${took} rounds`} ago`
        : null,
    short: 'Picked once, gone until a host starts the list over.',
  };
  return {
    fearless,
    known: !live || p !== null,
    picks,
    open,
    gone: picks
      .filter((x) => !x.open)
      .sort(
        (a, b) =>
          (b.gone!.round?.no ?? 0) - (a.gone!.round?.no ?? 0) ||
          a.champ.name.localeCompare(b.champ.name, 'en'),
      ),
    left,
    rounds: took,
    words,
    other:
      !fearless || (run.size === site.size && (begun === reset || !run.size))
        ? null
        : mine
          ? { gone: site.size, when: since(reset), to: 'site' }
          : { gone: run.size, when: since(begun), to: 'played' },
    fresh: picks.filter((x) => x.gone?.fresh),
    anew: mine && anew?.date === date ? anew : null,
    rule: rule?.name ?? null,
  };
}
export function usePool(): Pool {
  const live = useLive() ?? LIVE,
    wish = useSyncExternalStore(
      (f) => {
        told.add(f);
        addEventListener('storage', f);
        return () => {
          told.delete(f);
          removeEventListener('storage', f);
        };
      },
      choice,
      (): Count => 'played',
    ),
    stamp = `${JSON.stringify(live?.pool ?? null)}${live?.phase}${wish}${nightDate()}`;
  return useMemo(() => poolOf(live, wish), [stamp]);
}

/** Was that round tonight? */
export const ofTonight = (r: Round) => r.date === nightDate();
/** The lane you stand in tonight. `sure`: the draw said it, or somebody here. Without it, it is a guess, or the lane you play most. */
export function laneNow(live: LiveNow | null = LIVE): { lane: Lane | null; sure: boolean } {
  const me = live?.me ?? null,
    s = me ? live!.seats?.find((x) => x.id === me) : null;
  if (s && s.lane !== null) return { lane: LANES[s.lane]!, sure: !!s.sure };
  try {
    return { lane: me ? player(me).lane : null, sure: false };
  } catch {
    return { lane: null, sure: false };
  }
}
const plain = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
/** What people really type for some of them. */
const ALSO: Record<string, string> = {
  MonkeyKing: 'monkeyking mk',
  Nunu: 'willump',
  AurelionSol: 'asol',
  DrMundo: 'mundo',
  JarvanIV: 'j4 jarvan4',
  LeeSin: 'lee',
  MasterYi: 'yi',
  MissFortune: 'mf',
  TahmKench: 'tk',
  TwistedFate: 'tf',
  XinZhao: 'xin',
  KogMaw: 'kog',
  Leblanc: 'lb',
  Blitzcrank: 'blitz',
  Heimerdinger: 'heimer donger',
  Mordekaiser: 'morde',
  Tryndamere: 'trynd',
  Volibear: 'voli',
  Cassiopeia: 'cass',
  Katarina: 'kata',
  Malphite: 'malph',
  Orianna: 'ori',
  Seraphine: 'sera',
  Caitlyn: 'cait',
  Tristana: 'trist',
  Nautilus: 'naut',
  Renata: 'glasc',
  Fiddlesticks: 'fiddle',
  Hecarim: 'heca',
  Vladimir: 'vlad',
  Nocturne: 'noc',
  Gangplank: 'gp',
  Alistar: 'ali',
  Pantheon: 'panth',
  Velkoz: 'vk',
  Khazix: 'k6 kha',
  Chogath: 'cho',
  Reksai: 'rek',
  KSante: 'ksante',
};
/** 0 begins with it, 1 a word of it does, 2 it is somewhere in it, -1 it is not there. */
function hit(c: Champ, q: string): number {
  const n = plain(c.name);
  if (n.startsWith(q)) return 0;
  if (
    c.name.split(/[^A-Za-z]+/).some((w) => plain(w).startsWith(q)) ||
    (ALSO[c.key] ?? '').split(' ').some((w) => w && w.startsWith(q))
  )
    return 1;
  return n.includes(q) || plain(c.key).includes(q) ? 2 : -1;
}
/** Lane and search together. Whoever types a name wants that name, whatever lane is chosen: then the lane does not count. */
export function narrow(picks: readonly Pick[], lane: Lane | null, text = ''): Pick[] {
  const q = plain(text);
  if (q)
    return picks
      .map((p) => [p, hit(p.champ, q)] as const)
      .filter(([, n]) => n >= 0)
      .sort((a, b) => a[1] - b[1])
      .map(([p]) => p);
  return lane ? picks.filter((p) => p.lanes.includes(lane)) : [...picks];
}
/** One that is open. Somebody's own champions come up three times as often. */
export function spin(
  picks: readonly Pick[],
  who: string | null = null,
  not: string | null = null,
): Pick | null {
  const list = picks.filter((p) => p.open && !p.barred && p.champ.key !== not);
  if (!list.length) return null;
  const mine = new Set(own(who).map((o) => o.champ.key)),
    w = (p: Pick) => (mine.has(p.champ.key) ? 3 : 1);
  let n = Math.random() * list.reduce((s, p) => s + w(p), 0);
  for (const p of list) if ((n -= w(p)) <= 0) return p;
  return list[list.length - 1]!;
}
