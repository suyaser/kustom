import { act, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { championLane } from '@/lib/champs/lanes';
import { regionName } from '@/lib/champs/regions';
import { NOT_RATED_RESULT_LINE, resultModeLines } from '@/lib/discord/modeLines';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { LANE_ORDER } from '@/lib/laneOrder';
import { modeCardView } from '@/lib/mode/card';
import { championTable, regionIds } from '@/lib/mode/champions';
import { applyModeRow, noteThisGame, resetModeStoreForTests } from '@/lib/mode/clientStore';
import { MODE_NOW_NORMAL_BODY } from '@/lib/mode/copy';
import {
  MIRROR_HOST_FILLING_LINE,
  MIRROR_HOST_IDLE_LINE,
  MIRROR_HOST_LEAD,
  mirrorStatus,
} from '@/lib/mode/ruleCopy';
import { fearlessCounts } from '@/lib/mode/view';
import { seatedOnTheirSides } from '@/lib/testing/tonightFixtures';
import { Announcer } from '../_tonight/Announcer';
import {
  ADMIN_VIEWER,
  ANON_VIEWER,
  demoPool,
  fixtureCheck,
  MEMBER_VIEWER,
  type TonightFixtureOptions,
  type TonightStateKey,
  tonightStateFixture,
  VIEWER_PUUID,
} from '../_tonight/fixtures';
import { TonightView } from '../_tonight/TonightView';
import { ModePanelBody } from './ModePanelBody';
import { ruleLineOf } from './RuleLine';
import { SpinReveal } from './SpinReveal';

/**
 * M15.5: the rules on Tonight, by role and text. The card per state and per rule, the host line,
 * the poster's line, the controls only for admins, the Spin reveal, and the panels.
 */

const NOW = Date.parse('2026-09-08T20:30:00.000Z');

function draw(key: TonightStateKey, options: TonightFixtureOptions = {}, viewer = MEMBER_VIEWER) {
  const { connection: _c, ...fixture } = tonightStateFixture(key, { now: NOW, ...options });
  return render(<TonightView {...fixture} viewer={viewer} group={ORIGINAL_GROUP} />);
}
const card = () => screen.getByRole('region', { name: /^Mode / });
/** The hall's middle screen (M24): the page's sentence and the one or two lines under it. */
const middle = () => document.querySelector('[data-slot="stage"] [data-screen="C"]') as HTMLElement;
/** The lines under the sentence, as they read. */
const lines = () => [...middle().querySelectorAll('p')].map((line) => (line.textContent ?? '').trim());

afterEach(() => {
  vi.useRealTimers();
});

describe('the card per state, class wars', () => {
  it('idle: title, Not rated, the rule, the one-game line and See the tanks', () => {
    draw('idle', { rule: 'class:Tank' });
    const c = within(card());
    expect(c.getByRole('heading', { name: 'Class wars' })).toBeInTheDocument();
    expect(c.getByText('Not rated')).toBeInTheDocument();
    expect(card().textContent).toMatch(/Tanks only · \d+ open/);
    // Before Roll the card is the next game's (M20.10 design round 1).
    expect(c.getByText('For the next game only. Then back to Fearless.')).toBeInTheDocument();
    expect(c.getByRole('link', { name: /See the tanks/ })).toHaveAttribute('href', '/g/customs/mode');
  });

  it('under standing Normal the status has no count', () => {
    draw('idle', { rule: 'class:Tank', mode: 'normal' });
    expect(within(card()).getByText('Tanks only')).toBeInTheDocument();
    expect(within(card()).getByText('For the next game only. Then back to Normal.')).toBeInTheDocument();
  });

  it('filling: lane tiles with the class count per lane', () => {
    draw('filling', { rule: 'class:Tank', mode: 'normal' });
    expect(within(card()).getByRole('link', { name: 'top 18' })).toHaveAttribute(
      'href',
      '/g/customs/mode?lane=top',
    );
    expect(within(card()).getByRole('link', { name: 'adc 0' })).toBeInTheDocument();
  });

  it('balanced: your lane and the middle screen say tanks for support', () => {
    draw('balanced', { rule: 'class:Tank', mode: 'normal' });
    expect(within(card()).getByText('11 tanks')).toBeInTheDocument();
    expect(within(middle()).getByRole('link', { name: 'Tanks for support' })).toHaveAttribute(
      'href',
      '/g/customs/mode?lane=support',
    );
    // The rule this game is locked to, with Rated, under the sentence.
    expect(lines()).toContain('This game: Class wars, tanks only. Not rated.');
  });

  it('in game: This game: tanks only.', () => {
    draw('in-game', { rule: 'class:Tank' });
    expect(within(card()).getByText('This game: tanks only.')).toBeInTheDocument();
    expect(within(card()).queryByText("This game's ten join the ban list when it ends.")).toBeNull();
  });

  it('finished: the card is back on the standing mode, the middle screen carries the line', () => {
    draw('finished', { rule: 'class:Tank' });
    expect(within(card()).getByRole('heading', { name: 'Fearless' })).toBeInTheDocument();
    const line = within(middle()).getByText("Tanks only: Blue kept the rule. Red: Jinx isn't a tank.");
    // The rule line says who kept the rule; why no Rating moved is its own sentence, never folded in.
    expect(line).not.toHaveTextContent('Not rated');
    expect(screen.getAllByText("Tanks only: Blue kept the rule. Red: Jinx isn't a tank.")).toHaveLength(1);
  });

  // M15.5 (R4, design round 1): a rule game played not rated is a result with no Rating change, and the
  // page says so in its own sentence, once. A page that prints `You lost.` and no number owes the reason.
  it('finished, a rule game played not rated: the page says why no Rating moved, once', () => {
    draw('finished', { rule: 'class:Tank' });
    expect(screen.getAllByText('Not rated, so no Rating change.')).toHaveLength(1);
  });

  it('in game, a game locked not rated says so on the middle screen, never the rated sentence', () => {
    draw('in-game', { rule: 'class:Tank' });
    expect(within(middle()).getByText(/Not rated, so no Rating change\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Ratings move when it ends.');
  });

  it('in game with a kickoff record, a seated viewer reads their side and still that the game is not rated', () => {
    draw('in-game-rolled', { rule: 'class:Tank' });
    expect(within(middle()).getByText(/You’re on Blue\./)).toBeInTheDocument();
    expect(lines().join(' ')).toMatch(/Not rated\./);
    expect(document.body.textContent).not.toContain('Ratings move when it ends.');
  });

  it('a Normal game switched to not rated: a result, no deltas, Ratings unchanged, the middle screen says so', () => {
    draw('finished', { mode: 'normal', rated: false });
    // No rule, so no rule line: who took it, then why nothing moved.
    expect(lines()).toEqual(['Red took it in 34 minutes.', 'Not rated, so no Rating change.']);
    expect(screen.getAllByText('Not rated, so no Rating change.')).toHaveLength(1);
    // The sentence is about the viewer and has no number in it, and no panel has one either.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^You lost\.$/);
    expect(document.querySelector('[data-slot="stage"]')?.textContent).not.toMatch(/[+−]\d/);
    // No signed delta anywhere on the team cards: nobody moved.
    const teams = screen
      .getAllByRole('region')
      .filter((r) => /^(Blue|Red)\b/i.test(r.getAttribute('aria-label') ?? ''));
    for (const team of teams) expect(team.textContent ?? '').not.toMatch(/[+−-]\d+/);
  });
});

describe('region wars and mirror match', () => {
  it('before Roll: its pair, as after Roll (M20 D9), and See both pools; no lobby needed', () => {
    for (const key of ['empty', 'idle', 'filling'] as const) {
      const view = draw(key, { rule: 'region' });
      const c = within(card());
      expect(c.getByRole('heading', { name: 'Region wars' })).toBeInTheDocument();
      expect(c.getByText('BLUE')).toBeInTheDocument();
      expect(c.getByText('Ionia')).toBeInTheDocument();
      expect(c.getByText('Noxus')).toBeInTheDocument();
      expect(c.queryByText(/drawn when teams are rolled/)).toBeNull();
      expect(c.getByRole('link', { name: /See both pools/ })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('after Roll: BLUE Ionia vs RED Noxus, your side’s region for your lane', () => {
    draw('balanced', { rule: 'region' });
    const c = within(card());
    expect(c.getByText('BLUE')).toBeInTheDocument();
    expect(c.getAllByText('Ionia').length).toBeGreaterThan(0);
    expect(c.getAllByText('Noxus').length).toBeGreaterThan(0);
    // Theo sits on blue in this split.
    expect(screen.getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
    draw('in-game', { rule: 'region' });
    expect(screen.getByText('This game: Ionia vs Noxus.')).toBeInTheDocument();
  });

  describe('M21.9: after Roll the region follows the side the viewer is on', () => {
    /** Balanced region wars (Ionia vs Noxus); Theo's split seat is blue, the client has him at `theo`. */
    const balancedAt = (theo: 100 | 200 | null, viewer = MEMBER_VIEWER) => {
      const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW, rule: 'region' });
      const lobby = fixture.snapshot.lobby;
      if (lobby === null || lobby.teams === null) throw new Error('fixture');
      const teams = seatedOnTheirSides(lobby.teams, { [VIEWER_PUUID]: theo });
      if (!teams.blue.some((seat) => seat.puuid === VIEWER_PUUID)) throw new Error('Theo is not on blue');
      const snapshot = { ...fixture.snapshot, lobby: { ...lobby, teams } };
      return render(<TonightView {...fixture} snapshot={snapshot} viewer={viewer} group={ORIGINAL_GROUP} />);
    };

    it("a blue seat still sitting on red sees Red's region as theirs, then Blue's after moving", () => {
      const sitting = balancedAt(200);
      expect(card().textContent).toMatch(/support·Noxus/);
      expect(screen.getByRole('link', { name: 'Noxus for support' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Ionia for support' })).toBeNull();
      sitting.unmount();
      // The next lobby post has him on blue: the region follows.
      balancedAt(100);
      expect(card().textContent).toMatch(/support·Ionia/);
      expect(screen.getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
    });

    it('no side known: the split side, as before', () => {
      balancedAt(null);
      expect(screen.getByRole('link', { name: 'Ionia for support' })).toBeInTheDocument();
    });

    it("visitors see the same card wherever the viewer's seat sits", () => {
      const sitting = balancedAt(200, ANON_VIEWER);
      const before = card().innerHTML;
      sitting.unmount();
      balancedAt(100, ANON_VIEWER);
      expect(card().innerHTML).toBe(before);
    });
  });

  it("no draw at Roll: the card says the rule didn't apply", () => {
    draw('balanced', { rule: 'region', noDraw: true });
    expect(within(card()).getByText(/Region wars didn't apply to this game/)).toBeInTheDocument();
  });

  it("M20 D11: Roll's short-pair notice shows on this lobby's card until the game starts", () => {
    const line = 'Targon vs Zaun ran short after the bans, so Roll drew Ionia vs Noxus.';
    const { connection: _c, ...fixture } = tonightStateFixture('balanced', { now: NOW, rule: 'region' });
    const lobbyId = fixture.snapshot.lobby?.id ?? '';
    resetModeStoreForTests();
    const view = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(within(card()).queryByText(line)).toBeNull();
    act(() => noteThisGame(ORIGINAL_GROUP.id, lobbyId, line));
    expect(within(card()).getByText(line)).toBeInTheDocument();
    view.unmount();
    // In game: the picks are made, the notice has done its job.
    draw('in-game', { rule: 'region' });
    expect(within(card()).queryByText(line)).toBeNull();
    resetModeStoreForTests();
  });

  it('mirror: rated, the status, How it works', () => {
    draw('idle', { rule: 'mirror' });
    expect(within(card()).getByText('Rated')).toBeInTheDocument();
    // M15.14: the fixture's night is Fearless, so the status carries the pool's open count.
    expect(card().textContent).toMatch(/Same champion as your lane opponent · \d+ open/);
    expect(within(card()).getByRole('link', { name: /How it works/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Host: open a Blind Pick/);
  });

  it('filling with mirror next: the host line says what to do if this lobby is Draft Pick (QA fix 2026-10-04)', () => {
    const filling = draw('filling', { rule: 'mirror' });
    expect(screen.getByText(MIRROR_HOST_LEAD, { selector: 'b' })).toBeInTheDocument();
    expect(document.body.textContent).toContain(MIRROR_HOST_FILLING_LINE);
    expect(document.body.textContent).toContain(
      'Mirror match next. It needs a Blind Pick lobby. If this one is Draft Pick, the host opens a Blind Pick custom in League and everyone moves to it.',
    );
    filling.unmount();
    // Not for anyone with no linked account.
    const anon = draw('filling', { rule: 'mirror' }, ANON_VIEWER);
    expect(document.body.textContent).not.toContain(MIRROR_HOST_LEAD);
    anon.unmount();
    // Another rule while filling: no line.
    const tanks = draw('filling', { rule: 'class:Tank' });
    expect(document.body.textContent).not.toContain(MIRROR_HOST_LEAD);
    tanks.unmount();
  });

  it('M22.11: idle with mirror next: the host opens a Blind Pick custom', () => {
    const idle = draw('idle', { rule: 'mirror' });
    expect(screen.getByText(MIRROR_HOST_LEAD, { selector: 'b' })).toBeInTheDocument();
    expect(document.body.textContent).toContain(MIRROR_HOST_IDLE_LINE);
    expect(document.body.textContent).toContain(
      'Mirror match next. The host opens a Blind Pick custom in League.',
    );
    expect(document.body.textContent).not.toContain(MIRROR_HOST_FILLING_LINE);
    expect(screen.queryByRole('button', { name: /lobby/i })).toBeNull();
    idle.unmount();
    // Not for a signed-out visitor, and not for another rule.
    const anon = draw('idle', { rule: 'mirror' }, ANON_VIEWER);
    expect(document.body.textContent).not.toContain(MIRROR_HOST_LEAD);
    anon.unmount();
    draw('idle', { rule: 'class:Tank' });
    expect(document.body.textContent).not.toContain(MIRROR_HOST_LEAD);
  });

  it('a mirror game posts its lane line and rates', () => {
    draw('finished', { rule: 'mirror' });
    expect(screen.getByText('Mirror match: kept in 4 lanes. Mid: Ahri vs Syndra.')).toBeInTheDocument();
    expect(screen.queryByText('Not rated, so no Rating change.')).toBeNull();
  });
});

describe('M15.14: mirror match on a Fearless night shows the Fearless pool', () => {
  const openOf = (pool = demoPool(false)) => fearlessCounts(pool);

  it('pending or locked, the status reads the open count', () => {
    const idle = draw('idle', { rule: 'mirror' });
    expect(card().textContent).toContain(mirrorStatus(openOf().open));
    idle.unmount();
    draw('balanced', { rule: 'mirror' });
    expect(card().textContent).toContain(mirrorStatus(openOf().open));
  });

  it('filling: the five lane tiles with the Fearless open count per lane', () => {
    draw('filling', { rule: 'mirror' });
    const laneOpen = openOf().laneOpen;
    expect(within(card()).getByRole('link', { name: `top ${laneOpen.top}` })).toHaveAttribute(
      'href',
      '/g/customs/mode?lane=top',
    );
    expect(within(card()).getByRole('link', { name: `support ${laneOpen.support}` })).toBeInTheDocument();
  });

  it("balanced, seated: Your lane support · n open, and What's open for support", () => {
    draw('balanced', { rule: 'mirror' });
    const c = within(card());
    expect(c.getByText('Your lane')).toBeInTheDocument();
    expect(c.getByText(`${openOf().laneOpen.support} open`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "What's open for support" })).toHaveAttribute(
      'href',
      '/g/customs/mode?lane=support',
    );
  });

  it("in game: this game's champions join the ban list, not the ten", () => {
    draw('in-game', { rule: 'mirror' });
    expect(
      within(card()).getByText("This game's champions join the ban list when it ends."),
    ).toBeInTheDocument();
    expect(within(card()).queryByText("This game's ten join the ban list when it ends.")).toBeNull();
  });

  it('finished: Banned next game lists each champion the mirror game locked once', () => {
    draw('finished', { rule: 'mirror' });
    const c = within(card());
    expect(c.getByText('Banned next game')).toBeInTheDocument();
    const banned = demoPool(true, 1).champions.filter((one) => one.gameId === 'game-1');
    expect(banned).toHaveLength(5);
    for (const champion of banned) expect(c.getAllByText(champion.name)).toHaveLength(1);
  });

  it('a mirror game on a Normal night is unchanged', () => {
    const idle = draw('idle', { rule: 'mirror', mode: 'normal' });
    expect(within(card()).getByText('Same champion as your lane opponent')).toBeInTheDocument();
    idle.unmount();
    const filling = draw('filling', { rule: 'mirror', mode: 'normal' });
    expect(within(card()).queryByRole('link', { name: /^top \d+$/ })).toBeNull();
    filling.unmount();
    const balanced = draw('balanced', { rule: 'mirror', mode: 'normal' });
    expect(within(card()).queryByText('Your lane')).toBeNull();
    expect(screen.queryByRole('link', { name: /What's open for/ })).toBeNull();
    balanced.unmount();
    draw('in-game', { rule: 'mirror', mode: 'normal' });
    expect(within(card()).queryByText(/join the ban list/)).toBeNull();
  });
});

describe('M15.15: a not-rated game never promises bans', () => {
  const NOT_RATED_IN_GAME = "This game isn't rated, so it bans nothing.";
  const NOT_RATED_FINISHED = 'Not rated, so this game banned nothing.';
  const TEN = "This game's ten join the ban list when it ends.";

  it('Rated off on Fearless, in game: bans nothing, never the ten', () => {
    draw('in-game', { rated: false });
    const c = within(card());
    expect(c.getByRole('heading', { name: 'Fearless' })).toBeInTheDocument();
    expect(c.getByText(NOT_RATED_IN_GAME)).toBeInTheDocument();
    expect(c.queryByText(TEN)).toBeNull();
  });

  it('Rated off on Fearless, in game: the middle screen and the card agree it is not rated', () => {
    draw('in-game', { rated: false });
    expect(within(middle()).getByText(/Not rated, so no Rating change\./)).toBeInTheDocument();
    expect(within(card()).getByText('Not rated')).toBeInTheDocument();
    expect(within(card()).getByText(NOT_RATED_IN_GAME)).toBeInTheDocument();
  });

  it('Rated off on Fearless, finished: the sentence sits where Banned next game would be', () => {
    draw('finished', { rated: false });
    const c = within(card());
    expect(c.getByText(NOT_RATED_FINISHED)).toBeInTheDocument();
    expect(c.queryByText('Banned next game')).toBeNull();
    // It leads the card, before the next game's row.
    const head = c.getByText('Next game');
    expect(
      c.getByText(NOT_RATED_FINISHED).compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('region wars not drawn at Roll, in game: the Fearless game it fell back to is rated as the moved switch says (M20 D6 (d))', () => {
    // The listed parity change: it used to stay not rated; now the standing default (rated) bans.
    const fell = draw('in-game', { rule: 'region', noDraw: true });
    const c = within(card());
    expect(c.getByText(/Region wars didn't apply to this game/)).toBeInTheDocument();
    expect(c.getByText(TEN)).toBeInTheDocument();
    fell.unmount();
    // Rated switched off before Roll moved with it: that game bans nothing.
    draw('in-game', { rule: 'region', noDraw: true, rated: false });
    expect(within(card()).getByText(NOT_RATED_IN_GAME)).toBeInTheDocument();
    expect(within(card()).queryByText(TEN)).toBeNull();
  });

  it('a not-rated rule game on Fearless keeps its rule line and adds that it bans nothing', () => {
    draw('in-game', { rule: 'class:Tank' });
    expect(within(card()).getByText('This game: tanks only.')).toBeInTheDocument();
    expect(within(card()).getByText(NOT_RATED_IN_GAME)).toBeInTheDocument();
    draw('in-game', { rule: 'mirror', rated: false });
    expect(screen.queryByText("This game's champions join the ban list when it ends.")).toBeNull();
  });

  it('balanced with an empty pool and Rated off: no promise of next-game bans', () => {
    draw('balanced', { rated: false, pool: 'empty' });
    const c = within(card());
    expect(
      c.getByText(
        "Nothing banned yet, so every champion is open. This game isn't rated, so it bans nothing.",
      ),
    ).toBeInTheDocument();
    expect(c.queryByText(/banned next game\.$/)).toBeNull();
  });

  it('rated Fearless is unchanged: the ten, then Banned next game', () => {
    const inGame = draw('in-game');
    expect(within(card()).getByText(TEN)).toBeInTheDocument();
    expect(within(card()).queryByText(NOT_RATED_IN_GAME)).toBeNull();
    inGame.unmount();
    draw('finished');
    expect(within(card()).getByText('Banned next game')).toBeInTheDocument();
    expect(within(card()).queryByText(NOT_RATED_FINISHED)).toBeNull();
  });

  it('the finished card heads its row Next game, so its Rated chip is the next game’s', () => {
    const finished = draw('finished', { rated: false });
    expect(within(card()).getByText('Next game')).toBeInTheDocument();
    expect(within(card()).getByText('Rated')).toBeInTheDocument();
    finished.unmount();
    for (const key of ['idle', 'balanced', 'in-game'] as const) {
      const other = draw(key);
      expect(within(card()).queryByText('Next game')).toBeNull();
      other.unmount();
    }
  });
});

describe('who gets controls', () => {
  it('admins get the select, Spin and Rated; after Roll, the Next game picker; members and visitors none', async () => {
    const admin = draw('in-game', { rule: 'class:Tank', queued: 'class:Mage' }, ADMIN_VIEWER);
    expect(await screen.findByRole('button', { name: 'Spin' })).toBeInTheDocument();
    // 05-design 8.3.1: the picker says it; no bold `Next game: …` line in the foot.
    expect(screen.getByRole('combobox', { name: 'Next game' })).toHaveValue('class:Mage');
    expect(screen.getByText('Changes apply from the next game.')).toBeInTheDocument();
    admin.unmount();
    for (const viewer of [MEMBER_VIEWER, ANON_VIEWER]) {
      const other = draw('idle', { rule: 'class:Tank' }, viewer);
      expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
      expect(screen.queryByRole('switch')).toBeNull();
      expect(screen.queryByText('Next game: Mages only.')).toBeNull();
      other.unmount();
    }
  });
});

describe("M14's switched-off note after a rule game", () => {
  it("shows from an admin's switch this page heard, never from a render's updated_at (M20.8)", () => {
    // Roll, the hand-backs and a live game's record all move `group_modes.updated_at` since
    // M20.7, so a render cannot tell an admin's switch from them: a page opened after the switch
    // shows no note.
    const { connection: _c, ...fixture } = tonightStateFixture('filling', {
      now: NOW,
      mode: 'normal',
      normalJustNow: true,
    });
    const opened = render(<TonightView {...fixture} group={ORIGINAL_GROUP} />);
    expect(screen.queryByText(MODE_NOW_NORMAL_BODY)).toBeNull();
    opened.unmount();
    // A page on Fearless hears the admin's write that moves the row to Normal: the note shows.
    resetModeStoreForTests();
    const { connection: _f, ...fearless } = tonightStateFixture('filling', { now: NOW, mode: 'fearless' });
    render(<TonightView {...fearless} group={ORIGINAL_GROUP} />);
    expect(screen.queryByText(MODE_NOW_NORMAL_BODY)).toBeNull();
    act(() => {
      applyModeRow(ORIGINAL_GROUP.id, {
        row: { standing: 'normal', pending: null, rated: null },
        updatedAt: new Date(NOW - 60_000).toISOString(),
      });
    });
    expect(screen.getByText(MODE_NOW_NORMAL_BODY)).toBeInTheDocument();
    resetModeStoreForTests();
  });

  it('the announcer says the rule is done instead', () => {
    const before = {
      standing: 'normal' as const,
      pending: { id: 'class' as const, tag: 'Tank' as const },
      nextRated: false,
      lockedRule: { id: 'class' as const, tag: 'Tank' as const },
      locked: true,
      lobbyStatus: 'in_game',
    };
    const { rerender } = render(<Announcer text="" mode="normal" speech={before} />);
    rerender(
      <Announcer
        text=""
        mode="normal"
        speech={{
          standing: 'normal',
          pending: null,
          nextRated: true,
          lockedRule: null,
          locked: false,
          lobbyStatus: 'finished',
        }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent("This game's rule is done. Back to Normal.");
  });
});

describe('the Spin reveal', () => {
  const labels = { 'class:Tank': 'Tanks only', region: 'Region wars' };
  const TANKS = { id: 'class', tag: 'Tank' } as const;
  const ZAUN = { id: 'region', blue: 'zaun', red: 'noxus' } as const;
  const spin = (rule: string, source: 'local' | 'broadcast' = 'local') =>
    act(() => {
      window.dispatchEvent(new CustomEvent('kustom:spin-reveal', { detail: { rule, source } }));
    });
  const reveal = () => document.querySelector('[data-slot="spin-reveal"]');
  const reduced = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));

  afterEach(() => vi.unstubAllGlobals());

  it("reduced motion: the admin's own result at once once the card agrees, said by the announcer", () => {
    reduced();
    render(
      <>
        <Announcer text="" mode="fearless" />
        <SpinReveal labels={labels} pending={TANKS}>
          <span>Tanks only</span>
        </SpinReveal>
      </>,
    );
    spin('class:Tank');
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
    expect(screen.getByRole('status')).toHaveTextContent('Spin says: Tanks only.');
  });

  it('with motion: cycles for at most 1.5 s and lands on the same result', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    render(<SpinReveal labels={labels} pending={ZAUN} />);
    spin('region');
    expect(screen.queryByText('Spin says: Region wars.')).toBeNull();
    act(() => vi.advanceTimersByTime(1_500));
    expect(screen.getByText('Spin says: Region wars.')).toBeInTheDocument();
  });

  it('ignores a rule it does not know', () => {
    render(<SpinReveal labels={labels} pending={null} />);
    spin('class:Fighter');
    expect(reveal()).toBeNull();
  });

  it('a forged broadcast for a rule that is not pending: no reveal, no announcement', () => {
    vi.useFakeTimers();
    reduced();
    const view = render(
      <>
        <Announcer text="" mode="fearless" />
        <SpinReveal labels={labels} pending={ZAUN} />
      </>,
    );
    spin('class:Tank', 'broadcast');
    expect(reveal()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('');
    // Long after, a refresh that still does not name it plays nothing either.
    act(() => vi.advanceTimersByTime(10_000));
    view.rerender(
      <>
        <Announcer text="" mode="fearless" />
        <SpinReveal labels={labels} pending={TANKS} />
      </>,
    );
    expect(reveal()).toBeNull();
  });

  it('a matching broadcast before the refresh: revealed once the refresh confirms it', () => {
    reduced();
    const view = render(<SpinReveal labels={labels} pending={null} />);
    spin('class:Tank', 'broadcast');
    expect(reveal()).toBeNull();
    view.rerender(<SpinReveal labels={labels} pending={TANKS} />);
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
  });

  it("M19.13: the admin's own Spin plays the route's answer at once (local); then the status is back", () => {
    vi.useFakeTimers();
    reduced();
    const view = render(
      <SpinReveal labels={labels} pending={null}>
        <span>Every champion is open.</span>
      </SpinReveal>,
    );
    // The controls put the answer in the client mode store and dispatch `local` in the same tick,
    // before the card's `pendingKey` has re-rendered: it still plays, with no wait for a row.
    spin('class:Tank', 'local');
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
    view.rerender(
      <SpinReveal labels={labels} pending={TANKS}>
        <span>Tanks only</span>
      </SpinReveal>,
    );
    // In the status slot: the landing replaces the status line, no box of its own.
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
    expect(screen.queryByText('Tanks only')).toBeNull();
    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.getByText('Tanks only')).toBeInTheDocument();
  });

  it('hides what would spoil the result while it cycles, and shows it again on landing (design round 2)', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { container, unmount } = render(
      <section data-slot="mode-card">
        <span data-spin-hide="">Class wars</span>
        <SpinReveal labels={labels} pending={TANKS}>
          <span>Tanks only</span>
        </SpinReveal>
      </section>,
    );
    const card = container.querySelector('[data-slot="mode-card"]') as HTMLElement;
    expect(card).not.toHaveAttribute('data-spin-cycling');
    spin('class:Tank');
    act(() => vi.advanceTimersByTime(300));
    expect(card).toHaveAttribute('data-spin-cycling');
    act(() => vi.advanceTimersByTime(1_200));
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
    expect(card).not.toHaveAttribute('data-spin-cycling');
    spin('class:Tank');
    act(() => vi.advanceTimersByTime(300));
    unmount();
    expect(card).not.toHaveAttribute('data-spin-cycling');
  });

  it("region wars: a broadcast names the card's pair, never the broadcast's (M20.8 acceptance 6)", () => {
    reduced();
    render(<SpinReveal labels={labels} pending={ZAUN} />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent('kustom:spin-reveal', {
          detail: { rule: 'region', source: 'broadcast', blue: 'targon', red: 'ionia' },
        }),
      );
    });
    expect(reveal()).toHaveTextContent('Spin says: Region wars. Blue: Zaun · Red: Noxus.');
  });

  it('a matching broadcast after the refresh: revealed', () => {
    reduced();
    render(<SpinReveal labels={labels} pending={TANKS} />);
    spin('class:Tank', 'broadcast');
    expect(reveal()).toHaveTextContent('Spin says: Tanks only.');
  });
});

describe('the poster line', () => {
  it('equals the line the result post builds for the same verdict', () => {
    for (const rule of ['class:Tank', 'region', 'mirror'] as const) {
      const mode =
        rule === 'class:Tank'
          ? ({ id: 'class', tag: 'Tank' } as const)
          : rule === 'region'
            ? ({ id: 'region', blue: 'ionia', red: 'noxus' } as const)
            : ({ id: 'mirror' } as const);
      const check = fixtureCheck(mode.id === 'class' ? mode : { id: mode.id });
      const rated = mode.id === 'mirror';
      // The stage prints the check line; `Not rated, so no Rating change.` is its own sentence (round 1).
      const line = ruleLineOf({ rule: mode, rated, rift: true, check });
      expect([line]).toEqual(
        resultModeLines({ rated, rule: { mode, check } }).filter((one) => one !== NOT_RATED_RESULT_LINE),
      );
    }
  });

  it('says nothing for a rated standing game, and nothing about rating for an ARAM or remake', () => {
    expect(ruleLineOf({ rule: null, rated: true, rift: true, check: null })).toBeNull();
    expect(ruleLineOf({ rule: null, rated: false, rift: false, check: null })).toBeNull();
  });

  it('sits on the middle screen with the result: under the sentence and who took it, before the link (design round 2, M24)', () => {
    draw('finished', { rule: 'class:Tank' });
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const line = within(middle()).getByText("Tanks only: Blue kept the rule. Red: Jinx isn't a tank.");
    // The sentence is the viewer's own answer (`You lost.`); the line names sides and champions, never a player.
    const said = within(middle()).getByRole('heading', { level: 1 });
    expect(said).toHaveTextContent(/^You (won|lost)\./);
    expect(follows(said, line)).toBe(true);
    expect(follows(within(middle()).getByText('Red took it in 34 minutes.'), line)).toBe(true);
    expect(follows(line, within(middle()).getByRole('link', { name: 'Full scoreboard' }))).toBe(true);
  });

  it('a visitor reads the same line under the winner, with nothing about a seat', () => {
    draw('finished', { rule: 'class:Tank' }, ANON_VIEWER);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Red won.');
    expect(lines()).toContain("Tanks only: Blue kept the rule. Red: Jinx isn't a tank.");
    expect(middle().textContent).not.toMatch(/\bYou\b/);
  });
});

describe('the panels', () => {
  const panel = (
    rule: string,
    extra: {
      drawn?: boolean;
      standing?: 'normal' | 'fearless';
      side?: 'red';
      regions?: { blue: string; red: string };
    } = {},
  ) => {
    const standing = extra.standing ?? 'normal';
    const fearless = standing === 'fearless' ? demoPool(false) : { champions: [], resetAt: null, games: 0 };
    const pair = extra.regions ?? { blue: 'ionia', red: 'noxus' };
    const pending =
      rule === 'class:Tank'
        ? ({ id: 'class', tag: 'Tank' } as const)
        : rule === 'region'
          ? ({ id: 'region', ...pair } as const)
          : ({ id: 'mirror' } as const);
    // Before Roll the rule is the row's; after Roll (`drawn`) it moved onto the lock (M20.7).
    const view = modeCardView({
      row: { standing, pending: extra.drawn ? null : pending, rated: null },
      lobbyStatus: extra.drawn ? 'balanced' : null,
      lock: extra.drawn ? { standing, mode: { id: 'region', ...pair }, rated: false } : null,
      bans: fearless.champions.map((c) => c.id),
      table: championTable(),
    });
    return render(
      <ModePanelBody
        mode={standing}
        fearless={fearless}
        view={view}
        lane="all"
        viewerLane={null}
        viewerSide={extra.side ?? null}
        isAdmin={false}
        poolSince={null}
        cardHref="/g/customs#mode"
        heading="h2"
        headingId="t"
      />,
    );
  };

  it('class: heading, rule, sentence, counts and an empty lane in words', () => {
    panel('class:Tank');
    expect(screen.getByRole('heading', { level: 2, name: 'Class wars' })).toBeInTheDocument();
    expect(screen.getByText('Tanks only')).toBeInTheDocument();
    expect(
      screen.getByText(
        "Everyone picks a tank this game: any champion Riot lists as a Tank. Nobody is stopped in champ select; the result post says which side kept the rule. Not rated: Ratings don't move.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/^46 tanks of \d{3} champions$/)).toBeInTheDocument();
    expect(
      screen.getByText('No tank is usually played here. Any tank on this list may go adc.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Banned/)).toBeNull();
  });

  it('class under standing Fearless folds the banned tanks underneath', () => {
    panel('class:Tank', { standing: 'fearless' });
    expect(screen.getAllByText('Banned').length).toBeGreaterThan(0);
  });

  it("region before Roll shows its pair's pools (M20 D9); after Roll the viewer side first; the credit", () => {
    const before = panel('region');
    expect(screen.queryByText(/drawn when teams are rolled/)).toBeNull();
    expect(screen.getByText(/^Blue picks only from Ionia, Red only from Noxus\./)).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('region')
        .map((r) => r.getAttribute('aria-label'))
        .filter((label) => /^(BLUE|RED) \w+$/.test(label ?? '')),
    ).toEqual(['BLUE Ionia', 'RED Noxus']);
    expect(
      screen.getByText(
        "Regions from Meraki's lolstaticdata and the League of Legends Wiki. Where a champion has two, the second is our own call.",
      ),
    ).toBeInTheDocument();
    before.unmount();
    panel('region', { drawn: true, side: 'red' });
    expect(screen.getByText(/^Blue picks only from Ionia, Red only from Noxus\./)).toBeInTheDocument();
    const pools = screen
      .getAllByRole('region')
      .filter((r) => /^(BLUE|RED) \w+$/.test(r.getAttribute('aria-label') ?? ''));
    // Blue then red in the DOM (blue left at ≥1024); the seated viewer's side is marked to go first
    // below 1024 (round 1).
    expect(pools.map((r) => r.getAttribute('aria-label'))).toEqual(['BLUE Ionia', 'RED Noxus']);
    expect(
      pools.filter((r) => r.hasAttribute('data-viewer-side')).map((r) => r.getAttribute('aria-label')),
    ).toEqual(['RED Noxus']);
    expect(within(pools[0] as HTMLElement).getByText('Yasuo')).toBeInTheDocument();
    expect(within(pools[1] as HTMLElement).queryByText('Yasuo')).toBeNull();
  });

  it('region: a lane where none of a side usually plays keeps its row, with the sentence (QA fix 2026-10-04)', () => {
    const table = championTable();
    // A real region with a lane none of its champions usually plays, and one with every lane.
    const lanesOf = (region: string) =>
      new Set(
        [...table]
          .filter(([, facts]) => facts.region?.includes(region))
          .map(([id]) => championLane(id))
          .filter((role) => role !== null),
      );
    const sparse = regionIds().find((region) => lanesOf(region).size > 0 && lanesOf(region).size < 5);
    const full = regionIds().find((region) => lanesOf(region).size === 5);
    if (sparse === undefined || full === undefined) throw new Error('no region with a missing lane');
    const missing = LANE_ORDER.find((role) => !lanesOf(sparse).has(role)) as string;
    panel('region', { drawn: true, regions: { blue: sparse, red: full } });
    const pools = screen
      .getAllByRole('region')
      .filter((r) => /^(BLUE|RED) /.test(r.getAttribute('aria-label') ?? ''));
    const blue = within(pools[0] as HTMLElement);
    const name = regionName(sparse as Parameters<typeof regionName>[0]);
    const sentence = `No champion from ${name} usually plays here. Any of them will do.`;
    const title = `BLUE ${name}`;
    const lane = blue.getByRole('region', { name: `${title} ${missing}` });
    expect(within(lane).getByText(sentence)).toBeInTheDocument();
    // Every lane has its row on that side: no empty column on the board.
    expect(blue.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(
      expect.arrayContaining(LANE_ORDER.map((role) => `${title} ${role}`)),
    );
    // The full side says it nowhere.
    expect(within(pools[1] as HTMLElement).queryByText(/usually plays here/)).toBeNull();
  });

  it('mirror on a Fearless night: the sentence above the Fearless pool, bans folded by lane', () => {
    panel('mirror', { standing: 'fearless' });
    const sentence = screen.getByText(/^You and your lane opponent play the same champion\./);
    const pool = screen.getByText(/Every champion locked/);
    // The mirror sentence comes first, then the pool head.
    expect(sentence.compareDocumentPosition(pool) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const counts = fearlessCounts(demoPool(false));
    expect(screen.getByText(String(counts.open))).toBeInTheDocument();
    expect(screen.getAllByText('Banned').length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: 'Lane' })).toBeInTheDocument();
  });

  it('Fearless not rated: the panel makes no promise of bans (M15.15)', () => {
    const fearless = demoPool(false);
    const view = (drawn: boolean) =>
      modeCardView({
        row: { standing: 'fearless', pending: null, rated: drawn ? null : false },
        lobbyStatus: drawn ? 'balanced' : null,
        lock: drawn ? { standing: 'fearless', mode: { id: 'fearless' }, rated: false } : null,
        bans: fearless.champions.map((c) => c.id),
        table: championTable(),
      });
    const body = (drawn: boolean) =>
      render(
        <ModePanelBody
          mode="fearless"
          fearless={fearless}
          view={view(drawn)}
          lane="all"
          viewerLane={null}
          isAdmin={false}
          poolSince={null}
          cardHref="/g/customs#mode"
          heading="h2"
          headingId="t"
        />,
      );
    const next = body(false);
    expect(
      screen.getByText("Still open, by lane. Next game isn't rated, so it bans nothing."),
    ).toBeInTheDocument();
    next.unmount();
    body(true);
    expect(
      screen.getByText("Still open, by lane. This game isn't rated, so it bans nothing."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Played champions are banned next game/)).toBeNull();
  });

  it('mirror on a Normal night: the sentence alone', () => {
    panel('mirror');
    expect(screen.queryByText(/Every champion locked/)).toBeNull();
    expect(screen.queryByText('Banned')).toBeNull();
  });

  it('mirror: the sentence; Normal lists the rules', () => {
    const mirror = panel('mirror');
    expect(
      screen.getByText(/^You and your lane opponent play the same champion\. It needs a Blind Pick lobby\./),
    ).toBeInTheDocument();
    mirror.unmount();
  });
});
