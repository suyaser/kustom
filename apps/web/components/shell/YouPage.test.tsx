import { render, screen, within } from '@testing-library/react';
import type { Route } from 'next';
import { describe, expect, it } from 'vitest';
import { playerStage } from '@/lib/board/playerStage';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { workedPlayer } from '@/lib/testing/boardFixtures';
import { YouPage } from './YouPage';

/**
 * The You tab's body (M14.7b; the hall since M24): the monitor on the stage has the page's one h1, the
 * sheet has everything else. Role and text queries, scoped to the half they are about.
 */

const common = { group: ORIGINAL_GROUP, here: '/g/customs/you', daily: '/mystery' } as const;

/** Hana's monitor, as the route builds it: 4th, 19W 18L. */
const STAGE = playerStage({
  player: workedPlayer(),
  you: true,
  gameHref: (gameId) => `/g/customs/games/${gameId}` as Route,
  timeZone: 'Africa/Cairo',
});

/** The two halves of the page. */
function halves(container: HTMLElement): { monitor: HTMLElement; sheet: HTMLElement } {
  return {
    monitor: container.querySelector('.st-monitor') as HTMLElement,
    sheet: container.querySelector('[data-slot="sheet"]') as HTMLElement,
  };
}

const follows = (a: Node, b: Node) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('the You page', () => {
  it('signed out: an empty seat as the one h1, one line, the one real sign-in form; the pitch and the theme in the sheet', () => {
    const { container } = render(<YouPage kind="anonymous" {...common} />);
    const { monitor, sheet } = halves(container);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(monitor).getByRole('heading', { level: 1 })).toHaveTextContent('Your seat is empty.');
    expect(monitor).toHaveAttribute('data-empty');
    expect(
      within(monitor).getByText('Sign in for your games, your Rating, and who you win with.'),
    ).toBeInTheDocument();
    // One button, on the monitor, posting to the same place as ever and coming back here.
    const button = screen.getByRole('button', { name: 'Sign in with Discord' });
    expect(monitor).toContainElement(button);
    const form = button.closest('form');
    expect(form).toHaveAttribute('action', '/auth/signin');
    expect(form).toHaveAttribute('method', 'post');
    expect(within(form as HTMLElement).getByDisplayValue('/g/customs/you')).toHaveAttribute('name', 'next');

    // The whole pitch is still on the page, under the stage.
    expect(
      within(sheet).getByRole('heading', { level: 2, name: 'See it from where you stand.' }),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByText(
        "Sign in and this page becomes yours: every game you've played with Customs Night, your Rating, and your record with and against each friend.",
      ),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByText(
        'Nothing here is hidden. Every game and every number is already public; signing in just puts you at the centre of it.',
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByText('You in Customs Night')).toBeInTheDocument();
    // Signing in alone does not let you start a lobby (you have to be linked): no such promise.
    expect(document.body.textContent).not.toMatch(/start a lobby/i);
    expect(within(sheet).getByRole('heading', { name: 'This device' })).toBeInTheDocument();
    expect(within(sheet).getByRole('switch', { name: 'Theme' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Admin/ })).not.toBeInTheDocument();
  });

  it('linked admin: your place on the monitor; in the sheet Admin first, then the self lens, the public page link, Daily, and sign out', () => {
    const { container } = render(
      <YouPage
        kind="linked"
        {...common}
        admin="/admin"
        playerPage="/g/customs/p/puuid-hana"
        stage={STAGE}
        self={<p>the self lens</p>}
      />,
    );
    const { monitor, sheet } = halves(container);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(monitor).getByRole('heading', { level: 1 })).toHaveTextContent('You’re 4th.');
    expect(within(monitor).getByText(/^Hana\. All time, Rating \d+\. 19W 18L\.$/)).toBeInTheDocument();

    const links = within(sheet).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', '/admin');
    expect(links[0]).toHaveTextContent('You help run Customs Night.');
    expect(links[0]).toHaveTextContent('Open admin');
    expect(follows(links[0] as HTMLElement, within(sheet).getByText('the self lens'))).toBe(true);
    expect(within(sheet).getByRole('link', { name: 'See your public page' })).toHaveAttribute(
      'href',
      '/g/customs/p/puuid-hana',
    );
    expect(within(sheet).getByRole('link', { name: 'Daily' })).toHaveAttribute('href', '/mystery');
    expect(within(sheet).getByRole('heading', { name: 'Account' })).toBeInTheDocument();

    // The ways out are quiet links on the monitor too: the same form, the same page.
    expect(within(monitor).getByRole('link', { name: 'See your public page' })).toHaveAttribute(
      'href',
      '/g/customs/p/puuid-hana',
    );
    const signOuts = screen.getAllByRole('button', { name: 'Sign out' });
    expect(signOuts).toHaveLength(2);
    expect(monitor).toContainElement(signOuts[0] as HTMLElement);
    expect(sheet).toContainElement(signOuts[1] as HTMLElement);
    for (const button of signOuts) {
      const form = button.closest('form') as HTMLElement;
      expect(form).toHaveAttribute('action', '/auth/signout');
      expect(within(form).getByDisplayValue('/g/customs/you')).toHaveAttribute('name', 'next');
    }
  });

  it("the owner's row says they run the group", () => {
    const { container } = render(
      <YouPage kind="linked" {...common} admin="/admin" owner playerPage={null} stage={STAGE} self={null} />,
    );
    expect(within(halves(container).sheet).getAllByRole('link')[0]).toHaveTextContent(
      'You run Customs Night.',
    );
  });

  it('linked, the player page unreadable and not an admin: the tab word as the h1, no Admin row', () => {
    const { container } = render(
      <YouPage kind="linked" {...common} admin={null} playerPage={null} self={null} />,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(halves(container).monitor).getByRole('heading', { level: 1 })).toHaveTextContent('You');
    expect(screen.queryByRole('link', { name: /Admin/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /public page/ })).not.toBeInTheDocument();
    // Still a way out.
    expect(screen.getAllByRole('button', { name: 'Sign out' }).length).toBeGreaterThan(0);
  });

  it('signed in with no player row: says so as the h1, what to do next, and offers sign out', () => {
    const { container } = render(<YouPage kind="unlinked" {...common} />);
    const { monitor } = halves(container);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(monitor).getByRole('heading', { level: 1 })).toHaveTextContent(
      'Which League account is yours?',
    );
    expect(
      screen.getByText(/Next time you're in the group's lobby, open Tonight and tap That's me\.$/),
    ).toBeInTheDocument();
    expect(within(monitor).getByRole('button', { name: 'Sign out' }).closest('form')).toHaveAttribute(
      'action',
      '/auth/signout',
    );
    expect(screen.queryByRole('link', { name: /Open admin/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in with Discord' })).not.toBeInTheDocument();
  });

  it('N7: the account row says whose Discord it is, and is dropped without a name', () => {
    const { unmount } = render(<YouPage kind="unlinked" {...common} discordName="hana_" />);
    expect(screen.getByText('Signed in as hana_')).toBeInTheDocument();
    unmount();
    render(<YouPage kind="unlinked" {...common} />);
    expect(screen.queryByText(/Signed in/)).not.toBeInTheDocument();
  });

  it("M14.51: the group's creator before linking gets the Admin row first, as its owner", () => {
    const { container } = render(<YouPage kind="unlinked" {...common} admin="/g/customs/admin" />);
    const card = screen.getByRole('link', { name: /Open admin/ });
    expect(card).toHaveAttribute('href', '/g/customs/admin');
    expect(card).toHaveTextContent('You run Customs Night.');
    expect(within(halves(container).sheet).getAllByRole('link')[0]).toBe(card);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Which League account is yours?');
  });

  it("this device's switches sit right after Theme, for everybody, and start off", () => {
    for (const page of [
      <YouPage key="a" kind="anonymous" {...common} />,
      <YouPage key="u" kind="unlinked" {...common} />,
      <YouPage key="l" kind="linked" {...common} admin={null} playerPage={null} stage={STAGE} self={null} />,
    ]) {
      const { container, unmount } = render(page);
      const { sheet } = halves(container);
      const theme = within(sheet).getByRole('switch', { name: 'Theme' });
      const alerts = within(sheet).getByText('Alerts');
      const awake = within(sheet).getByText('Keep the screen on');
      expect(follows(theme, alerts)).toBe(true);
      expect(follows(alerts, awake)).toBe(true);
      // Straight after the Theme row: nothing else between the two rows.
      expect(theme.parentElement?.nextElementSibling).toContainElement(alerts);
      for (const flip of within(sheet).queryAllByRole('switch', { name: /Alerts|Keep the screen on/ })) {
        expect(flip).toHaveAttribute('aria-checked', 'false');
      }
      unmount();
    }
  });
});
