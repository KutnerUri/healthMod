import { lerp, smoothstep } from '../anatomy/shape';
import { axisOf, type View } from './cut';

/** The parts of a view that change bit by bit. */
export interface Look { view: View; cut: number; skin: number }

export const SLIDE_MS = 1000;
export const DISSOLVE_MS = 700;
/** The longest way a cut slides, in mm. Further than this, too many layers would rush past. */
const LONGEST_SLIDE = 30;

/**
 * Whether two looks are so different that one picture should dissolve into the other, with nothing
 * moving. Otherwise the cut or the skin slides, and the camera swings around.
 */
export const dissolves = (from: Look, to: Look) => {
  if (!axisOf(from.view) && !axisOf(to.view)) return false;
  return from.view !== to.view || Math.abs(from.cut - to.cut) > LONGEST_SLIDE;
};

/** The look at time `t` (0 to 1) of a slide. */
export const between = (from: Look, to: Look, t: number): Look => {
  const eased = smoothstep(0, 1, t);
  return { view: to.view, cut: lerp(from.cut, to.cut, eased), skin: lerp(from.skin, to.skin, eased) };
};
