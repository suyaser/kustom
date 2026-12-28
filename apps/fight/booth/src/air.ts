// Things that fly from one face to another over a wall of posters. One canvas on top of everything, and a clock only while something flies.
import type { Item, Mark } from '../booth';
import { pic, type PicName } from './assets';
import { dice, unpack } from './marks';
import { INK, sheet, small, smallWidth, type G, type Pt } from './print';

interface Thing {
  pic: PicName;
  item: Item;
  from: Pt;
  to: Pt;
  size: number;
  t: number;
  d: number;
  turn: number;
  spin: number;
  bow: number;
  tag: string;
  land: () => void;
}
interface Bit {
  row: number;
  col: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
}
/** What the thing looks like that left this mark. The same in every window. */
const lookOf = (m: Mark): PicName => {
  const i = unpack(m).item,
    r = dice(m)();
  return i === 'egg'
    ? 'egg1'
    : i === 'shebsheb' || i === 'gold'
      ? r < 0.5
        ? 'flop1'
        : 'flop2'
      : r < 0.55
        ? 'tomato1'
        : 'tomato2';
};

export class Air {
  private g: G;
  private w = 1;
  private h = 1;
  private s = 1;
  private things: Thing[] = [];
  private bits: Bit[] = [];
  private raf = 0;
  private last = 0;
  private r = dice(7);
  constructor(
    private c: HTMLCanvasElement,
    private view: Window,
  ) {
    this.g = c.getContext('2d')!;
  }
  size(w: number, h: number): void {
    this.s = Math.min(2, this.view.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.c.width = Math.round(w * this.s);
    this.c.height = Math.round(h * this.s);
  }
  /** Throws the thing that leaves this mark, after `wait` seconds. `land` runs when it hits. `tag`: whose throw it is, tied to it. */
  send(
    mark: Mark,
    from: Pt,
    to: Pt,
    o: { size: number; wait?: number; tag?: string; land: () => void },
  ): void {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
    this.things.push({
      pic: lookOf(mark),
      item: unpack(mark).item,
      from,
      to,
      size: o.size,
      t: -(o.wait ?? 0),
      d: 0.42 + Math.min(0.26, far / 1800),
      turn: this.r() * 6,
      spin: (to[0] < from[0] ? -1 : 1) * (6 + this.r() * 6),
      bow: 26 + far * 0.2,
      tag: o.tag ?? '',
      land: o.land,
    });
    this.go();
  }
  /** Everything that is still in the air has arrived. */
  settle(): void {
    const now = this.things;
    this.things = [];
    this.bits = [];
    now.forEach((x) => x.land());
    this.g.clearRect(0, 0, this.c.width, this.c.height);
  }
  destroy(): void {
    this.view.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.things = [];
    this.bits = [];
  }
  private go(): void {
    if (!this.raf) {
      this.last = 0;
      this.raf = this.view.requestAnimationFrame(this.tick);
    }
  }
  private tick = (now: number): void => {
    this.raf = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    const down: Thing[] = [];
    this.things = this.things.filter((x) => {
      x.t += dt;
      if (x.t > 0) x.turn += x.spin * dt;
      if (x.t < x.d) return true;
      down.push(x);
      return false;
    });
    for (const b of this.bits) {
      b.age += dt;
      b.vy += 900 * dt;
      b.vx *= 1 - 1.6 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    for (const x of down) {
      this.burst(x);
      x.land();
    }
    this.draw();
    if (this.things.length || this.bits.length) this.raf = this.view.requestAnimationFrame(this.tick);
  };
  private burst(x: Thing): void {
    if (x.item !== 'tomato' && x.item !== 'egg') return;
    const egg = x.item === 'egg',
      k = x.size / 46;
    for (let i = 0; i < 9; i++) {
      const a = this.r() * 6.283,
        v = (70 + this.r() * 250) * k;
      this.bits.push({
        row: egg ? 3 : 1,
        col: egg ? 8 + Math.floor(this.r() * 8) : Math.floor(this.r() * 16),
        x: x.to[0],
        y: x.to[1],
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90 * k,
        size: (7 + this.r() * 9) * k,
        age: 0,
        life: 0.26 + this.r() * 0.26,
      });
    }
  }
  private draw(): void {
    const g = this.g,
      s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.c.width, this.c.height);
    g.setTransform(s, 0, 0, s, 0, 0);
    for (const x of this.things) {
      if (x.t <= 0) continue;
      const t = x.t / x.d,
        px = x.from[0] + (x.to[0] - x.from[0]) * t,
        py = x.from[1] + (x.to[1] - x.from[1]) * t - x.bow * 4 * t * (1 - t),
        w = x.size * (0.8 + 0.75 * 4 * t * (1 - t) * 0.5 + 0.2 * (1 - t)),
        i = pic[x.pic];
      g.fillStyle = 'rgba(0,0,0,.2)';
      g.beginPath();
      g.ellipse(px, py + x.bow * 4 * t * (1 - t) * 0.5 + w * 0.3, w * 0.3, w * 0.16, 0, 0, 7);
      g.fill();
      if (i) {
        const flop = x.item === 'shebsheb' || x.item === 'gold';
        g.save();
        g.translate(px, py);
        g.rotate(flop ? x.turn * 0.5 : x.turn);
        if (flop) g.scale(1, 0.5 + 0.5 * Math.abs(Math.cos(x.turn)));
        g.drawImage(i, -w / 2, -w / 2, w, w);
        g.restore();
      }
      if (x.tag) this.label(g, x.tag, px, py + w * 0.62);
    }
    if (pic.bits)
      for (const b of this.bits) {
        const a = b.age / b.life;
        g.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1;
        g.drawImage(
          pic.bits,
          b.col * 64,
          b.row * 64,
          64,
          64,
          b.x - b.size / 2,
          b.y - b.size / 2,
          b.size,
          b.size,
        );
      }
    g.globalAlpha = 1;
  }
  private tags = new Map<string, HTMLCanvasElement>();
  /** The name of somebody in the stands, tied to what they threw. */
  private label(g: G, name: string, x: number, y: number): void {
    let c = this.tags.get(name);
    const s = this.s,
      f = 14;
    if (!c) {
      const w = smallWidth(name, f) + 16,
        [n, q] = sheet((w + 6) * s, 30 * s);
      q.scale(s, s);
      q.fillStyle = 'rgba(0,0,0,.4)';
      q.fillRect(4, 5, w, 23);
      q.fillStyle = '#f4e3bd';
      q.fillRect(2, 2, w, 23);
      small(q, name, 10, 18.5, f, INK);
      this.tags.set(name, (c = n));
    }
    const w = c.width / s,
      X = Math.min(this.w - w - 4, Math.max(4, x - w / 2)),
      Y = Math.min(this.h - 32, y);
    g.drawImage(c, X, Y, w, c.height / s);
  }
}
