/**
 * The day or so after the simulated hours, when what is left sits in the large intestine and ferments. An
 * illustration that carries the last moment on, not a simulation.
 */
import { LENGTH, MEALS, type MealId, type Moment } from './sim';

/** `after` runs from 0 to 1 over hours 8 to 48. Fermenting comes first, and then stool. */
export const HOURS_AFTER = 40;
const stoolFrom = (meal: MealId) => (MEALS[meal].stool - 8) / HOURS_AFTER;
const STOOL_FROM = stoolFrom('whole');

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const fermenting = (after: number) => clamp(after / STOOL_FROM);
export const stooling = (after: number, meal: MealId) => clamp((after - stoolFrom(meal)) / (1 - stoolFrom(meal)));

/** `u` is how far the fermenting has come. */
export function later(moment: Moment, u: number): Moment {
  if (u <= 0) return moment;
  const last = moment.portions.reduce((most, p) => Math.max(most, p.id), 1);
  return {
    ...moment,
    stomach: 0,
    glp1: moment.glp1 * (1 - 0.4 * u),
    portions: moment.portions.map((p) => {
      // Whatever had not arrived does so first. Then it all creeps on, what left the stomach first in front.
      const place = LENGTH + 0.1 + 1.3 * (1 - p.id / last);
      const arrived = p.x + Math.max(0, place - p.x) * clamp(3 * u);
      return { ...p, x: arrived + 0.4 * u, free: p.free * (1 - u), locked: p.locked * (1 - u), fibre: p.fibre * (1 - 0.75 * u) };
    }),
  };
}

/** About when, in words. */
export function laterWords(after: number) {
  if (after >= STOOL_FROM) return '1–2 days later';
  return `About ${4 * Math.round((8 + HOURS_AFTER * after) / 4)} hours later`;
}
