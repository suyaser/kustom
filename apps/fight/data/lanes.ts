// What people said about who plays which lane. Before the round the League lobby tells it: the role everybody picked there (`LiveSeat.pick`).
// Nobody picked one, two want the same, or it is not what they will play? Then the ten say it themselves. One press, and all the open windows know.
// Nobody here reads champion select.
//
// Every saying has a number, one higher than any number seen so far. The highest wins, everywhere, in whatever order the messages come in.
// That way ten people can press at the same moment and all of them end up with the same card.
// Between a press and the League lobby the last word wins: a saying remembers what that person had picked when it was pressed. They pick
// another role later, and the saying is over, for good and in every window.

export interface Said {
  /** -1: the League lobby said something else after it. It stays here so that no other window brings it back */ lane: number /** higher is newer */;
  n: number /** who pressed: settles two of the same number */;
  by: string /** the role that person had picked in the League lobby at that moment */;
  was: number | null /** how far the server had counted by then (`LiveNow.v`) */;
  v: number | null;
}
export type Sayings = Record<string, Said>;
export type Picks = Record<string, number | null>;
/** What just changed, for the card: whose lane, who said it, and when it came in here. `league`: nobody here, they picked another role in the lobby. */
export interface News {
  ids: string[];
  by: string;
  at: number;
  league?: boolean;
}
interface Kept {
  lobby: string;
  said: Sayings /** how many rounds the list had when the first one spoke: one more, and it was said about a round that is over */;
  no: number;
  news?: News;
}

let count = 0;
const KEY = 'kustom.lanes',
  MOST = 20,
  box = globalThis as { __LANES?: Kept | null };
const newer = (a: Said, b: Said | undefined) =>
  !b || a.n > b.n || (a.n === b.n && (a.by > b.by || (a.by === b.by && a.lane < 0 && b.lane >= 0)));
const fair = (id: unknown, lane: unknown, n: unknown, by: unknown): boolean =>
  typeof id === 'string' &&
  id.length > 0 &&
  id.length < 90 &&
  Number.isInteger(lane) &&
  (lane as number) >= -1 &&
  (lane as number) < 5 &&
  Number.isInteger(n) &&
  (n as number) > 0 &&
  (n as number) < 1e6 &&
  typeof by === 'string' &&
  by.length < 90;
const pick = (x: unknown): number | null =>
    Number.isInteger(x) && (x as number) >= 0 && (x as number) < 5 ? (x as number) : null,
  counted = (x: unknown): number | null => (Number.isFinite(x) ? (x as number) : null);

function load(): Kept | null {
  if (box.__LANES !== undefined) return box.__LANES;
  let k: Kept | null = null;
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
    if (
      x &&
      typeof x.lobby === 'string' &&
      x.said &&
      Object.entries(x.said).every(([id, s]) => fair(id, s.lane, s.n, s.by))
    )
      k = {
        lobby: x.lobby,
        said: Object.fromEntries(
          Object.entries(x.said).map(([id, s]) => [
            id,
            { lane: s.lane, n: s.n, by: s.by, was: pick(s.was), v: counted(s.v) },
          ]),
        ),
        no: Number(x.no) || 0,
      };
  } catch {
    /* no storage, or not ours */
  }
  return (box.__LANES = k);
}
const save = (k: Kept | null) => {
  box.__LANES = k;
  try {
    if (k) localStorage.setItem(KEY, JSON.stringify({ lobby: k.lobby, said: k.said, no: k.no }));
    else localStorage.removeItem(KEY);
  } catch {
    /* as long as the page lasts */
  }
};
const kept = (lobby: string | null): Kept | null => {
  const k = load();
  return k && k.lobby === lobby ? k : null;
};

/** What was said in this lobby and is not over. */
export const sayings = (lobby: string | null): Sayings =>
  Object.fromEntries(Object.entries(kept(lobby)?.said ?? {}).filter(([, s]) => s.lane >= 0));
/** What of it counts next to these picks. The server has counted on since the press, and that person's pick is another one: the lobby spoke last. */
export function heard(lobby: string | null, v: number | null, picks: Picks): Sayings {
  const k = kept(lobby),
    out: Sayings = {},
    over: Sayings = {};
  if (!k) return out;
  for (const [id, s] of Object.entries(sayings(lobby))) {
    const known = s.v !== null && v !== null;
    if (!(id in picks) || picks[id] === s.was || (known && s.v! > v!)) out[id] = s;
    else if (known && v! > s.v!) over[id] = { ...s, lane: -1 };
  }
  if (Object.keys(over).length) save({ ...k, said: { ...k.said, ...over } });
  return out;
}
export const news = (lobby: string | null): News | null => kept(lobby)?.news ?? null;
/** The round is over: from here on the scoreboard says it, and the next round begins with nothing said. */
export function forget(): void {
  if (load()) save(null);
}
/** So many rounds are in the list by now. Whatever was said before the newest of them was about that one. */
export function upTo(rounds: number): void {
  count = rounds;
  const k = load();
  if (k && k.no < rounds) save(null);
}
const since = (lobby: string): number => kept(lobby)?.no ?? count;
/** Somebody here pressed. `picks`, `v`: what the League lobby and the server had said by then. */
export function say(
  lobby: string,
  lanes: Record<string, number>,
  by: string,
  picks: Picks,
  v: number | null,
): void {
  const said = { ...kept(lobby)?.said },
    n = 1 + Math.max(0, ...Object.values(said).map((s) => s.n));
  for (const [id, lane] of Object.entries(lanes)) said[id] = { lane, n, by, was: picks[id] ?? null, v };
  save({ lobby, said, no: since(lobby), news: { ids: Object.keys(lanes), by, at: Date.now() } });
}
/** These people have just picked another role in the League lobby. */
export const picked = (lobby: string, ids: string[]): void =>
  save({
    lobby,
    said: { ...kept(lobby)?.said },
    no: since(lobby),
    news: { ids, by: '', at: Date.now(), league: true },
  });
/** For the other windows. */
export const pack = (lobby: string): [string, number, number, string, number | null, number | null][] =>
  Object.entries(kept(lobby)?.said ?? {}).map(([id, s]) => [id, s.lane, s.n, s.by, s.was, s.v]);
/** Another window said something. `changed`: something here is different now. `more`: we know something they do not. */
export function merge(lobby: string, list: unknown): { changed: boolean; more: boolean } {
  if (!Array.isArray(list) || list.length > MOST) return { changed: false, more: false };
  const said = { ...kept(lobby)?.said },
    ids: string[] = [],
    theirs = new Map<string, number>(),
    worth = (s: Said) => s.n + (s.lane < 0 ? 0.5 : 0);
  let by = '',
    changed = false;
  for (const x of list) {
    if (!Array.isArray(x) || !fair(x[0], x[1], x[2], x[3])) continue;
    const [id, lane, n, who] = x as [string, number, number, string],
      s: Said = { lane, n, by: who, was: pick(x[4]), v: counted(x[5]) },
      had = said[id];
    theirs.set(id, worth(s));
    if (!newer(s, had)) continue;
    said[id] = s;
    changed = true;
    if (lane < 0) continue;
    if (had?.lane !== lane) ids.push(id);
    by = who;
  }
  const more = Object.entries(said).some(([id, s]) => (theirs.get(id) ?? 0) < worth(s)),
    last = kept(lobby)?.news;
  if (changed) save({ lobby, said, no: since(lobby), news: ids.length ? { ids, by, at: Date.now() } : last });
  return { changed, more };
}
