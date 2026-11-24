import type { BloodReading } from './blood';
import { basal, dallaMan as dm } from './params';

/**
 * Beta cells. Insulin goes into the portal vein, so the liver sees it first
 * (Dalla Man 2007, Eqs. 23-26).
 *
 * - steady response: secretion follows plasma glucose above basal, with a ~20 min lag (Y)
 * - rising response: an extra burst while glucose is climbing (K * dG/dt)
 * Glucagon is not modelled separately: its effect on the liver is inside Dalla Man's
 * glucose production equation, plus the liver's counter-regulation.
 *
 * Change from Dalla Man: below basal glucose the steady gain is reduced (BELOW_BASAL_GAIN).
 * Dalla Man's straight line was fitted to meals; stretched into a fast it cuts secretion to
 * ~15% at 80 mg/dL, while fasting insulin really only halves over 2-3 days.
 */
export class Pancreas {
  readonly #kg: number;
  /** insulin in the portal vein, pmol (Dalla Man Ipo, per kg there) */
  #portalPmol: number;
  /** lagged steady secretion above basal, pmol/kg/min (Dalla Man Y) */
  #delayed = 0;
  /** beta-cell capacity: 1 normal, 0 type 1 diabetes */
  capacity = 1;

  constructor(weightKg: number) {
    this.#kg = weightKg;
    this.#portalPmol = basal.IpoB * weightKg;
  }

  /** Returns insulin delivered to the liver during this tick, pmol. */
  secrete(blood: BloodReading, minutes: number): { insulinPmol: number } {
    const G = blood.glucoseMgPerDl;
    const steadyTarget = dm.beta * (G - basal.Gb) * (G < basal.Gb ? BELOW_BASAL_GAIN : 1);
    this.#delayed += (steadyTarget >= -basal.Sb
      ? -dm.alpha * (this.#delayed - steadyTarget)
      : -dm.alpha * this.#delayed - dm.alpha * basal.Sb) * minutes;
    const rising = dm.K * Math.max(0, blood.glucoseSlopeMgPerDlPerMin);
    const intoPortalPerKg = this.capacity * Math.max(0, this.#delayed + rising + basal.Sb);
    const toLiverPmol = dm.gamma * this.#portalPmol * minutes;
    this.#portalPmol += intoPortalPerKg * this.#kg * minutes - toLiverPmol;
    return { insulinPmol: toLiverPmol };
  }

  /** insulin in the portal vein, pmol (it also acts directly on the liver) */
  get portalInsulinPmol() { return this.#portalPmol; }
}

/** Share of Dalla Man's secretion slope kept below basal glucose. Estimate, tuned on fasting insulin. */
const BELOW_BASAL_GAIN = 0.4;
