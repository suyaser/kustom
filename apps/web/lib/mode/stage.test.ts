import { classPool } from '@customs/core';
import type { Route } from 'next';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { hasRemoteMatch } from 'next/dist/shared/lib/match-remote-pattern';
import { describe, expect, it } from 'vitest';
import { stageTables } from '@/app/_mode/ModeStage';
import { demoPool } from '@/app/_tonight/fixtures';
import nextConfig from '../../next.config';
import { ddragonChampionIconUrl } from '../champs/ddragon';
import { championLane } from '../champs/lanes';
import { listChampions } from '../champs/names';
import { optimizedImageUrl } from '../champs/square';
import { fearlessPoolSince } from '../fearless/copy';
import { normalizeFearlessQuery } from '../fearless/present';
import type { FearlessView } from '../fearless/types';
import { LANE_ORDER } from '../laneOrder';
import { type ModeCardView, modeCardView } from './card';
import { championTable } from './champions';
import {
  champLabel,
  champSay,
  FACE_WIDTH,
  faceUrl,
  flatName,
  type ModeStage,
  modeStage,
  type StageChoice,
  type StageInput,
  stageChoice,
  stageFind,
  stageLine,
  stageWall,
} from './stage';
import { fearlessCounts } from './view';

/**
 * The mode page's stage (M24): one list behind the wall, the wings and the find box, checked against
 * the numbers the sheet under it prints, for every mode the card can show.
 */

const TABLES = stageTables();
const EMPTY: FearlessView = { champions: [], resetAt: null, games: 0 };
const href = (choice: StageChoice) => `/g/customs/mode?lane=${choice}` as Route;

function view(
  row: Parameters<typeof modeCardView>[0]['row'],
  pool: FearlessView,
  locked: Parameters<typeof modeCardView>[0]['lock'] = null,
): ModeCardView {
  return modeCardView({
    row,
    lobbyStatus: locked === null ? null : 'balanced',
    lock: locked,
    bans: pool.champions.map((champion) => champion.id),
    table: championTable(),
  });
}

function stage(
  over: Partial<StageInput> & { pool?: StageInput['pool'] },
  row: Parameters<typeof view>[0] = { standing: 'fearless', pending: null, rated: null },
  fearless: FearlessView = demoPool(false),
): ModeStage {
  return modeStage(
    {
      view: view(row, fearless),
      pool: fearless.champions,
      poolSince: 'Thu 1 Oct',
      games: fearless.games ?? 0,
      lane: undefined,
      viewerLane: null,
      viewerSide: null,
      href,
      ...over,
    },
    TABLES,
  );
}

const option = (of: ModeStage, id: StageChoice) => {
  const found = of.options.find((one) => one.id === id);
  if (found === undefined) throw new Error(`no ${id} on the stage`);
  return found;
};
const named = (of: ModeStage, name: string) => {
  const found = of.champions.find((champion) => champion.name === name);
  if (found === undefined) throw new Error(`no ${name} on the stage`);
  return found;
};

describe('?lane= on the stage', () => {
  it('is a lane, or banned when there is a ban to list', () => {
    expect(stageChoice('mid', null, true)).toBe('mid');
    expect(stageChoice(['adc', 'top'], null, true)).toBe('adc');
    expect(stageChoice('banned', null, true)).toBe('banned');
    expect(stageChoice('banned', 'support', false)).toBe('support');
  });

  it('with none, or one it does not know, is the viewer’s lane, else the first', () => {
    expect(stageChoice(undefined, 'jungle', true)).toBe('jungle');
    expect(stageChoice('bot', null, true)).toBe('top');
    expect(stageChoice(null, null, false)).toBe('top');
  });
});

describe('Fearless', () => {
  const pool = demoPool(false);
  const counts = fearlessCounts(pool);
  const fearless = stage({ lane: 'mid' });

  it('counts what the sheet counts: open per lane on the left wing, the bans on the right', () => {
    expect(fearless.banned).toEqual({ big: String(counts.banned), small: 'banned' });
    for (const lane of LANE_ORDER) {
      expect(option(fearless, lane).open.big).toBe(String(counts.laneOpen[lane]));
    }
    expect(option(fearless, 'banned').open).toEqual({ big: String(counts.open), small: 'open' });
    expect(fearless.champions.filter((champion) => champion.state === 'out')).toEqual([]);
  });

  it('asks who is open on a wide stage and counts them on a phone', () => {
    expect(fearless.choice).toBe('mid');
    expect(option(fearless, 'mid').say).toEqual({
      wide: 'Who’s open for mid?',
      tall: `${counts.laneOpen.mid} open for mid.`,
    });
    expect(option(fearless, 'adc').say.wide).toBe('Who’s open for ADC?');
    expect(option(fearless, 'banned').say).toEqual({
      wide: 'Banned so far.',
      tall: `${counts.banned} banned.`,
    });
  });

  it('offers the five lanes at today’s addresses, then Banned', () => {
    expect(fearless.options.map((one) => one.label)).toEqual(['Top', 'Jgl', 'Mid', 'ADC', 'Sup', 'Banned']);
    expect(fearless.options.map((one) => one.href)).toEqual(
      [...LANE_ORDER, 'banned'].map((lane) => `/g/customs/mode?lane=${lane}`),
    );
  });

  it('builds a lane’s wall from its usual champions: open A to Z, then banned A to Z', () => {
    const wall = stageWall(fearless.champions, 'mid');
    const banned = new Set(pool.champions.map((champion) => champion.id));
    expect(wall.every((champion) => championLane(champion.id) === 'mid')).toBe(true);
    expect(wall.length).toBe(
      listChampions().filter((champion) => championLane(champion.id) === 'mid').length,
    );
    const states = wall.map((champion) => champion.state);
    expect(states.lastIndexOf('open')).toBeLessThan(states.indexOf('banned'));
    for (const state of ['open', 'banned'] as const) {
      const names = wall.filter((champion) => champion.state === state).map((champion) => champion.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    }
    expect(wall.filter((champion) => champion.state === 'banned').every((c) => banned.has(c.id))).toBe(true);
    expect(stageWall(fearless.champions, 'banned')).toHaveLength(counts.banned);
  });

  it('says why a banned one is banned in the pool’s own sentence, and the mode in one line', () => {
    expect(fearless.bannedWhy).toBe(fearlessPoolSince('Thu 1 Oct', 4));
    expect(fearless.line).toBe('Fearless, rated. Played champions are banned next game.');
    expect(fearless.outSay).toBeNull();
  });

  it('an id the roster does not have is banned, never open, and has a name where a picture would be', () => {
    const odd = {
      ...pool,
      champions: [...pool.champions, { id: 99_999, name: 'Champion 99999', role: null }],
    };
    const withOdd = stage({ pool: odd.champions }, undefined, odd);
    const unknown = named(withOdd, 'Champion 99999');
    expect(unknown).toMatchObject({ state: 'banned', lane: null, face: null });
    expect(withOdd.banned.big).toBe(String(counts.banned + 1));
    expect(stageWall(withOdd.champions, 'banned')).toContain(unknown);
    for (const lane of LANE_ORDER) expect(stageWall(withOdd.champions, lane)).not.toContain(unknown);
    expect(champLabel(unknown, null)).toBe('Champion 99999, banned');
  });

  it('nothing banned yet: every champion is open, and there is no Banned to choose', () => {
    const fresh = stage({ lane: 'banned', pool: [] }, undefined, EMPTY);
    expect(fresh.options.map((one) => one.id)).toEqual([...LANE_ORDER]);
    expect(fresh.choice).toBe('top');
    expect(option(fresh, 'top').say).toEqual({
      wide: 'Every champion is open.',
      tall: 'Every champion is open.',
    });
    expect(fresh.banned.big).toBe('0');
    expect(fresh.bannedWhy).toBeNull();
    expect(fresh.champions.every((champion) => champion.state === 'open')).toBe(true);
  });

  it('a game that is not rated bans nothing, and the line promises nothing (M15.15)', () => {
    const next = view({ standing: 'fearless', pending: null, rated: false }, pool);
    expect(stageLine(next)).toBe("Fearless. Next game isn't rated, so it bans nothing.");
    const now = view({ standing: 'fearless', pending: null, rated: null }, pool, {
      standing: 'fearless',
      mode: { id: 'fearless' },
      rated: false,
    });
    expect(stageLine(now)).toBe("Fearless. This game isn't rated, so it bans nothing.");
  });
});

describe('Normal', () => {
  it('a paused pool bans nobody: every champion is open, wall and all', () => {
    const normal = stage({ lane: 'support' }, { standing: 'normal', pending: null, rated: null });
    expect(normal.choice).toBe('support');
    expect(normal.champions.every((champion) => champion.state === 'open')).toBe(true);
    expect(normal.options.map((one) => one.id)).toEqual([...LANE_ORDER]);
    expect(option(normal, 'support').say.wide).toBe('Every champion is open.');
    expect(normal.banned.big).toBe('0');
    expect(normal.line).toBe('Normal, rated.');
    expect(stageWall(normal.champions, 'support').length).toBeGreaterThan(10);
  });
});

describe('class wars', () => {
  const tanks = new Set(classPool('Tank', championTable()));

  it('on a Normal night: the class is open, everyone else is not a tank, and nothing is banned', () => {
    const wars = stage({}, { standing: 'normal', pending: { id: 'class', tag: 'Tank' }, rated: null });
    expect(wars.outSay).toBe('Not a tank.');
    for (const champion of wars.champions) {
      expect(champion.state, champion.name).toBe(tanks.has(champion.id) ? 'open' : 'out');
    }
    expect(wars.options.map((one) => one.id)).toEqual([...LANE_ORDER]);
    expect(wars.line).toBe('Next game: Class wars, tanks only. Not rated.');
    const wall = stageWall(wars.champions, 'top');
    expect(wall.length).toBeGreaterThan(0);
    expect(wall.every((champion) => tanks.has(champion.id))).toBe(true);
    const ahri = named(wars, 'Ahri');
    expect(champSay(ahri, wars.outSay)).toBe('Ahri. Not a tank.');
    expect(champLabel(ahri, wars.outSay)).toBe('Ahri, not a tank');
  });

  it('a lane no tank usually plays has no wall: the sentence says so, with the page’s own line', () => {
    const wars = stage({}, { standing: 'normal', pending: { id: 'class', tag: 'Tank' }, rated: null });
    const adc = option(wars, 'adc');
    expect(stageWall(wars.champions, 'adc')).toEqual([]);
    expect(adc.say).toEqual({ wide: 'No tank usually plays ADC.', tall: 'No tank usually plays ADC.' });
    expect(adc.note).toBe('No tank is usually played here. Any tank on this list may go adc.');
    expect(option(wars, 'top').note).toBeNull();
  });

  it('on a Fearless night the banned tanks are the bans, as the sheet counts them', () => {
    const pool = demoPool(false);
    const wars = stage({}, { standing: 'fearless', pending: { id: 'class', tag: 'Assassin' }, rated: null });
    const within = classPool('Assassin', championTable());
    const bannedHere = within.filter((id) => pool.champions.some((champion) => champion.id === id)).length;
    expect(bannedHere).toBeGreaterThan(0);
    expect(wars.banned.big).toBe(String(bannedHere));
    expect(option(wars, 'banned').open.big).toBe(String(within.length - bannedHere));
    expect(wars.outSay).toBe('Not an assassin.');
  });
});

describe('region wars', () => {
  const row = {
    standing: 'normal',
    pending: { id: 'region', blue: 'ionia', red: 'noxus' },
    rated: null,
  } as const;

  it('before anyone has a side, both regions are open and each square says whose it is', () => {
    const wars = stage({}, row);
    const yasuo = named(wars, 'Yasuo');
    expect(yasuo).toMatchObject({ state: 'open', pick: 'blue' });
    expect(champSay(yasuo, wars.outSay)).toBe('Yasuo. Open for Blue.');
    expect(champLabel(yasuo, wars.outSay)).toBe('Yasuo, open for Blue');
    expect(named(wars, 'Darius')).toMatchObject({ state: 'open', pick: 'red' });
    expect(champSay(named(wars, 'Garen'), wars.outSay)).toBe('Garen. Not from Ionia or Noxus.');
    expect(wars.line).toBe('Next game: Region wars. Blue: Ionia · Red: Noxus. Not rated.');
  });

  it('seated on red, only Noxus is open, and nothing has to say whose it is', () => {
    const wars = stage({ viewerSide: 'red' }, row);
    expect(named(wars, 'Darius')).toMatchObject({ state: 'open' });
    expect(named(wars, 'Darius').pick).toBeUndefined();
    expect(champSay(named(wars, 'Yasuo'), wars.outSay)).toBe('Yasuo. Not from Noxus.');
    expect(stageWall(wars.champions, 'top').every((champion) => champion.state === 'open')).toBe(true);
  });

  it('a champion of both regions is open for both', () => {
    const wars = stage(
      {},
      { standing: 'normal', pending: { id: 'region', blue: 'piltover', red: 'zaun' }, rated: null },
    );
    expect(champSay(named(wars, 'Vi'), wars.outSay)).toBe('Vi. Open for both.');
  });
});

describe('mirror match', () => {
  it('on a Normal night says the rule, with every champion open', () => {
    const mirror = stage({}, { standing: 'normal', pending: { id: 'mirror' }, rated: null });
    expect(option(mirror, 'top').say.wide).toBe('Same champion as your lane opponent.');
    expect(mirror.champions.every((champion) => champion.state === 'open')).toBe(true);
    // Mirror match is rated as usual; class and region wars are not, by default.
    expect(mirror.line).toBe('Next game: Mirror match. Rated.');
  });

  it('on a Fearless night the bans still stand (M15.14)', () => {
    const mirror = stage({}, { standing: 'fearless', pending: { id: 'mirror' }, rated: null });
    expect(mirror.banned.big).toBe(String(fearlessCounts(demoPool(false)).banned));
    expect(option(mirror, 'top').say.wide).toBe('Who’s open for top?');
  });
});

describe('the find box', () => {
  const { champions } = stage({});
  const names = (query: string) => stageFind(champions, query).map((champion) => champion.name);

  it('ignores spaces, dots and apostrophes, as the panel’s box does', () => {
    for (const query of ["Kai'Sa", 'kaisa', 'KAI SA', ' kai sa ']) expect(names(query)).toEqual(["Kai'Sa"]);
    for (const query of ['Dr. Mundo', 'drmundo', 'dr mundo']) expect(names(query)).toEqual(['Dr. Mundo']);
    for (const champion of listChampions()) {
      expect(flatName(champion.name)).toBe(normalizeFearlessQuery(champion.name));
    }
  });

  it('answers while typing: the exact name first, then names that start with it', () => {
    expect(names('vi')).toEqual(['Vi', 'Viego', 'Viktor']);
    expect(names('le')).toEqual(['LeBlanc', 'Lee Sin', 'Leona']);
    expect(names('thr')).toEqual(['Thresh']);
  });

  it('finds a later word and the initials', () => {
    expect(names('sol')).toEqual(['Aurelion Sol']);
    expect(names('fortune')).toEqual(['Miss Fortune']);
    expect(names('mf')).toEqual(['Miss Fortune']);
    expect(names('zix')).toEqual(["Kha'Zix"]);
  });

  it('falls back to a match inside a name, and to nothing', () => {
    expect(names('eemo')).toEqual(['Teemo']);
    expect(names('zzzz')).toEqual([]);
    expect(names('  ')).toEqual([]);
    expect(names("'.")).toEqual([]);
  });
});

describe('the words', () => {
  it('have no dash and no exclamation mark, in any mode', () => {
    const rows = [
      { standing: 'fearless', pending: null, rated: null },
      { standing: 'normal', pending: null, rated: false },
      { standing: 'fearless', pending: { id: 'class', tag: 'Marksman' }, rated: null },
      {
        standing: 'normal',
        pending: { id: 'region', blue: 'bandle-city', red: 'shadow-isles' },
        rated: null,
      },
      { standing: 'fearless', pending: { id: 'mirror' }, rated: null },
    ] as const;
    for (const row of rows) {
      for (const viewerSide of [null, 'blue'] as const) {
        const one = stage({ viewerSide }, row);
        const said = [
          one.line,
          one.outSay,
          one.bannedWhy,
          one.banned.small,
          ...one.options.flatMap((o) => [o.label, o.say.wide, o.say.tall, o.open.small, o.note]),
          ...one.champions.slice(0, 40).map((champion) => champSay(champion, one.outSay)),
        ].join(' ');
        expect(said).not.toMatch(/[\u2013\u2014!]/);
      }
    }
  });
});

describe('the picture on a square', () => {
  it('is the champion’s own square at the pin, through the optimizer', () => {
    const face = TABLES.faceOf(103);
    expect(face).toBe('Ahri');
    expect(faceUrl(face ?? '')).toBe(optimizedImageUrl(ddragonChampionIconUrl(103) ?? '', FACE_WIDTH));
    // Wukong's file is `MonkeyKing`: the table's name, never the display name.
    expect(faceUrl(TABLES.faceOf(62) ?? '')).toContain('MonkeyKing.png');
    expect(TABLES.faceOf(99_999)).toBeNull();
  });

  it('asks for a width Next’s optimizer accepts, from a host next.config allows', () => {
    const sizes = [...(nextConfig.images?.imageSizes ?? imageConfigDefault.imageSizes)];
    expect(sizes).toContain(FACE_WIDTH);
    const source = new URL(decodeURIComponent(faceUrl('Ahri').split('url=')[1]?.split('&')[0] ?? ''));
    expect(hasRemoteMatch([], nextConfig.images?.remotePatterns ?? [], source)).toBe(true);
  });
});
