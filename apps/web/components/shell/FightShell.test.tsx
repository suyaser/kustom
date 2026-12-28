import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { RIOT_NOTICE } from '@/lib/shellCopy';
import { FightShell } from './FightShell';
import { MovedPage } from './MovedPage';

let query = '';
vi.mock('next/navigation', () => ({
  usePathname: () => '/g/customs/mode',
  useSearchParams: () => new URLSearchParams(query),
}));

afterEach(() => {
  cleanup();
  query = '';
});

const shell = (props: { isAdmin?: boolean; account?: 'anonymous' | 'signed-in' } = {}) =>
  render(
    <FightShell
      group={ORIGINAL_GROUP}
      isAdmin={props.isAdmin ?? false}
      account={props.account ?? 'signed-in'}
    >
      <h1>The page</h1>
    </FightShell>,
  );

describe('the original group’s shell', () => {
  it('switches the look on, and keeps the order: skip link, bar, page, foot', () => {
    const { container } = shell();
    expect(container.querySelectorAll('[data-skin="fight"]')).toHaveLength(1);
    expect(container.querySelector('a')?.getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'The page' })).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toMatch(/isn't endorsed by Riot Games/);
  });

  it('leads to the seven places of the front page and marks the one this page belongs to', () => {
    shell();
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Tonight', '/g/customs#tonight'],
      ['Picks', '/g/customs#picks'],
      ['Fighters', '/g/customs#fighters'],
      ['Nights', '/g/customs#nights'],
      ['Lanes', '/g/customs#lanes'],
      // The long name and the one for a phone: the stylesheet shows one of them.
      ['The beltBelt', '/g/customs#belt'],
      ['You', '/g/customs#you'],
    ]);
    expect(links.filter((link) => link.getAttribute('aria-current') === 'page')).toEqual([links[1]]);
  });

  it('leads to the older pages on the older site, where the front page sends people when it cannot run', () => {
    query = 'classic=1';
    shell();
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Tonight', '/g/customs?classic=1'],
      ['Picks', '/g/customs/mode?classic=1'],
      ['Fighters', '/g/customs/leaderboard?classic=1'],
      ['Nights', '/g/customs/games?classic=1'],
      ['You', '/g/customs/you?classic=1'],
    ]);
  });

  it('has Riot’s notice in one line for a phone, and the whole of it in the page and behind a press', () => {
    shell();
    const foot = screen.getByRole('contentinfo');
    expect(foot.textContent).toContain(RIOT_NOTICE);
    const line = within(foot).getByRole('button', {
      name: "Kustom isn't endorsed by Riot Games. Full notice",
    });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(foot.querySelector('.skin-notice')?.hasAttribute('data-all')).toBe(false);
    fireEvent.click(line);
    expect(foot.querySelector('.skin-notice')?.hasAttribute('data-all')).toBe(true);
    expect(document.activeElement).toBe(foot.querySelector('.skin-notice'));
  });

  it('offers the host’s pages to a host only', () => {
    shell();
    expect(screen.queryByRole('link', { name: 'Host tools' })).toBeNull();
    cleanup();
    shell({ isAdmin: true });
    expect(screen.getByRole('link', { name: 'Host tools' }).getAttribute('href')).toBe('/g/customs/admin');
    expect(screen.getByRole('link', { name: 'Mode' }).getAttribute('href')).toBe('/g/customs/mode');
  });

  it('signs in from any page, back to that page', () => {
    shell({ account: 'anonymous' });
    const button = screen.getByRole('button', { name: 'Sign in' });
    const form = button.closest('form');
    expect(form?.getAttribute('action')).toBe('/auth/signin');
    expect(form?.getAttribute('method')).toBe('post');
    expect(form?.querySelector('input[name="next"]')?.getAttribute('value')).toBe('/g/customs/mode');
    cleanup();
    shell();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });
});

describe('a page that moved', () => {
  it('hops by script before anything is drawn, and has a plain link without one', () => {
    const html = renderToStaticMarkup(<MovedPage title="Weeeehaa" to="/g/customs#fighters/a</script>b" />);
    expect(html).toContain('<script>location.replace("/g/customs#fighters/a\\u003c/script>b")</script>');
    expect(html).toContain('<h1');
    expect(html).toContain('>Open it</a>');
  });
});
