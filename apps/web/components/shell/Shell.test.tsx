import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ORIGINAL_GROUP, type PageGroup } from '@/lib/groups/pageGroup';
import { Shell } from './Shell';
import type { ShellAccount } from './TopBar';

/**
 * The shell (M14.7, five tabs since M14.7b; the hall since M24, 05-design.md 16.5). Role and text
 * queries only (acceptance 6). The five places are one `Main` nav, the bar at the bottom at every width;
 * the top bar has the lockup, `Admin`, Day / Night and `Sign in`, and no tabs.
 */

const pathname = vi.hoisted(() => ({ current: '/g/customs' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

const GROUP_A: PageGroup = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'thursday-flex',
  name: 'Thursday Flex',
};

function draw(
  path: string,
  { group = ORIGINAL_GROUP, isAdmin = false, account = 'anonymous' as ShellAccount } = {},
) {
  pathname.current = path;
  return render(
    <Shell group={group} isAdmin={isAdmin} account={account}>
      <p>page body</p>
    </Shell>,
  );
}

const bar = () => screen.getByRole('navigation', { name: 'Main' });
const tabNames = () =>
  within(bar())
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('the shell', () => {
  it('starts with a skip link to <main>, and puts the Main nav before <main> (acceptance 2)', () => {
    draw('/g/customs');
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('Skip to content');
    expect(links[0]).toHaveAttribute('href', '#main');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(bar().compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(main).getByText('page body')).toBeInTheDocument();
  });

  it('draws no h1 of its own: the page has the one h1', () => {
    draw('/g/customs');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('has one Main nav, at every width: the five places are never drawn twice', () => {
    draw('/g/customs');
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1);
    // jsdom has no CSS, so the classes are the proof: fixed to the bottom, and the only thing that hides
    // it is typing on a touch screen. No breakpoint takes it away and none brings a second one.
    const classes = bar().className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(['fixed', 'inset-x-0', 'bottom-0']));
    expect(classes.filter((one) => one === 'hidden' || one.endsWith(':hidden'))).toEqual([
      'pointer-coarse:data-typing:hidden',
    ]);
  });

  it('shows Tonight, Board, Games, Stats and You, in that order, and no sixth', () => {
    draw('/g/customs');
    expect(tabNames()).toEqual(['Tonight', 'Board', 'Games', 'Stats', 'You']);
    expect(within(bar()).getByRole('link', { name: 'Tonight' })).toHaveAttribute('href', '/g/customs');
    expect(within(bar()).getByRole('link', { name: 'Stats' })).toHaveAttribute('href', '/g/customs/stats');
    expect(within(bar()).getByRole('link', { name: 'You' })).toHaveAttribute('href', '/g/customs/you');
    expect(screen.queryByRole('link', { name: 'More' })).not.toBeInTheDocument();
  });

  it('says each place in a word: no icon and no picture in the bar', () => {
    draw('/g/customs');
    expect(bar().querySelectorAll('svg, img')).toHaveLength(0);
    for (const link of within(bar()).getAllByRole('link')) expect(link.textContent).toMatch(/^[A-Z][a-z]+$/);
  });

  it('keeps the tabs out of the top bar: the lockup, and nothing that leads to a place', () => {
    draw('/g/customs');
    const banner = screen.getByRole('banner');
    expect(within(banner).queryByRole('navigation')).not.toBeInTheDocument();
    expect(
      within(banner)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/g/customs']);
    expect(banner).not.toContainElement(bar());
  });

  it.each([
    ['/g/customs', 'Tonight'],
    ['/leaderboard', 'Board'],
    ['/p/puuid-hana', 'Board'],
    ['/g/customs/games/abc', 'Games'],
    ['/games', 'Games'],
    ['/g/customs/you', 'You'],
    ['/stats', 'Stats'],
    ['/fun', 'Stats'],
    ['/1v1', 'Stats'],
    ['/mystery', 'Tonight'],
  ])('marks the section of %s as current: %s', (path, current) => {
    draw(path);
    const marked = within(bar())
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(marked.map((link) => link.textContent)).toEqual([current]);
    // Nothing else in the shell claims to be the page on screen.
    expect(screen.getAllByRole('link', { current: 'page' })).toHaveLength(1);
  });

  it('marks nothing current on a path no section owns', () => {
    draw('/g/customs/zzz');
    expect(screen.queryAllByRole('link', { current: 'page' })).toHaveLength(0);
  });

  it('names the group beside the wordmark, as one link home, printed as text', () => {
    draw('/g/thursday-flex', { group: { ...GROUP_A, name: '<b>Flex</b>' } });
    const lockup = screen.getByRole('link', { name: 'KUSTOM <b>Flex</b>' });
    expect(lockup).toHaveAttribute('href', '/g/thursday-flex');
    expect(screen.getByRole('banner')).toContainElement(lockup);
  });

  it('gives another group only the sections it has, and never leaves /g/<slug>/', () => {
    draw('/g/thursday-flex', { group: GROUP_A, isAdmin: true, account: 'signed-in' });
    expect(tabNames()).toEqual(['Tonight', 'Board', 'Games', 'Stats', 'You']);
    for (const link of screen.getAllByRole('link')) {
      const href = link.getAttribute('href') ?? '';
      const inside = href === '#main' || href === '/g/thursday-flex' || href.startsWith('/g/thursday-flex/');
      // The footer's Kustom-level pages (STRATEGY 2.5, M14.24) belong to no group, so they are no other group's.
      const kustom = ['/how', '/download', '/about'].includes(href);
      expect(inside || kustom || href.startsWith('https://'), href).toBe(true);
    }
  });

  it('shows Admin to an admin of the group only, and no Admin to a signed-out visitor', () => {
    const anonymous = draw('/g/customs');
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    anonymous.unmount();

    const member = draw('/g/customs', { account: 'signed-in' });
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    member.unmount();

    draw('/g/customs', { isAdmin: true, account: 'signed-in' });
    const admin = screen.getByRole('link', { name: 'Admin' });
    expect(admin).toHaveAttribute('href', '/g/customs/admin');
    // In the top bar, never a sixth tab.
    expect(screen.getByRole('banner')).toContainElement(admin);
    expect(tabNames()).toEqual(['Tonight', 'Board', 'Games', 'Stats', 'You']);
  });

  it('marks Admin as the page on screen under /admin, and no tab with it', () => {
    draw('/g/customs/admin/players', { isAdmin: true, account: 'signed-in' });
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar()).queryAllByRole('link', { current: 'page' })).toHaveLength(0);
  });

  it('offers Sign in as a real form to a signed-out visitor, back to this page, and no Sign in once signed in', () => {
    const anonymous = draw('/g/customs/leaderboard');
    const signIn = screen.getByRole('button', { name: 'Sign in' });
    const form = signIn.closest('form');
    expect(form).toHaveAttribute('action', '/auth/signin');
    expect(form).toHaveAttribute('method', 'post');
    expect(signIn).toHaveAttribute('type', 'submit');
    expect(form?.querySelector('input[name="next"]')).toHaveValue('/g/customs/leaderboard');
    expect(screen.getByRole('banner')).toContainElement(signIn);
    // You is a place of its own for everybody, signed in or not.
    expect(within(bar()).getByRole('link', { name: 'You' })).toHaveAttribute('href', '/g/customs/you');
    anonymous.unmount();

    draw('/g/customs', { account: 'signed-in' });
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(within(bar()).getByRole('link', { name: 'You' })).toHaveAttribute('href', '/g/customs/you');
  });

  it('has no theme switch in the bar: it lives on You', () => {
    draw('/g/customs');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('hides the bottom bar while a text field has focus, and brings it back after', () => {
    pathname.current = '/g/customs';
    render(
      <Shell group={ORIGINAL_GROUP} isAdmin={false} account="anonymous">
        <label>
          Search
          <input type="text" />
        </label>
        <input type="checkbox" aria-label="Tick" />
      </Shell>,
    );
    const field = screen.getByRole('textbox', { name: 'Search' });
    fireEvent.focusIn(field);
    expect(bar()).toHaveAttribute('data-typing');
    fireEvent.focusOut(field);
    expect(bar()).not.toHaveAttribute('data-typing');
    fireEvent.focusIn(screen.getByRole('checkbox', { name: 'Tick' }));
    expect(bar()).not.toHaveAttribute('data-typing');
  });

  it('is the hall for every tab: one outer box that holds the bar, the top bar, <main> and the footer', () => {
    draw('/g/customs');
    const hall = document.querySelector('.hall') as HTMLElement;
    expect(hall).not.toBeNull();
    for (const part of [bar(), screen.getByRole('banner'), screen.getByRole('main')]) {
      expect(hall).toContainElement(part);
    }
    expect(hall).toContainElement(screen.getByRole('contentinfo'));
    // The room behind the words is decoration: out of the accessibility tree, with nothing in it.
    const room = hall.querySelector('.hall-room');
    expect(room).toHaveAttribute('aria-hidden', 'true');
    expect(room?.textContent).toBe('');
  });
});
