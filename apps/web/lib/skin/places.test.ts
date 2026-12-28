import { describe, expect, it } from 'vitest';
import {
  asKept,
  CLASSIC_PLACES,
  type Keeper,
  PLACE_LABELS,
  PLACES,
  placeFor,
  placeOf,
  tapePlace,
} from './places';

const at = (path: string, viewer: { isAdmin?: boolean; from?: string; kept?: Keeper } = {}) =>
  placeFor(new URL(path, 'https://playkustom.com'), {
    isAdmin: viewer.isAdmin ?? false,
    from: viewer.from ?? '/g/customs/stats',
    kept: viewer.kept,
  });

const A = '1e8fc4a5-0f3b-5c1a-9d6c-0a1b2c3d4e5f';
const B = 'c2a053cf-0d5f-51ca-873d-d615178a29d9';

describe('the older addresses of the original group', () => {
  it.each([
    ['/g/customs', '/g/customs'],
    ['/g/customs/leaderboard', '/g/customs#fighters'],
    ['/g/customs/leaderboard?window=last-week&page=2', '/g/customs#fighters'],
    [`/g/customs/p/${A}`, `/g/customs#fighters/${A}`],
    [`/g/customs/p/${A}?window=all-time`, `/g/customs#fighters/${A}`],
    ['/g/customs/games', '/g/customs#nights'],
    ['/g/customs/games?window=all-time&mode=aram', '/g/customs#nights'],
    [`/g/customs/games?player=${A}`, `/g/customs#fighters/${A}`],
    [`/g/customs/games/${B}`, `/g/customs#round/${B}`],
    [`/g/customs/stats/1v1?a=${A}&b=${B}`, `/g/customs#tape/${A}/${B}`],
    [`/g/customs/stats/1v1?a=${A}`, `/g/customs#fighters/${A}`],
    ['/g/customs/stats/1v1', '/g/customs#fighters'],
    ['/g/customs/mode', '/g/customs#picks'],
    ['/g/customs/mode?lane=banned', '/g/customs#picks'],
    ['/g/customs/you', '/g/customs#you'],
    ['/g/customs/you?welcome=1', '/g/customs#you'],
    ['/how', '/g/customs/how'],
    ['/how#receipt', '/g/customs/how#receipt'],
    ['/download', '/g/customs/download'],
    ['/about', '/g/customs/about'],
  ])('%s opens %s', (from, to) => {
    expect(at(from)).toBe(to);
  });

  it.each([
    '/g/customs?classic=1',
    '/g/customs?lobby=7f3f3c53-7f0a-4c43-9b61-0d6f4d5c4f10',
    '/g/customs?error=nope',
    '/g/customs/stats',
    '/g/customs/stats/champions',
    '/g/customs/mystery',
    '/g/customs/admin',
    '/g/customs/admin/members',
    '/g/customs/mode/reset',
    '/g/customs/zzz',
    '/g/customs/how',
    '/',
    '/join/abc',
  ])('%s is a page of its own', (from) => {
    expect(at(from)).toBeNull();
  });

  it('never touches another group', () => {
    for (const path of ['', '/leaderboard', `/p/${A}`, '/games', `/games/${B}`, '/mode', '/you']) {
      expect(at(`/g/thursday-flex${path}`), path).toBeNull();
      expect(at(`/g/customs-two${path}`), path).toBeNull();
    }
  });

  it('keeps the mode page for a host, and opens a round as the host page from the admin area', () => {
    const host = { isAdmin: true };
    expect(at('/g/customs/mode', host)).toBeNull();
    expect(at(`/g/customs/games/${B}`, host)).toBe(`/g/customs#round/${B}`);
    expect(at(`/g/customs/games/${B}`, { isAdmin: true, from: '/g/customs/admin/games' })).toBe(
      `/g/customs/games/${B}?host=1`,
    );
    expect(at(`/g/customs/games/${B}?host=1`, host)).toBeNull();
    // Not a host: the same address is the round in the new place.
    expect(at(`/g/customs/games/${B}?host=1`, { from: '/g/customs/admin/games' })).toBe(
      `/g/customs#round/${B}`,
    );
  });

  it('leaves a page that was asked for whole, for everybody', () => {
    for (const word of ['full', 'classic']) {
      for (const page of [
        `/games/${B}`,
        `/p/${A}`,
        '/you',
        '/games',
        '/leaderboard',
        '/mode',
        '/stats/1v1',
      ]) {
        expect(at(`/g/customs${page}?${word}=1`), page).toBeNull();
      }
    }
  });

  it('stays on such a page in another window, and leaves it for everything else', () => {
    const on = { from: `/g/customs/p/${A}`, kept: 'full' } as const;
    expect(at(`/g/customs/p/${A}?window=this-week`, on)).toBe(`/g/customs/p/${A}?window=this-week&full=1`);
    expect(at(`/g/customs/p/${A}?full=1#games`, on)).toBeNull();
    expect(at(`/g/customs/p/${B}`, on)).toBe(`/g/customs#fighters/${B}`);
    expect(at(`/g/customs/games/${B}`, on)).toBe(`/g/customs#round/${B}`);
  });

  it('stays among the older pages when the front page sent the visitor there', () => {
    const on = { from: '/g/customs', kept: 'classic' } as const;
    expect(at('/g/customs', on)).toBe('/g/customs?classic=1');
    expect(at(`/g/customs/games/${B}`, on)).toBe(`/g/customs/games/${B}?classic=1`);
    expect(at('/g/customs/leaderboard?window=all-time', on)).toBe(
      '/g/customs/leaderboard?window=all-time&classic=1',
    );
    expect(at('/how#receipt', on)).toBe('/g/customs/how?classic=1#receipt');
    expect(at('/g/customs/games?classic=1', on)).toBeNull();
    expect(at('/g/thursday-flex/games', on)).toBeNull();
    expect(at('/', on)).toBeNull();
  });

  it('comes back to the same page after a press', () => {
    expect(asKept('/g/customs/games/x', { host: '1' })).toBe('/g/customs/games/x?host=1');
    expect(asKept('/g/customs/games/x', { full: '1', host: '0' })).toBe('/g/customs/games/x?full=1');
    expect(asKept('/g/customs/games/x', {})).toBe('/g/customs/games/x');
    expect(asKept('/g/customs/leaderboard?window=last-week', { classic: '1' })).toBe(
      '/g/customs/leaderboard?window=last-week&classic=1',
    );
  });

  it('escapes what comes out of an address, and survives one that cannot be read', () => {
    expect(at('/g/customs/p/a%2Fb%23c')).toBe('/g/customs#fighters/a%2Fb%23c');
    expect(at('/g/customs/p/%E0%A4%A')).toBe('/g/customs#fighters/%25E0%25A4%25A');
    expect(tapePlace('a/b', 'c d')).toBe('/g/customs#tape/a%2Fb/c%20d');
  });
});

describe('the bar', () => {
  it('has an older page for every place but the lanes and the belt', () => {
    expect(Object.keys(CLASSIC_PLACES)).toEqual(
      Object.keys(PLACES).filter((key) => key !== 'lanes' && key !== 'belt'),
    );
    for (const address of Object.values(CLASSIC_PLACES)) {
      expect(at(address, { kept: 'classic' })).toBeNull();
    }
  });

  it('has the seven places, each once, and knows which one a page belongs to', () => {
    expect(PLACE_LABELS.map(([key]) => key)).toEqual(Object.keys(PLACES));
    expect(PLACE_LABELS).toHaveLength(7);
    expect(placeOf('/g/customs')).toBe('tonight');
    expect(placeOf('/g/customs/mode')).toBe('picks');
    expect(placeOf(`/g/customs/games/${B}`)).toBe('nights');
    expect(placeOf('/g/customs/stats')).toBeNull();
    expect(placeOf('/g/customs/admin/games')).toBeNull();
    expect(placeOf('/g/thursday-flex/mode')).toBeNull();
  });
});
