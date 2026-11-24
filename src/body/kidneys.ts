import type { BloodReading, Exchange } from './blood';
import { dallaMan as dm } from './params';

export type KidneyReport = {
  /** glucose lost to urine, mg */
  urineGlucoseMg: number;
  /** insulin broken down, pmol */
  insulinDegradedPmol: number;
};

/**
 * Kidneys, also standing in for insulin breakdown outside the liver.
 *
 * - Glucose spills into urine only above a threshold (Dalla Man Eq. 27):
 *   E = ke1 * (Gp - ke2) when plasma glucose exceeds ke2 (339 mg/kg, ~180 mg/dL).
 * - Insulin not taken by the liver is broken down at m4 per minute (Dalla Man Eq. 3),
 *   mostly in the kidneys.
 *
 * Not here: the kidneys also make new glucose (~20-25% of gluconeogenesis after an overnight
 * fast, up to ~half in a long fast; Gerich 2001). For modelling ease it is counted in the
 * liver's glucose production (see Liver), as Dalla Man does.
 */
export class Kidneys {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  filter(blood: BloodReading, minutes: number): { fromBlood: Exchange; report: KidneyReport } {
    const Gp = blood.glucoseMg / this.#kg;
    const urineGlucoseMg = Math.max(0, dm.ke1 * (Gp - dm.ke2)) * this.#kg * minutes;
    const insulinDegradedPmol = dm.m4 * blood.insulinPmol * minutes;
    return {
      fromBlood: { glucoseMg: -urineGlucoseMg, insulinPmol: -insulinDegradedPmol },
      report: { urineGlucoseMg, insulinDegradedPmol },
    };
  }
}
