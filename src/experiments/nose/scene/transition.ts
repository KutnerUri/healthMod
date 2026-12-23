import { clamp, lerp, smoothstep } from '../anatomy/sdf';
import { AXES, axisOf, type View } from './cut';

/** What is on screen, in parts that change bit by bit. */
export interface Look {
  view: View;
  cut: number;
  /** How solid the skin of the glass head is. */
  face: number;
  /** 0 shows the cut head, 1 the glass head with the air shapes in it. Between them, both show through each other. */
  glass: number;
}

export const SLIDE_MS = 900;
export const VIEW_CHANGE_MS = 1900;
/** Skin of the glass head that one cut turns into another through. */
export const GLASS_FACE = 0.35;
/** How far a cut slides shut, in mm, while it turns to glass. */
const SHUT = 30;

const shut = (look: Look, amount: number): Look => {
  const axis = axisOf(look.view);
  return axis ? { ...look, cut: look.cut - AXES[axis].keep * SHUT * amount, glass: lerp(look.glass, 1, amount) } : look;
};

/** Whether the way between two views leads through the glass head, instead of one look sliding into the other. */
export const turns = (from: View, to: View) => from !== to && !!(axisOf(from) || axisOf(to));

/**
 * The look at time `t` (0 to 1) on the way between two. A cut slides shut and turns to glass at once,
 * so the same shapes stay in sight while the head turns. Then the new cut slides open the same way.
 */
export function between(from: Look, to: Look, t: number): Look {
  const face = lerp(from.face, to.face, smoothstep(0, 1, t));
  if (!turns(from.view, to.view)) {
    const eased = smoothstep(0, 1, t);
    return { view: to.view, face, cut: lerp(from.cut, to.cut, eased), glass: lerp(from.glass, to.glass, eased) };
  }
  const look = t < 0.5 ? shut(from, smoothstep(0, 0.5, t)) : shut(to, 1 - smoothstep(0.5, 1, t));
  return { ...look, face };
}

/** Something shown before and after fades out and back in when the view turns, and otherwise stays. */
export const presence = (before: boolean, after: boolean, turning: boolean, t: number) => {
  if (before && after && !turning) return 1;
  return clamp((before ? 1 - smoothstep(0, 0.35, t) : 0) + (after ? smoothstep(0.65, 1, t) : 0), 0, 1);
};
