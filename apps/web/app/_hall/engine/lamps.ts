import * as THREE from 'three';
import type { Scene, Tint } from '../types';
import { buildBeams, buildHaze, type Light, vec } from './build';
import { damp } from './camera';

/**
 * Every light in the hall that is not a screen (docs/05-design.md 16.5, M24): the lamps in the roof, the
 * strip along the stage, the boards round the stands, the light on the cup. A page says which colours are
 * up; the lamps catch up with that in their own time, the way a real rig does.
 */

const GLOW: Record<Tint, THREE.Color> = {
  off: new THREE.Color(0, 0, 0),
  white: new THREE.Color(0.92, 0.96, 1),
  blue: new THREE.Color(0.055, 0.22, 1),
  red: new THREE.Color(1, 0.045, 0.07),
};
export const tint = (name: Tint, strength = 1) => GLOW[name].clone().multiplyScalar(strength);

/** A page's scene with every gap filled in. */
export interface Look {
  seats: readonly Tint[];
  left: Tint;
  right: Tint;
  power: number;
  mine: number;
  cup: number;
}
const DARK: readonly Tint[] = Array.from({ length: 10 }, () => 'off');
export const lookOf = (scene: Scene): Look => ({
  seats: scene.seats ?? DARK,
  left: scene.left ?? 'off',
  right: scene.right ?? 'off',
  power: scene.power ?? 0,
  mine: scene.mine ?? -1,
  cup: scene.cup ?? 0,
});

/** A wing's own light, held back so a wall of white does not wash the room out. */
function soft(color: THREE.Color): THREE.Color {
  return color.multiplyScalar(0.85 / (1 + Math.max(color.r, color.g, color.b) * 0.9));
}

/** Lamps weaker than this are not drawn. */
const OUT = 0.004;

/** How much of the middle screen's light hangs in the air behind the stage. */
const MIST = 0.03;

export class Lamps {
  readonly beams: ReturnType<typeof buildBeams>;
  readonly haze: ReturnType<typeof buildHaze>;
  private readonly goal = {
    left: new THREE.Color(),
    middle: new THREE.Color(),
    right: new THREE.Color(),
    top: new THREE.Color(),
    lipLeft: new THREE.Color(),
    lipRight: new THREE.Color(),
  };
  private readonly spare = new THREE.Color();

  constructor(
    private readonly light: Light,
    /** The strip along the stage, and the boards round the stands: two colours each, `a` and `b`. */
    private readonly strips: readonly THREE.ShaderMaterial[],
  ) {
    this.beams = buildBeams(light);
    this.haze = buildHaze(light);
  }

  /** Points every lamp. `now`: there at once, with nothing to catch up with. */
  aim(
    look: Look,
    walls: { left: THREE.Color; middle: THREE.Color; right: THREE.Color },
    seats: readonly THREE.Vector3[],
    now: boolean,
  ): void {
    const { goal } = this;
    const { left, right, power } = look;
    goal.left.copy(soft(walls.left.clone())).add(tint(left, power * 0.42));
    goal.right.copy(soft(walls.right.clone())).add(tint(right, power * 0.42));
    goal.middle.copy(walls.middle).multiplyScalar(0.8);
    goal.top.copy(tint('white', 0.015 + 0.06 * power));
    goal.lipLeft.copy(tint(left, 0.25 + power * 1.3));
    goal.lipRight.copy(tint(right, 0.25 + power * 1.3));
    for (const beam of this.beams.list) {
      const side = beam.kind.endsWith('L') ? left : right;
      switch (beam.kind) {
        case 'seat': {
          const on = look.seats[beam.index] ?? 'off';
          beam.goal.copy(tint(on, beam.index === look.mine ? 0.1 : 0.78));
          beam.aim.copy(seats[beam.index]!);
          break;
        }
        case 'mine': {
          const seat = seats[look.mine];
          beam.goal.copy(tint('white', seat === undefined ? 0 : 1.9));
          if (seat !== undefined) {
            beam.aim.copy(seat);
            beam.from.set(seat.x * 0.6, 13.4, 4.6);
          }
          break;
        }
        case 'fanL':
        case 'fanR':
          beam.goal.copy(tint(side, 1.05 * Math.max(0, Math.min(1, power * 1.5 - beam.index * 0.07))));
          break;
        case 'upL':
        case 'upR':
          beam.goal.copy(tint(side, 0.75 * Math.max(0, power * 1.2 - 0.25)));
          break;
        case 'cup':
          beam.goal.copy(tint('white', look.cup * (beam.index === 0 ? 1 : 0.42)));
          break;
        case 'hand':
          break;
      }
      if (now) {
        beam.color.copy(beam.goal);
        beam.to.copy(beam.aim);
      }
    }
    if (!now) return;
    this.light.uL.value.copy(goal.left);
    this.light.uR.value.copy(goal.right);
    this.light.uTop.value.copy(goal.top);
    this.mist.copy(goal.middle).multiplyScalar(MIST);
    for (const strip of this.strips) {
      strip.uniforms.a!.value.copy(goal.lipLeft);
      strip.uniforms.b!.value.copy(goal.lipRight);
    }
  }

  /** The one loose lamp: it follows the mouse over the stage, or goes out. */
  hand(spot: THREE.Vector3 | null): void {
    const beam = this.beams.list.find((one) => one.kind === 'hand')!;
    beam.goal.copy(tint('white', spot === null ? 0 : 0.55));
    if (spot === null) return;
    beam.aim.copy(spot);
    beam.from.set(spot.x * 0.35, 13.4, 4.6);
  }

  /** A desk flares. */
  hit(seat: number, color: Tint): void {
    const beam = this.beams.list.find((one) => one.kind === 'seat' && one.index === seat);
    beam?.color.copy(tint(color, 3.4));
  }

  /** Every lamp out, as before the doors open. */
  dark(): void {
    for (const beam of this.beams.list) beam.color.setRGB(0, 0, 0);
    this.light.uL.value.setRGB(0, 0, 0);
    this.light.uR.value.setRGB(0, 0, 0);
    this.light.uTop.value.setRGB(0, 0, 0);
    this.mist.setRGB(0, 0, 0);
  }

  /** The air behind the stage, in the middle screen's light. */
  private get mist(): THREE.Color {
    return this.haze[2]!.material.uniforms.c!.value;
  }

  blackout(): void {
    for (const beam of this.beams.list) beam.color.multiplyScalar(0.05);
    this.light.uL.value.multiplyScalar(0.1);
    this.light.uR.value.multiplyScalar(0.1);
  }

  /** One step in time. Says whether any light is still changing. */
  step(dt: number, lift: number, day: number): boolean {
    const { goal, light, beams } = this;
    let busy = false;
    const near = (a: number, b: number, by: number) => {
      if (Math.abs(a - b) > by) busy = true;
    };
    let lit = 0;
    for (const beam of beams.list) {
      beam.color.lerp(beam.goal, damp(beam.speed, dt));
      beam.to.lerp(beam.aim, damp(5, dt));
      near(beam.color.r + beam.color.b, beam.goal.r + beam.goal.b, 0.01);
      if (Math.max(beam.color.r, beam.color.g, beam.color.b) < OUT) continue;
      beams.from.setXYZ(lit, beam.from.x, beam.from.y + (beam.from.y > 5 ? lift : 0), beam.from.z);
      beams.to.setXYZ(lit, beam.to.x, beam.to.y, beam.to.z);
      beams.color.setXYZ(lit, beam.color.r, beam.color.g, beam.color.b);
      beams.shape.setXYZ(lit, beam.radius, beam.spread, beam.kind === 'cup' ? 0.5 : 1);
      lit += 1;
    }
    beams.geometry.instanceCount = lit;
    for (const values of [beams.from, beams.to, beams.color, beams.shape]) values.needsUpdate = true;

    const k = damp(6, dt);
    light.uL.value.lerp(goal.left, k);
    light.uR.value.lerp(goal.right, k);
    light.uTop.value.lerp(goal.top, k);
    near(light.uL.value.b, goal.left.b, 0.004);
    near(light.uR.value.r, goal.right.r, 0.004);
    near(light.uTop.value.g, goal.top.g, 0.001);
    for (const strip of this.strips) {
      strip.uniforms.a!.value.lerp(goal.lipLeft, k);
      strip.uniforms.b!.value.lerp(goal.lipRight, k);
    }
    const haze = this.haze.map((sheet) => sheet.material.uniforms.c!.value as THREE.Color);
    haze[0]!.copy(light.uL.value).multiplyScalar(0.06);
    haze[1]!.copy(light.uR.value).multiplyScalar(0.06);
    haze[2]!.lerp(this.spare.copy(goal.middle).multiplyScalar(MIST), k);
    near(haze[2]!.g, this.spare.g, 0.0005);
    haze[3]!.copy(light.uL.value).add(light.uR.value).multiplyScalar(0.02);
    this.haze.forEach((sheet, index) => {
      const color = haze[index]!;
      sheet.visible = day < 0.99 && Math.max(color.r, color.g, color.b) > 0.0005;
    });
    return busy;
  }

  /** The lamps over the ten desks hang straight above them. */
  rig(seats: readonly THREE.Vector3[]): void {
    for (const beam of this.beams.list) {
      if (beam.kind !== 'seat') continue;
      const seat = seats[beam.index]!;
      beam.from.set(seat.x * 1.04, 13.2, 4.4);
      beam.aim.copy(seat);
      beam.to.copy(seat);
    }
  }
}

/** The spot on the stage floor under this point of the window (-1 to 1 both ways), if it is on the stage. */
export const spotOn = (camera: THREE.PerspectiveCamera, x: number, y: number): THREE.Vector3 | null => {
  const ray = vec(x, -y, 0.5).unproject(camera).sub(camera.position);
  const reach = -camera.position.y / ray.y;
  const spot = camera.position.clone().addScaledVector(ray, reach);
  const onStage = reach > 0 && spot.z < 5.6 && spot.z > -8 && Math.abs(spot.x) < 14;
  return onStage ? spot.setY(0) : null;
};
