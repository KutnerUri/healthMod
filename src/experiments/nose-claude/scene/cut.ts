import type { Vec3 } from '../anatomy/sdf';
import { NECK_CUT } from '../anatomy/shape';

export type Axis = 'side' | 'front' | 'top';
export type View = 'face' | 'air' | Axis;
export const axisOf = (view: View): Axis | undefined => (view === 'face' || view === 'air' ? undefined : view);
interface AxisSpec {
  /** Index of the axis the cut moves along, then of the picture's width and height. */
  normal: 0 | 1 | 2; u: 0 | 1 | 2; v: 0 | 1 | 2;
  /** Which side of the cut stays: +1 keeps larger coordinates. */
  keep: 1 | -1;
  min: number; max: number; start: number;
  /** Just past the edge of the head, where nothing is cut away. */
  off: number;
}
export const AXES: Record<Axis, AxisSpec> = {
  side: { normal: 0, u: 2, v: 1, keep: 1, min: -2, max: 45, start: 2.7, off: -80 },
  front: { normal: 2, u: 0, v: 1, keep: -1, min: -84, max: 20, start: -15, off: 38 },
  top: { normal: 1, u: 0, v: 2, keep: -1, min: -20, max: 72, start: 10, off: 161 },
};
export const BOUNDS = { min: [-86, NECK_CUT, -178], max: [86, 162, 38] } as const;

export const cutPoint = (axis: Axis, at: number, point: Vec3): Vec3 =>
  point.map((value, i) => (i === AXES[axis].normal ? at : value)) as unknown as Vec3;
