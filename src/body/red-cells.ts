import { lowGlucoseFactor, type BloodReading, type Exchange } from './blood';
import { GLUCOSE_MG_PER_MMOL_LACTATE } from './params';

export type RedCellsReport = {
  /** glucose taken from the blood, mg */
  glucoseMg: number;
  /** lactate released, mmol */
  lactateMmol: number;
};

/**
 * Red blood cells, with other tissue that runs on glycolysis alone (renal medulla, retina).
 * They have no mitochondria, so they cannot burn fat or ketones: every glucose becomes two
 * lactates, which the liver turns back into glucose (Cori cycle). Their use (~25-30 g/day)
 * is part of Dalla Man's insulin-independent uptake Fcns; the brain gets the rest.
 */
export class RedCells {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  use(blood: BloodReading, minutes: number): { toBlood: Exchange; report: RedCellsReport } {
    const glucoseMg = RED_CELLS_MG_PER_KG_MIN * this.#kg * lowGlucoseFactor(blood.glucoseMgPerDl) * minutes;
    const lactateMmol = glucoseMg / GLUCOSE_MG_PER_MMOL_LACTATE;
    return {
      toBlood: { glucoseMg: -glucoseMg, lactateMmol },
      report: { glucoseMg, lactateMmol },
    };
  }
}

/** Red cells' glucose use, mg/kg/min (~28 g/day for 78 kg). Estimate. */
export const RED_CELLS_MG_PER_KG_MIN = 0.25;
