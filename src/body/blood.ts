import { basal, dallaMan as dm, FFA_G_PER_MMOL, reference } from './params';

/** Substances the circulation carries. Whole-body amounts. */
export type Contents = {
  /** glucose in plasma and rapidly equilibrating tissues, mg (Dalla Man Gp) */
  glucoseMg: number;
  /** glucose in the slower interstitial pool of muscle and fat, mg (Dalla Man Gt) */
  tissueGlucoseMg: number;
  /** plasma insulin, pmol (Dalla Man Ip) */
  insulinPmol: number;
  /** free fatty acids in plasma, mmol */
  fattyAcidsMmol: number;
  /** ketone bodies (β-hydroxybutyrate + acetoacetate), mmol */
  ketonesMmol: number;
};

export type Exchange = Partial<Contents>;

/** What every organ sees during a tick: amounts plus the concentrations that drive the equations. */
export type BloodReading = Readonly<Contents & {
  glucoseMgPerDl: number;
  insulinPmolPerL: number;
  /** insulin action in the interstitial fluid above basal, pmol/L (Dalla Man X) */
  insulinActionPmolPerL: number;
  fattyAcidsMmolPerL: number;
  ketonesMmolPerL: number;
  /** rate of change of plasma glucose, mg/dL/min (drives the beta cells' rapid response) */
  glucoseSlopeMgPerDlPerMin: number;
}>;

const PLASMA_L_PER_KG = 0.04;
/** Ketone bodies distribute roughly in total body water. Estimate. */
const KETONE_L_PER_KG = 0.5;
/** overnight-fasted levels; also the model's own resting steady state */
export const FASTING_FFA_MMOL_PER_L = 0.56;
export const FASTING_KETONES_MMOL_PER_L = 0.12;

export class Blood {
  readonly weightKg: number;
  #c: Contents;
  /** Dalla Man X: delayed insulin signal in tissue fluid, pmol/L above basal */
  #insulinAction = 0;
  #glucoseSlope = 0;

  constructor(weightKg = reference.weightKg) {
    this.weightKg = weightKg;
    this.#c = {
      glucoseMg: basal.Gpb * weightKg,
      tissueGlucoseMg: basal.Gtb * weightKg,
      insulinPmol: basal.Ipb * weightKg,
      fattyAcidsMmol: FASTING_FFA_MMOL_PER_L * this.plasmaL,
      ketonesMmol: FASTING_KETONES_MMOL_PER_L * this.ketoneL,
    };
  }

  get plasmaL() { return PLASMA_L_PER_KG * this.weightKg; }
  get ketoneL() { return KETONE_L_PER_KG * this.weightKg; }
  get glucoseMgPerDl() { return this.#c.glucoseMg / (dm.VG * this.weightKg); }
  get insulinPmolPerL() { return this.#c.insulinPmol / (dm.VI * this.weightKg); }

  read(): BloodReading {
    return {
      ...this.#c,
      glucoseMgPerDl: this.glucoseMgPerDl,
      insulinPmolPerL: this.insulinPmolPerL,
      insulinActionPmolPerL: this.#insulinAction,
      fattyAcidsMmolPerL: this.#c.fattyAcidsMmol / this.plasmaL,
      ketonesMmolPerL: this.#c.ketonesMmol / this.ketoneL,
      glucoseSlopeMgPerDlPerMin: this.#glucoseSlope,
    };
  }

  /**
   * Exchanges inside the circulation itself (Dalla Man Eqs. 1, 3 and 19):
   * plasma ↔ tissue glucose, peripheral insulin degradation, delayed insulin action.
   */
  circulate(minutes: number): { toTissue: Exchange; insulinDegradedPmol: number } {
    const c = this.#c;
    const netToTissue = (dm.k1 * c.glucoseMg - dm.k2 * c.tissueGlucoseMg) * minutes;
    const insulinDegradedPmol = dm.m4 * c.insulinPmol * minutes;
    this.#insulinAction += dm.p2U * (this.insulinPmolPerL - basal.Ib - this.#insulinAction) * minutes;
    return { toTissue: { glucoseMg: -netToTissue, tissueGlucoseMg: netToTissue }, insulinDegradedPmol };
  }

  /** Apply the summed exchanges of one tick. Positive adds to blood. */
  apply(change: Exchange, minutes: number) {
    const before = this.glucoseMgPerDl;
    const c = this.#c;
    for (const k of Object.keys(change) as (keyof Contents)[]) {
      c[k] = Math.max(0, c[k] + (change[k] ?? 0));
    }
    this.#glucoseSlope = (this.glucoseMgPerDl - before) / minutes;
  }

  /** grams of free fatty acids in plasma (for display) */
  get fattyAcidsG() { return this.#c.fattyAcidsMmol * FFA_G_PER_MMOL; }
}

/** Sum several exchanges into one. */
export function sum(...xs: Exchange[]): Exchange {
  const out: Exchange = {};
  for (const x of xs) {
    for (const k of Object.keys(x) as (keyof Contents)[]) out[k] = (out[k] ?? 0) + (x[k] ?? 0);
  }
  return out;
}
