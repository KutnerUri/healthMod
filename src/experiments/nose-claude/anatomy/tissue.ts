import { AIR_PARTS, PARTS, SOLID_PARTS, type PartId } from './parts';
import { clamp, ellipsoid, roundBox, smoothstep } from './sdf';
import { EYE, NECK_CUT, eye, head, tongue } from './shape';

/** What a cut shows at one point. `solid` is the distance into tissue: negative in air or outside the head. */
export interface Tissue { color: string; solid: number; part?: PartId }

/** How far a selected part's color moves towards white: enough to notice, still the same color. */
export const SELECTED_LIFT = 0.22;
export const COLORS = {
  LINING: PARTS.cavity.color, SKIN: '#e2bda5', FLESH: '#c98e7b', BONE: '#efe4c8', BRAIN: '#d3b3b3', TOOTH: '#fbf8ee', TONGUE: '#c4685f',
  EYE_WHITE: '#f3f2ee', IRIS: '#5c7c93',
} as const;
const { LINING, SKIN, FLESH, BONE, BRAIN, TOOTH, TONGUE, EYE_WHITE, IRIS } = COLORS;

/** Underside of the brain: level over the eyes and nose, dropping behind the sphenoid sinus. */
const brainFloor = (x: number, z: number) => {
  const side = smoothstep(12, 30, Math.abs(x));
  const front = 51.5 + 6 * side;
  const middle = 52 - 26 * side;
  const back = 52 - 48 * smoothstep(-78, -125, z);
  const base = z > -60 ? front + (middle - front) * smoothstep(-42, -58, z) : Math.min(middle, back);
  return Math.abs(x) < 10 && z < -88 ? base - 60 * smoothstep(-88, -96, z) * smoothstep(-116, -106, z) : base;
};

/** Teeth and the bone that holds them follow a horseshoe. */
const toothArch = (x: number, z: number) => Math.abs(ellipsoid(x, 0, z, [0, 0, -39], [24, 1000, 41.5])) + Math.max(-39 - z, 0);

/** The nearest air space or shelf to a point, if one is within reach. */
export function nearestPart(x: number, y: number, z: number, reach = 3): PartId | undefined {
  // Solid parts first: air wraps around them, so on their surface both are near.
  for (const id of SOLID_PARTS) if (PARTS[id].field(x, y, z) < 0.45) return id;
  let best: PartId | undefined;
  let distance = reach;
  for (const id of AIR_PARTS) {
    const d = PARTS[id].field(x, y, z);
    if (d < distance) { distance = d; best = id; }
  }
  return best;
}

/** Repeated for the graphics card in scene/cut-shader.ts, which draws the cut. Change both together. */
export function tissueAt(x: number, y: number, z: number): Tissue {
  const depth = -head(x, y, z);
  if (depth < -3) return { color: SKIN, solid: depth };
  // Everything with fine detail lives in this block; the rest of the head is simple.
  const detailed = Math.abs(x) < 72 && y < 84 && z > -96;
  if (detailed) {
    let air = Infinity;
    let space: PartId = 'cavity';
    for (const id of AIR_PARTS) {
      const d = PARTS[id].field(x, y, z);
      if (d < air) { air = d; space = id; }
    }
    const solid = Math.min(depth, air);
    if (depth < 1.8) return { color: SKIN, solid };
    for (const id of SOLID_PARTS) if (PARTS[id].field(x, y, z) < 0) return { color: PARTS[id].color, solid, part: id };
    if (PARTS.softPalate.field(x, y, z) < 0) return { color: PARTS.softPalate.color, solid, part: 'softPalate' };
    if (tongue(x, y, z) < 0) return { color: TONGUE, solid };
    if (air < 1) return { color: PARTS[space].color, solid, part: space };
    if (eye(x, y, z) < 0) {
      const ax = Math.abs(x) - EYE.center[0];
      const isIris = z > EYE.center[2] + 9.6 && Math.hypot(ax, y - EYE.center[1]) < 6;
      return { color: isIris ? IRIS : EYE_WHITE, solid };
    }
    const gland = PARTS.pituitary.field(x, y, z);
    if (gland < 0) return { color: PARTS.pituitary.color, solid, part: 'pituitary' };
    if (gland < 1.8 && y < 56) return { color: BONE, solid }; // the saddle it sits in
    if (isFaceBone(x, y, z, air, space)) return { color: BONE, solid };
    const arch = toothArch(x, z);
    if (arch < 3.1 && y < -10 && y > -34) return { color: Math.abs(y + 22.5) < 0.5 ? LINING : TOOTH, solid };
    if (arch < 5.5 && ((y <= -34 && y > -56) || (y >= -10 && y < -4))) return { color: BONE, solid };
  }
  if (depth < 3.5) return { color: SKIN, solid: depth };
  const shell = -ellipsoid(x, y, z, [0, 68, -80], [74, 90, 94]);
  const above = y - brainFloor(x, z);
  const brain = Math.min(shell - 11, above);
  if (brain > 0) return { color: BRAIN, solid: depth };
  if (brain > -4.5 && shell > 5) return { color: BONE, solid: depth };
  // Spine: stacked blocks behind the throat.
  if (y < 6 && y > NECK_CUT && roundBox(x, ((y - 6) % 17) + 8.5, z, [0, 0, -91], [9, 7.2, 8], 2) < 0) return { color: BONE, solid: depth };
  return { color: FLESH, solid: depth };
}

/** Bone around the sinuses and the hard palate that forms the floor of the nose. */
function isFaceBone(x: number, y: number, z: number, air: number, space: PartId) {
  const hardPalate = Math.abs(x) < 24 && y < 0 && y > -7 && z < 3 && z > -48;
  const sinus = space !== 'cavity' && space !== 'nasopharynx' && space !== 'mouth' && space !== 'eustachian' && space !== 'earCanal';
  return hardPalate || air < (sinus ? 2.8 : 2.2) && y > 0 && z < 4 + clamp(y - 48, 0, 6);
}
