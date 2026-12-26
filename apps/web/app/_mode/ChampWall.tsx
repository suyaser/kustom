'use client';

import Link from 'next/link';
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FEARLESS_LANE_FILTER, FEARLESS_SEARCH_EMPTY } from '@/lib/fearless/copy';
import {
  champLabel,
  champSay,
  FACE_WIDTH,
  faceUrl,
  flatName,
  type ModeStage,
  STAGE_FIND_CLEAR,
  STAGE_FIND_LABEL,
  STAGE_FIND_PLACEHOLDER,
  STAGE_WALL_LABEL,
  type StageOption,
  stageFind,
  stageWall,
} from '@/lib/mode/stage';
import { Mid, Say, Slab } from '../_hall/parts';
import { Stage } from '../_hall/Stage';
import { tileWall } from '../_hall/tiles';
import type { Scene } from '../_hall/types';

/**
 * The hall behind the wall: every desk dark, the light low so the squares carry it, and each wing one
 * wall without seams (it says one number, not five names).
 */
const SCENE: Scene = {
  place: 'picks',
  seats: ['off', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off'],
  left: 'white',
  right: 'white',
  power: 0.1,
  mine: -1,
  cup: 0.2,
  panels: false,
};

/** A place in the hall as a CSS number: four decimals are far under a pixel. */
const at = (value: number): number => Math.round(value * 10_000) / 10_000;

/**
 * The mode page's stage (docs/05-design.md 16, M24): one sentence, the find box and the lanes on the
 * middle screen, the counts on the wings, and one square per champion on the floor under them. The
 * page's one answer is `Who's open for my lane?`; typing a name, or pointing at a square, answers
 * `Is this one open?` in the same place.
 *
 * A client leaf because three things react: the find box, the square under the pointer or the
 * keyboard, and the lane. The lanes are real links (today's `?lane=` addresses), so with no
 * JavaScript the server draws the lane that was asked for; with it, a tap swaps the wall at once and
 * the address follows without a new history entry, so Back still leaves the page.
 *
 * It shows and never asks: no square picks anything (the bot is the referee).
 */
export function ChampWall({ stage }: { stage: ModeStage }) {
  const [choice, setChoice] = useState(stage.choice);
  const [query, setQuery] = useState('');
  const [hot, setHot] = useState<number | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const statusId = useId();

  const option = stage.options.find((one) => one.id === choice) ?? stage.options[0];
  const typing = flatName(query) !== '';
  const found = useMemo(
    () => (typing ? stageFind(stage.champions, query) : null),
    [stage.champions, query, typing],
  );
  const wall = useMemo(() => found ?? stageWall(stage.champions, choice), [found, stage.champions, choice]);
  const wide = useMemo(() => tileWall(wall.length, false), [wall.length]);
  const tall = useMemo(() => tileWall(wall.length, true), [wall.length]);

  // The square pointed at, else the best match for what was typed.
  const hit = found?.[0];
  const shown = (hot === null ? undefined : wall.find((champion) => champion.id === hot)) ?? hit;
  const said = shown === undefined ? null : champSay(shown, stage.outSay);
  const text = said ?? (typing ? FEARLESS_SEARCH_EMPTY : (option?.say.wide ?? ''));
  const line =
    shown?.state === 'banned' && stage.bannedWhy !== null
      ? stage.bannedWhy
      : shown === undefined && !typing && option?.note != null
        ? option.note
        : stage.line;

  // The square that holds the wall's Tab stop: the one on the screen, else the first.
  const stop = wall.some((champion) => champion.id === shown?.id) ? shown?.id : wall[0]?.id;

  // A lane's pictures are fetched when it is pointed at, so its wall is not a wall of names for a
  // moment after the tap (the sprite sheets' rule, M14.45: on intent, never before).
  const warmed = useRef<Set<string>>(new Set());
  function warm(next: StageOption): void {
    if (warmed.current.has(next.id)) return;
    warmed.current.add(next.id);
    for (const champion of stageWall(stage.champions, next.id)) {
      if (champion.face !== null) new Image().src = faceUrl(champion.face);
    }
  }

  // One Tab stop for the whole wall, then the arrows: forty squares are not forty stops on the way
  // to the sheet. Up and down go by the row the screen in front of you has.
  function onKeys(event: KeyboardEvent<HTMLDivElement>): void {
    const squares = [...event.currentTarget.querySelectorAll<HTMLElement>('.st-tile')];
    const from = squares.indexOf(event.target as HTMLElement);
    if (from === -1) return;
    // Printed flat (`_skin/fight.css`) the squares wrap by the window's width: count the first row.
    const flat = event.currentTarget.closest('[data-skin]') !== null;
    const second = flat ? squares.findIndex((one) => one.offsetTop > (squares[0]?.offsetTop ?? 0)) : -1;
    const hall = window.innerWidth / window.innerHeight <= 0.82 ? tall.cols : wide.cols;
    const row = second > 0 ? second : hall;
    const to =
      event.key === 'ArrowRight'
        ? from + 1
        : event.key === 'ArrowLeft'
          ? from - 1
          : event.key === 'ArrowDown'
            ? from + row
            : event.key === 'ArrowUp'
              ? from - row
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? squares.length - 1
                  : null;
    if (to === null) return;
    event.preventDefault();
    squares[Math.max(0, Math.min(squares.length - 1, to))]?.focus();
  }

  function pick(event: MouseEvent<HTMLAnchorElement>, next: StageOption): void {
    // A new tab or a new window is the browser's: the link itself answers that.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setChoice(next.id);
    setQuery('');
    setHot(null);
    window.history.replaceState(null, '', next.href);
  }

  return (
    <Stage
      scene={SCENE}
      center={
        <Mid className="pk-mid">
          <Say size={text.length > 24 ? 'm' : 'l'}>
            {said !== null || typing || option === undefined || option.say.wide === option.say.tall ? (
              text
            ) : (
              <>
                <span className="pk-wide">{option.say.wide}</span>
                <span className="pk-tall">{option.say.tall}</span>
              </>
            )}
          </Say>
          <label className="st-find">
            <span className="sr-only">{STAGE_FIND_LABEL}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="pk-glass">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
              <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
            </svg>
            <input
              ref={box}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={STAGE_FIND_PLACEHOLDER}
              value={query}
              aria-describedby={statusId}
              onChange={(event) => {
                setQuery(event.target.value);
                setHot(null);
              }}
            />
            {query === '' ? null : (
              <button
                type="button"
                className="pk-clear"
                aria-label={STAGE_FIND_CLEAR}
                onClick={() => {
                  setQuery('');
                  setHot(null);
                  box.current?.focus();
                }}
              >
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              </button>
            )}
          </label>
          <nav className="st-seg" aria-label={FEARLESS_LANE_FILTER}>
            {stage.options.map((one) => (
              <Link
                key={one.id}
                href={one.href}
                // A tap swaps the wall here; the link is for a page with no JavaScript and for a new tab.
                prefetch={false}
                scroll={false}
                aria-current={one.id === option?.id ? 'page' : undefined}
                onPointerEnter={() => warm(one)}
                onFocus={() => warm(one)}
                onClick={(event) => pick(event, one)}
              >
                {one.label}
              </Link>
            ))}
          </nav>
          <p className="st-line" data-small="">
            {line}
          </p>
          {/* The find box's answer, said once: the screen above changes too fast to be a live region. */}
          <p id={statusId} role="status" className="sr-only">
            {typing ? (hit === undefined ? FEARLESS_SEARCH_EMPTY : champSay(hit, stage.outSay)) : ''}
          </p>
        </Mid>
      }
      left={
        option === undefined ? null : (
          <Slab side="L" big={option.open.big} small={option.open.small} lit={option.id !== 'banned'} />
        )
      }
      right={
        <Slab side="R" big={stage.banned.big} small={stage.banned.small} lit={option?.id === 'banned'} />
      }
      tiles={
        <div className="st-tiles" role="toolbar" aria-label={STAGE_WALL_LABEL} onKeyDown={onKeys}>
          {wall.map((champion, index) => {
            const far = wide.spots[index];
            const near = tall.spots[index];
            if (far === undefined || near === undefined) return null;
            return (
              <button
                key={champion.id}
                type="button"
                className="st-tile"
                aria-label={champLabel(champion, stage.outSay)}
                data-no={champion.state === 'open' ? undefined : ''}
                data-hot={shown?.id === champion.id ? '' : undefined}
                tabIndex={champion.id === stop ? 0 : -1}
                style={
                  {
                    '--s': at(wide.size),
                    '--tx': at(far.x),
                    '--ty': at(far.y),
                    '--tz': at(far.z),
                    '--tr': `${at(far.ry)}rad`,
                    '--ps': at(tall.size),
                    '--px': at(near.x),
                    '--py': at(near.y),
                  } as CSSProperties
                }
                onPointerEnter={() => setHot(champion.id)}
                // A finger has no hover to end: the square it tapped stays on the screen.
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setHot(null);
                }}
                onFocus={() => setHot(champion.id)}
                onBlur={() => setHot(null)}
                onClick={() => setHot(champion.id)}
              >
                {/* Under the picture: what the square says when there is none, or it does not load. */}
                <span className="pk-name">{champion.name}</span>
                {champion.face === null ? null : (
                  // biome-ignore lint/performance/noImgElement: next/image would wrap each of forty squares in its own client component
                  <img
                    src={faceUrl(champion.face)}
                    width={FACE_WIDTH}
                    height={FACE_WIDTH}
                    decoding="async"
                    draggable={false}
                    alt=""
                  />
                )}
              </button>
            );
          })}
        </div>
      }
    />
  );
}
