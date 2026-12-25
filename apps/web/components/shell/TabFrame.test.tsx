import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stage } from '@/app/_hall/Stage';
import type { Place } from '@/app/_hall/types';
import type { MainTabKey } from '@/lib/nav';
import { TabFrame } from './TabFrame';

/**
 * The five pending frames (05-design.md 5.9a, M19.14; the hall since M24, 16.5). Each is the stage of the
 * tab the tap is going to, with its screens dark: the same element the page's own stage is, so landing
 * moves nothing. jsdom has no layout, so the proof is the structure: which place, which screens, and
 * that there is nothing on them.
 */

const TABS: MainTabKey[] = ['tonight', 'board', 'games', 'stats', 'you'];

/** Where each tab is in the hall (`app/_hall/types.ts`). */
const PLACE: Record<MainTabKey, Place> = {
  tonight: 'tonight',
  board: 'table',
  games: 'games',
  stats: 'records',
  you: 'you',
};

function draw(tab: MainTabKey) {
  const { container } = render(<TabFrame tab={tab} />);
  const root = container.firstElementChild as HTMLElement;
  const stage = root.querySelector('[data-slot="stage"]') as HTMLElement;
  const screens = [...root.querySelectorAll('[data-screen]')] as HTMLElement[];
  return { container, root, stage, screens };
}

describe('TabFrame', () => {
  it.each(TABS)("draws the %s frame as that tab's stage, with its screens dark", (tab) => {
    const { root, stage, screens } = draw(tab);
    expect(root.children).toHaveLength(1);
    expect(root.firstElementChild).toBe(stage);
    expect(stage.tagName).toBe('SECTION');
    expect(stage).toHaveClass('stage');
    expect(stage).toHaveAttribute('data-place', PLACE[tab]);
    expect({
      place: stage.getAttribute('data-place'),
      screens: screens.map((screen) => ({
        screen: screen.getAttribute('data-screen'),
        // What is on it: a dark slab (`div.st-slab[dark]`), the desk monitor, or an empty box.
        holds: [...screen.children].map((child) => {
          const fill = child.getAttribute('data-fill');
          const name = child.className === '' ? '' : `.${child.className.split(/\s+/).join('.')}`;
          return `${child.tagName.toLowerCase()}${name}${fill === null ? '' : `[${fill}]`}`;
        }),
      })),
    }).toMatchSnapshot();
  });

  it.each(TABS)(
    '%s: shapes only: no words, no motion, no side colour, nothing to press, all aria-hidden',
    (tab) => {
      const { container, root } = draw(tab);
      expect(root).toHaveAttribute('aria-hidden', 'true');
      expect(root).toHaveAttribute('data-slot', 'tab-frame');
      expect(root).toHaveAttribute('data-tab', tab);
      expect(root.textContent).toBe('');
      // A hidden tree must hold nothing a keyboard can land on, and no second h1 while the page waits.
      expect(
        container.querySelectorAll('a, button, input, select, textarea, [tabindex], h1, h2, h3'),
      ).toHaveLength(0);
      const classes = [...container.querySelectorAll('*')]
        .map((el) => el.getAttribute('class') ?? '')
        .join(' ');
      expect(classes).not.toMatch(/animate-|transition|primary|blue|red|side-|live/);
      // The only light a frame may ask for is none.
      const fills = [...container.querySelectorAll('[data-fill]')].map((el) => el.getAttribute('data-fill'));
      expect(fills.every((fill) => fill === 'dark')).toBe(true);
      expect(container.querySelectorAll('img, svg, canvas')).toHaveLength(0);
    },
  );

  it.each(['tonight', 'board', 'games'] as const)(
    '%s: three screens, the middle one first, both wings dark',
    (tab) => {
      const { screens } = draw(tab);
      expect(screens.map((screen) => screen.getAttribute('data-screen'))).toEqual(['C', 'L', 'R']);
      for (const wing of screens.slice(1)) {
        expect(wing.children).toHaveLength(1);
        expect(wing.firstElementChild).toHaveAttribute('data-fill', 'dark');
      }
    },
  );

  it('stats: the cup stands alone, no screen at all; you: the monitor on your desk and nothing else', () => {
    expect(draw('stats').screens).toHaveLength(0);
    const { screens } = draw('you');
    expect(screens.map((screen) => screen.getAttribute('data-screen'))).toEqual(['monitor']);
    expect(screens[0]?.firstElementChild).toHaveClass('st-monitor');
  });

  it("is the element a page's own stage is, so landing moves nothing", () => {
    const frame = draw('tonight').stage;
    const { container } = render(<Stage scene={{ place: 'tonight' }} center={<div />} />);
    const page = container.querySelector('[data-slot="stage"]') as HTMLElement;
    expect(frame.tagName).toBe(page.tagName);
    expect(frame.className).toBe(page.className);
    // The same two boxes inside: the view and the camera's plane.
    const boxes = (stage: HTMLElement) => [
      stage.firstElementChild,
      stage.firstElementChild?.firstElementChild,
    ];
    expect(boxes(frame).map((box) => box?.className)).toEqual(boxes(page).map((box) => box?.className));
  });
});

/**
 * 5.9a: no `loading.tsx` and no new `<Suspense>` under the group routes. A streamed boundary puts the
 * page in a hidden node only JavaScript swaps in, so a no-JS first load would lose the page and its
 * forms (Tonight's Roll and That's me, Stats' 1v1 GET form, You's sign-in and sign-out).
 */
describe('no streamed boundary on a route a person lands on', () => {
  const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const GROUP = path.join(WEB, 'app', '(group)');

  function walk(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, out);
      else out.push(full);
    }
    return out;
  }

  const files = walk(GROUP);

  it('has no loading.tsx', () => {
    expect(files.filter((file) => /loading\.[jt]sx?$/.test(file)).map((f) => path.relative(WEB, f))).toEqual(
      [],
    );
  });

  it('has no <Suspense> in a page or layout but the join notice, which has no fallback to stream', () => {
    const offenders = files
      .filter((file) => /\/(page|layout|template)\.tsx$/.test(file))
      .flatMap((file) => {
        const source = fs.readFileSync(file, 'utf8');
        const boundaries = source.match(/<Suspense\b[^>]*>/g) ?? [];
        return boundaries
          .filter((tag) => !(tag.includes('fallback={null}') && source.includes('<JoinedNotice />')))
          .map((tag) => `${path.relative(WEB, file)}: ${tag}`);
      });
    expect(offenders).toEqual([]);
  });
});
