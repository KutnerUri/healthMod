import type { BloodReading, Exchange } from './blood';
import { insulinDrivenVm, UPTAKE_SHARE } from './muscle';
import { basal, dallaMan as dm, FFA_G_PER_MMOL, GLUCOSE_MG_PER_MMOL_LACTATE, stores } from './params';

export type FatReport = {
  /** fatty acids released into the blood (lipolysis), mmol */
  releasedMmol: number;
  /** glucose taken from the tissue fluid, mg */
  glucoseInMg: number;
  /** lactate released, mmol */
  lactateOutMmol: number;
  /** glucose kept to build the glycerol backbone of stored fat, mg */
  glucoseKeptMg: number;
  /** glycerol released with the fatty acids (one per three fatty acids), mmol. It goes to the liver for gluconeogenesis. */
  glycerolMmol: number;
};

/**
 * Fat tissue. Stores fat as triglyceride and releases fatty acids into the blood.
 *
 * Release (lipolysis) is strongly held back by insulin and rises when insulin falls:
 * Ra = Ra0 * (1 + a) / (1 + a * I/Ib), with I a delayed insulin signal.
 * - Ra0 ~ 5.8 µmol/kg/min of fatty acids at rest after an overnight fast (Klein 1993)
 * - a = 1.2: ~65% suppression at 4-5x basal insulin, ~80% at ~9x, up to 2.2x release when
 *   insulin is near zero. Horowitz 1997 saw ~55% lower lipolysis at 38 vs 8 µU/mL insulin.
 *
 * Glucose taken up: ~30% leaves as lactate, the rest builds the glycerol backbone that
 * re-stored fatty acids are attached to (Frayn & Coppack). Estimate of the split.
 *
 * Fat comes back three ways: fatty acids muscle took up but did not burn, VLDL from the liver,
 * and fat the liver made from glucose once glycogen was full. Part of the release-and-restore
 * cycle is real: at rest ~30-40% of released fatty acids are re-stored (Wolfe 1990).
 */
export class Fat {
  readonly #kg: number;
  /** stored fat, counted as its fatty acids, g */
  storedG: number = stores.fatStartG;
  /** delayed insulin signal, pmol/L */
  #insulin = basal.Ib;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** @param fastingHormones 0 to 1, stand-in for glucagon, adrenaline and growth hormone, which rise in a fast */
  exchange(blood: BloodReading, fastingHormones: number, minutes: number): { toBlood: Exchange; report: FatReport } {
    const kg = this.#kg;
    this.#insulin += INSULIN_DELAY_PER_MIN * (blood.insulinPmolPerL - this.#insulin) * minutes;
    const ratio = Math.max(0, this.#insulin) / basal.Ib;
    const releasedMmol = (RELEASE_BASAL_UMOL_PER_KG_MIN / 1000) * kg * ((1 + SUPPRESSION) / (1 + SUPPRESSION * ratio))
      * (1 + FASTING_GAIN * fastingHormones) * minutes;

    const Gt = blood.tissueGlucoseMg / kg;
    const glucoseInMg = (UPTAKE_SHARE.fat * (dm.Vm0 + insulinDrivenVm(blood)) * Gt) / (dm.Km0 + Gt) * kg * minutes;

    const lactateOutMmol = (glucoseInMg * LACTATE_SHARE) / GLUCOSE_MG_PER_MMOL_LACTATE;
    const glucoseKeptMg = glucoseInMg * (1 - LACTATE_SHARE);
    const glycerolMmol = releasedMmol / 3;

    this.storedG -= releasedMmol * FFA_G_PER_MMOL;
    return {
      toBlood: { fattyAcidsMmol: releasedMmol, tissueGlucoseMg: -glucoseInMg, lactateMmol: lactateOutMmol },
      report: { releasedMmol, glucoseInMg, lactateOutMmol, glucoseKeptMg, glycerolMmol },
    };
  }

  /** Store fat coming back from muscle, liver VLDL or de novo lipogenesis, g. */
  store(grams: number) {
    this.storedG += grams;
  }
}

/**
 * Fatty acid release after an overnight fast, µmol/kg/min. Klein 1993: palmitate Ra 1.63 at
 * 12 h, palmitate being ~28% of plasma fatty acids, gives ~5.8; glycerol Ra 2.08 agrees (x3 = 6.2).
 */
const RELEASE_BASAL_UMOL_PER_KG_MIN = 5.8;
/** Share of fat tissue's glucose released as lactate. Estimate. */
const LACTATE_SHARE = 0.3;
/** How strongly insulin holds back release. */
const SUPPRESSION = 1.2;
/** Fat tissue sees insulin with a delay, 1/min (~25 min). */
const INSULIN_DELAY_PER_MIN = 0.04;
/** Lipolysis roughly doubles over 2-3 days of fasting (Klein); about half of that is the fall in insulin. */
const FASTING_GAIN = 0.4;
