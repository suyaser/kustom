import * as THREE from 'three';
import type { Place } from '../types';
import { vec } from './build';

/**
 * The camera (docs/05-design.md 16.5, M24). `hall.css` is the only place that says where it stands: the
 * words have to hang right before there is any 3D, so the engine reads the same numbers back from the
 * page and never keeps a copy. While the camera moves it carries the words along; at rest it lets go,
 * and the stylesheet holds them by itself.
 */

/** One place to stand. */
export interface View {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  /** The vertical angle it sees, in degrees. */
  fov: number;
  /** How many pixels a metre is in the page's own words. */
  unit: number;
  /** How far the three screens are pulled up, in metres. */
  hoist: number;
}

/** How far away the thing you look at is: the camera leans round it. */
const REACH: Record<Place, number> = { tonight: 27, games: 27, table: 25.5, picks: 32, records: 5, you: 7 };
/** How far it leans after the mouse, in metres. */
const LEAN: Record<Place, number> = {
  tonight: 1.55,
  games: 1.55,
  table: 1.55,
  picks: 1.55,
  records: 0.55,
  you: 0.16,
};
/** Less than this is no lean at all: under a tenth of a pixel. */
const STILL = 0.004;

export const damp = (speed: number, dt: number) => 1 - Math.exp(-speed * dt);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the stylesheet puts the camera for this page. */
export function readView(stage: HTMLElement, place: Place, height: number): View {
  const frame = stage.querySelector<HTMLElement>('.stage-view')!;
  const raised = frame.style.getPropertyValue('--hoist');
  if (raised !== '') frame.style.removeProperty('--hoist');
  const style = getComputedStyle(frame);
  const read = (name: string) => Number.parseFloat(style.getPropertyValue(name));
  const lens = read('--f');
  const pitch = THREE.MathUtils.degToRad(read('--pitch'));
  const yaw = THREE.MathUtils.degToRad(read('--yaw'));
  const pos = vec(read('--cx'), read('--cy'), read('--cz'));
  const view: View = {
    pos,
    look: direction(yaw, pitch).multiplyScalar(REACH[place]).add(pos),
    fov: THREE.MathUtils.radToDeg(2 * Math.atan(height / (2 * lens))),
    unit: read('--u'),
    hoist: read('--hoist') || 0,
  };
  if (raised !== '') frame.style.setProperty('--hoist', raised);
  if (!Number.isFinite(view.look.lengthSq() + view.fov + view.unit) || view.fov <= 0) {
    throw new Error('hall: this browser does not resolve the camera');
  }
  return view;
}

function direction(yaw: number, pitch: number): THREE.Vector3 {
  return vec(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}

/** Which way a view looks, and how far. Straight back is always +180, so a turn never flips sign. */
function heading({ pos, look }: View): { yaw: number; pitch: number; reach: number } {
  const d = look.clone().sub(pos);
  const reach = d.length();
  const yaw = Math.atan2(d.x, -d.z);
  return { yaw: Math.abs(yaw) > 3 ? Math.PI : yaw, pitch: Math.asin(d.y / reach), reach };
}

const copy = (view: View): View => ({ ...view, pos: view.pos.clone(), look: view.look.clone() });
const same = (a: View, b: View) =>
  a.pos.distanceTo(b.pos) < 1e-3 && a.look.distanceTo(b.look) < 1e-3 && Math.abs(a.fov - b.fov) < 1e-3;

export class Rig {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);
  /** Where the mouse is, -1 to 1 both ways. */
  readonly pointer = new THREE.Vector2();
  readonly lean = new THREE.Vector2();
  place: Place = 'tonight';
  /** The place before this one. */
  was: Place = 'tonight';
  /** 0 when it sets off, 1 when it has arrived. */
  flown = 1;
  /** Whether the camera itself moves right now. */
  moving = false;
  private seconds = 1;
  private from: View | null = null;
  private want: View | null = null;
  private now: View | null = null;
  private carried: HTMLElement[] = [];

  get hoist(): number {
    return this.want?.hoist ?? 0;
  }

  /** Walks to a view, or (with no seconds) stands there at once. */
  go(place: Place, view: View, seconds: number): void {
    if (place !== this.place) this.was = this.place;
    this.place = place;
    if (this.want !== null && same(this.want, view)) {
      this.want.unit = view.unit;
      this.want.hoist = view.hoist;
      return;
    }
    this.want = view;
    if (seconds > 0 && this.now !== null) {
      this.from = copy(this.now);
      this.seconds = seconds;
      this.flown = 0;
      return;
    }
    this.now = copy(view);
    this.flown = 1;
  }

  /** Forgets the lean: a picture is taken from the middle. */
  settle(): void {
    this.pointer.set(0, 0);
    this.lean.set(0, 0);
  }

  /** One step in time. Says whether anything still moves. */
  step(dt: number, tall: boolean): boolean {
    const { camera, want, now, lean, pointer } = this;
    const from = this.from;
    if (want === null || now === null) return false;
    if (this.flown < 1 && from !== null) {
      this.flown = Math.min(1, this.flown + dt / this.seconds);
      const t = ease(this.flown);
      const a = heading(from);
      const b = heading(want);
      now.pos.lerpVectors(from.pos, want.pos, t);
      // Turning round (to your own desk and back) swings out a little, as a person would.
      if (Math.abs(b.yaw - a.yaw) > 1.2) {
        now.pos.x -= Math.sin(t * Math.PI) * 4.2;
        now.pos.y += Math.sin(t * Math.PI) * 1.1;
      }
      now.look
        .copy(direction(mix(a.yaw, b.yaw, t), mix(a.pitch, b.pitch, t)))
        .multiplyScalar(mix(a.reach, b.reach, t))
        .add(now.pos);
      now.fov = mix(from.fov, want.fov, t);
    }
    const follow = damp(3.2, dt);
    lean.x += (pointer.x - lean.x) * follow;
    lean.y += (pointer.y - lean.y) * follow;
    const leaning = Math.abs(lean.x - pointer.x) > STILL || Math.abs(lean.y - pointer.y) > STILL;
    if (!leaning) lean.copy(pointer);
    this.moving = this.flown < 1 || leaning;

    const far = LEAN[this.place];
    camera.position.copy(now.pos);
    camera.position.x += lean.x * far * (tall ? 0.5 : 1);
    camera.position.y -= lean.y * far * 0.34;
    camera.lookAt(now.look);
    camera.fov = now.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return this.moving;
  }

  /**
   * Hangs `words` (a `.stage-view` with its `.stage-cam`) and `plates` (the names on the desks) where the
   * camera sees them. The stylesheet does it for the words whenever the camera is where the page put it.
   */
  carry(words: HTMLElement | null, plates: { frame: HTMLElement; unit: number }, height: number): void {
    const lens = height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    pose(plates.frame, lens, this.camera, plates.unit);
    const home = this.flown >= 1 && !this.moving && this.lean.lengthSq() === 0;
    if (words !== null && !home) pose(words, lens, this.camera, this.want?.unit ?? 1);
    for (const old of this.carried) if (home || old !== words) unpose(old);
    this.carried = words !== null && !home ? [words] : [];
  }

  /** While it moves the browser keeps the words as they are; when it stops, they are drawn sharp again. */
  hold(frames: readonly (HTMLElement | null)[], on: boolean): void {
    for (const frame of frames) {
      const cam = frame?.firstElementChild;
      if (cam instanceof HTMLElement) cam.style.willChange = on ? 'transform' : '';
    }
  }

  release(): void {
    for (const old of this.carried) unpose(old);
    this.carried = [];
  }
}

/** The camera's own matrix, written for CSS: y points down there, and a metre is `unit` pixels. */
function pose(frame: HTMLElement, lens: number, camera: THREE.Camera, unit: number): void {
  const e = camera.matrixWorldInverse.elements;
  const numbers = [
    [e[0]!, -e[1]!, e[2]!, 0],
    [-e[4]!, e[5]!, -e[6]!, 0],
    [e[8]!, -e[9]!, e[10]!, 0],
    [e[12]! * unit, -e[13]! * unit, e[14]! * unit, 1],
  ].flat();
  const cam = frame.firstElementChild as HTMLElement;
  frame.style.perspective = `${lens.toFixed(3)}px`;
  cam.style.transform = `translateZ(${lens.toFixed(3)}px) matrix3d(${numbers.map((n) => n.toFixed(6)).join()})`;
}

function unpose(frame: HTMLElement): void {
  frame.style.perspective = '';
  const cam = frame.firstElementChild;
  if (cam instanceof HTMLElement) {
    cam.style.transform = '';
    cam.style.willChange = '';
  }
}
