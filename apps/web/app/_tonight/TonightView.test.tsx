import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SIDE_LINE_AUTO } from '@/lib/discord/embeds';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { applyModeRow, resetModeStoreForTests } from '@/lib/mode/clientStore';
import { groupHref } from '@/lib/nav';
import {
  BAR_CAPTION,
  barSentence,
  HOW_SUMMARY,
  KICKOFF_TEAMS_CHANGED,
  kickoffOddsSentence,
  NO_ODDS,
  PRE_GAME_NO_SPLIT,
  PRE_GAME_TEAMS_CHANGED,
  resultOddsShort,
  TITLE_BALANCED,
  TITLE_FINISHED,
  TITLE_IN_GAME,
  TITLE_PRE_GAME,
} from '@/lib/receipt/copy';
import {
  lobbyView,
  seatedOnTheirSides,
  snapshot,
  workedMembers,
  workedResult,
  workedTeams,
} from '@/lib/testing/tonightFixtures';
import { visibleText } from '@/lib/testing/visibleText';
import {
  IN_GAME_SENTENCE,
  MISSED_INVITE_LEAD,
  NAMELESS_HINT,
  REROLL_LABEL,
  ROLE_CONTROL_HEADING,
  ROLL_HINT,
  ROLL_LABEL,
} from '@/lib/tonight/copy';
import {
  EMPTY_GROUP_ADMIN_TITLE,
  EMPTY_GROUP_MEMBER,
  FINISH_SETUP,
  LAST_GAME_BLUE,
  LAST_GAME_RED,
  LAST_GAME_TITLE,
  LEFT_CHAIRS,
  NAME_ROW_BLUE,
  NAME_ROW_RED,
  NEW_TAG,
  RIGHT_CHAIRS,
  showEarlierGames,
  TAPE_TITLE,
  TOP_TITLE,
  YOUR_SIDE_TAG,
} from '@/lib/tonight/screenCopy';
import { SIT_OUT_VIEWER_LEAD } from '@/lib/tonight/sitOut';
import {
  ADMIN_VIEWER,
  ANON_VIEWER,
  MEMBER_VIEWER,
  TONIGHT_STATES,
  type TonightStateKey,
  tonightStateFixture,
  VIEWER_PUUID,
} from './fixtures';
import { TonightView, type TonightViewProps } from './TonightView';
import { yourNightFirstLine } from './YourNight';

/** `That's me` navigates through the router (M19.3); the page itself never does in these tests. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

/**
 * The tonight page, one fixture per state (M14.9 acceptance 1 to 3; the hall since M24, 05-design.md
 * 16.2), asserted by role and text (acceptance 7). The fixtures are `./fixtures.ts`, the same objects
 * `/kit/tonight/<state>` renders for the screenshots.
 *
 * The first screen is the stage: the middle screen has the page's h1 (`lib/tonight/saying.ts`), its lines
 * and this viewer's one press; the two wings are the ten, five a side. Everything else is in the sheet.
 */

const NOW = Date.parse('2026-09-08T20:30:00.000Z');

function draw(key: TonightStateKey, overrides: Partial<TonightViewProps> = {}, realNames = false) {
  const { connection: _connection, ...fixture } = tonightStateFixture(key, { now: NOW, realNames });
  return render(<TonightView {...fixture} group={ORIGINAL_GROUP} {...overrides} />);
}

const h1 = () => screen.getByRole('heading', { level: 1 }).textContent;

/** The first screen: the hall's stage. */
const stage = () => document.querySelector('[data-slot="stage"]') as HTMLElement;
/** The middle screen: the one sentence, at most two lines under it, and this viewer's one press. */
const middle = () => stage().querySelector('[data-screen="C"]') as HTMLElement;
/** Everything else the page has, over the stage. */
const sheet = () => document.querySelector('[data-slot="sheet"]') as HTMLElement;
/** One wing, by what it is called when it is read out (`Blue side`, `Left chairs`). */
const wing = (name: string) => within(stage()).getByRole('list', { name });
const panels = (name: string) => within(wing(name)).getAllByRole('listitem');
/** The viewer's own panel: the one read out as `(you)`. */
const myPanel = () => within(stage()).getByText('(you)').closest('li') as HTMLElement;
/** True when `a` comes before `b` in the page. */
const comesBefore = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('every state leads with its sentence and its primary action', () => {
  it('empty group, a member: the one sentence, ten open chairs, no poster, no board', () => {
    draw('empty');
    expect(h1()).toBe('No lobby yet.');
    // Said once, on the middle screen (designer round 1).
    expect(within(middle()).getByText(EMPTY_GROUP_MEMBER)).toBeInTheDocument();
    expect(screen.getAllByText(EMPTY_GROUP_MEMBER)).toHaveLength(1);
    for (const chairs of [LEFT_CHAIRS, RIGHT_CHAIRS]) {
      expect(panels(chairs).map((panel) => panel.textContent)).toEqual(Array(5).fill('Open'));
    }
    expect(screen.queryByRole('heading', { name: LAST_GAME_TITLE })).toBeNull();
    expect(screen.queryByRole('heading', { name: TOP_TITLE })).toBeNull();
  });

  it('empty group, an admin: Get your group ready and Finish setup', () => {
    draw('empty-admin');
    expect(screen.getByRole('heading', { name: EMPTY_GROUP_ADMIN_TITLE })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: FINISH_SETUP })).toHaveAttribute(
      'href',
      groupHref(ORIGINAL_GROUP, { page: 'admin' }) ?? '',
    );
  });

  it('idle: the last game on the screens and as a poster, the top five and the Daily card; no lobby press (M22.11)', () => {
    draw('idle');
    expect(h1()).toBe('No lobby yet.');
    expect(within(middle()).getByText('Last game: Red won in 34 minutes.')).toBeInTheDocument();
    // Nobody is in a lobby: the wings are last game's two sides, and they say so.
    expect(panels(LAST_GAME_BLUE)).toHaveLength(5);
    expect(panels(LAST_GAME_RED)).toHaveLength(5);
    expect(within(stage()).queryByRole('list', { name: NAME_ROW_BLUE })).toBeNull();
    const last = screen.getByRole('region', { name: LAST_GAME_TITLE });
    expect(within(last).getByText(/Red won\./)).toBeInTheDocument();
    expect(within(last).getByRole('link', { name: 'See the game' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /lobby/i })).toBeNull();
    expect(screen.getByRole('heading', { name: TOP_TITLE })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Guess the Award/ })).toBeInTheDocument();
  });

  it('idle, signed out: no lobby press and no sign-in in its place (M22.11)', () => {
    draw('idle', { viewer: ANON_VIEWER });
    expect(screen.queryByRole('button', { name: /lobby/i })).toBeNull();
    expect(screen.queryByText(/to start a lobby/i)).toBeNull();
  });

  it('filling: the count in the sentence, one roster, the open seats as one line, still needed', () => {
    draw('filling');
    expect(h1()).toBe('6 in. 4 to go.');
    // The same count on the ten chairs: six friends, four still open.
    const chairs = [...panels(LEFT_CHAIRS), ...panels(RIGHT_CHAIRS)];
    expect(chairs).toHaveLength(10);
    expect(chairs.filter((chair) => chair.textContent === 'Open')).toHaveLength(4);
    const roster = screen.getByRole('region', { name: 'In the lobby' });
    expect(within(roster).getAllByRole('listitem')).toHaveLength(6);
    expect(
      within(roster).getByText('4 open seats. They fill as people join the League lobby.'),
    ).toBeInTheDocument();
    expect(within(roster).getByText('Still needed:')).toBeInTheDocument();
    expect(screen.getByText(ROLL_HINT)).toBeInTheDocument();
    // The viewer is in this lobby: their lane is one tap, on the middle screen.
    const lanes = within(middle()).getByRole('form', { name: 'Your lane tonight' });
    expect(
      within(lanes)
        .getAllByRole('button')
        .map((lane) => lane.getAttribute('aria-label')),
    ).toEqual(['Top', 'Jungle', 'Mid', 'ADC', 'Support']);
  });

  it('M14.65: an unlinked friend with a claimable row sees Which one is you? first, one tap from the stage', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('filling', { now: NOW });
    const members = fixture.snapshot.lobby?.members ?? [];
    render(
      <TonightView
        {...fixture}
        group={ORIGINAL_GROUP}
        viewer={{ kind: 'unlinked', claimable: members.slice(1).map((m) => m.puuid) }}
      />,
    );
    const claim = screen.getByRole('heading', { level: 2, name: 'Which one is you?' });
    const roster = screen.getByRole('region', { name: 'In the lobby' });
    expect(comesBefore(claim, roster)).toBe(true);
    expect(comesBefore(screen.getByRole('heading', { level: 1 }), claim)).toBe(true);
    expect(screen.getAllByRole('heading', { name: 'Which one is you?' })).toHaveLength(1);
    // The middle screen points at it with a plain link, so it works with no JavaScript.
    const jump = within(middle()).getByRole('link', { name: 'Which one is you?' });
    expect(jump).toHaveAttribute('href', '#which-one');
    expect(document.getElementById('which-one')).toContainElement(claim);
    // The first card of the sheet: no other card comes before it.
    const firstCard = sheet().querySelector('section, details');
    expect(firstCard).toBe(claim.closest('section, details'));
  });

  it('M14.65: once balanced, the claim card stays first, folded to one line', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW });
    const members = fixture.snapshot.lobby?.members ?? [];
    const { container } = render(
      <TonightView
        {...fixture}
        group={ORIGINAL_GROUP}
        viewer={{ kind: 'unlinked', claimable: members.slice(1).map((m) => m.puuid) }}
      />,
    );
    const claim = screen.getByRole('heading', { level: 2, name: 'Which one is you?' });
    expect(claim.closest('details')).not.toBeNull();
    expect(comesBefore(claim, screen.getByRole('region', { name: 'Blue team' }))).toBe(true);
    expect(container.querySelectorAll('details summary h2')).toHaveLength(1);
  });

  it('M14.69: a same-name label prints on the team cards, muted', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture has no teams');
    const [first, ...rest] = lobby.teams.blue;
    if (first === undefined) throw new Error('no seat');
    const teams = { ...lobby.teams, blue: [{ ...first, name: 'Ali', nameSuffix: '(2)' }, ...rest] };
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, lobby: { ...lobby, teams } }}
        group={ORIGINAL_GROUP}
      />,
    );
    const blue = screen.getByRole('region', { name: 'Blue team' });
    expect(within(blue).getByText('(2)')).toHaveClass('font-normal', 'text-muted-foreground');
  });

  it('M14.65, M24: a member of the filling lobby has the lanes once, on the middle screen; signed out, the role card stays after the roster', () => {
    const linked = draw('filling');
    const roster = () => screen.getByRole('region', { name: 'In the lobby' });
    // One control, never two: the lanes are on the stage, so the sheet has no role card for them.
    expect(screen.getAllByRole('form', { name: 'Your lane tonight' })).toHaveLength(1);
    expect(middle()).toContainElement(screen.getByRole('form', { name: 'Your lane tonight' }));
    expect(screen.queryByRole('heading', { name: new RegExp(ROLE_CONTROL_HEADING) })).toBeNull();
    linked.unmount();
    draw('filling', { viewer: ANON_VIEWER });
    expect(comesBefore(roster(), screen.getByRole('heading', { name: ROLE_CONTROL_HEADING }))).toBe(true);
    expect(screen.queryByRole('form', { name: 'Your lane tonight' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Which one is you?' })).toBeNull();
  });

  it('M24: a member who is not in the filling lobby gets no lanes and no role card', () => {
    draw('filling', { viewer: { kind: 'linked', puuid: 'puuid-nobody', isAdmin: false, isMember: true } });
    expect(screen.queryByRole('form', { name: 'Your lane tonight' })).toBeNull();
    expect(screen.queryByRole('heading', { name: new RegExp(ROLE_CONTROL_HEADING) })).toBeNull();
    expect(within(stage()).queryByText('(you)')).toBeNull();
  });

  it('M24: once the teams are up the role card is back in the sheet (a tap is for next game), after the teams', () => {
    draw('balanced');
    expect(screen.queryByRole('form', { name: 'Your lane tonight' })).toBeNull();
    const card = screen.getByRole('heading', { name: new RegExp(ROLE_CONTROL_HEADING) });
    expect(sheet()).toContainElement(card);
    expect(comesBefore(screen.getByRole('region', { name: 'Red team' }), card)).toBe(true);
  });

  it('M14.65: an unlinked friend with nobody to claim keeps the old place and words', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('filling', { now: NOW });
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} viewer={{ kind: 'unlinked', claimable: [] }} />);
    expect(screen.queryByRole('heading', { name: 'Which one is you?' })).toBeNull();
  });

  describe('M14.66: no host running says who to ask, before anyone taps', () => {
    const away = (hostNames: string[], hostSeenRecently = false) => {
      const { snapshot: base } = tonightStateFixture('idle', { now: NOW });
      return { snapshot: { ...base, hostNames, hostSeenRecently } };
    };

    it('idle, no host seen in ten minutes: the middle screen names the hosts, once', () => {
      draw('idle', { viewer: MEMBER_VIEWER, ...away(['Yasser', 'Omar']) });
      expect(
        within(middle()).getByText("Nobody's Kustom is running right now. Ask Yasser or Omar to open it."),
      ).toBeInTheDocument();
      expect(screen.getAllByText(/Nobody's Kustom is running/)).toHaveLength(1);
    });

    it('more than three hosts, or none named: whoever hosts', () => {
      const many = draw('idle', { viewer: MEMBER_VIEWER, ...away(['Yasser', 'Omar', 'Hana', 'Rami']) });
      expect(
        screen.getByText("Nobody's Kustom is running right now. Ask whoever hosts to open it."),
      ).toBeInTheDocument();
      many.unmount();
      draw('idle', { viewer: MEMBER_VIEWER, ...away([]) });
      expect(
        screen.getByText("Nobody's Kustom is running right now. Ask whoever hosts to open it."),
      ).toBeInTheDocument();
    });

    it('no line while a host was seen recently, for a visitor, or after a result', () => {
      const seen = draw('idle', { viewer: MEMBER_VIEWER, ...away(['Yasser'], true) });
      expect(screen.queryByText(/Nobody's Kustom is running/)).toBeNull();
      seen.unmount();
      const anon = draw('idle', { viewer: ANON_VIEWER, ...away(['Yasser']) });
      expect(screen.queryByText(/Nobody's Kustom is running/)).toBeNull();
      anon.unmount();
      const { snapshot: finished } = tonightStateFixture('finished', { now: NOW });
      draw('finished', {
        viewer: MEMBER_VIEWER,
        snapshot: { ...finished, hostNames: ['Yasser'], hostSeenRecently: false },
      });
      expect(screen.queryByText(/Nobody's Kustom is running/)).toBeNull();
    });
  });

  it('more than ten: who would sit out, in order, before the roll; and the roll for an admin', () => {
    draw('over-ten');
    expect(h1()).toBe('12 in. Ten play.');
    expect(screen.getByText('If the teams rolled now, Deniz and then Mo would sit out.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ROLL_LABEL })).toBeInTheDocument();
    // Twelve are in the roster; the stage has ten chairs, and all ten are taken.
    expect(
      within(screen.getByRole('region', { name: 'In the lobby' })).getAllByRole('listitem'),
    ).toHaveLength(12);
    const chairs = [...panels(LEFT_CHAIRS), ...panels(RIGHT_CHAIRS)];
    expect(chairs).toHaveLength(10);
    expect(chairs.some((chair) => chair.textContent === 'Open')).toBe(false);
  });

  it('balanced: your side and lane as the sentence, the ten by side, the full receipt, two team cards', () => {
    draw('balanced');
    expect(h1()).toBe('You’re Blue support.');
    expect(within(middle()).getByText('Against Yuki.')).toBeInTheDocument();
    expect(panels(NAME_ROW_BLUE)).toHaveLength(5);
    expect(panels(NAME_ROW_RED)).toHaveLength(5);
    expect(screen.getByRole('region', { name: TITLE_BALANCED })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Blue team' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Red team' })).toBeInTheDocument();
  });

  it('balanced, for whoever has no seat: Teams are in, and which wing is which side, in words', () => {
    const visitor = draw('balanced', { viewer: ANON_VIEWER });
    expect(h1()).toBe('Teams are in.');
    expect(within(middle()).getByText('Blue is on the left, Red on the right.')).toBeInTheDocument();
    visitor.unmount();
    // Deniz sits this one out: the sentence says so, and no panel is theirs.
    draw('balanced', { viewer: { kind: 'linked', puuid: 'puuid-deniz', isAdmin: false } });
    expect(h1()).toBe('You sit this one out.');
    expect(within(middle()).getByText('Blue is on the left, Red on the right.')).toBeInTheDocument();
    expect(within(stage()).queryByText('(you)')).toBeNull();
  });

  it('in game: the timer from the start, Odds at kickoff, no role or sign-in control', () => {
    const { connection: _c, ...live } = tonightStateFixture('in-game', { now: Date.now() });
    const first = render(<TonightView {...live} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('Game on.');
    expect(within(middle()).getByText('23 min in')).toBeInTheDocument();
    expect(within(middle()).getByText(new RegExp(IN_GAME_SENTENCE))).toBeInTheDocument();
    expect(screen.getByRole('region', { name: TITLE_IN_GAME })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: new RegExp(ROLE_CONTROL_HEADING) })).toBeNull();
    // Nothing to press on the first screen while the game is on: no lanes, no roll, no reroll.
    expect(screen.queryByRole('form', { name: 'Your lane tonight' })).toBeNull();
    expect(within(stage()).queryAllByRole('button')).toHaveLength(0);
    first.unmount();
    draw('in-game', { viewer: ANON_VIEWER });
    expect(screen.queryAllByRole('button', { name: 'Sign in with Discord' })).toHaveLength(0);
  });

  it('finished: who won, the odds were, the result line, deltas, MVP and ACE, no lobby press (M22.11)', () => {
    draw('finished');
    // The viewer lost on Blue: the sentence is theirs, and the line under it names the winner.
    expect(h1()).toMatch(/^You lost\. −\d+$/);
    expect(within(middle()).getByText('Red took it in 34 minutes.')).toBeInTheDocument();
    const receipt = screen.getByRole('region', { name: TITLE_FINISHED });
    // M14.45: the stage names the winner once; the poster says the odds only.
    expect(within(receipt).getByText(/^(Red was \d+%\.( Upset!)?|50–50\.)$/)).toBeInTheDocument();
    expect(within(receipt).queryByText(/Red won\./)).toBeNull();
    // MVP and ACE: on their two panels, and as the award line in the sheet.
    expect(within(wing(NAME_ROW_RED)).getByText('MVP').closest('li')).toHaveTextContent('Lena');
    expect(within(wing(NAME_ROW_BLUE)).getByText('ACE').closest('li')).toHaveTextContent('Iris');
    expect(within(sheet()).getAllByText('MVP').length).toBeGreaterThan(0);
    expect(within(sheet()).getByText('ACE')).toBeInTheDocument();
    const deltas = ['Blue team', 'Red team'].flatMap((side) =>
      within(screen.getByRole('region', { name: side })).queryAllByText(/^(gained|lost) \d+$/),
    );
    expect(deltas.length).toBe(10);
    expect(screen.queryByRole('button', { name: /lobby/i })).toBeNull();
    expect(screen.getByText('Won')).toBeInTheDocument();
  });

  it('finished, signed out: the winner in a word as the sentence, and nothing about the reader', () => {
    draw('finished', { viewer: ANON_VIEWER });
    expect(h1()).toBe('Red won.');
    expect(within(middle()).getByText('In 34 minutes.')).toBeInTheDocument();
    expect(within(stage()).queryByText('(you)')).toBeNull();
    expect(middle().textContent).not.toMatch(/\bYou\b/);
  });

  it('finished: the sentence says won or lost and your change; your panel is on your side with the same change', () => {
    draw('finished');
    const said = h1() ?? '';
    expect(said).toMatch(/^You (won|lost)\. (\+|−)\d+$/);
    const change = said.replace(/^You (won|lost)\. /, '');
    const side = workedTeams().blue.some((one) => one.puuid === VIEWER_PUUID) ? 'Blue' : 'Red';
    // Their panel: on their side's wing, white, read out as `(you)`.
    expect(wing(`${side} side`)).toContainElement(myPanel());
    expect(myPanel()).toHaveAttribute('data-fill', 'white');
    // One change per person: the sentence, the panel and the team card print the same number.
    expect(within(myPanel()).getByText(change)).toBeInTheDocument();
    const seat = screen.getAllByRole('listitem').find((item) => item.hasAttribute('data-you')) as HTMLElement;
    expect(screen.getByRole('region', { name: `${side} team` })).toContainElement(seat);
    expect(within(seat).getByText(change)).toBeInTheDocument();
    // Won or lost agrees with who took it.
    const winner = within(middle()).getByText(/^(Blue|Red) took it in \d+ minutes?\.$/).textContent ?? '';
    expect(said.startsWith('You won')).toBe(winner.startsWith(side));
  });

  it('long nights: three games on the tape, the rest behind Show 4 earlier games', () => {
    draw('long-night');
    const tape = screen.getByRole('region', { name: TAPE_TITLE });
    expect(within(tape).getByText(showEarlierGames(4))).toBeInTheDocument();
    expect(within(tape).getByText('Game 7')).toBeInTheDocument();
    expect(within(tape).getByText('Game 1')).toBeInTheDocument();
  });

  it('a new player: settling · 4/10 on their seat', () => {
    draw('new-player');
    expect(screen.getByText('settling · 4/10')).toBeInTheDocument();
    expect(screen.getByText('settling · 0/10')).toBeInTheDocument();
  });

  it('a new player in the roster: the New tag', () => {
    const members = workedMembers(4).map((member, index) =>
      index === 0 ? { ...member, ratedGames: 0 } : member,
    );
    render(
      <TonightView
        snapshot={snapshot(lobbyView({ status: 'open', members }))}
        viewer={ANON_VIEWER}
        group={ORIGINAL_GROUP}
        topPlayers={[]}
      />,
    );
    expect(screen.getByText(NEW_TAG)).toBeInTheDocument();
  });
});

describe('the fairness receipt (STRATEGY §4)', () => {
  it('shows in balanced, in game and finished', () => {
    for (const [key, title] of [
      ['balanced', TITLE_BALANCED],
      ['in-game', TITLE_IN_GAME],
      ['finished', TITLE_FINISHED],
    ] as const) {
      const { unmount } = draw(key);
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
      unmount();
    }
  });

  it('opens How the bot decided to a signed-out visitor, with all three splits', () => {
    draw('balanced', { viewer: ANON_VIEWER });
    const summary = screen.getByText(HOW_SUMMARY);
    expect(summary.closest('details')).not.toBeNull();
    expect(screen.getByText(/The bot's note:/)).toBeInTheDocument();
  });

  it('is built from the columns only: a garbage explanation changes nothing but the bot note', () => {
    const fixture = tonightStateFixture('balanced', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture');
    const garbage = {
      ...fixture,
      snapshot: {
        ...fixture.snapshot,
        lobby: {
          ...lobby,
          teams: {
            ...lobby.teams,
            stored: lobby.teams.stored.map((split) => ({ ...split, explanation: 'Red 99%. Gap 9000. lol' })),
          },
        },
      },
    };
    const read = () => {
      const receipt = screen.getByRole('region', { name: TITLE_BALANCED });
      const text = receipt.textContent ?? '';
      return text.slice(0, text.indexOf(HOW_SUMMARY));
    };
    const first = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    const before = read();
    first.unmount();
    render(<TonightView {...garbage} group={ORIGINAL_GROUP} />);
    expect(read()).toBe(before);
    expect(screen.getByText(/Red 99%\. Gap 9000\. lol/)).toBeInTheDocument();
  });

  it('retires team totals and Teams are N% even', () => {
    draw('balanced');
    expect(document.body.textContent).not.toMatch(/% even/);
    expect(document.body.textContent).not.toMatch(/sum of the five ratings/);
  });

  it('a reroll: Reroll 1 of 2 · pick #2 on the receipt, for everybody', () => {
    draw('reroll', { viewer: ANON_VIEWER });
    const receipt = screen.getByRole('region', { name: TITLE_BALANCED });
    expect(receipt.textContent).toMatch(/Reroll 1 of 2/);
    expect(receipt.textContent).toMatch(/pick #2/);
  });
});

describe('which side am I on', () => {
  it("marks the viewer's seat by the word You, says Your side on their card, and lists it first", () => {
    draw('balanced');
    const seat = workedTeams().blue.some((one) => one.puuid === VIEWER_PUUID) ? 'Blue team' : 'Red team';
    const card = screen.getByRole('region', { name: seat });
    expect(within(card).getByText(YOUR_SIDE_TAG)).toBeInTheDocument();
    expect(within(card).getByText('You')).toBeInTheDocument();
    expect(within(card).getByText('(you)')).toBeInTheDocument();
  });

  it('tells a sitter first, above the receipt, in the second person', () => {
    const fixture = tonightStateFixture('balanced', { now: NOW });
    render(
      <TonightView
        {...fixture}
        viewer={{ kind: 'linked', puuid: 'puuid-deniz', isAdmin: false }}
        group={ORIGINAL_GROUP}
      />,
    );
    const sit = screen.getByText(new RegExp(`^${SIT_OUT_VIEWER_LEAD}`));
    const receipt = screen.getByRole('region', { name: TITLE_BALANCED });
    expect(sit.compareDocumentPosition(receipt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('controls', () => {
  it('Reroll for an admin while balanced, never in game', () => {
    draw('balanced', { viewer: ADMIN_VIEWER });
    expect(screen.getByRole('button', { name: REROLL_LABEL })).toBeInTheDocument();
    const { unmount } = draw('in-game', { viewer: ADMIN_VIEWER });
    expect(screen.getAllByRole('button', { name: REROLL_LABEL })).toHaveLength(1);
    unmount();
  });

  it('no Reroll for a member', () => {
    draw('balanced', { viewer: MEMBER_VIEWER });
    expect(screen.queryByRole('button', { name: REROLL_LABEL })).toBeNull();
  });

  it('the missed-invite line for linked viewers only', () => {
    const anon = draw('balanced', { viewer: ANON_VIEWER });
    expect(document.body.textContent).not.toContain(MISSED_INVITE_LEAD);
    anon.unmount();
    draw('balanced', { viewer: MEMBER_VIEWER });
    expect(document.body.textContent).toContain(`${MISSED_INVITE_LEAD}Customs 08 Sep #1, password 4821.`);
    // In the sheet, never on the first screen (which is what the small window shows).
    expect(stage().textContent).not.toContain('4821');
  });

  it.each(['filling', 'over-ten', 'balanced', 'in-game', 'finished'] as const)(
    '%s: the lobby name and password are nowhere in the page of a viewer with no player row, in text or in markup',
    (key) => {
      for (const viewer of [ANON_VIEWER, { kind: 'unlinked', claimable: [] } as const]) {
        const { unmount } = draw(key, { viewer });
        expect(document.body.innerHTML).not.toContain('4821');
        expect(document.body.innerHTML).not.toContain('Customs 08 Sep #1');
        unmount();
      }
    },
  );
});

describe('Your night (M14.36)', () => {
  it('shows in idle and finished for a linked viewer with a game tonight', () => {
    const idle = draw('idle');
    expect(screen.getByRole('region', { name: 'Your night' })).toHaveTextContent(
      "Your night: 1 win, 1 loss, Rating −6.Best game: Kai'Sa, 12/2/8.MVP once.",
    );
    idle.unmount();
    draw('finished');
    expect(screen.getByRole('region', { name: 'Your night' })).toHaveTextContent(
      "Your night: 2 wins, 1 loss, Rating +38.Best game: Kai'Sa, 12/2/8.MVP once. ACE once.",
    );
  });

  it('idle: first in the sheet, above Last game; finished: after the odds and the awards, before the teams', () => {
    const follows = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    const idle = draw('idle');
    const first = screen.getByRole('region', { name: 'Your night' });
    expect(sheet()).toContainElement(first);
    expect(follows(first, screen.getByRole('region', { name: 'Last game' }))).toBe(true);
    // No card of the sheet comes before it.
    expect(sheet().querySelector('section, details')).toBe(first);
    idle.unmount();
    draw('finished');
    const night = screen.getByRole('region', { name: 'Your night' });
    expect(follows(screen.getByRole('region', { name: TITLE_FINISHED }), night)).toBe(true);
    // The award line (the stage's panels say MVP and ACE too; this is the sheet's).
    expect(follows(within(sheet()).getByText('ACE'), night)).toBe(true);
    expect(follows(night, screen.getByRole('region', { name: 'Blue team' }))).toBe(true);
  });

  it('is not there for a visitor, nor in the other states', () => {
    const anon = draw('finished', { viewer: ANON_VIEWER });
    expect(screen.queryByRole('region', { name: 'Your night' })).toBeNull();
    anon.unmount();
    const { connection: _c, ...balanced } = tonightStateFixture('balanced', { now: NOW });
    render(
      <TonightView {...balanced} yourNight={tonightStateFixture('idle').yourNight} group={ORIGINAL_GROUP} />,
    );
    expect(screen.queryByRole('region', { name: 'Your night' })).toBeNull();
  });

  it('updates in place when the server sends the next game (M14.36 acceptance 5)', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    const night = fixture.yourNight;
    if (night == null) throw new Error('fixture');
    const { rerender } = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(screen.getByText(yourNightFirstLine(night))).toBeInTheDocument();
    const next = { ...night, wins: night.wins + 1, ratingDelta: (night.ratingDelta ?? 0) + 12 };
    rerender(<TonightView {...fixture} yourNight={next} group={ORIGINAL_GROUP} />);
    expect(screen.getByText(yourNightFirstLine(next))).toBeInTheDocument();
    expect(screen.queryByText(yourNightFirstLine(night))).toBeNull();
  });

  it('says the same first line Tonight and You use (one function)', () => {
    const night = tonightStateFixture('idle').yourNight;
    if (night == null) throw new Error('fixture');
    draw('idle');
    expect(screen.getByText(yourNightFirstLine(night))).toBeInTheDocument();
  });
});

describe('the Mode card (M14.30)', () => {
  const states = ['idle', 'filling', 'balanced', 'in-game', 'finished'] as const;
  const card = () => screen.getByRole('region', { name: /^Mode / });

  it('is on Tonight in every state, in Fearless and in Normal, and no pool block is anywhere else', () => {
    for (const mode of ['fearless', 'normal'] as const) {
      for (const key of states) {
        const { connection: _c, ...fixture } = tonightStateFixture(key, { now: NOW, mode });
        const { unmount } = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
        expect(within(card()).getByRole('heading', { name: mode === 'fearless' ? 'Fearless' : 'Normal' }));
        expect(within(card()).getByText('Rated')).toBeInTheDocument();
        // The pool lives in the panel: no find box and no lane control on Tonight.
        expect(screen.queryByLabelText('Find a champion')).toBeNull();
        expect(screen.queryByRole('group', { name: 'Lane' })).toBeNull();
        unmount();
      }
    }
  });

  it('says open first and banned second in Fearless, and Every champion is open. in Normal', () => {
    const fearless = draw('idle');
    expect(card().textContent).toMatch(/\d+ open\s*\d+ banned/);
    fearless.unmount();
    draw('idle', {}, false);
    const { connection: _c, ...normal } = tonightStateFixture('idle', { now: NOW, mode: 'normal' });
    render(<TonightView {...normal} group={ORIGINAL_GROUP} />);
    expect(screen.getAllByText('Every champion is open.').length).toBeGreaterThan(0);
  });

  it('links its row to the panel; balanced and seated, on the viewer lane, with Your lane', () => {
    draw('balanced');
    const link = screen.getByRole('link', { name: /See what.s open/ });
    expect(link.getAttribute('href')).toMatch(/\/g\/customs\/mode\?lane=support$/);
    expect(link.textContent).toMatch(/Your lane\s*support/);
  });

  it("gives the seated viewer one tap from the middle screen: What's open for <role>", () => {
    draw('balanced');
    const jump = within(middle()).getByRole('link', { name: "What's open for support" });
    expect(jump.getAttribute('href')).toMatch(/\/mode\?lane=support$/);
    expect(screen.getAllByRole('link', { name: "What's open for support" })).toHaveLength(1);
  });

  it('the jump link is only while the teams are set: gone in game, for the same seat', () => {
    draw('in-game-rolled');
    expect(screen.queryByRole('link', { name: /What's open for/ })).toBeNull();
  });

  it('gives a visitor All: no lane on the link and no jump link', () => {
    draw('balanced', { viewer: ANON_VIEWER });
    expect(screen.getByRole('link', { name: /See what.s open/ }).getAttribute('href')).toMatch(/\/mode$/);
    expect(screen.queryByRole('link', { name: /What's open for/ })).toBeNull();
  });

  it('in Normal: no jump link and no banned ten, for members, in every state', () => {
    for (const key of states) {
      const { connection: _c, ...fixture } = tonightStateFixture(key, { now: NOW, mode: 'normal' });
      const { unmount } = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
      expect(screen.queryByRole('link', { name: /What's open for/ })).toBeNull();
      expect(screen.queryByText('Banned next game')).toBeNull();
      unmount();
    }
  });

  it('filling: five lane tiles, each opening the panel on its lane', () => {
    draw('filling');
    const jungle = within(card()).getByRole('link', { name: /^jungle \d+$/ });
    expect(jungle.getAttribute('href')).toMatch(/\/mode\?lane=jungle$/);
  });

  it("in game: This game's ten join the ban list when it ends.", () => {
    draw('in-game');
    expect(within(card()).getByText("This game's ten join the ban list when it ends.")).toBeInTheDocument();
  });

  it('finished: Banned next game leads with the ten this game added', () => {
    draw('finished');
    expect(within(card()).getByText('Banned next game')).toBeInTheDocument();
    expect(within(card()).getByText('from game 3')).toBeInTheDocument();
  });

  it('finished: no banned ten for a game that added nothing (an ARAM or a remake)', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    const champions = fixture.snapshot.fearless.champions.filter((c) => c.gameId !== 'game-1');
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, fearless: { ...fixture.snapshot.fearless, champions } }}
        group={ORIGINAL_GROUP}
      />,
    );
    expect(screen.queryByText('Banned next game')).toBeNull();
  });

  it('shows the picker to an admin in every state, Reset with a ban, and neither to a member or a visitor', async () => {
    for (const key of states) {
      const admin = draw(key, { viewer: ADMIN_VIEWER });
      // The admin foot is code-split (`ModeControlsLazy`): it arrives a tick after the card.
      expect(await screen.findByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reset fearless' })).toBeInTheDocument();
      // M15.5: Spin and the Rated switch on the admin row.
      expect(screen.getByRole('switch', { name: 'Rated' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Spin' })).toBeInTheDocument();
      admin.unmount();
      for (const viewer of [MEMBER_VIEWER, ANON_VIEWER]) {
        const other = draw(key, { viewer });
        expect(screen.queryByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeNull();
        expect(screen.queryByRole('switch')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Reset fearless' })).toBeNull();
        expect(screen.queryByRole('form', { name: 'Mode settings' })).toBeNull();
        other.unmount();
      }
    }
  });

  it('hides Reset with an empty pool and in Normal', async () => {
    const { connection: _c, ...empty } = tonightStateFixture('idle', { now: NOW, pool: 'empty' });
    const a = render(<TonightView {...empty} viewer={ADMIN_VIEWER} group={ORIGINAL_GROUP} />);
    expect(await screen.findByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset fearless' })).toBeNull();
    a.unmount();
    const { connection: _d, ...normal } = tonightStateFixture('idle', { now: NOW, mode: 'normal' });
    render(<TonightView {...normal} viewer={ADMIN_VIEWER} group={ORIGINAL_GROUP} />);
    expect(await screen.findByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset fearless' })).toBeNull();
  });

  it('empty group: everyone sees it (design ruling on 8.2), the picker for admins only', async () => {
    const member = draw('empty');
    expect(screen.getByRole('region', { name: /^Mode / })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeNull();
    member.unmount();
    draw('empty-admin');
    expect(await screen.findByRole('combobox', { name: /^(Mode|Next game)$/ })).toBeInTheDocument();
  });

  it('switched to Normal tonight: members get the dashed note when the page hears the switch (M20.8)', () => {
    resetModeStoreForTests();
    const { connection: _c, ...fixture } = tonightStateFixture('idle', { now: NOW, mode: 'fearless' });
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(screen.queryByText('Normal mode now.')).toBeNull();
    act(() => {
      applyModeRow(ORIGINAL_GROUP.id, {
        row: { standing: 'normal', pending: null, rated: null },
        updatedAt: new Date(NOW - 60_000).toISOString(),
      });
    });
    expect(screen.getByText('Normal mode now.')).toBeInTheDocument();
    resetModeStoreForTests();
  });
});

describe('edges', () => {
  it('a player with no name: the fallback word and one hint line', () => {
    const members = workedMembers(3).map((member, index) =>
      index === 0 ? { ...member, name: null } : member,
    );
    render(
      <TonightView
        snapshot={snapshot(lobbyView({ status: 'open', members }))}
        viewer={ANON_VIEWER}
        group={ORIGINAL_GROUP}
        topPlayers={[]}
      />,
    );
    expect(screen.getAllByText(NAMELESS_HINT)).toHaveLength(1);
  });

  it('one h1 in every state, and long names printed whole', () => {
    for (const key of ['balanced', 'filling', 'finished', 'idle'] as const) {
      const { unmount } = draw(key, {}, true);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      if (key !== 'idle') expect(screen.getAllByText('SYNDROMEAXESXXXX').length).toBeGreaterThan(0);
      unmount();
    }
  });

  const VIEWERS = [
    ['a member', MEMBER_VIEWER],
    ['an admin', ADMIN_VIEWER],
    ['signed out', ANON_VIEWER],
    ['signed in with no player row', { kind: 'unlinked', claimable: [] }],
  ] as const;

  it.each(TONIGHT_STATES)(
    '%s: one h1 for every viewer, on the middle screen, and the stage before the sheet',
    (key) => {
      for (const [who, viewer] of VIEWERS) {
        const { unmount } = draw(key, { viewer });
        const headings = screen.getAllByRole('heading', { level: 1 });
        expect(headings, who).toHaveLength(1);
        expect(middle(), who).toContainElement(headings[0] as HTMLElement);
        expect((headings[0]?.textContent ?? '').trim(), who).not.toBe('');
        expect(comesBefore(stage(), sheet()), who).toBe(true);
        // Ten panels, five a wing, in every state.
        expect(within(stage()).getAllByRole('list'), who).toHaveLength(2);
        expect(within(stage()).getAllByRole('listitem'), who).toHaveLength(10);
        unmount();
      }
    },
  );

  it.each(['idle', 'filling', 'over-ten', 'balanced', 'in-game', 'finished'] as const)(
    '%s: the first screen is words, with no picture or crest, and nothing to press on a wing but a name',
    (key) => {
      draw(key, { viewer: ADMIN_VIEWER });
      expect(stage().querySelectorAll('img, picture, svg, canvas, video, audio')).toHaveLength(0);
      for (const list of within(stage()).getAllByRole('list')) {
        expect(within(list).queryAllByRole('button')).toHaveLength(0);
        expect(list.querySelectorAll('input, select, textarea, form')).toHaveLength(0);
        // A name leads to that player's page in this group, and nowhere else.
        for (const link of within(list).queryAllByRole('link')) {
          expect(link.getAttribute('href')).toMatch(/^\/g\/customs\/p\/puuid-[a-z]+$/);
        }
      }
    },
  );
});

/* ---------------------------------------------------------------------------
 * M14.41: the scene walk's Tonight gaps (redesign/scene-walk.md gaps 1 to 6, 12).
 * ------------------------------------------------------------------------- */

/** Every four-digit number in an element's text, as a set. */
function fourDigits(text: string): Set<string> {
  return new Set(text.match(/(?<![\d.])\d{4}(?![\d.])/g) ?? []);
}

/**
 * No name sits beside two different four-digit numbers anywhere on the page: for every element
 * whose own text is exactly a player's name, the row around it (its nearest `li`, else `p`) and
 * every other such row for the same name, together, hold at most one four-digit number.
 */
function numbersBesideNames(container: HTMLElement, names: readonly string[]): Map<string, Set<string>> {
  const seen = new Map<string, Set<string>>();
  for (const element of Array.from(container.querySelectorAll('*'))) {
    const own = Array.from(element.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? '')
      .join('')
      .trim();
    if (!names.includes(own)) continue;
    const row = element.closest('li') ?? element.closest('p');
    if (row === null) continue;
    const set = seen.get(own) ?? new Set<string>();
    for (const n of fourDigits(visibleText(row))) set.add(n);
    seen.set(own, set);
  }
  return seen;
}

describe('M14.41 gap 1: one Rating per person', () => {
  it('Top this week shows W-L and the change, never a four-digit number', () => {
    draw('finished');
    const top = screen.getByRole('region', { name: TOP_TITLE });
    expect(fourDigits(visibleText(top)).size).toBe(0);
    expect(within(top).getAllByText('4W 2L')).toHaveLength(5);
    expect(within(top).getAllByText('58 points this week')).toHaveLength(5);
  });

  it('finished, weekly rating != group rating: no name beside two different four-digit numbers', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    // Every top-five row's weekly Rating one point off the team cards' group Rating (the walk's 1341 vs 1342).
    const topPlayers = fixture.topPlayers.map((row) => ({
      ...row,
      rating: row.rating + 1,
      track: 'week' as const,
    }));
    const { container } = render(<TonightView {...fixture} topPlayers={topPlayers} group={ORIGINAL_GROUP} />);
    const names = ['Lena', 'Bilal', 'Rami', 'Iris', 'Karim', 'Omar', 'Hana', 'Theo', 'Nadia', 'Yuki'];
    const beside = numbersBesideNames(container, names);
    expect(beside.size).toBe(10);
    for (const [name, numbers] of beside) expect({ name, n: numbers.size }).toEqual({ name, n: 1 });
  });

  it("filling: the Rating on a friend's panel is the Rating on their roster row", () => {
    for (const key of ['filling', 'over-ten'] as const) {
      const { container, unmount } = draw(key);
      const onChairs = [...panels(LEFT_CHAIRS), ...panels(RIGHT_CHAIRS)].filter(
        (panel) => panel.textContent !== 'Open',
      );
      const names = onChairs.map((panel) => within(panel).getByRole('link').textContent ?? '');
      // Every panel has its own number, and the page has no second one for that name.
      for (const panel of onChairs) expect(fourDigits(visibleText(panel)).size, key).toBe(1);
      const beside = numbersBesideNames(container, names);
      expect(beside.size, key).toBe(names.length);
      for (const [name, numbers] of beside) expect({ name, n: numbers.size }, key).toEqual({ name, n: 1 });
      unmount();
    }
  });
});

describe('M14.41 gap 2: the admin press is on the first screen', () => {
  it('Roll teams (over ten), Reroll (balanced) sit on the middle screen, once; finished has no press (M22.11)', () => {
    const over = draw('over-ten', { viewer: ADMIN_VIEWER });
    expect(within(middle()).getByRole('button', { name: ROLL_LABEL })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: ROLL_LABEL })).toHaveLength(1);
    over.unmount();
    const balanced = draw('balanced', { viewer: ADMIN_VIEWER });
    expect(within(middle()).getByRole('button', { name: REROLL_LABEL })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: REROLL_LABEL })).toHaveLength(1);
    balanced.unmount();
    draw('finished', { viewer: ADMIN_VIEWER });
    expect(within(stage()).queryByRole('button')).toBeNull();
  });

  it('Roll teams is a real form to the roll route, and Reroll to the reroll route: they work with no JavaScript', () => {
    const over = draw('over-ten', { viewer: ADMIN_VIEWER });
    const roll = screen.getByRole('button', { name: ROLL_LABEL });
    expect(roll).toHaveAttribute('type', 'submit');
    expect(roll.closest('form')).toHaveAttribute('action', '/api/admin/lobbies/lobby-1/roll');
    expect(roll.closest('form')).toHaveAttribute('method', 'post');
    over.unmount();
    draw('balanced', { viewer: ADMIN_VIEWER });
    const reroll = screen.getByRole('button', { name: REROLL_LABEL });
    expect(reroll).toHaveAttribute('type', 'submit');
    expect(reroll.closest('form')).toHaveAttribute('action', '/api/admin/lobbies/lobby-1/reroll');
    expect(reroll.closest('form')).toHaveAttribute('method', 'post');
  });

  it('an admin under ten has no Roll yet, and none in game', () => {
    for (const key of ['filling', 'in-game', 'in-game-unrolled'] as const) {
      const { unmount } = draw(key, { viewer: ADMIN_VIEWER });
      expect(screen.queryByRole('button', { name: ROLL_LABEL }), key).toBeNull();
      expect(screen.queryByRole('button', { name: REROLL_LABEL }), key).toBeNull();
      unmount();
    }
  });

  it('members and visitors get no new element: no roll, no reroll, anywhere', () => {
    const viewers = [MEMBER_VIEWER, ANON_VIEWER, { kind: 'unlinked', claimable: [] } as const];
    for (const viewer of viewers) {
      for (const key of ['over-ten', 'balanced'] as const) {
        const { unmount } = draw(key, { viewer });
        expect(screen.queryByRole('button', { name: ROLL_LABEL })).toBeNull();
        expect(screen.queryByRole('button', { name: REROLL_LABEL })).toBeNull();
        expect(document.querySelector('form[action*="/api/admin/"]')).toBeNull();
        unmount();
      }
    }
  });
});

describe('M14.41 gap 3: the ten by side, on the first screen, for everyone', () => {
  const LANES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

  it('signed out, balanced and in game: two lists of five names, Blue on the left and Red on the right', () => {
    for (const key of ['balanced', 'in-game'] as const) {
      const { unmount } = draw(key, { viewer: ANON_VIEWER }, true);
      const blue = wing(NAME_ROW_BLUE);
      const red = wing(NAME_ROW_RED);
      expect(within(blue).getAllByRole('listitem')).toHaveLength(5);
      expect(within(red).getAllByRole('listitem')).toHaveLength(5);
      // Blue is the left wing and comes first; Red is the right one.
      expect(blue).toHaveAttribute('data-side', 'L');
      expect(red).toHaveAttribute('data-side', 'R');
      expect(comesBefore(blue, red)).toBe(true);
      // Each panel carries its own side's light, never the other's.
      for (const panel of within(blue).getAllByRole('listitem'))
        expect(panel).toHaveAttribute('data-fill', 'blue');
      for (const panel of within(red).getAllByRole('listitem'))
        expect(panel).toHaveAttribute('data-fill', 'red');
      // Lane order, top to support, on both wings.
      for (const side of [blue, red]) {
        expect(
          within(side)
            .getAllByRole('listitem')
            .map((panel) => LANES.find((lane) => within(panel).queryByText(lane) !== null)),
        ).toEqual(LANES);
      }
      // 6.14's long names whole.
      expect(within(stage()).getByText('Jinxed Lad Who Wanders')).toBeInTheDocument();
      // The side as a word for the eye too: on the two team cards, under the stage.
      expect(within(screen.getByRole('region', { name: 'Blue team' })).getByText('BLUE')).toBeInTheDocument();
      expect(within(screen.getByRole('region', { name: 'Red team' })).getByText('RED')).toBeInTheDocument();
      unmount();
    }
  });

  it('a seated linked viewer reads their side and lane in the sentence, and their own panel is the white one', () => {
    draw('balanced');
    expect(h1()).toBe('You’re Blue support.');
    expect(wing(NAME_ROW_BLUE)).toContainElement(myPanel());
    expect(myPanel()).toHaveAttribute('data-fill', 'white');
    expect(within(myPanel()).getByText('Support')).toBeInTheDocument();
    // Exactly one panel is theirs, and the other nine keep their side's light.
    expect(within(stage()).getAllByText('(you)')).toHaveLength(1);
    expect(stage().querySelectorAll('[data-fill="white"]')).toHaveLength(1);
    expect(stage().querySelectorAll('[data-fill="blue"]')).toHaveLength(4);
    expect(stage().querySelectorAll('[data-fill="red"]')).toHaveLength(5);
  });

  it('before the roll nobody has a side: the wings are chairs, with no side word and no side light', () => {
    for (const key of ['filling', 'over-ten'] as const) {
      for (const viewer of [ANON_VIEWER, MEMBER_VIEWER, ADMIN_VIEWER]) {
        const { unmount } = draw(key, { viewer });
        expect(screen.queryByRole('list', { name: NAME_ROW_BLUE }), key).toBeNull();
        expect(screen.queryByRole('list', { name: NAME_ROW_RED }), key).toBeNull();
        expect(wing(LEFT_CHAIRS)).toBeInTheDocument();
        expect(wing(RIGHT_CHAIRS)).toBeInTheDocument();
        expect(stage().querySelectorAll('[data-fill^="blue"], [data-fill^="red"]'), key).toHaveLength(0);
        expect(stage().textContent, key).not.toMatch(/\b(Blue|Red)\b/);
        unmount();
      }
    }
  });

  it("idle: the wings are last game's sides and say so, with the light down", () => {
    draw('idle', { viewer: ANON_VIEWER });
    expect(screen.queryByRole('list', { name: NAME_ROW_BLUE })).toBeNull();
    expect(panels(LAST_GAME_BLUE)).toHaveLength(5);
    expect(panels(LAST_GAME_RED)).toHaveLength(5);
    // Red won it: its panels rest lit, Blue's are off. Nobody's is at full light.
    for (const panel of panels(LAST_GAME_RED)) expect(panel).toHaveAttribute('data-fill', 'redmid');
    for (const panel of panels(LAST_GAME_BLUE)) expect(panel).toHaveAttribute('data-fill', 'blueoff');
  });

  it('finished: the two sides that played, the winners lit and the losers off', () => {
    draw('finished', { viewer: ANON_VIEWER });
    for (const panel of panels(NAME_ROW_RED)) expect(panel).toHaveAttribute('data-fill', 'red');
    for (const panel of panels(NAME_ROW_BLUE)) expect(panel).toHaveAttribute('data-fill', 'blueoff');
  });
});

describe('M14.41 gap 4: the sit-out card first, with the reason Discord gives', () => {
  it('is the first card of the sheet, for everyone, naming the rule that decided', () => {
    for (const viewer of [ANON_VIEWER, MEMBER_VIEWER]) {
      const { unmount } = draw('balanced', { viewer });
      const card = screen.getByText(/sits this one out\./);
      expect(card.textContent).toBe(
        "Deniz sits this one out. They've gone longest without sitting out, and everyone's played 1 game tonight.",
      );
      const receipt = screen.getByRole('region', { name: TITLE_BALANCED });
      expect(sheet()).toContainElement(card);
      expect(comesBefore(stage(), card)).toBe(true);
      expect(comesBefore(card, receipt)).toBe(true);
      // No card of the sheet comes before it: not the receipt, a team card or the Mode card.
      for (const other of sheet().querySelectorAll('section, details')) {
        expect(comesBefore(card, other)).toBe(true);
      }
      unmount();
    }
  });

  it('the sitter reads it in the second person; no rule known prints the lead alone', () => {
    const fixture = tonightStateFixture('balanced', { now: NOW });
    const first = render(
      <TonightView
        {...fixture}
        viewer={{ kind: 'linked', puuid: 'puuid-deniz', isAdmin: false }}
        group={ORIGINAL_GROUP}
      />,
    );
    expect(
      screen.getByText(
        "You are sitting this one out. You've gone longest without sitting out, and everyone's played 1 game tonight. You are first in line for the next one.",
      ),
    ).toBeInTheDocument();
    first.unmount();
    render(<TonightView {...fixture} sitOutRule={null} group={ORIGINAL_GROUP} />);
    expect(screen.getByText(/sits this one out\./).textContent).toBe('Deniz sits this one out.');
  });
});

describe('M14.41 gap 5: every name is a link', () => {
  it('finished: ten seat links to their player pages, MVP and ACE, and Full scoreboard', () => {
    draw('finished');
    for (const side of ['Blue team', 'Red team']) {
      const card = screen.getByRole('region', { name: side });
      const links = within(card).getAllByRole('link');
      expect(links).toHaveLength(5);
      for (const link of links) expect(link.getAttribute('href')).toMatch(/^\/g\/customs\/p\/puuid-[a-z]+$/);
    }
    // MVP Lena · ACE Iris: their own links beside the stickers (plus the seat and top-five rows).
    expect(screen.getAllByRole('link', { name: 'Lena' }).length).toBeGreaterThanOrEqual(2);
    expect(new Set(screen.getAllByRole('link', { name: 'Lena' }).map((l) => l.getAttribute('href')))).toEqual(
      new Set(['/g/customs/p/puuid-lena']),
    );
    expect(screen.getAllByRole('link', { name: 'Iris' }).map((l) => l.getAttribute('href'))).toContain(
      '/g/customs/p/puuid-iris',
    );
    expect(screen.getByRole('link', { name: 'Full scoreboard' })).toHaveAttribute(
      'href',
      groupHref(ORIGINAL_GROUP, { page: 'game', gameId: 'game-1' }) ?? '',
    );
  });

  it('balanced and in game: the seat names link too, and the reroll still works beside them', () => {
    for (const key of ['balanced', 'in-game'] as const) {
      const { unmount } = draw(key, { viewer: ADMIN_VIEWER });
      expect(within(screen.getByRole('region', { name: 'Blue team' })).getAllByRole('link')).toHaveLength(5);
      // No nested interactive element: no link holds a button and no button holds a link.
      for (const link of screen.getAllByRole('link')) expect(link.querySelector('button, a')).toBeNull();
      unmount();
    }
  });
});

describe('M14.41 gap 6: main roles counted only among people who have one', () => {
  it('Main roles 6/6 · 4 new, said once (the chip, not a second sentence)', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture');
    // Four of the ten with no main role on record, none of them off-role (core: flexible).
    const fresh = new Set(
      [...lobby.teams.blue.slice(0, 2), ...lobby.teams.red.slice(0, 2)].map((s) => s.puuid),
    );
    const teams = {
      ...lobby.teams,
      blue: lobby.teams.blue.map((seat) => (fresh.has(seat.puuid) ? { ...seat, offRole: false } : seat)),
      red: lobby.teams.red.map((seat) => (fresh.has(seat.puuid) ? { ...seat, offRole: false } : seat)),
      stored: lobby.teams.stored.map((split) => ({
        ...split,
        offRoleCount: 0,
        // Core's own all-on-main sentence (explain.ts), which the receipt must not print beside `4 new`.
        explanation: 'Blue favored 54%. Everyone on a main role. Gap 60.',
      })),
    };
    const members = lobby.members.map((member) =>
      fresh.has(member.puuid)
        ? { ...member, mainRole: null, secondaryRole: null, roleOverride: null }
        : member,
    );
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, lobby: { ...lobby, members, teams } }}
        group={ORIGINAL_GROUP}
      />,
    );
    const receipt = screen.getByRole('region', { name: TITLE_BALANCED });
    expect(receipt.textContent).toMatch(/Main roles 6\/6 · 4 new/);
    // M14.45: the chip says it, so the sentence `4 people have no main role yet.` goes.
    expect(receipt.textContent).not.toMatch(/4 people have no main role yet\./);
    expect(receipt.textContent).not.toMatch(/Main roles 10\/10/);
    // M14.41 review: the disclosure's bot note follows the chip too.
    expect(receipt.textContent).not.toContain('Everyone on a main role');
    expect(receipt.textContent).toContain('Blue favored 54%. 4 new, the rest on a main role. Gap 60.');
  });
});

describe('M14.41 gap 12: the tape count', () => {
  it('says 2 earlier while a game is on the page, and 2 played on an idle page', () => {
    const finished = draw('finished');
    expect(
      within(screen.getByRole('region', { name: TAPE_TITLE })).getByText('2 earlier'),
    ).toBeInTheDocument();
    finished.unmount();
    draw('idle');
    expect(
      within(screen.getByRole('region', { name: TAPE_TITLE })).getByText('2 played'),
    ).toBeInTheDocument();
  });
});

/* M14.41 design round 1. */
describe('M14.41 design round 1', () => {
  it('over ten, the admin who holds Roll teams never reads Waiting on; the hint is the rotation preview', () => {
    draw('over-ten', { viewer: ADMIN_VIEWER });
    expect(stage().textContent).not.toMatch(/Waiting on/);
    // Ten play: the sentence says it, and the hint over the button says who would sit.
    expect(h1()).toBe('12 in. Ten play.');
    const preview = within(middle()).getByText('If the teams rolled now, Deniz and then Mo would sit out.');
    const roll = within(middle()).getByRole('button', { name: ROLL_LABEL });
    expect(roll.closest('form')).toContainElement(preview);
    expect(comesBefore(preview, roll)).toBe(true);
    // Said once: the roster no longer repeats it for the admin.
    expect(screen.getAllByText('If the teams rolled now, Deniz and then Mo would sit out.')).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/Check everyone/);
  });

  it('over ten, a member keeps Waiting on and the preview under the roster', () => {
    draw('over-ten', { viewer: MEMBER_VIEWER });
    expect(within(middle()).getByText('Waiting on Lena or Bilal to roll the teams.')).toBeInTheDocument();
    const preview = screen.getByText('If the teams rolled now, Deniz and then Mo would sit out.');
    expect(middle()).not.toContainElement(preview);
    expect(comesBefore(screen.getByRole('region', { name: 'In the lobby' }), preview)).toBe(true);
  });

  it('under ten nobody is waited on yet: the sentence is the count, and no admin is named', () => {
    for (const viewer of [MEMBER_VIEWER, ADMIN_VIEWER, ANON_VIEWER]) {
      const { unmount } = draw('filling', { viewer });
      expect(h1()).toBe('6 in. 4 to go.');
      expect(middle().textContent).not.toMatch(/Waiting on/);
      unmount();
    }
  });

  it('at exactly ten, the admin reads All ten are in. and the at-ten hint', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('over-ten', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby === null) throw new Error('fixture');
    const ten = { ...lobby, members: lobby.members.slice(0, 10) };
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, lobby: ten }}
        wouldSitOut={null}
        viewer={ADMIN_VIEWER}
        group={ORIGINAL_GROUP}
      />,
    );
    expect(h1()).toBe('All ten are in.');
    expect(
      within(middle()).getByText("Roll once everyone who's staying is in the lobby."),
    ).toBeInTheDocument();
    expect(within(middle()).getByRole('button', { name: ROLL_LABEL })).toBeInTheDocument();
    expect(stage().textContent).not.toMatch(/Waiting on/);
  });

  it('finished: the sit-out card is past tense and after the team cards, on the lobby path too', () => {
    const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture');
    // A finished lobby with no result row yet: the lobby path (`Teams`) renders it.
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, lobby: { ...lobby, status: 'finished', result: null } }}
        group={ORIGINAL_GROUP}
      />,
    );
    const card = screen.getByText(/sat this one out\./);
    const red = screen.getByRole('region', { name: 'Red team' });
    const blue = screen.getByRole('region', { name: 'Blue team' });
    expect(red.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(blue.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/sits this one out\./)).toBeNull();
  });

  it("lead ruling (a): Tonight's finished poster counts main roles like the balanced receipt did", () => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    const lobby = fixture.snapshot.lobby;
    if (lobby?.teams == null) throw new Error('fixture');
    const fresh = new Set(
      [...lobby.teams.blue.slice(0, 2), ...lobby.teams.red.slice(0, 2)].map((x) => x.puuid),
    );
    const members = lobby.members.map((m) =>
      fresh.has(m.puuid) ? { ...m, mainRole: null, secondaryRole: null, roleOverride: null } : m,
    );
    const teams = {
      ...lobby.teams,
      stored: lobby.teams.stored.map((split) => ({
        ...split,
        offRoleCount: 0,
        explanation: 'Blue favored 54%. Everyone on a main role. Gap 60.',
      })),
    };
    render(
      <TonightView
        {...fixture}
        snapshot={{ ...fixture.snapshot, lobby: { ...lobby, members, teams } }}
        group={ORIGINAL_GROUP}
      />,
    );
    const receipt = screen.getByRole('region', { name: TITLE_FINISHED });
    expect(receipt.textContent).toMatch(/Main roles 6\/6 · 4 new/);
    expect(receipt.textContent).not.toContain('Everyone on a main role');
  });
});

describe('M14.58 / M14.59 on the finished poster', () => {
  it("every seat's change opens why it was that size; yours says You", () => {
    draw('finished');
    const buttons = ['Blue team', 'Red team'].flatMap((side) =>
      within(screen.getByRole('region', { name: side })).getAllByRole('button', {
        name: /^(gained|lost) \d+\. Why\?$/,
      }),
    );
    expect(buttons).toHaveLength(10);
    for (const button of buttons) expect(button).toHaveAttribute('aria-expanded', 'false');
    const mine = screen.getAllByRole('listitem').find((item) => item.hasAttribute('data-you')) as HTMLElement;
    const button = within(mine).getByRole('button', { name: /Why\?$/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(mine).toHaveTextContent(
      /(Your side (won|lost) as the \d+% (favourite|underdog)|It was an even game)/,
    );
    expect(mine).toHaveTextContent('Upsets and first games move the most.');
    expect(mine.textContent).not.toMatch(/sigma|\d\.\d/i);
  });

  it("one odds number when the two agree; the points number on the winner's side when they differ", () => {
    const { unmount } = draw('finished');
    expect(screen.queryByText(/For points/)).toBeNull();
    unmount();
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW, oddsGap: true });
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    const receipt = screen.getByRole('region', { name: TITLE_FINISHED });
    expect(
      within(receipt)
        .getByText(/For points, /)
        .closest('p'),
    ).toHaveTextContent(/^For points, Red was \d+%\.$/);
  });

  it("a breakdown for another game is ignored (the live refresh can't mix two games)", () => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    render(
      <TonightView
        {...fixture}
        group={ORIGINAL_GROUP}
        breakdown={fixture.breakdown ? { ...fixture.breakdown, gameId: 'another-game' } : null}
      />,
    );
    expect(screen.queryByRole('button', { name: /Why\?$/ })).toBeNull();
  });
});

/**
 * M21.5: in game with a kickoff record, the page draws the teams that started (rolled, rolled on
 * swapped sides, custom, unrolled), `You’re on Blue.` from them, and `Odds at kickoff` for them.
 */
describe('in game: the teams that started (M21.5)', () => {
  /** The roles a team card prints, in seat order. */
  const rolesOn = (side: string) =>
    ['top', 'jungle', 'mid', 'adc', 'support'].filter(
      (role) => within(screen.getByRole('region', { name: side })).queryByText(role) !== null,
    );
  const sideOf = (puuid: string) =>
    ['Blue team', 'Red team'].find((side) =>
      within(screen.getByRole('region', { name: side }))
        .queryAllByRole('link')
        .some((link) => link.getAttribute('href')?.endsWith(`/p/${puuid}`)),
    );
  const fixtureOf = (key: TonightStateKey, rated?: boolean) => {
    const { connection: _c, ...fixture } = tonightStateFixture(key, { now: NOW, rated });
    return fixture;
  };

  it('rolled: the split receipt in game as before, roles on both cards', () => {
    const fixture = fixtureOf('in-game-rolled');
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('Game on.');
    const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
    const chosen = fixture.snapshot.lobby?.teams?.blueWinProb ?? Number.NaN;
    expect(within(receipt).getByText(barSentence(chosen))).toBeInTheDocument();
    expect(screen.queryByText(KICKOFF_TEAMS_CHANGED)).toBeNull();
    // The viewer: their side in words on the middle screen, their lane on their own panel.
    expect(within(middle()).getByText(/You’re on Blue\./)).toBeInTheDocument();
    expect(wing(NAME_ROW_BLUE)).toContainElement(myPanel());
    expect(within(myPanel()).getByText('Support')).toBeInTheDocument();
    expect(rolesOn('Blue team')).toHaveLength(5);
    expect(rolesOn('Red team')).toHaveLength(5);
    expect(sideOf(VIEWER_PUUID)).toBe('Blue team');
  });

  it('rolled on swapped sides: the teams on their real sides, the odds turned round, roles kept', () => {
    const fixture = fixtureOf('in-game-swapped');
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
    const chosen = fixture.snapshot.lobby?.teams?.blueWinProb ?? Number.NaN;
    expect(within(receipt).getByText(barSentence(1 - chosen))).toBeInTheDocument();
    expect(sideOf(VIEWER_PUUID)).toBe('Red team');
    // The side the game started on, not the split's: said in words, and their panel is on that wing.
    expect(within(middle()).getByText(/You’re on Red\./)).toBeInTheDocument();
    expect(middle().textContent).not.toMatch(/on Blue/);
    expect(wing(NAME_ROW_RED)).toContainElement(myPanel());
    expect(within(myPanel()).getByText('Support')).toBeInTheDocument();
    expect(rolesOn('Red team')).toHaveLength(5);
  });

  it('custom: the swapped pair on their real sides, the kickoff odds, the new line, no roles', () => {
    const fixture = fixtureOf('in-game-custom');
    const yuki = 'puuid-yuki';
    render(
      <TonightView
        {...fixture}
        group={ORIGINAL_GROUP}
        viewer={{ kind: 'linked', puuid: yuki, isAdmin: false, isMember: true }}
      />,
    );
    expect(h1()).toBe('Game on.');
    const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
    const odds = fixture.snapshot.lobby?.kickoff?.blueWinProb ?? Number.NaN;
    expect(within(receipt).getByText(barSentence(odds))).toBeInTheDocument();
    expect(within(receipt).getByText(KICKOFF_TEAMS_CHANGED)).toBeInTheDocument();
    expect(within(receipt).queryByText(PRE_GAME_TEAMS_CHANGED)).toBeNull();
    expect(screen.queryByRole('region', { name: TITLE_PRE_GAME })).toBeNull();
    // 05-design 13.1: the compact shape, the verdict without the fairest clause, no caption, no disclosure.
    expect(within(receipt).getByText(kickoffOddsSentence(odds))).toBeInTheDocument();
    expect(within(receipt).queryByText(BAR_CAPTION)).toBeNull();
    expect(within(receipt).queryByText(HOW_SUMMARY)).toBeNull();
    expect(screen.queryByText(HOW_SUMMARY)).toBeNull();
    // The one who moved: on blue, with no lane to name, on the stage or on the cards.
    expect(sideOf(yuki)).toBe('Blue team');
    expect(sideOf(VIEWER_PUUID)).toBe('Red team');
    expect(within(middle()).getByText(/You’re on Blue\./)).toBeInTheDocument();
    expect(wing(NAME_ROW_BLUE)).toContainElement(myPanel());
    expect(myPanel().textContent).toBe('Yuki (you)');
    for (const panel of within(stage()).getAllByRole('listitem')) {
      expect(within(panel).queryByText(/^(Top|Jungle|Mid|ADC|Support)$/)).toBeNull();
    }
    expect(rolesOn('Blue team')).toEqual([]);
    expect(rolesOn('Red team')).toEqual([]);
  });

  it('unrolled: Game on (never a count of who is in), no Roll prompt, the existing no-split line', () => {
    const fixture = fixtureOf('in-game-unrolled');
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} viewer={ADMIN_VIEWER} admins={['Lena']} />);
    expect(h1()).toBe('Game on.');
    expect(middle().textContent).not.toMatch(/\d+ in\.|to go|All ten are in|Ten play/);
    expect(screen.queryByRole('list', { name: LEFT_CHAIRS })).toBeNull();
    expect(screen.queryByRole('button', { name: ROLL_LABEL })).toBeNull();
    expect(screen.queryByText(ROLL_HINT)).toBeNull();
    expect(screen.queryByText(/Waiting on/)).toBeNull();
    const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
    expect(within(receipt).getByText(PRE_GAME_NO_SPLIT)).toBeInTheDocument();
    const odds = fixture.snapshot.lobby?.kickoff?.blueWinProb ?? Number.NaN;
    expect(within(receipt).getByText(barSentence(odds))).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Blue team' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Red team' })).toBeInTheDocument();
  });

  it('not rated, custom or unrolled: no bar and no number, the rule line stays', () => {
    for (const key of ['in-game-custom', 'in-game-unrolled'] as const) {
      const { unmount, container } = render(
        <TonightView {...fixtureOf(key, false)} group={ORIGINAL_GROUP} />,
      );
      // 13.1: the line sits inside the `Odds at kickoff` frame, so the page does not jump.
      const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
      expect(within(receipt).getByText(NO_ODDS)).toBeInTheDocument();
      expect(container.querySelector('[data-slot="win-bar"]')).toBeNull();
      expect(within(receipt).queryByText(/%|favored|coin flip|even/i)).toBeNull();
      expect(screen.getByText(/Not rated, so no Rating change\./)).toBeInTheDocument();
      unmount();
    }
  });

  it('no kickoff record: the page is as before (the split, roles and its odds)', () => {
    const fixture = fixtureOf('in-game');
    expect(fixture.snapshot.lobby?.kickoff ?? null).toBeNull();
    render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('Game on.');
    expect(screen.getByRole('region', { name: TITLE_IN_GAME })).toBeInTheDocument();
    // The split's teams: the viewer's panel on the Blue wing with their lane, `Your side` on that card.
    expect(wing(NAME_ROW_BLUE)).toContainElement(myPanel());
    expect(within(myPanel()).getByText('Support')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Blue team' })).getByText(YOUR_SIDE_TAG),
    ).toBeInTheDocument();
    expect(rolesOn('Blue team')).toHaveLength(5);
    expect(rolesOn('Red team')).toHaveLength(5);
  });

  it('a clearly favored custom or unrolled side: no fairest-split clause (the bot did not pick these)', () => {
    for (const key of ['in-game-custom', 'in-game-unrolled'] as const) {
      const fixture = fixtureOf(key);
      const lobby = fixture.snapshot.lobby;
      if (lobby?.kickoff == null) throw new Error('fixture');
      const clear = { ...lobby, kickoff: { ...lobby.kickoff, blueWinProb: 0.8 } };
      const { unmount } = render(
        <TonightView {...fixture} snapshot={{ ...fixture.snapshot, lobby: clear }} group={ORIGINAL_GROUP} />,
      );
      const receipt = screen.getByRole('region', { name: TITLE_IN_GAME });
      expect(within(receipt).getByText('Blue is clearly favored.')).toBeInTheDocument();
      expect(screen.queryByText(/fairest split/)).toBeNull();
      expect(within(receipt).queryByText(BAR_CAPTION)).toBeNull();
      expect(within(receipt).queryByText(HOW_SUMMARY)).toBeNull();
      unmount();
    }
  });

  it('rolled and swapped in game: no disclosure either', () => {
    for (const key of ['in-game-rolled', 'in-game-swapped'] as const) {
      const { unmount } = render(<TonightView {...fixtureOf(key)} group={ORIGINAL_GROUP} />);
      expect(screen.queryByText(HOW_SUMMARY)).toBeNull();
      unmount();
    }
  });

  it('a changed side has no role column; a kept side keeps it (13.2)', () => {
    const { container } = render(<TonightView {...fixtureOf('in-game-custom')} group={ORIGINAL_GROUP} />);
    const rows = container.querySelectorAll('[data-slot="team-card"] li');
    expect(rows.length).toBe(10);
    for (const row of rows) {
      expect(row.className).toContain('grid-cols-[minmax(0,1fr)_auto]');
      expect(row.className).not.toContain('3.25rem');
    }
  });
});

/**
 * M21.7: a finished game on Tonight prints the odds of the teams that played, by the game page's
 * rule (`gameReceiptOf`): the bot's receipt turned round on swapped sides, pre-game odds (the
 * kickoff record's first) when the teams changed after the roll, none on a not-rated changed game.
 * The poster (a rated result) and the finished-not-rated teams block (a remake) both.
 */
describe('finished: the odds of the teams that played (M21.7)', () => {
  type Result = ReturnType<typeof workedResult>;
  const members = workedMembers();
  const teams = workedTeams({ members });
  const p = teams.blueWinProb;
  /** The split's two teams on each other's sides. */
  const swapped = (result: Result): Result => ({
    ...result,
    blue: result.red.map((seat) => ({ ...seat, side: 100 as const })),
    red: result.blue.map((seat) => ({ ...seat, side: 200 as const })),
  });
  /** The first blue and the first red traded after the roll. */
  const traded = (result: Result): Result => {
    const [b0, ...blue] = result.blue;
    const [r0, ...red] = result.red;
    if (b0 === undefined || r0 === undefined) throw new Error('fixture');
    return {
      ...result,
      blue: [{ ...r0, side: 100 as const }, ...blue],
      red: [{ ...b0, side: 200 as const }, ...red],
    };
  };
  const drawWith = (result: Result) => {
    const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
    const view = lobbyView({ status: 'finished', members, teams, result });
    return render(
      <TonightView {...fixture} snapshot={{ ...fixture.snapshot, lobby: view }} group={ORIGINAL_GROUP} />,
    );
  };
  const sideOf = (puuid: string) =>
    ['Blue team', 'Red team'].find((side) =>
      within(screen.getByRole('region', { name: side }))
        .queryAllByRole('link')
        .some((link) => link.getAttribute('href')?.endsWith(`/p/${puuid}`)),
    );

  it('the poster, played as rolled: the split odds, exactly as before', () => {
    drawWith(workedResult({ award: null }));
    const receipt = screen.getByRole('region', { name: TITLE_FINISHED });
    expect(within(receipt).getByText(resultOddsShort(p, 200))).toBeInTheDocument();
  });

  it('the poster, swapped sides: the bot receipt turned round, so red (the split blue) was p', () => {
    drawWith(swapped(workedResult({ award: null, blueWinProb: 1 - p, oddsKind: 'rolled' })));
    const receipt = screen.getByRole('region', { name: TITLE_FINISHED });
    expect(within(receipt).getByText(resultOddsShort(1 - p, 200))).toBeInTheDocument();
    expect(within(receipt).queryByText(resultOddsShort(p, 200))).toBeNull();
  });

  it('the poster, teams changed: pre-game odds at the kickoff number, the teams-changed line', () => {
    drawWith(
      traded(
        workedResult({ award: null, blueWinProb: 0.35, oddsKind: 'pre-game', kickoffBlueWinProb: 0.35 }),
      ),
    );
    expect(screen.queryByRole('region', { name: TITLE_FINISHED })).toBeNull();
    const receipt = screen.getByRole('region', { name: TITLE_PRE_GAME });
    expect(within(receipt).getByText(PRE_GAME_TEAMS_CHANGED)).toBeInTheDocument();
    expect(within(receipt).getByText(resultOddsShort(0.35, 200))).toBeInTheDocument();
  });

  it('the poster, teams changed on a game played not rated: no odds', () => {
    drawWith(
      traded(
        workedResult({
          award: null,
          blueWinProb: null,
          oddsKind: 'none',
          stamp: { rift: true, rated: false, rule: null, check: null },
        }),
      ),
    );
    expect(screen.getByText(NO_ODDS)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: TITLE_FINISHED })).toBeNull();
  });

  describe('the teams block of a game the fold did not rate (a remake)', () => {
    const remake = (result: Result): Result => ({
      ...result,
      rated: false,
      blue: result.blue.map((seat) => ({ ...seat, rAfter: null })),
      red: result.red.map((seat) => ({ ...seat, rAfter: null })),
    });

    it('swapped sides: each team on the side it played, the split receipt turned round', () => {
      const result = remake(swapped(workedResult({ award: null, oddsKind: 'rolled' })));
      drawWith(result);
      expect(sideOf(VIEWER_PUUID)).toBe(
        teams.blue.some((seat) => seat.puuid === VIEWER_PUUID) ? 'Red team' : 'Blue team',
      );
      expect(screen.getAllByText(barSentence(1 - p)).length).toBeGreaterThan(0);
    });

    it("teams changed: the scoreboard's sides and pre-game odds, never the split's teams under its odds", () => {
      const result = remake(
        traded(workedResult({ award: null, oddsKind: 'pre-game', kickoffBlueWinProb: 0.35 })),
      );
      drawWith(result);
      const movedToRed = result.red[0]?.puuid ?? '';
      expect(sideOf(movedToRed)).toBe('Red team');
      expect(screen.getByText(PRE_GAME_TEAMS_CHANGED)).toBeInTheDocument();
      expect(screen.queryAllByText(barSentence(p))).toHaveLength(0);
    });

    it('teams changed, not rated: no odds', () => {
      drawWith(remake(traded(workedResult({ award: null, oddsKind: 'none' }))));
      expect(screen.getByText(NO_ODDS)).toBeInTheDocument();
    });
  });

  describe('a real remake (300 s or less) is no result', () => {
    const short = (result: Result): Result => ({
      ...result,
      durationS: 240,
      rated: false,
      award: null,
      blue: result.blue.map((seat) => ({ ...seat, rBefore: null, rAfter: null })),
      red: result.red.map((seat) => ({ ...seat, rBefore: null, rAfter: null })),
    });

    it('teams block: Remake, the teams that played, no winner and no receipt', () => {
      drawWith(short(swapped(workedResult({ oddsKind: 'rolled' }))));
      expect(h1()).toBe('Remake.');
      expect(within(middle()).getByText('No result, so no Rating change.')).toBeInTheDocument();
      // No winner on the stage either: no side is lit as the winner, and no panel has a change.
      expect(stage().querySelectorAll('[data-fill="blue"], [data-fill="red"]')).toHaveLength(0);
      expect(stage().textContent).not.toMatch(/[+−]\d/);
      expect(sideOf(VIEWER_PUUID)).toBe(
        teams.blue.some((seat) => seat.puuid === VIEWER_PUUID) ? 'Red team' : 'Blue team',
      );
      expect(screen.queryByRole('region', { name: TITLE_FINISHED })).toBeNull();
      // Only the tape's earlier games say who won.
      const tape = screen.getByRole('region', { name: TAPE_TITLE });
      expect(screen.queryAllByText(/ won\b/).every((line) => tape.contains(line))).toBe(true);
      expect(screen.queryByText(NO_ODDS)).toBeNull();
    });

    it('no stored split (unrolled): the poster with no winner, no Won tag, no receipt', () => {
      const { connection: _c, ...fixture } = tonightStateFixture('finished', { now: NOW });
      const view = lobbyView({ status: 'finished', members, teams: null, result: short(workedResult()) });
      render(
        <TonightView {...fixture} snapshot={{ ...fixture.snapshot, lobby: view }} group={ORIGINAL_GROUP} />,
      );
      expect(h1()).toBe('Remake.');
      expect(within(middle()).getByText('No result, so no Rating change.')).toBeInTheDocument();
      expect(screen.queryByText('Won')).toBeNull();
      expect(stage().textContent).not.toMatch(/\b(won|lost|took it)\b/i);
      expect(stage().querySelectorAll('[data-fill="blue"], [data-fill="red"]')).toHaveLength(0);
      expect(screen.queryByRole('region', { name: TITLE_FINISHED })).toBeNull();
      expect(screen.queryByText(NO_ODDS)).toBeNull();
    });
  });
});

/**
 * M21.13: while balanced, a viewer the client has on the other side from the split reads where to move
 * (`Move to Blue in the client lobby.`), set strong under the sentence that names their seat; the region
 * link follows the side they sit on (M21.9). Theo (the viewer) is the split's Blue support.
 */
describe('balanced on the wrong side: the line says where to move (M21.13)', () => {
  const MOVE = /^Move to (Blue|Red) in the client lobby\.$/;
  const sitting = (key: TonightStateKey, theo: 100 | 200 | null) => {
    const { connection: _c, ...fixture } = tonightStateFixture(key, { now: NOW, rule: 'region' });
    const lobby = fixture.snapshot.lobby;
    if (lobby === null || lobby.teams === null) throw new Error('fixture');
    const teams = seatedOnTheirSides(lobby.teams, { [VIEWER_PUUID]: theo });
    if (!teams.blue.some((seat) => seat.puuid === VIEWER_PUUID)) throw new Error('Theo is not on blue');
    return { ...fixture, snapshot: { ...fixture.snapshot, lobby: { ...lobby, teams } } };
  };

  it('on the wrong side: their seat, where to move, and the region of the side they sit on', () => {
    render(<TonightView {...sitting('balanced', 200)} group={ORIGINAL_GROUP} />);
    // The seat is the split's, and so is the wing their panel is on.
    expect(h1()).toBe('You’re Blue support.');
    expect(wing(NAME_ROW_BLUE)).toContainElement(myPanel());
    // The one thing they have to do, set strong, on the middle screen and nowhere else.
    const move = within(middle()).getByText('Move to Blue in the client lobby.');
    expect(move).toHaveAttribute('data-strong');
    expect(screen.getAllByText(MOVE)).toHaveLength(1);
    // Sitting on Red, Red's pool is theirs to look at (M21.9).
    expect(within(middle()).getByRole('link', { name: 'Noxus for support' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ionia for support' })).toBeNull();
  });

  it('on the right side, or with no side known: no instruction', () => {
    const right = render(<TonightView {...sitting('balanced', 100)} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('You’re Blue support.');
    expect(screen.queryByText(MOVE)).toBeNull();
    expect(within(middle()).getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
    right.unmount();
    render(<TonightView {...sitting('balanced', null)} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('You’re Blue support.');
    expect(screen.queryByText(MOVE)).toBeNull();
    expect(within(middle()).getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
  });

  it('the next lobby post that moves them takes the instruction away, with no refresh', () => {
    const view = render(<TonightView {...sitting('balanced', 200)} group={ORIGINAL_GROUP} />);
    expect(within(middle()).getByText(MOVE)).toBeInTheDocument();
    view.rerender(<TonightView {...sitting('balanced', 100)} group={ORIGINAL_GROUP} />);
    expect(screen.queryByText(MOVE)).toBeNull();
    expect(within(middle()).getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
  });

  it('members not in the split and visitors see no change wherever Theo sits', () => {
    const others = [
      { kind: 'linked', puuid: 'puuid-nobody', isAdmin: false, isMember: true } as const,
      ANON_VIEWER,
    ];
    for (const viewer of others) {
      const view = render(
        <TonightView {...sitting('balanced', 200)} viewer={viewer} group={ORIGINAL_GROUP} />,
      );
      expect(h1()).toBe('Teams are in.');
      expect(within(stage()).queryByText('(you)')).toBeNull();
      expect(view.container.textContent).not.toMatch(/Move to/);
      // The general side line under the cards is unchanged, and it is the only instruction.
      expect(screen.getByText(SIDE_LINE_AUTO)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('in game: no instruction (the kickoff side, M21.5)', () => {
    render(<TonightView {...sitting('in-game', 200)} group={ORIGINAL_GROUP} />);
    expect(h1()).toBe('Game on.');
    expect(document.body.textContent).not.toMatch(/Move to/);
  });
});
