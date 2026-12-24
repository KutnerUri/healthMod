/**
 * The gut drawn flat, in the layout it has in the 3D body seen from the front, so that one can turn into the
 * other. Then a second one comes out beside it: whole and milled. The wall turns gold where L cells are awake,
 * and the food is plant cells.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3, type Camera } from 'three';
import { GUT_START, gutAt, scatter, type Layer } from '../../torso';
import { COLON_PACE, alongOf, awake, glowAt, wallBroken, wander } from './bits';
import type { Palette } from './colors';
import { fermenting, later, stooling } from './later';
import { ENERGY, LENGTH, DUODENUM, MEALS, lCells, type MealId, type Moment } from './sim';

const [, STOMACH, DUO, SMALL, COLON, END] = GUT_START;

/** The meter of gut that is `along` the drawn one: the other way round from `alongOf`. */
function metersAt(along: number) {
  if (along < SMALL) return DUODENUM * Math.max(0, (along - DUO) / (SMALL - DUO));
  if (along < COLON) return DUODENUM + (LENGTH - DUODENUM) * ((along - SMALL) / (COLON - SMALL));
  return LENGTH + (along - COLON) / COLON_PACE;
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
interface Sample { along: number; x: number; y: number; r: number }
type Section = readonly Sample[];
/** Where the large intestine turns back and down into the pelvis, behind the small one. */
const SIGMOID = 2890;
/**
 * In the order they are drawn, from back to front as in the body. The front of the large intestine comes last, and
 * is seen through until food reaches it, so that it does not hide the small one while that is where things happen.
 */
const SECTIONS = [[SIGMOID, END - 4], [DUO, SMALL], [SMALL, COLON], [STOMACH - 45, DUO], [COLON, SIGMOID]] as const;
const FRONT = SECTIONS.length - 1;
const STOMACH_SECTION = 3;

function trace(project: (x: number, y: number, z: number) => [number, number]): Section[] {
  return SECTIONS.map(([from, to]) => {
    const steps = Math.ceil((to - from) / 4);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const along = from + ((to - from) * i) / steps;
      const [x, y, z, r] = gutAt(along);
      const at = project(x, y, z), side = project(x + r, y, z);
      // Slimmer than in the body, so that the loops of the small intestine stay apart.
      const slim = along > DUO && along < COLON ? 0.72 : 1;
      return { along, x: at[0], y: at[1], r: slim * Math.hypot(side[0] - at[0], side[1] - at[1]) };
    });
  });
}

function mix(a: string, b: string, u: number) {
  const read = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [from, to] = [read(a), read(b)];
  return `#${from.map((v, i) => Math.round(v + (to[i] - v) * u).toString(16).padStart(2, '0')).join('')}`;
}

function stroke(pen: CanvasRenderingContext2D, piece: Section, width: number, color: string, cap: CanvasLineCap) {
  pen.beginPath();
  for (const s of piece) pen.lineTo(s.x, s.y);
  pen.lineCap = cap;
  pen.lineJoin = 'round';
  pen.lineWidth = width;
  pen.strokeStyle = color;
  pen.stroke();
}

/** Five starch grains, in the order they are lost from last to first. */
const GRAINS = [[0, 0.02], [-0.21, -0.16], [0.2, 0.17], [0.2, -0.15], [-0.2, 0.18]];

/**
 * One piece of chickpea: a walled cell full of starch, or, milled, a scrap of wall and loose grains. `inside` is
 * how much starch is left, and `broken` how far microbes have taken the wall apart, both from 0 to 1.
 */
/** A crumb of white bread: soft, with no walls, and gone as it is taken up. */
function crumb(pen: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, inside: number, colors: Palette) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.fillStyle = colors.bread;
  // Never quite nothing: a fleck of what is not taken up travels on.
  const r = size * 0.5 * Math.sqrt(Math.max(inside, 0.13));
  for (const [a, b, c] of [[0, 0, 0.8], [0.55, 0.15, 0.55], [-0.45, 0.35, 0.5], [-0.15, -0.55, 0.45]]) {
    pen.beginPath();
    pen.arc(a * r, b * r, c * r, 0, 2 * Math.PI);
    pen.fill();
  }
  pen.restore();
}

function plantCell(pen: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, inside: number, broken: number, meal: MealId, colors: Palette) {
  const whole = meal === 'whole';
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const alpha = pen.globalAlpha;
  pen.strokeStyle = colors.husk;
  pen.lineCap = 'round';
  pen.lineWidth = size * 0.14;
  if (whole && !broken) {
    pen.beginPath();
    pen.roundRect(-size / 2, -size * 0.45, size, size * 0.9, size * 0.3);
    pen.fillStyle = colors.cell;
    pen.fill();
    pen.stroke();
  } else {
    // The wall's four corners, coming apart. A mill left only one of them.
    pen.globalAlpha = alpha * (1 - 0.55 * broken);
    for (let k = 0; k < (whole ? 4 : 1); k++) {
      const a = (Math.PI / 2) * k + Math.PI / 4, apart = 0.6 * broken * size;
      pen.save();
      pen.translate(Math.cos(a) * apart, Math.sin(a) * apart);
      pen.rotate(broken * (k % 2 ? 0.9 : -0.7));
      pen.beginPath();
      pen.arc(0, 0, size * 0.48, (whole ? a : Math.PI * 1.25) - 0.55, (whole ? a : Math.PI * 1.25) + 0.55);
      pen.stroke();
      pen.restore();
    }
    pen.globalAlpha = alpha;
  }
  // The grains go one by one.
  pen.fillStyle = whole ? colors.starch : colors.milled;
  const left = inside * (whole ? GRAINS.length : 3);
  GRAINS.slice(0, whole ? 5 : 3).forEach(([a, b], n) => {
    const here = Math.min(1, Math.max(0, left - n));
    if (!here) return;
    pen.beginPath();
    pen.arc(a * size, b * size, 0.12 * size * Math.sqrt(here), 0, 2 * Math.PI);
    pen.fill();
  });
  pen.restore();
}

/**
 * Microbes at work on what is left of a piece in the large intestine: a few rod-shaped bacteria against it, and
 * bubbles of gas rising off. `much` is from 1 to 3, and `shown` eases it in.
 */
function ferment(pen: CanvasRenderingContext2D, x: number, y: number, unit: number, id: number, much: number, shown: number, colors: Palette, drift: number) {
  const alpha = pen.globalAlpha;
  pen.strokeStyle = colors.microbe;
  pen.lineCap = 'round';
  for (let i = 0; i < much; i++) {
    const n = id * 5 + i;
    const around = 6.3 * scatter(19, n) + 0.8 * wander(19, n, 0.5 * drift), far = (7 + 3 * scatter(20, n)) * unit;
    const bx = x + far * Math.cos(around), by = y + far * Math.sin(around), turn = around + 1.6 + wander(20, n, 0.8 * drift);
    pen.globalAlpha = alpha * shown;
    pen.lineWidth = 2.6 * unit;
    pen.beginPath();
    pen.moveTo(bx - 1.8 * unit * Math.cos(turn), by - 1.8 * unit * Math.sin(turn));
    pen.lineTo(bx + 1.8 * unit * Math.cos(turn), by + 1.8 * unit * Math.sin(turn));
    pen.stroke();
    // Each bubble swells as it rises, fades, and another follows.
    const u = (0.35 * drift + scatter(21, n)) % 1;
    pen.globalAlpha = alpha * shown * (1 - u) * 0.9;
    pen.lineWidth = 0.9 * unit;
    pen.beginPath();
    pen.arc(bx + 2 * unit * wander(21, n, 1.5 * drift), by - 16 * unit * u, (1.2 + 2 * u) * unit, 0, 2 * Math.PI);
    pen.stroke();
  }
  pen.globalAlpha = alpha;
}

/** A canvas aside, for drawing what is then laid over the rest all at once, partly seen through. */
let aside: HTMLCanvasElement | undefined;

/** `after` runs from 0 to 1 over the day or two that follow, as what is left turns to stool. */
function gut(screen: CanvasRenderingContext2D, sections: Section[], meal: MealId, moment: Moment, after: number, colors: Palette, drift: number, unit: number, bread = false) {
  let pen = screen;
  const stool = stooling(after, meal), days = fermenting(after);
  moment = later(moment, days);
  /** How lively the fermenting is: it builds, and dies down toward the end. */
  const lively = ease(4 * days) * (1 - 0.5 * ease((days - 0.6) / 0.4)) * (1 - stool);
  const inColon = moment.portions.filter((p) => p.x > LENGTH);
  const lit = (s: Sample) => {
    if (s.along < DUO) return 0;
    // Steepened, so that the few L cells high up show far less than the many low down. A slow wave runs along.
    const x = metersAt(s.along);
    // The few high up still answer early, so they never stay dark while food is there.
    const answer = Math.max(glowAt(moment, x) ** 1.5, (bread ? 0.6 : 0.4) * awake(moment, x));
    // What microbes make of fibre also calls on L cells, for hours, the more the more they have to work on.
    const near = s.along < COLON ? 0 : Math.min(1, inColon.reduce((sum, p) => sum + Math.exp(-(((p.x - x) / 0.4) ** 2)), 0) / 6);
    const fed = near * lively * (bread ? 0.1 : meal === 'whole' ? 0.75 : 0.3);
    return (1 - stool) * Math.max(answer, fed) * (0.88 + 0.12 * Math.sin(3 * drift - s.along / 30));
  };

  /** The food, each piece with where along the gut it is, so that what passes over that stretch hides it. */
  const food: { along: number; show(x: number, y: number, r: number): void }[] = [];
  const inStomach = 18 * Math.min(1, moment.stomach / ENERGY);
  for (let n = 0; n < Math.ceil(inStomach); n++) {
    food.push({
      along: STOMACH + (DUO - STOMACH) * (0.2 + 0.68 * scatter(5, n)),
      show: (x, y, r) => bread ? crumb(pen, x + 1.2 * (scatter(6, n) - 0.5) * r, y + 1.2 * (scatter(7, n) - 0.5) * r, 15 * unit * Math.min(1, inStomach - n), 6 * scatter(9, n), 1, colors) : plantCell(pen, x + (1.2 * (scatter(6, n) - 0.5) + 0.12 * wander(11, n, 0.7 * drift)) * r,
        y + (1.2 * (scatter(7, n) - 0.5) + 0.12 * wander(12, n, 0.7 * drift)) * r,
        13 * unit * Math.min(1, inStomach - n), 6 * scatter(9, n) + 0.4 * wander(13, n, 0.4 * drift), 1, 0, meal, colors),
    });
  }
  const last = moment.portions.reduce((most, p) => Math.max(most, p.id), 1);
  // Every other portion, one cell each.
  for (const p of moment.portions) {
    if (p.id % 2) continue;
    const energy = p.free + p.locked, full = p.share * 9.6 || 1;
    const inside = meal === 'whole' ? Math.min(1, p.locked / (0.8 * full)) : Math.min(1, energy / full);
    const broken = wallBroken(p);
    const size = (meal === 'whole' ? 14 : 11) * unit * Math.min(1, p.share);
    food.push({
      // In the end it all moves on toward the way out, what got furthest first.
      along: mix2(Math.min(END - 8, alongOf(p.x)), END - 30 - 300 * (p.id / last), ease(1.5 * stool)),
      show: (x, y, r) => {
        const there = 1 - ease((stool - 0.4) / 0.4);
        if (!there) return;
        const solid = pen.globalAlpha;
        pen.globalAlpha = solid * there;
        const cx = x + (0.45 * (scatter(3, p.id) - 0.5) + 0.2 * wander(11, p.id, 0.7 * drift)) * r;
        const cy = y + (0.45 * (scatter(4, p.id) - 0.5) + 0.2 * wander(12, p.id, 0.7 * drift)) * r;
        if (bread) crumb(pen, cx, cy, 16 * unit * Math.min(1, p.share), p.id, inside, colors);
        else plantCell(pen, cx, cy, size, p.id + 0.6 * wander(13, p.id, 0.4 * drift), inside, broken, meal, colors);
        // Fibre alone feeds a few. The starch that a whole cell still carries feeds more.
        // Every other one of those drawn has company, so that the cells stay in view.
        // As the hours go by the bacteria multiply, around more of the cells.
        const company = p.id % 4 === 0 ? 1 : p.id % 8 === 2 ? ease(3 * days) : 0;
        const many = 1 + Math.round(Math.min(1, (8 * energy) / full) + (meal === 'whole' ? 1 : 0) * lively);
        if (!bread && p.x > LENGTH && company) ferment(pen, cx, cy, unit, p.id, many, company * Math.min(1, (p.x - LENGTH) / 0.4), colors, drift);
        pen.globalAlpha = solid;
      },
    });
  }

  // Water is drawn out, and what is left is pressed together: fibre, and very many bacteria.
  const formed = ease((stool - 0.3) / 0.6);
  const length = (meal === 'whole' ? 330 : 260) * formed;
  for (let n = 0; n * 13 < length; n++) {
    const along = END - 24 - n * 13;
    food.push({
      along,
      show: (x, y, r) => {
        pen.fillStyle = colors.stool;
        pen.beginPath();
        pen.arc(x, y, r * (0.45 + 0.2 * scatter(22, n)) * Math.min(1, (length - n * 13) / 30), 0, 2 * Math.PI);
        pen.fill();
        if (n % 3) return;
        const turn = 6 * scatter(23, n);
        pen.strokeStyle = colors.microbe;
        pen.lineCap = 'round';
        pen.lineWidth = 2 * unit;
        pen.beginPath();
        pen.moveTo(x - 1.5 * unit * Math.cos(turn), y - 1.5 * unit * Math.sin(turn));
        pen.lineTo(x + 1.5 * unit * Math.cos(turn), y + 1.5 * unit * Math.sin(turn));
        pen.stroke();
      },
    });
  }

  /** How much of the meal has reached the large intestine, which brings it forward. */
  const arrived = Math.max(ease(3 * after), Math.min(1, (2.5 * moment.portions.filter((p) => p.x > LENGTH).length) / (moment.portions.length || 1)));

  sections.forEach((section, which) => {
    if (which === FRONT) {
      aside ??= document.createElement('canvas');
      if (aside.width !== screen.canvas.width || aside.height !== screen.canvas.height) {
        aside.width = screen.canvas.width;
        aside.height = screen.canvas.height;
      }
      pen = aside.getContext('2d')!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, aside.width, aside.height);
      pen.setTransform(screen.getTransform());
    }
    const [from, to] = SECTIONS[which];
    const quiet = from === SIGMOID;
    const here = food.filter((f) => f.along >= from && f.along < to).sort((a, b) => a.along - b.along);
    let next = 0;
    /** Shows the food up to this far along. */
    const feed = (upTo: number) => {
      for (; next < here.length && here[next].along <= upTo; next++) {
        const { along, show } = here[next];
        // Between two drawn points, so that it glides and does not hop from one to the next.
        const i = Math.min(section.length - 1, Math.max(1, section.findIndex((s) => s.along >= along)));
        const a = section[i - 1], b = section[i], u = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along || 1)));
        show(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.r + (b.r - a.r) * u);
      }
    };
    /** Only the small intestine passes over itself. The rest gets all its edges first, so that they stay smooth. */
    const loops = from >= DUO && from < COLON;
    const edges: (() => void)[] = [], fills: (() => void)[] = [];
    // Short pieces one after the other, so that a later loop passes over an earlier one.
    for (let i = 0; i + 1 < section.length; i += 2) {
      const piece = section.slice(i, i + 3);
      const middle = piece[1] ?? piece[0];
      const on = lit(middle);
      /** The wall at rest is faintly gold where the L cells live, more so toward the end. */
      const resting = middle.along < DUO ? 0 : 0.2 * lCells(Math.min(LENGTH, metersAt(middle.along))) ** 2;
      const rest = quiet ? mix(colors.paper, colors.wall, 0.6) : colors.wall;
      const edge = (1.8 + 3.4 * on) * unit;
      const inner = Math.max(1, 2 * middle.r - 2 * unit);
      const outline = () => stroke(pen, section.slice(Math.max(0, i - 1), i + 3), inner + 2 * edge, mix(rest, colors.awake, Math.max(on, resting)), loops ? 'butt' : 'round');
      const fill = () => stroke(pen, section.slice(Math.max(0, i - (loops ? 3 : 1)), i + 3), inner, mix(colors.inside, colors.awake, 0.24 * on), 'round');
      if (!loops) {
        edges.push(outline);
        fills.push(fill);
        continue;
      }
      outline();
      fill();
      // Food waits until the pieces next to it are down, so that they do not cut into it.
      if (i >= 8) feed(section[i - 8].along);
    }
    for (const draw of [...edges, ...fills]) draw();
    feed(to);
  });

  screen.save();
  screen.setTransform(1, 0, 0, 1, 0, 0);
  screen.globalAlpha *= 0.3 + 0.65 * arrived;
  screen.drawImage(aside!, 0, 0);
  screen.restore();
}

const mix2 = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
/** How clearly the drawing has taken over from the body, `at` from 0 (body) to 1 (two drawings). */
export const flatness = (at: number) => ease((at - 0.3) / 0.25);

export interface FlatFrame {
  at: number;
  project: (x: number, y: number, z: number) => [number, number];
  /** The part of the canvas that no controls cover. */
  top: number; bottom: number;
  momentOf: (meal: MealId) => Moment;
  /** From 0 to 1 over the day or two after the hours that are followed. */
  after: (meal: MealId) => number;
  /** Titles to draw in place of the meals' names, without the bars. */
  titles?: Record<MealId, string>;
  /**
   * From 0, the whole meal alone and large, to 1, both side by side with the whole one faint, carrying on in the
   * background.
   */
  join?: number;
  /** Draws a large GLP-1 bar under each gut, for the film. */
  meter?: boolean;
  /** The most GLP-1 either meal reaches, which fills a bar. */
  peak: number;
  colors: Palette;
  drift: number;
  /** Draws this meal alone, without its name or bar. */
  only?: MealId;
  /** Draws it as white bread. */
  bread?: boolean;
  /** How far the stomach's squeezing has come, in radians. */
  squeeze?: number;
}

export function drawFlat(canvas: HTMLCanvasElement, { at, project, top, bottom, momentOf, after, peak, colors, drift, only, bread, squeeze, titles, join, meter }: FlatFrame) {
  const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  const show = flatness(at);
  if (!show) return;

  const sections = trace(project);
  if (squeeze !== undefined) {
    sections[STOMACH_SECTION] = sections[STOMACH_SECTION].map((s) => (s.along > STOMACH ? { ...s, r: s.r * (1 + 0.09 * Math.sin(squeeze - s.along / 35)) } : s));
  }
  const all = sections.flat();
  const left = Math.min(...all.map((s) => s.x - s.r)), right = Math.max(...all.map((s) => s.x + s.r));
  const high = Math.min(...all.map((s) => s.y - s.r)), low = Math.max(...all.map((s) => s.y + s.r));
  /** Pixels for one unit of line and cell, from how big the body is on screen. */
  const unit = (right - left) / 230;
  const split = ease((at - 0.6) / 0.4);
  const names = only ? 0 : 26 * (join ?? 1), bars = meter ? 56 : only || titles ? 0 : 34;
  const half = only ? width : mix2(width, Math.min(width, 620) / 2, join ?? 1);
  const scale = Math.min((half - 8) / (right - left), (bottom - top - names - bars) / (low - high));
  const tall = (low - high) * scale;
  const y = top + names + Math.max(0, (bottom - top - names - bars - tall) / 2);

  (only ? [only] : (['whole', 'milled'] as const)).forEach((meal, i) => {
    const shows = join === undefined ? (i ? split : show) : i ? join : 1 - 0.6 * join;
    if (!shows) return;
    // Both start where the body's gut is, and move apart to their own halves.
    const apart = Math.min(width, 620) / 4;
    const centre = only ? width / 2 : join === undefined ? width / 2 + (i ? half : -half) / 2 : i ? width / 2 + apart * (3 - 2 * join) : width / 2 - apart * join;
    const s = 1 + (scale - 1) * split;
    const dx = (centre - ((left + right) / 2) * scale) * split, dy = (y - high * scale) * split;
    const moment = momentOf(meal);
    pen.save();
    pen.globalAlpha = shows;
    pen.translate(dx, dy);
    pen.scale(s, s);
    gut(pen, sections, meal, moment, after(meal), colors, drift, unit, bread && (meal === 'milled' || !!only));
    pen.restore();
    if (only && !meter) return;

    pen.globalAlpha = only ? show : split;
    pen.fillStyle = colors.ink;
    pen.textAlign = 'center';
    pen.font = '600 15px system-ui, sans-serif';
    pen.globalAlpha = split * (join ?? 1);
    if (!only) pen.fillText(titles?.[meal] ?? MEALS[meal].name, centre, y - 10);
    if (titles && !meter) return;
    // How much GLP-1 is about, against the most that either meal reaches.
    const long = Math.min(half - 36, 300), x = centre - long / 2, thick = meter ? 16 : 8, full = pen.globalAlpha;
    const stage = after(meal);
    const level = Math.min(1, ((1 - stooling(stage, meal)) * later(moment, fermenting(stage)).glp1) / peak);
    pen.font = meter ? '600 20px system-ui, sans-serif' : '11px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.fillStyle = colors.ink;
    pen.fillText('GLP-1', centre, y + tall + thick + (meter ? 32 : 20));
    pen.globalAlpha = 0.15 * full;
    pen.fillRect(x, y + tall + 8, long, thick);
    pen.globalAlpha = full;
    pen.fillStyle = colors.awake;
    pen.fillRect(x, y + tall + 8, long * level, thick);
  });
  pen.globalAlpha = 1;
}
