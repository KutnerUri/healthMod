import type { Vec3 } from '../anatomy/shape';
import { body } from '../anatomy/torso';

export type Axis = 'side' | 'front' | 'top';
/** Whole organs seen from the front or back, or a cut. */
export type View = 'whole' | 'behind' | Axis;
export const axisOf = (view: View): Axis | undefined => (view === 'whole' || view === 'behind' ? undefined : view);

interface AxisSpec {
  /** Index of the axis the cut moves along, then of the picture's width and height. */
  normal: 0 | 1 | 2; u: 0 | 1 | 2; v: 0 | 1 | 2;
  /** Which side of the cut stays: +1 keeps larger coordinates. */
  keep: 1 | -1;
  min: number; max: number; start: number;
}
export const AXES: Record<Axis, AxisSpec> = {
  side: { normal: 0, u: 2, v: 1, keep: 1, min: -130, max: 130, start: 64 },
  front: { normal: 2, u: 0, v: 1, keep: -1, min: -85, max: 110, start: -4 },
  top: { normal: 1, u: 0, v: 2, keep: -1, min: -210, max: 320, start: 6 },
};
export const BOUNDS = body.box;

export const cutPoint = (axis: Axis, at: number, point: Vec3): Vec3 =>
  [0, 1, 2].map((i) => (i === AXES[axis].normal ? at : point[i])) as unknown as Vec3;
