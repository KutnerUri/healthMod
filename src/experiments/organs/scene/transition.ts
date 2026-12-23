import { clamp, lerp, smoothstep } from '../anatomy/shape';
import { AXES, axisOf, type View } from './cut';

/** The parts of a view that change bit by bit. */
export interface Look {
  view: View;
  cut: number;
  skin: number;
  /** 0 shows the cut body, 1 the whole one. Between them, both show through each other. */
  glass: number;
}

/** Skin of the whole body that a cut opens from. */
export const GLASS_SKIN = 0.35;
/** For changes in which the camera stays where it is. */
export const STILL_MS = 450;
/** How far a cut slides, in mm, while it opens or closes. */
const OPENING = 60;

/** Longer turns take longer, so the body never seems to spin. `angle` is in radians. */
export const moveTime = (angle: number) => clamp(1000 + 600 * angle, 1000, 2900);

/** Gentle start and stop, with no jolt at either end. */
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** A cut that is partly open. It starts as the whole body, and slides into place as that fades. */
const opened = (look: Look, amount: number): Look => {
  const axis = axisOf(look.view);
  if (!axis) return look;
  return { ...look, cut: look.cut - AXES[axis].keep * OPENING * (1 - amount), glass: lerp(1, look.glass, smoothstep(0, 0.7, amount)) };
};

/** Whether the way between two views leads through the whole body. */
export const passesWhole = (from: View, to: View) => from !== to && !!(axisOf(from) || axisOf(to));

/**
 * The look at time `t` (0 to 1) on the way between two. An old cut closes first and a new one opens
 * last, so in between you see the whole body turn, and never lose track of which way it faces.
 */
export function between(from: Look, to: Look, t: number): Look {
  const eased = ease(t);
  const skin = lerp(from.skin, to.skin, eased);
  if (!passesWhole(from.view, to.view)) {
    return { view: to.view, skin, cut: lerp(from.cut, to.cut, eased), glass: lerp(from.glass, to.glass, eased) };
  }
  const look = t < 0.42 ? opened(from, 1 - smoothstep(0, 0.42, t)) : opened(to, smoothstep(0.42, 1, t));
  return { ...look, skin };
}
