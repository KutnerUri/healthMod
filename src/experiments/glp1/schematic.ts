/** Where each part of the gut goes when it is pulled straight. Meters of real gut from the stomach's entrance. No drawing. */
export const STOMACH_M = 0.6, SMALL_M = 6, COLON_M = 1.5;
export const TOTAL_M = STOMACH_M + SMALL_M + COLON_M;
/** The stretch of small intestine that is left out of the shortened line, and the gap that stands for it. */
export const CUT = [STOMACH_M + 1.2, STOMACH_M + 3.2] as const;
const GAP_M = 0.35;

/** How far down the line `m` comes, in meters as drawn. `cut` goes from 0 (all there) to 1 (shortened). */
export function downTo(m: number, cut: number) {
  const inside = Math.min(Math.max(m - CUT[0], 0), CUT[1] - CUT[0]);
  return m - inside * cut * (1 - GAP_M / (CUT[1] - CUT[0]));
}
