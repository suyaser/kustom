import { ORIGINAL_GROUP_SLUG } from '../groups/pageGroup';

/**
 * The original group's site is one page (`app/fight/route.ts`), its places behind the `#`. These are those
 * places, and which older address of the group each of them has taken over.
 *
 * One table for everybody who needs it: the pages that send a visitor on, the bar on the pages that are
 * still pages of their own, and the clicks on them. Client-safe: no session, no database.
 */
const HOME = `/g/${ORIGINAL_GROUP_SLUG}`;

export const PLACES = {
  tonight: `${HOME}#tonight`,
  picks: `${HOME}#picks`,
  fighters: `${HOME}#fighters`,
  nights: `${HOME}#nights`,
  belt: `${HOME}#belt`,
  you: `${HOME}#you`,
} as const;

export type PlaceKey = keyof typeof PLACES;

/** The bar's six places, in the order the front page has them. */
export const PLACE_LABELS: readonly (readonly [PlaceKey, string])[] = [
  ['tonight', 'Tonight'],
  ['picks', 'Picks'],
  ['fighters', 'Fighters'],
  ['nights', 'Nights'],
  ['belt', 'The belt'],
  ['you', 'You'],
];

/**
 * Kustom's own pages, as the group's bar and foot surround them (`app/(group)/g/[slug]/how` and its
 * neighbours): the same pages, with the group's look.
 */
export const KUSTOM_PAGES = {
  '/how': `${HOME}/how`,
  '/download': `${HOME}/download`,
  '/about': `${HOME}/about`,
} as const;

export const fighterPlace = (puuid: string): string => `${PLACES.fighters}/${encodeURIComponent(puuid)}`;

export const roundPlace = (gameId: string): string => `${HOME}#round/${encodeURIComponent(gameId)}`;

/** Two people side by side; without a full pair, the wall of fighters, where a pair is picked. */
export function tapePlace(a: string | null | undefined, b: string | null | undefined): string {
  if (a && b) return `${HOME}#tape/${encodeURIComponent(a)}/${encodeURIComponent(b)}`;
  const one = a || b;
  return one ? fighterPlace(one) : PLACES.fighters;
}

/** `?player=` on the old games list is one person's rounds: their own page. */
export const roundsPlace = (player: string | null | undefined): string =>
  player ? fighterPlace(player) : PLACES.nights;

/**
 * `?host=1` keeps an older page for the group's admins: a round's page has their Void and Restore, and the
 * AI texts have their Hide. Anybody else goes to the new place with or without it.
 */
export const HOST_PARAM = 'host';

/**
 * Where a click on one of the group's older addresses goes, or `null` when that address is a page of its own.
 * `from` is the page the click is on: in the admin area a round opens as the host's page.
 */
export function placeFor(url: URL, viewer: { isAdmin: boolean; from: string }): string | null {
  const { pathname, searchParams } = url;
  if (Object.hasOwn(KUSTOM_PAGES, pathname)) {
    return `${KUSTOM_PAGES[pathname as keyof typeof KUSTOM_PAGES]}${url.hash}`;
  }
  if (pathname === HOME) {
    const own = ['classic', 'lobby', 'notice', 'error'].some((key) => searchParams.has(key));
    return own ? null : `${HOME}${url.hash}`;
  }
  if (!pathname.startsWith(`${HOME}/`)) return null;
  if (viewer.isAdmin && searchParams.get(HOST_PARAM) === '1') return null;
  const [page, id, more] = pathname
    .slice(HOME.length + 1)
    .split('/')
    .map(decoded);
  if (more !== undefined) return null;
  switch (page) {
    case 'leaderboard':
      return id === undefined ? PLACES.fighters : null;
    case 'p':
      return id ? fighterPlace(id) : null;
    case 'games':
      if (!id) return roundsPlace(searchParams.get('player') ?? searchParams.get('p'));
      if (viewer.isAdmin && viewer.from.startsWith(`${HOME}/admin`)) {
        return `${HOME}/games/${encodeURIComponent(id)}?${HOST_PARAM}=1`;
      }
      return roundPlace(id);
    case 'stats':
      return id === '1v1' ? tapePlace(searchParams.get('a'), searchParams.get('b')) : null;
    case 'mode':
      return id === undefined && !viewer.isAdmin ? PLACES.picks : null;
    case 'you':
      return id === undefined ? PLACES.you : null;
    default:
      return null;
  }
}

/** Which of the six places a page of its own belongs to, for the bar. */
export function placeOf(pathname: string): PlaceKey | null {
  if (pathname === HOME) return 'tonight';
  const page = pathname.startsWith(`${HOME}/`) ? pathname.slice(HOME.length + 1).split('/')[0] : undefined;
  switch (page) {
    case 'mode':
      return 'picks';
    case 'leaderboard':
    case 'p':
      return 'fighters';
    case 'games':
      return 'nights';
    case 'you':
      return 'you';
    default:
      return null;
  }
}

/** A segment as it was before the address escaped it; one that cannot be read stays as it is. */
function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
