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

/** Longer turns take longer, so the body never seems to spin. `angle` is in radians. `turnsToGlass` needs time for both cuts. */
export const moveTime = (angle: number, turnsToGlass: boolean) => (turnsToGlass ? clamp(1300 + 500 * angle, 1900, 2600) : clamp(900 + 550 * angle, 900, 2600));

/** Gentle start and stop. */
export const ease = (t: number) => smoothstep(0, 1, t);

/** A cut on its way to being shut, by an `amount` from 0 to 1. */
const shut = (look: Look, amount: number): Look => {
  const axis = axisOf(look.view);
  return axis ? { ...look, cut: look.cut - AXES[axis].keep * OPENING * amount, glass: lerp(look.glass, 1, amount) } : look;
};

/** Whether the way between two views leads through the whole body. */
export const passesWhole = (from: View, to: View) => from !== to && !!(axisOf(from) || axisOf(to));

/**
 * The look at time `t` (0 to 1) on the way between two. A cut slides shut and turns to glass at once, so
 * the same organs stay in sight while the body turns. Then the new cut slides open the same way.
 */
export function between(from: Look, to: Look, t: number): Look {
  const eased = ease(t);
  const skin = lerp(from.skin, to.skin, eased);
  if (!passesWhole(from.view, to.view)) {
    return { view: to.view, skin, cut: lerp(from.cut, to.cut, eased), glass: lerp(from.glass, to.glass, eased) };
  }
  const look = t < 0.5 ? shut(from, smoothstep(0, 0.5, t)) : shut(to, 1 - smoothstep(0.5, 1, t));
  return { ...look, skin };
}
