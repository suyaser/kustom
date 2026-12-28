/**
 * No champion and no player ever leaves a hole.
 *
 * Every champion of the site has its own painting (`art/meta.json`). Three cases have none: somebody who never played here, a champion
 * Riot added after the last build, and one Riot added this morning that nobody has a picture of. All three stand there as the
 * mystery figure (`art/cut/New.webp`). For a new champion Riot's own painting takes its place a moment later, by itself, so nobody
 * has to build anything on the day a champion comes out.
 *
 *   NEW                 the champion of somebody who has not played yet
 *   standIns(list)      `data/facts.ts` calls it with every champion there is, before anything is drawn
 *   fetchLate(list)     asks Riot once, only when something is missing; true: the page in front of you needs them, draw again
 *   lateFile(path)      `asset` asks here first: the address of 'art/cut/<Key>.webp' for such a champion, else null
 */
import raw from '../art/meta.json';

export const NEW = { key: 'New', name: 'New here' };
interface Late {
  id: string | null;
  url: string | null;
  square: string | null;
}
/** Survives a new start of the page in place. */
const held = globalThis as {
    __LATE?: Record<string, Late>;
    __PICS?: { store: Map<string, unknown>; done: Map<string, unknown> };
  },
  late = (held.__LATE ??= {});
/** What Riot answered the last time, kept in this browser: the next visit draws such a champion right away. */
const KEPT = 'kustom-late',
  RIOT = 'https://ddragon.leagueoflegends.com';
const kept = (() => {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Record<string, Late>;
    return new Map(
      Object.entries(k).filter(
        ([, l]) => l && typeof l.id === 'string' && typeof l.url === 'string' && l.url.startsWith(RIOT + '/'),
      ),
    );
  } catch {
    return new Map<string, Late>();
  }
})();
/** The champions without a painting that the page in front of you really shows. */
const shown = new Set<string>();
type Cut = {
  w: number;
  h: number;
  face: [number, number, number];
  facing: 'left' | 'right' | 'front';
  hue: string;
  src: string;
  cut: string;
};
const meta = raw as unknown as Record<string, Cut>;
/** The mystery figure, and Riot's own splash (1280 x 720, the champion in the middle), which fills its corner to the edges. */
const FIGURE: Cut = {
    w: 1600,
    h: 1225,
    face: [819, 200, 123],
    facing: 'front',
    hue: '#8c8378',
    src: 'new',
    cut: 'b',
  },
  RIOTS: Cut = {
    w: 1280,
    h: 720,
    face: [640, 214, 88],
    facing: 'front',
    hue: '#c9b27a',
    src: 'riot',
    cut: 'lrtb',
  };
meta[NEW.key] ??= FIGURE;
/** It has a painting of its own: ours, or Riot's by now. */
export const painted = (key: string) => key in meta && meta[key]!.src !== 'new';

export function standIns(list: readonly { key: string }[]) {
  for (const { key } of list)
    if (!(key in meta) || meta[key]!.src === 'new') {
      if (key === NEW.key) continue;
      meta[key] = (late[key] ??= kept.get(key) ?? { id: null, url: null, square: null }).url ? RIOTS : FIGURE;
    }
}
export function lateFile(path: string): string | null {
  const m = /^art\/(?:cut|full)\/([^/.]+)(\.s)?\.webp$/.exec(path),
    l = m ? late[m[1]!] : undefined;
  if (l) shown.add(m![1]!);
  return !l ? null : (l.url ?? `art/cut/${NEW.key}${m![2] ?? ''}.webp`);
}

const plain = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const json = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
};
let asked: Promise<{ v: string; ids: Map<string, string> }> | null = null;
/** Riot's own list: how they write a champion we only know by name, and the number of the newest pictures. */
const riot = () =>
  (asked ??= (async () => {
    const [v] = await json<string[]>(`${RIOT}/api/versions.json`),
      { data } = await json<{ data: Record<string, { id: string; name: string }> }>(
        `${RIOT}/cdn/${v}/data/en_US/champion.json`,
      ),
      ids = new Map<string, string>();
    for (const c of Object.values(data)) {
      ids.set(plain(c.id), c.id);
      ids.set(plain(c.name), c.id);
    }
    return { v: v!, ids };
  })().catch((e) => {
    asked = null;
    throw e;
  }));
const there = (url: string) =>
  new Promise<boolean>((ok) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => ok(i.naturalWidth > 0);
    i.onerror = () => ok(false);
    i.src = url;
  });
/** The square everybody knows from picking, for a champion we have no face of. `null`: Riot does not have it either. */
export async function lateSquare(champ: { key: string; name: string }): Promise<string | null> {
  const { v, ids } = await riot(),
    id = ids.get(plain(champ.name)) ?? ids.get(plain(champ.key));
  return id ? `${RIOT}/cdn/${v}/img/champion/${id}.png` : null;
}
export async function fetchLate(list: readonly { key: string; name: string }[]): Promise<boolean> {
  const miss = list.filter((c) => late[c.key] && !late[c.key]!.url);
  if (!miss.length) return false;
  const { ids } = await riot();
  let any = false;
  await Promise.all(
    miss.map(async (c) => {
      const id = ids.get(plain(c.name)) ?? ids.get(plain(c.key));
      if (!id) return;
      const url = `${RIOT}/cdn/img/champion/centered/${id}_0.jpg`;
      if (!(await there(url))) return;
      late[c.key] = { id, url, square: null };
      meta[c.key] = RIOTS;
      if (shown.has(c.key)) any = true;
      for (const m of [held.__PICS?.store, held.__PICS?.done])
        for (const p of [...(m?.keys() ?? [])]) if (lateFile(p) === url) m!.delete(p);
    }),
  );
  try {
    localStorage.setItem(
      KEPT,
      JSON.stringify(Object.fromEntries(Object.entries(late).filter(([, l]) => l.url))),
    );
  } catch {
    /* no storage: asked again next time */
  }
  return any;
}
