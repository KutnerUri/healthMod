/**
 * The anatomy as geometry, in mm. Axes: x to the person's left (0 is the midline), y up (0 is the
 * floor of the nose), z forward (0 is the front edge of the bony nose). Paired parts that are drawn
 * symmetrical take |x|.
 *
 * scene/cut-shader.ts repeats these formulas for the graphics card. Change both together; the numbers
 * exported here are shared.
 */
import {
  capsule, clamp, ellipsoid, lerp, polygon, roundBox, smax, smin, smoothstep, table, tube,
  type Field, type Vec2, type Vec3,
} from './sdf';

export const SEPTUM_HALF = 1.3;
export const NECK_CUT = -85;

// ── Nasal cavity ──────────────────────────────────────────────────────────────────────────────────

/** Outline of the cavity seen from the side, as [z, y]. */
export const CAVITY_OUTLINE: readonly Vec2[] = [
  [25, 6], [23, 14], [14, 29], [5, 40], [-6, 46], [-20, 48], [-40, 47], [-47, 43], [-50, 34], [-50, 26],
  [-56, 24], [-56, 0], [-30, -0.5], [0, 0], [9, 1], [15, 0],
];
/** Distance from the midline to the outer wall, by height: wide at the floor, a slit at the roof. */
export const WALL_BY_HEIGHT: readonly Vec2[] = [
  [-2, 11.5], [4, 12.6], [12, 12.6], [19, 10.6], [24, 9.6], [29, 8.4], [32, 6.6], [40, 5.8], [46, 3.6], [48, 3],
];
/** The front is narrower: the nasal valve (z = 8) is the tightest point, the vestibule opens again. */
export const WALL_CAP_BY_DEPTH: readonly Vec2[] = [[-5, 16], [2, 9.5], [8, 5.8], [15, 8.5], [24, 8]];

export const NOSTRIL = { from: [7.2, -9, 20.5], to: [6.4, 8, 17.5], radius: 4.3 } as const;

export const nostril: Field = (x, y, z) => capsule(Math.abs(x), y, (z - 20) * 0.8 + 20, NOSTRIL.from, NOSTRIL.to, NOSTRIL.radius);

/** The cavity with the turbinates not yet taken out. */
const cavityHull: Field = (x, y, z) => {
  const ax = Math.abs(x);
  // Up inside the bridge there is less room than down by the nostril.
  const bridge = lerp(20, 4.5, smoothstep(5, 13, z) * smoothstep(12, 20, y));
  const wall = Math.min(table(y, WALL_BY_HEIGHT), table(z, WALL_CAP_BY_DEPTH), bridge);
  const passage = smax(polygon(z, y, CAVITY_OUTLINE), ax - wall, 3);
  return smax(smin(passage, nostril(ax, y, z), 3), SEPTUM_HALF - ax, 0.8);
};

// ── Turbinates ────────────────────────────────────────────────────────────────────────────────────

export interface Turbinate {
  /** Cross-section seen from the front as [x, y]: from the wall, inward, down, and curling back out. */
  scroll: readonly Vec2[];
  thickness: number;
  front: number;
  back: number;
  /** How far the back end sits below the front, in mm. */
  drop: number;
}
export const TURBINATES = {
  inferior: { scroll: [[14.5, 14.5], [10.3, 15], [7.6, 12], [7, 8.4], [8.6, 6.6]], thickness: 3.5, front: 0, back: -54, drop: 1.5 },
  middle: { scroll: [[10, 33], [6, 33], [5, 28], [5.1, 24.2], [6.1, 23.4]], thickness: 1.8, front: -9, back: -50, drop: 2.5 },
  superior: { scroll: [[7.5, 43], [4.8, 42], [4, 39.3], [5, 37.6]], thickness: 1.05, front: -27, back: -47, drop: 0.5 },
} satisfies Record<string, Turbinate>;

const turbinate = (t: Turbinate): Field => (x, y, z) => {
  const middle = (t.front + t.back) / 2;
  const half = (t.front - t.back) / 2;
  const along = (z - middle) / half; // 1 at the front end, -1 at the back
  const beyond = Math.max(Math.abs(z - middle) - half, 0);
  // Both ends shrink back towards the wall.
  const reach = Math.sqrt(clamp(1 - Math.abs(along) ** 5, 0.02, 1));
  const px = Math.abs(x);
  const py = y + t.drop * (1 - along) * 0.5;
  const root = t.scroll[0];
  let d = Infinity;
  let ax = root[0], ay = root[1];
  for (let i = 1; i < t.scroll.length; i++) {
    const bx = lerp(root[0], t.scroll[i][0], reach), by = lerp(root[1], t.scroll[i][1], reach);
    const ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
    const s = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, Math.hypot(wx - ex * s, wy - ey * s));
    ax = bx; ay = by;
  }
  return Math.hypot(Math.max(d, 0), beyond) - t.thickness * lerp(0.5, 1, reach);
};

export const inferiorTurbinate = turbinate(TURBINATES.inferior);
export const middleTurbinate = turbinate(TURBINATES.middle);
export const superiorTurbinate = turbinate(TURBINATES.superior);
const turbinates: Field = (x, y, z) =>
  Math.min(inferiorTurbinate(x, y, z), middleTurbinate(x, y, z), superiorTurbinate(x, y, z));

export const cavity: Field = (x, y, z) => {
  const hull = cavityHull(x, y, z);
  return hull > 4 ? hull : smax(hull, -turbinates(x, y, z), 0.6);
};

export const septum: Field = (x, y, z) =>
  smax(polygon(z, y, CAVITY_OUTLINE) - 1, Math.max(Math.abs(x) - SEPTUM_HALF, -50 - z), 0.8);

// ── Behind the nose ───────────────────────────────────────────────────────────────────────────────

export const SOFT_PALATE: readonly Vec3[] = [[0, -4, -49], [0, -9, -57], [0, -18, -62], [0, -25, -63.5]];
export const softPalate: Field = (x, y, z) => {
  const sheet = tube(0, y, z, SOFT_PALATE, 3.2);
  const uvulaWidth = lerp(17, 4, smoothstep(-15, -25, y));
  return smax(sheet, Math.abs(x) - uvulaWidth, 2);
};

export const nasopharynx: Field = (x, y, z) => {
  const room = roundBox(x, y, z, [0, 9, -64], [15, 15, 13], 6);
  const throat = roundBox(x, y, z, [0, -48, -71], [13, 56, 6.5], 6);
  return smax(smin(room, throat, 6), -softPalate(x, y, z), 1);
};

export const tongue: Field = (x, y, z) => ellipsoid(x, y, z, [0, -35, -34], [22, 22, 33.5]);
export const mouth: Field = (x, y, z) => {
  const space = ellipsoid(x, y, z, [0, -31, -34], [23.5, 22, 36]);
  // Only the part above the tongue; below, the tongue is joined to the floor of the mouth.
  return smax(smax(smax(space, -tongue(x, y, z), 1), -softPalate(x, y, z), 1), -30 - y, 1);
};

export const EUSTACHIAN: readonly Vec3[] = [[13, 9, -61], [25, 17, -70], [41, 30, -83]];
export const MIDDLE_EAR = { center: [44, 33, -86], radii: [4, 7, 6] } as const;
export const eustachian: Field = (x, y, z) => {
  const ax = Math.abs(x);
  const trumpet = capsule(ax, y, z, EUSTACHIAN[0], EUSTACHIAN[1], 3.4, 1.4);
  const canal = capsule(ax, y, z, EUSTACHIAN[1], EUSTACHIAN[2], 1.4);
  const middleEar = ellipsoid(ax, y, z, MIDDLE_EAR.center, MIDDLE_EAR.radii);
  return Math.min(smin(trumpet, canal, 1), middleEar);
};

/** From the outer ear in to the eardrum: the thin gap left between it and the middle ear. */
export const EAR_CANAL = { from: [52.5, 33, -87], to: [74, 33, -87], radius: 3 } as const;
export const earCanal: Field = (x, y, z) => capsule(Math.abs(x), y, z, EAR_CANAL.from, EAR_CANAL.to, EAR_CANAL.radius);

// ── Sinuses ───────────────────────────────────────────────────────────────────────────────────────

/** Pyramid: its base is the wall of the nose, its tip points out into the cheekbone. */
export const maxillary: Field = (x, y, z) => {
  const out = Math.abs(x) - 17;
  let d = smax(-out, out - 27, 4);
  d = smax(d, y - 27, 5);
  d = smax(d, (-5 + out * 0.62 - y) * 0.85, 6);
  d = smax(d, (z - 2 + out * 0.42) * 0.92, 6);
  d = smax(d, (-38 + out * 0.5 - z) * 0.89, 6);
  const ostium = capsule(Math.abs(x), y, z, [19, 23.5, -16], [8.5, 25.5, -14], 1.5);
  return smin(d, ostium, 1.5);
};

/** Lobes as [x, y, radius]. The two sides differ, as they do in most people. */
export const FRONTAL_LOBES = {
  left: [[8, 58, 6], [15, 63, 7.5], [10, 70, 7], [23, 61, 6]],
  right: [[-7, 58, 5.5], [-13, 61, 6.5], [-9, 66, 5]],
} as const;
export const FRONTAL_DUCT: readonly Vec3[] = [[7.5, 55, 2], [9.5, 44, -1], [8, 28.5, -6]];
export const frontal: Field = (x, y, z) => {
  const side = x >= 0 ? 1 : -1;
  let d = Infinity;
  for (const [cx, cy, r] of side > 0 ? FRONTAL_LOBES.left : FRONTAL_LOBES.right) {
    // The sinus follows the curve of the forehead back as it goes outward.
    d = smin(d, ellipsoid(x, y, z, [cx, cy, 3 - cx * cx * 0.009], [r, r, 4.2]), 3);
  }
  d = smax(d, 0.8 - x * side, 1);
  return smin(d, tube(x * side, y, z, FRONTAL_DUCT, 1.3), 2);
};

/** Centers of the ethmoid air cells. Walls are drawn halfway between neighbors, like foam. */
export const ANTERIOR_CELLS: readonly Vec3[] = [
  [11, 34.5, -9.5], [10.6, 35.5, -16.5], [11.4, 34.2, -23], [10.8, 44, -10.5], [11.5, 43, -18], [10.6, 45, -24.5],
];
const POSTERIOR_CELLS: readonly Vec3[] = [[11, 35.5, -31.5], [11.2, 36, -40], [10.7, 45, -33], [11.3, 44.6, -41]];
export const CELLS = [...ANTERIOR_CELLS, ...POSTERIOR_CELLS];
export const CELL_WALL = 0.55;

/** Cell openings: upper cells empty through the one below, lower cells into their meatus. */
export const ANTERIOR_OPENINGS: readonly (readonly [Vec3, Vec3])[] = [
  ...ANTERIOR_CELLS.slice(3).map((c, i) => [c, ANTERIOR_CELLS[i]] as const),
  ...ANTERIOR_CELLS.slice(0, 3).map((c) => [c, [7.8, 27.5, c[2]]] as const),
];
export const POSTERIOR_OPENINGS: readonly (readonly [Vec3, Vec3])[] = [
  ...POSTERIOR_CELLS.slice(2).map((c, i) => [c, POSTERIOR_CELLS[i]] as const),
  ...POSTERIOR_CELLS.slice(0, 2).map((c) => [c, [5.7, 35, c[2]]] as const),
];

const ethmoid = (first: number, last: number, openings: typeof ANTERIOR_OPENINGS): Field => (x, y, z) => {
  const ax = Math.abs(x);
  const block = roundBox(ax, y, z, [11.2, 40, -25.5], [3.7, 9.6, 19.5], 2);
  if (block > 6) return block;
  let nearest = 0, best = Infinity;
  for (let i = 0; i < CELLS.length; i++) {
    const c = CELLS[i];
    const d = (ax - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2;
    if (d < best) { best = d; nearest = i; }
  }
  const n = CELLS[nearest];
  let toWall = Infinity;
  for (let i = 0; i < CELLS.length; i++) {
    if (i === nearest) continue;
    const c = CELLS[i];
    const d = (ax - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2;
    toWall = Math.min(toWall, (d - best) / (2 * Math.hypot(c[0] - n[0], c[1] - n[1], c[2] - n[2])));
  }
  const mine = nearest >= first && nearest < last;
  let d = mine ? smax(block, CELL_WALL - toWall, 1.6) : Math.max(block, toWall + CELL_WALL);
  for (const [a, b] of openings) d = Math.min(d, capsule(ax, y, z, a, b, 0.95));
  return d;
};
export const ethmoidAnterior = ethmoid(0, ANTERIOR_CELLS.length, ANTERIOR_OPENINGS);
export const ethmoidPosterior = ethmoid(ANTERIOR_CELLS.length, CELLS.length, POSTERIOR_OPENINGS);

export const sphenoid: Field = (x, y, z) => {
  // The wall between the two halves is usually off center.
  const left = roundBox(x, y, z, [6.3, 39.5, -62], [5.5, 8.5, 9], 4);
  const right = roundBox(x, y, z, [-8.6, 39, -64], [8, 9.5, 11], 5);
  const ostium = capsule(Math.abs(x), y, z, [3.9, 41.5, -56], [2.6, 41.5, -44], 1.1);
  return smin(Math.min(left, right), ostium, 1);
};

export const TEAR_DUCT: readonly Vec3[] = [[17.5, 39, 1], [15.8, 30, 0], [14.6, 20, -4], [12.3, 7, -8]];
export const tearDuct: Field = (x, y, z) => tube(Math.abs(x), y, z, TEAR_DUCT, 1.3);

// ── Landmarks ─────────────────────────────────────────────────────────────────────────────────────

/** The pituitary gland, resting on the roof of the sphenoid sinus. */
export const PITUITARY = { center: [0, 55, -67], radii: [6.5, 4, 5] } as const;
export const pituitary: Field = (x, y, z) => ellipsoid(x, y, z, PITUITARY.center, PITUITARY.radii);
export const EYE = { center: [32, 42, -6], radius: 12 } as const;
export const eye: Field = (x, y, z) =>
  Math.hypot(Math.abs(x) - EYE.center[0], y - EYE.center[1], z - EYE.center[2]) - EYE.radius;

/** The skin, from simple rounded masses blended together. */
export const head: Field = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ellipsoid(ax, y, z, [0, 68, -80], [74, 90, 94]);
  if (d < -25) return d; // deep in the skull, where nothing below can matter
  d = smin(d, ellipsoid(ax, y, z, [0, 2, -46], [61, 74, 57]), 18);
  d = smin(d, ellipsoid(ax, y, z, [0, -49, -21], [33, 22, 31]), 16);
  d = smin(d, ellipsoid(ax, y, z, [36, 12, -13], [19, 19, 20]), 14);
  // Eye sockets, then the closed lids over the eyes.
  d = smax(d, -ellipsoid(ax, y, z, [31, 42, 18], [17, 11, 14]), 10);
  d = smin(d, eye(ax, y, z) - 1.4, 4);
  d = smin(d, capsule(ax, y, z, [9, 56, 7], [37, 57, -2], 6), 9);
  // Nose: bridge, tip, wings.
  let nose = capsule(ax, y, z, [0, 48, 2.5], [0, 28, 14], 6, 6.4);
  nose = smin(nose, capsule(ax, y, z, [0, 28, 14], [0, 9, 24.5], 6.4, 9), 4);
  nose = smin(nose, capsule(ax, y, z, [7, 30, 6], [10, 7, 13], 6, 8), 7);
  nose = smin(nose, ellipsoid(ax, y, z, [12, 4.5, 17.5], [6.3, 7.5, 9.5]), 4);
  d = smin(d, nose, 5);
  // Upper lip up to the base of the nose, then the lips.
  d = smin(d, capsule(ax, y, z, [0, -9, 9], [0, 1, 15], 7.5, 6), 5);
  d = smin(d, capsule(ax, y, z, [0, -17.5, 12.5], [20, -21.5, 3.5], 5, 2.5), 4);
  d = smin(d, capsule(ax, y, z, [0, -28.5, 11.5], [18, -24.5, 3.5], 5.2, 2.5), 2);
  // Ears.
  const ear = smax(ellipsoid(ax, y, z, [70, 32, -88], [7, 29, 17]), -ellipsoid(ax, y, z, [78, 35, -85], [7, 20, 10]), 4);
  d = smin(d, ear, 4);
  const neck = Math.hypot(ax, (z + 90) * 1.02) - 48;
  d = smin(d, Math.max(neck, y - 10), 14);
  return smax(d, NECK_CUT - y, 8);
};

/** Skin with the nostrils opened. The vestibule is lined with skin, so the pocket belongs to it. */
export const skin: Field = (x, y, z) => smax(head(x, y, z), -(nostril(x, y, z) + 0.4), 1.5);
