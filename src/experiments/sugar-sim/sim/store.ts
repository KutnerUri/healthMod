/**
 * Runs the Body in sim-time for the page: advances it, keeps history and events, notifies the view.
 * The view reads `flows` (per-minute rates averaged over the last frame) and `body` snapshots.
 */
import { Body, type BodyDiff } from '../body/body';
import { FFA_G_PER_MMOL, PMOL_PER_UU_INSULIN } from '../body/params';

export interface Sample {
  t: number;
  glucose: number; // mg/dL
  insulin: number; // µU/mL
  fattyAcids: number; // mmol/L
  ketones: number; // mmol/L
}

export interface SimEvent {
  t: number;
  emoji: string;
  label: string;
}

/** Rates in g/min (ketones in mmol/min, insulin in pmol/min) for drawing flows. */
export interface Flows {
  gutToLiver: number;
  pancreasToLiver: number; // insulin
  liverToBlood: number;
  bloodToBrain: number;
  bloodToMuscle: number;
  bloodToFat: number;
  bloodToOther: number;
  bloodToUrine: number;
  fatReleased: number; // fatty acids, fat → blood
  fatStored: number; // fatty acids re-stored plus fat made from glucose, blood → fat
  fatToMuscle: number; // fatty acids burned by muscle
  fatToOther: number; // fatty acids burned by other organs
  fatToLiver: number; // fatty acids taken by liver
  ketonesMade: number; // liver → blood
  ketonesToBrain: number;
  ketonesToMuscle: number;
  ketonesToOther: number;
  /** fat made from glucose by the liver once glycogen is full (g/min) */
  fatFromGlucose: number;
  /** Energy by the fuel the cells burn, kcal/min. Glucose includes lactate. */
  fuel: { glucose: number; fat: number; ketone: number; protein: number };
  /**
   * Energy by where the fuel came from, kcal/min, as calorimetry reports it: glucose made from
   * amino acids counts as protein, from glycerol as fat; ketones are fat.
   */
  origin: { carbs: number; fat: number; protein: number };
}

type Listener = () => void;

/** The body starts after an overnight fast: 07:00, last meal ~19:00 the day before. */
export const START_CLOCK_MIN = 7 * 60;
const START_FASTED_MIN = 12 * 60;
const SAMPLE_EVERY = 5;
const KEEP_MINUTES = 4 * 24 * 60;

export class Sim {
  body = new Body();
  flows: Flows = emptyFlows();
  history: Sample[] = [];
  events: SimEvent[] = [];
  /** simulated minutes per real second while playing */
  speed = 30;
  playing = true;
  skipUntil: number | null = null;
  lastIntakeMin = -START_FASTED_MIN;

  private listeners = new Set<Listener>();
  private carry = 0;

  constructor() {
    this.record();
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  get minute() { return this.body.minute; }
  get clockMinute() { return START_CLOCK_MIN + this.body.minute; }
  get fastingHours() { return (this.body.minute - this.lastIntakeMin) / 60; }

  reset() {
    this.body = new Body();
    this.flows = emptyFlows();
    this.history = [];
    this.events = [];
    this.skipUntil = null;
    this.lastIntakeMin = -START_FASTED_MIN;
    this.record();
    this.emit();
  }

  tick(realSeconds: number) {
    const fastForward = this.skipUntil !== null;
    if (!this.playing && !fastForward) return;
    const rate = fastForward ? 600 : this.speed;
    this.carry += Math.min(realSeconds, 0.1) * rate;
    let minutes = Math.floor(this.carry);
    if (fastForward) minutes = Math.min(minutes, this.skipUntil! - this.body.minute);
    if (minutes <= 0) return;
    this.carry -= minutes;
    const diffs: BodyDiff[] = [];
    const steps = Math.round(minutes / this.body.stepMinutes);
    for (let i = 0; i < steps; i++) {
      diffs.push(this.body.tick());
      if (Math.abs(this.body.minute % SAMPLE_EVERY) < 1e-9) this.record();
    }
    this.flows = toFlows(diffs);
    if (fastForward && this.body.minute >= this.skipUntil!) this.skipUntil = null;
    this.emit();
  }

  private record() {
    const s = this.body.snapshot();
    this.history.push({
      t: this.body.minute,
      glucose: s.glucoseMgPerDl,
      insulin: s.insulinPmolPerL / PMOL_PER_UU_INSULIN,
      fattyAcids: s.fattyAcidsMmolPerL,
      ketones: s.ketonesMmolPerL,
    });
    const cutoff = this.body.minute - KEEP_MINUTES;
    while (this.history.length && this.history[0].t < cutoff) this.history.shift();
  }

  drink(grams: number) {
    this.body.drinkGlucose(grams);
    this.lastIntakeMin = this.body.minute;
    this.events.push({ t: this.body.minute, emoji: '🥤', label: `${grams} g glucose` });
    this.emit();
  }

  skip(minutes: number) {
    this.skipUntil = (this.skipUntil ?? this.body.minute) + minutes;
    this.emit();
  }
}

function emptyFlows(): Flows {
  return {
    gutToLiver: 0, pancreasToLiver: 0, liverToBlood: 0, bloodToBrain: 0, bloodToMuscle: 0, bloodToFat: 0,
    bloodToOther: 0, bloodToUrine: 0, fatReleased: 0, fatStored: 0, fatToMuscle: 0, fatToLiver: 0,
    ketonesMade: 0, ketonesToBrain: 0, ketonesToMuscle: 0,
    fatToOther: 0, ketonesToOther: 0, fatFromGlucose: 0,
    fuel: { glucose: 0, fat: 0, ketone: 0, protein: 0 },
    origin: { carbs: 0, fat: 0, protein: 0 },
  };
}

function toFlows(diffs: BodyDiff[]): Flows {
  const f = emptyFlows();
  if (!diffs.length) return f;
  const minutes = diffs.reduce((a, d) => a + d.minutes, 0);
  const g = (mg: number) => mg / 1000;
  const ffa = (mmol: number) => mmol * FFA_G_PER_MMOL;
  for (const d of diffs) {
    f.gutToLiver += g(d.absorbedMg);
    f.pancreasToLiver += d.insulinSecretedPmol;
    f.liverToBlood += g(d.absorbedMg - d.liver.firstPassMg + d.liver.producedMg);
    f.bloodToBrain += g(d.brain.glucoseMg);
    f.bloodToMuscle += g(d.muscle.glucoseInMg);
    f.bloodToFat += g(d.fat.glucoseInMg);
    f.bloodToOther += g(d.otherTissues.glucoseInMg);
    f.bloodToUrine += g(d.kidneys.urineGlucoseMg);
    f.fatReleased += ffa(d.fat.releasedMmol);
    f.fatStored += ffa(d.fat.restoredMmol) + d.liver.fatMadeG;
    f.fatToMuscle += ffa(d.muscle.fattyAcidsBurnedMmol);
    f.fatToOther += ffa(d.otherTissues.fattyAcidsBurnedMmol);
    f.fatToLiver += ffa(d.liver.fattyAcidsInMmol);
    f.ketonesMade += d.liver.ketonesMadeMmol;
    f.ketonesToBrain += d.brain.ketonesMmol;
    f.ketonesToMuscle += d.muscle.ketonesBurnedMmol;
    f.ketonesToOther += d.otherTissues.ketonesBurnedMmol;
    f.fatFromGlucose += d.liver.fatMadeG;
    f.fuel.glucose += d.energy.glucoseKcal + d.energy.lactateKcal;
    f.fuel.fat += d.energy.fatKcal;
    f.fuel.ketone += d.energy.ketoneKcal;
    f.fuel.protein += d.energy.proteinKcal;
    f.origin.carbs += d.energyOrigin.carbohydrateKcal;
    f.origin.fat += d.energyOrigin.fatKcal;
    f.origin.protein += d.energyOrigin.proteinKcal;
  }
  const perMin = <T extends object>(o: T) => {
    for (const k of Object.keys(o) as (keyof T)[]) if (typeof o[k] === 'number') (o[k] as number) /= minutes;
  };
  perMin(f);
  perMin(f.fuel);
  perMin(f.origin);
  return f;
}
