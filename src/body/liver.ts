import type { BloodReading, Exchange } from './blood';
import { basal, dallaMan as dm, GLUCOSE_MG_PER_MMOL_GLYCEROL, GLUCOSE_MG_PER_MMOL_LACTATE, stores } from './params';

export type LiverReport = {
  /** glucose released to blood from the liver's own production, mg */
  producedMg: number;
  /** of which newly made (gluconeogenesis), mg */
  gluconeogenesisMg: number;
  /** of which from glycogen breakdown, mg */
  fromGlycogenMg: number;
  /** absorbed glucose kept on its first pass through the liver, mg */
  firstPassMg: number;
  /** glucose other tissues could not burn, handed here to store, mg */
  tissueSurplusMg: number;
  /** glucose stored as glycogen as it is (direct pathway: first pass and tissue surplus), mg */
  directStoredMg: number;
  /** lactate taken from the blood, mmol */
  lactateInMmol: number;
  /** glucose made new (released or stored), by raw material, mg. Amino acids fill whatever lactate and glycerol do not cover. */
  newGlucoseFromLactateMg: number;
  newGlucoseFromGlycerolMg: number;
  newGlucoseFromAminoAcidsMg: number;
  /** glucose turned into fat (de novo lipogenesis) because glycogen was full, mg */
  toFatMg: number;
  /** fat made from that glucose, g */
  fatMadeG: number;
  /** glycogen change this tick, g */
  glycogenChangeG: number;
  /** fatty acids taken up, mmol */
  fattyAcidsInMmol: number;
  /** ketones made from them, mmol */
  ketonesMadeMmol: number;
  /** fatty acids packed into VLDL and sent back to fat tissue, mmol */
  fattyAcidsToFatMmol: number;
};

/**
 * Portal blood (gut and pancreas) arrives here first.
 *
 * For modelling ease the liver also does the kidneys' gluconeogenesis: all new glucose is made
 * here, as in Dalla Man's single production term. The kidneys' share (~20-25% overnight, up
 * to ~half in a long fast; Gerich 2001) is included in the numbers below.
 *
 * Insulin (Dalla Man Eqs. 3-6): the liver removes much of the insulin it receives; the share
 * falls as secretion rises.
 *
 * Glucose output: Dalla Man Eq. 10 decides how much glucose the liver wants to release
 * (less when glucose, portal insulin or delayed insulin are high). This model adds where that
 * glucose comes from, and what happens when there is too much:
 * - gluconeogenesis runs all the time (~1 mg/kg/min; Hellerstein 1997: 1.09 overnight, 1.11 at 60 h)
 * - glycogen covers the rest, but breakdown slows as the store empties
 * - when glucose falls below ~80 mg/dL, glucagon and adrenaline push output up even if insulin
 *   is still high (counter-regulation)
 * - when output is held below gluconeogenesis, the surplus is stored (indirect pathway)
 * - raw material for new glucose: lactate from the blood (Cori cycle) first, then glycerol
 *   from fat, then amino acids from protein. Lactate beyond what gluconeogenesis uses is
 *   stored as glycogen too.
 * - 1 - f of absorbed glucose is kept on its first pass (direct pathway)
 * - once glycogen is full, extra glucose becomes fat (de novo lipogenesis). Acheson 1988:
 *   significant only after glycogen stores fill, then up to ~150 g fat/day on massive overfeeding.
 *
 * Fatty acids: a share of plasma fatty acids is taken up. In a fed state most are packed into
 * VLDL and returned to fat tissue; as the fast deepens, more become ketones.
 */
export class Liver {
  readonly #kg: number;
  /** insulin in the liver, pmol (Dalla Man Il, per kg there) */
  #insulinPmol: number;
  /** delayed insulin signals for glucose production, pmol/L (Dalla Man I1 and Id) */
  #insulinDelay1 = basal.Ib;
  #insulinDelay2 = basal.Ib;
  glycogenG: number = stores.liverGlycogenOvernightG;
  /**
   * 0 fed to 1 adapted to fasting. Builds over about a day (more gluconeogenic and ketogenic
   * enzymes, more glucagon) and fades within hours of eating.
   */
  fastAdaptation = 0;

  constructor(weightKg: number) {
    this.#kg = weightKg;
    this.#insulinPmol = basal.Ilb * weightKg;
  }

  /**
   * @param portal glucose absorbed from the gut and insulin from the pancreas this tick
   * @param portalInsulinPmol insulin currently in the portal vein
   * @param glycerolMmol glycerol released by fat tissue this tick
   * @param tissueSurplusMg glucose other tissues took up beyond what the body could burn, to store
   */
  process(
    portal: { glucoseMg: number; insulinPmol: number },
    portalInsulinPmol: number,
    glycerolMmol: number,
    tissueSurplusMg: number,
    blood: BloodReading,
    minutes: number,
  ): { toBlood: Exchange; report: LiverReport } {
    const kg = this.#kg;

    // --- insulin ---------------------------------------------------------------------------
    const secretionPerKg = portal.insulinPmol / kg / minutes; // Dalla Man S, pmol/kg/min
    const extraction = dm.m6 - dm.m5 * secretionPerKg;
    const m3 = (extraction * dm.m1) / (1 - extraction);
    const releasedPmol = dm.m1 * this.#insulinPmol * minutes;
    const takenUpPmol = dm.m2 * blood.insulinPmol * minutes;
    this.#insulinPmol += portal.insulinPmol + takenUpPmol - releasedPmol - m3 * this.#insulinPmol * minutes;
    const I = blood.insulinPmolPerL;
    this.#insulinDelay1 += dm.ki * (I - this.#insulinDelay1) * minutes;
    this.#insulinDelay2 += dm.ki * (this.#insulinDelay1 - this.#insulinDelay2) * minutes;

    // --- glucose production ----------------------------------------------------------------
    const counter = Math.min(1, Math.max(0, (COUNTER_START_MG_DL - blood.glucoseMgPerDl) / COUNTER_RANGE_MG_DL));
    const dallaManWantedPerKg = dm.kp1 - dm.kp2 * (blood.glucoseMg / kg) - dm.kp3 * this.#insulinDelay2
      - dm.kp4 * (portalInsulinPmol / kg);
    const wantedPerKg = Math.max(0, dallaManWantedPerKg, counter * COUNTER_OUTPUT * basal.EGPb);
    const gngPerKg = this.gluconeogenesisPerKg() * (1 + COUNTER_GAIN * counter);
    const g2 = this.glycogenG ** 2;
    const glycogenAvailPerKg = GLYCOGENOLYSIS_MAX * (1 + COUNTER_GAIN * counter) * g2 / (g2 + GLYCOGEN_HALF_G ** 2);
    const producedPerKg = Math.min(wantedPerKg, gngPerKg + glycogenAvailPerKg);
    const fromGlycogenPerKg = Math.max(0, producedPerKg - gngPerKg);
    const producedMg = producedPerKg * kg * minutes;
    const fromGlycogenMg = fromGlycogenPerKg * kg * minutes;
    const gluconeogenesisMg = producedMg - fromGlycogenMg;

    // --- glucose storage and raw materials --------------------------------------------------
    // Glycogen room goes first to glucose stored as it is (direct pathway: first pass and other
    // tissues' surplus), then to gluconeogenesis held back, then to spare lactate and glycerol
    // (indirect pathway). Whatever does not fit becomes fat.
    let roomMg = Math.max(0, stores.liverGlycogenMaxG - this.glycogenG) * 1000;
    const firstPassMg = (1 - dm.f) * portal.glucoseMg;
    const directMg = firstPassMg + tissueSurplusMg;
    const directStoredMg = Math.min(directMg, roomMg);
    roomMg -= directStoredMg;
    const storedIndirectMg = Math.min(Math.max(0, gngPerKg - producedPerKg) * kg * minutes, roomMg);
    roomMg -= storedIndirectMg;
    const newGlucoseMg = gluconeogenesisMg + storedIndirectMg;

    // insulin speeds up lactate uptake for glycogen (indirect pathway)
    const insulinBoost = 1 + Math.max(0, blood.insulinActionPmolPerL) / LACTATE_INSULIN_HALF_PMOL_L;
    const lactateInMmol = LIVER_LACTATE_CLEARANCE_L_PER_KG_MIN * insulinBoost * kg * blood.lactateMmolPerL * minutes;
    const lactateMg = lactateInMmol * GLUCOSE_MG_PER_MMOL_LACTATE;
    const glycerolMg = glycerolMmol * GLUCOSE_MG_PER_MMOL_GLYCEROL;
    const newGlucoseFromLactateMg = Math.min(lactateMg, newGlucoseMg);
    const newGlucoseFromGlycerolMg = Math.min(glycerolMg, newGlucoseMg - newGlucoseFromLactateMg);
    const newGlucoseFromAminoAcidsMg = newGlucoseMg - newGlucoseFromLactateMg - newGlucoseFromGlycerolMg;
    const spareMg = lactateMg + glycerolMg - newGlucoseFromLactateMg - newGlucoseFromGlycerolMg;
    const spareStoredMg = Math.min(spareMg, roomMg);
    const toFatMg = directMg - directStoredMg + spareMg - spareStoredMg;
    const intoGlycogenMg = directStoredMg + spareStoredMg;

    const glycogenChangeG = (intoGlycogenMg + storedIndirectMg - fromGlycogenMg) / 1000;
    this.glycogenG = Math.max(0, this.glycogenG + glycogenChangeG);

    // --- fatty acids to ketones ------------------------------------------------------------
    const fattyAcidsInMmol = LIVER_FFA_SHARE * FFA_CLEARANCE_PER_MIN * blood.fattyAcidsMmol * minutes;
    const target = this.fastedSignal();
    this.fastAdaptation += (target - this.fastAdaptation) * minutes
      / (target > this.fastAdaptation ? ADAPT_UP_MIN : ADAPT_DOWN_MIN);
    const ketogenicShare = KETOGENIC_MIN + (KETOGENIC_MAX - KETOGENIC_MIN) * this.fastAdaptation;
    const ketonesMadeMmol = fattyAcidsInMmol * ketogenicShare * KETONES_PER_FFA;
    const fattyAcidsToFatMmol = fattyAcidsInMmol * (1 - ketogenicShare);

    return {
      toBlood: {
        glucoseMg: portal.glucoseMg - firstPassMg + producedMg,
        insulinPmol: releasedPmol - takenUpPmol,
        fattyAcidsMmol: -fattyAcidsInMmol,
        ketonesMmol: ketonesMadeMmol,
        lactateMmol: -lactateInMmol,
      },
      report: {
        producedMg, gluconeogenesisMg, fromGlycogenMg, firstPassMg, tissueSurplusMg, directStoredMg, lactateInMmol,
        newGlucoseFromLactateMg, newGlucoseFromGlycerolMg, newGlucoseFromAminoAcidsMg, toFatMg,
        fatMadeG: (toFatMg / 1000) * FAT_G_PER_G_GLUCOSE, glycogenChangeG,
        fattyAcidsInMmol, ketonesMadeMmol, fattyAcidsToFatMmol,
      },
    };
  }

  /** Gluconeogenesis, mg/kg/min: ~1 at basal insulin, higher when insulin falls, lower when it rises. */
  gluconeogenesisPerKg() {
    const ratio = this.#insulinDelay2 / basal.Ib;
    return GNG_BASAL * (GNG_FLOOR + (1 - GNG_FLOOR) * 2 / (1 + ratio)) * (1 + GNG_FASTING_GAIN * this.fastAdaptation);
  }

  /** 0 fed to 1 fully fasted: low glycogen and low insulin switch fat use towards ketones. */
  fastedSignal() {
    const lowGlycogen = Math.max(0, 1 - this.glycogenG / KETO_GLYCOGEN_G) ** 2;
    const lowInsulin = 1 / (1 + (this.#insulinDelay2 / basal.Ib) ** 2);
    return Math.min(1, lowGlycogen * lowInsulin * 2); // x2: basal insulin (lowInsulin = 0.5) gives the full signal
  }
}

// Parameters outside Dalla Man. Estimates, calibrated in test/fasting.test.ts unless noted.

/** Gluconeogenesis at basal insulin, mg/kg/min. Hellerstein 1997: total flux 1.09 overnight. */
const GNG_BASAL = 1.0;
/** Share of gluconeogenesis that insulin cannot suppress. */
const GNG_FLOOR = 0.5;
/** Extra gluconeogenesis when fully fasting-adapted. Hellerstein 1997: ~1.42 mg/kg/min at 60 h. */
const GNG_FASTING_GAIN = 0.15;
/** Fastest glycogen breakdown, mg/kg/min. */
const GLYCOGENOLYSIS_MAX = 2.4;
/** Glycogen amount at which breakdown is halved, g. */
const GLYCOGEN_HALF_G = 40;
/** Time to build up fasting adaptation, and to lose it after eating, min. */
const ADAPT_UP_MIN = 14 * 60;
const ADAPT_DOWN_MIN = 4 * 60;
/** Glucagon response starts below ~80 mg/dL and is strong by ~60 (Cryer, hypoglycemia thresholds). */
const COUNTER_START_MG_DL = 80;
const COUNTER_RANGE_MG_DL = 20;
/** How much counter-regulation speeds up gluconeogenesis and glycogen breakdown, at full strength. */
const COUNTER_GAIN = 0.5;
/** Liver output that counter-regulation can force against insulin, as a multiple of basal output. */
const COUNTER_OUTPUT = 2;
/** Glycogen below which the liver starts turning fat into ketones, g. */
const KETO_GLYCOGEN_G = 40;
/** Share of liver fatty acids made into ketones, fed and fully fasted. */
const KETOGENIC_MIN = 0.08;
const KETOGENIC_MAX = 0.85;
/** Ketones per fatty acid: a C16 fatty acid yields up to 4; the liver burns some acetyl-CoA itself. */
const KETONES_PER_FFA = 3.5;
/** Fat made per glucose in de novo lipogenesis, g/g (~3.3 g carbohydrate per g fat; Acheson 1988). */
const FAT_G_PER_G_GLUCOSE = 0.3;

/**
 * Lactate taken up by the liver (and kidneys), L of blood cleared per kg per min. Set so the
 * Cori cycle supplies roughly a fifth of overnight glucose production (Kreisberg 1970: ~20%)
 * and the overnight level is ~0.8 mmol/L. Estimate.
 */
const LIVER_LACTATE_CLEARANCE_L_PER_KG_MIN = 0.0032;
/** Insulin action (above basal) that doubles liver lactate uptake, pmol/L. Estimate. */
const LACTATE_INSULIN_HALF_PMOL_L = 150;

/**
 * Share of plasma fatty acids cleared per minute (half-life ~2-4 min). Shared with muscle.
 * With Klein 1993's release rate it gives the overnight level of ~0.56 mmol/L.
 */
export const FFA_CLEARANCE_PER_MIN = 0.26;
/** Share of cleared fatty acids that the liver takes. Estimate. */
export const LIVER_FFA_SHARE = 0.3;
