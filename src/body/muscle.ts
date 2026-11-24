import { FASTING_FFA_MMOL_PER_L, type BloodReading, type Exchange } from './blood';
import { FFA_CLEARANCE_PER_MIN, LIVER_FFA_SHARE } from './liver';
import {
  dallaMan as dm, FFA_G_PER_MMOL, GLUCOSE_MG_PER_MMOL_LACTATE, KCAL_PER_G_FAT, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE,
  KCAL_PER_MMOL_LACTATE, stores,
} from './params';

export type MuscleReport = {
  /** glucose taken from the tissue fluid, mg */
  glucoseInMg: number;
  /** of which stored as glycogen, mg */
  glycogenStoredMg: number;
  /** of which burned, mg */
  glucoseBurnedMg: number;
  /** lactate released into the blood, mmol: the usual share, plus glucose it could neither burn nor store */
  lactateOutMmol: number;
  /** lactate taken from the blood and burned (the heart and muscle use it as fuel), mmol */
  lactateBurnedMmol: number;
  /** fatty acids burned, mmol */
  fattyAcidsBurnedMmol: number;
  /** fatty acids taken up but not needed, re-stored in fat tissue, mmol */
  fattyAcidsToFatMmol: number;
  /** ketones burned, mmol */
  ketonesBurnedMmol: number;
  /** energy demand the available fuel could not cover, kcal */
  shortfallKcal: number;
};

/**
 * Skeletal muscle, also covering the energy of every tissue not modelled separately.
 *
 * Glucose uptake is Dalla Man's insulin-dependent utilization (Eqs. 14-18) from the tissue
 * fluid, times the muscle share. What happens to it follows Kelley 1988 (1 g/kg oral glucose):
 * of glucose taken up ~50% is burned, ~35% stored, ~15% released as lactate.
 * - Muscle burns only what it needs. Glucose beyond that is stored; once glycogen is nearly
 *   full, insulin-driven uptake falls (high glycogen restrains glycogen synthase and uptake,
 *   Jensen 2006), and whatever still cannot be stored leaves as lactate.
 * - Lactate and ketones in the blood are taken up by concentration and burned first; fat
 *   covers the rest of the energy demand.
 */
export class Muscle {
  readonly #kg: number;
  glycogenG: number = stores.muscleGlycogenStartG;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  /** @param demandKcalPerMin energy the muscle must cover this tick, kcal/min */
  work(blood: BloodReading, demandKcalPerMin: number, minutes: number): { fromBlood: Exchange; report: MuscleReport } {
    const kg = this.#kg;
    const Gt = blood.tissueGlucoseMg / kg;
    const roomShare = Math.max(0, 1 - this.glycogenG / stores.muscleGlycogenMaxG);
    const glycogenBrake = Math.min(1, roomShare * 3); // full effect only in the last third
    // with plenty of fatty acids, resting muscle prefers fat and takes less glucose (Randle)
    const basalUptakePerKg = (UPTAKE_SHARE.muscle * dm.Vm0 * Gt) / (dm.Km0 + Gt) / (1 + RANDLE * fattyAcidExcess(blood));
    const stimulatedPerKg = (UPTAKE_SHARE.muscle * insulinDrivenVm(blood) * Gt) / (dm.Km0 + Gt)
      * (insulinDrivenVm(blood) > 0 ? glycogenBrake : 1);
    const glucoseInMg = (basalUptakePerKg + stimulatedPerKg) * kg * minutes;

    let roomMg = Math.max(0, stores.muscleGlycogenMaxG - this.glycogenG) * 1000;
    let glycogenStoredMg = Math.min(roomMg, Math.max(0, stimulatedPerKg) * kg * minutes * STORE_SHARE);
    roomMg -= glycogenStoredMg;
    const lactateMg = glucoseInMg * LACTATE_SHARE;
    let glucoseBurnedMg = glucoseInMg - lactateMg - glycogenStoredMg;
    let returnedMg = 0;

    const demandKcal = Math.max(0, demandKcalPerMin) * minutes;
    const ketonesBurnedMmol = MUSCLE_KETONE_CLEARANCE * blood.ketonesMmolPerL * minutes;
    const lactateBurnedMmol = TISSUE_LACTATE_CLEARANCE_L_PER_KG_MIN * kg * blood.lactateMmolPerL * minutes;
    let needKcal = demandKcal - (glucoseBurnedMg / 1000) * KCAL_PER_G_GLUCOSE - ketonesBurnedMmol * KCAL_PER_MMOL_KETONE
      - lactateBurnedMmol * KCAL_PER_MMOL_LACTATE;
    // more glucose than the demand: store the excess, and send back what does not fit
    if (needKcal < 0) {
      const excessMg = Math.min(glucoseBurnedMg, (-needKcal / KCAL_PER_G_GLUCOSE) * 1000);
      const storeMg = Math.min(excessMg, roomMg);
      glucoseBurnedMg -= excessMg;
      glycogenStoredMg += storeMg;
      returnedMg = excessMg - storeMg;
      needKcal = 0;
    }
    const ffaAvailableMmol = (1 - LIVER_FFA_SHARE) * FFA_CLEARANCE_PER_MIN * blood.fattyAcidsMmol * minutes;
    const ffaNeededMmol = needKcal / KCAL_PER_G_FAT / FFA_G_PER_MMOL;
    const fattyAcidsBurnedMmol = Math.min(ffaNeededMmol, ffaAvailableMmol);
    const shortfallKcal = (ffaNeededMmol - fattyAcidsBurnedMmol) * FFA_G_PER_MMOL * KCAL_PER_G_FAT;

    this.glycogenG += glycogenStoredMg / 1000;
    const lactateOutMmol = (lactateMg + returnedMg) / GLUCOSE_MG_PER_MMOL_LACTATE;

    return {
      fromBlood: {
        tissueGlucoseMg: -glucoseInMg,
        fattyAcidsMmol: -ffaAvailableMmol,
        ketonesMmol: -ketonesBurnedMmol,
        lactateMmol: lactateOutMmol - lactateBurnedMmol,
      },
      report: {
        glucoseInMg, glycogenStoredMg, glucoseBurnedMg, lactateOutMmol, lactateBurnedMmol, fattyAcidsBurnedMmol,
        fattyAcidsToFatMmol: ffaAvailableMmol - fattyAcidsBurnedMmol, ketonesBurnedMmol, shortfallKcal,
      },
    };
  }
}

/**
 * How Dalla Man's insulin-dependent glucose uptake splits between tissues.
 * Kelley 1988 and Meyer 2002: muscle takes ~26% of an oral load; fat tissue a small share
 * (~5-10% of disposal, estimate); the rest goes to other organs.
 */
export const UPTAKE_SHARE = { muscle: 0.4, fat: 0.1, other: 0.5 };

/**
 * Insulin-driven part of glucose uptake capacity, mg/kg/min (Dalla Man Vmx * X), with two changes:
 * - Randle effect: fatty acids above the overnight level blunt it. Bjorkman & Eriksson 1985:
 *   after a 60 h fast insulin-stimulated disposal fell 45% (4.0 vs 7.6 mg/kg/min at ~73 µU/mL).
 * - Below-basal insulin (X < 0) lowers uptake as in Dalla Man, but by at most
 *   BELOW_BASAL_FLOOR of Vm0: resting uptake runs mostly on transporters that do not need
 *   insulin (GLUT1), and Dalla Man was fitted to meals, not to multi-day fasts.
 */
export function insulinDrivenVm(blood: BloodReading) {
  const X = blood.insulinActionPmolPerL;
  if (X <= 0) return Math.max(dm.Vmx * X, -BELOW_BASAL_FLOOR * dm.Vm0);
  return (dm.Vmx * X) / (1 + RANDLE * fattyAcidExcess(blood));
}

/** Fatty acids above the overnight level, as a fraction of it (0 when at or below). */
const fattyAcidExcess = (blood: BloodReading) => Math.max(0, blood.fattyAcidsMmolPerL / FASTING_FFA_MMOL_PER_L - 1);
/** Strength of the Randle effect. Calibrated on Bjorkman 1985. */
const RANDLE = 0.5;
/** Most that below-basal insulin can cut resting uptake, as a share of Vm0. Estimate. */
const BELOW_BASAL_FLOOR = 0.1;
/** Share of insulin-stimulated uptake stored. Applied to the stimulated part only, so ~35% of the total after a load (Kelley 1988). */
const STORE_SHARE = 0.3;
/** Share of uptake released as lactate (Kelley 1988). */
const LACTATE_SHARE = 0.15;
/**
 * Lactate taken up and burned by muscle and heart, L of blood cleared per kg per min.
 * Set so that, with the liver's uptake, about half of lactate is burned and the overnight
 * level is ~0.8 mmol/L. Estimate.
 */
const TISSUE_LACTATE_CLEARANCE_L_PER_KG_MIN = 0.0024;
/** Muscle ketone uptake, mmol/min per mmol/L. Estimate. */
const MUSCLE_KETONE_CLEARANCE = 0.25;
