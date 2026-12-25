import { render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HallProvider } from './HallProvider';
import { type Hall, HallContext } from './hall';
import { Mid, Say, Wing } from './parts';
import { Stage } from './Stage';
import type { PanelRow, Scene } from './types';

/**
 * The first screen of every tab (M24, 05-design.md 16): the page's own words on the hall's screens. Words
 * first: the server sends real HTML and the 3D hall, when there is one, only lights up behind it.
 */

const row = (name: string, fill: PanelRow['fill'] = 'blue'): PanelRow => ({ name, fill, sub: 'Top' });
const five = (side: string, fill: PanelRow['fill']) =>
  Array.from({ length: 5 }, (_, n) => row(`${side} ${n + 1}`, fill));

const SCENE: Scene = { place: 'tonight', power: 1 };

function threeScreens(scene: Scene = SCENE) {
  return (
    <Stage
      scene={scene}
      left={<Wing side="L" rows={five('Blue', 'blue')} label="Blue side" />}
      right={<Wing side="R" rows={five('Red', 'red')} label="Red side" />}
      center={
        <Mid>
          <Say>Teams are in.</Say>
          <p className="st-line">Blue is on the left, Red on the right.</p>
        </Mid>
      }
    />
  );
}

const screens = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-screen]')].map((one) => one.getAttribute('data-screen'));

function spyHall() {
  const adopt = vi.fn<Hall['adopt']>();
  const release = vi.fn<Hall['release']>();
  const hall: Hall = { adopt, release, party: () => {}, show: () => null };
  return { hall, adopt, release };
}

describe('Stage', () => {
  it('puts the middle screen first in the DOM, whatever order it is handed its screens in', () => {
    const { container } = render(threeScreens());
    expect(screens(container)).toEqual(['C', 'L', 'R']);
    // So the page's h1 is read before the ten names beside it.
    const h1 = screen.getByRole('heading', { level: 1 });
    for (const list of screen.getAllByRole('list')) {
      expect(h1.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('keeps Blue, the left wing, before Red, the right one', () => {
    render(threeScreens());
    const [first, second] = screen.getAllByRole('list');
    expect(first).toHaveAccessibleName('Blue side');
    expect(second).toHaveAccessibleName('Red side');
    expect(within(first as HTMLElement).getAllByRole('listitem')).toHaveLength(5);
  });

  it('works with no hall around it: a test, a page outside the shell', () => {
    const { container, unmount } = render(threeScreens());
    const stage = container.querySelector('[data-slot="stage"]') as HTMLElement;
    expect(stage.tagName).toBe('SECTION');
    expect(stage).toHaveAttribute('data-place', 'tonight');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Teams are in.');
    expect(screen.getByText('Blue is on the left, Red on the right.')).toBeInTheDocument();
    expect(() => unmount()).not.toThrow();
  });

  it('is whole in the HTML the server sends: every word, with no JavaScript', () => {
    const html = renderToString(threeScreens());
    expect(html).toContain('Teams are in.');
    expect(html).toContain('Blue is on the left, Red on the right.');
    expect(html).toContain('Blue 1');
    expect(html).toContain('Red 5');
    expect(html.indexOf('data-screen="C"')).toBeLessThan(html.indexOf('data-screen="L"'));
    expect(html.indexOf('data-screen="L"')).toBeLessThan(html.indexOf('data-screen="R"'));
  });

  it('draws only the screens a page has, and the page says which place it is', () => {
    const cup = render(<Stage scene={{ place: 'records' }} plaque={<p>Most kills</p>} />);
    expect(screens(cup.container)).toEqual(['plaque']);
    expect(cup.container.querySelector('[data-slot="stage"]')).toHaveAttribute('data-place', 'records');
    cup.unmount();
    const desk = render(<Stage scene={{ place: 'you' }} monitor={<p>You’re 3rd.</p>} />);
    expect(screens(desk.container)).toEqual(['monitor']);
    desk.unmount();
    const wall = render(<Stage scene={{ place: 'picks' }} center={<p>Fearless</p>} tiles={<ul />} />);
    expect(screens(wall.container)).toEqual(['C', 'tiles']);
    wall.unmount();
    const bare = render(<Stage scene={{ place: 'games' }} />);
    expect(screens(bare.container)).toEqual([]);
  });

  it('mounts what it is given once: no second copy of a word for the hall to draw on', () => {
    render(threeScreens());
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText('Blue 3')).toHaveLength(1);
  });

  it('hands the hall its own element and what it asks for, again on every change, and lets go when it leaves', () => {
    const { hall, adopt, release } = spyHall();
    const view = render(<HallContext.Provider value={hall}>{threeScreens()}</HallContext.Provider>);
    const stage = view.container.querySelector('[data-slot="stage"]');
    expect(adopt).toHaveBeenLastCalledWith(stage, SCENE);
    expect(release).not.toHaveBeenCalled();

    const next: Scene = { place: 'tonight', power: 0.3, left: 'blue', right: 'red' };
    view.rerender(<HallContext.Provider value={hall}>{threeScreens(next)}</HallContext.Provider>);
    expect(adopt).toHaveBeenLastCalledWith(stage, next);
    // The same element all along: nothing was moved or mounted again.
    expect(view.container.querySelector('[data-slot="stage"]')).toBe(stage);

    view.unmount();
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(stage);
  });

  it('inside the shell’s hall: the room behind the words is decoration, and the words are untouched', () => {
    const { container } = render(<HallProvider>{threeScreens()}</HallProvider>);
    const hall = container.querySelector('.hall') as HTMLElement;
    // A still picture until the 3D hall is up: the first paint needs nothing more.
    expect(hall).toHaveAttribute('data-hall', 'still');
    const room = hall.querySelector('.hall-room') as HTMLElement;
    expect(room).toHaveAttribute('aria-hidden', 'true');
    expect(room.textContent).toBe('');
    expect(room).not.toContainElement(screen.getByRole('heading', { level: 1 }));
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
  });
});
