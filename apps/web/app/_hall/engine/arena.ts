import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import far from '../art/crowd-far.webp';
import near from '../art/crowd-near.webp';
import type { HallShow } from '../hall';
import type { Scene, Tint } from '../types';
import { textWidth } from '../width';
import * as build from './build';
import { damp, Rig, readView } from './camera';
import { Film } from './film';
import * as glsl from './glsl';
import { Lamps, type Look, lookOf, spotOn, tint } from './lamps';
import { Screens } from './screens';

/**
 * The hall in 3D (docs/05-design.md 16.5, M24): one room, one camera, and light that answers to the night.
 *
 * It draws only while something changes. A page that has settled costs nothing, a hidden tab costs
 * nothing, and `control.ts` throws the whole thing away while a game is on.
 *
 * `live`: it moves. `film`: this browser has no graphics card to use (or one that cannot keep up), so
 * the hall is one full picture that changes when the night does, and the page paints its own screens.
 */
export interface ArenaOptions {
  room: HTMLElement;
  /** The page on stage while the hall is being built. */
  stage: HTMLElement;
  scene: Scene;
  /** Less motion was asked for: no walks, no lean, no shows. */
  calm: boolean;
  day: boolean;
  /** There is something to see: from now on the hall is drawn this way. */
  onMode: (mode: 'live' | 'film') => void;
  /** The browser took the graphics card away. */
  onLost: () => void;
}

/** Wide windows see the whole stage; narrower than this it is the phone's hall (`hall.css` has the same). */
const TALL = 0.82;
/** Past two dots to a pixel, or this many in all, no eye can tell. */
const DOTS = { live: 5.2e6, film: 3.4e6 };
const FLIGHT = 1.35;
/** To your own desk and back you turn round, which takes a little longer. */
const TURN_ROUND = 1.7;
const DESK = { wide: 1.11, tall: 0.86 };

/** Lets the browser breathe between two pieces of work, so no single one holds up a tap. */
/** Whoever is pressing, typing or scrolling goes first: building waits this long after them. */
const QUIET_MS = 400;
const PRESSES = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
let pressed = Number.NEGATIVE_INFINITY;

/** Between two steps of building the page gets its turn, for as long as somebody is using it (3 s at most). */
async function breathe(): Promise<void> {
  const since = performance.now();
  do await new Promise<void>((next) => setTimeout(next));
  while (performance.now() - pressed < QUIET_MS && performance.now() - since < 3000);
}

/** The crowd is two photographs (Unsplash, free licence: 1540039155733-5bb30b53aa14, 1524368535928-5b5e00ddc76b). */
async function photograph(url: string): Promise<THREE.Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(url).catch(() => new THREE.Texture());
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Builds the hall in small pieces. Throws when there is no WebGL here at all. */
export async function openArena(options: ArenaOptions): Promise<Arena> {
  const photos = Promise.all([photograph(near.src), photograph(far.src)]);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const building = new AbortController();
  const press = () => {
    pressed = performance.now();
  };
  for (const kind of PRESSES) {
    window.addEventListener(kind, press, { capture: true, passive: true, signal: building.signal });
  }
  let refused = false;
  renderer.debug.onShaderError = () => {
    refused = true;
  };
  try {
    const random = build.seeded();
    const light: build.Light = {
      uL: { value: new THREE.Color(0, 0, 0) },
      uR: { value: new THREE.Color(0, 0, 0) },
      uTop: { value: new THREE.Color(0, 0, 0) },
      uFill: { value: new THREE.Color(0.004, 0.005, 0.008) },
      uDrift: { value: 0 },
      uDay: { value: 0 },
      uNoise: { value: build.noiseTexture(random) },
    };
    await breathe();
    const seats = build.buildSeats(light);
    await breathe();
    const desk = build.buildDesk(light);
    await breathe();
    const shine = build.reflections(renderer);
    await breathe();
    const cup = build.buildCup(shine, light);
    await breathe();
    const frame = build.buildFrame(light);
    const crowd = build.buildCrowd(light, ...(await photos));
    await breathe();
    const arena = new Arena(options, renderer, light, { seats, desk, cup, frame, crowd, random });
    await breathe();
    await arena.warm();
    // Taken away while it was being built: nobody was there to hear it, and the page keeps its picture.
    if (renderer.getContext().isContextLost()) throw new Error('The graphics context was lost');
    if (refused) throw new Error('This graphics card does not run the hall');
    return arena;
  } catch (reason) {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    throw reason;
  } finally {
    building.abort();
  }
}

interface Things {
  seats: ReturnType<typeof build.buildSeats>;
  desk: ReturnType<typeof build.buildDesk>;
  cup: ReturnType<typeof build.buildCup>;
  frame: THREE.Mesh;
  crowd: ReturnType<typeof build.buildCrowd>;
  random: () => number;
}

export class Arena {
  private calm: boolean;
  private day: boolean;

  /* the page on stage */
  private stage: HTMLElement | null = null;
  private asked: Scene = { place: 'tonight' };
  private look: Look = lookOf(this.asked);
  private arrived = false;
  private stale = true;

  /* the room */
  private readonly scene = new THREE.Scene();
  private readonly rig = new Rig();
  private readonly screens: Screens;
  private readonly lamps: Lamps;
  private readonly floor: ReturnType<typeof build.buildFloor>;
  private readonly stands: ReturnType<typeof build.buildStands>;
  private readonly ribbons: ReturnType<typeof build.buildRibbons>;
  private readonly pillars: ReturnType<typeof build.buildPillars>;
  private readonly confetti: ReturnType<typeof build.buildConfetti>;
  private readonly dome: THREE.Mesh;
  private readonly open = { value: 0 };
  private readonly shadows = Array.from({ length: 11 }, () => build.vec());
  private readonly seatAt = Array.from({ length: 10 }, () => build.vec());
  private readonly seatPlace = Array.from({ length: 10 }, () => new THREE.Matrix4());
  private readonly seatOn = new Float32Array(10);
  private readonly heights = {
    goal: new Float32Array(build.PILLARS),
    now: new Float32Array(build.PILLARS),
  };
  private pointed = -1;
  private hoist = 0;

  /* the picture */
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  private film: Film | null = null;
  private asking = { key: '', since: 0 };
  private ready = false;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private tall = false;
  /** While things move, a card that cannot keep up draws fewer dots; at rest it always draws them all. */
  private quality = 1;
  private sharpness = 0;
  private late = 0;

  /* the names on the desks: the page's own letters, sharp however the hall is drawn */
  private readonly plates: { frame: HTMLElement; list: HTMLElement[]; unit: number };

  /* the clock */
  private frame = 0;
  private last = 0;
  private awake = 0;
  private clock = 0;
  private frames = 0;
  private held = false;
  private settled = false;
  private nap = { timer: 0, since: 0 };
  private timers: { at: number; then: () => void }[] = [];
  private paper: { color: Tint; at: number } | null = null;
  private up = false;
  private gone = false;

  constructor(
    private readonly options: ArenaOptions,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly light: build.Light,
    private readonly things: Things,
  ) {
    const { scene } = this;
    this.calm = options.calm;
    this.day = options.day;
    this.open.value = options.day ? 1 : 0;
    renderer.setClearColor(0x010204, 1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.info.autoReset = false;

    const floorShadows = this.shadows;
    const stageFloor = build.buildStage(light);
    this.floor = build.buildFloor(light, floorShadows);
    this.stands = build.buildStands(light, things.random);
    this.ribbons = build.buildRibbons(light);
    this.pillars = build.buildPillars(light);
    this.confetti = build.buildConfetti(things.random);
    this.dome = build.buildDome(light, this.open);
    this.lamps = new Lamps(light, [stageFloor.edge, this.ribbons.material]);
    this.screens = new Screens(scene, light);
    scene.add(
      stageFloor.body,
      stageFloor.lip,
      this.floor.mesh,
      things.frame,
      ...things.seats.all,
      things.cup.cup,
      things.cup.plinth,
      things.desk.group,
      this.dome,
      ...things.crowd.backs,
      ...things.crowd.faces,
      this.stands.mesh,
      this.ribbons.mesh,
      this.pillars.mesh,
      this.confetti.mesh,
      ...this.lamps.beams.meshes,
      ...this.lamps.haze,
    );

    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
    );
    this.composer.addPass(new RenderPass(scene, this.rig.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.5, 1);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uNoise: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uT: { value: 0 },
        uDay: { value: 0 },
      },
      vertexShader: glsl.GRADE.vertex,
      fragmentShader: glsl.GRADE.fragment,
    });
    this.grade.uniforms.uNoise!.value = light.uNoise.value;
    this.grade.needsSwap = false;
    this.composer.addPass(this.grade);

    options.room.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', () => {
      if (!this.gone) options.onLost();
    });
    this.stage = options.stage;
    this.asked = options.scene;
    this.look = lookOf(options.scene);
    this.plates = this.namePlates();
    if (noGraphicsCard(renderer.getContext())) this.pictures();
    this.resize();
  }

  /* ------------------------------------------------ what the page may ask */

  /** The page on stage, and what it wants. `arrived`: it is another page than before. */
  adopt(stage: HTMLElement | null, scene: Scene, arrived: boolean): void {
    if (stage !== this.stage) this.screens.square(this.stage);
    this.stage = stage;
    this.asked = scene;
    if (arrived) this.arrived = true;
    this.stale = true;
    this.wake(1.6);
  }

  /** Less motion was asked for, or no longer. */
  setCalm(calm: boolean): void {
    this.calm = calm;
    if (calm) this.rig.settle();
    this.wake(0.5);
  }

  setDay(day: boolean): void {
    if (day === this.day) return;
    this.day = day;
    if (this.calm || this.film !== null) this.open.value = day ? 1 : 0;
    this.stale = true;
    this.wake(2);
  }

  /** The mouse, -1 to 1 both ways: the camera leans a little after it. */
  point(x: number, y: number): void {
    if (this.calm || this.film !== null || this.quality < 1) return;
    this.rig.pointer.set(x, y);
    this.wake(0.1);
  }

  /** The table's pillar of the row under the mouse or the keyboard, or -1. */
  pillar(index: number): void {
    if (index === this.pointed) return;
    this.pointed = index;
    if (this.asked.place === 'table' && this.film === null) this.wake(1);
  }

  /** Which desk is under this point of the window, or -1. */
  seatUnder(x: number, y: number): number {
    if (!this.things.seats.people.visible) return -1;
    let best = -1;
    let nearest = this.height * 0.065;
    this.seatAt.forEach((seat, index) => {
      const at = seat.clone().setY(1.1).project(this.rig.camera);
      const dx = ((at.x + 1) / 2) * this.width - x;
      const dy = ((1 - at.y) / 2) * this.height - y;
      const away = Math.hypot(dx * 0.9, dy);
      if (away < nearest) {
        nearest = away;
        best = index;
      }
    });
    return best;
  }

  /** The winners' colour falls from the roof. It lies there until the hall has another colour. */
  party(color: Tint): void {
    if (this.calm || this.asked.place !== 'tonight') return;
    this.wake(0);
    this.confetti.material.uniforms.c!.value.copy(tint(color, 1.1));
    this.paper = { color, at: this.clock };
    this.wake(16);
  }

  private sweep(): void {
    this.paper = null;
    this.confetti.material.uniforms.t!.value = -1;
  }

  /** The live moments, or null while there is nothing here that moves. */
  show(): HallShow | null {
    return this.calm || this.film !== null || !this.ready ? null : this.moments;
  }

  private readonly moments: HallShow = {
    now: () => this.clock + (this.nap.timer === 0 ? 0 : (performance.now() - this.nap.since) / 1000),
    after: (seconds, then) => {
      this.wake(0.05);
      this.timers.push({ at: this.clock + seconds, then });
    },
    turn: (side, row, seconds, half) => {
      this.wake(0);
      this.screens.turn(side, row, this.clock, seconds, half);
      this.wake(seconds + 0.2);
    },
    hit: (seat, color) => {
      this.lamps.hit(seat, color);
      this.wake(1.2);
    },
    blackout: () => {
      this.lamps.blackout();
      this.wake(1);
    },
    quiet: () => {
      this.timers = [];
      this.screens.square(this.stage);
      this.wake(0.4);
    },
  };

  /* ------------------------------------------------ where things stand */

  resize(): void {
    const { room } = this.options;
    const { things, rig } = this;
    // A page without a stage hides the room; it comes back the size it was.
    if (room.clientWidth === 0 || room.clientHeight === 0) return;
    this.width = room.clientWidth;
    this.height = room.clientHeight;
    rig.camera.aspect = this.width / this.height;
    this.tall = rig.camera.aspect <= TALL;
    const { tall } = this;
    const most = this.film === null ? DOTS.live : DOTS.film;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(most / (this.width * this.height)));
    this.sharpness = 0;
    this.sharpen(1);
    // The middle screen's metre on a wide window, near enough for the edges of a lit area.
    this.screens.hang(tall, this.height * 0.0561 * this.dpr);

    things.frame.position.y = tall ? 5.6 : 0;
    things.crowd.faces.forEach((row, index) => {
      row.position.y = (tall ? [6.3, 4.6, 3.3] : [2.7, 1.35, 0.15])[index]!;
    });
    const { shell, glass } = things.desk;
    const [across, high, y, tilt] = tall ? [0.86, 1.16, 1.5, 0] : [2.02, 0.95, 1.33, 0.2];
    glass.position.set(0, y - 0.005 * Math.sin(tilt), 3.285);
    glass.rotation.set(tilt, Math.PI, 0);
    glass.scale.set(across, high, 1);
    shell.position.set(0, y - 0.024 * Math.sin(tilt), 3.28 + 0.024 * Math.cos(tilt));
    shell.rotation.set(tilt, Math.PI, 0);
    shell.scale.set(across + 0.03, high + 0.03, 0.035);

    this.seat();
    this.lamps.rig(this.seatAt);
    this.stale = true;
    this.settled = false;
    this.wake(0.5);
  }

  /** Side by side on a wide stage; on a phone, two rows that run away from you. */
  private seat(): void {
    const { tall, plates } = this;
    const size = DESK[tall ? 'tall' : 'wide'];
    const desk = new THREE.Object3D();
    // The names are laid out for the camera that sees the desks, so they are never drawn too small.
    const lens = tall
      ? this.height * 1.63
      : Math.min(this.height * 1.688, Math.max(this.height * 1.07, this.width * 0.93));
    plates.unit = lens / 30.1;
    for (let index = 0; index < 10; index++) {
      const side = index < 5 ? -1 : 1;
      const out = index < 5 ? 4 - index : index - 5;
      const yaw = tall ? -side * 0.55 : -side * (0.15 + out * 0.035);
      desk.position.set(
        side * (tall ? 1.15 + out * 0.66 : 2.5 + out * 1.77),
        0,
        tall ? -2.6 + out * 1.25 : -0.6 + out * 0.42,
      );
      desk.rotation.set(0, yaw, 0);
      desk.scale.setScalar(size);
      desk.updateMatrix();
      this.seatPlace[index]!.copy(desk.matrix);
      for (const mesh of this.things.seats.all) mesh.setMatrixAt(index, desk.matrix);
      const chair = build.vec(0, 0, -0.5).applyAxisAngle(build.vec(0, 1, 0), yaw);
      this.seatAt[index]!.copy(desk.position).add(chair);

      const plate = plates.list[index]!;
      const at = build.vec(0, 0.37, 0.42).applyMatrix4(desk.matrix);
      const dots = lens / (23.6 - at.z);
      const wide = Math.round(1.5 * size * dots);
      const high = Math.round(0.6 * size * dots);
      plate.style.width = `${wide}px`;
      plate.style.height = `${high}px`;
      plate.dataset.wide = String(wide);
      plate.dataset.high = String(high);
      const unit = plates.unit;
      plate.style.transform =
        `translate(-50%, -50%) translate3d(${(at.x * unit).toFixed(2)}px, ${(-at.y * unit).toFixed(2)}px, ` +
        `${(at.z * unit).toFixed(2)}px) rotateY(${yaw.toFixed(4)}rad) scale(${((1.5 * size * unit) / wide).toFixed(5)})`;
    }
    for (const mesh of this.things.seats.all) mesh.instanceMatrix.needsUpdate = true;
  }

  private namePlates(): { frame: HTMLElement; list: HTMLElement[]; unit: number } {
    const frame = document.createElement('div');
    frame.className = 'hall-plates';
    const cam = document.createElement('div');
    const list = Array.from({ length: 10 }, () => {
      const plate = document.createElement('div');
      plate.className = 'hall-plate';
      cam.append(plate);
      return plate;
    });
    frame.append(cam);
    this.options.room.append(frame);
    return { frame, list, unit: 1 };
  }

  /** Who sits where, by name. On a phone the desks are too small to read. */
  private name(): void {
    const { seats, mine } = this.look;
    this.plates.list.forEach((plate, index) => {
      const name = this.tall ? '' : (this.asked.names?.[index] ?? '');
      if (plate.textContent !== name) plate.textContent = name;
      if (name !== '') {
        const size = Math.min(
          Number(plate.dataset.high) * 0.62,
          (Number(plate.dataset.wide) * 0.9) / textWidth(name),
        );
        plate.style.fontSize = `${size.toFixed(1)}px`;
      }
      const seat = seats[index] ?? 'off';
      plate.dataset.on = seat === 'off' ? 'off' : seat === 'white' || index === mine ? 'white' : 'side';
    });
    const { people } = this.things.seats;
    const nobody = new THREE.Matrix4().makeScale(0, 0, 0);
    this.seatPlace.forEach((place, index) => {
      people.setMatrixAt(index, this.asked.here?.[index] === false ? nobody : place);
    });
    people.instanceMatrix.needsUpdate = true;
  }

  /** Reads the page: where the camera belongs, what is lit, who sits where. */
  private read(): void {
    const { stage, asked, rig } = this;
    this.stale = false;
    if (stage === null) return;
    const before = rig.place;
    const view = readView(stage, asked.place, this.height);
    const walk = this.arrived && !this.calm && this.film === null;
    this.arrived = false;
    rig.go(asked.place, view, walk ? (asked.place === 'you' || before === 'you' ? TURN_ROUND : FLIGHT) : 0);
    this.look = lookOf(asked);
    if (this.paper !== null && this.look.left !== this.paper.color) this.sweep();
    this.screens.cut(asked.panels !== false);
    this.screens.paint(stage, this.day);
    const { L, C, R } = this.screens.walls;
    // On a phone the cup and the champions need the room the screens hang in.
    const alone = this.tall && asked.place === 'records';
    L.group.visible = R.group.visible = !(alone || (this.tall && asked.place === 'picks'));
    C.group.visible = !alone;
    // There its words stand in the light that falls on the cup, so that light is held back.
    const look = alone ? { ...this.look, cup: this.look.cup * 0.3 } : this.look;
    this.lamps.aim(look, { left: L.glow, middle: C.glow, right: R.glow }, this.seatAt, !this.settled);
    // The page is already drawn with the screens in their place: the hall opens with them there.
    if (!this.settled) this.hoist = this.raised();
    this.settled = true;
    this.name();
    const { goal } = this.heights;
    const heights = asked.pillars?.heights ?? [];
    for (let index = 0; index < build.PILLARS; index++) {
      const height = heights[index];
      goal[index] = height === undefined ? 0 : 0.28 + 2.75 * Math.max(0, height) ** 1.15;
    }
  }

  /* ------------------------------------------------ the clock */

  /** Keep drawing for this many seconds, then stop until something changes. */
  wake(seconds = 1): void {
    this.awake = Math.max(this.awake, seconds);
    if (this.gone || !this.up) return;
    if (this.nap.timer !== 0) {
      clearTimeout(this.nap.timer);
      this.nap.timer = 0;
      this.clock += (performance.now() - this.nap.since) / 1000;
    }
    if (this.frame === 0) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (time: number): void => {
    this.frame = 0;
    if (this.gone || document.hidden) return;
    const fast = this.rig.flown < 1 || this.screens.turning;
    // Sixty pictures a second are plenty, on any monitor.
    if (time > this.last && time - this.last < (fast ? 12 : 15.5)) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    // Whatever happens in here may only ask for the next picture, never start a second loop.
    this.frame = -1;
    let more = false;
    try {
      more = this.advance(time);
    } finally {
      this.frame = 0;
    }
    if (more || this.screens.turning || (this.awake > 0 && this.film === null)) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    this.hold(false);
    if (this.timers.length > 0) {
      const next = Math.min(...this.timers.map((timer) => timer.at)) - this.clock;
      this.nap = {
        since: performance.now(),
        timer: window.setTimeout(() => this.wake(0.02), Math.max(0, next) * 1000),
      };
    }
  };

  /** One picture. Says whether the next one is already needed. */
  private advance(time: number): boolean {
    if (this.stale) this.read();
    const late = (time - this.last) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, late));
    this.last = time;
    if (this.film === null) this.judge(late);
    this.clock += dt;
    this.awake -= dt;
    const due = this.timers.filter((timer) => timer.at <= this.clock);
    this.timers = this.timers.filter((timer) => timer.at > this.clock);
    for (const timer of due) timer.then();

    if (this.film !== null) return this.picture(this.film, time);

    const more = this.step(dt);
    const live = more || this.screens.turning || this.awake > 0;
    this.hold(this.rig.moving || this.screens.turning);
    this.sharpen(live ? this.quality : 1);
    this.draw();
    this.carry();
    this.frames += 1;
    return more;
  }

  private carry(): void {
    const words = this.stage?.querySelector<HTMLElement>('.stage-view') ?? null;
    this.rig.carry(words, this.plates, this.height);
  }

  private hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    this.rig.hold([this.stage?.querySelector<HTMLElement>('.stage-view') ?? null, this.plates.frame], on);
  }

  /** Slower than a film, again and again: fewer dots on the move, and if that is not enough, pictures. */
  private judge(late: number): void {
    if (late > 0.6 || this.frames < 10) return;
    if (late < 0.042) {
      this.late = Math.max(0, this.late - 0.5);
      return;
    }
    this.late += late > 0.12 ? 4 : 1;
    if (this.late < 14) return;
    this.late = 0;
    if (this.quality > 0.5) {
      this.quality = this.quality > 0.8 ? 0.72 : 0.5;
      return;
    }
    this.pictures();
    this.resize();
  }

  /** From moving light to still pictures. */
  private pictures(): void {
    if (this.film !== null) return;
    this.film = new Film(this.renderer.getContext() as WebGL2RenderingContext, this.options.room);
    this.renderer.domElement.style.visibility = 'hidden';
    this.quality = 1;
    this.rig.settle();
    this.rig.release();
    this.open.value = this.day ? 1 : 0;
  }

  /** Everything a picture of the hall depends on. */
  private key(): string {
    const { asked, look, pointed, screens } = this;
    const glow = screens.all.map((wall) => wall.glow.getHex());
    const pillars = asked.place === 'table' ? [asked.pillars, pointed] : null;
    const party = this.paper !== null;
    const size = [this.width, this.height, this.dpr];
    return JSON.stringify([
      asked.place,
      this.day,
      size,
      look,
      asked.here,
      asked.cupTurn,
      glow,
      pillars,
      party,
    ]);
  }

  /** Takes the next picture if one is owed. Says whether to look again on the next beat. */
  private picture(film: Film, time: number): boolean {
    if (film.busy) {
      if (!film.develop(this.calm)) return true;
      this.options.onMode('film');
    }
    const key = this.key();
    if (key === film.shown) return false;
    if (key !== this.asking.key) {
      this.asking = { key, since: time };
      // Let every light finish what it was doing: there is only one picture of it.
      for (let i = 0; i < 60 && this.step(0.05); i++);
      this.carry();
      return true;
    }
    // A night often changes twice in a row: wait a moment, then draw it once.
    if (this.ready && time - this.asking.since >= 28) film.take(this.renderer, key, () => this.draw());
    return true;
  }

  /** Gets every light ready before the curtain, without freezing the page. */
  async warm(): Promise<void> {
    const { renderer, scene, rig, bloom, grade } = this;
    const passes = new THREE.Scene();
    // The passes draw on a triangle without normals: with them these would be other programs, made for nothing.
    const sheet = new THREE.PlaneGeometry(1, 1).deleteAttribute('normal');
    for (const material of [
      bloom.materialHighPassFilter,
      ...bloom.separableBlurMaterials,
      bloom.compositeMaterial,
      bloom.blendMaterial,
      grade.material,
    ]) {
      passes.add(new THREE.Mesh(sheet, material));
    }
    await Promise.all([renderer.compileAsync(scene, rig.camera), renderer.compileAsync(passes, rig.camera)]);
    sheet.dispose();
    // The first look at a program waits for the graphics card: one at a time, so the page is never held for long.
    for (const program of renderer.info.programs ?? []) {
      program.getUniforms();
      program.getAttributes();
      await breathe();
    }
    this.ready = true;
    if (this.film !== null) return;
    // One picture to load it all, one to time it, from where the page stands.
    this.read();
    this.step(0.1);
    const gl = renderer.getContext();
    const time = () => {
      const start = performance.now();
      this.draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - start;
    };
    time();
    await breathe();
    const ms = time();
    if (ms > 170) {
      this.pictures();
      this.resize();
    } else {
      this.quality = ms > 80 ? 0.5 : ms > 42 ? 0.72 : 1;
    }
  }

  /** The curtain: the lights come up as the hall appears. */
  begin(): void {
    this.up = true;
    if (this.film === null && !this.calm) this.lamps.dark();
    this.wake(1.6);
    if (this.film === null) requestAnimationFrame(() => this.options.onMode('live'));
  }

  /* ------------------------------------------------ one step in time */

  private step(dt: number): boolean {
    const { asked, rig, things, tall } = this;
    const light = this.light;
    const { place } = asked;
    let busy = false;
    light.uDrift.value += dt;

    // The back of the hall slides open and lets the day in, or shuts again.
    const open = this.day ? 1 : 0;
    if (this.open.value !== open) {
      this.open.value = this.day
        ? Math.min(1, this.open.value + dt / 1.5)
        : Math.max(0, this.open.value - dt / 1.1);
      busy = true;
    }
    const wide = Math.min(1, Math.max(0, (this.open.value - 0.08) / 0.8));
    const day = wide * wide * (3 - 2 * wide);
    light.uDay.value = day;
    this.dome.visible = this.open.value > 0;
    this.bloom.strength = 0.34 * (1 - day);
    this.bloom.enabled = day < 0.98;
    this.grade.uniforms.uDay!.value = day;
    this.screens.dim(this.day ? day : 1);

    if (rig.step(dt, tall)) busy = true;
    const follows = place === 'tonight' && !this.calm && this.film === null && this.quality === 1;
    this.lamps.hand(follows && rig.lean.lengthSq() > 0 ? spotOn(rig.camera, rig.lean.x, rig.lean.y) : null);
    if (this.lamps.step(dt, tall ? 5.6 : 0, day)) busy = true;

    // The desks take their colour.
    const { tint: colors } = things.seats;
    for (let index = 0; index < 10; index++) {
      const color = this.look.seats[index] ?? 'off';
      const goal = color === 'off' ? 0 : 1;
      this.seatOn[index]! += (goal - this.seatOn[index]!) * damp(10, dt);
      if (Math.abs(this.seatOn[index]! - goal) > 0.01) busy = true;
      const c = tint(index === this.look.mine && goal === 1 ? 'white' : color, this.seatOn[index]!);
      colors.setXYZ(index, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;

    // The cup turns one step per record.
    const { cup, plinth, silver } = things.cup;
    const turn = (asked.cupTurn ?? 0) * 0.62;
    silver.envMapIntensity += (0.2 + this.look.cup * 0.8 + day * 0.55 - silver.envMapIntensity) * damp(6, dt);
    cup.rotation.y += (turn - cup.rotation.y) * damp(3.4, dt);
    if (Math.abs(cup.rotation.y - turn) > 0.002) busy = true;

    if (this.paper !== null) {
      // In a still picture it hangs in the air, half way down.
      const since = this.film === null ? this.clock - this.paper.at : 2.3;
      this.confetti.material.uniforms.t!.value = since;
      if (since < 15 && this.film === null) busy = true;
    }
    if (this.grow(dt)) busy = true;

    // What is in the room depends on where you stand; things change over while you are on the way.
    const there = rig.flown > 0.35;
    const cleared = there && (place === 'table' || place === 'picks');
    const seated = !cleared && !(there && (place === 'records' || place === 'you'));
    for (const mesh of things.seats.all) mesh.visible = seated;
    this.plates.frame.style.visibility = seated && !tall ? '' : 'hidden';
    cup.visible = plinth.visible = !cleared;
    const own = place === 'you' ? rig.flown > 0.5 : rig.flown < 0.5 && rig.was === 'you';
    things.desk.group.visible = own;
    for (const row of things.crowd.faces) row.visible = own;
    for (const row of things.crowd.backs) row.visible = !own;
    this.stands.material.uniforms.uBok!.value = own ? 1 : 0;
    this.stands.mesh.visible = day < 0.99;
    this.ribbons.material.uniforms.uSoft!.value = own ? 1 : 0;
    this.ribbons.mesh.visible = day < 0.99 && (!tall || own);
    this.seatAt.forEach((seat, index) => {
      this.shadows[index]!.set(seat.x, seat.z + 0.5, seated ? (tall ? 0.8 : 1.05) : 0);
    });
    this.shadows[10]!.set(0, 0.8, plinth.visible ? 0.62 : 0);

    const up = this.raised();
    this.hoist += (up - this.hoist) * (this.calm || this.film !== null ? 1 : damp(3.6, dt));
    const rising = Math.abs(this.hoist - up) > 0.004;
    if (!rising) this.hoist = up;
    else busy = true;
    this.screens.raise(this.hoist);
    if (rig.hoist > 0 || rising) this.pull(rising ? this.hoist : null);

    this.screens.spin(this.stage, this.clock);
    return busy;
  }

  /** How high the screens hang here: up to make room for the champions, and by day for the cup in the sky. */
  private raised(): number {
    return this.asked.place === 'records' && this.day ? 3.4 : this.rig.hoist;
  }

  /** The words on the screens go up with them. */
  private pull(metres: number | null): void {
    const words = this.stage?.querySelector<HTMLElement>('.stage-view');
    if (words == null) return;
    if (metres === null || this.asked.place !== 'picks') words.style.removeProperty('--hoist');
    else words.style.setProperty('--hoist', metres.toFixed(3));
  }

  /** The table's pillars grow to where they belong. */
  private grow(dt: number): boolean {
    const { mesh, look } = this.pillars;
    const { goal, now } = this.heights;
    const show = this.asked.place === 'table';
    const pillar = new THREE.Object3D();
    const thick = this.tall ? 0.45 : 1;
    let busy = false;
    let any = false;
    for (let index = 0; index < build.PILLARS; index++) {
      const want = show ? goal[index]! : 0;
      now[index]! += (want - now[index]!) * damp(4.5, dt);
      if (Math.abs(now[index]! - want) > 0.01) busy = true;
      if (now[index]! > 0.01) any = true;
      pillar.position.set((index - (build.PILLARS - 1) / 2) * (this.tall ? 0.33 : 0.93), 0, 3.4);
      pillar.scale.set(thick, Math.max(0.001, now[index]!), thick);
      pillar.updateMatrix();
      mesh.setMatrixAt(index, pillar.matrix);
      const mine = index === (this.asked.pillars?.mine ?? -1);
      look.setXY(index, mine ? 1 : index === this.pointed ? 0.75 : 0, Math.min(1, now[index]! * 2));
    }
    mesh.visible = any;
    mesh.instanceMatrix.needsUpdate = true;
    look.needsUpdate = true;
    return busy;
  }

  /* ------------------------------------------------ one picture */

  private sharpen(quality: number): void {
    if (quality === this.sharpness) return;
    this.sharpness = quality;
    const dots = this.dpr * quality;
    this.renderer.setPixelRatio(dots);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(dots);
    this.composer.setSize(this.width, this.height);
    this.grade.uniforms.uRes!.value.set(this.width * dots, this.height * dots);
    this.stands.material.uniforms.uPx!.value = (this.height * dots) / 900;
  }

  private draw(): void {
    const { renderer, scene, floor, lamps, stands, things, grade } = this;
    renderer.info.reset();
    this.reflect();

    // The floor shows the hall upside down: no crowd, no haze, and not itself.
    const { backs, faces } = things.crowd;
    const hidden = [floor.mesh, stands.mesh, ...backs, ...faces, ...lamps.haze];
    const shown = hidden.map((one) => one.visible);
    for (const one of hidden) one.visible = false;
    renderer.setRenderTarget(floor.target);
    renderer.clear();
    renderer.render(scene, floor.camera);
    renderer.setRenderTarget(null);
    hidden.forEach((one, index) => {
      one.visible = shown[index]!;
    });

    // In a still picture the page paints its own screens, so they are only there in the reflection.
    const walls = this.film === null ? [] : this.screens.all.map((wall) => wall.group);
    const hung = walls.map((wall) => wall.visible);
    for (const wall of walls) wall.visible = false;
    grade.uniforms.uT!.value = (grade.uniforms.uT!.value + 0.37) % 7;
    this.composer.render();
    walls.forEach((wall, index) => {
      wall.visible = hung[index]!;
    });
  }

  /** Puts the second camera under the floor, looking up at the same thing, and cuts off what is below it. */
  private reflect(): void {
    const { camera } = this.rig;
    const { camera: below, matrix } = this.floor;
    const ahead = build.vec(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = build.vec(0, 1, 0).applyQuaternion(camera.quaternion);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z);
    below.up.set(-up.x, up.y, -up.z);
    below.lookAt(below.position.x + ahead.x, below.position.y - ahead.y, below.position.z + ahead.z);
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.updateMatrixWorld();
    below.matrixWorldInverse.copy(below.matrixWorld).invert();

    const water = new THREE.Plane(build.vec(0, 1, 0), 0).applyMatrix4(below.matrixWorldInverse);
    const clip = new THREE.Vector4(water.normal.x, water.normal.y, water.normal.z, water.constant);
    const p = below.projectionMatrix.elements;
    const corner = new THREE.Vector4(
      (Math.sign(clip.x) + p[8]!) / p[0]!,
      (Math.sign(clip.y) + p[9]!) / p[5]!,
      -1,
      (1 + p[10]!) / p[14]!,
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    matrix
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(below.projectionMatrix)
      .multiply(below.matrixWorldInverse);
  }

  /* ------------------------------------------------ the end */

  /** Gives everything back to the graphics card. */
  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.nap.timer);
    this.screens.square(this.stage);
    this.pull(null);
    this.rig.release();
    this.film?.dispose();
    this.plates.frame.remove();
    this.scene.traverse((one) => {
      if (!(one instanceof THREE.Mesh || one instanceof THREE.Points)) return;
      one.geometry.dispose();
      const { uniforms } = one.material as THREE.ShaderMaterial;
      for (const { value } of Object.values(uniforms ?? {}))
        if (value instanceof THREE.Texture) value.dispose();
      (one.material as THREE.Material).dispose();
      if (one instanceof THREE.InstancedMesh) one.dispose();
    });
    this.things.cup.silver.envMap?.dispose();
    this.screens.dispose();
    this.floor.target.dispose();
    this.bloom.dispose();
    this.grade.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Whether this window is drawn by the processor alone. */
function noGraphicsCard(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(names?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  return /basic render|swiftshader|llvmpipe|softpipe|software/i.test(name);
}
