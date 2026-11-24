import type { BloodReading, Exchange } from './blood';
import { basal, dallaMan as dm, stores } from './params';

export type LiverReport = {
  /** glucose released to blood from the liver's own production, mg */
  producedMg: number;
  /** of which made new (gluconeogenesis), mg */
  gluconeogenesisMg: number;
  /** of which from glycogen breakdown, mg */
  fromGlycogenMg: number;
  /** meal glucose kept on its first pass, mg */
  firstPassMg: number;
  /** glycogen change this tick, g */
  glycogenChangeG: number;
  /** fatty acids taken up, turned into ketones, and sent on as fat (VLDL), mmol */
  fattyAcidsInMmol: number;
  ketonesMadeMmol: number;
  fattyAcidsToFatMmol: number;
};

/**
 * Portal blood (gut + pancreas) arrives here first.
 *
 * Insulin: Dalla Man Eqs. 3–6. The liver removes a large share of the insulin it receives;
 * the share falls as secretion rises.
 *
 * Glucose output: Dalla Man Eq. 10 decides how much glucose the liver *wants* to release
 * (suppressed by glucose, portal insulin and delayed insulin). This model adds what Dalla Man
 * lacks: where that glucose comes from.
 * - gluconeogenesis runs continuously (~1 mg/kg/min; Hellerstein 1997: 1.09 overnight, 1.11 at 60 h)
 * - glycogen covers the rest, but breakdown slows as the store empties
 * - when output is suppressed below gluconeogenesis, the surplus is stored (indirect pathway)
 * - 1 − f of absorbed meal glucose is kept on its first pass (direct pathway)
 */
export class Liver {
  readonly #kg: number;
  /** insulin in the liver, pmol/kg (Dalla Man Il) */
  #insulin = basal.Ilb;
  /** delayed insulin signals for glucose production, pmol/L (Dalla Man I1, Id) */
  #insulinDelay1 = basal.Ib;
  #insulinDelay2 = basal.Ib;
  glycogenG: number = stores.liverGlycogenOvernightG;
  /** 0 fed … 1 adapted to fasting. Builds over ~a day (more gluconeogenic and ketogenic enzymes,
   * higher glucagon), fades within hours of eating. */
  fastAdaptation = 0;

  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  process(
    portal: { glucoseMg: number; insulinPmol: number },
    portalInsulinPmolPerKg: number,
    blood: BloodReading,
    minutes: number,
  ): { toBlood: Exchange; report: LiverReport } {
    const kg = this.#kg;

    // --- insulin ---------------------------------------------------------------------------
    const secretion = portal.insulinPmol / kg / minutes; // Dalla Man S, pmol/kg/min
    const extraction = dm.m6 - dm.m5 * secretion;
    const m3 = (extraction * dm.m1) / (1 - extraction);
    const plasmaInsulin = blood.insulinPmol / kg;
    const released = dm.m1 * this.#insulin; // to plasma, pmol/kg/min
    const takenUp = dm.m2 * plasmaInsulin; // from plasma
    this.#insulin += (secretion + takenUp - released - m3 * this.#insulin) * minutes;
    const I = blood.insulinPmolPerL;
    this.#insulinDelay1 += dm.ki * (I - this.#insulinDelay1) * minutes;
    this.#insulinDelay2 += dm.ki * (this.#insulinDelay1 - this.#insulinDelay2) * minutes;

    // --- glucose: first pass ---------------------------------------------------------------
    const room = Math.max(0, stores.liverGlycogenMaxG - this.glycogenG) * 1000;
    const firstPassMg = Math.min((1 - dm.f) * portal.glucoseMg, room);
    const forwardedMg = portal.glucoseMg - firstPassMg;

    // --- glucose: production ---------------------------------------------------------------
    const Gp = blood.glucoseMg / kg;
    const wantedPerKg = Math.max(0,
      dm.kp1 - dm.kp2 * Gp - dm.kp3 * this.#insulinDelay2 - dm.kp4 * portalInsulinPmolPerKg);
    // counter-regulation: glucagon and adrenaline rise within minutes when glucose falls,
    // speeding up both gluconeogenesis and glycogen breakdown
    const counter = 1 + COUNTER_GAIN * Math.min(1, Math.max(0, (COUNTER_START_MG_DL - blood.glucoseMgPerDl) / 20));
    const gngPerKg = this.gluconeogenesisPerKg() * counter;
    const g2 = this.glycogenG ** 2;
    const glycogenAvailPerKg = GLYCOGENOLYSIS_MAX * counter * g2 / (g2 + GLYCOGEN_HALF_G ** 2);
    const producedPerKg = Math.min(wantedPerKg, gngPerKg + glycogenAvailPerKg);
    const fromGlycogenPerKg = Math.max(0, producedPerKg - gngPerKg);
    // gluconeogenesis not released is stored (indirect pathway), as far as there is room
    const surplusPerKg = Math.max(0, gngPerKg - producedPerKg);
    const storedIndirectMg = Math.min(surplusPerKg * kg * minutes, Math.max(0, room - firstPassMg));
    const gluconeogenesisMg = (producedPerKg - fromGlycogenPerKg) * kg * minutes;
    const fromGlycogenMg = fromGlycogenPerKg * kg * minutes;
    const producedMg = producedPerKg * kg * minutes;

    const glycogenChangeG = (firstPassMg + storedIndirectMg - fromGlycogenMg) / 1000;
    this.glycogenG = Math.max(0, this.glycogenG + glycogenChangeG);

    // --- fatty acids → ketones -------------------------------------------------------------
    const fattyAcidsInMmol = LIVER_FFA_SHARE * FFA_CLEARANCE_PER_MIN * blood.fattyAcidsMmol * minutes;
    const target = this.fastedSignal();
    this.fastAdaptation += (target - this.fastAdaptation) * minutes
      / (target > this.fastAdaptation ? ADAPT_UP_MIN : ADAPT_DOWN_MIN);
    const ketogenicShare = KETOGENIC_MIN + (KETOGENIC_MAX - KETOGENIC_MIN) * this.fastAdaptation;
    const ketonesMadeMmol = fattyAcidsInMmol * ketogenicShare * KETONES_PER_FFA;
    const fattyAcidsToFatMmol = fattyAcidsInMmol * (1 - ketogenicShare);

    return {
      toBlood: {
        glucoseMg: forwardedMg + producedMg,
        insulinPmol: (released - takenUp) * kg * minutes,
        fattyAcidsMmol: -fattyAcidsInMmol,
        ketonesMmol: ketonesMadeMmol,
      },
      report: {
        producedMg, gluconeogenesisMg, fromGlycogenMg, firstPassMg, glycogenChangeG,
        fattyAcidsInMmol, ketonesMadeMmol, fattyAcidsToFatMmol,
      },
    };
  }

  /** Gluconeogenesis, mg/kg/min: ~1 at basal insulin, higher when insulin falls, lower when it rises. */
  gluconeogenesisPerKg() {
    const ratio = this.#insulinDelay2 / basal.Ib;
    return GNG_BASAL * (GNG_FLOOR + (1 - GNG_FLOOR) * 2 / (1 + ratio)) * (1 + GNG_FASTING_GAIN * this.fastAdaptation);
  }

  /** 0 fed … 1 fully fasted: low glycogen and low insulin switch fat burning towards ketones. */
  fastedSignal() {
    const lowGlycogen = Math.max(0, 1 - this.glycogenG / KETO_GLYCOGEN_G) ** 2;
    const lowInsulin = 1 / (1 + (this.#insulinDelay2 / basal.Ib) ** 2);
    return Math.min(1, lowGlycogen * lowInsulin * 2); // ×2: basal insulin (lowInsulin = 0.5) gives the full signal
  }

  get insulinActionPmolPerL() { return this.#insulinDelay2; }
}

// --- parameters outside Dalla Man (estimates, calibrated in test/fasting.test.ts) ----------
/** gluconeogenesis at basal insulin, mg/kg/min (Hellerstein 1997 total GNG flux 1.09 overnight) */
const GNG_BASAL = 1.0;
/** share of gluconeogenesis that insulin cannot suppress */
const GNG_FLOOR = 0.5;
/** fastest glycogen breakdown, mg/kg/min, and the glycogen amount at which it is halved, g */
const GLYCOGENOLYSIS_MAX = 2.4;
const GLYCOGEN_HALF_G = 40;
/** Hellerstein 1997: total gluconeogenic flux 1.09 overnight → ~1.42 mg/kg/min at 60 h */
const GNG_FASTING_GAIN = 0.15;
const ADAPT_UP_MIN = 14 * 60;
/** glucagon response starts below ~80 mg/dL and is strong by ~60 (Cryer, hypoglycemia thresholds) */
const COUNTER_START_MG_DL = 80;
const COUNTER_GAIN = 0.5;
const ADAPT_DOWN_MIN = 4 * 60;
/** below this glycogen level the liver starts turning fat into ketones, g */
const KETO_GLYCOGEN_G = 40;
const KETOGENIC_MIN = 0.08;
const KETOGENIC_MAX = 0.85;
/** a C16 fatty acid yields up to 4 ketone bodies; some acetyl-CoA is burned in the liver */
const KETONES_PER_FFA = 3.5;

/** Plasma fatty acids turn over in minutes (half-life ≈ 3–4 min). Shared with muscle. */
export const FFA_CLEARANCE_PER_MIN = 0.2;
export const LIVER_FFA_SHARE = 0.3;
