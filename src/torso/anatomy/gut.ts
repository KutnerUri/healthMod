import type { PartId } from './parts';
import { clamp, curve, lerp, type Vec3, type Vec4 } from './shape';
import { COLON_PATH, DUODENUM_PATH, FOOD_PIPE, SMALL_INTESTINE_PATH, STOMACH_PATH } from './torso';

/** A line through the body that something can move along. */
export interface Path {
  /** In mm. */
  length: number;
  /** The middle of the tube and its radius, `[x, y, z, radius]`, from its start (0) to its end (1). */
  at(t: number): Vec4;
  points: readonly Vec4[];
}
export interface GutSection extends Path {
  id: 'foodPipe' | 'stomach' | 'duodenum' | 'smallIntestine' | 'colon';
  /** The part it runs through. */
  part: PartId;
}

export function pathThrough(points: readonly Vec4[]): Path {
  const reached = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    reached.push(reached[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const length = reached[reached.length - 1];
  return {
    points, length,
    at(t) {
      const goal = clamp(t, 0, 1) * length;
      const i = Math.max(1, reached.findIndex((r) => r >= goal));
      const u = (goal - reached[i - 1]) / (reached[i] - reached[i - 1] || 1);
      const [a, b] = [points[i - 1], points[i]];
      return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)];
    },
  };
}
/** The small intestine as drawn is many times shorter than a real one. */
const section = (id: GutSection['id'], part: PartId, points: readonly Vec4[]): GutSection => ({ id, part, ...pathThrough(points) });

/** The way food goes, in order. Each section starts where the one before it ends. */
export const GUT: readonly GutSection[] = [
  section('foodPipe', 'stomach', curve([...FOOD_PIPE].reverse(), 8)),
  section('stomach', 'stomach', curve(STOMACH_PATH, 8)),
  section('duodenum', 'smallIntestine', curve(DUODENUM_PATH, 8)),
  section('smallIntestine', 'smallIntestine', curve(SMALL_INTESTINE_PATH, 4)),
  section('colon', 'colon', curve(COLON_PATH, 8)),
];
/** How many mm of gut come before each section. The last number is the whole length. */
export const GUT_START: readonly number[] = GUT.reduce((all, { length }) => [...all, all[all.length - 1] + length], [0]);

/** The middle of the gut and its radius, `along` mm from where it starts in the throat. */
export function gutAt(along: number): Vec4 {
  const i = Math.max(0, GUT.findIndex((_, n) => along < GUT_START[n + 1]));
  const last = along >= GUT_START[GUT.length] ? GUT.length - 1 : i;
  return GUT[last].at((along - GUT_START[last]) / GUT[last].length);
}

/** The middle of the gut nearest to a point on the wall of `part`, and how far along that is. */
export function wayAt(part: PartId, [x, y, z]: Vec3): Vec4 {
  let best = Infinity, way: Vec4 = [x, y, z, 0];
  GUT.forEach((section, s) => {
    if (section.part !== part) return;
    let along = GUT_START[s];
    for (let i = 1; i < section.points.length; i++) {
      const a = section.points[i - 1], b = section.points[i];
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const size = Math.hypot(...e) || 1e-6;
      const t = clamp(((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / size ** 2, 0, 1);
      const c: Vec3 = [a[0] + e[0] * t, a[1] + e[1] * t, a[2] + e[2] * t];
      // Measured from the wall of the tube, so that a wide one does not lose out to a narrow neighbor.
      const off = Math.hypot(x - c[0], y - c[1], z - c[2]) - lerp(a[3], b[3], t);
      if (off < best) { best = off; way = [...c, along + size * t]; }
      along += size;
    }
  });
  return way;
}
