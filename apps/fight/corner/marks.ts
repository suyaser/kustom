// What sticks on whose poster. My own throws come back from the booth as marks. Friends' throws reach us as a number of
// hits (night.hits); in the demo a place is worked out for each, always the same one, so a poster never changes its past.
import { rnd } from '../ui/kit';
import { ME, PLAYING, type Night } from '../night';
import { LIVE } from '../data/facts';
import { pack, type Item, type Mark } from './booth';

/** Whose throws are mine: one of the ten, or somebody in the stands. Empty while nobody told us who is looking. */
export const MINE_ID: string = PLAYING ? ME.id : (LIVE?.me ?? '');

const known = new Map<string, { own: Mark[]; marks: Mark[]; hits: number }>();
const MOST = 34;
/** Everything on a poster right now, oldest first. n.marks holds plain lists of marks, as the booth and the other windows send them. */
export function marksOn(n: Night, id: string): Mark[] {
  const now = n.hits[id] ?? 0,
    own = n.marks[id] as Mark[] | undefined;
  let k = known.get(id);
  if (!k || (!own && (k.hits > now || k.own.length))) {
    k = { own: [], marks: [], hits: 0 };
    known.set(id, k);
  }
  if (Array.isArray(own) && own !== k.own) {
    const had = k.marks,
      more =
        had.length <= own.length && had.every((m, i) => own[i] === m)
          ? own.slice(had.length)
          : own.slice(k.own.length);
    k.marks = [...had, ...more];
    k.hits = Math.max(k.hits + more.length, now);
    k.own = own;
  }
  if (now > k.hits) {
    const r = rnd(id.charCodeAt(2) * 91 + k.hits * 17);
    for (let i = k.hits; i < now; i++) if (k.marks.length < MOST) k.marks.push(aim(r));
    k.hits = now;
  }
  return k.marks;
}
/** People aim at the face and miss it by a hand. */
function aim(r: () => number): Mark {
  const a = r() * 6.28,
    d = Math.sqrt(-2 * Math.log(1 - r() * 0.995)) * 0.15,
    what = r();
  return pack(
    (what < 0.72 ? 'tomato' : what < 0.88 ? 'egg' : 'shebsheb') as Item,
    clamp(0.5 + Math.cos(a) * d * 1.25),
    clamp(0.4 + Math.sin(a) * d * 1.15),
  );
}
const clamp = (v: number) => Math.min(0.97, Math.max(0.03, v));
