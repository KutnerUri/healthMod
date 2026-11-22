/**
 * A minimal compartment model of carbohydrate (and fat) handling in one adult.
 *
 *   food ─► stomach ─► gut ─► (portal) liver ─► blood ─► brain / other cells
 *                                   ▲   │          ├──► muscle  (insulin, or contraction)
 *                                   │   ▼          └──► fat     (insulin)
 *                            gluconeogenesis    kidney (only above ~180 mg/dL)
 *
 * Time unit: minutes. Masses: grams. Blood glucose: mg/dL. Insulin: µU/mL. Ketones: mmol/L.
 * Everything here is pure: step(state, params, dt) → new state + the fluxes used, so the
 * view can draw flows without re-deriving anything.
 */

export type Profile = 'healthy' | 'type2' | 'type1';

export interface Params {
  profile: Profile;
  weightKg: number;
  muscleKg: number; // skeletal muscle mass; sets glycogen capacity and uptake capacity
  bmrKcalDay: number;
}

export interface Meal {
  id: number;
  name: string;
  t: number; // sim minute eaten
  stomachCarb: number; // g still in stomach
  gutCarb: number; // g in small intestine, being absorbed
  fructoseFrac: number;
  emptyRate: number; // 1/min, stomach → gut
}

export interface State {
  t: number; // minutes since sim start
  glucose: number; // g of glucose in the distribution volume (blood + interstitial)
  insulin: number; // plasma insulin µU/mL
  insulinAction: number; // delayed "remote" insulin effect µU/mL-equivalent
  insulinDepot: number; // µU/mL-equivalent waiting under the skin (injected)
  liverGlycogen: number; // g
  muscleGlycogen: number; // g
  fatG: number; // g of stored body fat
  gutFat: number; // g of dietary fat being absorbed
  ketones: number; // mmol/L
  exerciseAfterglow: number; // 0..1, raised insulin-independent uptake after effort
  fastAdapt: number; // 0..1, slow shift to fat/ketone metabolism once liver glycogen is low
  meals: Meal[];
  activity: ActivityId;
  kcalIn: number;
  kcalOut: number;
}

export interface Flux {
  absorbGlucose: number; // gut → portal (glucose part) g/min
  absorbFructose: number; // gut → liver g/min
  portalToLiver: number; // glucose captured by liver on first pass
  portalToBlood: number;
  liverOut: number; // hepatic glucose output into blood
  liverOutFromGlycogen: number;
  gluconeogenesis: number;
  toBrain: number;
  toOther: number; // red cells, kidney, gut lining…
  toMuscleInsulin: number;
  toMuscleExercise: number;
  muscleGlycogenIn: number;
  muscleGlycogenBurn: number;
  toFatCells: number;
  denovoLipogenesis: number; // carbs → fat (g fat/min)
  dietFatToStore: number;
  fatBurn: number; // g fat/min oxidised
  carbBurn: number; // g carb/min oxidised
  kidneyLoss: number;
  ketoneMaking: number;
  kcalPerMin: number;
}

// ---------------------------------------------------------------------------------------------
// Foods & activities

export interface Food {
  id: string;
  name: string;
  emoji: string;
  carbs: number; // g available carbohydrate
  fructoseFrac: number; // share of carbs that is fructose (sucrose = 50%)
  fat: number;
  protein: number;
  emptyRate: number; // 1/min; fibre, starch structure & solid food slow this
  note: string;
}

export const FOODS: Food[] = [
  { id: 'soda', name: 'Soda can', emoji: '🥤', carbs: 35, fructoseFrac: 0.5, fat: 0, protein: 0, emptyRate: 0.06, note: '35 g sugar, liquid: fast' },
  { id: 'bread', name: 'White bread', emoji: '🍞', carbs: 30, fructoseFrac: 0, fat: 2, protein: 5, emptyRate: 0.035, note: '2 slices, 30 g starch' },
  { id: 'fruit', name: 'Apple', emoji: '🍎', carbs: 22, fructoseFrac: 0.6, fat: 0, protein: 0, emptyRate: 0.02, note: '22 g, fibre slows it' },
  { id: 'yam', name: 'Sweet potato', emoji: '🍠', carbs: 40, fructoseFrac: 0.1, fat: 0, protein: 3, emptyRate: 0.022, note: '200 g baked' },
  { id: 'pasta', name: 'Pasta plate', emoji: '🍝', carbs: 75, fructoseFrac: 0, fat: 10, protein: 12, emptyRate: 0.018, note: '75 g starch' },
  { id: 'oil', name: 'Olive oil', emoji: '🫒', carbs: 0, fructoseFrac: 0, fat: 28, protein: 0, emptyRate: 0.03, note: '2 tbsp: no sugar at all' },
];

export type ActivityId = 'rest' | 'walk' | 'brisk' | 'run' | 'intense';

export interface Activity {
  id: ActivityId;
  name: string;
  emoji: string;
  extraKcalMin: number; // on top of resting
  carbShare: number; // share of the extra energy paid with carbs (rest is fat)
  glycogenShare: number; // of that carb, share from the muscle's own glycogen (rest: blood glucose)
}

export const ACTIVITIES: Activity[] = [
  { id: 'rest', name: 'Rest', emoji: '🛋️', extraKcalMin: 0, carbShare: 0, glycogenShare: 0 },
  { id: 'walk', name: 'Walk', emoji: '🚶', extraKcalMin: 3, carbShare: 0.5, glycogenShare: 0.15 },
  { id: 'brisk', name: 'Brisk walk', emoji: '🥾', extraKcalMin: 5, carbShare: 0.5, glycogenShare: 0.45 },
  { id: 'run', name: 'Run', emoji: '🏃', extraKcalMin: 10, carbShare: 0.7, glycogenShare: 0.65 },
  { id: 'intense', name: 'Intervals / lifting', emoji: '🏋️', extraKcalMin: 12, carbShare: 0.9, glycogenShare: 0.85 },
];

export const activityById = (id: ActivityId) => ACTIVITIES.find((a) => a.id === id)!;

// ---------------------------------------------------------------------------------------------
// Constants (literature-ballpark, tuned so the healthy profile hits textbook curves)

const VD_DL_PER_KG = 1.6; // glucose distribution volume ≈ 0.16 L/kg
const LIVER_MAX = 100; // g glycogen
const MUSCLE_GLYCOGEN_PER_KG = 14; // g glycogen per kg muscle (≈ 400 g for 28 kg)
const BRAIN_GLUCOSE = 0.085; // g/min ≈ 120 g/day
const OTHER_GLUCOSE = 0.03; // g/min red cells, kidney medulla, gut…
const HGP_BASAL = 0.14; // g/min ≈ 2 mg/kg/min
const GNG_MAX = 0.1; // g/min ceiling for making new glucose (lactate, glycerol, amino acids)
const INSULIN_CLEAR = 0.1; // 1/min (half-life ≈ 7 min)
const INSULIN_ACTION_RATE = 0.04; // 1/min (insulin's effect lags plasma by ~25 min)
const INSULIN_MAX = 100; // µU/mL maximal steady secretion
const INSULIN_HALF_BG = 180; // mg/dL at half-max secretion
const ABSORB_RATE = 0.06; // 1/min, gut → portal vein
const KIDNEY_THRESHOLD = 180; // mg/dL
const MUSCLE_UPTAKE = 0.009; // g/min per µU/mL of insulin action at 90 mg/dL
const GASTRIC_MAX = 0.9; // g carb/min
const DEPOT_RATE = 0.015; // 1/min, injected insulin → plasma

interface ProfileTraits {
  betaCells: number; // insulin production capacity (1 = normal)
  sensitivity: number; // how strongly tissues respond to insulin (1 = normal)
}

const PROFILE: Record<Profile, ProfileTraits> = {
  healthy: { betaCells: 1, sensitivity: 1 },
  type2: { betaCells: 0.7, sensitivity: 0.25 },
  type1: { betaCells: 0.02, sensitivity: 1 },
};

export const defaultParams = (): Params => ({
  profile: 'healthy',
  weightKg: 70,
  muscleKg: 28,
  bmrKcalDay: 1650,
});

const vdDl = (p: Params) => VD_DL_PER_KG * p.weightKg; // dL (≈ 112 dL for 70 kg)
export const muscleMax = (p: Params) => MUSCLE_GLYCOGEN_PER_KG * p.muscleKg;
export const liverMax = () => LIVER_MAX;

export const bgOf = (s: State, p: Params) => (s.glucose * 1000) / vdDl(p); // mg/dL
const glucoseForBg = (bg: number, p: Params) => (bg * vdDl(p)) / 1000;

export function initialState(p: Params): State {
  // 07:00 after a normal night: liver about half full, muscles fairly full.
  return {
    t: 7 * 60,
    glucose: glucoseForBg(88, p),
    insulin: 6,
    insulinAction: 6,
    insulinDepot: 0,
    liverGlycogen: 55,
    muscleGlycogen: muscleMax(p) * 0.75,
    fatG: 15000,
    gutFat: 0,
    ketones: 0.15,
    exerciseAfterglow: 0,
    fastAdapt: 0,
    meals: [],
    activity: 'rest',
    kcalIn: 0,
    kcalOut: 0,
  };
}

let mealSeq = 0;

export function eat(s: State, food: Food): State {
  const meal: Meal = {
    id: ++mealSeq,
    name: food.name,
    t: s.t,
    stomachCarb: food.carbs,
    gutCarb: 0,
    fructoseFrac: food.fructoseFrac,
    // fat in the meal slows stomach emptying
    emptyRate: food.emptyRate / (1 + food.fat / 25),
  };
  return {
    ...s,
    meals: food.carbs > 0 ? [...s.meals, meal] : s.meals,
    gutFat: s.gutFat + food.fat,
    kcalIn: s.kcalIn + food.carbs * 4 + food.fat * 9 + food.protein * 4,
  };
}

/** Inject rapid-acting insulin (units). 1 U spread over ~12 L ≈ 83 µU/mL-equivalent. */
export function injectInsulin(s: State, units: number): State {
  return { ...s, insulinDepot: s.insulinDepot + units * 83 };
}

export const setActivity = (s: State, activity: ActivityId): State => ({ ...s, activity });

// ---------------------------------------------------------------------------------------------

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const hill = (x: number, k: number, n: number) => {
  const xn = Math.pow(Math.max(0, x), n);
  return xn / (xn + Math.pow(k, n));
};

export function step(s: State, p: Params, dt = 1): { state: State; flux: Flux } {
  const traits = PROFILE[p.profile];
  const bg = bgOf(s, p);
  const act = activityById(s.activity);
  const mMax = muscleMax(p);
  const muscleScale = p.muscleKg / 28;
  const liverRoom = clamp(1 - s.liverGlycogen / LIVER_MAX, 0, 1);
  const muscleRoom = clamp(1 - s.muscleGlycogen / mMax, 0, 1);
  const X = s.insulinAction;
  const insulinAbsent = 1 - hill(X, 1, 2); // ~0 normally, →1 in untreated type 1

  // --- Digestion ----------------------------------------------------------------------------
  let absorbGlucose = 0;
  let absorbFructose = 0;
  const meals: Meal[] = [];
  // The stomach releases at most ~1 g carbs/min in total, whatever you ate.
  const wantEmpty = s.meals.reduce((a, m) => a + m.stomachCarb * m.emptyRate, 0);
  const emptyScale = wantEmpty > GASTRIC_MAX ? GASTRIC_MAX / wantEmpty : 1;
  for (const m of s.meals) {
    const emptied = m.stomachCarb * m.emptyRate * emptyScale * dt;
    const absorbed = m.gutCarb * ABSORB_RATE * dt;
    absorbGlucose += (absorbed * (1 - m.fructoseFrac)) / dt;
    absorbFructose += (absorbed * m.fructoseFrac) / dt;
    const next = { ...m, stomachCarb: m.stomachCarb - emptied, gutCarb: m.gutCarb + emptied - absorbed };
    if (next.stomachCarb + next.gutCarb > 0.05) meals.push(next);
  }
  const dietFatToStore = s.gutFat * 0.006; // chylomicrons: slow, hours

  // --- Liver first pass -----------------------------------------------------------------------
  // Liver keeps a share of portal glucose (more when insulin is up and it has room).
  const firstPass = 0.2 + 0.25 * hill(X, 15, 2);
  const portalToLiver = absorbGlucose * firstPass * liverRoom;
  const portalToBlood = absorbGlucose - portalToLiver;
  // Fructose is handled almost entirely by the liver: glycogen if room, otherwise
  // half is exported as glucose and half becomes fat (de novo lipogenesis).
  const fructoseToGlycogen = absorbFructose * Math.min(1, liverRoom * 2);
  const fructoseSpill = absorbFructose - fructoseToGlycogen;
  const fructoseAsGlucose = fructoseSpill * 0.5;
  let denovoLipogenesis = fructoseSpill * 0.5 * 0.35; // g fat per g carb ≈ 0.35

  // --- Exercise demand ------------------------------------------------------------------------
  const exCarb = (act.extraKcalMin * act.carbShare) / 4; // g carb/min
  const glycogenAvail = s.muscleGlycogen > 5 ? 1 : s.muscleGlycogen / 5;
  const muscleGlycogenBurn = exCarb * act.glycogenShare * glycogenAvail;
  // whatever the glycogen can't cover comes from the blood (contraction-driven GLUT4, no insulin)
  const toMuscleExercise = (exCarb - muscleGlycogenBurn) * hill(bg, 50, 3) * 1.1;

  // --- Liver output (glucagon up when sugar low, insulin pushes it down, exercise pulls) ----
  const Xliver = X * traits.sensitivity;
  const insulinBrake = (1 + (6 / 14) ** 2) / (1 + (Xliver / 14) ** 2);
  const glucagonPush = 1 + 2.5 * clamp((85 - bg) / 30, 0, 1.5) + 1.5 * insulinAbsent;
  const exercisePull = toMuscleExercise * 0.95;
  const hgpDemand = HGP_BASAL * insulinBrake * glucagonPush + exercisePull;
  const glycoShare = 0.6 * s.liverGlycogen / (s.liverGlycogen + 12) + (exercisePull > 0 ? 0.25 : 0);
  const fromGlycogen = Math.min(hgpDemand * glycoShare, s.liverGlycogen / dt);
  // Without insulin, the liver (fed by muscle protein breakdown) makes far more new glucose.
  const gluconeogenesis = Math.min(hgpDemand - fromGlycogen, GNG_MAX * (1 + 1.5 * insulinAbsent));
  const liverOut = fromGlycogen + gluconeogenesis + fructoseAsGlucose;

  // --- Glucose users --------------------------------------------------------------------------
  // Brain: insulin-independent; switches partly to ketones when they're around.
  const ketoShare = 0.65 * hill(s.ketones, 2, 1.5);
  const toBrain = BRAIN_GLUCOSE * (1 - ketoShare) * clamp(bg / 70, 0, 1.15);
  const toOther = OTHER_GLUCOSE * clamp(bg / 90, 0, 2);

  // Insulin-driven uptake. Full glycogen tanks make muscle resist (less room → less uptake).
  const insulinEffect = traits.sensitivity * X;
  const muscleDrive = MUSCLE_UPTAKE * insulinEffect * (0.35 + 0.65 * Math.min(1, muscleRoom * 2.5)) * muscleScale
    * (1 + 1.5 * s.exerciseAfterglow);
  const toMuscleInsulin = muscleDrive * (bg / 90);
  const toFatCells = 0.0009 * insulinEffect * (bg / 90);
  // Liver also pulls glucose straight from blood when insulin & sugar are both high
  const liverFromBlood = 0.002 * insulinEffect * clamp((bg - 110) / 50, 0, 2) * liverRoom;

  const kidneyLoss = Math.max(0, bg - KIDNEY_THRESHOLD) * 0.0012;

  // Muscle: store insulin-delivered glucose as glycogen if room, burn the rest at rest
  // Storing needs a real insulin signal; at fasting insulin the trickle is just burned.
  const muscleGlycogenIn = toMuscleInsulin * (0.2 + 0.8 * muscleRoom) * hill(X, 12, 2);
  const muscleRestBurn = toMuscleInsulin - muscleGlycogenIn;
  // Fat cells turn glucose into the glycerol backbone / some lipogenesis
  denovoLipogenesis += toFatCells * 0.35;

  // --- Energy accounting ----------------------------------------------------------------------
  const kcalPerMin = p.bmrKcalDay / 1440 + act.extraKcalMin;
  const carbBurn = toBrain + toOther * 0.3 /* most is lactate, recycled */ + muscleRestBurn
    + muscleGlycogenBurn + toMuscleExercise;
  const fatBurn = Math.max(0, (kcalPerMin - carbBurn * 4) / 9);

  // Ketones: made by the liver from fat when insulin is low and its glycogen is gone.
  const lowInsulin = 1 / (1 + (X / 6) ** 2);
  const liverLow = (1 - Math.min(1, s.liverGlycogen / 40)) ** 2;
  const ketoDrive = Math.max(liverLow, insulinAbsent) * lowInsulin;
  const ketoneMaking = 0.03 * (fatBurn / 0.1) * lowInsulin * (0.08 * liverLow + 0.92 * s.fastAdapt)
    * (1 + 2 * insulinAbsent); // no insulin brake on fat release → runaway ketones
  const ketoneUse = 0.008 * s.ketones + ketoShare * 0.004;

  // --- Insulin --------------------------------------------------------------------------------
  // Beta cells respond to blood sugar, plus a gut "heads-up" (incretins) during absorption.
  const incretin = 1 + 0.6 * hill(absorbGlucose + absorbFructose, 0.4, 1);
  const secretion = traits.betaCells * INSULIN_CLEAR * INSULIN_MAX * hill(bg, INSULIN_HALF_BG, 4) * incretin
    * (s.activity === 'rest' || s.activity === 'walk' ? 1 : 0.6); // adrenaline damps secretion
  const fromDepot = s.insulinDepot * DEPOT_RATE;

  // --- Integrate ------------------------------------------------------------------------------
  const dGlucose = portalToBlood + liverOut - toBrain - toOther - toMuscleInsulin - toFatCells
    - liverFromBlood - toMuscleExercise - kidneyLoss;

  const afterglowTarget = act.carbShare > 0.6 ? 1 : act.carbShare > 0 ? 0.6 : 0;
  const afterglow = afterglowTarget > s.exerciseAfterglow
    ? s.exerciseAfterglow + (afterglowTarget - s.exerciseAfterglow) * 0.05 * dt
    : s.exerciseAfterglow * Math.exp(-dt / 240); // fades over a few hours

  const state: State = {
    ...s,
    t: s.t + dt,
    glucose: Math.max(0.5, s.glucose + dGlucose * dt),
    insulin: Math.max(0, s.insulin + (secretion + fromDepot - INSULIN_CLEAR * s.insulin) * dt),
    insulinAction: s.insulinAction + (s.insulin - s.insulinAction) * INSULIN_ACTION_RATE * dt,
    insulinDepot: s.insulinDepot - fromDepot * dt,
    liverGlycogen: clamp(
      s.liverGlycogen + (portalToLiver + fructoseToGlycogen + liverFromBlood - fromGlycogen) * dt,
      0, LIVER_MAX,
    ),
    muscleGlycogen: clamp(s.muscleGlycogen + (muscleGlycogenIn - muscleGlycogenBurn - 0.003 * (s.muscleGlycogen / mMax)) * dt, 0, mMax),
    fatG: s.fatG + (dietFatToStore + denovoLipogenesis - fatBurn) * dt,
    gutFat: s.gutFat - dietFatToStore * dt,
    ketones: Math.max(0.05, s.ketones + (ketoneMaking - ketoneUse) * dt),
    exerciseAfterglow: afterglow,
    // builds over ~1.5 days once the liver is low (or insulin is absent); resets quickly on eating
    fastAdapt: clamp(s.fastAdapt + (ketoDrive > s.fastAdapt ? (ketoDrive - s.fastAdapt) / 2200 : (ketoDrive - s.fastAdapt) / 180) * dt, 0, 1),
    meals,
    kcalOut: s.kcalOut + kcalPerMin * dt,
  };

  const flux: Flux = {
    absorbGlucose, absorbFructose, portalToLiver, portalToBlood,
    liverOut, liverOutFromGlycogen: fromGlycogen, gluconeogenesis,
    toBrain, toOther, toMuscleInsulin, toMuscleExercise, muscleGlycogenIn, muscleGlycogenBurn,
    toFatCells, denovoLipogenesis, dietFatToStore, fatBurn, carbBurn, kidneyLoss,
    ketoneMaking, kcalPerMin,
  };
  return { state, flux };
}
