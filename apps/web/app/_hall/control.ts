import type { Arena } from './engine/arena';
import type { Hall, HallShow } from './hall';
import type { Scene, Tint } from './types';

/**
 * How the hall is drawn on this machine. `still`: a picture (the first paint, no JavaScript, no WebGL,
 * and all through a game). `film`: the 3D engine draws one full picture each time something changes.
 * `live`: it moves.
 */
export type HallMode = 'still' | 'film' | 'live';

export interface HallState {
  mode: HallMode;
  /** Somebody has walked from one page to another: from then on a page's words come on with the light. */
  moved: boolean;
}

interface Page {
  stage: HTMLElement;
  scene: Scene;
}

/** How long the picture takes to come back over the 3D (`hall.css`). */
const FADE_MS = 800;
/** A win that ended while the hall was asleep is still celebrated, if the hall is up again by then. */
const OWED_MS = 15_000;

/**
 * Decides when there is a 3D hall at all, and stands between it and the pages (docs/05-design.md 16.5,
 * M24). Rules it keeps:
 *
 * - The page comes first: the engine is fetched after the page has loaded and the browser is idle, and
 *   anything that goes wrong with it leaves the still picture, which is a whole page.
 * - Nothing runs next to a game: while the page on stage says one is on (`Scene.rest`), the engine is
 *   thrown away and the graphics card is free.
 * - It never follows the mouse of a window that is not in use.
 */
export class HallControl implements Hall {
  private pages: Page[] = [];
  private page: Page | null = null;
  /** The page before, as it was: two tabs may share one element, so the place counts too. */
  private seen: Page | null = null;
  private room: HTMLElement | null = null;
  private arena: Arena | null = null;
  private loading = false;
  private broken = false;
  private owed: { color: Tint; until: number } | null = null;

  constructor(private readonly tell: (change: (state: HallState) => HallState) => void) {}

  /* ------------------------------------------------ for the pages */

  adopt(stage: HTMLElement, scene: Scene): void {
    const known = this.pages.find((page) => page.stage === stage);
    if (known === undefined) this.pages.push({ stage, scene });
    else known.scene = scene;
    this.choose(stage);
  }

  release(stage: HTMLElement): void {
    this.pages = this.pages.filter((page) => page.stage !== stage);
    this.choose(null);
    // A page that was only hidden shows again in this same commit (`PendingMain`): look once more after it.
    queueMicrotask(() => this.choose(null));
  }

  show(): HallShow | null {
    return this.arena?.show() ?? null;
  }

  party(color: Tint): void {
    if (this.arena !== null) this.arena.party(color);
    else this.owed = { color, until: performance.now() + OWED_MS };
  }

  /** The page on stage is the last one that can be seen. `told`: this one has something new to say. */
  private choose(told: HTMLElement | null): void {
    const page = this.pages.findLast((one) => one.stage.clientHeight > 0) ?? null;
    const other = page?.stage !== this.page?.stage;
    this.page = page;
    if (page === null || (!other && page.stage !== told)) return;
    const seen = this.seen;
    const arrived = seen !== null && (seen.stage !== page.stage || seen.scene.place !== page.scene.place);
    this.seen = { ...page };
    if (arrived) this.tell((state) => (state.moved ? state : { ...state, moved: true }));
    if (page.scene.rest === true) this.sleep();
    else if (this.arena !== null) this.arena.adopt(page.stage, page.scene, arrived);
    else this.plan();
  }

  /* ------------------------------------------------ the hall's own life */

  /** Call once the shell is in the page; returns the way out. */
  mount(root: HTMLElement, room: HTMLElement): () => void {
    if (!able()) return () => {};
    this.room = room;
    const off = new AbortController();
    const { signal } = off;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    calm.addEventListener('change', () => this.arena?.setCalm(calm.matches), { signal });
    const theme = new MutationObserver(() => this.arena?.setDay(isDay()));
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    const size = new ResizeObserver(() => this.arena?.resize());
    size.observe(room);
    document.addEventListener('visibilitychange', () => this.arena?.wake(0.3), { signal });

    window.addEventListener(
      'pointermove',
      (event) => {
        if (this.arena === null || event.pointerType !== 'mouse' || !document.hasFocus()) return;
        this.arena.point(
          (event.clientX / window.innerWidth) * 2 - 1,
          (event.clientY / window.innerHeight) * 2 - 1,
        );
        root.style.cursor = this.deskUnder(event) === null ? '' : 'pointer';
      },
      { signal, passive: true },
    );
    // A desk is a way to its player, like the panel above it.
    root.addEventListener('click', (event) => this.deskUnder(event)?.click(), { signal });
    // A row of the table lights its pillar, under the mouse and under the keyboard.
    const point = (event: Event) => {
      const row = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-point]') : null;
      this.arena?.pillar(row === null ? -1 : Number(row.dataset.point));
    };
    root.addEventListener('pointerover', point, { signal, passive: true });
    root.addEventListener('focusin', point, { signal });
    root.addEventListener('pointerleave', () => this.arena?.pillar(-1), { signal });

    this.plan();
    return () => {
      off.abort();
      theme.disconnect();
      size.disconnect();
      this.room = null;
      this.arena?.dispose();
      this.arena = null;
    };
  }

  /** Fetches the engine when the page has nothing better to do. */
  private plan(): void {
    if (this.loading || this.broken || this.arena !== null) return;
    if (this.room === null || this.page === null || this.page.scene.rest === true) return;
    this.loading = true;
    whenIdle(() => {
      this.load()
        .catch(() => {
          this.broken = true;
        })
        .finally(() => {
          this.loading = false;
          // Something changed while it was being built: a game began and ended, or the shell remounted.
          this.plan();
        });
    });
  }

  private async load(): Promise<void> {
    const { room, page } = this;
    if (room === null || page === null || page.scene.rest === true) return;
    const { openArena } = await import('./engine/arena');
    const arena = await openArena({
      room,
      stage: page.stage,
      scene: page.scene,
      calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      day: isDay(),
      onMode: (mode) => {
        if (this.arena === arena) this.tell((state) => ({ ...state, mode }));
      },
      onLost: () => {
        if (this.arena !== arena) return;
        this.broken = true;
        this.sleep();
      },
    });
    const now = this.page;
    if (this.room !== room || now === null || now.scene.rest === true) {
      arena.dispose();
      return;
    }
    this.arena = arena;
    arena.adopt(now.stage, now.scene, false);
    arena.setDay(isDay());
    arena.begin();
    if (this.owed !== null && performance.now() < this.owed.until) arena.party(this.owed.color);
    this.owed = null;
  }

  /** Back to the picture; the engine gives the graphics card back as soon as nobody sees it. */
  private sleep(): void {
    const { arena } = this;
    this.arena = null;
    this.tell((state) => (state.mode === 'still' ? state : { ...state, mode: 'still' }));
    if (arena !== null) setTimeout(() => arena.dispose(), FADE_MS);
  }

  /** The link of the player whose desk is under the mouse. Words and buttons come before desks. */
  private deskUnder(event: MouseEvent): HTMLElement | null {
    const { arena, page } = this;
    const bare = event.target instanceof Element && event.target.matches('.stage, .stage-view, .stage-cam');
    if (arena === null || page === null || !bare) return null;
    const box = page.stage.getBoundingClientRect();
    const seat = arena.seatUnder(event.clientX - box.left, event.clientY - box.top);
    if (seat < 0) return null;
    const row = `[data-screen="${seat < 5 ? 'L' : 'R'}"] [data-row="${seat % 5}"] a[href]`;
    return page.stage.querySelector<HTMLElement>(row);
  }
}

/** WebGL 2, and nobody asked to save data. */
function able(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined' || typeof ResizeObserver === 'undefined') return false;
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  return connection?.saveData !== true;
}

function isDay(): boolean {
  return document.documentElement.dataset.theme === 'day';
}

function whenIdle(then: () => void): void {
  const idle = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => then(), { timeout: 1500 });
    else setTimeout(then, 200);
  };
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}
