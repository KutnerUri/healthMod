import { Body, type BodyDiff } from '../src/body/body';
import { basal } from '../src/body/params';

/** Sum a field over a list of tick diffs. */
export const total = (diffs: BodyDiff[], pick: (d: BodyDiff) => number) => diffs.reduce((a, d) => a + pick(d), 0);

/** Glucose taken out of the circulation (tracer "Rd"): brain, muscle, fat, other tissues, urine. */
export const disposalMg = (d: BodyDiff) => d.brain.glucoseMg + d.redCells.glucoseMg + d.muscle.glucoseInMg + d.fat.glucoseInMg + d.otherTissues.glucoseInMg + d.kidneys.urineGlucoseMg;

/** The body starts after an overnight (~12 h) fast. Advance to `hours` of fasting. */
export function fastedBody(hours: number) {
  const body = new Body();
  body.run((hours - 12) * 60);
  return body;
}

export const basalProductionMgPerKgMin = basal.EGPb;
export { Body };
