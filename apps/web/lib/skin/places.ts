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
  lanes: `${HOME}#lanes`,
  belt: `${HOME}#belt`,
  you: `${HOME}#you`,
} as const;

export type PlaceKey = keyof typeof PLACES;

/** The bar's places, in the order the front page has them. */
export const PLACE_LABELS: readonly (readonly [PlaceKey, string])[] = [
  ['tonight', 'Tonight'],
  ['picks', 'Picks'],
  ['fighters', 'Fighters'],
  ['nights', 'Nights'],
  ['lanes', 'Lanes'],
  ['belt', 'The belt'],
  ['you', 'You'],
];

/** The names that are shorter on a phone, where all seven share one row, as on the front page. */
export const PHONE_LABELS: Readonly<Partial<Record<PlaceKey, string>>> = { belt: 'Belt' };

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
 * An older page that stays the page itself instead of sending its visitor on (`moved.ts`):
 *
 * - `?host=1`, for the group's admins: a round's page has their Void and Restore, and the AI texts have
 *   their Hide. Anybody else goes to the new place with or without it.
 * - `?full=1`, for everybody: every number of a round or a player, the AI's lines, a member's own switch
 *   for them, and a round the front page does not know (an ARAM, a remake).
 * - `?classic=1`, for everybody: the older site as a whole. The front page sends its visitors there when it
 *   cannot run (`app/fight/route.ts`), so every link on such a page stays among the older ones.
 */
export const HOST_PARAM = 'host';
export const FULL_PARAM = 'full';
export const CLASSIC_PARAM = 'classic';

const KEEPERS = [HOST_PARAM, FULL_PARAM, CLASSIC_PARAM] as const;
export type Keeper = (typeof KEEPERS)[number];

/** A page's query, as far as it decides whether the page stays. */
export type KeptQuery = { [word in Keeper]?: string | string[] | undefined };

/** The word that keeps this page, if any. */
export const keeperOf = (query: KeptQuery): Keeper | undefined => KEEPERS.find((word) => query[word] === '1');

/** This page's address with the word that kept it, to come back to the same page after a press. */
export function asKept(path: string, query: KeptQuery): string {
  const word = keeperOf(query);
  return word === undefined ? path : `${path}${path.includes('?') ? '&' : '?'}${word}=1`;
}

/** The bar on the older pages of `?classic=1`. The lanes and the belt are the front page's own: they have no older page. */
export const CLASSIC_PLACES: Readonly<Partial<Record<PlaceKey, string>>> = {
  tonight: `${HOME}?${CLASSIC_PARAM}=1`,
  picks: `${HOME}/mode?${CLASSIC_PARAM}=1`,
  fighters: `${HOME}/leaderboard?${CLASSIC_PARAM}=1`,
  nights: `${HOME}/games?${CLASSIC_PARAM}=1`,
  you: `${HOME}/you?${CLASSIC_PARAM}=1`,
};

/**
 * Where a click on one of the group's older addresses goes, or `null` when that address is a page of its own.
 * `from` is the page the click is on: in the admin area a round opens as the host's page. `kept` is the word
 * that keeps that page: the same page in another window stays, and on `?classic=1` every page does.
 */
export function placeFor(
  url: URL,
  viewer: { isAdmin: boolean; from: string; kept?: Keeper | undefined },
): string | null {
  const { pathname, searchParams } = url;
  if (viewer.kept !== undefined && (viewer.kept === CLASSIC_PARAM || pathname === viewer.from)) {
    return staying(url, viewer.kept);
  }
  if (Object.hasOwn(KUSTOM_PAGES, pathname)) {
    return `${KUSTOM_PAGES[pathname as keyof typeof KUSTOM_PAGES]}${url.hash}`;
  }
  if (pathname === HOME) {
    const own = ['classic', 'lobby', 'notice', 'error'].some((key) => searchParams.has(key));
    return own ? null : `${HOME}${url.hash}`;
  }
  if (!pathname.startsWith(`${HOME}/`)) return null;
  if (viewer.isAdmin && searchParams.get(HOST_PARAM) === '1') return null;
  if (searchParams.get(FULL_PARAM) === '1' || searchParams.get(CLASSIC_PARAM) === '1') return null;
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

/** The same address with the word that keeps it, or `null` when it is not the group's or has the word already. */
function staying({ pathname, searchParams, hash }: URL, word: Keeper): string | null {
  const page = Object.hasOwn(KUSTOM_PAGES, pathname)
    ? KUSTOM_PAGES[pathname as keyof typeof KUSTOM_PAGES]
    : pathname;
  if (page !== HOME && !page.startsWith(`${HOME}/`)) return null;
  if (page === pathname && searchParams.get(word) === '1') return null;
  const query = new URLSearchParams(searchParams);
  query.set(word, '1');
  return `${page}?${query}${hash}`;
}

/** Which of the seven places a page of its own belongs to, for the bar. */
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
