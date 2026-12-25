import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FearlessView } from '@/lib/fearless/types';
import { modeCardView } from '@/lib/mode/card';
import { championTable } from '@/lib/mode/champions';
import { demoPool } from '../_tonight/fixtures';
import { ModeStage, type ModeStageProps } from './ModeStage';

/**
 * `/g/<slug>/mode`'s first screen (M24) as the server draws it: which lane the wall opens on, and that
 * every lane keeps today's address (and the lobby the page is about, M22.6).
 */

const GROUP = { slug: 'thursday-flex' };
const NOTHING: FearlessView = { champions: [], resetAt: null, games: 0 };

function draw(over: Partial<ModeStageProps> = {}, standing: 'normal' | 'fearless' = 'fearless') {
  const fearless = over.fearless ?? demoPool(false);
  return render(
    <ModeStage
      group={GROUP}
      fearless={fearless}
      view={modeCardView({
        row: { standing, pending: null, rated: null },
        lobbyStatus: null,
        lock: null,
        bans: fearless.champions.map((champion) => champion.id),
        table: championTable(),
      })}
      lane={undefined}
      viewerLane={null}
      viewerSide={null}
      poolSince="Thu 1 Oct"
      lobbyId={null}
      {...over}
    />,
  );
}

const lanes = () => within(screen.getByRole('navigation', { name: 'Lane' })).getAllByRole('link');
const current = () => lanes().find((link) => link.hasAttribute('aria-current'))?.textContent;

describe('the mode page on the stage', () => {
  it('keeps today’s lane addresses, and adds the banned list', () => {
    draw();
    expect(lanes().map((link) => link.getAttribute('href'))).toEqual([
      '/g/thursday-flex/mode?lane=top',
      '/g/thursday-flex/mode?lane=jungle',
      '/g/thursday-flex/mode?lane=mid',
      '/g/thursday-flex/mode?lane=adc',
      '/g/thursday-flex/mode?lane=support',
      '/g/thursday-flex/mode?lane=banned',
    ]);
  });

  it('with two lobbies live, every lane keeps the lobby the page is about', () => {
    draw({ lobbyId: 'lobby-2' });
    expect(lanes().map((link) => link.getAttribute('href'))).toEqual(
      ['top', 'jungle', 'mid', 'adc', 'support', 'banned'].map(
        (lane) => `/g/thursday-flex/mode?lane=${lane}&lobby=lobby-2`,
      ),
    );
  });

  it('opens on the lane the address names, else the viewer’s seat, else the first lane', () => {
    const asked = draw({ lane: 'adc', viewerLane: 'support' });
    expect(current()).toBe('ADC');
    asked.unmount();
    const seated = draw({ viewerLane: 'support' });
    expect(current()).toBe('Sup');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Who’s open for support?');
    seated.unmount();
    draw({ lane: 'all' });
    expect(current()).toBe('Top');
  });

  it('?lane=banned is the banned wall while there is a ban, and a lane when there is none', () => {
    const some = draw({ lane: 'banned' });
    expect(current()).toBe('Banned');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Banned so far.');
    some.unmount();
    draw({ lane: 'banned', fearless: NOTHING });
    expect(current()).toBe('Top');
  });

  it('Normal: one true sentence, no Banned, and the wall still stands', () => {
    draw({}, 'normal');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Every champion is open.');
    expect(lanes().map((link) => link.textContent)).toEqual(['Top', 'Jgl', 'Mid', 'ADC', 'Sup']);
    const wall = within(screen.getByRole('toolbar', { name: 'Champions' })).getAllByRole('button');
    expect(wall.length).toBeGreaterThan(10);
    expect(wall.every((tile) => /, open$/.test(tile.getAttribute('aria-label') ?? ''))).toBe(true);
    expect(screen.getByText('Normal, rated.')).toBeInTheDocument();
  });
});
