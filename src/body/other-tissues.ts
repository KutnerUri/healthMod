import type { BloodReading, Exchange } from './blood';
import { insulinDrivenVm, UPTAKE_SHARE } from './muscle';
import { dallaMan as dm, KCAL_PER_G_GLUCOSE } from './params';

/**
 * Heart, skin, gut wall, kidney tissue and other organs: the part of Dalla Man's
 * insulin-dependent uptake that is neither muscle nor fat. Kelley 1988 and Meyer 2002 both find
 * muscle takes only ~26% of an oral glucose load; the rest of peripheral disposal lands here.
 * Glucose is burned (~75%) or released as lactate (~25%, enterocytes and skin are glycolytic;
 * Ashy 1988 found 72% of enterocyte glucose became lactate).
 */
export class OtherTissues {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  use(blood: BloodReading, minutes: number): { fromBlood: Exchange; report: { glucoseInMg: number; glucoseBurnedMg: number; kcal: number } } {
    const Gt = blood.tissueGlucoseMg / this.#kg;
    const perKg = (UPTAKE_SHARE.other * (dm.Vm0 + insulinDrivenVm(blood)) * Gt) / (dm.Km0 + Gt);
    const glucoseInMg = perKg * this.#kg * minutes;
    const glucoseBurnedMg = glucoseInMg * 0.75;
    return {
      fromBlood: { tissueGlucoseMg: -glucoseInMg },
      report: { glucoseInMg, glucoseBurnedMg, kcal: (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE },
    };
  }
}
