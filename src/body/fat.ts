import type { BloodReading, Exchange } from './blood';
import { insulinDrivenVm, UPTAKE_SHARE } from './muscle';
import { basal, dallaMan as dm, FFA_G_PER_MMOL, stores } from './params';

/**
 * Fat tissue (adipose). Stores fat as triglyceride and releases fatty acids into the blood.
 *
 * Release (lipolysis) is strongly suppressed by insulin and rises when insulin falls.
 * Form: Ra = Ra0 · (1 + a) / (1 + a · I/Ib), with I a delayed insulin signal.
 * - Ra0 ≈ 4.5 µmol/kg/min of fatty acids at rest after an overnight fast (estimate; exercise
 *   at 44% VO2max raised it to 6.9 in Horowitz 1997)
 * - a = 1.2: ~65% suppression at 4–5× basal insulin, ~80% at ~9×, and up to 2.2× release when
 *   insulin is near zero. Horowitz 1997 saw ~55% lower lipolysis at 38 vs 8 µU/mL insulin
 * Fat tissue also takes the remaining share of Dalla Man's insulin-dependent glucose uptake
 * (mostly glycolysis and glycerol for re-esterification; counted as used, not stored).
 */
export class Fat {
  readonly #kg: number;
  storedG: number = stores.fatStartG;
  /** delayed insulin signal, pmol/L */
  #insulin = basal.Ib;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** @param fastingHormones 0…1, stand-in for glucagon, adrenaline and growth hormone, which rise in a fast */
  exchange(blood: BloodReading, fastingHormones: number, minutes: number): { toBlood: Exchange; report: { releasedMmol: number; glucoseInMg: number } } {
    const kg = this.#kg;
    this.#insulin += INSULIN_DELAY_PER_MIN * (blood.insulinPmolPerL - this.#insulin) * minutes;
    const ratio = Math.max(0, this.#insulin) / basal.Ib;
    const releasedMmol = (RELEASE_BASAL_UMOL_PER_KG_MIN / 1000) * kg * ((1 + SUPPRESSION) / (1 + SUPPRESSION * ratio))
      * (1 + FASTING_GAIN * fastingHormones) * minutes;

    const Gt = blood.tissueGlucoseMg / kg;
    const glucoseInMg = (UPTAKE_SHARE.fat * (dm.Vm0 + insulinDrivenVm(blood)) * Gt) / (dm.Km0 + Gt) * kg * minutes;

    this.storedG -= releasedMmol * FFA_G_PER_MMOL;
    return {
      toBlood: { fattyAcidsMmol: releasedMmol, tissueGlucoseMg: -glucoseInMg },
      report: { releasedMmol, glucoseInMg },
    };
  }

  /** fatty acids re-esterified by muscle or packed by the liver come back here */
  store(fattyAcidsMmol: number) {
    this.storedG += fattyAcidsMmol * FFA_G_PER_MMOL;
  }
}

const RELEASE_BASAL_UMOL_PER_KG_MIN = 4.5;
const SUPPRESSION = 1.2;
const INSULIN_DELAY_PER_MIN = 0.04;
/** lipolysis roughly doubles over 2–3 days of fasting (Klein et al.); about half of that is the fall in insulin */
const FASTING_GAIN = 0.4;
