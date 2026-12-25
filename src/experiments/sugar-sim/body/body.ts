import { Blood, sum, type BloodReading } from './blood';
import { Brain, type BrainReport } from './brain';
import { Fat, type FatReport } from './fat';
import { Gut } from './gut';
import { Kidneys, type KidneyReport } from './kidneys';
import { Liver, type LiverReport } from './liver';
import { Muscle, type MuscleReport } from './muscle';
import { OtherTissues, type OtherTissuesReport } from './other-tissues';
import { Pancreas } from './pancreas';
import {
  dallaMan as dm, energyShare, FFA_G_PER_MMOL, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_FFA, KCAL_PER_MMOL_KETONE, KCAL_PER_MMOL_LACTATE, reference,
} from './params';
import { RedCells, type RedCellsReport } from './red-cells';

/** Everything that moved during one tick. Amounts, not rates. */
export type BodyDiff = {
  minutes: number;
  /** glucose absorbed from the gut into the portal vein, mg */
  absorbedMg: number;
  /** insulin delivered by the pancreas to the liver, pmol */
  insulinSecretedPmol: number;
  liver: LiverReport;
  muscle: MuscleReport & {
    /** other organs' surplus glucose the liver had no room for, stored here, mg */
    surplusStoredMg: number;
  };
  fat: FatReport & {
    /** fatty acids muscle and liver sent back to be re-stored, mmol */
    restoredMmol: number;
  };
  brain: BrainReport;
  redCells: RedCellsReport;
  otherTissues: OtherTissuesReport;
  kidneys: KidneyReport;
  /**
   * Energy burned, by the fuel the cells burned, kcal. Fat includes the energy the liver frees
   * in making ketones; protein is amino acids burned directly.
   */
  energy: { glucoseKcal: number; lactateKcal: number; fatKcal: number; ketoneKcal: number; proteinKcal: number };
  /**
   * The same energy by where the fuel came from, as indirect calorimetry reports it, kcal:
   * glucose the liver made from amino acids counts as protein, from glycerol as fat.
   */
  energyOrigin: { carbohydrateKcal: number; fatKcal: number; proteinKcal: number };
};

/**
 * The reference adult. Organs own their state; Body routes what moves between them.
 *
 * Every tick all organs read the same blood snapshot, and Body applies the sum at the end,
 * so the order they are called in does not change the result.
 *   gut -> portal vein <- pancreas
 *   portal vein -> liver -> blood
 *   blood <-> tissue fluid -> muscle, fat, other tissues
 *   blood -> brain, red cells, kidneys
 *   lactate (red cells, muscle, other tissues, fat) -> blood -> liver (back to glucose) or muscle (burned)
 *   glycerol (fat) -> liver (to glucose)
 */
export class Body {
  readonly weightKg: number;
  /** integration step, min */
  readonly stepMinutes = 0.25;
  readonly blood: Blood;
  readonly gut = new Gut();
  readonly pancreas: Pancreas;
  readonly liver: Liver;
  readonly muscle: Muscle;
  readonly fat: Fat;
  readonly brain: Brain;
  readonly redCells: RedCells;
  readonly kidneys: Kidneys;
  readonly otherTissues: OtherTissues;
  /** time since the start, min */
  minute = 0;
  /** energy of the glucose the liver made from amino acids last tick, kcal/min (part of protein's share) */
  #aminoAcidGlucoseKcalPerMin = 0;

  constructor(weightKg = reference.weightKg) {
    this.weightKg = weightKg;
    this.blood = new Blood(weightKg);
    this.pancreas = new Pancreas(weightKg);
    this.liver = new Liver(weightKg);
    this.muscle = new Muscle(weightKg);
    this.fat = new Fat(weightKg);
    this.brain = new Brain(weightKg);
    this.redCells = new RedCells(weightKg);
    this.kidneys = new Kidneys(weightKg);
    this.otherTissues = new OtherTissues(weightKg);
  }

  drinkGlucose(grams: number) {
    this.gut.drinkGlucose(grams);
  }

  eatMixedMeal(carbGrams: number) {
    this.gut.eatMixedMeal(carbGrams);
  }

  /** Advance one step. */
  tick(): BodyDiff {
    const minutes = this.stepMinutes;
    const blood: BloodReading = this.blood.read();

    // Each organ covers its share of resting energy (Elia 1992). Protein supplies a fixed share:
    // partly as amino acids the liver burns, partly as glucose the liver makes from them (which
    // the tissues then burn). Muscle covers whatever the others leave.
    const restingKcalPerMin = this.restingKcalPerMin();
    const proteinKcalPerMin = restingKcalPerMin * reference.proteinEnergyShare;
    const directProteinKcalPerMin = Math.max(0, proteinKcalPerMin - this.#aminoAcidGlucoseKcalPerMin);
    const brain = this.brain.use(blood, minutes);
    const redCells = this.redCells.use(blood, minutes);
    const other = this.otherTissues.use(blood, restingKcalPerMin * energyShare.other, minutes);
    // the liver's fasting adaptation stands in for the fasting hormones that fat tissue sees
    const fat = this.fat.exchange(blood, this.liver.fastAdaptation, minutes);
    const kidneys = this.kidneys.filter(blood, minutes);
    const toTissueFluid = this.blood.exchangeWithTissueFluid(minutes);

    // portal vein: absorbed glucose and pancreatic insulin both reach the liver first
    const absorbed = this.gut.absorb(minutes);
    const portalInsulin = this.pancreas.secrete(blood, minutes);
    // Other organs' surplus glucose is stored by the liver first. What the liver has no room
    // for goes to muscle glycogen, and only after that is it turned into fat: Acheson 1988
    // found ~500 g of glycogen stored before net fat making began.
    const liverOverflowMg = Math.max(0, (1 - dm.f) * absorbed.glucoseMg + other.report.surplusToLiverMg - this.liver.roomMg);
    const surplusToMuscleMg = this.muscle.storeOverflow(Math.min(liverOverflowMg, other.report.surplusToLiverMg));
    const liver = this.liver.process(
      { glucoseMg: absorbed.glucoseMg, insulinPmol: portalInsulin.insulinPmol },
      this.pancreas.portalInsulinPmol,
      fat.report.glycerolMmol,
      other.report.surplusToLiverMg - surplusToMuscleMg,
      Math.max(0, restingKcalPerMin * energyShare.liver - directProteinKcalPerMin) * minutes,
      blood, minutes,
    );
    const fromAminoAcidsKcal = (liver.report.newGlucoseFromAminoAcidsMg / 1000) * KCAL_PER_G_GLUCOSE;
    const fromGlycerolKcal = (liver.report.newGlucoseFromGlycerolMg / 1000) * KCAL_PER_G_GLUCOSE;
    this.#aminoAcidGlucoseKcalPerMin = fromAminoAcidsKcal / minutes;

    const muscleKcalPerMin = restingKcalPerMin - directProteinKcalPerMin
      - (brain.report.kcal + other.report.kcal + liver.report.fatKcal) / minutes;
    const muscle = this.muscle.work(blood, muscleKcalPerMin, minutes);

    // fatty acids taken up but not burned or made into ketones go back to fat, plus fat made from glucose
    const restoredMmol = muscle.report.fattyAcidsToFatMmol + other.report.fattyAcidsToFatMmol + liver.report.fattyAcidsToFatMmol;
    this.fat.store(restoredMmol * FFA_G_PER_MMOL + liver.report.fatMadeG);

    this.blood.apply(sum(
      liver.toBlood,
      toTissueFluid,
      brain.fromBlood,
      redCells.toBlood,
      other.fromBlood,
      muscle.fromBlood,
      fat.toBlood,
      kidneys.fromBlood,
    ), minutes);
    this.minute += minutes;

    const energy = {
      glucoseKcal: ((brain.report.glucoseMg + muscle.report.glucoseBurnedMg + other.report.glucoseBurnedMg) / 1000) * KCAL_PER_G_GLUCOSE,
      lactateKcal: muscle.report.lactateBurnedMmol * KCAL_PER_MMOL_LACTATE,
      fatKcal: (muscle.report.fattyAcidsBurnedMmol + other.report.fattyAcidsBurnedMmol) * KCAL_PER_MMOL_FFA + liver.report.fatKcal,
      ketoneKcal: (muscle.report.ketonesBurnedMmol + other.report.ketonesBurnedMmol + brain.report.ketonesMmol) * KCAL_PER_MMOL_KETONE,
      proteinKcal: directProteinKcalPerMin * minutes,
    };
    return {
      minutes,
      absorbedMg: absorbed.glucoseMg,
      insulinSecretedPmol: portalInsulin.insulinPmol,
      liver: liver.report,
      muscle: { ...muscle.report, surplusStoredMg: surplusToMuscleMg },
      fat: { ...fat.report, restoredMmol },
      brain: brain.report,
      redCells: redCells.report,
      otherTissues: other.report,
      kidneys: kidneys.report,
      energy,
      energyOrigin: {
        carbohydrateKcal: energy.glucoseKcal + energy.lactateKcal - fromAminoAcidsKcal - fromGlycerolKcal,
        fatKcal: energy.fatKcal + energy.ketoneKcal + fromGlycerolKcal,
        proteinKcal: energy.proteinKcal + fromAminoAcidsKcal,
      },
    };
  }

  /** Advance by whole minutes, returning the per-tick diffs. */
  run(minutes: number): BodyDiff[] {
    const out: BodyDiff[] = [];
    const steps = Math.round(minutes / this.stepMinutes);
    for (let i = 0; i < steps; i++) out.push(this.tick());
    return out;
  }

  /** resting energy expenditure, kcal/min */
  restingKcalPerMin() {
    return reference.restingKcalPerMin * (this.weightKg / reference.weightKg);
  }

  snapshot() {
    const b = this.blood.read();
    return {
      minute: this.minute,
      glucoseMgPerDl: b.glucoseMgPerDl,
      insulinPmolPerL: b.insulinPmolPerL,
      fattyAcidsMmolPerL: b.fattyAcidsMmolPerL,
      ketonesMmolPerL: b.ketonesMmolPerL,
      lactateMmolPerL: b.lactateMmolPerL,
      liverGlycogenG: this.liver.glycogenG,
      muscleGlycogenG: this.muscle.glycogenG,
      fatG: this.fat.storedG,
      gut: this.gut.snapshot(),
    };
  }
}
