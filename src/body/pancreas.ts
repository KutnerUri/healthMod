import type { BloodReading } from './blood';
import { basal, dallaMan as dm } from './params';

/**
 * Beta cells (Dalla Man 2007, Eqs. 23–26). Insulin goes into the portal vein, i.e. to the liver.
 *
 * - static response: secretion follows plasma glucose above basal, with a ~20 min lag (Y)
 * - dynamic response: an extra burst while glucose is rising (K · dG/dt)
 * Glucagon is not modelled separately: its effect on the liver is inside Dalla Man's
 * production equation.
 *
 * Change from Dalla Man: below basal glucose the static gain is reduced (BELOW_BASAL_GAIN).
 * Dalla Man's straight line was fitted to meals; extrapolated into a fast it cuts secretion to
 * ~15% at 80 mg/dL, whereas fasting insulin only halves over 2–3 days and secretion stops
 * only near hypoglycemia.
 */
export class Pancreas {
  readonly #kg: number;
  /** insulin waiting in the portal vein, pmol/kg (Dalla Man Ipo) */
  #portal = basal.IpoB;
  /** delayed static secretion, pmol/kg/min (Dalla Man Y) */
  #delayed = 0;
  /** 1 = normal beta-cell capacity; 0 = type 1 diabetes */
  capacity = 1;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** Returns insulin delivered to the liver during this tick, pmol. */
  secrete(blood: BloodReading, minutes: number): { insulinPmol: number } {
    const G = blood.glucoseMgPerDl;
    const staticTarget = dm.beta * (G - basal.Gb) * (G < basal.Gb ? BELOW_BASAL_GAIN : 1);
    this.#delayed += (staticTarget >= -basal.Sb
      ? -dm.alpha * (this.#delayed - staticTarget)
      : -dm.alpha * this.#delayed - dm.alpha * basal.Sb) * minutes;
    const rising = dm.K * Math.max(0, blood.glucoseSlopeMgPerDlPerMin);
    const intoPortal = this.capacity * Math.max(0, this.#delayed + rising + basal.Sb);
    const toLiver = dm.gamma * this.#portal;
    this.#portal += (intoPortal - toLiver) * minutes;
    return { insulinPmol: toLiver * minutes * this.#kg };
  }

  /** insulin in the portal vein, pmol/kg (Dalla Man Ipo; also acts directly on the liver) */
  get portalPmolPerKg() { return this.#portal; }

  /** secretion rate reaching the liver, pmol/kg/min (Dalla Man S) */
  get secretionPmolPerKgMin() { return dm.gamma * this.#portal; }
}

const BELOW_BASAL_GAIN = 0.4;
