// One count to ten. One canvas, one clock, no picture drawn before the start or after the end.
import type {
  Booth,
  BoothOptions,
  BoothSound,
  EndReport,
  Item,
  Mark,
  RemoteThrow,
  SoundOptions,
  StartOptions,
  Target,
} from '../booth';
import { load, loaded, pic, type PicName } from './assets';
import { dice, pack, POINTS, STAGE_AT, unpack } from './marks';
import {
  addMarks,
  dropHead,
  film,
  hurt,
  lookOf,
  meat,
  onPaper,
  print,
  printPoster,
  SHAPE,
  smear,
  stampAll,
  star,
  trail,
  type Drip,
  type Look,
  type Poster,
} from './poster';
import {
  CAP,
  fit,
  GOLD,
  INK,
  letters,
  PAPER,
  sheet,
  small,
  smallWidth,
  stampLetters,
  strip,
  type G,
  type Tone,
} from './print';

export const WORDS = [
  'WA7ED',
  'ETNEIN',
  'TALATA',
  'ARBA3A',
  'KHAMSA',
  'SETTA',
  'SAB3A',
  'TAMANYA',
  'TES3A',
  '3ASHARA',
];
/** Ten words in seven and a half seconds. The first word comes with the first throw, or when nobody throws for a while. */
const FLY = 0.28,
  SECONDS = 7.5,
  BEAT = SECONDS / 10,
  ARRIVE = 0.36,
  PATIENCE = [1.3, 4];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  mix = (a: number, b: number, t: number) => a + (b - a) * t,
  out3 = (t: number) => 1 - (1 - t) ** 3,
  back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

interface Flight {
  item: Item;
  pic: PicName;
  t: number;
  d: number;
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  on: [number, number] | null;
  at: [number, number] | null;
  spin: number;
  turn: number;
  size: number;
  tag: HTMLCanvasElement | null;
  past: number;
}
interface Bit {
  row: number;
  col: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  age: number;
  life: number;
}
interface Live {
  l: Look;
  t: number;
}
interface Run {
  l: Look;
  d: Drip;
  t: number;
  done: number;
}
interface Slide {
  l: Look;
  t: number;
  done: number;
}
interface Fall {
  pic: PicName;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  w: number;
  t: number;
}
interface Pop {
  text: string;
  x: number;
  y: number;
  t: number;
  size: number;
  gold: boolean;
}
interface Slap {
  n: number;
  t: number;
}

export class Stage implements Booth {
  readonly ready: Promise<void>;
  busy = false;
  private c: HTMLCanvasElement;
  private g: G;
  private view: Window & typeof globalThis;
  private raf = 0;
  private last = 0;
  private dead = false;
  private waiting = 0;
  private w = 0;
  private h = 0;
  private s = 1;
  private U = 1;
  private target: Target | null = null;
  private o: StartOptions = {};
  private P: Poster | null = null;
  private list: Mark[] = [];
  private total = 0;
  private wall: HTMLCanvasElement | null = null;
  private wg: G | null = null;
  private rest = { x: 0, y: 0, room: 0, top: 0, nail: 0 };
  private pose = { x: 0, y: 0, a: 0, k: 1, vx: 0, vy: 0, va: 0, vk: 0 };
  private cam = { x: 0, y: 0, vx: 0, vy: 0 };
  private clock = 0;
  private arrive = 0;
  private freeze = 0;
  private phase = 0;
  private hop = { x: 0, y: 0, a: 0, t: 0 };
  private count = 0;
  private flash = 0;
  private r = dice(1);
  private hand: Item = 'tomato';
  private handAt = 0;
  private handPic: PicName = 'tomato1';
  private aim = 0.5;
  private age = 0;
  private waited = 0;
  private grab: { x: number; y: number; id: number } | null = null;
  private sight: [number, number] = [0, 0];
  private seen = false;
  private calm = false;
  private thrown = 0;
  private missed = 0;
  private run = 0;
  private longest = 0;
  private hits = 0;
  private faces = 0;
  private mine: Mark[] = [];
  private numAt = 9;
  private flights: Flight[] = [];
  private bits: Bit[] = [];
  private pops: Live[] = [];
  private runs: Run[] = [];
  private slides: Slide[] = [];
  private falls: Fall[] = [];
  private words: Pop[] = [];
  private slaps: Slap[] = [];
  private tags = new Map<string, HTMLCanvasElement>();
  private onTap: (e: PointerEvent) => void;
  private onMove: (e: PointerEvent) => void;
  private onLift: (e: PointerEvent) => void;
  private onKey: (e: KeyboardEvent) => void;

  constructor(
    private box: HTMLElement,
    private opt: BoothOptions,
  ) {
    this.view = (box.ownerDocument.defaultView ?? window) as Window & typeof globalThis;
    const c = box.ownerDocument.createElement('canvas');
    this.c = c;
    c.style.cssText =
      'display:block;width:100%;height:100%;outline:none;touch-action:none;cursor:crosshair;user-select:none;-webkit-tap-highlight-color:transparent';
    c.tabIndex = 0;
    c.setAttribute('role', 'application');
    c.setAttribute(
      'aria-label',
      'Throw at the poster. Press the face, or press space. The arrows aim, Escape stops.',
    );
    box.append(c);
    this.g = c.getContext('2d', { alpha: false })!;
    this.calm = this.view.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false;
    const spot = (e: PointerEvent): [number, number] => {
      const b = c.getBoundingClientRect();
      return [((e.clientX - b.left) / b.width) * this.w, ((e.clientY - b.top) / b.height) * this.h];
    };
    this.onTap = (e) => {
      if (e.button) return;
      e.preventDefault();
      this.seen = false;
      const [x, y] = spot(e);
      if (this.inReach(x, y)) {
        this.grab = { x, y, id: e.pointerId };
        try {
          c.setPointerCapture(e.pointerId);
        } catch {
          /* a finger that is gone already */
        }
        return;
      }
      this.tap(x, y);
    };
    // a press on the thing itself throws it at the face, a flick throws it the way the finger went
    this.onLift = (e) => {
      const a = this.grab;
      if (!a || a.id !== e.pointerId) return;
      this.grab = null;
      const [x, y] = spot(e),
        [fx, fy] = this.eye(),
        dx = x - a.x,
        dy = y - a.y;
      if (dy < -16 * this.U) this.tap(a.x + (dx / dy) * (fy - a.y), fy);
      else this.tap(fx, fy);
    };
    this.onKey = (e) => {
      const by = (
        { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
          string,
          [number, number]
        >
      )[e.key];
      if (by) {
        e.preventDefault();
        this.seen = true;
        this.sight = [
          clamp(this.sight[0] + by[0] * 0.07, -0.45, 0.45),
          clamp(this.sight[1] + by[1] * 0.07, -0.5, 0.75),
        ];
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        this.seen = true;
        this.tap(...this.eye(this.sight));
      }
    };
    this.onMove = (e) => {
      const b = c.getBoundingClientRect();
      this.aim = clamp((e.clientX - b.left) / b.width, 0, 1);
    };
    c.addEventListener('pointerdown', this.onTap);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onLift);
    c.addEventListener('pointercancel', () => {
      this.grab = null;
    });
    c.addEventListener('keydown', this.onKey);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    this.ready = load(opt.assets, []);
  }
  private hear(name: BoothSound, o: SoundOptions = {}): void {
    try {
      this.opt.onSound?.(name, o);
    } catch (e) {
      console.warn(e);
    }
  }

  // ------------------------------------------------------------ from outside
  start(target: Target, o: StartOptions = {}): void {
    if (this.dead) return;
    this.view.cancelAnimationFrame(this.raf);
    this.target = target;
    this.o = o;
    this.busy = true;
    const me = ++this.waiting;
    if (loaded(target.champ)) this.begin();
    else
      void load(this.opt.assets, [target.champ]).then(() => {
        if (!this.dead && me === this.waiting) this.begin();
      });
  }
  private begin(): void {
    const t = this.target!;
    this.list = [...t.marks];
    this.total = t.hits;
    this.r = dice(this.o.seed ?? Math.floor(Math.random() * 1e9));
    this.flights = [];
    this.bits = [];
    this.pops = [];
    this.runs = [];
    this.slides = [];
    this.falls = [];
    this.words = [];
    this.slaps = [];
    this.mine = [];
    this.thrown = this.missed = this.run = this.longest = this.hits = this.faces = this.count = 0;
    this.clock = 0;
    this.age = 0;
    this.waited = 0;
    this.grab = null;
    this.sight = [0, 0];
    this.seen = !!this.o.keys;
    this.freeze = 0;
    this.phase = 0;
    this.flash = 0;
    this.arrive = this.o.still ? ARRIVE : 0;
    this.numAt = 9;
    this.hop = { x: 0, y: 0, a: 0, t: 0 };
    this.pose = { x: 0, y: 0, a: 0, k: 1, vx: 0, vy: 0, va: 0, vk: 0 };
    this.cam = { x: 0, y: 0, vx: 0, vy: 0 };
    this.lay();
    this.next(true);
    this.last = 0;
    this.draw();
    if (this.opt.clock !== 'hand') this.raf = this.view.requestAnimationFrame(this.tick);
  }
  remote(t: RemoteThrow): void {
    const m = 'mark' in t ? t.mark : pack(t.item, t.x, t.y);
    if (!this.P || !this.busy) {
      this.list.push(m);
      this.total += POINTS[unpack(m).item];
      if (this.P) this.settle(lookOf(m));
      return;
    }
    const u = unpack(m),
      left = u.x < 0.5 !== this.r() < 0.25,
      W = this.P.W;
    this.flights.push({
      item: u.item,
      pic: this.picOf(u.item),
      t: 0,
      d: 0.44,
      x0: left ? -60 * this.U : this.w + 60 * this.U,
      y0: this.h * (0.3 + this.r() * 0.45),
      tx: 0,
      ty: 0,
      on: [u.x * W, u.y * this.P.H],
      at: null,
      spin: (left ? 1 : -1) * (5 + this.r() * 5),
      turn: this.r() * 6,
      size: this.sizeOf(u.item) * 0.8,
      tag: this.tag(t.by),
      past: 0,
    });
  }
  add(marks: Mark[]): void {
    if (!marks.length) return;
    this.list.push(...marks);
    if (this.P) addMarks(this.P, marks, this.total);
    this.total += marks.reduce((a, m) => a + POINTS[unpack(m).item], 0);
    if (this.P && !this.busy) this.draw();
  }
  leave(): EndReport | null {
    if (!this.busy || !this.P) return null;
    const r = this.report();
    this.stop();
    return r;
  }
  private report(): EndReport {
    return {
      id: this.target!.id,
      hits: this.hits,
      thrown: this.thrown,
      missed: this.missed,
      run: this.longest,
      face: this.faces,
      best: this.hits > (this.o.best ?? 0),
      mine: [...this.mine],
      marks: [...this.list],
      total: this.total,
    };
  }
  marks(): Mark[] {
    return [...this.list];
  }
  restore(marks: Mark[], hits?: number): void {
    this.list = [...marks];
    this.total = hits ?? marks.reduce((a, m) => a + POINTS[unpack(m).item], 0);
    if (!this.target) return;
    this.target = { ...this.target, marks: this.list, hits: this.total };
    if (this.P) {
      this.P = printPoster(this.target, this.P.W, this.s);
      stampAll(this.P, this.list, this.total);
      if (!this.busy) this.draw();
    }
  }
  resize(): void {
    if (!this.target || !this.P) return;
    const on = this.busy;
    this.bake();
    this.target = { ...this.target, marks: this.list, hits: this.total };
    this.lay();
    if (!on) this.draw();
  }
  stop(): void {
    if (!this.busy) return;
    this.busy = false;
    this.view.cancelAnimationFrame(this.raf);
    this.bake();
    this.flights = [];
    this.bits = [];
    this.draw();
  }
  destroy(): void {
    this.dead = true;
    this.busy = false;
    this.view.cancelAnimationFrame(this.raf);
    this.c.removeEventListener('pointerdown', this.onTap);
    this.c.removeEventListener('pointermove', this.onMove);
    this.c.removeEventListener('pointerup', this.onLift);
    this.c.removeEventListener('keydown', this.onKey);
    this.c.width = this.c.height = 1;
    this.c.remove();
    this.P = null;
    this.wall = null;
  }
  step(ms: number): void {
    if (!this.busy || !this.P) return;
    for (let left = ms; left > 0 && this.busy; left -= 1000 / 60) this.move(Math.min(left, 1000 / 60) / 1000);
    if (this.busy) this.draw();
  }

  // ------------------------------------------------------------ the place
  private lay(): void {
    const w = (this.w = Math.max(200, this.box.clientWidth)),
      h = (this.h = Math.max(260, this.box.clientHeight));
    let s = clamp(this.view.devicePixelRatio || 1, 1, 3);
    s = Math.min(s, Math.sqrt(2.4e6 / (w * h)));
    this.s = s = Math.max(1, s);
    this.U = Math.min(w / 400, h / 600);
    const U = this.U;
    this.c.width = Math.round(w * s);
    this.c.height = Math.round(h * s);
    const nail = h * 0.135,
      top = nail + 24 * U,
      W = Math.min(w * 0.74, (h - top - h * 0.115) * SHAPE);
    this.rest = { x: w / 2, y: top, top, nail, room: Math.max(18, (w - W) / 2 + W * 0.13) };
    const t = this.target!;
    this.P = printPoster(t, W, s);
    stampAll(this.P, this.list, this.total);
    this.paintWall();
    if (!this.count && this.wg) this.word(this.wg, 0);
    for (let n = 1; n <= this.count; n++) this.pasteWord(n);
  }
  private air = 16;
  private paintWall(): void {
    const A = this.air,
      [c, g] = sheet((this.w + A * 2) * this.s, (this.h + A * 2) * this.s);
    g.setTransform(this.s, 0, 0, this.s, A * this.s, A * this.s);
    const w = this.w,
      h = this.h;
    g.fillStyle = '#1a1617';
    g.fillRect(-A, -A, w + A * 2, h + A * 2);
    if (pic.wall) {
      const i = pic.wall,
        k = Math.max((w + A * 2) / i.width, (h + A * 2) / i.height);
      g.drawImage(
        i,
        w / 2 - (i.width * k) / 2,
        -A - (i.height * k - h - A * 2) * 0.2,
        i.width * k,
        i.height * k,
      );
    }
    // the lamp over the poster
    const l = g.createRadialGradient(w / 2, h * 0.3, h * 0.05, w / 2, h * 0.42, h * 0.78);
    l.addColorStop(0, 'rgba(255,240,205,.20)');
    l.addColorStop(0.45, 'rgba(255,232,190,.05)');
    l.addColorStop(0.62, 'rgba(10,8,9,.18)');
    l.addColorStop(1, 'rgba(10,8,9,.72)');
    g.fillStyle = l;
    g.fillRect(-A, -A, w + A * 2, h + A * 2);
    this.wall = c;
    this.wg = g;
  }
  /** The referee's word on a strip of paper, pasted over the one before. */
  private word(g: G, n: number): void {
    const w = this.w,
      h = this.rest.nail - 12 * this.U,
      text = n ? WORDS[n - 1]! : (this.o.hint ?? 'YALLA'),
      tone: Tone = !n
        ? 'gold'
        : n === 10
          ? 'shout'
          : n === 9
            ? 'gold'
            : n % 2
              ? 'paper'
              : this.target!.side === 'blue'
                ? 'red'
                : 'blue',
      a = [0.012, -0.022, 0.018, -0.012, 0.026, -0.03, 0.014, -0.02, 0.03, -0.035, 0.02][n]!;
    g.save();
    g.translate(w / 2, h / 2 + 8 * this.U);
    g.rotate(a);
    strip(g, tone, -w / 2 - 24, -h / 2, w + 48, h, n * 13 + 3, pic.paper, 0.5 * this.U);
    const f = fit(text, w * 0.88, h * 0.68);
    letters(g, text, 0, (f.size * CAP) / 2, f, n === 10 ? PAPER : INK);
    g.restore();
  }
  private pasteWord(n: number): void {
    if (this.wg) this.word(this.wg, n);
  }
  private tag(name: string): HTMLCanvasElement {
    let t = this.tags.get(name);
    if (t) return t;
    const f = 13 * this.U,
      tw = smallWidth(name, f),
      W = tw + 24 * this.U,
      H = 25 * this.U,
      [c, g] = sheet((W + 8) * this.s, (H + 8) * this.s);
    g.scale(this.s, this.s);
    g.translate(3, 2);
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 4 * this.s;
    g.shadowOffsetY = 2 * this.s;
    g.fillStyle = '#f4e3bd';
    g.beginPath();
    g.moveTo(8 * this.U, 0);
    g.lineTo(W, 0);
    g.lineTo(W, H);
    g.lineTo(8 * this.U, H);
    g.lineTo(0, H * 0.68);
    g.lineTo(0, H * 0.32);
    g.closePath();
    g.fill();
    g.shadowColor = 'transparent';
    g.fillStyle = INK;
    g.beginPath();
    g.arc(8.5 * this.U, H / 2, 2.3 * this.U, 0, 7);
    g.fill();
    small(g, name, 16 * this.U, H * 0.68, f, INK);
    this.tags.set(name, (t = c));
    return t;
  }
  private picOf(i: Item): PicName {
    return i === 'tomato'
      ? this.r() < 0.55
        ? 'tomato1'
        : 'tomato2'
      : i === 'egg'
        ? 'egg1'
        : this.r() < 0.5
          ? 'flop1'
          : 'flop2';
  }
  private sizeOf(i: Item): number {
    return (i === 'tomato' ? 132 : i === 'egg' ? 104 : 168) * this.U;
  }
  private next(first = false): void {
    const q = this.r(),
      n = this.thrown;
    this.hand = first
      ? 'tomato'
      : n === 2
        ? 'egg'
        : n === 4
          ? 'shebsheb'
          : q < 0.62
            ? 'tomato'
            : q < 0.84 || this.hand === 'shebsheb'
              ? 'egg'
              : 'shebsheb';
    this.handPic = this.picOf(this.hand);
    this.handAt = 0;
  }
  private handSpot(): [number, number] {
    return [this.w * (0.5 + (this.aim - 0.5) * 0.36), this.h - 34 * this.U];
  }

  /** Is this press on the thing in the hand? */
  private inReach(x: number, y: number): boolean {
    const [hx, hy] = this.handSpot(),
      r = this.sizeOf(this.hand) * 0.42;
    return Math.hypot(x - hx, (y - hy) * 0.9) < r && y > this.rest.y + (this.P?.H ?? 0) * 0.86;
  }
  /** Where the face hangs right now, on the screen. */
  private eye(off: [number, number] = [0, 0]): [number, number] {
    const P = this.P;
    if (!P) return [this.w / 2, this.h * 0.4];
    return this.to(P.face.x + off[0] * P.W, P.face.y + off[1] * P.W);
  }

  // ------------------------------------------------------------ paper to screen and back
  private to(px: number, py: number): [number, number] {
    const p = this.pose,
      W = this.P!.W,
      c = Math.cos(p.a) * p.k,
      s = Math.sin(p.a) * p.k,
      X = px - W / 2;
    return [this.rest.x + p.x + c * X - s * py, this.rest.y + p.y + s * X + c * py];
  }
  private from(x: number, y: number): [number, number] {
    const p = this.pose,
      c = Math.cos(p.a) / p.k,
      s = Math.sin(p.a) / p.k,
      X = x - this.rest.x - p.x,
      Y = y - this.rest.y - p.y;
    return [c * X + s * Y + this.P!.W / 2, -s * X + c * Y];
  }
  private onPoster(q: [number, number]): boolean {
    const P = this.P!,
      m = 5 * this.U;
    return q[0] > -m && q[1] > -m && q[0] < P.W + m && q[1] < P.H + m;
  }

  private tap(x: number, y: number): void {
    if (!this.busy || !this.P || this.arrive < ARRIVE || this.clock >= SECONDS - 0.05) return;
    const [hx, hy] = this.handSpot(),
      q = this.from(x, y);
    this.aim = clamp(x / this.w, 0, 1);
    this.flights.push({
      item: this.hand,
      pic: this.handPic,
      t: 0,
      d: FLY,
      x0: hx,
      y0: hy,
      tx: x,
      ty: y,
      on: null,
      at: this.onPoster(q) ? q : null,
      spin: (x < this.w / 2 ? -1 : 1) * (this.hand === 'shebsheb' ? 17 : 8 + this.r() * 6),
      turn: 0,
      size: this.sizeOf(this.hand),
      tag: null,
      past: 0,
    });
    this.thrown++;
    this.next();
    if (this.opt.clock !== 'hand' && this.last) this.draw();
  }

  // ------------------------------------------------------------ time
  private tick = (now: number) => {
    if (this.dead || !this.busy) return;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.move(dt);
    if (this.busy) {
      this.draw();
      this.raf = this.view.requestAnimationFrame(this.tick);
    }
  };
  private move(dt: number): void {
    const P = this.P!,
      U = this.U;
    this.age += dt;
    if (this.arrive < ARRIVE) {
      this.arrive += dt;
      if (this.arrive >= ARRIVE) {
        this.kick(0, 7);
        this.pose.va += 0.5;
      }
    } else if (this.thrown || (this.waited += dt) > PATIENCE[this.o.hint ? 1 : 0]!) this.clock += dt;
    const n = this.clock ? Math.min(10, Math.floor(this.clock / BEAT) + 1) : 0;
    if (n > this.count) {
      this.count = n;
      this.slaps.push({ n, t: 0 });
      this.opt.onCount?.(n, WORDS[n - 1]!);
    }
    for (const s of this.slaps) s.t += dt;
    if (this.slaps.length && this.slaps[0]!.t > 0.13) {
      const s = this.slaps.shift()!;
      this.pasteWord(s.n);
      this.kick(0, 1.5 + s.n * 0.35);
    }
    this.numAt += dt;
    this.handAt += dt;
    this.flash = Math.max(0, this.flash - dt);
    for (const w of this.words) w.t += dt;
    this.words = this.words.filter((w) => w.t < 0.62);
    // the camera shakes in real time, everything else holds its breath after a heavy hit
    const cm = this.cam;
    cm.vx += (-420 * cm.x - 20 * cm.vx) * dt;
    cm.vy += (-420 * cm.y - 20 * cm.vy) * dt;
    cm.x += cm.vx * dt;
    cm.y += cm.vy * dt;
    let m = dt;
    if (this.freeze > 0) {
      const k = Math.min(this.freeze, dt);
      this.freeze -= k;
      m = dt - k;
      if (m <= 0) return;
    }
    const c = clamp(this.clock / (SECONDS * 0.9), 0, 1),
      room = this.rest.room;
    if (this.count) this.phase += m * Math.PI * 2 * mix(0.3, 0.98, c);
    const wild = c ** 1.3;
    this.hop.t -= m;
    if (this.count >= 5 && this.hop.t <= 0) {
      this.hop = {
        x: (this.r() * 2 - 1) * room,
        y: -this.r() * 26 * U,
        a: (this.r() - 0.5) * 0.3 * wild,
        t: mix(1.05, 0.36, c) * (0.75 + this.r() * 0.5),
      };
    }
    const h = this.count >= 5 ? 0.62 : 0,
      on = this.count ? 1 : 0,
      tx =
        on *
        mix(
          Math.sin(this.phase) * mix(10 * U, room * 0.95, wild) +
            Math.sin(this.phase * 2.7 + 1) * room * 0.2 * wild,
          this.hop.x,
          h,
        ),
      ty = on * mix((Math.cos(this.phase * 2) - 1) * 9 * U * (0.3 + wild), this.hop.y, h),
      ta = on * mix(Math.sin(this.phase + 0.8) * mix(0.012, 0.13, wild), this.hop.a, h),
      p = this.pose,
      K = mix(38, 190, c),
      D = 2 * 0.5 * Math.sqrt(K);
    if (this.arrive >= ARRIVE) {
      p.vx += (K * (tx - p.x) - D * p.vx) * m;
      p.vy += (K * 1.3 * (ty - p.y) - D * p.vy) * m;
      p.va += (120 * (ta - p.vx * 0.00022 - p.a) - 7.5 * p.va) * m;
    }
    p.vk += (620 * (1 - p.k) - 24 * p.vk) * m;
    p.x += p.vx * m;
    p.y += p.vy * m;
    p.a += p.va * m;
    p.k += p.vk * m;
    this.flights = this.flights.filter((f) => this.fly(f, m));
    for (const q of this.pops) q.t += m;
    const ripe = this.pops.filter((q) => q.t >= 0.12);
    if (ripe.length) {
      this.pops = this.pops.filter((q) => q.t < 0.12);
      for (const q of ripe) this.bakePop(q.l);
    }
    if (this.calm) {
      p.x = p.y = p.a = p.vx = p.vy = p.va = 0;
      p.k = 1;
      cm.x = cm.y = 0;
      this.flash = 0;
    }
    const hurry = this.clock > SECONDS - 0.8 ? 4 : 1;
    let wet = false;
    for (const q of this.runs) {
      q.t += m * hurry;
      const at = this.at(q);
      if ((at - q.done) * q.d.len * P.H > 2.5 || (at >= 1 && q.done < 1)) wet = true;
    }
    for (const q of this.slides) q.t += m * hurry;
    if (wet)
      onPaper(P, (g) => {
        for (const q of this.runs) {
          const at = this.at(q);
          if (at > q.done) {
            trail(g, P, q.l, q.d, q.done, at);
            q.done = at;
          }
          if (at >= 1) dropHead(g, P, q.l, q.d, 1);
        }
        for (const q of this.slides) {
          const at = this.gone(q);
          if (at > q.done) {
            smear(g, P, q.l, q.done, at);
            q.done = at;
          }
        }
      });
    this.runs = this.runs.filter((q) => this.at(q) < 1);
    const still = this.slides.filter((q) => q.t >= q.l.slideTime);
    if (still.length) {
      onPaper(P, (g) => {
        for (const q of still) {
          smear(g, P, q.l, q.done, 1);
          meat(g, P, q.l, 1);
        }
      });
      this.slides = this.slides.filter((q) => q.t < q.l.slideTime);
    }
    for (const b of this.bits) {
      b.age += m;
      b.vy += 900 * U * m;
      b.vx *= 1 - 1.6 * m;
      b.x += b.vx * m;
      b.y += b.vy * m;
      b.size += b.grow * m;
    }
    this.bits = this.bits.filter((b) => b.age < b.life && b.y < this.h + 40);
    for (const f of this.falls) {
      f.t += m;
      if (f.t > 0.12) {
        f.vy += 1500 * U * m;
        f.x += f.vx * m;
        f.y += f.vy * m;
        f.a += f.va * m;
      }
    }
    this.falls = this.falls.filter((f) => f.y < this.h + f.w);
    if (this.clock >= SECONDS) this.finish();
  }
  private at(q: Run): number {
    return out3(clamp((q.t - q.d.wait) / q.d.time, 0, 1));
  }
  private gone(q: Slide): number {
    const t = clamp(q.t / q.l.slideTime, 0, 1);
    return t * t * (3 - 2 * t);
  }
  private kick(x: number, y: number): void {
    const k = 26 * this.U;
    this.cam.vx += x * k;
    this.cam.vy += y * k;
  }

  private fly(f: Flight, m: number): boolean {
    f.t += m;
    f.turn += f.spin * m;
    if (f.past > 0) {
      f.past -= m;
      if (f.past <= 0) {
        this.onWall(f);
        return false;
      }
      return true;
    }
    if (f.t < f.d) return true;
    if (f.on) {
      this.land(f, f.on);
      return false;
    }
    if (f.at) {
      const [ax, ay] = this.to(f.at[0], f.at[1]);
      f.tx = mix(f.tx, ax, 0.3);
      f.ty = mix(f.ty, ay, 0.3);
    }
    const q = this.from(f.tx, f.ty);
    if (this.onPoster(q)) {
      this.land(f, q);
      return false;
    }
    f.past = 0.13;
    this.missed++;
    this.run = 0;
    this.words.push({
      text: this.r() < 0.5 ? 'RAKKEZ!' : 'FEIN?!',
      x: clamp(f.tx, 60 * this.U, this.w - 60 * this.U),
      y: f.ty - 20 * this.U,
      t: 0,
      size: 26 * this.U,
      gold: false,
    });
    return true;
  }
  /** Flew past: a dull little spot on the wall behind. */
  private onWall(f: Flight): void {
    const g = this.wg;
    if (!g) return;
    const l = lookOf(pack(f.item, this.r(), this.r())),
      w = 92 * this.U;
    if (f.item === 'tomato' || f.item === 'egg') {
      g.save();
      g.translate(f.tx, f.ty);
      g.rotate(l.turn * 3);
      g.globalAlpha = 0.8;
      const i = f.item === 'tomato' ? pic.film : pic.egg,
        cols = f.item === 'tomato' ? 4 : 5;
      if (i) g.drawImage(i, (l.v % cols) * 480, Math.floor(l.v / cols) * 480, 480, 480, -w / 2, -w / 2, w, w);
      g.restore();
    }
    if (f.item === 'shebsheb')
      this.falls.push({
        pic: f.pic,
        x: f.tx,
        y: f.ty,
        vx: 20,
        vy: 0,
        a: f.turn,
        va: 3,
        w: f.size * 0.3,
        t: 0,
      });
  }

  /** It hits. */
  private land(f: Flight, q: [number, number]): void {
    const P = this.P!,
      U = this.U,
      own = !f.tag,
      m = pack(f.item, q[0] / P.W, q[1] / P.H),
      l = lookOf(m),
      pts = POINTS[f.item],
      fc = P.face,
      face = Math.hypot(q[0] - fc.x, q[1] - fc.y) < fc.r * 1.12,
      before = this.total,
      slipper = f.item === 'shebsheb' || f.item === 'gold',
      [sx, sy] = this.to(q[0], q[1]);
    this.list.push(m);
    this.total += pts;
    if (own) {
      this.mine.push(m);
      this.run++;
      this.longest = Math.max(this.longest, this.run);
      this.hits += pts;
      if (face) this.faces++;
      this.numAt = 0;
      const e = {
        id: this.target!.id,
        ...unpack(m),
        mark: m,
        points: pts,
        face,
        run: this.run,
        hits: this.hits,
      };
      try {
        this.opt.onHit?.(e);
      } catch (x) {
        console.warn(x);
      }
      this.words.push({
        text: String(this.hits),
        x: sx + (this.r() - 0.5) * 30 * U,
        y: sy - 44 * U,
        t: 0,
        size: Math.min(76, 26 + this.run * 2.3) * U,
        gold: this.run >= 10,
      });
    }
    const pan = (sx / this.w - 0.5) * 0.8,
      rate = own ? 0.94 + Math.min(0.5, this.run * 0.022) : 0.9,
      gain = own ? 1 : 0.5;
    this.hear('plop', { rate: slipper ? rate * 1.45 : f.item === 'egg' ? rate * 1.2 : rate, gain, pan });
    // weight: a short stop, the camera, the paper thrown back and twisted
    const force = (slipper ? 1.5 : f.item === 'egg' ? 0.8 : 1) * (own ? 1 : 0.5) * (face ? 1.15 : 1),
      dx = (q[0] - P.W / 2) / P.W;
    if (own) this.freeze = Math.max(this.freeze, slipper ? 0.075 : 0.042);
    this.kick((f.tx > f.x0 ? 1 : -1) * 2.2 * force, -3.4 * force);
    this.pose.vk -= 1.5 * force;
    this.pose.va += -dx * 5.2 * force;
    this.pose.vx += (dx * 60 + (this.r() - 0.5) * 90) * force * U;
    this.pose.vy -= 60 * force * U;
    if (own && face) this.flash = 0.07;
    try {
      if (own) this.view.navigator.vibrate?.(slipper ? 24 : 10);
    } catch {
      /* no motor */
    }
    if (slipper) {
      onPaper(P, (g) => print(g, P, l));
      this.falls.push({
        pic: f.pic,
        x: sx,
        y: sy,
        vx: (this.r() - 0.5) * 160 * U,
        vy: -90 * U,
        a: f.turn,
        va: (this.r() < 0.5 ? -1 : 1) * (3 + this.r() * 4),
        w: f.size * 0.62,
        t: 0,
      });
      this.burst(sx, sy, 'dust', force);
    } else {
      this.pops.push({ l, t: 0 });
      this.burst(sx, sy, f.item, force);
    }
    for (let i = 0; i < 3; i++)
      if (before < STAGE_AT[i]! && this.total >= STAGE_AT[i]!) {
        onPaper(P, (g) => hurt(g, P, i + 1));
      }
  }
  private burst(x: number, y: number, what: Item | 'dust', force: number): void {
    const U = this.U,
      n = what === 'dust' ? 0 : what === 'egg' ? 15 : 17;
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283,
        v = (120 + this.r() ** 1.6 * 560) * U * force,
        vx = Math.cos(a) * v,
        vy = Math.sin(a) * v - 130 * U,
        near = this.r() < 0.22,
        line = i < n * 0.6;
      let row = 0,
        col = 0;
      const d = (Math.atan2(vy, vx) / Math.PI + 2) % 1;
      if (what === 'egg') {
        if (i < 5) {
          row = 3;
          col = Math.floor(this.r() * 8);
        } else if (line) {
          row = 2;
          col = (Math.floor(d * 8) % 8) + (this.r() < 0.45 ? 0 : 8);
        } else {
          row = 3;
          col = 8 + Math.floor(this.r() * 8);
        }
      } else if (line) col = Math.floor(d * 16) % 16;
      else {
        row = 1;
        col = Math.floor(this.r() * 16);
      }
      this.bits.push({
        row,
        col,
        x: x + Math.cos(a) * 12 * U,
        y: y + Math.sin(a) * 12 * U,
        vx,
        vy,
        size: (near ? 26 : 11 + this.r() * 13) * U,
        grow: near ? 90 * U : -6 * U,
        age: 0,
        life: near ? 0.34 : 0.3 + this.r() * 0.4,
      });
    }
    if (this.bits.length > 90) this.bits.splice(0, this.bits.length - 90);
  }
  private bakePop(l: Look): void {
    const P = this.P!;
    onPaper(P, (g) => {
      for (const q of this.slides)
        if (Math.hypot(q.l.x - l.x, q.l.y - l.y) < 0.16) {
          smear(g, P, q.l, q.done, this.gone(q));
          meat(g, P, q.l, this.gone(q));
          q.t = 1e9;
          q.done = 1;
        }
      film(g, P, l);
    });
    this.slides = this.slides.filter((q) => q.t < 1e8);
    for (const d of l.drips) this.runs.push({ l, d, t: 0, done: 0 });
    this.slides.push({ l, t: 0, done: 0 });
  }
  /** Put one mark on the paper in its final state. */
  private settle(l: Look): void {
    const P = this.P!;
    onPaper(P, (g) => {
      if (l.item === 'tomato' || l.item === 'egg') {
        film(g, P, l);
        for (const d of l.drips) {
          trail(g, P, l, d, 0, 1);
          dropHead(g, P, l, d, 1);
        }
        smear(g, P, l, 0, 1);
        meat(g, P, l, 1);
      } else print(g, P, l);
    });
  }
  /** Everything that still runs or hangs in the air comes to rest now. */
  private bake(): void {
    const P = this.P;
    if (!P) return;
    for (const q of this.pops) this.settle(q.l);
    onPaper(P, (g) => {
      for (const q of this.runs) {
        trail(g, P, q.l, q.d, q.done, 1);
        dropHead(g, P, q.l, q.d, 1);
      }
      for (const q of this.slides) {
        smear(g, P, q.l, q.done, 1);
        meat(g, P, q.l, 1);
      }
    });
    this.pops = [];
    this.runs = [];
    this.slides = [];
  }
  private finish(): void {
    for (const f of this.flights)
      if (f.on) {
        const m = pack(f.item, f.on[0] / this.P!.W, f.on[1] / this.P!.H);
        this.list.push(m);
        this.total += POINTS[f.item];
        this.settle(lookOf(m));
      }
    this.flights = [];
    this.bake();
    this.busy = false;
    this.bits = [];
    this.falls = [];
    this.words = [];
    for (const s of this.slaps) this.pasteWord(s.n);
    this.slaps = [];
    this.cam.x = this.cam.y = 0;
    this.flash = 0;
    this.draw(true);
    this.opt.onEnd?.(this.report());
  }

  // ------------------------------------------------------------ one picture
  private draw(end = false): void {
    const P = this.P,
      g = this.g,
      s = this.s,
      U = this.U;
    if (!P || !this.wall) return;
    const cx = Math.round(clamp(this.cam.x, -14, 14) * s),
      cy = Math.round(clamp(this.cam.y, -14, 14) * s),
      A = this.air * s,
      p = this.pose;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.wall, Math.round(cx * 0.5 - A), Math.round(cy * 0.5 - A));
    const css = () => g.setTransform(s, 0, 0, s, cx, cy);
    css();
    let k = p.k,
      ox = 0,
      oy = 0,
      a = p.a;
    const F = this.o.from,
      e = this.arrive < ARRIVE ? this.arrive / ARRIVE : 1;
    if (e < 1) {
      const q = e * e * (3 - 2 * e),
        k0 = F ? F.w / P.W : 1.5,
        x0 = F ? F.x + F.w / 2 - this.rest.x : 0,
        y0 = F ? F.y - this.rest.y : -20 * U;
      k = mix(k0, 1.03, q);
      ox = x0 * (1 - q);
      oy = y0 * (1 - q);
      a = (1 - q) * 0.05;
      if (F) {
        g.fillStyle = `rgba(13,11,12,${0.3 * (1 - q)})`;
        g.fillRect(0, 0, this.w, this.h);
      }
    }
    const co = Math.cos(a) * k,
      si = Math.sin(a) * k,
      tx = this.rest.x + p.x + ox,
      ty = this.rest.y + p.y + oy,
      at = (x: number, y: number): [number, number] => [
        tx + co * (x - P.W / 2) - si * y,
        ty + si * (x - P.W / 2) + co * y,
      ];
    // shadow: a few flat shapes, no blur needed
    const corners: [number, number][] = [
        [0, 0],
        [P.W, 0],
        [P.W, P.H],
        [0, P.H],
      ],
      pts = corners.map(([x, y]) => at(x, y)),
      lift = (10 + Math.abs(p.x) * 0.05) * U * k;
    g.fillStyle = 'rgba(0,0,0,.17)';
    for (let i = 0; i < 4; i++) {
      const d = i * 2.6 * U - 3 * U;
      g.beginPath();
      pts.forEach(([x, y], j) =>
        g.lineTo(x + (j === 0 || j === 3 ? -d : d) + lift * 0.3, y + (j < 2 ? -d * 0.4 : d) + lift),
      );
      g.closePath();
      g.fill();
    }
    if (e > 0.75)
      this.cords(g, at(15 * (P.W / 272), 12 * (P.W / 272)), at(P.W - 15 * (P.W / 272), 12 * (P.W / 272)));
    // what hangs on the wall over the poster's cords
    g.transform(co, si, -si, co, tx, ty);
    g.translate(-P.W / 2, 0);
    g.drawImage(P.live, -P.air, -P.air, P.live.width / P.s, P.live.height / P.s);
    if (this.flash > 0 && !end) {
      g.save();
      g.globalAlpha = 0.5;
      g.fillStyle = '#fff4d8';
      g.beginPath();
      g.arc(P.face.x, P.face.y, P.face.r * 1.25, 0, 7);
      g.fill();
      g.restore();
    }
    for (const q of this.slides) meat(g, P, q.l, this.gone(q));
    for (const q of this.pops) {
      const t = q.t / 0.12,
        z = mix(0.5, 1, back(clamp(t, 0, 1)));
      film(g, P, q.l, z);
      meat(g, P, q.l, 0, z);
    }
    if (this.total >= 26 && !end)
      for (let i = 0; i < 4; i++) {
        const b = this.clock * 4.2 + (i * Math.PI) / 2;
        star(
          g,
          P.face.x + Math.cos(b) * P.face.r * 1.05,
          P.face.y - P.face.r * 1.12 + Math.sin(b) * P.face.r * 0.26,
          P.face.r * (0.12 + 0.05 * Math.sin(b)),
          b * 0.4,
        );
      }
    css();
    for (const q of this.runs) {
      const t = this.at(q);
      if (t <= 0) continue;
      const [x, y] = at((q.l.x + q.d.x) * P.W, q.l.y * P.H + q.d.y * P.H + t * q.d.len * P.H),
        b = this.from(x, y);
      if (b[1] < P.H - 4) dropHead(g, P, q.l, q.d, t, x, y);
    }
    if (!end) {
      for (const f of this.falls)
        this.thing(g, f.pic, f.x, f.y, f.w * (f.t < 0.12 ? 1.12 - f.t : 1), f.a, f.t < 0.05 ? 0.92 : 1);
      for (const f of this.flights) this.flight(g, f, at);
      this.spray(g);
      this.way(g);
      this.inHand(g);
      this.shouts(g);
    }
    for (const q of this.slaps) {
      const t = clamp(q.t / 0.13, 0, 1),
        z = 1 + (1 - t) ** 2 * 0.5;
      g.save();
      g.translate(this.w / 2, this.rest.nail / 2);
      g.scale(z, z);
      g.translate(-this.w / 2, -this.rest.nail / 2);
      g.globalAlpha = Math.min(1, t * 3 + 0.3);
      this.word(g, q.n);
      g.restore();
    }
    this.score(g, end);
    if (end && this.opt.lightsOut !== false) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = 'rgba(8,6,9,.62)';
      g.fillRect(0, 0, this.c.width, this.c.height);
    }
  }
  private cords(g: G, a: [number, number], b: [number, number]): void {
    const U = this.U,
      y = this.rest.nail,
      n: [number, number][] = [
        [this.rest.x - this.P!.W * 0.36, y],
        [this.rest.x + this.P!.W * 0.36, y],
      ];
    g.lineCap = 'round';
    [a, b].forEach((e, i) => {
      const m = n[i]!;
      g.beginPath();
      g.moveTo(m[0], m[1]);
      g.lineTo(e[0], e[1]);
      g.strokeStyle = 'rgba(0,0,0,.45)';
      g.lineWidth = 5 * U;
      g.stroke();
      g.strokeStyle = '#e9dcc0';
      g.lineWidth = 3 * U;
      g.stroke();
      g.setLineDash([2 * U, 4 * U]);
      g.strokeStyle = '#a58c5f';
      g.lineWidth = 2.6 * U;
      g.stroke();
      g.setLineDash([]);
    });
    for (const [x, q] of n) {
      g.fillStyle = 'rgba(0,0,0,.5)';
      g.beginPath();
      g.arc(x + 1.5 * U, q + 3 * U, 6 * U, 0, 7);
      g.fill();
      g.fillStyle = '#8c857c';
      g.beginPath();
      g.arc(x, q, 5.6 * U, 0, 7);
      g.fill();
      g.fillStyle = '#d9d2c6';
      g.beginPath();
      g.arc(x - 0.6 * U, q - 0.8 * U, 4.2 * U, 0, 7);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x - 1.8 * U, q - 2 * U, 1.4 * U, 0, 7);
      g.fill();
    }
  }
  private thing(g: G, n: PicName, x: number, y: number, w: number, a: number, flat = 1): void {
    const i = pic[n];
    if (!i) return;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(1, flat);
    g.drawImage(i, -w / 2, -w / 2, w, w);
    g.restore();
  }
  /** From the hand to the wall in perspective: fast and big at first, small and slow at the end. */
  private flight(g: G, f: Flight, at: (x: number, y: number) => [number, number]): void {
    const far = 2.75,
      t = Math.min(1, f.t / f.d),
      past = f.past > 0 ? 1 - f.past / 0.13 : 0,
      z = 1 + (far - 1) * t + past * 1.1,
      [tx, ty] = f.on ? at(f.on[0], f.on[1]) : [f.tx, f.ty],
      vx = this.w / 2,
      vy = this.h * 0.45,
      x = vx + (mix(f.x0 - vx, (tx - vx) * far, t) / z) * (past ? z / far : 1),
      y =
        vy +
        ((mix(f.y0 - vy, (ty - vy) * far, t) - 230 * this.U * 4 * t * (1 - t) * 0.32) / z) *
          (past ? z / far : 1),
      w = f.size / z;
    if (t < 1) {
      const q = 1 - t;
      g.fillStyle = `rgba(0,0,0,${0.12 + 0.26 * t})`;
      g.beginPath();
      g.ellipse(
        tx + q * 26 * this.U,
        ty + q * 70 * this.U,
        w * (0.3 + q * 0.12),
        w * (0.26 + q * 0.1),
        0,
        0,
        7,
      );
      g.fill();
    }
    const flop = f.pic === 'flop1' || f.pic === 'flop2',
      tumble = flop ? Math.cos(f.turn * 0.8) : 1;
    if (past) g.globalAlpha = 1 - past * 0.5;
    this.thing(g, f.pic, x, y, w, flop ? f.turn * 0.35 : f.turn, flop ? 0.45 + 0.55 * Math.abs(tumble) : 1);
    g.globalAlpha = 1;
    if (f.tag) {
      const T = f.tag,
        k = 1 / this.s;
      g.strokeStyle = '#e9dcc0';
      g.lineWidth = 1.4 * this.U;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 10 * this.U, y + w * 0.62);
      g.stroke();
      g.drawImage(T, x - 6 * this.U, y + w * 0.5, T.width * k, T.height * k);
    }
  }
  /** Before the first throw: a dotted way from the hand to the face and a ring round it. With the keyboard: the sight. */
  private way(g: G): void {
    const U = this.U,
      P = this.P!,
      W = 5 * U,
      ink = (path: () => void, w: number) => {
        g.lineCap = 'round';
        path();
        g.strokeStyle = INK;
        g.lineWidth = w + 5 * U;
        g.stroke();
        path();
        g.strokeStyle = PAPER;
        g.lineWidth = w;
        g.stroke();
      };
    if (this.seen) {
      const [x, y] = this.eye(this.sight),
        r = 17 * U;
      ink(() => {
        g.beginPath();
        g.arc(x, y, r, 0, 6.3);
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          g.moveTo(x + a * r * 0.5, y + b * r * 0.5);
          g.lineTo(x + a * r * 1.6, y + b * r * 1.6);
        }
      }, 2.6 * U);
    }
    if (this.thrown || !this.o.hint || this.arrive < ARRIVE) return;
    const [fx, fy] = this.eye(),
      [hx, hy] = this.handSpot(),
      R = P.face.r * (1.16 + (this.calm ? 0 : 0.05 * Math.sin(this.age * 7))),
      mx = (hx + fx) / 2 + 46 * U,
      my = (hy + fy) / 2,
      n = 8,
      go = this.calm ? 0 : (this.age * 1.6) % 1;
    ink(() => {
      g.beginPath();
      g.arc(fx, fy, R, 0, 6.3);
    }, W);
    for (let i = 0; i < n; i++) {
      const t = 0.16 + ((i + go) / n) * 0.62,
        u = 1 - t,
        x = u * u * hx + 2 * u * t * mx + t * t * fx,
        y = u * u * (hy - 40 * U) + 2 * u * t * my + t * t * (fy + R * 0.7),
        r = (6.5 - 2.6 * t) * U;
      g.fillStyle = INK;
      g.beginPath();
      g.arc(x, y, r + 2.5 * U, 0, 7);
      g.fill();
      g.fillStyle = PAPER;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  }
  private spray(g: G): void {
    const i = pic.bits;
    if (!i) return;
    for (const b of this.bits) {
      const q = Math.max(2, b.size),
        a = b.age / b.life;
      g.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1;
      g.drawImage(i, b.col * 64, b.row * 64, 64, 64, b.x - q / 2, b.y - q / 2, q, q);
    }
    g.globalAlpha = 1;
  }
  private inHand(g: G): void {
    if (this.arrive < ARRIVE || this.clock > SECONDS - 0.05) return;
    const [x, y] = this.handSpot(),
      t = clamp(this.handAt / 0.11, 0, 1),
      up = back(t),
      b = this.calm ? 0 : Math.sin(this.age * 5) * 2.4 * this.U;
    this.thing(
      g,
      this.handPic,
      x,
      y + (1 - up) * 90 * this.U + b,
      this.sizeOf(this.hand),
      (this.calm ? 0 : Math.sin(this.age * 2.2) * 0.07) + (this.hand === 'shebsheb' ? -0.3 : 0),
    );
  }
  private shouts(g: G): void {
    for (const q of this.words) {
      const t = q.t / 0.62,
        z = q.t < 0.09 ? mix(0.4, 1.22, q.t / 0.09) : mix(1.22, 1, clamp((q.t - 0.09) / 0.08, 0, 1));
      g.globalAlpha = t > 0.72 ? (1 - t) / 0.28 : 1;
      stampLetters(g, q.text, q.x, q.y - t * 24 * this.U, q.size * CAP, z, q.gold ? GOLD : PAPER, 7 * this.U);
    }
    g.globalAlpha = 1;
  }
  private score(g: G, end: boolean): void {
    if (!this.count || end) return;
    const U = this.U,
      z = this.numAt < 0.16 ? 1 + 0.4 * (1 - this.numAt / 0.16) : 1,
      cap = Math.min(74, 44 + this.run * 1.6) * U * CAP,
      y = this.h - 18 * U,
      best = this.o.best ?? 0,
      gold = best > 0 && this.hits > best;
    stampLetters(g, String(this.hits), 5 * U, y - (cap * z) / 2, cap, z, gold ? GOLD : PAPER, 8 * U, true);
    if (best > 4) {
      const t = gold ? 'New best' : `Best: ${best}`,
        ts = Math.max(14, 14 * U),
        tw = smallWidth(t, ts),
        Y = y - 58 * U - ts * 1.7;
      g.fillStyle = gold ? GOLD : INK;
      g.fillRect(10 * U, Y, tw + ts, ts * 1.6);
      small(g, t, 10 * U + ts / 2, Y + ts * 1.14, ts, gold ? INK : PAPER);
    }
  }
}
