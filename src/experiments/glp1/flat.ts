/**
 * The gut drawn flat, in the layout it has in the 3D body seen from the front, so that one can turn into the
 * other. Then a second one comes out beside it: whole and milled. The wall turns gold where L cells are awake,
 * and the food is plant cells.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3, type Camera } from 'three';
import { GUT_START, gutAt, scatter, type Layer } from '../../torso';
import { alongOf, glowAt } from './bits';
import type { Palette } from './colors';
import { ENERGY, LENGTH, DUODENUM, MEALS, lCells, type MealId, type Moment } from './sim';

const [, STOMACH, DUO, SMALL, COLON, END] = GUT_START;

/** The meter of gut that is `along` the drawn one: the other way round from `alongOf`. */
function metersAt(along: number) {
  if (along < SMALL) return DUODENUM * Math.max(0, (along - DUO) / (SMALL - DUO));
  if (along < COLON) return DUODENUM + (LENGTH - DUODENUM) * ((along - SMALL) / (COLON - SMALL));
  return LENGTH + (along - COLON) / 90;
}

/** An unseen speck in the scene that notes how the camera looks, so that the drawing lines up with the body. */
export function cameraNote() {
  const view = new PerspectiveCamera();
  const projection = new Matrix4(), inverse = new Matrix4();
  let noted = false;
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  const speck = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  speck.frustumCulled = false;
  speck.onBeforeRender = (_renderer, _scene, camera: Camera) => {
    projection.copy((camera as PerspectiveCamera).projectionMatrix);
    inverse.copy(camera.matrixWorldInverse);
    noted = true;
  };
  const layer: Layer = { id: 'note', object: speck, update() {} };
  return {
    layer,
    /** Where a point of the body is on a canvas of this size, or nothing before the first picture. */
    project(width: number, height: number) {
      if (!noted) return;
      view.projectionMatrix.copy(projection);
      view.matrixWorldInverse.copy(inverse);
      const at = new Vector3();
      return (x: number, y: number, z: number): [number, number] => {
        at.set(x, y, z).applyMatrix4(view.matrixWorldInverse).applyMatrix4(view.projectionMatrix);
        return [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height];
      };
    },
  };
}

/** `near` is how far to the front it is in the body. */
/** `ex`, `ey` point from the middle to one edge. */
interface Sample { along: number; x: number; y: number; r: number; near: number; ex: number; ey: number }
type Section = readonly Sample[];
const SECTIONS = [[DUO, SMALL], [COLON, END - 4], [SMALL, COLON], [STOMACH - 45, STOMACH], [STOMACH, DUO]] as const;

function trace(project: (x: number, y: number, z: number) => [number, number]): Section[] {
  return SECTIONS.map(([from, to]) => {
    const steps = Math.ceil((to - from) / 6);
    const middle = Array.from({ length: steps + 1 }, (_, i) => {
      const along = from + ((to - from) * i) / steps;
      const [x, y, z, r] = gutAt(along);
      const at = project(x, y, z), side = project(x + r, y, z);
      // Slimmer than in the body, so that the loops of the small intestine stay apart.
      const slim = along > DUO && along < COLON ? 0.72 : 1;
      return { along, x: at[0], y: at[1], near: z, r: slim * Math.hypot(side[0] - at[0], side[1] - at[1]) };
    });
    // Both edges lie square to the way the tube runs.
    return middle.map((sample, i) => {
      const a = middle[Math.max(0, i - 1)], b = middle[Math.min(middle.length - 1, i + 1)];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { ...sample, ex: (-(b.y - a.y) / long) * sample.r, ey: ((b.x - a.x) / long) * sample.r };
    });
  });
}

function mix(a: string, b: string, u: number) {
  const read = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [from, to] = [read(a), read(b)];
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * u)).join(' ')})`;
}

/** Fills a short piece of tube, and draws its two edges. Neighbors share their ends, so no seam shows. */
function draw(pen: CanvasRenderingContext2D, piece: Section, fill: string, edge: string, weight: number, halo: string | undefined, spread: number) {
  const side = (sign: 1 | -1) => {
    pen.beginPath();
    for (const s of piece) pen.lineTo(s.x + sign * s.ex, s.y + sign * s.ey);
  };
  pen.lineJoin = 'round';
  pen.lineCap = 'butt';
  if (halo) {
    pen.lineWidth = weight + spread;
    pen.strokeStyle = halo;
    for (const sign of [1, -1] as const) { side(sign); pen.stroke(); }
  }
  side(1);
  for (let i = piece.length - 1; i >= 0; i--) pen.lineTo(piece[i].x - piece[i].ex, piece[i].y - piece[i].ey);
  pen.closePath();
  pen.fillStyle = pen.strokeStyle = fill;
  pen.fill();
  pen.lineWidth = 0.7;
  pen.stroke();
  pen.lineCap = 'round';
  pen.lineWidth = weight;
  pen.strokeStyle = edge;
  for (const sign of [1, -1] as const) { side(sign); pen.stroke(); }
}

/** The tubes cut into short pieces, from the back of the body to the front, so that one loop passes over another. */
function pieces(sections: readonly Section[]) {
  const all: { body: Section; near: number }[] = [];
  for (const section of sections) {
    for (let i = 0; i + 1 < section.length; i += 3) {
      const body = section.slice(i, i + 4);
      all.push({ body, near: body.reduce((sum, s) => sum + s.near, 0) / body.length });
    }
  }
  return all.sort((a, b) => a.near - b.near);
}

/** One piece of chickpea: a walled cell full of starch, or, milled, a scrap of wall and loose grains. */
function plantCell(pen: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, inside: number, meal: MealId, colors: Palette) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const grains = [[-0.2, -0.17], [0.19, -0.14], [0, 0.05], [-0.18, 0.19], [0.2, 0.18]];
  if (meal === 'whole') {
    pen.beginPath();
    pen.roundRect(-size / 2, -size * 0.43, size, size * 0.86, size * 0.3);
    pen.fillStyle = colors.cell;
    pen.fill();
    pen.lineWidth = size * 0.14;
    pen.strokeStyle = colors.husk;
    pen.stroke();
  } else {
    pen.strokeStyle = colors.husk;
    pen.lineWidth = size * 0.12;
    pen.beginPath();
    pen.moveTo(-0.36 * size, 0.06 * size);
    pen.quadraticCurveTo(-0.36 * size, -0.34 * size, 0.04 * size, -0.3 * size);
    pen.stroke();
  }
  pen.fillStyle = meal === 'whole' ? colors.starch : colors.milled;
  for (const [a, b] of meal === 'whole' ? grains : grains.slice(1, 4)) {
    pen.beginPath();
    pen.arc(a * size, b * size, 0.12 * size * Math.sqrt(inside), 0, 2 * Math.PI);
    pen.fill();
  }
  pen.restore();
}

function gut(pen: CanvasRenderingContext2D, sections: Section[], meal: MealId, moment: Moment, colors: Palette, drift: number, unit: number) {
  const lit = (s: Sample) => {
    if (s.along < DUO) return 0;
    // A slow wave runs along the lit wall.
    return glowAt(moment, metersAt(s.along)) * (0.86 + 0.14 * Math.sin(3 * drift - s.along / 30));
  };
  /** The wall at rest is faintly gold where the L cells live, more so toward the end. */
  const resting = (s: Sample) => (s.along < DUO ? 0 : 0.3 * lCells(Math.min(LENGTH, metersAt(s.along))) ** 2);
  for (const { body } of pieces(sections)) {
    const middle = body[Math.floor(body.length / 2)];
    const on = lit(middle);
    draw(pen, body, colors.inside, mix(colors.wall, colors.awake, Math.max(on, resting(middle))), 2.2 * unit,
      on > 0.08 ? mix(colors.paper, colors.awake, 0.45 * on) : undefined, 6 * unit);
  }
  // Round off where the food pipe starts and the gut ends.
  for (const end of [sections[3][0], sections[1][sections[1].length - 1]]) {
    pen.beginPath();
    pen.arc(end.x, end.y, end.r, 0, 2 * Math.PI);
    pen.fillStyle = colors.inside;
    pen.fill();
  }

  const put = (along: number, across: number, down: number) => {
    const all = sections.find((s) => along >= s[0].along && along <= s[s.length - 1].along) ?? sections[0];
    const i = Math.max(1, all.findIndex((s) => s.along >= along));
    const [a, b] = [all[i - 1], all[i]], u = (along - a.along) / (b.along - a.along || 1);
    const r = a.r + (b.r - a.r) * u;
    return [a.x + (b.x - a.x) * u + across * r, a.y + (b.y - a.y) * u + down * r] as const;
  };
  const inStomach = 30 * Math.min(1, moment.stomach / ENERGY);
  for (let n = 0; n < Math.ceil(inStomach); n++) {
    const sway = Math.sin(1.7 * drift + 6 * scatter(8, n));
    const [x, y] = put(STOMACH + (DUO - STOMACH) * (0.2 + 0.68 * scatter(5, n)), 1.2 * (scatter(6, n) - 0.5) + 0.08 * sway, 1.2 * (scatter(7, n) - 0.5));
    plantCell(pen, x, y, 9 * unit * Math.min(1, inStomach - n), 6 * scatter(9, n) + 0.2 * sway, 1, meal, colors);
  }
  for (const p of moment.portions) {
    const energy = p.free + p.locked, full = p.share * 9.6 || 1;
    const inside = meal === 'whole' ? Math.min(1, p.locked / (0.8 * full)) : Math.min(1, energy / full);
    // An emptied husk stays. Milled food that is taken up is gone, apart from a little fibre.
    const size = (meal === 'whole' ? 9 : 5 + 5 * inside) * unit * Math.min(1, p.share);
    const [x, y] = put(Math.min(END - 8, alongOf(p.x)) + 5 * Math.sin(4 * drift + p.id), 0.45 * (scatter(3, p.id) - 0.5), 0.45 * (scatter(4, p.id) - 0.5));
    plantCell(pen, x, y, size, p.id + 0.6 * drift, inside, meal, colors);
  }
}

const ease = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
/** How clearly the drawing has taken over from the body, `at` from 0 (body) to 1 (two drawings). */
export const flatness = (at: number) => ease((at - 0.3) / 0.25);

export interface FlatFrame {
  at: number;
  project: (x: number, y: number, z: number) => [number, number];
  /** The part of the canvas that no controls cover. */
  top: number; bottom: number;
  momentOf: (meal: MealId) => Moment;
  colors: Palette;
  drift: number;
}

export function drawFlat(canvas: HTMLCanvasElement, { at, project, top, bottom, momentOf, colors, drift }: FlatFrame) {
  const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  const show = flatness(at);
  if (!show) return;

  const sections = trace(project);
  const all = sections.flat();
  const left = Math.min(...all.map((s) => s.x - s.r)), right = Math.max(...all.map((s) => s.x + s.r));
  const high = Math.min(...all.map((s) => s.y - s.r)), low = Math.max(...all.map((s) => s.y + s.r));
  /** Pixels for one unit of line and cell, from how big the body is on screen. */
  const unit = (right - left) / 230;
  const split = ease((at - 0.6) / 0.4);
  const names = 26, bars = 34;
  const half = Math.min(width, 620) / 2;
  const scale = Math.min((half - 8) / (right - left), (bottom - top - names - bars) / (low - high));
  const tall = (low - high) * scale;
  const y = top + names + Math.max(0, (bottom - top - names - bars - tall) / 2);

  (['whole', 'milled'] as const).forEach((meal, i) => {
    const shows = meal === 'whole' ? show : split;
    if (!shows) return;
    // Both start where the body's gut is, and move apart to their own halves.
    const centre = width / 2 + (i ? half : -half) / 2;
    const s = 1 + (scale - 1) * split;
    const dx = (centre - ((left + right) / 2) * scale) * split, dy = (y - high * scale) * split;
    const moment = momentOf(meal);
    pen.save();
    pen.globalAlpha = shows;
    pen.translate(dx, dy);
    pen.scale(s, s);
    gut(pen, sections, meal, moment, colors, drift, unit);
    pen.restore();

    pen.globalAlpha = split;
    pen.fillStyle = colors.ink;
    pen.textAlign = 'center';
    pen.font = '600 15px system-ui, sans-serif';
    pen.fillText(MEALS[meal].name, centre, y - 10);
    // How full it feels: what the stomach still holds, and what GLP-1 adds.
    const stomach = moment.stomach / ENERGY, glp1 = 0.7 * moment.glp1, long = half - 36, x = centre - long / 2;
    pen.font = '11px system-ui, sans-serif';
    pen.fillText('feeling full', centre, y + tall + 28);
    pen.globalAlpha = 0.15 * split;
    pen.fillRect(x, y + tall + 8, long, 8);
    pen.globalAlpha = split;
    const filled = (long * moment.fullness) / (stomach + glp1 || 1);
    pen.fillStyle = colors.husk;
    pen.fillRect(x, y + tall + 8, filled * stomach, 8);
    pen.fillStyle = colors.awake;
    pen.fillRect(x + filled * stomach, y + tall + 8, filled * glp1, 8);
  });
  pen.globalAlpha = 1;
}
