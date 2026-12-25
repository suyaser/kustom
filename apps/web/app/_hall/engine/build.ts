import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as glsl from './glsl';

/**
 * The things in the hall (docs/05-design.md 16.5, M24): each function makes one of them, in metres, once.
 * Nothing here moves; `arena.ts` does the moving. There are no model files: everything is built from code,
 * and the only pictures are the two crowd photographs.
 */

export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** The same hall on every visit: a fixed seed. */
export function seeded(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** What every shader shares: the light of the two wings, of the roof, the haze, night or day. */
export interface Light {
  uL: { value: THREE.Color };
  uR: { value: THREE.Color };
  uTop: { value: THREE.Color };
  uFill: { value: THREE.Color };
  uDrift: { value: number };
  uDay: { value: number };
  uNoise: { value: THREE.Texture };
}

/** Soft clouds of noise: haze, the wet floor, the sky. */
export function noiseTexture(random: () => number): THREE.DataTexture {
  const size = 256;
  const sum = new Float32Array(size * size);
  let strength = 0.5;
  for (const cells of [4, 8, 16, 32, 64]) {
    const grid = Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    for (let py = 0; py < size; py++) {
      const y = (py / size) * cells;
      const j = Math.floor(y);
      const v = y - j;
      const t = v * v * (3 - 2 * v);
      for (let px = 0; px < size; px++) {
        const x = (px / size) * cells;
        const i = Math.floor(x);
        const u = x - i;
        const s = u * u * (3 - 2 * u);
        const top = at(i, j) * (1 - s) + at(i + 1, j) * s;
        const bottom = at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s;
        sum[py * size + px]! += (top * (1 - t) + bottom * t) * strength;
      }
    }
    strength *= 0.55;
  }
  const bytes = new Uint8Array(size * size * 4);
  sum.forEach((value, index) => {
    const v = Math.max(0, Math.min(255, value * 235));
    bytes.set([v, v, v, 255], index * 4);
  });
  const texture = new THREE.DataTexture(bytes, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Light added to what is behind it. */
const ADDED = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
/** Light added by night, a solid colour laid over by day: the shader says how much through alpha. */
const LAID = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** A lit, solid thing. `gloss` how tight its shine is, `shine` how much, `pale` how light it is by day. */
export function solid(light: Light, gloss = 24, shine = 0.5, pale = 0.16): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...light, uGloss: { value: gloss }, uSpec: { value: shine }, uAlb: { value: pale } },
    vertexShader: glsl.SOLID.vertex,
    fragmentShader: glsl.SOLID.fragment,
  });
}

/* ------------------------------------------------ the stage and what holds the lights */

export function buildStage(light: Light) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(33, 1.5, 15), solid(light, 12));
  body.position.set(0, -0.76, -1.4);
  const edge = new THREE.ShaderMaterial({
    uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
    vertexShader: glsl.LIP.vertex,
    fragmentShader: glsl.LIP.fragment,
  });
  const lip = new THREE.Mesh(new THREE.PlaneGeometry(33, 0.22), edge);
  lip.position.set(0, -0.24, 6.12);
  return { body, lip, edge };
}

export function buildFloor(light: Light, seats: THREE.Vector3[]) {
  const target = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType });
  target.texture.generateMipmaps = true;
  target.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const matrix = new THREE.Matrix4();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(33, 15).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        ...light,
        uSpec: { value: 0.5 },
        uRef: { value: target.texture },
        uMat: { value: matrix },
        uSeat: { value: seats },
      },
      vertexShader: glsl.FLOOR.vertex,
      fragmentShader: glsl.FLOOR.fragment,
    }),
  );
  mesh.position.set(0, 0, -1.4);
  return { mesh, target, matrix, camera: new THREE.PerspectiveCamera() };
}

/** The steel in the roof. */
export function buildFrame(light: Light): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, radius: number) => {
    const along = b.clone().sub(a);
    const length = along.length();
    const geometry = new THREE.CylinderGeometry(radius, radius, length, 5, 1, true);
    geometry.translate(0, length / 2, 0);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), along.normalize()));
    geometry.translate(a.x, a.y, a.z);
    parts.push(geometry);
  };
  const truss = (a: THREE.Vector3, b: THREE.Vector3) => {
    const steps = Math.round(a.distanceTo(b) / 1.1);
    const along = b.clone().sub(a).normalize();
    const side = along
      .clone()
      .cross(vec(0, 1, 0))
      .normalize()
      .multiplyScalar(0.42);
    const up = side.clone().cross(along).normalize().multiplyScalar(0.42);
    const corners = (
      [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ] as const
    ).map(([p, q]) => side.clone().multiplyScalar(p).add(up.clone().multiplyScalar(q)));
    for (const corner of corners) bar(a.clone().add(corner), b.clone().add(corner), 0.035);
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < 4; j++) {
        const odd = i % 2;
        const from = a.clone().lerp(b, i / steps);
        const to = a.clone().lerp(b, (i + 1) / steps);
        bar(from.add(corners[(j + odd) % 4]!), to.add(corners[(j + 5 - odd) % 4]!), 0.018);
      }
    }
  };
  truss(vec(-18, 13.6, 4.5), vec(18, 13.6, 4.5));
  truss(vec(-18, 14.6, -5.6), vec(18, 14.6, -5.6));
  for (const x of [-15.4, 15.4, 0]) truss(vec(x, 13.6, 4.5), vec(x, 14.6, -5.6));
  return new THREE.Mesh(mergeGeometries(parts), solid(light, 30, 0.5, 0.012));
}

export function ledMaterial(light: Light, map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    // Drawn after the beams that pass behind the screens, so it takes part in the sorting.
    transparent: true,
    uniforms: {
      ...light,
      uSpec: { value: 0.3 },
      uMap: { value: map },
      uOn: { value: 1 },
      uRes: { value: new THREE.Vector2(200, 160) },
    },
    vertexShader: glsl.LED.vertex,
    fragmentShader: glsl.LED.fragment,
  });
}

/* ------------------------------------------------ the lamps */

export type BeamKind = 'seat' | 'mine' | 'hand' | 'cup' | 'fanL' | 'fanR' | 'upL' | 'upR';

export interface Beam {
  kind: BeamKind;
  index: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  aim: THREE.Vector3;
  color: THREE.Color;
  goal: THREE.Color;
  speed: number;
  radius: number;
  spread: number;
}

export function buildBeams(light: Light) {
  const list: Beam[] = [];
  const add = (
    kind: BeamKind,
    index: number,
    from: THREE.Vector3,
    to: THREE.Vector3,
    spread: number,
    radius: number,
    speed = 9,
  ) =>
    list.push({
      kind,
      index,
      from,
      to,
      aim: to.clone(),
      color: new THREE.Color(0, 0, 0),
      goal: new THREE.Color(0, 0, 0),
      speed,
      radius,
      spread,
    });
  for (let i = 0; i < 10; i++) add('seat', i, vec(0, 13.2, 4.4), vec(), 0.03, 0.07);
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      const from = vec(side * (1.6 + i * 1.75), 14.2, -5.4);
      add(side < 0 ? 'fanL' : 'fanR', i, from, vec(side * (4 + i * 3.4), 0, 9 + (i % 3) * 5), 0.03, 0.09);
    }
  }
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      const from = vec(side * (3 + i * 2.35), 0.1, -7.6);
      add(side < 0 ? 'upL' : 'upR', i, from, vec(side * (6 + i * 4.6), 24, -13), 0.036, 0.09);
    }
  }
  for (const side of [-1, 0, 1]) add('cup', side, vec(side * 5, 13.4, 4.4), vec(0, 1, 0.8), 0.022, 0.07);
  add('hand', 0, vec(0, 13.4, 4.6), vec(0, 0, 1), 0.034, 0.08, 7);
  add('mine', 0, vec(0, 13.4, 4.6), vec(0, 0, 1), 0.042, 0.09, 7);

  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1, 1, 12);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position!);
  geometry.setAttribute('uv', quad.attributes.uv!);
  geometry.instanceCount = list.length;
  const attribute = () => {
    const values = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    values.setUsage(THREE.DynamicDrawUsage);
    return values;
  };
  const from = attribute();
  const to = attribute();
  const color = attribute();
  const shape = attribute();
  geometry.setAttribute('aFrom', from);
  geometry.setAttribute('aTo', to);
  geometry.setAttribute('aCol', color);
  geometry.setAttribute('aPar', shape);

  const mesh = (shader: { vertex: string; fragment: string }, options: object, order: number) => {
    const one = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        ...options,
        uniforms: { ...light },
        vertexShader: shader.vertex,
        fragmentShader: shader.fragment,
      }),
    );
    one.frustumCulled = false;
    one.renderOrder = order;
    return one;
  };
  const meshes = [
    mesh(glsl.BEAM, { ...LAID, side: THREE.DoubleSide }, 6),
    mesh(glsl.LENS, ADDED, 7),
    mesh(glsl.POOL, ADDED, 3),
  ];
  return { list, geometry, from, to, color, shape, meshes };
}

/** Four sheets of haze between you and the screens. */
export function buildHaze(light: Light): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] {
  return (
    [
      [-9, 5.2, -1.5, 34, 22],
      [9, 5.2, -1.5, 34, 22],
      [0, 5, -2.2, 26, 20],
      [0, 1.2, 3.4, 46, 9],
    ] as const
  ).map(([x, y, z, width, height]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.ShaderMaterial({
        ...ADDED,
        uniforms: { ...light, c: { value: new THREE.Color(0, 0, 0) } },
        vertexShader: glsl.HAZE.vertex,
        fragmentShader: glsl.HAZE.fragment,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.renderOrder = 5;
    return mesh;
  });
}

/* ------------------------------------------------ ten desks, ten chairs, ten friends */

/** Puts a piece in place and drops what the shader does not read, so the pieces can be merged. */
function piece(
  source: THREE.BufferGeometry,
  at: readonly [number, number, number],
  size: readonly [number, number, number] = [1, 1, 1],
  turnX = 0,
  turnZ = 0,
): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  geometry.scale(...size);
  if (turnX) geometry.rotateX(turnX);
  if (turnZ) geometry.rotateZ(turnZ);
  geometry.translate(...at);
  return geometry;
}

function painted(geometry: THREE.BufferGeometry, r: number, g = r, b = r): THREE.BufferGeometry {
  const count = geometry.attributes.position!.count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) values.set([r, g, b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}

export function buildSeats(light: Light) {
  const box = (w: number, h: number, d: number, n: number, r: number) =>
    new RoundedBoxGeometry(w, h, d, n, r);
  const desk = mergeGeometries([
    painted(piece(box(1.56, 0.07, 0.8, 2, 0.02), [0, 0.74, 0]), 0.35),
    painted(piece(new THREE.BoxGeometry(0.06, 0.72, 0.7), [-0.74, 0.36, 0]), 0.2),
    painted(piece(new THREE.BoxGeometry(0.06, 0.72, 0.7), [0.74, 0.36, 0]), 0.2),
    painted(piece(box(0.6, 0.34, 0.03, 2, 0.012), [0, 0.965, 0.1]), 0.22),
    painted(piece(new THREE.BoxGeometry(0.05, 0.2, 0.05), [0, 0.84, 0.13]), 0.2),
    painted(piece(new THREE.CylinderGeometry(0.13, 0.13, 0.015, 20), [0, 0.785, 0.12]), 0.2),
  ]);
  const chair = mergeGeometries([
    painted(piece(box(0.54, 0.86, 0.12, 3, 0.055), [0, 0.98, -0.82], [1, 1, 1], 0.1), 0.14),
    painted(piece(box(0.32, 0.17, 0.13, 3, 0.05), [0, 1.4, -0.92]), 0.2),
    painted(piece(box(0.54, 0.1, 0.5, 3, 0.04), [0, 0.5, -0.6]), 0.14),
    painted(piece(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), [0, 0.28, -0.6]), 0.3),
    painted(piece(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 5), [0, 0.06, -0.6]), 0.16),
  ]);
  const arm = (side: number) => [
    piece(
      new THREE.CapsuleGeometry(0.062, 0.24, 4, 10),
      [side * 0.255, 1.0, -0.53],
      [1, 1, 1],
      0.45,
      side * 0.14,
    ),
    piece(
      new THREE.CapsuleGeometry(0.05, 0.24, 4, 10),
      [side * 0.2, 0.86, -0.3],
      [1, 1, 1],
      1.35,
      side * -0.18,
    ),
  ];
  const cup = () => new THREE.CylinderGeometry(0.046, 0.046, 0.036, 16).rotateZ(Math.PI / 2);
  const person = mergeGeometries([
    painted(
      piece(new THREE.SphereGeometry(0.108, 20, 16), [0, 1.4, -0.52], [0.92, 1.2, 1.04]),
      0.95,
      0.72,
      0.6,
    ),
    painted(
      piece(
        new THREE.SphereGeometry(0.114, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        [0, 1.415, -0.532],
        [0.98, 1.22, 1.06],
      ),
      0.1,
    ),
    painted(piece(new THREE.CylinderGeometry(0.05, 0.062, 0.12, 12), [0, 1.255, -0.545]), 0.9, 0.68, 0.56),
    painted(piece(new THREE.CapsuleGeometry(0.15, 0.3, 6, 18), [0, 0.98, -0.6], [1.2, 1, 0.78]), 0.3),
    painted(
      piece(new THREE.CapsuleGeometry(0.075, 0.33, 6, 12).rotateZ(Math.PI / 2), [0, 1.165, -0.58]),
      0.3,
    ),
    ...[...arm(-1), ...arm(1)].map((part) => painted(part, 0.3)),
    painted(
      piece(new THREE.TorusGeometry(0.122, 0.013, 8, 24, Math.PI), [0, 1.42, -0.535], [1, 1.12, 1]),
      0.08,
    ),
    painted(piece(cup(), [-0.118, 1.385, -0.525]), 0.08),
    painted(piece(cup(), [0.118, 1.385, -0.525]), 0.08),
  ]);
  person.translate(0, 0.045, 0);
  person.scale(1.12, 1.07, 1.1);

  /** The colour of each seat, read by all four meshes. */
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(30), 3);
  const material = (gloss: number, shine: number) =>
    new THREE.ShaderMaterial({
      vertexColors: true,
      uniforms: { ...light, uGloss: { value: gloss }, uSpec: { value: shine }, uAlb: { value: 0.16 } },
      vertexShader: glsl.SEATED.vertex,
      fragmentShader: glsl.SEATED.fragment,
    });
  const ten = (geometry: THREE.BufferGeometry, look: THREE.ShaderMaterial) => {
    const mesh = new THREE.InstancedMesh(geometry, look, 10);
    geometry.setAttribute('aSeat', tint);
    mesh.frustumCulled = false;
    return mesh;
  };
  const front = ten(
    new THREE.PlaneGeometry(1.5, 0.6).translate(0, 0.37, 0.41),
    new THREE.ShaderMaterial({
      uniforms: { uDay: light.uDay },
      vertexShader: glsl.FRONT.vertex,
      fragmentShader: glsl.FRONT.fragment,
    }),
  );
  const people = ten(person, material(12, 0.05));
  return { tint, people, all: [ten(desk, material(60, 0.4)), ten(chair, material(12, 0.05)), people, front] };
}

/* ------------------------------------------------ the cup, and your own desk */

/** Something for the silver to reflect: a blue and a red wall, white strips, a lamp above. */
export function reflections(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(20, 32, 24);
  const points = sphere.attributes.position!;
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i) / 20;
    const x = points.getX(i) / 20;
    const tone = 0.05 + 0.32 * Math.max(0, y) ** 1.5 + 0.05 * (1 - Math.abs(y));
    colors.push(tone * (0.8 + 0.35 * Math.max(0, x)), tone * 0.9, tone * (1.02 + 0.5 * Math.max(0, -x)));
  }
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  room.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
  const strip = (
    at: readonly [number, number, number],
    [width, height]: readonly [number, number],
    [r, g, b]: readonly [number, number, number],
    power: number,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(r * power, g * power, b * power),
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  strip([-6, 2, 1.5], [1.1, 9], [0.2, 0.42, 1], 7);
  strip([6, 2, 1.5], [1.1, 9], [1, 0.16, 0.2], 7);
  strip([-3.4, 3, 6], [0.5, 7], [1, 1, 1], 4.6);
  strip([2.2, 4, 6.5], [0.3, 6], [1, 1, 1], 3.4);
  strip([0, 9, 1], [6, 1.6], [1, 1, 1], 7);
  strip([-8, 1, -5], [2, 8], [0.4, 0.6, 1], 2.4);
  strip([8, 1, -5], [2, 8], [1, 0.4, 0.4], 2.4);
  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(room).texture;
  generator.dispose();
  room.traverse((one) => {
    if (one instanceof THREE.Mesh) {
      one.geometry.dispose();
      (one.material as THREE.Material).dispose();
    }
  });
  return texture;
}

/** Half the outline of the cup, from the foot to the rim and down inside. */
const OUTLINE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.3, 0],
  [0.31, 0.03],
  [0.29, 0.06],
  [0.2, 0.1],
  [0.12, 0.15],
  [0.075, 0.22],
  [0.06, 0.3],
  [0.085, 0.335],
  [0.085, 0.36],
  [0.055, 0.39],
  [0.06, 0.44],
  [0.12, 0.5],
  [0.21, 0.6],
  [0.265, 0.74],
  [0.285, 0.9],
  [0.29, 1.02],
  [0.315, 1.1],
  [0.325, 1.115],
  [0.315, 1.125],
  [0.285, 1.1],
  [0.262, 1.0],
  [0.25, 0.84],
  [0.2, 0.68],
  [0.1, 0.58],
  [0, 0.55],
];

export function buildCup(envMap: THREE.Texture, light: Light) {
  const silver = new THREE.MeshStandardMaterial({
    color: 0xc9ced6,
    metalness: 1,
    roughness: 0.17,
    envMap,
    envMapIntensity: 0,
    transparent: true,
  });
  const outline = OUTLINE.map(([x, y]) => new THREE.Vector2(x, y));
  const smooth = [
    new THREE.Vector2(0, 0),
    ...new THREE.SplineCurve(outline.slice(1, 20)).getPoints(90),
    ...new THREE.SplineCurve(outline.slice(19)).getPoints(30),
  ];
  const cup = new THREE.Group();
  cup.add(new THREE.Mesh(new THREE.LatheGeometry(smooth, 96), silver));
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      vec(side * 0.255, 0.95),
      vec(side * 0.42, 1.03),
      vec(side * 0.5, 0.88),
      vec(side * 0.42, 0.66),
      vec(side * 0.28, 0.56),
      vec(side * 0.15, 0.53),
    ]);
    cup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.022, 14), silver));
  }
  for (const part of cup.children) part.renderOrder = 6.5;
  cup.position.set(0, 1.18, 0.8);
  cup.scale.setScalar(1.12);
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.86, 1.18, 0.86, 3, 0.02), solid(light, 50));
  plinth.position.set(0, 0.59, 0.8);
  return { cup, plinth, silver };
}

/** Your own desk at the front of the stage, looking out at everybody. The page hangs on its monitor. */
export function buildDesk(light: Light) {
  const group = new THREE.Group();
  const material = solid(light, 70, 0.35);
  const put = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  put(new RoundedBoxGeometry(3.4, 0.06, 1.15, 3, 0.02), 0, 0.72, 3.0);
  const keys: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k < 15; k++) {
      const key = new RoundedBoxGeometry(0.0265, 0.013, 0.0265, 1, 0.004);
      key.translate(-0.225 + k * 0.032 + (row % 2) * 0.004, 0.775 - row * 0.0012, 2.62 - row * 0.033);
      keys.push(key);
    }
  }
  put(new RoundedBoxGeometry(0.52, 0.022, 0.19, 2, 0.008), 0, 0.76, 2.553);
  put(mergeGeometries(keys), 0, 0, 0);
  put(new THREE.SphereGeometry(0.036, 20, 14), -0.44, 0.758, 2.55).scale.set(0.85, 0.62, 1.45);
  put(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 16), 0, 0.86, 3.34);
  const shell = put(new THREE.BoxGeometry(1, 1, 1), 0, 0, 0);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0x04060a }),
  );
  group.add(glass);
  group.visible = false;
  return { group, shell, glass };
}

/* ------------------------------------------------ everybody else */

export function buildDome(light: Light, open: { value: number }): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(130, 40, 28),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...light, uSpec: { value: 0 }, uOpen: open },
      vertexShader: glsl.DOME.vertex,
      fragmentShader: glsl.DOME.fragment,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

interface Row {
  at: readonly [number, number, number];
  size: readonly [number, number];
  /** How many times the photograph repeats across, and where it starts. */
  repeat: number;
  start: number;
  /** How strong the light is on their edges. */
  rim: number;
  blur?: number;
}

export function buildCrowd(light: Light, near: THREE.Texture, far: THREE.Texture) {
  const row = (map: THREE.Texture, { at, size, repeat, start, rim, blur = 0 }: Row) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          ...light,
          uMap: { value: map },
          uRep: { value: repeat },
          uOff: { value: start },
          uRim: { value: rim },
          uBlur: { value: new THREE.Vector2((blur * repeat) / size[0], blur / size[1]) },
        },
        vertexShader: glsl.CROWD.vertex,
        fragmentShader: glsl.CROWD.fragment,
      }),
    );
    mesh.position.set(...at);
    mesh.renderOrder = 10 + Math.round(at[2]);
    return mesh;
  };
  /** Backs, between you and the stage. */
  const backs = [
    row(near, { at: [0, -0.5, 9.5], size: [44, 3.6], repeat: 2.6, start: 0.62, rim: 0.55 }),
    row(far, { at: [0, -0.5, 12.5], size: [40, 4.4], repeat: 2.1, start: 0.44, rim: 0.5 }),
    row(near, { at: [0, 0.12, 16], size: [27, 4.7], repeat: 1, start: 0, rim: 0.34 }),
  ];
  /** Faces: what you see from your own desk. */
  const faces = [
    row(far, { at: [0, 2.7, 21], size: [66, 6.4], repeat: 3.1, start: 0.71, rim: 1.25, blur: 0.12 }),
    row(near, { at: [0, 1.35, 15.5], size: [52, 5.4], repeat: 2.7, start: 0.13, rim: 1.5, blur: 0.1 }),
    row(far, { at: [0, 0.15, 11], size: [42, 4.6], repeat: 2.2, start: 0.3, rim: 1.8, blur: 0.085 }),
  ];
  faces.forEach((mesh, index) => {
    mesh.renderOrder = 9 + index * 0.1;
    mesh.visible = false;
  });
  return { backs, faces };
}

export function buildStands(light: Light, random: () => number) {
  const count = 2600;
  const points = new Float32Array(count * 3);
  const kind = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const behind = random() < 0.42;
    const angle = behind
      ? (random() - 0.5) * 2.5 + Math.PI / 2
      : (random() < 0.5 ? -1 : 1) * (0.12 + random() * 1.15) - Math.PI / 2;
    const tier = random() < 0.55 ? 0 : 1;
    const radius = 27 + tier * 9 + random() * 7;
    const height = 1.5 + tier * 6.5 + (radius - 27 - tier * 9) * 0.55;
    points.set(
      [
        Math.cos(angle) * radius,
        height + (random() - 0.5) * 0.4,
        Math.sin(angle) * radius * (behind ? 1.05 : 0.9),
      ],
      i * 3,
    );
    kind[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setAttribute('k', new THREE.BufferAttribute(kind, 1));
  const material = new THREE.ShaderMaterial({
    ...ADDED,
    uniforms: { ...light, uPx: { value: 1 }, uK: { value: 0.5 }, uBok: { value: 0 } },
    vertexShader: glsl.STANDS.vertex,
    fragmentShader: glsl.STANDS.fragment,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function buildRibbons(light: Light) {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const parts = 96;
  for (const [radius, y, height] of [
    [31, 5.4, 0.42],
    [40, 12.4, 0.5],
  ] as const) {
    for (let i = 0; i < parts; i++) {
      const first = position.length / 3;
      for (const end of [0, 1]) {
        const angle = ((i + end) / parts) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius * 0.95;
        position.push(x, y - 2 * height, z, x, y + 3 * height, z);
        uv.push(0, 0, 0, 1);
      }
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    ...ADDED,
    side: THREE.DoubleSide,
    uniforms: {
      uSoft: { value: 0 },
      uDay: light.uDay,
      a: { value: new THREE.Color() },
      b: { value: new THREE.Color() },
    },
    vertexShader: glsl.RIBBON.vertex,
    fragmentShader: glsl.RIBBON.fragment,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return { mesh, material };
}

/* ------------------------------------------------ the table, and a win */

export const PILLARS = 18;

export function buildPillars(light: Light) {
  const geometry = new THREE.CylinderGeometry(0.3, 0.3, 1, 28, 1, true);
  geometry.translate(0, 0.5, 0);
  const material = new THREE.ShaderMaterial({
    ...LAID,
    side: THREE.DoubleSide,
    uniforms: { ...light },
    vertexShader: glsl.PILLAR.vertex,
    fragmentShader: glsl.PILLAR.fragment,
  });
  const look = new THREE.InstancedBufferAttribute(new Float32Array(PILLARS * 2), 2);
  geometry.setAttribute('aP', look);
  const mesh = new THREE.InstancedMesh(geometry, material, PILLARS);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return { mesh, look };
}

export function buildConfetti(random: () => number) {
  const count = 1500;
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(0.13, 0.075);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position!);
  geometry.instanceCount = count;
  const from = new Float32Array(count * 4);
  const push = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const side = random() < 0.5 ? -1 : 1;
    from.set([side * (13 + random() * 2), -0.5 + random(), 4 + random() * 3, random()], i * 4);
    push.set([-side * (1 + random() * 14), 11 + random() * 9, (random() - 0.42) * 9, random()], i * 4);
  }
  geometry.setAttribute('a', new THREE.InstancedBufferAttribute(from, 4));
  geometry.setAttribute('b', new THREE.InstancedBufferAttribute(push, 4));
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: { value: -1 }, c: { value: new THREE.Color() } },
    vertexShader: glsl.CONFETTI.vertex,
    fragmentShader: glsl.CONFETTI.fragment,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return { mesh, material };
}
