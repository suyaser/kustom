import { act, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { tonightPanels } from '@/lib/tonight/panels';
import { tonightState } from '@/lib/tonight/state';
import { ROLLING_LINE } from '@/lib/tonight/words';
import { type Hall, HallContext, type HallShow } from '../_hall/hall';
import { Mid, Say } from '../_hall/parts';
import type { Scene } from '../_hall/types';
import { type TonightStateKey, tonightStateFixture, VIEWER_PUUID } from './fixtures';
import { type NightStep, TonightStage, type TonightStageProps } from './TonightStage';

/**
 * Tonight on the hall's three screens, and the moments between two states of the night (M24, 05-design.md
 * 16.2): a friend sits down, the teams are rolled, the game ends. A moment only ever plays for a change
 * that arrives while the page is open. It changes nothing: the real teams are in the page all along.
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

/** A hall that moves, with everything it is asked to do written down. */
function movingHall() {
  const later: { at: number; then: () => void }[] = [];
  const halves: { side: 'L' | 'R'; row: number; seconds: number; half: (() => void) | undefined }[] = [];
  const show = {
    now: vi.fn<HallShow['now']>(() => 0),
    after: vi.fn<HallShow['after']>((at, then) => void later.push({ at, then })),
    turn: vi.fn<HallShow['turn']>(
      (side, row, seconds, half) => void halves.push({ side, row, seconds, half }),
    ),
    hit: vi.fn<HallShow['hit']>(),
    blackout: vi.fn<HallShow['blackout']>(),
    quiet: vi.fn<HallShow['quiet']>(),
  };
  const adopt = vi.fn<Hall['adopt']>();
  /** The win is the hall's own to play: it may owe it until it is up again after the game. */
  const party = vi.fn<Hall['party']>();
  const hall: Hall = { adopt, release: () => {}, party, show: () => show };
  /** What the hall was last asked to look like. */
  const scene = (): Scene | undefined => adopt.mock.calls.at(-1)?.[1];
  return { hall, show, party, later, halves, scene };
}

/** A hall with no moving picture: before it has loaded, on a still machine, with less motion, in a game. */
function stillHall() {
  const party = vi.fn<Hall['party']>();
  const hall: Hall = { adopt: () => {}, release: () => {}, party, show: () => null };
  return { hall, party };
}
const STILL = stillHall().hall;

const STEP: Partial<Record<TonightStateKey, NightStep>> = {
  idle: 'idle',
  filling: 'filling',
  'over-ten': 'filling',
  balanced: 'teams',
  reroll: 'teams',
  'in-game': 'in-game',
  finished: 'result',
};

/** The stage's props for one state of the fixtures, as `TonightView` would hand them over. */
function propsOf(key: TonightStateKey, over: Partial<TonightStageProps> = {}): TonightStageProps {
  const fixture = tonightStateFixture(key);
  const state = tonightState(fixture.snapshot);
  const { rows, scene } = tonightPanels(state, VIEWER_PUUID, ORIGINAL_GROUP, fixture.lastGame);
  return {
    step: STEP[key] ?? 'idle',
    roll: state.kind === 'teams' ? state.teams.splitId : null,
    rows,
    scene,
    labels: { left: 'Blue side', right: 'Red side' },
    winner: key === 'finished' ? 'red' : null,
    children: (
      <Mid>
        <Say>{`The sentence for ${key}.`}</Say>
        <button type="button">Press</button>
      </Mid>
    ),
    ...over,
  };
}

function Page({ hall, children }: { hall: Hall; children: ReactNode }) {
  return <HallContext.Provider value={hall}>{children}</HallContext.Provider>;
}

const draw = (hall: Hall, props: TonightStageProps) =>
  render(
    <Page hall={hall}>
      <TonightStage {...props} />
    </Page>,
  );

const names = () =>
  screen.getAllByRole('listitem').map((panel) => panel.querySelector('.st-nm')?.textContent ?? '');
const fills = () => screen.getAllByRole('listitem').map((panel) => panel.getAttribute('data-fill'));
const h1 = () => screen.getByRole('heading', { level: 1 }).textContent;

function nothingPlayed({ show, party }: Pick<ReturnType<typeof movingHall>, 'show' | 'party'>): void {
  for (const moment of [show.blackout, show.turn, show.hit, show.after, party]) {
    expect(moment).not.toHaveBeenCalled();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a first load', () => {
  it.each(['idle', 'filling', 'over-ten', 'balanced', 'in-game', 'finished'] as const)(
    '%s: plays nothing on first render, and shows the page as it is',
    (key) => {
      const made = movingHall();
      const props = propsOf(key);
      draw(made.hall, props);
      nothingPlayed(made);
      // The words the server sent: the page's own sentence and press, and the ten rows as given.
      expect(h1()).toBe(`The sentence for ${key}.`);
      expect(screen.getByRole('button', { name: 'Press' })).toBeInTheDocument();
      expect(names()).toEqual(props.rows.map((row) => row.name));
      expect(fills()).toEqual(props.rows.map((row) => row.fill));
    },
  );

  it('a render that brings nothing new plays nothing either', () => {
    const made = movingHall();
    const view = draw(made.hall, propsOf('balanced'));
    for (let again = 0; again < 3; again += 1) {
      view.rerender(
        <Page hall={made.hall}>
          <TonightStage {...propsOf('balanced')} />
        </Page>,
      );
    }
    nothingPlayed(made);
    expect(h1()).toBe('The sentence for balanced.');
  });

  it('names its two wings as it is told to, five panels each, the left one first', () => {
    draw(STILL, propsOf('balanced', { labels: { left: 'Blue side', right: 'Red side' } }));
    const [left, right] = screen.getAllByRole('list');
    expect(left).toHaveAccessibleName('Blue side');
    expect(right).toHaveAccessibleName('Red side');
    expect(within(left as HTMLElement).getAllByRole('listitem')).toHaveLength(5);
    expect(within(right as HTMLElement).getAllByRole('listitem')).toHaveLength(5);
  });
});

describe('the roll, when the teams arrive while the page is open', () => {
  function rolled() {
    const made = movingHall();
    const view = draw(made.hall, propsOf('over-ten'));
    const teams = propsOf('balanced');
    view.rerender(
      <Page hall={made.hall}>
        <TonightStage {...teams} />
      </Page>,
    );
    /** The moments the hall was asked to play later, earliest first. */
    const queue = () => [...made.later].sort((a, b) => a.at - b.at);
    return { ...made, view, teams, queue };
  }

  it('turns the light out once, and says which lane is being drawn in place of the page’s sentence', () => {
    const { show } = rolled();
    expect(show.blackout).toHaveBeenCalledTimes(1);
    expect(h1()).toBe('Top');
    expect(screen.getByText(ROLLING_LINE)).toBeInTheDocument();
    // Still one h1, and nothing to press while it plays: the bot has already picked.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('turning panels show only names of the ten who are playing, on no side yet', () => {
    const { teams, scene } = rolled();
    const real = new Set(teams.rows.map((row) => row.name));
    expect(names()).toHaveLength(10);
    for (const name of names()) expect(real.has(name), name).toBe(true);
    expect(fills()).toEqual(Array(10).fill('dim'));
    // No lane and no link on a panel that is still turning, and the desks show no name for it.
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(scene()?.names).toEqual(Array(10).fill(''));
    expect(scene()).toMatchObject({ left: 'off', right: 'off', cup: 0 });
  });

  it('stops the lanes one by one, top to support, both sides at once, and each stop shows the real two', () => {
    const { show, queue, halves, teams } = rolled();
    const stops = queue()
      .filter((moment) => moment.at >= 1.7)
      .slice(0, 5);
    expect(stops).toHaveLength(5);
    stops.forEach((stop, lane) => {
      act(() => stop.then());
      const turn = halves.filter((one) => one.row === lane && one.seconds > 0.4);
      expect(turn.map((one) => one.side).sort()).toEqual(['L', 'R']);
      act(() => turn.find((one) => one.side === 'L')?.half?.());
      // This lane and the ones above it are the real seats now; the ones below still turn.
      names().forEach((name, seat) => {
        if (seat % 5 <= lane) expect(name).toBe(teams.rows[seat]?.name);
      });
      fills().forEach((fill, seat) => {
        expect(fill, `lane ${lane}, seat ${seat}`).toBe(seat % 5 <= lane ? teams.rows[seat]?.fill : 'dim');
      });
      expect(show.hit).toHaveBeenCalledWith(lane, 'blue');
      expect(show.hit).toHaveBeenCalledWith(lane + 5, 'red');
    });
    // The viewer is Blue support, the last lane: only now does the middle screen say so again.
    expect(h1()).toBe('The sentence for balanced.');
    expect(screen.getByRole('button', { name: 'Press' })).toBeInTheDocument();
  });

  it('holds your own lane a beat longer than the others', () => {
    const { queue } = rolled();
    const [top, jungle, mid, adc, support, end] = queue()
      .filter((moment) => moment.at >= 1.7)
      .map((moment) => moment.at);
    const gaps = [jungle, mid, adc, support].map(
      (at, lane) => (at ?? 0) - ([top, jungle, mid, adc][lane] ?? 0),
    );
    // Four even beats down to support; then the viewer's (support) holds before the show is over.
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0] ?? 0, 5);
    expect((end ?? 0) - (support ?? 0)).toBeGreaterThan((gaps[0] ?? 0) + 0.3);
  });

  it('is over in a few seconds, and then the page is exactly what the server sent', () => {
    const { queue, teams, scene } = rolled();
    const last = queue().at(-1);
    expect(last?.at).toBeLessThan(8);
    act(() => last?.then());
    expect(h1()).toBe('The sentence for balanced.');
    expect(names()).toEqual(teams.rows.map((row) => row.name));
    expect(fills()).toEqual(teams.rows.map((row) => row.fill));
    expect(scene()).toEqual(teams.scene);
  });

  it('plays again for a reroll: a new split is a new roll', () => {
    const made = movingHall();
    const view = draw(made.hall, propsOf('balanced'));
    nothingPlayed(made);
    view.rerender(
      <Page hall={made.hall}>
        <TonightStage {...propsOf('reroll')} />
      </Page>,
    );
    expect(made.show.blackout).toHaveBeenCalledTimes(1);
    expect(made.show.quiet).toHaveBeenCalled();
  });

  it('never plays for a page that was not watching: a hidden tab reads the teams as they are', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const made = movingHall();
    const view = draw(made.hall, propsOf('over-ten'));
    const teams = propsOf('balanced');
    view.rerender(
      <Page hall={made.hall}>
        <TonightStage {...teams} />
      </Page>,
    );
    nothingPlayed(made);
    expect(h1()).toBe('The sentence for balanced.');
    expect(names()).toEqual(teams.rows.map((row) => row.name));
  });

  it('never plays where the hall does not move: the same words, at once', () => {
    const view = draw(STILL, propsOf('over-ten'));
    const teams = propsOf('balanced');
    view.rerender(
      <Page hall={STILL}>
        <TonightStage {...teams} />
      </Page>,
    );
    expect(h1()).toBe('The sentence for balanced.');
    expect(names()).toEqual(teams.rows.map((row) => row.name));
    expect(fills()).toEqual(teams.rows.map((row) => row.fill));
  });

  it('stops at once when the night moves on, and when the page leaves', () => {
    const { hall, show, view } = rolled();
    const quietBefore = show.quiet.mock.calls.length;
    view.rerender(
      <Page hall={hall}>
        <TonightStage {...propsOf('in-game')} />
      </Page>,
    );
    expect(show.quiet.mock.calls.length).toBeGreaterThan(quietBefore);
    expect(h1()).toBe('The sentence for in-game.');
    expect(fills()).not.toContain('dim');
    const quietThen = show.quiet.mock.calls.length;
    view.unmount();
    expect(show.quiet.mock.calls.length).toBeGreaterThan(quietThen);
  });
});

describe('the smaller moments', () => {
  it('a friend sits down: their desk flares white, one flare per arrival, on the chair they took', () => {
    const { hall, show } = movingHall();
    const filling = (count: number) => {
      const props = propsOf('filling');
      return { ...props, scene: { ...props.scene, here: Array.from({ length: 10 }, (_, n) => n < count) } };
    };
    const view = draw(hall, filling(3));
    view.rerender(
      <Page hall={hall}>
        <TonightStage {...filling(5)} />
      </Page>,
    );
    // The fourth to arrive sits on the right wing's second chair, the fifth on the left's third.
    expect(show.hit.mock.calls).toEqual([
      [6, 'white'],
      [2, 'white'],
    ]);
    expect(show.blackout).not.toHaveBeenCalled();
  });

  it('somebody leaving flares nothing', () => {
    const { hall, show } = movingHall();
    const filling = (count: number) => {
      const props = propsOf('filling');
      return { ...props, scene: { ...props.scene, here: Array.from({ length: 10 }, (_, n) => n < count) } };
    };
    const view = draw(hall, filling(5));
    view.rerender(
      <Page hall={hall}>
        <TonightStage {...filling(4)} />
      </Page>,
    );
    expect(show.hit).not.toHaveBeenCalled();
  });

  it('the game ends: the winners’ colour comes up, once; a remake has no winner and no party', () => {
    const won = movingHall();
    const view = draw(won.hall, propsOf('in-game'));
    view.rerender(
      <Page hall={won.hall}>
        <TonightStage {...propsOf('finished')} />
      </Page>,
    );
    expect(won.party.mock.calls).toEqual([['red']]);
    expect(won.show.blackout).not.toHaveBeenCalled();
    // Once: the next render of the same result does not ask again.
    view.rerender(
      <Page hall={won.hall}>
        <TonightStage {...propsOf('finished')} />
      </Page>,
    );
    expect(won.party).toHaveBeenCalledTimes(1);
    view.unmount();

    const remake = movingHall();
    const again = draw(remake.hall, propsOf('in-game'));
    again.rerender(
      <Page hall={remake.hall}>
        <TonightStage {...propsOf('finished', { step: 'over', winner: null })} />
      </Page>,
    );
    expect(remake.party).not.toHaveBeenCalled();
  });

  it('the win is asked of the hall even while it is a picture (it sleeps through a game), but never from a hidden tab', () => {
    const asleep = stillHall();
    const view = draw(asleep.hall, propsOf('in-game'));
    view.rerender(
      <Page hall={asleep.hall}>
        <TonightStage {...propsOf('finished')} />
      </Page>,
    );
    expect(asleep.party.mock.calls).toEqual([['red']]);
    view.unmount();

    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const away = stillHall();
    const hidden = draw(away.hall, propsOf('in-game'));
    hidden.rerender(
      <Page hall={away.hall}>
        <TonightStage {...propsOf('finished')} />
      </Page>,
    );
    expect(away.party).not.toHaveBeenCalled();
  });

  it('a page that opens on a finished game celebrates nothing: the win was not seen happening', () => {
    const made = movingHall();
    draw(made.hall, propsOf('finished'));
    nothingPlayed(made);
  });
});
