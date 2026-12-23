import type { PartId } from './parts';
import { clamp, curve, lerp, type Vec4 } from './shape';
import { COLON_PATH, DUODENUM_PATH, FOOD_PIPE, SMALL_INTESTINE_PATH, STOMACH_PATH } from './torso';

export interface GutSection {
  id: 'foodPipe' | 'stomach' | 'duodenum' | 'smallIntestine' | 'colon';
  /** The part it runs through. */
  part: PartId;
  /** Length as drawn, in mm. The real small intestine is many times longer. */
  length: number;
  /** The middle of the tube and its radius, `[x, y, z, radius]`, from its start (0) to its end (1). */
  at(t: number): Vec4;
}

function section(id: GutSection['id'], part: PartId, points: readonly Vec4[]): GutSection {
  const reached = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    reached.push(reached[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const length = reached[reached.length - 1];
  return {
    id, part, length,
    at(t) {
      const goal = clamp(t, 0, 1) * length;
      const i = Math.max(1, reached.findIndex((r) => r >= goal));
      const u = (goal - reached[i - 1]) / (reached[i] - reached[i - 1] || 1);
      const [a, b] = [points[i - 1], points[i]];
      return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)];
    },
  };
}

/** The way food goes, in order. Each section starts where the one before it ends. */
export const GUT: readonly GutSection[] = [
  section('foodPipe', 'stomach', curve([...FOOD_PIPE].reverse(), 8)),
  section('stomach', 'stomach', curve(STOMACH_PATH, 8)),
  section('duodenum', 'smallIntestine', curve(DUODENUM_PATH, 8)),
  section('smallIntestine', 'smallIntestine', curve(SMALL_INTESTINE_PATH, 4)),
  section('colon', 'colon', curve(COLON_PATH, 8)),
];
