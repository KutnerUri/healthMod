// Standalone Dalla Man 2007 solver (RK4), salvaged from the earlier sugar-sim project.
// Used only as a regression reference: the organ model must reproduce it.
// Change from the original: gastric emptying constants a and c are computed from the dose
// (5 / (2·D·(1-b)) and 5 / (2·D·d), Dalla Man 2006) instead of fixed numbers.
// Dalla Man, Rizza and Cobelli (2007), Table I, normal subject.
// https://doi.org/10.1109/TBME.2007.893506
const glucose = { volumeDlKg: 1.88, k1: .065, k2: .079, renalRate: .0005, renalThresholdMgKg: 339 };
const insulin = { volumeLKg: .05, m1: .190, m2: .484, m4: .194, m5: .0304, m6: .6471, basalExtraction: .6 };
const gut = { maxEmptying: .0558, minEmptying: .008, grinding: .0558, absorption: .057, available: .9,
  b: .82, d: .010 };
const production = { kp1: 2.70, kp2: .0021, kp3: .009, kp4: .0618, ki: .0079 };
const utilization = { cns: 1, basalMaximum: 2.50, insulinGain: .047, halfSaturationMgKg: 225.59, insulinDelay: .0331 };
const secretion = { dynamicGain: 2.30, delay: .050, staticGain: .11, portalTransfer: .5 };

export const referenceWeightKg = 78;

const basalSecretion = (insulin.m6 - insulin.basalExtraction) / insulin.m5; // Eq. 6
const basalPortalInsulin = basalSecretion / secretion.portalTransfer; // Eq. 23
const plasmaOutflow = insulin.m2 + insulin.m4;
const basalPlasmaInsulin = basalSecretion / (insulin.m4 + plasmaOutflow * insulin.basalExtraction / (1 - insulin.basalExtraction));
const basalLiverInsulin = plasmaOutflow * basalPlasmaInsulin / insulin.m1;
const basalInsulin = basalPlasmaInsulin / insulin.volumeLKg;

// Eliminate plasma glucose from the basal balances (2), (12), (20) and (21).
// Solving for tissue glucose gives a quadratic with exactly one positive root.
const glucoseBudget = production.kp1 - production.kp3 * basalInsulin
  - production.kp4 * basalPortalInsulin - utilization.cns;
const quadraticA = production.kp2 * glucose.k2 / glucose.k1;
const quadraticB = quadraticA * utilization.halfSaturationMgKg
  + (1 + production.kp2 / glucose.k1) * utilization.basalMaximum - glucoseBudget;
const quadraticC = -glucoseBudget * utilization.halfSaturationMgKg;
const basalTissueGlucose = -2 * quadraticC / (quadraticB + Math.sqrt(quadraticB ** 2 - 4 * quadraticA * quadraticC));
const basalTissueUptake = utilization.basalMaximum * basalTissueGlucose
  / (utilization.halfSaturationMgKg + basalTissueGlucose);
const basalPlasmaGlucose = (glucose.k2 * basalTissueGlucose + basalTissueUptake) / glucose.k1;

export const basalState = {
  plasmaGlucoseMgKg: basalPlasmaGlucose,
  tissueGlucoseMgKg: basalTissueGlucose,
  plasmaInsulinPmolKg: basalPlasmaInsulin,
  liverInsulinPmolKg: basalLiverInsulin,
  portalPmolKg: basalPortalInsulin,
  delayedSecretion: 0,
  firstInsulinDelay: basalInsulin,
  secondInsulinDelay: basalInsulin,
  remoteInsulin: 0,
};

export const glucoseConcentration = (massMgKg: number) => massMgKg / glucose.volumeDlKg;
export const insulinConcentration = (massPmolKg: number) => massPmolKg / insulin.volumeLKg;

type DigestivePools = { solidMg: number; liquidMg: number; gutMg: number };

// Eq. 13 and nonlinear emptying from the companion paper, Eq. 8.
export function digestionRates({ solidMg, liquidMg, gutMg }: DigestivePools, mealMg: number) {
  const stomachMg = solidMg + liquidMg;
  const a = 5 / (2 * mealMg * (1 - gut.b)), c = 5 / (2 * mealMg * gut.d);
  const emptying = gut.minEmptying + (gut.maxEmptying - gut.minEmptying) / 2 * (
    Math.tanh(a * (stomachMg - gut.b * mealMg)) - Math.tanh(c * (stomachMg - gut.d * mealMg)) + 2
  );
  const ground = gut.grinding * solidMg;
  const emptied = emptying * liquidMg;
  const absorbed = gut.absorption * gutMg;
  return { solidMg: -ground, liquidMg: ground - emptied, gutMg: emptied - absorbed,
    appearance: gut.available * absorbed / referenceWeightKg };
}

// Eqs. 23-26.
export function secretionRates(glucoseMgDl: number, glucoseSlope: number, basalMgDl: number,
  portalPmolKg: number, delayedSecretion: number) {
  const released = secretion.portalTransfer * portalPmolKg;
  const staticTarget = Math.max(-basalSecretion, secretion.staticGain * (glucoseMgDl - basalMgDl));
  const recruited = secretion.dynamicGain * Math.max(0, glucoseSlope);
  return { secretion: released, portalPmolKg: basalSecretion + delayedSecretion + recruited - released,
    delayedSecretion: secretion.delay * (staticTarget - delayedSecretion) };
}

// Eqs. 3-5.
export function insulinRates(plasmaPmolKg: number, liverPmolKg: number, secreted: number) {
  const extraction = insulin.m6 - insulin.m5 * secreted;
  const liverClearance = insulin.m1 * extraction / (1 - extraction) * liverPmolKg;
  const liverToPlasma = insulin.m1 * liverPmolKg;
  return { extraction, liverInsulinPmolKg: secreted + insulin.m2 * plasmaPmolKg - liverToPlasma - liverClearance,
    plasmaInsulinPmolKg: liverToPlasma - plasmaOutflow * plasmaPmolKg };
}

// Eqs. 10-11.
export function productionRates(plasmaGlucoseMgKg: number, plasmaInsulinPmolL: number,
  firstInsulinDelay: number, secondInsulinDelay: number, portalPmolKg: number) {
  return {
    production: Math.max(0, production.kp1 - production.kp2 * plasmaGlucoseMgKg
      - production.kp3 * secondInsulinDelay - production.kp4 * portalPmolKg),
    firstInsulinDelay: production.ki * (plasmaInsulinPmolL - firstInsulinDelay),
    secondInsulinDelay: production.ki * (firstInsulinDelay - secondInsulinDelay),
  };
}

// Eqs. 14-19, with Kmx = 0 as fitted in the paper.
export function utilizationRates(tissueGlucoseMgKg: number, remoteInsulin: number, plasmaInsulinPmolL: number,
  basalInsulinPmolL: number) {
  const maximum = utilization.basalMaximum + utilization.insulinGain * remoteInsulin;
  const insulinDependent = maximum * tissueGlucoseMgKg / (utilization.halfSaturationMgKg + tissueGlucoseMgKg);
  return { insulinDependent, total: utilization.cns + insulinDependent,
    remoteInsulin: utilization.insulinDelay * (plasmaInsulinPmolL - basalInsulinPmolL - remoteInsulin) };
}

// Eqs. 1 and 27.
export function glucoseRates(plasmaMgKg: number, tissueMgKg: number, appearance: number, production: number,
  insulinDependentUtilization: number) {
  const netTransfer = glucose.k1 * plasmaMgKg - glucose.k2 * tissueMgKg;
  const renalExcretion = glucose.renalRate * Math.max(0, plasmaMgKg - glucose.renalThresholdMgKg);
  return {
    plasmaGlucoseMgKg: appearance + production - utilization.cns - renalExcretion - netTransfer,
    tissueGlucoseMgKg: netTransfer - insulinDependentUtilization,
    renalExcretion,
  };
}
