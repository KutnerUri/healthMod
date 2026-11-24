import { Blood, sum, type BloodReading } from './blood';
import { Brain } from './brain';
import { Fat } from './fat';
import { Gut } from './gut';
import { Kidneys } from './kidneys';
import { Liver, type LiverReport } from './liver';
import { Muscle, type MuscleReport } from './muscle';
import { OtherTissues } from './other-tissues';
import { Pancreas } from './pancreas';
import { FFA_G_PER_MMOL, KCAL_PER_G_FAT, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE, reference } from './params';

/** Everything that moved during one tick. Amounts, not rates. */
export type BodyDiff = {
  minutes: number;
  absorbedMg: number;
  insulinSecretedPmol: number;
  liver: LiverReport;
  muscle: MuscleReport;
  fat: { releasedMmol: number; glucoseInMg: number; storedMmol: number };
  brain: { glucoseMg: number; ketonesMmol: number; kcal: number };
  otherTissues: { glucoseInMg: number; glucoseBurnedMg: number; kcal: number };
  kidneys: { urineGlucoseMg: number };
  /** kcal burned from each fuel */
  energy: { glucoseKcal: number; fatKcal: number; ketoneKcal: number; proteinKcal: number };
};

/**
 * The reference adult. Organs own their state; Body routes what moves between them.
 *
 * Tick order (all organs read the same blood snapshot, Body applies the sum at the end):
 *   gut → portal vein ← pancreas
 *   portal vein → liver → blood
 *   blood ↔ tissue fluid → muscle, fat
 *   blood → brain, other tissues, kidneys
 */
export class Body {
  readonly weightKg: number;
  readonly stepMinutes = 0.25;
  readonly blood: Blood;
  readonly gut = new Gut();
  readonly pancreas: Pancreas;
  readonly liver: Liver;
  readonly muscle: Muscle;
  readonly fat: Fat;
  readonly brain: Brain;
  readonly kidneys: Kidneys;
  readonly otherTissues: OtherTissues;
  minute = 0;

  constructor(weightKg = reference.weightKg) {
    this.weightKg = weightKg;
    this.blood = new Blood(weightKg);
    this.pancreas = new Pancreas(weightKg);
    this.liver = new Liver(weightKg);
    this.muscle = new Muscle(weightKg);
    this.fat = new Fat(weightKg);
    this.brain = new Brain(weightKg);
    this.kidneys = new Kidneys(weightKg);
    this.otherTissues = new OtherTissues(weightKg);
  }

  drinkGlucose(grams: number, emptying?: { ratePerMin: number; shape: number }) {
    this.gut.drinkGlucose(grams, emptying);
  }

  eatMixedMeal(carbGrams: number) {
    this.gut.eatMixedMeal(carbGrams);
  }

  /** Advance one step. */
  tick(): BodyDiff {
    const minutes = this.stepMinutes;
    const blood: BloodReading = this.blood.read();

    // portal vein: absorbed glucose and pancreatic insulin both go to the liver first
    const absorbed = this.gut.absorb(minutes);
    const portalInsulin = this.pancreas.secrete(blood, minutes);
    const liver = this.liver.process(
      { glucoseMg: absorbed.glucoseMg, insulinPmol: portalInsulin.insulinPmol },
      this.pancreas.portalPmolPerKg, blood, minutes,
    );

    const circulation = this.blood.circulate(minutes);
    const brain = this.brain.use(blood, minutes);
    const other = this.otherTissues.use(blood, minutes);
    const muscleDemand = this.restingKcalPerMin() * (1 - reference.proteinEnergyShare)
      - (brain.report.kcal + other.report.kcal) / minutes;
    const muscle = this.muscle.work(blood, muscleDemand, minutes);
    // the liver's fasting adaptation stands in for the fasting hormone milieu seen by fat tissue
    const fat = this.fat.exchange(blood, this.liver.fastAdaptation, minutes);
    const kidneys = this.kidneys.filter(blood, minutes);

    // fatty acids that were taken up but not burned or turned into ketones go back to fat
    const storedMmol = muscle.report.fattyAcidsToFatMmol + liver.report.fattyAcidsToFatMmol;
    this.fat.store(storedMmol);

    this.blood.apply(sum(
      liver.toBlood,
      { insulinPmol: -circulation.insulinDegradedPmol },
      circulation.toTissue,
      brain.fromBlood,
      other.fromBlood,
      muscle.fromBlood,
      fat.toBlood,
      kidneys.fromBlood,
    ), minutes);
    this.minute += minutes;

    const ketonesBurned = muscle.report.ketonesBurnedMmol + brain.report.ketonesMmol;
    return {
      minutes,
      absorbedMg: absorbed.glucoseMg,
      insulinSecretedPmol: portalInsulin.insulinPmol,
      liver: liver.report,
      muscle: muscle.report,
      fat: { ...fat.report, storedMmol },
      brain: brain.report,
      otherTissues: other.report,
      kidneys: kidneys.report,
      energy: {
        glucoseKcal: ((brain.report.glucoseMg + muscle.report.glucoseBurnedMg + other.report.glucoseBurnedMg) / 1000) * KCAL_PER_G_GLUCOSE,
        fatKcal: muscle.report.fattyAcidsBurnedMmol * FFA_G_PER_MMOL * KCAL_PER_G_FAT,
        ketoneKcal: ketonesBurned * KCAL_PER_MMOL_KETONE,
        proteinKcal: this.restingKcalPerMin() * reference.proteinEnergyShare * minutes,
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
      liverGlycogenG: this.liver.glycogenG,
      muscleGlycogenG: this.muscle.glycogenG,
      fatG: this.fat.storedG,
      gut: this.gut.snapshot(),
    };
  }
}
