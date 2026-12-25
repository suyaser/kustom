import * as THREE from 'three';
import type { Fill } from '../types';
import { type Light, ledMaterial } from './build';

/**
 * The three LED walls (docs/05-design.md 16.5, M24). The words on them are the page's own text, drawn by
 * the browser in front of the canvas. What a wall paints is only light: every `[data-fill]` area of the
 * page, in the same spot, so the hall glows with exactly what you read.
 */

export type WallId = 'L' | 'C' | 'R';
const IDS: readonly WallId[] = ['L', 'C', 'R'];

type Paint = Record<Fill | 'wall', string>;
/** What an area gives off. The same hues as `--fill-*` in `hall.css`, set for a wall of light. */
const NIGHT: Paint = {
  wall: '#05070b',
  white: '#eef3fb',
  blue: '#1d54ff',
  red: '#e8152c',
  dark: '#0a0d13',
  dim: '#161b25',
  blueoff: '#0b2063',
  redoff: '#560b16',
  bluemid: '#143bb0',
  redmid: '#a10f20',
};
const DAY: Paint = {
  wall: '#f3f6fa',
  white: '#0b111d',
  blue: '#1d54ff',
  red: '#e0142a',
  dark: '#f3f6fa',
  dim: '#dde4ee',
  blueoff: '#b7c6f6',
  redoff: '#f3bcc2',
  bluemid: '#1f4fe0',
  redmid: '#c4162a',
};

/** Where a wall hangs, in metres. `hall.css` hangs the words with the same numbers. */
interface Spot {
  width: number;
  height: number;
  x: number;
  y: number;
  z: number;
  turn: number;
}
const HUNG: Record<'wide' | 'tall', { middle: Spot; wing: Spot }> = {
  wide: {
    middle: { width: 9.4, height: 7.5, x: 0, y: 7.15, z: -6.5, turn: 0 },
    wing: { width: 8.9, height: 7.5, x: 9.55, y: 7.15, z: -4.75, turn: 0.4 },
  },
  tall: {
    middle: { width: 9, height: 5.7, x: 0, y: 13.4, z: -6.4, turn: 0 },
    wing: { width: 4.42, height: 7.4, x: 2.3, y: 6.7, z: -5.9, turn: 0.12 },
  },
};
/** The dark line between two panels, in metres. */
const SEAM = 0.1;

interface Turn {
  start: number;
  seconds: number;
  half: (() => void) | undefined;
  told: boolean;
}

class Wall {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;
  /** The light it throws into the room: the average of what it shows. */
  readonly glow = new THREE.Color();
  rows: THREE.Mesh[] = [];
  spot: Spot = HUNG.wide.middle;
  private readonly canvas = document.createElement('canvas');
  private readonly ink = this.canvas.getContext('2d')!;
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private drawn = '';

  constructor(
    readonly id: WallId,
    light: Light,
  ) {
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.anisotropy = 8;
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.material = ledMaterial(light, this.texture);
  }

  /** `dots`: how many pixels of the window a metre of this wall gets. */
  hang(tall: boolean, dots: number, panels: boolean): void {
    const side = this.id === 'C' ? 0 : this.id === 'L' ? -1 : 1;
    const { middle, wing } = HUNG[tall ? 'tall' : 'wide'];
    this.spot = side === 0 ? middle : wing;
    const { width, height, x, y, z, turn } = this.spot;
    this.group.position.set(side * x, y, z);
    this.group.rotation.set(0, -side * turn, 0);
    this.canvas.width = Math.max(64, Math.min(2048, Math.round(width * dots)));
    this.canvas.height = Math.round((this.canvas.width * height) / width);
    this.texture.dispose();
    this.material.uniforms.uRes!.value.set(Math.round(width * 26), Math.round(height * 26));
    this.drawn = '';
    this.cut(panels);
  }

  /** Five panels that can turn, or one wall without a seam. */
  cut(panels: boolean): void {
    const { width, height } = this.spot;
    for (const row of this.rows) {
      this.group.remove(row);
      row.geometry.dispose();
    }
    const count = panels && this.id !== 'C' ? 5 : 1;
    const tall = (height - SEAM * (count - 1)) / count;
    this.rows = Array.from({ length: count }, (_, index) => {
      const geometry = new THREE.BoxGeometry(width, tall, 0.2);
      const uv = geometry.attributes.uv!;
      const front = new Float32Array(uv.count);
      const top = 1 - (index * (tall + SEAM)) / height;
      const bottom = top - tall / height;
      for (let i = 0; i < uv.count; i++) {
        // Corners 16 to 19 of a box are the face towards you.
        front[i] = i >= 16 && i < 20 ? 1 : 0;
        uv.setY(i, bottom + uv.getY(i) * (top - bottom));
      }
      geometry.setAttribute('front', new THREE.BufferAttribute(front, 1));
      const row = new THREE.Mesh(geometry, this.material);
      row.renderOrder = 7.5;
      row.position.y = height / 2 - tall / 2 - index * (tall + SEAM);
      this.group.add(row);
      return row;
    });
  }

  /** Lights what the page has lit. Says whether anything changed. */
  paint(stage: HTMLElement | null, day: boolean): boolean {
    const words = stage?.querySelector<HTMLElement>(`[data-screen="${this.id}"]`) ?? null;
    const across = words?.offsetWidth ?? 0;
    const lit: { x: number; y: number; width: number; height: number; fill: Fill }[] = [];
    if (words !== null && across > 0) {
      for (const area of words.querySelectorAll<HTMLElement>('[data-fill]')) {
        let x = 0;
        let y = 0;
        for (let at: Element | null = area; at instanceof HTMLElement && at !== words; at = at.offsetParent) {
          x += at.offsetLeft;
          y += at.offsetTop;
        }
        lit.push({
          x,
          y,
          width: area.offsetWidth,
          height: area.offsetHeight,
          fill: area.dataset.fill as Fill,
        });
      }
    }
    const { canvas, glow } = this;
    const ink = this.ink;
    const key = `${canvas.width} ${across} ${day} ${lit.map((area) => Object.values(area).join()).join(' ')}`;
    if (key === this.drawn) return false;
    this.drawn = key;

    const paint = day ? DAY : NIGHT;
    const wall = shine(paint.wall);
    const whole = across * (words?.offsetHeight ?? 0);
    const scale = across === 0 ? 1 : canvas.width / across;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.fillStyle = paint.wall;
    ink.fillRect(0, 0, canvas.width, canvas.height);
    ink.setTransform(scale, 0, 0, scale, 0, 0);
    glow.copy(wall);
    for (const area of lit) {
      const color = paint[area.fill] ?? paint.dark;
      ink.fillStyle = color;
      ink.fillRect(area.x, area.y, area.width, area.height);
      const share = (area.width * area.height) / Math.max(1, whole);
      glow.add(shine(color).sub(wall).multiplyScalar(share));
    }
    this.texture.needsUpdate = true;
    return true;
  }

  dispose(): void {
    for (const row of this.rows) row.geometry.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}

/** A colour of the page as light. */
function shine(hex: string): THREE.Color {
  const value = Number.parseInt(hex.slice(1), 16);
  const part = (shift: number) => (((value >> shift) & 255) / 255) ** 2;
  return new THREE.Color(part(16), part(8), part(0));
}

export class Screens {
  readonly walls: Record<WallId, Wall>;
  private panels = true;
  private readonly turns = new Map<string, Turn>();

  constructor(scene: THREE.Scene, light: Light) {
    this.walls = { L: new Wall('L', light), C: new Wall('C', light), R: new Wall('R', light) };
    for (const wall of this.all) scene.add(wall.group);
  }

  get all(): Wall[] {
    return IDS.map((id) => this.walls[id]);
  }

  get turning(): boolean {
    return this.turns.size > 0;
  }

  hang(tall: boolean, dots: number): void {
    for (const wall of this.all) wall.hang(tall, dots, this.panels);
  }

  cut(panels: boolean): void {
    if (panels === this.panels) return;
    this.panels = panels;
    this.walls.L.cut(panels);
    this.walls.R.cut(panels);
  }

  paint(stage: HTMLElement | null, day: boolean): boolean {
    return this.all.map((wall) => wall.paint(stage, day)).some(Boolean);
  }

  /** How bright the walls are: by day they fade in with the sky. */
  dim(on: number): void {
    for (const wall of this.all) wall.material.uniforms.uOn!.value = on;
  }

  raise(metres: number): void {
    for (const wall of this.all) wall.group.position.y = wall.spot.y + metres;
  }

  turn(side: 'L' | 'R', row: number, start: number, seconds: number, half: (() => void) | undefined): void {
    this.turns.set(`${side}${row}`, { start, seconds, half, told: false });
  }

  /** Every panel square again, whatever it was doing. */
  square(stage: HTMLElement | null): void {
    for (const key of this.turns.keys()) this.tilt(stage, key, 0);
    this.turns.clear();
  }

  /** Turns the panels that are turning. The words go round with their panel. */
  spin(stage: HTMLElement | null, clock: number): void {
    for (const [key, turn] of [...this.turns]) {
      const t = Math.min(1, (clock - turn.start) / turn.seconds);
      if (t >= 0.5 && !turn.told) {
        turn.told = true;
        turn.half?.();
      }
      const angle = (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * Math.PI;
      // Past half way the panel comes up from behind with its new words the right way round.
      this.tilt(stage, key, t >= 1 || !this.panels ? 0 : t < 0.5 ? angle : angle - Math.PI);
      if (t >= 1) this.turns.delete(key);
    }
  }

  private tilt(stage: HTMLElement | null, key: string, angle: number): void {
    const id = key.slice(0, 1) as 'L' | 'R';
    const row = key.slice(1);
    const panel = this.walls[id].rows[Number(row)];
    if (panel !== undefined) panel.rotation.x = angle;
    const words = stage?.querySelector<HTMLElement>(`[data-screen="${id}"] [data-row="${row}"]`);
    if (words != null) words.style.transform = angle === 0 ? '' : `rotateX(${(-angle).toFixed(4)}rad)`;
  }

  dispose(): void {
    for (const wall of this.all) wall.dispose();
  }
}
