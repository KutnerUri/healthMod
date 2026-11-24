import type { BloodReading, Exchange } from './blood';
import { dallaMan as dm } from './params';

/**
 * Kidneys lose glucose to urine only above a threshold (Dalla Man Eq. 27):
 * E = ke1 · (Gp − ke2) when plasma glucose mass exceeds ke2 (339 mg/kg ≈ 180 mg/dL).
 * Renal gluconeogenesis is part of Dalla Man's endogenous production (liver).
 */
export class Kidneys {
  readonly #kg: number;
  constructor(weightKg: number) {
    this.#kg = weightKg;
  }

  filter(blood: BloodReading, minutes: number): { fromBlood: Exchange; report: { urineGlucoseMg: number } } {
    const Gp = blood.glucoseMg / this.#kg;
    const urineGlucoseMg = Math.max(0, dm.ke1 * (Gp - dm.ke2)) * this.#kg * minutes;
    return { fromBlood: { glucoseMg: -urineGlucoseMg }, report: { urineGlucoseMg } };
  }
}
