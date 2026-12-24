import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { GUT, GUT_START, gutAt } from '../anatomy/gut';
import { bendGlsl, type GutWaves } from '../anatomy/motion';
import { clamp, lerp, grow, smoothstep, type Vec3 } from '../anatomy/shape';
import { distanceTo, type PartId } from '../anatomy/parts';
import { stomachRoom } from '../anatomy/torso';
import { toGeometry } from '../scene/geometry';
import { surfaceNets } from '../scene/surface-nets';
import { withWays } from '../scene/surfaces';
import { Dots, scatter, scatterBall, type Dot } from './dots';
import { NUTRIENT } from './food';
import type { Layer, LayerFrame } from './layer';

const [, STOMACH, DUODENUM, SMALL, COLON, END] = GUT_START;
/** Where bile comes in and changes the color. */
const PAPILLA = DUODENUM + 95;
const part = (n: number) => n - Math.floor(n);
/** Mixes a list of colors: `[place, color]`, places going up. */
const ramp = (stops: readonly (readonly [number, string])[]) => {
  const colors = stops.map(([at, color]) => ({ at, color: new Color(color) }));
  return (at: number, into: Color) => {
    const i = Math.max(1, colors.findIndex((stop) => stop.at >= at));
    const [a, b] = at >= colors[colors.length - 1].at ? [colors[colors.length - 1], colors[colors.length - 1]] : [colors[i - 1], colors[i]];
    return into.lerpColors(a.color, b.color, clamp((at - a.at) / (b.at - a.at || 1), 0, 1));
  };
};
const FRESH = new Color('#d58a45'), SOUP = '#dcb872';
const COLOR = ramp([
  [0, '#d0683c'], [STOMACH, '#d0683c'], [STOMACH + 1, SOUP], [PAPILLA - 12, SOUP], [PAPILLA + 25, '#a9a336'],
  [SMALL + 700, '#a88f3a'], [COLON, '#96692f'], [COLON + 350, '#7d5029'], [END, '#663d20'],
]);

/** One meal is swallowed every so many waves of the food pipe, in this many mouthfuls. */
const WAVES_A_MEAL = 7, MOUTHFULS = 3;
/** How full the stomach is, from 0 to 1, and how fresh what is in it. */
export function stomachAt(gut: GutWaves) {
  const waves = gut.phases[0];
  let amount = 0, fresh = 0;
  for (let k = 0; k < MOUTHFULS; k++) for (let meal = 0; meal < 4; meal++) {
    const age = part((waves - k - 1) / WAVES_A_MEAL) * WAVES_A_MEAL + meal * WAVES_A_MEAL;
    // What is swallowed arrives, and then leaves bit by bit.
    const left = smoothstep(0, 0.3, age) * Math.exp(-age / 4.5);
    amount += left;
    fresh += left * (1 - smoothstep(0, 4, age));
  }
  return { full: clamp(amount / 2.6, 0, 1), fresh: fresh / amount };
}
/** Height of what is in the stomach of someone upright, in mm. */
const levelIn = (full: number) => lerp(8, 82, full);

const STEP = 3, AROUND = 16;
/** Round at both ends: 1 in the middle, 0 at `half` away from it. */
const lump = (away: number, half: number) => Math.sqrt(Math.max(0, 1 - Math.abs(away / half) ** 3));

/** A pool with a flat top. Waves in the lower stomach push some of it up and out, above the rest. */
class Pool {
  readonly object: Mesh;
  private readonly uniforms = { breath: { value: 0 }, phases: { value: GUT.map(() => 0) }, waves: { value: 0 }, level: { value: 0 }, time: { value: 0 } };
  private readonly material = new MeshStandardMaterial({ roughness: 0.4, side: DoubleSide });

  constructor() {
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `${bendGlsl('gut')}\nvarying vec3 vAt; varying float vAlong;\n${shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bent(position, normal); vAt = transformed; vAlong = way.w;')}`;
      shader.fragmentShader = `uniform float phases[${GUT.length}], level, time; varying vec3 vAt; varying float vAlong;\n${shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', `
          float u = vAlong - ${STOMACH.toFixed(1)}, ahead = fract(u / 105.0 - phases[1]);
          float pushed = smoothstep(125.0, 160.0, u) * smoothstep(0.0, 0.1, ahead) * (1.0 - smoothstep(0.42, 0.52, ahead));
          float top = mix(level + 1.1 * sin(0.09 * vAt.x + 2.1 * time) + 0.8 * sin(0.12 * vAt.z - 1.6 * time), 80.0, pushed * pushed);
          if (vAt.y > top) discard;`)
        // Seen from inside is what is seen through the open top, so paint it as one flat surface.
        .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight = diffuse * 1.12;\n#include <opaque_fragment>')}`;
    };
    this.object = new Mesh(toGeometry(withWays('stomach', surfaceNets(stomachRoom.at, grow(stomachRoom, 5).box, 2.2))), this.material);
  }

  update({ gut, time, breath, shown, hidden }: LayerFrame, level: number, fresh: number) {
    this.object.visible = !hidden.has('stomach');
    const { uniforms: u, material } = this;
    u.breath.value = breath; u.phases.value = gut.phases; u.waves.value = gut.strength; u.level.value = level; u.time.value = time;
    material.transparent = shown < 1;
    material.opacity = shown;
    material.color.set(SOUP).lerp(FRESH, 0.8 * fresh);
  }
}

/** How wide the food is, `along` mm from the throat, compared with the open gut. The stomach is not in here. */
export function fillAt(along: number, gut: GutWaves) {
  if (along < STOMACH) {
    const waves = gut.passed(0, along);
    // The mouthful is just ahead of the squeeze that pushes it.
    const ahead = part(-waves) * STOMACH;
    return Math.floor(waves + 1) % WAVES_A_MEAL < MOUTHFULS ? 1.05 * lump(ahead - 21, 15) * Math.sqrt(clamp((STOMACH - along) / 8, 0, 1)) : 0;
  }
  if (along < COLON) {
    const i = along < SMALL ? 2 : 3;
    const between = part(gut.passed(i, along - GUT_START[i]));
    // Soup, gathered between two squeezes. Less and less of it, because the blood takes it up.
    const less = lerp(0.88, 0.5, smoothstep(PAPILLA, COLON, along));
    // The way out of the stomach is narrow.
    return less * lerp(0.72, 1, smoothstep(DUODENUM, DUODENUM + 25, along)) * lerp(0.35, 1, Math.sin(Math.PI * between) ** 0.8);
  }
  const u = along - COLON;
  const between = Math.abs(part(gut.passed(4, u) + 0.5) - 0.5);
  // Runny at first. As water leaves it holds together, and ends up in soft, smooth pieces.
  const runny = 0.84 * Math.sqrt(1 - (1 - clamp((u - STEP) / 22, 0, 1)) ** 2) * (0.93 + 0.07 * Math.cos(12.6 * between));
  const formed = 0.74 * lump(0.5 - between, 0.4);
  return lerp(runny, formed, smoothstep(190, 470, u)) * Math.sqrt(clamp((END - 3 - along) / 10, 0, 1));
}

interface Ring { along: number; at: Vec3; r: number; way: Vec3; u: Vec3; v: Vec3; section: number;
  /** Room up to the wall in each direction. Less than `r` where another organ dents the gut. */
  room: readonly number[] }
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

const DIRECTIONS = Array.from({ length: AROUND }, (_, k) => [Math.cos((2 * Math.PI * k) / AROUND), Math.sin((2 * Math.PI * k) / AROUND)] as const);
function roomAround(id: PartId, at: Vec3, r: number, u: Vec3, v: Vec3) {
  return DIRECTIONS.map(([c, s]) => {
    let room = r;
    // Two steps back from the wall are enough: the dents are shallow.
    for (let i = 0; i < 2; i++) {
      const out = distanceTo(id, at[0] + (u[0] * c + v[0] * s) * room, at[1] + (u[1] * c + v[1] * s) * room, at[2] + (u[2] * c + v[2] * s) * room);
      if (out <= 0.5) break;
      room = Math.max(0.25 * r, room - out);
    }
    return room;
  });
}

export interface MealOptions {
  /** How full the stomach is and how fresh its contents are, both from 0 to 1. */
  stomach?: (frame: LayerFrame) => { full: number; fresh: number };
  /** How wide the food is, `along` mm from the throat: 0 is none and 1 fills the open gut. Not asked for the stomach. */
  fill?: (along: number, frame: LayerFrame) => number;
}

/** Food from the throat to the end, as one soft body that changes shape and color on its way. */
class Meal implements Layer {
  readonly id = 'meal';
  readonly moving = true;
  readonly object = new Group();
  private readonly rings: Ring[] = [];
  private readonly geometry = new BufferGeometry();
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: DoubleSide });
  private readonly body: Mesh;
  private readonly pool = new Pool();
  private stomach = { full: 0, fresh: 0 };
  private readonly bits = new Dots('bits', (frame) => this.pieces(frame));

  constructor(private readonly options: MealOptions) {
    let u: Vec3 = [1, 0, 0];
    for (let along = 0; along <= END; along += STEP) {
      const [x, y, z, r] = gutAt(along), a = gutAt(Math.max(0, along - 4)), b = gutAt(Math.min(END, along + 4));
      const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      // Carried along from ring to ring, so the surface does not twist.
      const v = unit(cross(way, u));
      u = cross(v, way);
      const section = GUT.findIndex((_, i) => along <= GUT_START[i + 1]);
      this.rings.push({ along, at: [x, y, z], r, way, u, v, section, room: section === 1 ? [] : roomAround(GUT[section].part, [x, y, z], r, u, v) });
    }
    const count = this.rings.length * AROUND, index: number[] = [];
    // The stomach has its own body, and the colon starts as a closed bag.
    const isWhole = (i: number) => { const [a, b] = [this.rings[i].section, this.rings[i + 1].section]; return a !== 1 && b !== 1 && !(a === 3 && b === 4); };
    for (let i = 0; i + 1 < this.rings.length; i++) if (isWhole(i)) for (let k = 0; k < AROUND; k++) {
      const a = i * AROUND + k, b = i * AROUND + (k + 1) % AROUND;
      index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
    }
    for (const name of ['position', 'normal', 'color']) this.geometry.setAttribute(name, new BufferAttribute(new Float32Array(3 * count), 3));
    this.geometry.setIndex(index);
    this.body = new Mesh(this.geometry, this.material);
    this.body.frustumCulled = false;
    this.object.add(this.body, this.pool.object, this.bits.object);
  }

  update(frame: LayerFrame) {
    const { gut, shown, hidden } = frame;
    this.object.visible = frame.pass === 'whole' && frame.look.skin < 1;
    if (!this.object.visible) return;
    this.material.transparent = shown < 1;
    this.material.opacity = shown;
    const { rings, geometry } = this;
    const position = geometry.getAttribute('position') as BufferAttribute, normal = geometry.getAttribute('normal') as BufferAttribute, colors = geometry.getAttribute('color') as BufferAttribute;
    const { stomach = () => stomachAt(gut), fill = (along) => fillAt(along, gut) } = this.options;
    this.stomach = stomach(frame);
    this.bits.update(frame);
    const { full, fresh } = this.stomach, color = new Color();
    this.pool.update(frame, levelIn(full), fresh);
    const wide = rings.map(({ along, r, section }) => {
      if (section === 1 || hidden.has(GUT[section].part)) return 0;
      return r * Math.min(section ? 0.88 * (1 - 1.15 * gut.squeezeAt(along)) : 0.95, fill(along, frame));
    });
    rings.forEach(({ along, at, r: open, way, u, v, section, room }, i) => {
      if (section === 1) return;
      const slope = (wide[Math.min(i + 1, rings.length - 1)] - wide[Math.max(i - 1, 0)]) / (2 * STEP);
      COLOR(along, color);
      // What just left the stomach has the color it had there.
      if (section === 2) color.lerp(FRESH, 0.8 * fresh * (1 - smoothstep(0, 90, along - DUODENUM)));
      for (let k = 0; k < AROUND; k++) {
        const [c, s] = DIRECTIONS[k], n = i * AROUND + k, r = wide[i] * (room[k] / open);
        const out: Vec3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
        position.setXYZ(n, at[0] + out[0] * r, at[1] + out[1] * r, at[2] + out[2] * r);
        normal.setXYZ(n, out[0] - way[0] * slope, out[1] - way[1] * slope, out[2] - way[2] * slope);
        colors.setXYZ(n, color.r, color.g, color.b);
      }
    });
    position.needsUpdate = normal.needsUpdate = colors.needsUpdate = true;
  }

  /** Lumps that melt away in the stomach, and what the blood takes up from the small intestine. */
  private pieces({ time, hidden }: LayerFrame): readonly Dot[] {
    const dots: Dot[] = [];
    const { full, fresh } = this.stomach, level = levelIn(full);
    if (!hidden.has('stomach')) for (let n = 0; n < 46; n++) {
      const [x, y, z, r] = gutAt(STOMACH + lerp(62, 165, part(scatter(4, n) + 0.05 * Math.sin(0.9 * time + 6 * scatter(5, n)))));
      const [a, b, c] = scatterBall(n + 20);
      // They float near the top.
      const height = Math.min(y + b * r * 0.7, level + 0.6 - 3 * scatter(6, n));
      const size = lerp(1.4, 4.2, scatter(7, n)) * smoothstep(0.1, 0.6, fresh) * smoothstep(level + r * 0.5, level - r * 0.1, y);
      dots.push({ at: [x + a * r * 0.72, height, z + c * r * 0.72], size, color: ['#c8432f', '#e6b34a', '#6d9a43', '#efdfbb'][n % 4] });
    }
    if (!hidden.has('smallIntestine')) for (let n = 0; n < 150; n++) {
      const u = part(time / 3.6 + scatter(6, n));
      const [a, b, c] = unit(scatterBall(n + 400));
      const [x, y, z, r] = gutAt(lerp(PAPILLA + 30, COLON - 60, scatter(7, n) ** 1.4));
      const out = r * lerp(0.5, 1.9, u);
      dots.push({ at: [x + a * out, y + b * out, z + c * out], size: 1.35 * smoothstep(0, 0.2, u) * (1 - smoothstep(0.65, 1, u)), color: NUTRIENT });
    }
    return dots;
  }
}

/**
 * Meals on their way through the whole gut, one after the other: mouthfuls, soup in the stomach, and what
 * becomes of it. For someone upright. Give it `options` to show a meal of your own. Goes with the motion `digestion`, whose squeezes push it along.
 */
export const mealLayer = (options: MealOptions = {}): Layer => new Meal(options);
