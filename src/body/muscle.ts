import { FASTING_FFA_MMOL_PER_L, type BloodReading, type Exchange } from './blood';
import { FFA_CLEARANCE_PER_MIN, LIVER_FFA_SHARE } from './liver';
import { dallaMan as dm, FFA_G_PER_MMOL, KCAL_PER_G_FAT, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE, stores } from './params';

export type MuscleReport = {
  glucoseInMg: number;
  glycogenStoredMg: number;
  glucoseBurnedMg: number;
  /** glycolysis to lactate, returned to the liver as gluconeogenic precursor (Cori cycle) */
  lactateMg: number;
  fattyAcidsBurnedMmol: number;
  fattyAcidsToFatMmol: number;
  ketonesBurnedMmol: number;
  /** energy demand the available fuel could not cover this tick, kcal */
  shortfallKcal: number;
};

/**
 * Skeletal muscle, standing in for all lean tissue except brain and liver.
 *
 * Glucose uptake is Dalla Man's insulin-dependent utilization (Eqs. 14–18) from the tissue
 * glucose pool, times the share that is muscle (the rest is fat tissue).
 * What happens to it follows Kelley 1988 (1 g/kg oral glucose): of glucose taken up by
 * muscle ~50% is oxidized, ~35% stored, ~15% released as lactate.
 * Remaining energy demand is met with fatty acids from plasma, then ketones.
 */
export class Muscle {
  readonly #kg: number;
  glycogenG: number = stores.muscleGlycogenStartG;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  work(blood: BloodReading, demandKcalPerMin: number, minutes: number): { fromBlood: Exchange; report: MuscleReport } {
    const kg = this.#kg;
    const Gt = blood.tissueGlucoseMg / kg;
    // with plenty of fatty acids, resting muscle prefers fat and takes less glucose (Randle)
    const basalUptakePerKg = (UPTAKE_SHARE.muscle * dm.Vm0 * Gt) / (dm.Km0 + Gt) / (1 + RANDLE * fattyAcidExcess(blood));
    const stimulatedPerKg = (UPTAKE_SHARE.muscle * insulinDrivenVm(blood) * Gt) / (dm.Km0 + Gt);
    const glucoseInMg = (basalUptakePerKg + stimulatedPerKg) * kg * minutes;

    const room = Math.max(0, 1 - this.glycogenG / stores.muscleGlycogenMaxG);
    let glycogenStoredMg = Math.max(0, stimulatedPerKg) * kg * minutes * STORE_SHARE * Math.min(1, room * 3);
    const lactateMg = glucoseInMg * LACTATE_SHARE;
    let glucoseBurnedMg = glucoseInMg - lactateMg - glycogenStoredMg;

    // fuel the rest of the demand: ketones first (they are taken up by concentration), then fat
    const demandKcal = demandKcalPerMin * minutes;
    const ketonesBurnedMmol = MUSCLE_KETONE_CLEARANCE * blood.ketonesMmolPerL * minutes;
    const ffaAvailableMmol = (1 - LIVER_FFA_SHARE) * FFA_CLEARANCE_PER_MIN * blood.fattyAcidsMmol * minutes;
    let needKcal = demandKcal - (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE - ketonesBurnedMmol * KCAL_PER_MMOL_KETONE;
    // if glucose alone already exceeds the demand, store more of it instead of burning it
    if (needKcal < 0) {
      const extraStoreMg = Math.min(glucoseBurnedMg, (-needKcal / KCAL_PER_G_GLUCOSE) * 1000);
      glucoseBurnedMg -= extraStoreMg;
      glycogenStoredMg += extraStoreMg;
      needKcal = 0;
    }
    const ffaNeededMmol = needKcal / KCAL_PER_G_FAT / FFA_G_PER_MMOL;
    const fattyAcidsBurnedMmol = Math.min(ffaNeededMmol, ffaAvailableMmol);
    const shortfallKcal = (ffaNeededMmol - fattyAcidsBurnedMmol) * FFA_G_PER_MMOL * KCAL_PER_G_FAT;

    this.glycogenG = Math.min(stores.muscleGlycogenMaxG, this.glycogenG + glycogenStoredMg / 1000);

    return {
      fromBlood: {
        tissueGlucoseMg: -glucoseInMg,
        fattyAcidsMmol: -ffaAvailableMmol,
        ketonesMmol: -ketonesBurnedMmol,
      },
      report: {
        glucoseInMg, glycogenStoredMg, glucoseBurnedMg, lactateMg, fattyAcidsBurnedMmol,
        fattyAcidsToFatMmol: ffaAvailableMmol - fattyAcidsBurnedMmol, ketonesBurnedMmol, shortfallKcal,
      },
    };
  }
}

/**
 * How Dalla Man's insulin-dependent utilization splits between tissues.
 * Kelley 1988 and Meyer 2002: muscle ~26% of an oral load; adipose takes a small share
 * (≈ 5–10% of disposal, estimate); the rest is other organs.
 */
export const UPTAKE_SHARE = { muscle: 0.4, fat: 0.1, other: 0.5 };

/**
 * Dalla Man's insulin term Vmx · X, with the Randle effect: when fatty acids are above fasting
 * levels, insulin-driven glucose uptake is blunted. Björkman & Eriksson 1985: after a 60 h fast
 * insulin-stimulated disposal fell 45% (4.0 vs 7.6 mg/kg/min at ~73 µU/mL).
 * Below-basal insulin (X < 0) lowers uptake as in Dalla Man, but by at most BELOW_BASAL_FLOOR of
 * Vm0: resting uptake runs mostly on insulin-independent transporters (GLUT1), and Dalla Man
 * was fitted to meals, not to the low insulin of a multi-day fast.
 */
export function insulinDrivenVm(blood: BloodReading) {
  const X = blood.insulinActionPmolPerL;
  if (X <= 0) return Math.max(dm.Vmx * X, -BELOW_BASAL_FLOOR * dm.Vm0);
  return (dm.Vmx * X) / (1 + RANDLE * fattyAcidExcess(blood));
}

/** fatty acids above the overnight-fasted level, as a fraction of it (0 when at or below) */
const fattyAcidExcess = (blood: BloodReading) => Math.max(0, blood.fattyAcidsMmolPerL / FASTING_FFA_MMOL_PER_L - 1);
const RANDLE = 0.5;
const BELOW_BASAL_FLOOR = 0.1;
/** Kelley 1988: ~35% of muscle glucose uptake stored, ~15% released as lactate */
const STORE_SHARE = 0.3; // applied to the insulin-stimulated part only, so ≈ 35% of total after a load
const LACTATE_SHARE = 0.15;
/** muscle ketone uptake, mmol/min per mmol/L. Estimate. */
const MUSCLE_KETONE_CLEARANCE = 0.25;
