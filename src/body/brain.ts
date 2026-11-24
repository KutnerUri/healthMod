import type { BloodReading, Exchange } from './blood';
import { FASTING_KETONES_MMOL_PER_L } from './blood';
import { dallaMan as dm, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE } from './params';

/**
 * Brain (with red cells and other insulin-independent tissue): Dalla Man's Fcns, 1 mg/kg/min
 * (≈ 112 g/day for 78 kg), independent of insulin.
 * During fasting ketones replace part of the glucose. Owen 1967 / Cahill: after several days
 * ketones supply most of brain energy; at ~2–3 mmol/L roughly a quarter to a third.
 * PET studies (e.g. Courchesne-Loyer 2017) put the ketone share near 10–15% at ~1.5 mmol/L.
 * share = 0.65 · k / (k + 6), with k = ketones above the fasting level. Estimate.
 */
export class Brain {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  use(blood: BloodReading, minutes: number): { fromBlood: Exchange; report: { glucoseMg: number; ketonesMmol: number; kcal: number } } {
    const demandKcal = (dm.Fcns * this.#kg / 1000) * KCAL_PER_G_GLUCOSE * minutes;
    const k = Math.max(0, blood.ketonesMmolPerL - FASTING_KETONES_MMOL_PER_L);
    const ketoneShare = (0.65 * k) / (k + 6);
    const glucoseMg = dm.Fcns * this.#kg * (1 - ketoneShare) * minutes;
    const ketonesMmol = (demandKcal * ketoneShare) / KCAL_PER_MMOL_KETONE;
    return {
      fromBlood: { glucoseMg: -glucoseMg, ketonesMmol: -ketonesMmol },
      report: { glucoseMg, ketonesMmol, kcal: demandKcal },
    };
  }
}
