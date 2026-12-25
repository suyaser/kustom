/**
 * Shader text for the hall (docs/05-design.md 16.5, M24). Everything solid in the room takes its light from
 * the same four sources, so a change on the screens changes the desks, the floor and the crowd with it.
 */

/** `hall()`: light on a point at night (the two wings, the roof lamps) and by day (sun and sky). */
export const LIT = /* glsl */ `
uniform vec3 uL, uR, uTop, uFill;
uniform float uSpec, uDay;
vec3 sky(vec3 d) {
  vec3 c = mix(vec3(.52, .80, 1.60), vec3(.075, .19, .66), pow(smoothstep(-.02, .5, d.y), .8));
  float s = max(dot(d, normalize(vec3(-.62, .30, -.72))), 0.);
  c += vec3(1., .86, .62) * (pow(s, 4.) * .20 + pow(s, 60.) * .9);
  return mix(c, vec3(.42, .52, .66), smoothstep(.0, -.12, d.y));
}
vec3 hall(vec3 alb, vec3 P, vec3 N, vec3 Vw, float gloss) {
  vec3 a = vec3(-9.5, 7.2, -4.2) - P, b = vec3(9.5, 7.2, -4.2) - P, c = vec3(P.x * .55, 13.0, P.z + 2.2) - P;
  float da = length(a), db = length(b);
  a /= da; b /= db; c = normalize(c);
  float wa = 1. / (1. + da * da * .016), wb = 1. / (1. + db * db * .016);
  vec3 d = uL * wa * (max(dot(N, a) * .85 + .15, 0.)) + uR * wb * (max(dot(N, b) * .85 + .15, 0.))
    + uTop * max(dot(N, c), 0.) + uFill;
  vec3 s = uL * wa * pow(max(dot(N, normalize(a + Vw)), 0.), gloss)
    + uR * wb * pow(max(dot(N, normalize(b + Vw)), 0.), gloss)
    + uTop * pow(max(dot(N, normalize(c + Vw)), 0.), gloss);
  float rim = pow(1. - max(dot(N, Vw), 0.), 3.);
  vec3 night = alb * d + s * uSpec
    + (uL * wa * max(dot(N, a) + .25, 0.) + uR * wb * max(dot(N, b) + .25, 0.)) * rim * .8;
  if (uDay < .002) return night;
  vec3 sn = normalize(vec3(-.42, .78, .46)), hv = normalize(sn + Vw);
  vec3 day = alb * (vec3(1., .95, .86) * max(dot(N, sn), 0.) * 7.
      + mix(vec3(.40, .45, .50), vec3(.62, .80, 1.05), N.y * .5 + .5) * 4.4)
    + vec3(1., .95, .88) * pow(max(dot(N, hv), 0.), gloss) * uSpec * .7 + rim * vec3(.5, .6, .7) * .16;
  return mix(night, day + night * .3, uDay);
}`;

export const SOLID = {
  vertex: /* glsl */ `
varying vec3 vP, vN, vC;
void main() {
  vec4 p = vec4(position, 1.);
  vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  n = mat3(instanceMatrix) * n;
  #endif
  vC = vec3(1.);
  #ifdef USE_COLOR
  vC *= color;
  #endif
  vec4 w = modelMatrix * p;
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
varying vec3 vP, vN, vC;
uniform float uGloss, uAlb;
${LIT}
void main() {
  vec3 V = normalize(cameraPosition - vP);
  vec3 c = hall(mix(vC * .16, pow(vC, vec3(1.6)) * uAlb, uDay), vP, normalize(vN), V, uGloss);
  float f = smoothstep(18., 70., length(cameraPosition - vP)) * .85;
  gl_FragColor = vec4(mix(c, mix((uL + uR) * .02 + uFill, vec3(.46, .72, 1.35), uDay), f), 1.);
}`,
} as const;

/** The people, their desks and chairs: as `SOLID`, plus the glow of the seat's own colour on a face. */
export const SEATED = {
  vertex: /* glsl */ `
attribute vec3 aSeat;
varying vec3 vP, vN, vC, vS;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.);
  vC = color;
  vS = aSeat;
  vec4 w = modelMatrix * p;
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
varying vec3 vP, vN, vC, vS;
uniform float uGloss, uAlb;
${LIT}
void main() {
  vec3 V = normalize(cameraPosition - vP);
  vec3 c = hall(mix(vC * .16, pow(vC, vec3(1.6)) * uAlb, uDay), vP, normalize(vN), V, uGloss);
  c += vS * vC * .2 * max(vN.z * .8 - vN.y * .5, 0.) * smoothstep(.9, 1.35, vP.y);
  float f = smoothstep(18., 70., length(cameraPosition - vP)) * .85;
  gl_FragColor = vec4(mix(c, mix((uL + uR) * .02 + uFill, vec3(.46, .72, 1.35), uDay), f), 1.);
}`,
} as const;

/** The strip of light along the front of the stage. */
export const LIP = {
  vertex: /* glsl */ `
varying vec2 v;
void main() {
  v = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
  fragment: /* glsl */ `
varying vec2 v;
uniform vec3 a, b;
void main() {
  vec3 c = v.x < .5 ? a : b;
  float e = smoothstep(0., .18, v.y) * smoothstep(1., .82, v.y);
  float cell = smoothstep(.0, .06, fract(v.x * 66.)) * smoothstep(1., .94, fract(v.x * 66.));
  gl_FragColor = vec4(c * e * mix(.7, 1., cell) * (1. - .6 * smoothstep(.3, .0, min(v.x, 1. - v.x))), 1.);
}`,
} as const;

/** The stage floor: wet black, with the hall upside down in it. By day, the shadows of the ten seats. */
export const FLOOR = {
  vertex: /* glsl */ `
uniform mat4 uMat;
varying vec4 vR;
varying vec3 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  vR = uMat * w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
uniform sampler2D uRef, uNoise;
uniform vec3 uSeat[11];
varying vec4 vR;
varying vec3 vP;
${LIT}
void main() {
  vec3 Vw = normalize(cameraPosition - vP);
  float n = texture2D(uNoise, vP.xz * .11).r, n2 = texture2D(uNoise, vP.zx * .021 + .3).r;
  vec2 q = vR.xy / vR.w;
  vec2 seam = abs(fract(vP.xz / 2.2) - .5);
  float line = smoothstep(.488, .497, max(seam.x, seam.y));
  float r = mix(.9, 3.15, smoothstep(.25, .75, n2));
  vec3 c = vec3(0.);
  float tw = 0.;
  for (int i = 0; i < 9; i++) {
    float t = float(i) / 8. * 2. - 1.;
    float w = exp(-t * t * 1.6);
    c += textureLod(uRef, q + vec2((n - .5) * .006 + t * .003, t * .017 * r * .6), r).rgb * w;
    tw += w;
  }
  c /= tw;
  float fr = mix(.26, .92, pow(1. - max(Vw.y, 0.), 4.));
  vec3 base = hall(vec3(mix(.012, .05, uDay)), vP, vec3(0., 1., 0.), Vw, 40.) * mix(.34, .85, uDay);
  vec3 col = c * fr * mix(1., .5, uDay) * mix(.7, 1.05, n) * (1. - line * .55) + base;
  if (uDay > .002) {
    float sh = 0.;
    for (int i = 0; i < 11; i++) {
      vec3 s = uSeat[i];
      if (s.z > 0.) {
        vec2 k = (vP.xz - s.xy - vec2(.3, -.55) * s.z) / s.z;
        sh = max(sh, exp(-(k.x * k.x * .9 + k.y * k.y * 1.1)) * .55
          + exp(-(k.x * k.x * 2.4 + pow(k.y + .5, 2.) * 5.)) * .25);
      }
    }
    col *= mix(1., 1. - min(.62, sh), uDay);
  }
  gl_FragColor = vec4(col, 1.);
}`,
} as const;

/** An LED wall: the page's lit areas as dots of light. */
export const LED = {
  vertex: /* glsl */ `
attribute float front;
varying vec2 v;
varying vec3 vN, vP;
varying float vF;
void main() {
  v = uv;
  vF = front;
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
uniform sampler2D uMap;
uniform float uOn;
uniform vec2 uRes;
varying vec2 v;
varying vec3 vN, vP;
varying float vF;
${LIT}
void main() {
  vec3 Vw = normalize(cameraPosition - vP);
  if (vF < .5) {
    gl_FragColor = vec4(hall(vec3(.03), vP, normalize(vN), Vw, 20.) * .5, 1.);
    return;
  }
  vec3 c = texture2D(uMap, v).rgb;
  c = c * c;
  vec2 g = fract(v * uRes);
  vec2 fw = fwidth(v * uRes);
  float dotm = smoothstep(.0, .22, g.x) * smoothstep(1., .78, g.x) * smoothstep(.0, .22, g.y) * smoothstep(1., .78, g.y);
  dotm = mix(dotm * 1.5, 1., smoothstep(.05, .16, max(fw.x, fw.y)));
  float face = pow(max(dot(normalize(vN), Vw), 0.), .35);
  float lm = dot(c, vec3(.3, .5, .2));
  vec3 lit = c * mix(1.05, .66, smoothstep(.2, .8, lm)) * dotm * face + vec3(.003, .004, .006);
  if (uDay > .002) {
    // By day a panel keeps the page's own colour: undo what the grade is about to do to it.
    vec3 y = min(pow(texture2D(uMap, v).rgb, vec3(2.2)), vec3(.95)), qa = 2.51 - 2.43 * y, qb = .03 - .59 * y;
    lit = mix(lit, (sqrt(qb * qb + .56 * qa * y) - qb) / (2. * qa) / .975 * mix(1., dotm, .06), uDay);
  }
  gl_FragColor = vec4(lit * uOn, 1.);
}`,
} as const;

/** One soft blade of light per lamp, always turned to your eye. */
export const BEAM = {
  vertex: /* glsl */ `
attribute vec3 aFrom, aTo, aCol, aPar;
varying vec2 v;
varying vec3 vP, vC;
varying float vLen;
void main() {
  v = uv;
  vec3 ax = aTo - aFrom;
  float L = length(ax);
  ax /= L;
  float t = uv.y;
  vec3 p = aFrom + ax * t * L;
  vec3 e = normalize(cameraPosition - p);
  vec3 sd = normalize(cross(ax, e));
  float r = aPar.x + aPar.y * t * L;
  p += sd * (uv.x - .5) * 2. * r * 1.7;
  vP = p;
  vC = aCol;
  vLen = L;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
  fragment: /* glsl */ `
uniform sampler2D uNoise;
uniform float uDrift, uDay;
varying vec2 v;
varying vec3 vP, vC;
varying float vLen;
void main() {
  float x = abs(v.x - .5) * 2.;
  float soft = pow(smoothstep(1., .12, x), 1.5);
  float t = v.y;
  float fall = 1. / (1. + t * vLen * .34);
  float n = texture2D(uNoise, vP.xy * .021 + vec2(uDrift * .006, vP.z * .012)).r
    * texture2D(uNoise, vP.yx * .052 + vec2(vP.z * .02, uDrift * .010)).r * 3.1;
  float end = smoothstep(1., .93, t);
  vec3 I = vC * soft * (fall * mix(.55, 1.2, clamp(n, 0., 1.3)) + .7 * exp(-t * vLen * 1.1)) * end;
  float m = max(vC.r, max(vC.g, vC.b));
  float a = (1. - exp(-max(I.r, max(I.g, I.b)) * 1.5)) * .72;
  gl_FragColor = vec4(mix(I, mix(vC / max(m, .001), vec3(1.), .1) * a, uDay), a * uDay);
}`,
} as const;

/** The lamps themselves, hot when they point at you. */
export const LENS = {
  vertex: /* glsl */ `
attribute vec3 aFrom, aTo, aCol, aPar;
varying vec2 v;
varying vec3 vC;
varying float vK;
void main() {
  v = uv * 2. - 1.;
  vec3 ax = normalize(aTo - aFrom), e = normalize(cameraPosition - aFrom);
  float f = max(dot(ax, e), 0.);
  vK = .16 + pow(f, 5.) * 2.6;
  vC = aCol;
  vec4 p = viewMatrix * vec4(aFrom + e * .3, 1.);
  p.xy += v * (.32 + pow(f, 5.) * 1.5);
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
uniform float uDay;
varying vec2 v;
varying vec3 vC;
varying float vK;
void main() {
  float r = length(v);
  float core = smoothstep(.17, .05, r), halo = pow(max(0., 1. - r), 3.);
  vec3 c = vC * halo * vK * 1.2 + (vC + vec3(dot(vC, vec3(.35)))) * core * (1. + vK) * 1.8;
  gl_FragColor = vec4(c * (1. - uDay * .85), 1.);
}`,
} as const;

/** Where each blade lands on the floor. */
export const POOL = {
  vertex: /* glsl */ `
attribute vec3 aFrom, aTo, aCol, aPar;
varying vec2 v;
varying vec3 vC;
void main() {
  v = uv * 2. - 1.;
  vec3 ax = normalize(aTo - aFrom);
  float L = length(aTo - aFrom);
  float r = (aPar.x + aPar.y * L) * 1.5;
  vec2 dir = normalize(ax.xz + vec2(1e-4));
  float st = 1. / max(.35, abs(ax.y));
  vec2 o = dir * v.y * r * st + vec2(-dir.y, dir.x) * v.x * r;
  vec3 p = vec3(aTo.x + o.x, .015, aTo.z + o.y);
  vC = aCol * step(aTo.y, .6) * step(aTo.z, 6.) * aPar.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
  fragment: /* glsl */ `
varying vec2 v;
varying vec3 vC;
void main() {
  float d = smoothstep(1., .2, length(v));
  gl_FragColor = vec4(vC * d * d * .34, 1.);
}`,
} as const;

/** Haze that hangs in front of the screens. */
export const HAZE = {
  vertex: /* glsl */ `
varying vec2 v;
varying vec3 vP;
void main() {
  v = uv * 2. - 1.;
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
uniform vec3 c;
uniform sampler2D uNoise;
uniform float uDrift, uDay;
varying vec2 v;
varying vec3 vP;
void main() {
  float r = length(v);
  float n = texture2D(uNoise, vP.xy * .024 + vec2(uDrift * .006, 0.)).r;
  float n2 = texture2D(uNoise, vP.xy * .07 - vec2(uDrift * .011, .2)).r;
  float a = pow(max(0., 1. - r), 1.7);
  gl_FragColor = vec4(c * a * (.35 + n * n2 * 2.4) * (1. - uDay), 1.);
}`,
} as const;

/** The lit front of a desk: its seat's colour. */
export const FRONT = {
  vertex: /* glsl */ `
attribute vec3 aSeat;
varying vec3 vC;
void main() {
  vC = aSeat;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
}`,
  fragment: /* glsl */ `
uniform float uDay;
varying vec3 vC;
void main() {
  gl_FragColor = vec4(vC * mix(.46, .74, smoothstep(.3, .9, min(vC.r, vC.b))) + .003
    + uDay * .16 * (1. - min(1., vC.r + vC.g + vC.b)), 1.);
}`,
} as const;

/** What is behind it all: a dark wall, and when it slides open, the sky. */
export const DOME = {
  vertex: /* glsl */ `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + vec3(cameraPosition.x, 0., cameraPosition.z), 1.);
}`,
  fragment: /* glsl */ `
uniform float uOpen;
uniform sampler2D uNoise;
varying vec3 vP;
${LIT}
void main() {
  vec3 d = normalize(vP);
  float x = abs(d.x) / max(length(d.xz), .3), g = uOpen * 1.12 - x;
  vec2 w = d.xz / (max(d.y, 0.) + .16);
  float n = texture2D(uNoise, w * vec2(.060, .115) + .13).r * .66 + texture2D(uNoise, w * vec2(.19, .33) + .6).r * .26
    + texture2D(uNoise, w * vec2(.62, .9) + .2).r * .12;
  float cl = smoothstep(.50, .70, n) * smoothstep(.015, .11, d.y);
  vec3 day = mix(sky(d), mix(vec3(1.0, 1.22, 1.62), vec3(2.0, 2.05, 2.1), smoothstep(.55, .78, n)), cl * .86);
  vec3 c = mix(vec3(.0006, .0011, .002), day, smoothstep(0., .008, g));
  c += vec3(.9, .95, 1.) * exp(-abs(g) * 60.) * step(.001, uOpen) * step(uOpen, .999) * .8;
  gl_FragColor = vec4(c, 1.);
}`,
} as const;

/** The crowd: photographs cut to a mask (red) and an edge light (green), lit by whatever is on the screens. */
export const CROWD = {
  vertex: /* glsl */ `
varying vec2 v;
varying vec3 vP;
void main() {
  v = uv;
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
uniform sampler2D uMap;
uniform float uRep, uOff, uRim, uDay;
uniform vec3 uL, uR, uTop;
uniform vec2 uBlur;
varying vec2 v;
varying vec3 vP;
void main() {
  vec2 q = vec2(v.x * uRep + uOff, v.y);
  vec2 t = vec2(0.);
  if (uBlur.x > 0.) {
    float w = 0.;
    for (int i = 0; i < 20; i++) {
      float f = float(i), r = sqrt((f + .5) / 20.), an = f * 2.39996;
      vec2 o = vec2(cos(an), sin(an)) * r * uBlur;
      vec2 s = vec2(q.x + o.x, clamp(q.y + o.y, .004, .996));
      vec2 k = textureLod(uMap, s, 1.6).rg * step(q.y + o.y, 1.);
      float hot = 1. + k.g * k.g * 5.;
      t += vec2(k.r, k.g * hot);
      w += 1.;
    }
    t /= w;
  } else t = texture2D(uMap, q).rg;
  float k = smoothstep(-9., 9., vP.x);
  vec3 lit = (mix(uL, uR, k) * .5 + uTop * .3) * t.g * uRim * smoothstep(0., .5, v.y);
  gl_FragColor = vec4(mix(lit, lit * .4 + vec3(.040, .046, .056) + t.g * vec3(.40, .42, .44), uDay), t.r);
}`,
} as const;

/** The stands: dark, with a phone up here and there. */
export const STANDS = {
  vertex: /* glsl */ `
attribute float k;
uniform float uPx, uK, uBok;
uniform vec3 uL, uR, uTop;
varying float a, vB;
varying vec3 c;
void main() {
  vec4 q = viewMatrix * modelMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * q;
  float ph = step(.86, k);
  vec3 e = normalize(cameraPosition - position);
  float tw = .5 + .5 * sin(k * 900. + e.x * 90. + e.y * 60.);
  a = mix(.13, .6 + 1.1 * tw * tw, ph);
  vec3 sd = mix(uL, uR, smoothstep(-8., 8., position.x));
  c = mix(sd * 1.1 + uTop * .25 + .012, vec3(.75, .85, 1.) * uK, ph);
  gl_PointSize = uPx * mix(330., 120. + 150. * tw * step(.93, k), ph) / -q.z * .42
    * mix(1., 3.4 + 2.6 * fract(k * 77.), uBok * ph);
  vB = uBok * ph;
}`,
  fragment: /* glsl */ `
uniform float uDay;
varying float a, vB;
varying vec3 c;
void main() {
  vec2 d = gl_PointCoord * 2. - 1.;
  float r = dot(d, d);
  if (r > 1.) discard;
  gl_FragColor = vec4(c * a * (1. - uDay)
    * mix(pow(1. - r, 1.6), smoothstep(1., .82, r) * (.16 + .1 * r), vB), 1.);
}`,
} as const;

/** Two thin boards of light that run round the hall. */
export const RIBBON = {
  vertex: /* glsl */ `
varying vec3 p;
varying vec2 v;
void main() {
  p = position;
  v = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
  fragment: /* glsl */ `
uniform vec3 a, b;
uniform float uSoft, uDay;
varying vec3 p;
varying vec2 v;
void main() {
  vec3 c = mix(a, b, smoothstep(-3., 3., p.x));
  float y = (v.y - .5) * 5.;
  float e = mix(smoothstep(.5, .3, abs(y)), exp(-y * y * 1.1) * .34, uSoft);
  gl_FragColor = vec4(c * .5 * e * (1. - uDay), 1.);
}`,
} as const;

/** The table's pillars: columns of light. */
export const PILLAR = {
  vertex: /* glsl */ `
attribute vec2 aP;
varying float y, k;
varying vec2 q;
void main() {
  y = position.y;
  q = aP;
  vec3 nn = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  k = abs(dot(nn, normalize(cameraPosition - w.xyz)));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
uniform float uDay;
varying float y, k;
varying vec2 q;
void main() {
  vec3 c = mix(vec3(.20, .24, .31), vec3(1.35), q.x);
  float body = mix(.95, .22, k);
  float top = smoothstep(.94, 1., y) * 1.3;
  float a = (body * mix(1.1, .32, y) + top) * q.y;
  float da = clamp(mix(body * .5 + .22 + top * .3, .98, q.x), 0., 1.) * q.y;
  vec3 dc = mix(vec3(.13, .20, .31), vec3(.006, .010, .020), q.x);
  gl_FragColor = vec4(mix(c * a, dc * da, uDay), da * uDay);
}`,
} as const;

/** Paper in the winners' colour: up, over, and down onto the stage. */
export const CONFETTI = {
  vertex: /* glsl */ `
attribute vec4 a, b;
uniform float t;
varying vec3 vN;
varying float k;
void main() {
  float d = a.w * .9;
  float s = max(0., t - d);
  float drag = 1. - exp(-s * 1.15);
  vec3 p = a.xyz + b.xyz * drag / 1.15 * vec3(1., 1.25, 1.);
  float fall = max(0., s - .8);
  p.y -= fall * (1.15 + b.w * .7) + min(s, 1.) * .4;
  p.x += sin(s * (1.4 + b.w * 2.) + a.w * 40.) * .35 * min(1., s);
  float ground = p.z < 6.05 ? .03 : -1.6;
  float on = step(p.y, ground);
  p.y = max(p.y, ground);
  float an = mix(s * (4. + b.w * 7.), 1.57 + a.w * .2, on) + a.w * 30.;
  float ca = cos(an), sa = sin(an), cb = cos(a.w * 60.), sb = sin(a.w * 60.);
  vec3 q = position;
  vec3 n = vec3(0., 0., 1.);
  mat3 rx = mat3(1., 0., 0., 0., ca, sa, 0., -sa, ca), rz = mat3(cb, sb, 0., -sb, cb, 0., 0., 0., 1.);
  if (on > .5) {
    rx = mat3(1., 0., 0., 0., 0., 1., 0., -1., 0.);
    mat3 ry = mat3(cb, 0., sb, 0., 1., 0., -sb, 0., cb);
    q = ry * rx * q;
    n = vec3(0., 1., 0.);
  } else {
    q = rz * rx * q;
    n = rz * rx * n;
  }
  vN = n;
  k = b.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + q * step(.001, s), 1.);
  if (t < 0.) gl_Position = vec4(2., 2., 2., 1.);
}`,
  fragment: /* glsl */ `
uniform vec3 c;
varying vec3 vN;
varying float k;
void main() {
  float l = .25 + .95 * pow(abs(vN.z * .6 + vN.y * .5 + vN.x * .3), 1.4);
  vec3 q = k < .38 ? vec3(.9, .95, 1.) : c;
  gl_FragColor = vec4(q * l * .95, 1.);
}`,
} as const;

/** The last pass: exposure, a film curve, a little grain, a darker edge. */
export const GRADE = {
  vertex: /* glsl */ `
varying vec2 v;
void main() {
  v = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`,
  fragment: /* glsl */ `
uniform sampler2D tDiffuse, uNoise;
uniform vec2 uRes;
uniform float uT, uDay;
varying vec2 v;
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}
void main() {
  vec2 d = v - .5;
  float r2 = dot(d, d);
  vec3 c = texture2D(tDiffuse, v).rgb;
  c *= 1.06 * mix(1., mix(.62, .93, uDay), smoothstep(.12, .62, r2));
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, .97);
  c = aces(c * .92);
  c = pow(c, vec3(1. / 2.2));
  float g = texture2D(uNoise, v * uRes / 256. * 1.7 + vec2(uT * .37, uT * .71)).r
    + fract(sin(dot(v * uRes + uT, vec2(12.9898, 78.233))) * 43758.5453) - .95;
  c += g * .017 * (1. - l * .5) * (1. - uDay * .6);
  gl_FragColor = vec4(c, 1.);
}`,
} as const;
