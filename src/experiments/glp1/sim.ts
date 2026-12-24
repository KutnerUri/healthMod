/**
 * Two meals of the same chickpeas, with whole cells or milled, on their way down a real-length gut.
 * The numbers are chosen to behave like the studies in ideas/glp1-satiety-reel.md. They are not measurements.
 * Energy is in kcal, time in minutes, distance in meters of small intestine. Knows nothing about 3D.
 */
export type MealId = 'whole' | 'milled';

/**
 * `locked` is the share of the energy that starts inside intact plant cells. `empties` is how readily it leaves the
 * stomach, and `stool` is about how many hours after the meal it turns to stool: legumes empty more slowly from the
 * stomach, and with more fibre the whole way through is a little shorter. The sizes are modest guesses in that
 * direction, see ideas/glp1-satiety-reel.md.
 */
export const MEALS: Record<MealId, { name: string; locked: number; empties: number; stool: number }> = {
  whole: { name: 'Whole chickpeas', locked: 0.8, empties: 0.8, stool: 36 },
  milled: { name: 'Milled chickpeas', locked: 0.08, empties: 1.2, stool: 44 },
};

export const ENERGY = 500;
/** Length of the small intestine, and where its upper part and duodenum end. */
export const LENGTH = 6, LOWER = 3.5, DUODENUM = 0.25;
export const MINUTES = 480;
/** One new portion leaves the stomach this often. */
const PORTION_MIN = 3;

export interface Portion {
  id: number;
  /** Meters into the small intestine. More than `LENGTH` means it is in the colon. */
  x: number;
  /** Energy ready to be taken up, and energy still inside cells. */
  free: number;
  locked: number;
  /** Fibre nobody digests, from 1 (as eaten) down as microbes ferment it. */
  fibre: number;
  /** Its share of a full portion. */
  share: number;
}

export interface Moment {
  /** Energy left in the stomach. */
  stomach: number;
  portions: readonly Portion[];
  /** Energy entering the blood, per minute. */
  uptake: number;
  /** GLP-1 above its resting level, in arbitrary units, and what the upper and lower L cells add now. */
  glp1: number;
  upper: number;
  lower: number;
  /** From 0 to 1. */
  fullness: number;
  /** How fast the stomach squeezes, compared with when nothing holds it back. */
  stomachSpeed: number;
  /** So far: energy taken up, and energy that got past the upper small intestine. */
  absorbed: number;
  reachedLower: number;
}

/** The way down slows toward the end. In meters per minute. */
const speedAt = (x: number) => (x > LENGTH ? IN_COLON : x > LENGTH - WAITS_IN ? 0.005 : 0.035 - 0.022 * Math.min(1, x / LENGTH));
/** The large intestine takes a day or so, so within these hours little gets far along it. */
const IN_COLON = 0.0025;
/** The last stretch, where contents wait at the valve before they pass into the large intestine. */
const WAITS_IN = 0.5;
/**
 * The valve lets through what has gathered in batches: first this long after the meal, then this often, for this
 * long. The times are an illustration.
 */
const OPENS = 300, EVERY = 90, OPEN = 15;
const valveOpen = (t: number) => t >= OPENS && (t - OPENS) % EVERY < OPEN;
/** How strongly L cells answer to what is taken up at `x`. Few at the top, many at the bottom. */
export const lCells = (x: number) => 0.2 + 0.8 * Math.min(1, x / LENGTH) ** 2;

const RELEASE = 0.006, UPTAKE = 0.07, FERMENT = 0.004;

export function simulate(meal: MealId): Moment[] {
  const { locked, empties } = MEALS[meal];
  const run: Moment[] = [];
  let stomach = ENERGY, waiting = 0, glp1 = 0, absorbed = 0, reachedLower = 0, next = 0;
  let portions: Portion[] = [];

  for (let t = 0; t <= MINUTES; t++) {
    // The top of the gut holds the stomach to a steady pace, and GLP-1 slows it further.
    const brake = 1 / (1 + 0.6 * glp1);
    const out = Math.min(stomach, Math.min(3.2, stomach / 45) * empties * brake);
    stomach -= out;
    waiting += out;
    if (t % PORTION_MIN === 0 && waiting > 0.3) {
      // A new list, because the moment before keeps the old one.
      portions = [...portions, { id: next++, x: 0, free: waiting * (1 - locked), locked: waiting * locked, fibre: 1, share: waiting / (3.2 * PORTION_MIN) }];
      waiting = 0;
    }

    let uptake = 0, upper = 0, lower = 0;
    portions = portions.map((p) => {
      let x = p.x + speedAt(p.x);
      // Shut, the valve holds what arrives, one behind the other. Open, it all goes through briskly.
      const place = LENGTH - 0.02 - 0.45 * (((p.id * 7) % 20) / 20);
      if (p.x <= LENGTH) x = valveOpen(t) && p.x > LENGTH - WAITS_IN ? p.x + 0.05 : Math.min(x, Math.max(p.x, place));
      const released = p.locked * RELEASE;
      let free = p.free + released;
      // The colon takes up no food energy here: its microbes ferment what arrives, slowly.
      const inColon = x > LENGTH;
      const taken = free * (inColon ? 0 : UPTAKE);
      const fermented = inColon ? (free + p.locked - released) * FERMENT : 0;
      free -= taken;
      uptake += taken;
      if (x < LOWER) upper += taken * lCells(x);
      else lower += taken * lCells(x) + fermented * 0.8;
      if (p.x < LOWER && x >= LOWER) reachedLower += p.free + p.locked;
      const keep = inColon ? 1 - FERMENT : 1;
      return { ...p, x, free: free * keep, locked: (p.locked - released) * keep, fibre: p.fibre * keep };
    });
    absorbed += uptake;
    // It rises and falls within about a quarter of an hour.
    glp1 += (0.9 * upper + 1.6 * lower - glp1) / 12;
    const fullness = 1 - Math.exp(-(stomach / 500 + 0.7 * glp1));

    run.push({ stomach, portions, uptake, glp1, upper, lower, fullness, stomachSpeed: brake, absorbed, reachedLower });
  }
  return run;
}
