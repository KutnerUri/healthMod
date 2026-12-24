/**
 * How the body moves: breathing, the heartbeat, and the squeezing that pushes food along. Each move is
 * a formula for how far a point shifts, once here for tests and layers, and once as GLSL for the
 * graphics card. They bend the finished surfaces, so the organs themselves never have to be rebuilt.
 */
import { GUT, GUT_START } from './gut';
import type { PartId } from './parts';
import { clamp, num, smoothstep, type Vec3 } from './shape';

export type Motion = 'breathing' | 'heartbeat' | 'digestion';
export const MOTIONS: readonly Motion[] = ['breathing', 'heartbeat', 'digestion'];

// Breathing

/** How far the middle of the diaphragm comes down in a calm breath, in mm. Measured ones are 10 to 23. */
export const DOME_DROP = 20;
const BREATH_S = 5.4;
/** How full the lungs are at `t` seconds, from 0 to 1. In takes a little less time than out, and then there is a pause. */
export const breathAt = (t: number) => {
  const at = t % BREATH_S;
  return at < 2.2 ? smoothstep(0, 2.2, at) : 1 - smoothstep(2.4, 4.9, at);
};
/** What stays at its height while the diaphragm pushes the rest down. */
export const FIXED: ReadonlySet<PartId> = new Set<PartId>(['spine', 'ribs', 'pelvis', 'muscles', 'aorta', 'cava', 'windpipe']);

/** How far a point shifts with full lungs. The ribs and belly wall move out, and with `inner` the organs also move down. */
export function breathShift(x: number, y: number, z: number, inner: boolean): Vec3 {
  const belly = smoothstep(-170, 20, y) * (1 - smoothstep(60, 230, y));
  const chest = smoothstep(60, 200, y) * (1 - smoothstep(260, 330, y));
  const sides = smoothstep(-60, 90, y) * (1 - smoothstep(140, 300, y)) * smoothstep(-70, 10, z);
  const out = smoothstep(20, 110, z) * (15 * belly + 5 * chest);
  if (!inner) return [0.045 * x * sides, 0, out];
  // The edge of the diaphragm is attached to the ribs, so the middle moves most.
  const edge = smoothstep(0.35, 1, (x / 128) ** 2 + ((z - 18) / 86) ** 2);
  const down = smoothstep(-190, 110, y) * (1 - smoothstep(140, 335, y)) * (1 - 0.65 * edge);
  return [0.045 * x * sides, -DOME_DROP * down, out];
}
const BREATH_GLSL = /* glsl */ `
uniform float breath;
vec3 breathShift(vec3 p, bool inner) {
  float belly = smoothstep(-170.0, 20.0, p.y) * (1.0 - smoothstep(60.0, 230.0, p.y));
  float chest = smoothstep(60.0, 200.0, p.y) * (1.0 - smoothstep(260.0, 330.0, p.y));
  float sides = smoothstep(-60.0, 90.0, p.y) * (1.0 - smoothstep(140.0, 300.0, p.y)) * smoothstep(-70.0, 10.0, p.z);
  float edge = smoothstep(0.35, 1.0, p.x * p.x / 16384.0 + (p.z - 18.0) * (p.z - 18.0) / 7396.0);
  float down = smoothstep(-190.0, 110.0, p.y) * (1.0 - smoothstep(140.0, 335.0, p.y)) * (1.0 - 0.65 * edge);
  return breath * vec3(0.045 * p.x * sides, inner ? -${num(DOME_DROP)} * down : 0.0, smoothstep(20.0, 110.0, p.z) * (15.0 * belly + 5.0 * chest));
}`;
/** For the face of a cut: which resting point is at `p` now. */
export const UNBREATHE_GLSL = `${BREATH_GLSL}
vec3 atRest(vec3 p, bool inner) { return breath == 0.0 ? p : p - breathShift(p - breathShift(p, inner), inner); }`;

// Digestion

interface Wave {
  /** Distance between two squeezes, in mm. */
  apart: number;
  /** How long and how deep a squeeze is: 1 would close the tube. */
  width: number; depth: number;
  /** In mm a second. The real ones are slower: about three a minute in the stomach. */
  speed: number;
  /** Where in the section they start and are at their strongest, from 0 to 1. */
  grows: readonly [number, number];
}
const WAVES: readonly Wave[] = GUT.map(({ id, length }) => {
  if (id === 'foodPipe') return { apart: length, width: 13, depth: 0.5, speed: 75, grows: [0, 0.06] };
  // Waves in the stomach get stronger on their way down.
  if (id === 'stomach') return { apart: 105, width: 13, depth: 0.55, speed: 20, grows: [0.3, 0.85] };
  if (id === 'colon') return { apart: 170, width: 17, depth: 0.22, speed: 11, grows: [0, 0.03] };
  // As many a minute as in the stomach, so each push there hands its food on to the next one here.
  return { apart: 130, width: 12, depth: 0.42, speed: (130 / 105) * 20, grows: [0, 0.03] };
});
/** How fast each section moves, compared with normal. */
export type GutSpeed = Partial<Record<(typeof GUT)[number]['id'], number>>;

/** Where the squeezes are. Speeds can change at any time without a jump. */
export class GutWaves {
  /** How many waves have started in each section. */
  readonly phases = GUT.map(({ id }, i) => (id === 'smallIntestine' ? 0.4 - GUT[i - 1].length / WAVES[i].apart : 0.4));
  /** 0 is a gut at rest. */
  strength = 0;

  advance(seconds: number, speeds: GutSpeed = {}) {
    GUT.forEach(({ id }, i) => { this.phases[i] += (seconds * WAVES[i].speed * (speeds[id] ?? 1)) / WAVES[i].apart; });
  }
  /** How many squeezes have passed a point `u` mm into section `i`. Goes up by one from each to the next. */
  passed(i: number, u: number) { return this.phases[i] - u / WAVES[i].apart; }
  /** How much the gut is squeezed, `along` mm from its start: 0 is open, 1 would be closed. */
  squeezeAt(along: number) {
    for (let i = 0; i < GUT.length; i++) {
      const u = along - GUT_START[i], { length } = GUT[i];
      if (u < 0 || u > length) continue;
      const { apart, width, depth, grows } = WAVES[i];
      const x = u / apart - this.phases[i] + 0.5;
      const away = ((x - Math.floor(x) - 0.5) * apart) / width;
      return this.strength * depth * Math.exp(-away * away) * smoothstep(grows[0], grows[1], u / length) * smoothstep(0, 14, u) * smoothstep(0, 14, length - u);
    }
    return 0;
  }
}
const list = (values: readonly number[]) => `float[${values.length}](${values.map(num).join(', ')})`;
const WAVE_GLSL = /* glsl */ `
uniform float phases[${GUT.length}], waves;
float squeezeAt(float along) {
  const float start[${GUT.length}] = ${list(GUT.map((_, i) => GUT_START[i]))}, size[${GUT.length}] = ${list(GUT.map(({ length }) => length))};
  const float apart[${GUT.length}] = ${list(WAVES.map((w) => w.apart))}, width[${GUT.length}] = ${list(WAVES.map((w) => w.width))}, depth[${GUT.length}] = ${list(WAVES.map((w) => w.depth))};
  const float from[${GUT.length}] = ${list(WAVES.map((w) => w.grows[0]))}, full[${GUT.length}] = ${list(WAVES.map((w) => w.grows[1]))};
  for (int i = 0; i < ${GUT.length}; i++) {
    float u = along - start[i];
    if (u < 0.0 || u > size[i]) continue;
    float away = (fract(u / apart[i] - phases[i] + 0.5) - 0.5) * apart[i] / width[i];
    return waves * depth[i] * exp(-away * away) * smoothstep(from[i], full[i], u / size[i]) * smoothstep(0.0, 14.0, u) * smoothstep(0.0, 14.0, size[i] - u);
  }
  return 0.0;
}`;

// Heartbeat

const BEAT_S = 1.05;
/** How far into a beat the heart is at `t` seconds, from 0 to 1. */
export const beatAt = (t: number) => (t / BEAT_S) % 1;
/** The upper rooms squeeze first and then the lower ones, and the push runs down the aorta. */
const BEAT_GLSL = /* glsl */ `
uniform float beat, beating;
float bump(float at, float width) { float d = (fract(beat - at + 0.5) - 0.5) / width; return exp(-d * d); }
vec3 heartShift(vec3 p) {
  float low = smoothstep(-20.0, 55.0, dot(p - vec3(-6.0, 206.0, 22.0), vec3(0.66, -0.55, 0.42)));
  return beating * (vec3(18.0, 182.0, 40.0) - p) * mix(0.06 * bump(0.12, 0.07), 0.11 * bump(0.34, 0.1), low);
}
vec3 aortaShift(vec3 p, vec3 n) { return beating * n * 1.5 * bump(0.42 + distance(p, vec3(0.0, 230.0, 30.0)) / 1100.0, 0.09); }`;

export type Bend = 'inner' | 'outer' | 'gut' | 'heart' | 'aorta';
export const bendOf = (id: PartId): Bend =>
  id === 'heart' || id === 'aorta' ? id : GUT.some(({ part }) => part === id) ? 'gut' : FIXED.has(id) ? 'outer' : 'inner';

/** GLSL for a vertex shader: `vec3 bent(vec3 p, vec3 n)`, and how squeezed it is there in `vSqueeze`. */
export const bendGlsl = (bend: Bend) => `${BREATH_GLSL}
varying float vSqueeze;
${bend === 'gut' ? `attribute vec4 way;${WAVE_GLSL}` : bend === 'heart' || bend === 'aorta' ? BEAT_GLSL : ''}
vec3 bent(vec3 p, vec3 n) {
  vec3 shift = breathShift(p, ${bend !== 'outer' && bend !== 'aorta'});
  vSqueeze = 0.0;
  ${bend === 'gut' ? 'vSqueeze = squeezeAt(way.w); shift += (way.xyz - p) * vSqueeze;' : bend === 'heart' ? 'shift += heartShift(p);' : bend === 'aorta' ? 'shift += aortaShift(p, n);' : ''}
  return p + shift;
}`;

/** The numbers behind all of this, shared by every material. */
export class Moves {
  readonly gut = new GutWaves();
  readonly uniforms = {
    breath: { value: 0 }, phases: { value: this.gut.phases }, waves: { value: 0 }, beat: { value: 0 }, beating: { value: 0 },
  };
  /** Seconds that the body has moved for. Starts late enough for a meal to be everywhere. */
  time = 60;

  advance(seconds: number, speeds?: GutSpeed) {
    this.time += clamp(seconds, 0, 0.1);
    this.gut.advance(clamp(seconds, 0, 0.1), speeds);
  }
  /** `amounts` say how strongly each move shows, from 0 to 1. */
  set(amounts: Readonly<Record<Motion, number>>) {
    const { uniforms: u, gut, time } = this;
    u.breath.value = amounts.breathing * breathAt(time);
    u.waves.value = gut.strength = amounts.digestion;
    u.beating.value = amounts.heartbeat;
    u.beat.value = beatAt(time);
  }
}
