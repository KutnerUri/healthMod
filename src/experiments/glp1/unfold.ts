/**
 * The gut leaves the body: it is pulled into a straight line at its real proportions, a long stretch is cut
 * out, and a second line comes out beside it, so that the two meals can be watched next to each other.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, Sprite, SpriteMaterial } from 'three';
import { GUT_START, gutAt, scatter, type Dot, type Layer, type LayerFrame, type Vec3 } from '../../torso';
import { alongOf, awake } from './bits';
import type { Palette } from './colors';
import { CUT, STOMACH_M, SMALL_M, TOTAL_M, downTo } from './schematic';
import { ENERGY, LENGTH, lCells, type MealId, type Moment } from './sim';
import { densityAt } from './strips';

const [, STOMACH, DUO, , , END] = GUT_START;
const COLON_AT = STOMACH_M + SMALL_M;
/** Where on the drawn gut the real meter `m` is. */
function drawnAt(m: number) {
  if (m < STOMACH_M) return STOMACH + (DUO - STOMACH) * (m / STOMACH_M);
  if (m < COLON_AT) return alongOf(m - STOMACH_M);
  const colon = alongOf(LENGTH);
  return colon + (END - 4 - colon) * ((m - COLON_AT) / (TOTAL_M - COLON_AT));
}

export interface Unfold {
  /** From 0, coiled in the body, to 1, two straight lines. */
  at: number;
}
const ease = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
const stages = (at: number) => ({ pull: ease(at / 0.45), cut: ease((at - 0.5) / 0.27), split: ease((at - 0.76) / 0.24) });

/** The straight lines, in mm: how tall, where their top is, and how far apart. */
const HEIGHT = 345, TOP = 140, FRONT = 40, APART = 52;
const SIDE: Record<MealId, number> = { whole: -1, milled: 1 };

/** The middle and radius of the line at meter `m`. */
function place(m: number, meal: MealId, at: number): [Vec3, number] {
  const { pull, cut, split } = stages(at);
  const [x, y, z, r] = gutAt(drawnAt(m));
  const scale = HEIGHT / downTo(TOTAL_M, cut);
  const to: Vec3 = [SIDE[meal] * APART * split, TOP - downTo(m, cut) * scale, FRONT];
  // The stomach and the large intestine stay wider than the small one.
  const wide = m < STOMACH_M ? 12 + 18 * Math.sin((Math.PI * m) / STOMACH_M) ** 0.7 : m < COLON_AT ? 12 : 17;
  return [[x + (to[0] - x) * pull, y + (to[1] - y) * pull, z + (to[2] - z) * pull], r + (wide - r) * pull];
}

const RINGS = 280, AROUND = 14;
const meters = Array.from({ length: RINGS }, (_, i) => (i / (RINGS - 1)) * TOTAL_M);

function tube(material: MeshStandardMaterial) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(3 * RINGS * AROUND), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(3 * RINGS * AROUND), 3));
  const index: number[] = [];
  for (let i = 0; i + 1 < RINGS; i++) for (let k = 0; k < AROUND; k++) {
    const a = i * AROUND + k, b = i * AROUND + ((k + 1) % AROUND);
    index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
  }
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function shape(mesh: Mesh, centers: readonly Vec3[], radius: (i: number) => number) {
  const position = mesh.geometry.getAttribute('position') as BufferAttribute, normal = mesh.geometry.getAttribute('normal') as BufferAttribute;
  let u: Vec3 = [1, 0, 0];
  centers.forEach((c, i) => {
    const a = centers[Math.max(0, i - 1)], b = centers[Math.min(RINGS - 1, i + 1)];
    let way: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(...way) || 1;
    way = [way[0] / long, way[1] / long, way[2] / long];
    // Carried along from ring to ring, so the tube does not twist.
    const along = u[0] * way[0] + u[1] * way[1] + u[2] * way[2];
    u = [u[0] - way[0] * along, u[1] - way[1] * along, u[2] - way[2] * along];
    const n = Math.hypot(...u) || 1;
    u = [u[0] / n, u[1] / n, u[2] / n];
    const v: Vec3 = [way[1] * u[2] - way[2] * u[1], way[2] * u[0] - way[0] * u[2], way[0] * u[1] - way[1] * u[0]];
    const r = radius(i);
    for (let k = 0; k < AROUND; k++) {
      const turn = (2 * Math.PI * k) / AROUND, cos = Math.cos(turn), sin = Math.sin(turn);
      const out: Vec3 = [u[0] * cos + v[0] * sin, u[1] * cos + v[1] * sin, u[2] * cos + v[2] * sin];
      position.setXYZ(i * AROUND + k, c[0] + out[0] * r, c[1] + out[1] * r, c[2] + out[2] * r);
      normal.setXYZ(i * AROUND + k, ...out);
    }
  });
  position.needsUpdate = normal.needsUpdate = true;
}

/** Words that stand in the scene, `height` mm tall. */
function words(text: string, color: string, height: number) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  const font = '600 96px system-ui, sans-serif';
  pen.font = font;
  canvas.width = Math.ceil(pen.measureText(text).width) + 16;
  canvas.height = 128;
  pen.font = font;
  pen.fillStyle = color;
  pen.textBaseline = 'middle';
  pen.fillText(text, 8, 64);
  const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false }));
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/** The food that fills the line at meter `m`, from 0 to 1. */
function foodAt(moment: Moment, m: number) {
  if (m < STOMACH_M) return 0.95 * Math.sqrt(moment.stomach / ENERGY);
  if (m < COLON_AT) return 0.88 * Math.sqrt(Math.min(1, densityAt(moment, m - STOMACH_M) / 110));
  const left = moment.portions.filter((p) => p.x > LENGTH).reduce((all, p) => all + p.share * p.fibre, 0);
  return m < COLON_AT + 0.7 ? 0.8 * Math.min(1, left / 20) : 0;
}

export function unfoldLayer(state: Unfold, momentOf: (meal: MealId) => Moment, colors: Palette): Layer {
  const object = new Group();
  const lines = (['whole', 'milled'] as const).map((meal) => {
    const wall = tube(new MeshStandardMaterial({ color: colors.wall, roughness: 0.6, transparent: true, opacity: 0.28, depthWrite: false }));
    const food = tube(new MeshStandardMaterial({ color: meal === 'whole' ? colors.whole : colors.milled, roughness: meal === 'whole' ? 0.75 : 0.35 }));
    const name = words(meal === 'whole' ? 'Whole' : 'Milled', colors.ink, 20);
    object.add(wall, food, name);
    return { meal, wall, food, name };
  });
  const signs = ([
    ['stomach', STOMACH_M / 2], ['upper gut', STOMACH_M + 0.6], ['lower gut', STOMACH_M + 4.4], ['large intestine', COLON_AT + 0.6], ['2 m not shown', (CUT[0] + CUT[1]) / 2],
  ] as const).map(([text, m]) => {
    const sign = words(text, colors.ink, 13);
    object.add(sign);
    return { sign, m };
  });

  // The usual mark for a line that is cut short, at both ends of the gap.
  const breaks = lines.flatMap(({ meal }) => CUT.map((m) => {
    const mark = words('≈', colors.ink, 30);
    object.add(mark);
    return { mark, meal, m };
  }));

  return {
    id: 'unfold', object, moving: true,
    update({ pass }: LayerFrame) {
      object.visible = pass === 'whole';
      if (!object.visible) return;
      const { at } = state, { cut, split } = stages(at);
      const isCut = (m: number) => m > CUT[0] && m < CUT[1];
      for (const { meal, wall, food, name } of lines) {
        // Until the second line comes out, it hides inside the first.
        const shows = meal === 'whole' || split > 0;
        wall.visible = food.visible = shows;
        name.visible = split > 0.4;
        if (!shows) continue;
        const moment = momentOf(meal);
        const centers: Vec3[] = [], radii: number[] = [];
        for (const m of meters) {
          const [c, r] = place(m, meal, at);
          centers.push(c);
          radii.push(isCut(m) ? r * (1 - cut) : r);
        }
        shape(wall, centers, (i) => radii[i]);
        shape(food, centers, (i) => radii[i] * foodAt(moment, meters[i]));
        const [top] = place(0, meal, at);
        name.position.set(top[0], top[1] + 16, top[2]);
      }
      for (const { mark, meal, m } of breaks) {
        const [c, r] = place(m, meal, at);
        mark.position.set(c[0], c[1], c[2] + r + 4);
        mark.material.opacity = cut;
        mark.visible = cut > 0 && (meal === 'whole' || split > 0);
      }
      // The names of the parts stand between the two lines.
      for (const { sign, m } of signs) {
        const [c] = place(m, 'whole', at);
        sign.position.set(0, c[1], FRONT + 20);
        sign.material.opacity = 0.85 * split * (m === (CUT[0] + CUT[1]) / 2 ? cut : 1);
        sign.visible = split > 0;
      }
    },
  };
}

/** L cells along the lines, by meters of small intestine. */
const CELLS = Array.from({ length: 170 }, (_, n) => ({ n, x: LENGTH * scatter(31, n) ** 0.55 }));

export function unfoldCells(state: Unfold, momentOf: (meal: MealId) => Moment, colors: Palette, drift: number): Dot[] {
  const { pull, cut, split } = stages(state.at);
  const dots: Dot[] = [];
  for (const meal of split > 0 ? (['whole', 'milled'] as const) : (['whole'] as const)) {
    const moment = momentOf(meal);
    for (const { n, x } of CELLS) {
      const m = STOMACH_M + x;
      const gone = m > CUT[0] && m < CUT[1] ? 1 - cut : 1;
      const [[cx, cy, cz], r] = place(m, meal, state.at);
      const lit = awake(moment, x) * (0.45 + 0.55 * lCells(x));
      const turn = 2 * Math.PI * scatter(32, n);
      // In the wall, all around.
      dots.push({
        at: [cx + Math.cos(turn) * r, cy, cz + Math.sin(turn) * r],
        size: gone * pull * (1.3 + 2.6 * lit * (1 + 0.15 * Math.sin(4 * drift + n))),
        color: lit > 0.08 ? colors.awake : colors.rest,
      });
    }
  }
  return dots;
}
