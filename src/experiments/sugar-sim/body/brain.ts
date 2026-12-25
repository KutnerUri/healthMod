import type { BloodReading, Exchange } from './blood';
import { FASTING_KETONES_MMOL_PER_L, lowGlucoseFactor } from './blood';
import { dallaMan as dm, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE } from './params';
import { RED_CELLS_MG_PER_KG_MIN } from './red-cells';

export type BrainReport = {
  /** glucose taken from the blood, mg */
  glucoseMg: number;
  /** ketones taken from the blood, mmol */
  ketonesMmol: number;
  /** energy burned, kcal */
  kcal: number;
};

/**
 * Brain (and nerves). Takes glucose without insulin.
 *
 * Energy use is Dalla Man's insulin-independent uptake Fcns (1 mg/kg/min) minus the red cells'
 * share (see RedCells): 0.75 mg/kg/min, ~84 g glucose/day for 78 kg.
 * - Low glucose: uptake is carried by GLUT1 and stays near normal down to ~55 mg/dL, then
 *   falls steeply (Boyle 1994). The brain can never take glucose the blood does not have.
 * - Ketones replace part of the glucose during a fast. After several days they supply most
 *   of brain energy (Owen 1967); at ~1.5 mmol/L about 10-15% (Courchesne-Loyer 2017).
 *   Share = 0.65 * k / (k + 6), k = ketones above the overnight level, mmol/L. Estimate.
 */
export class Brain {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  use(blood: BloodReading, minutes: number): { fromBlood: Exchange; report: BrainReport } {
    const k = Math.max(0, blood.ketonesMmolPerL - FASTING_KETONES_MMOL_PER_L);
    const ketoneShare = (0.65 * k) / (k + 6);
    const glucoseMg = BRAIN_MG_PER_KG_MIN * this.#kg * (1 - ketoneShare) * lowGlucoseFactor(blood.glucoseMgPerDl) * minutes;
    const fullDemandKcal = (BRAIN_MG_PER_KG_MIN * this.#kg / 1000) * KCAL_PER_G_GLUCOSE * minutes;
    const ketonesMmol = (fullDemandKcal * ketoneShare) / KCAL_PER_MMOL_KETONE;
    const kcal = (glucoseMg / 1000) * KCAL_PER_G_GLUCOSE + ketonesMmol * KCAL_PER_MMOL_KETONE;
    return {
      fromBlood: { glucoseMg: -glucoseMg, ketonesMmol: -ketonesMmol },
      report: { glucoseMg, ketonesMmol, kcal },
    };
  }
}

/** Brain glucose use at normal glucose, mg/kg/min: Dalla Man Fcns minus the red cells. */
const BRAIN_MG_PER_KG_MIN = dm.Fcns - RED_CELLS_MG_PER_KG_MIN;
