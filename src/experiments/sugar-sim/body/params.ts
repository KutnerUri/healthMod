/**
 * Parameters of the reference adult.
 *
 * Units: amounts are whole-body (mg, pmol, mmol, g) in organ state; Dalla Man's rates and
 * pools are per kg of body weight and organs multiply by `weightKg`. Concentrations use the
 * clinical units: glucose mg/dL, insulin pmol/L (shown as µU/mL), fatty acids and ketones mmol/L.
 *
 * Everything outside Dalla Man (glycogen, fat, ketones, energy) names its source or is marked
 * as an estimate.
 */

/** The simulated person. */
export const reference = {
  /** body weight, kg (Dalla Man reference subject) */
  weightKg: 78,
  /** resting energy expenditure, kcal/min (~1750 kcal/day for 78 kg) */
  restingKcalPerMin: 1.21,
  /** share of resting energy from protein oxidation (protein is not modelled as a store) */
  proteinEnergyShare: 0.15,
};

/**
 * Share of resting energy each organ uses. Elia 1992 (70 kg adult): liver ~21%, brain ~20%,
 * muscle ~22%, heart ~9%, kidneys ~8%, fat tissue ~4%, the rest ~16%.
 * The brain's own use comes from Dalla Man (see Brain) and muscle covers whatever is left,
 * so only the liver and the other organs are set here.
 */
export const energyShare = {
  /** liver, which also burns the protein share (amino acids are broken down there) */
  liver: 0.21,
  /** heart, kidneys, gut, skin, fat tissue and the rest */
  other: 0.37,
};

/**
 * Plasma fatty acids: share cleared per minute (half-life ~2-4 min). With Klein 1993's release
 * rate it gives the overnight level of ~0.56 mmol/L.
 */
export const FFA_CLEARANCE_PER_MIN = 0.26;
/**
 * Who takes the cleared fatty acids. What an organ takes but does not burn goes back to fat
 * tissue (as VLDL from the liver, re-esterified elsewhere). Estimate.
 */
export const FFA_UPTAKE_SHARE = { liver: 0.3, other: 0.35, muscle: 0.35 };

/**
 * Glucose-insulin model, per kg body weight. Dalla Man, Rizza & Cobelli 2007, Table I (normal),
 * "Meal simulation model of the glucose-insulin system", https://doi.org/10.1109/TBME.2007.893506
 */
export const dallaMan = {
  // glucose kinetics
  /** glucose distribution volume (plasma + fast-mixing tissues), dL/kg */
  VG: 1.88,
  /** plasma to tissue-fluid glucose transfer, 1/min */
  k1: 0.065,
  /** tissue-fluid to plasma glucose transfer, 1/min */
  k2: 0.079,
  // insulin kinetics
  /** insulin distribution volume, L/kg */
  VI: 0.05,
  /** liver to plasma insulin transfer, 1/min */
  m1: 0.19,
  /** plasma to liver insulin transfer, 1/min */
  m2: 0.484,
  /** insulin breakdown outside the liver, 1/min */
  m4: 0.194,
  /** how fast the liver's insulin extraction falls as secretion rises, min*kg/pmol */
  m5: 0.0304,
  /** liver's insulin extraction at zero secretion, share */
  m6: 0.6471,
  /** liver's insulin extraction at basal, share */
  HEb: 0.6,
  // endogenous glucose production
  /** liver glucose output extrapolated to zero glucose and insulin, mg/kg/min */
  kp1: 2.7,
  /** how much plasma glucose itself suppresses liver output, 1/min */
  kp2: 0.0021,
  /** suppression by delayed insulin, mg/kg/min per pmol/L */
  kp3: 0.009,
  /** suppression by portal insulin, mg/kg/min per pmol/kg */
  kp4: 0.0618,
  /** delay of insulin action on the liver, 1/min */
  ki: 0.0079,
  // utilization
  /** insulin-independent glucose use (brain, red cells), mg/kg/min */
  Fcns: 1,
  /** insulin-dependent uptake capacity at basal insulin, mg/kg/min */
  Vm0: 2.5,
  /** extra uptake capacity per unit of insulin action, mg/kg/min per pmol/L */
  Vmx: 0.047,
  /** tissue glucose at half-maximal uptake, mg/kg */
  Km0: 225.59,
  /** delay of insulin action on tissues, 1/min */
  p2U: 0.0331,
  // secretion
  /** extra secretion while glucose is rising, pmol/kg per mg/dL */
  K: 2.3,
  /** speed at which steady secretion follows glucose, 1/min */
  alpha: 0.05,
  /** steady secretion per glucose above basal, pmol/kg/min per mg/dL */
  beta: 0.11,
  /** portal vein to liver insulin transfer, 1/min */
  gamma: 0.5,
  // renal excretion
  /** urine glucose loss rate above threshold, 1/min */
  ke1: 0.0005,
  /** renal glucose threshold, mg/kg (~180 mg/dL) */
  ke2: 339,
  // gut, mixed meal (Dalla Man 2006 absorption model)
  /** fastest stomach emptying, 1/min */
  kmax: 0.0558,
  /** slowest stomach emptying, 1/min */
  kmin: 0.008,
  /** absorption from the small intestine, 1/min */
  kabs: 0.057,
  /** share of absorbed glucose that passes the liver into plasma; the rest is kept */
  f: 0.9,
  /** stomach-content shares at which emptying slows (b) and speeds up again (d) */
  b: 0.82,
  d: 0.01,
} as const;

/**
 * Overnight-fasted steady state implied by the Dalla Man parameters, per kg unless noted.
 * Solved from the paper's steady-state conditions (Eqs. 2, 6-9, 12, 20-22).
 */
export const basal = (() => {
  const p = dallaMan;
  const Sb = (p.m6 - p.HEb) / p.m5;
  const IpoB = Sb / p.gamma;
  const plasmaOut = p.m2 + p.m4;
  const Ipb = Sb / (p.m4 + (plasmaOut * p.HEb) / (1 - p.HEb));
  const Ilb = (plasmaOut * Ipb) / p.m1;
  const Ib = Ipb / p.VI;
  // glucose: EGPb = Fcns + Uidb, with Uidb saturating in Gt. Solve the quadratic in Gt.
  const budget = p.kp1 - p.kp3 * Ib - p.kp4 * IpoB - p.Fcns;
  const qa = (p.kp2 * p.k2) / p.k1;
  const qb = qa * p.Km0 + (1 + p.kp2 / p.k1) * p.Vm0 - budget;
  const qc = -budget * p.Km0;
  const Gtb = (-2 * qc) / (qb + Math.sqrt(qb * qb - 4 * qa * qc));
  const Uidb = (p.Vm0 * Gtb) / (p.Km0 + Gtb);
  const Gpb = (p.k2 * Gtb + Uidb) / p.k1;
  return {
    /** insulin secretion, pmol/kg/min */
    Sb,
    /** insulin in the portal vein, pmol/kg */
    IpoB,
    /** insulin in plasma, pmol/kg */
    Ipb,
    /** insulin in the liver, pmol/kg */
    Ilb,
    /** plasma insulin concentration, pmol/L */
    Ib,
    /** glucose in plasma and fast-mixing tissues, mg/kg */
    Gpb,
    /** glucose in the tissue fluid of muscle and fat, mg/kg */
    Gtb,
    /** insulin-dependent glucose uptake, mg/kg/min */
    Uidb,
    /** liver (endogenous) glucose production, mg/kg/min */
    EGPb: p.Fcns + Uidb,
    /** plasma glucose concentration, mg/dL */
    Gb: Gpb / p.VG,
  };
})();

/** Glycogen and fat stores at the start, and their limits. */
export const stores = {
  /** liver glycogen after an overnight fast, g. Petersen 2001: 305 mmol/L x 1.46 L ~ 72 g; Taylor 1996: 207 mmol/L. */
  liverGlycogenOvernightG: 65,
  /** most liver glycogen, g. Estimate. */
  liverGlycogenMaxG: 130,
  /** muscle glycogen, g: ~80-100 mmol/kg wet muscle x ~28 kg. */
  muscleGlycogenStartG: 350,
  /**
   * most muscle glycogen, g. Acheson 1988: whole-body glycogen capacity ~15 g/kg (~1170 g for
   * 78 kg) after days of carbohydrate overfeeding; muscle holds all of it but the liver's.
   */
  muscleGlycogenMaxG: 1000,
  /** body fat, g */
  fatStartG: 15000,
};

/** mg/dL of glucose per mmol/L */
export const MG_PER_DL_PER_MMOL_GLUCOSE = 18.016;
/** pmol/L of insulin per µU/mL */
export const PMOL_PER_UU_INSULIN = 6;
/** grams per mmol of fatty acid (palmitate-like average) */
export const FFA_G_PER_MMOL = 0.27;
/** energy per gram of glucose burned, kcal */
export const KCAL_PER_G_GLUCOSE = 3.75;
/** energy per gram of fat burned, kcal */
export const KCAL_PER_G_FAT = 9.4;
/** mg of glucose per mmol of lactate (two lactates make one glucose) */
export const GLUCOSE_MG_PER_MMOL_LACTATE = 90;
/** mg of glucose per mmol of glycerol (two glycerols make one glucose) */
export const GLUCOSE_MG_PER_MMOL_GLYCEROL = 90;
/** energy per mmol of lactate burned, kcal (as the glucose it came from) */
export const KCAL_PER_MMOL_LACTATE = (GLUCOSE_MG_PER_MMOL_LACTATE / 1000) * KCAL_PER_G_GLUCOSE;
/** energy per mmol of ketone (beta-hydroxybutyrate ~4.5 kcal/g x 0.104 g/mmol), kcal */
export const KCAL_PER_MMOL_KETONE = 0.46;
/** energy per mmol of fatty acid burned, kcal */
export const KCAL_PER_MMOL_FFA = FFA_G_PER_MMOL * KCAL_PER_G_FAT;
