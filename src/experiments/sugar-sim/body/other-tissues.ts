import type { BloodReading, Exchange } from './blood';
import { insulinDrivenVm, UPTAKE_SHARE } from './muscle';
import {
  dallaMan as dm, FFA_CLEARANCE_PER_MIN, FFA_UPTAKE_SHARE, GLUCOSE_MG_PER_MMOL_LACTATE, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_FFA,
  KCAL_PER_MMOL_KETONE,
} from './params';

export type OtherTissuesReport = {
  /** glucose taken from the tissue fluid, mg */
  glucoseInMg: number;
  /** of which burned, mg */
  glucoseBurnedMg: number;
  /** lactate released, mmol */
  lactateOutMmol: number;
  /** glucose beyond what these organs could burn, handed to the liver to store, mg */
  surplusToLiverMg: number;
  /** ketones burned, mmol */
  ketonesBurnedMmol: number;
  /** fatty acids burned, mmol */
  fattyAcidsBurnedMmol: number;
  /** fatty acids taken up but not needed, re-stored in fat tissue, mmol */
  fattyAcidsToFatMmol: number;
  /** energy demand the available fuel could not cover, kcal */
  shortfallKcal: number;
  /** energy burned, kcal */
  kcal: number;
};

/**
 * Heart, skin, gut wall, kidney tissue and other organs: the part of Dalla Man's
 * insulin-dependent uptake that is neither muscle nor fat. Kelley 1988 and Meyer 2002 both find
 * muscle takes only ~26% of an oral glucose load; the rest of peripheral disposal lands here.
 *
 * Together they use ~37% of resting energy (Elia 1992: heart ~9%, kidneys ~8%, fat tissue ~4%,
 * the rest ~16%). They burn glucose first, then ketones (by concentration, no more than still
 * needed), and cover the rest with fatty acids: the heart and kidneys run mostly on fat and
 * ketones in a fast.
 * - ~15% of the glucose is released as lactate: gut wall and skin are glycolytic (Ashy 1988
 *   found 72% of enterocyte glucose became lactate), heart and kidney cortex burn theirs. Estimate.
 * - glucose beyond their energy need is handed to the liver to store: after an oral load much
 *   of what Dalla Man counts as peripheral uptake is really splanchnic (gut and liver) uptake
 *   (Meyer 2002), and the liver stores it as glycogen, or as fat once glycogen is full.
 */
export class OtherTissues {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** @param demandKcalPerMin energy these organs use, kcal/min */
  use(blood: BloodReading, demandKcalPerMin: number, minutes: number): { fromBlood: Exchange; report: OtherTissuesReport } {
    const Gt = blood.tissueGlucoseMg / this.#kg;
    const perKg = (UPTAKE_SHARE.other * (dm.Vm0 + insulinDrivenVm(blood)) * Gt) / (dm.Km0 + Gt);
    const glucoseInMg = perKg * this.#kg * minutes;
    const burnableMg = glucoseInMg * (1 - LACTATE_SHARE);
    const demandKcal = Math.max(0, demandKcalPerMin) * minutes;
    const glucoseBurnedMg = Math.min(burnableMg, (demandKcal / KCAL_PER_G_GLUCOSE) * 1000);
    const lactateOutMmol = (glucoseInMg * LACTATE_SHARE) / GLUCOSE_MG_PER_MMOL_LACTATE;
    const surplusToLiverMg = burnableMg - glucoseBurnedMg;

    let needKcal = demandKcal - (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE;
    const ketonesBurnedMmol = Math.min(KETONE_CLEARANCE * blood.ketonesMmolPerL * minutes, needKcal / KCAL_PER_MMOL_KETONE);
    needKcal -= ketonesBurnedMmol * KCAL_PER_MMOL_KETONE;
    const ffaInMmol = FFA_UPTAKE_SHARE.other * FFA_CLEARANCE_PER_MIN * blood.fattyAcidsMmol * minutes;
    const fattyAcidsBurnedMmol = Math.min(ffaInMmol, needKcal / KCAL_PER_MMOL_FFA);
    const fatKcal = fattyAcidsBurnedMmol * KCAL_PER_MMOL_FFA;
    return {
      fromBlood: { tissueGlucoseMg: -glucoseInMg, lactateMmol: lactateOutMmol, ketonesMmol: -ketonesBurnedMmol, fattyAcidsMmol: -ffaInMmol },
      report: {
        glucoseInMg, glucoseBurnedMg, lactateOutMmol, surplusToLiverMg,
        ketonesBurnedMmol, fattyAcidsBurnedMmol, fattyAcidsToFatMmol: ffaInMmol - fattyAcidsBurnedMmol,
        shortfallKcal: needKcal - fatKcal,
        kcal: (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE + ketonesBurnedMmol * KCAL_PER_MMOL_KETONE + fatKcal,
      },
    };
  }
}

/** Share of uptake released as lactate. */
const LACTATE_SHARE = 0.15;
/** Ketone uptake by heart, kidneys and the rest, mmol/min per mmol/L. Estimate, as for muscle. */
const KETONE_CLEARANCE = 0.25;
