const nonnegative = (x: number, _: string) => x;
import {
  basalState, digestionRates, glucoseConcentration, glucoseRates, insulinConcentration, insulinRates,
  productionRates, referenceWeightKg, secretionRates, utilizationRates,
} from './dalla-man-equations';

type State = typeof basalState & { solidMg: number; liquidMg: number; gutMg: number };
const stateFields = Object.keys({ ...basalState, solidMg: 0, liquidMg: 0, gutMg: 0 }) as (keyof State)[];
const stepMinutes = .25;
const basalGlucose = glucoseConcentration(basalState.plasmaGlucoseMgKg);
const basalInsulin = insulinConcentration(basalState.plasmaInsulinPmolKg);

function evaluate(state: State, doseMg: number) {
  const glucoseMgDl = glucoseConcentration(state.plasmaGlucoseMgKg);
  const insulinPmolL = insulinConcentration(state.plasmaInsulinPmolKg);
  const { appearance, ...digestion } = digestionRates(state, doseMg);
  const { production, ...insulinDelay } = productionRates(state.plasmaGlucoseMgKg,
    insulinPmolL, state.firstInsulinDelay, state.secondInsulinDelay, state.portalPmolKg);
  const uptake = utilizationRates(state.tissueGlucoseMgKg, state.remoteInsulin, insulinPmolL, basalInsulin);
  const glucose = glucoseRates(state.plasmaGlucoseMgKg, state.tissueGlucoseMgKg,
    appearance, production, uptake.insulinDependent);
  const { secretion, ...beta } = secretionRates(glucoseMgDl,
    glucoseConcentration(glucose.plasmaGlucoseMgKg), basalGlucose, state.portalPmolKg, state.delayedSecretion);
  const { extraction, ...insulin } = insulinRates(state.plasmaInsulinPmolKg, state.liverInsulinPmolKg, secretion);
  const slope: State = {
    ...digestion, ...insulinDelay, ...beta, ...insulin, remoteInsulin: uptake.remoteInsulin,
    plasmaGlucoseMgKg: glucose.plasmaGlucoseMgKg, tissueGlucoseMgKg: glucose.tissueGlucoseMgKg,
  };
  return { slope, sample: { glucoseMgDl, insulinPmolL, mealAppearance: appearance, endogenousProduction: production,
    utilization: uptake.total, insulinSecretion: secretion, hepaticExtraction: extraction,
    renalExcretion: glucose.renalExcretion } };
}

function offset(state: State, slope: State, minutes: number) {
  const result = { ...state };
  for (const field of stateFields) result[field] += slope[field] * minutes;
  return result;
}

/** The Table I normal subject, with one meal at minute zero. */
export class DallaManMeal {
  #state: State;
  readonly #doseMg: number;

  constructor(grams = referenceWeightKg) {
    this.#doseMg = nonnegative(1000 * grams, 'Reference meal dose in mg');
    this.#state = { ...basalState, solidMg: this.#doseMg, liquidMg: 0, gutMg: 0 };
  }

  advance(minutes: number) {
    nonnegative(minutes, 'Reference meal duration');
    if (minutes - stepMinutes === minutes && minutes > 0) throw new RangeError('Reference meal duration exceeds step precision');
    let remaining = minutes;
    while (remaining > 0) {
      const dt = Math.min(stepMinutes, remaining);
      this.#step(dt);
      remaining -= dt;
    }
    return evaluate(this.#state, this.#doseMg).sample;
  }

  #step(dt: number) {
    const state = this.#state;
    const k1 = evaluate(state, this.#doseMg).slope;
    const k2 = evaluate(offset(state, k1, dt / 2), this.#doseMg).slope;
    const k3 = evaluate(offset(state, k2, dt / 2), this.#doseMg).slope;
    const k4 = evaluate(offset(state, k3, dt), this.#doseMg).slope;
    for (const field of stateFields) {
      state[field] += dt / 6 * (k1[field] + 2 * k2[field] + 2 * k3[field] + k4[field]);
    }
  }
}
