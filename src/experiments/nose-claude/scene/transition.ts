import { clamp, lerp, smoothstep } from '../anatomy/sdf';
import { AXES, axisOf, type View } from './cut';

/** The parts of a view that change bit by bit. */
export interface Look { view: View; cut: number; face: number }

export const VIEW_CHANGE_MS = 1600;
/** By this point the old view has closed up and the new one starts to open. */
const HALFWAY = 0.45;

const mix = (a: Look, b: Look, t: number): Look => ({ view: b.view, cut: lerp(a.cut, b.cut, t), face: lerp(a.face, b.face, t) });
/** The same view with the head whole: the cut moved off its edge, or the face made solid. */
const whole = (look: Look): Look => {
  const axis = axisOf(look.view);
  return { ...look, cut: axis ? AXES[axis].off : 0, face: 1 };
};

/**
 * The look at time `t` (0 to 1) on the way between two. Different cuts meet in a whole head: the old
 * one slides shut, then the new one slides open, so it stays clear which part of the head is gone.
 */
export function between(from: Look, to: Look, t: number): Look {
  const sameKind = from.view === to.view || (!axisOf(from.view) && !axisOf(to.view));
  if (sameKind) return mix(from, to, smoothstep(0, 1, t));
  if (t < HALFWAY) return mix(from, whole(from), clamp(t / HALFWAY, 0, 1) ** 2);
  return mix(whole(to), to, 1 - (1 - clamp((t - HALFWAY) / (1 - HALFWAY), 0, 1)) ** 2.5);
}
