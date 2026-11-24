import type { BloodReading, Exchange } from './blood';
import { insulinDrivenVm, UPTAKE_SHARE } from './muscle';
import { dallaMan as dm, GLUCOSE_MG_PER_MMOL_LACTATE, KCAL_PER_G_GLUCOSE } from './params';

export type OtherTissuesReport = {
  /** glucose taken from the tissue fluid, mg */
  glucoseInMg: number;
  /** of which burned, mg */
  glucoseBurnedMg: number;
  /** lactate released, mmol */
  lactateOutMmol: number;
  /** glucose beyond what the body could burn, handed to the liver to store, mg */
  surplusToLiverMg: number;
  /** energy burned, kcal */
  kcal: number;
};

/**
 * Heart, skin, gut wall, kidney tissue and other organs: the part of Dalla Man's
 * insulin-dependent uptake that is neither muscle nor fat. Kelley 1988 and Meyer 2002 both find
 * muscle takes only ~26% of an oral glucose load; the rest of peripheral disposal lands here.
 *
 * ~15% of the glucose is released as lactate: gut wall and skin are glycolytic (Ashy 1988
 * found 72% of enterocyte glucose became lactate), heart and kidney cortex burn theirs. Estimate. The rest is burned, but never more than the
 * body's energy budget. Beyond that, the surplus is handed to the liver to store: after an oral
 * load much of what Dalla Man counts as peripheral uptake is really splanchnic (gut and liver)
 * uptake (Meyer 2002), and the liver stores it as glycogen, or as fat once glycogen is full.
 */
export class OtherTissues {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** @param budgetKcalPerMin the most energy these tissues may cover with glucose this tick, kcal/min */
  use(blood: BloodReading, budgetKcalPerMin: number, minutes: number): { fromBlood: Exchange; report: OtherTissuesReport } {
    const Gt = blood.tissueGlucoseMg / this.#kg;
    const perKg = (UPTAKE_SHARE.other * (dm.Vm0 + insulinDrivenVm(blood)) * Gt) / (dm.Km0 + Gt);
    const glucoseInMg = perKg * this.#kg * minutes;
    const burnableMg = glucoseInMg * (1 - LACTATE_SHARE);
    const budgetMg = (Math.max(0, budgetKcalPerMin) * minutes / KCAL_PER_G_GLUCOSE) * 1000;
    const glucoseBurnedMg = Math.min(burnableMg, budgetMg);
    const lactateOutMmol = (glucoseInMg * LACTATE_SHARE) / GLUCOSE_MG_PER_MMOL_LACTATE;
    const surplusToLiverMg = burnableMg - glucoseBurnedMg;
    return {
      fromBlood: { tissueGlucoseMg: -glucoseInMg, lactateMmol: lactateOutMmol },
      report: {
        glucoseInMg, glucoseBurnedMg, lactateOutMmol, surplusToLiverMg,
        kcal: (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE,
      },
    };
  }
}

/** Share of uptake released as lactate. */
const LACTATE_SHARE = 0.15;
