import { GUT, GUT_START, gutAt } from '../anatomy/gut';
import { clamp, lerp, smoothstep, type Vec3 } from '../anatomy/shape';
import { Dots, scatter, scatterBall } from './dots';
import type { LayerFrame } from './layer';

/** One bit of a meal. */
export interface FoodBit {
  /** How far it has come, in mm from the throat along the gut as drawn. See `GUT_START` for where each section starts. */
  along: number;
  /** Where it is across the tube, from the middle: 1 is the wall, and more is outside. */
  aside: Vec3;
  /** Radius in mm. */
  size: number;
  color: string;
}

const [, STOMACH, DUODENUM, , COLON, END] = GUT_START;
const FRESH = ['#d8483b', '#e9b949', '#6fa04a', '#f0e2c0', '#b9703a'];
const MUSH = ['#d9a65a', '#cf9a50', '#c79b62'];
/** What the blood takes up. */
export const NUTRIENT = '#ffd23f';
const LEFTOVER = ['#8a5a35', '#7a4c2c', '#94663f'];
const pick = (colors: readonly string[], n: number) => colors[Math.floor(scatter(9, n) * colors.length)];
const reach = (n: number, much: number): Vec3 => { const [x, y, z] = scatterBall(n); return [x * much, y * much, z * much]; };
const part = (n: number) => n - Math.floor(n);

/** A meal without beginning or end, with every stage of digestion on show at once. Its pace is not real time. */
export function steadyMeal({ time, gut }: LayerFrame): readonly FoodBit[] {
  const bits: FoodBit[] = [];
  // A mouthful rides just ahead of the squeeze that pushes it.
  const swallowed = part(gut.phases[0]) * STOMACH + 17;
  for (let n = 0; n < 9; n++) {
    const along = swallowed + 9 * (scatter(4, n) - 0.5);
    if (along < STOMACH) bits.push({ along, aside: reach(n, 0.5), size: 2.8, color: pick(FRESH, n) });
  }
  // In the stomach it goes back and forth, and gets smaller all the while.
  const room = DUODENUM - STOMACH;
  for (let n = 0; n < 95; n++) {
    const u = part(time / 34 + n / 95);
    const churned = 0.17 + 0.6 * u ** 0.8 + 0.07 * Math.sin(1.3 * time + 6.3 * scatter(5, n)) * smoothstep(0, 0.15, u);
    const at = lerp(churned, 1, smoothstep(0.88, 1, u));
    const much = 0.72 * lerp(1, 0.6, smoothstep(0.8, 1, u));
    bits.push({ along: STOMACH + room * at, aside: reach(n + 20, much), size: lerp(4.6, 1.7, u) * smoothstep(0, 0.05, u), color: u < 0.55 ? pick(FRESH, n) : pick(MUSH, n) });
  }
  // The small intestine takes up most of it: the bits shrink, and what they are made of leaves through the wall.
  for (let n = 0; n < 170; n++) {
    const u = part(time / 70 + n / 170);
    bits.push({ along: lerp(DUODENUM, COLON, u), aside: reach(n + 200, 0.55), size: lerp(2.5, 1.2, u), color: u < 0.75 ? pick(MUSH, n) : pick(LEFTOVER, n) });
  }
  for (let n = 0; n < 110; n++) {
    const u = part(time / 3.6 + scatter(6, n));
    const [x, y, z] = scatterBall(n + 400);
    const out = lerp(0.3, 2.1, u) / Math.max(0.3, Math.hypot(x, y, z));
    // Most of it leaves early on.
    bits.push({ along: lerp(DUODENUM + 40, COLON - 60, scatter(7, n) ** 1.5), aside: [x * out, y * out, z * out], size: 1.5 * smoothstep(0, 0.2, u) * (1 - smoothstep(0.65, 1, u)), color: NUTRIENT });
  }
  // What is left dries and clumps on its way out.
  for (let n = 0; n < 75; n++) {
    const u = part(time / 120 + n / 75);
    bits.push({ along: lerp(COLON + 12, END - 20, u), aside: reach(n + 600, lerp(0.6, 0.35, u)), size: lerp(3, 5.8, u), color: pick(LEFTOVER, n) });
  }
  return bits;
}

const partAlong = (along: number) => (GUT.find((_, i) => along < GUT_START[i + 1]) ?? GUT[GUT.length - 1]).part;

/**
 * Food on its way through the gut. Turn it on together with the motion `digestion`, and see into the
 * organs with `clear`. Give it your own `meal` to show something else, such as the result of a simulation.
 */
export const foodLayer = (meal: (frame: LayerFrame) => readonly FoodBit[] = steadyMeal, most = 600) =>
  new Dots('food', (frame) => meal(frame).filter(({ along }) => !frame.hidden.has(partAlong(along))).map(({ along, aside, size, color }) => {
    const [x, y, z, r] = gutAt(clamp(along, 0, END));
    // Nothing sticks out where the wall closes in.
    const wide = (r - 3) * (1 - frame.gut.squeezeAt(along));
    return { at: [x + aside[0] * wide, y + aside[1] * wide, z + aside[2] * wide], size, color };
  }), most);
