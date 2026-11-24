/**
 * Parameters of the reference adult.
 *
 * Glucose–insulin dynamics: Dalla Man, Rizza & Cobelli (2007), "Meal simulation model of the
 * glucose-insulin system", Table I, normal subjects. https://doi.org/10.1109/TBME.2007.893506
 * The paper gives rates per kg of body weight; organs convert them with `weightKg`.
 *
 * Everything outside that paper (glycogen stores, fat, ketones, energy) is marked with its
 * source or flagged as an estimate.
 */

export const reference = {
  weightKg: 78, // Dalla Man reference subject
  /** resting energy expenditure, kcal/min (≈ 1750 kcal/day for 78 kg) */
  restingKcalPerMin: 1.21,
  /** share of resting energy from protein oxidation (not modelled as a store) */
  proteinEnergyShare: 0.15,
};

/** Dalla Man 2007, Table I (normal). Units per kg body weight. */
export const dallaMan = {
  // glucose kinetics
  VG: 1.88, // dL/kg, glucose distribution volume (plasma + rapidly equilibrating tissues)
  k1: 0.065, // 1/min, plasma → slow tissue pool
  k2: 0.079, // 1/min, slow tissue pool → plasma
  // insulin kinetics
  VI: 0.05, // L/kg
  m1: 0.19, // 1/min, liver → plasma
  m2: 0.484, // 1/min, plasma → liver
  m4: 0.194, // 1/min, peripheral degradation
  m5: 0.0304, // min·kg/pmol, extraction falls with secretion
  m6: 0.6471, // hepatic extraction at zero secretion
  HEb: 0.6, // basal hepatic extraction
  // endogenous glucose production
  kp1: 2.7, // mg/kg/min, extrapolated at zero glucose and insulin
  kp2: 0.0021, // 1/min, glucose effectiveness on the liver
  kp3: 0.009, // mg/kg/min per pmol/L, delayed insulin action
  kp4: 0.0618, // mg/kg/min per pmol/kg, portal insulin action
  ki: 0.0079, // 1/min, delay of insulin action on the liver
  // utilization
  Fcns: 1, // mg/kg/min, insulin-independent uptake (brain, red cells)
  Vm0: 2.5, // mg/kg/min
  Vmx: 0.047, // mg/kg/min per pmol/L
  Km0: 225.59, // mg/kg
  p2U: 0.0331, // 1/min, delay of insulin action on tissues
  // secretion
  K: 2.3, // pmol/kg per mg/dL, response to rising glucose
  alpha: 0.05, // 1/min
  beta: 0.11, // pmol/kg/min per mg/dL
  gamma: 0.5, // 1/min, portal → liver transfer
  // renal excretion
  ke1: 0.0005, // 1/min
  ke2: 339, // mg/kg threshold
  // gut, mixed meal (Dalla Man 2006 absorption model, Table I values)
  kmax: 0.0558,
  kmin: 0.008,
  kabs: 0.057,
  f: 0.9, // fraction of absorbed glucose that reaches plasma; the rest stays in the liver
  b: 0.82,
  d: 0.01,
} as const;

/**
 * Basal (overnight-fasted) state implied by the Dalla Man parameters, per kg.
 * Solved from the steady-state conditions of the paper (Eqs. 2, 6-9, 12, 20-22).
 */
export const basal = (() => {
  const p = dallaMan;
  const Sb = (p.m6 - p.HEb) / p.m5; // pmol/kg/min, Eq. 6
  const IpoB = Sb / p.gamma; // portal insulin, pmol/kg
  const plasmaOut = p.m2 + p.m4;
  const Ipb = Sb / (p.m4 + (plasmaOut * p.HEb) / (1 - p.HEb)); // pmol/kg
  const Ilb = (plasmaOut * Ipb) / p.m1; // pmol/kg
  const Ib = Ipb / p.VI; // pmol/L
  // glucose: EGPb = Fcns + Uidb, with Uidb saturating in Gt. Solve the quadratic in Gt.
  const budget = p.kp1 - p.kp3 * Ib - p.kp4 * IpoB - p.Fcns;
  const qa = (p.kp2 * p.k2) / p.k1;
  const qb = qa * p.Km0 + (1 + p.kp2 / p.k1) * p.Vm0 - budget;
  const qc = -budget * p.Km0;
  const Gtb = (-2 * qc) / (qb + Math.sqrt(qb * qb - 4 * qa * qc));
  const Uidb = (p.Vm0 * Gtb) / (p.Km0 + Gtb);
  const Gpb = (p.k2 * Gtb + Uidb) / p.k1;
  return { Sb, IpoB, Ipb, Ilb, Ib, Gpb, Gtb, Uidb, EGPb: p.Fcns + Uidb, Gb: Gpb / p.VG };
})();

/** Glycogen, fat and ketone parameters (outside Dalla Man). */
export const stores = {
  /** Liver glycogen after an overnight fast. Taylor 1996: 207 mmol/L; Petersen 2001: 305 mmol/L × 1.46 L ≈ 72 g. */
  liverGlycogenOvernightG: 65,
  liverGlycogenMaxG: 130,
  /** Muscle glycogen ≈ 80-100 mmol/kg wet muscle × ~28 kg. Acheson 1988 caps whole-body glycogen ≈ 15 g/kg. */
  muscleGlycogenStartG: 350,
  muscleGlycogenMaxG: 600,
  fatStartG: 15000,
};

export const MG_PER_DL_PER_MMOL_GLUCOSE = 18.016;
export const PMOL_PER_UU_INSULIN = 6;
export const FFA_G_PER_MMOL = 0.27; // palmitate-like average
export const KCAL_PER_G_GLUCOSE = 3.75;
export const KCAL_PER_G_FAT = 9.4;
export const KCAL_PER_MMOL_KETONE = 0.46; // β-hydroxybutyrate ≈ 4.5 kcal/g × 0.104 g/mmol
