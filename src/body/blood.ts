import { basal, dallaMan as dm, FFA_G_PER_MMOL, reference } from './params';

/**
 * What the circulation carries, as whole-body amounts (not concentrations).
 * Glucose sits in two pools, as in Dalla Man: plasma (with fast-mixing tissues such as the
 * liver and red cells) and the tissue fluid around muscle and fat cells.
 */
export type Contents = {
  /** glucose in plasma and fast-mixing tissues, mg (Dalla Man Gp) */
  glucoseMg: number;
  /** glucose in the tissue fluid of muscle and fat, mg (Dalla Man Gt). Insulin-driven uptake draws from here. */
  tissueGlucoseMg: number;
  /** plasma insulin, pmol (Dalla Man Ip) */
  insulinPmol: number;
  /** free fatty acids in plasma, mmol */
  fattyAcidsMmol: number;
  /** ketone bodies (beta-hydroxybutyrate + acetoacetate), mmol */
  ketonesMmol: number;
  /** lactate, mmol. Made from glucose by red cells and busy tissues; the liver makes it back into glucose (Cori cycle). */
  lactateMmol: number;
};

/** A change to the blood's contents. Positive adds to the blood. */
export type Exchange = Partial<Contents>;

/** What every organ sees during a tick: amounts plus the concentrations that drive the equations. */
export type BloodReading = Readonly<Contents & {
  /** plasma glucose, mg/dL (clinical unit; 18 mg/dL = 1 mmol/L) */
  glucoseMgPerDl: number;
  /** plasma insulin, pmol/L (6 pmol/L = 1 µU/mL) */
  insulinPmolPerL: number;
  /** insulin acting in the tissue fluid, above the overnight level, pmol/L (Dalla Man X) */
  insulinActionPmolPerL: number;
  /** plasma free fatty acids, mmol/L */
  fattyAcidsMmolPerL: number;
  /** blood ketones, mmol/L */
  ketonesMmolPerL: number;
  /** blood lactate, mmol/L */
  lactateMmolPerL: number;
  /** how fast plasma glucose is changing, mg/dL/min (the beta cells react to a rise) */
  glucoseSlopeMgPerDlPerMin: number;
}>;

/** Plasma volume, L/kg. */
const PLASMA_L_PER_KG = 0.04;
/** Ketones spread through roughly all body water, L/kg. Estimate. */
const KETONE_L_PER_KG = 0.5;
/** Lactate spreads through most body water, L/kg. Estimate. */
const LACTATE_L_PER_KG = 0.5;
/** Blood lactate after an overnight fast, mmol/L (normal 0.5-1.0). Also the model's own resting steady state. */
export const FASTING_LACTATE_MMOL_PER_L = 0.8;
/** Plasma fatty acids after an overnight fast, mmol/L. Also the model's own resting steady state. */
export const FASTING_FFA_MMOL_PER_L = 0.56;
/** Blood ketones after an overnight fast, mmol/L. Also the model's own resting steady state. */
export const FASTING_KETONES_MMOL_PER_L = 0.12;

/**
 * Blood and the tissue fluid it exchanges with. It only carries things: organs decide what
 * they take or add, and Body applies the sum once per tick.
 */
export class Blood {
  readonly weightKg: number;
  #c: Contents;
  /** Dalla Man X: insulin in the tissue fluid lags plasma insulin by ~30 min, pmol/L above basal */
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
      lactateMmol: FASTING_LACTATE_MMOL_PER_L * this.lactateL,
    };
  }

  /** plasma volume, L */
  get plasmaL() { return PLASMA_L_PER_KG * this.weightKg; }
  /** volume ketones spread through, L */
  get ketoneL() { return KETONE_L_PER_KG * this.weightKg; }
  /** volume lactate spreads through, L */
  get lactateL() { return LACTATE_L_PER_KG * this.weightKg; }
  /** glucose distribution volume, dL */
  get glucoseDl() { return dm.VG * this.weightKg; }
  /** insulin distribution volume, L */
  get insulinL() { return dm.VI * this.weightKg; }

  read(): BloodReading {
    const c = this.#c;
    return {
      ...c,
      glucoseMgPerDl: c.glucoseMg / this.glucoseDl,
      insulinPmolPerL: c.insulinPmol / this.insulinL,
      insulinActionPmolPerL: this.#insulinAction,
      fattyAcidsMmolPerL: c.fattyAcidsMmol / this.plasmaL,
      ketonesMmolPerL: c.ketonesMmol / this.ketoneL,
      lactateMmolPerL: c.lactateMmol / this.lactateL,
      glucoseSlopeMgPerDlPerMin: this.#glucoseSlope,
    };
  }

  /**
   * Plasma glucose seeps into the tissue fluid and back through the capillary walls
   * (Dalla Man Eqs. 1-2), and insulin follows with a delay (Eq. 19).
   * Moves glucose between the two pools only; nothing is used up here.
   */
  exchangeWithTissueFluid(minutes: number): Exchange {
    const c = this.#c;
    const netMg = (dm.k1 * c.glucoseMg - dm.k2 * c.tissueGlucoseMg) * minutes;
    this.#insulinAction += dm.p2U * (c.insulinPmol / this.insulinL - basal.Ib - this.#insulinAction) * minutes;
    return { glucoseMg: -netMg, tissueGlucoseMg: netMg };
  }

  /**
   * Apply the summed exchanges of one tick. All new values are computed and checked before any
   * is stored. Organs share one snapshot, so together they could take more than the blood holds;
   * uptake laws must fall to zero as a pool empties. If one does not, this throws rather than
   * quietly flooring at zero (which would create matter from nothing).
   */
  apply(change: Exchange, minutes: number) {
    const c = this.#c;
    const next = { ...c };
    for (const k of Object.keys(change) as (keyof Contents)[]) next[k] = c[k] + (change[k] ?? 0);
    const overdrawn = (Object.keys(next) as (keyof Contents)[]).filter((k) => next[k] < 0);
    if (overdrawn.length) {
      throw new Error(`blood overdrawn: ${overdrawn.map((k) => `${k} ${c[k].toFixed(3)} + ${(change[k] ?? 0).toFixed(3)}`).join(', ')}`);
    }
    this.#glucoseSlope = (next.glucoseMg - c.glucoseMg) / this.glucoseDl / minutes;
    this.#c = next;
  }

  /** free fatty acids in plasma, g */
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

/**
 * Glucose transport without insulin (GLUT1), relative to the overnight level: near 1 down to
 * ~55 mg/dL, then falling steeply (Boyle 1994). A cell can never take glucose the blood does not have.
 */
export function lowGlucoseFactor(mgPerDl: number) {
  const s = (g: number) => g ** 4 / (g ** 4 + LOW_GLUCOSE_MG_DL ** 4);
  return s(Math.max(0, mgPerDl)) / s(basal.Gb);
}
/** plasma glucose at which uptake is halved, mg/dL. Estimate. */
const LOW_GLUCOSE_MG_DL = 35;
