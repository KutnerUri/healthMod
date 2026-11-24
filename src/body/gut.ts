import { dallaMan as dm } from './params';

/**
 * Stomach + small intestine. Everything absorbed leaves through the portal vein to the liver.
 *
 * Two kinds of intake:
 * - a glucose drink: stomach retention exp(-(k·t)^shape) per dose (Schirra et al. 1996,
 *   https://www.jci.org/articles/view/118411). k ≈ 0.010/min for 75 g in ~300 mL.
 * - a mixed meal: Dalla Man's two-compartment stomach with nonlinear emptying (2006/2007),
 *   kept so the model can be compared with the published reference trajectory.
 */

type Drink = { initialMg: number; remainingMg: number; minutes: number; ratePerMin: number; shape: number };
type Meal = { doseMg: number; solidMg: number; liquidMg: number };

export const DRINK_EMPTYING = { ratePerMin: 0.01, shape: 1 };

export class Gut {
  #drinks: Drink[] = [];
  #meals: Meal[] = [];
  /** glucose in the small intestine, mg (Dalla Man Qgut) */
  #intestineMg = 0;

  drinkGlucose(grams: number, emptying = DRINK_EMPTYING) {
    if (grams > 0) this.#drinks.push({ initialMg: grams * 1000, remainingMg: grams * 1000, minutes: 0, ...emptying });
  }

  eatMixedMeal(carbGrams: number) {
    if (carbGrams > 0) this.#meals.push({ doseMg: carbGrams * 1000, solidMg: carbGrams * 1000, liquidMg: 0 });
  }

  /** Move contents along and return what was absorbed into the portal vein (mg glucose). */
  absorb(minutes: number): { glucoseMg: number } {
    const absorbedMg = dm.kabs * this.#intestineMg * minutes;
    let deliveredMg = 0;

    this.#drinks = this.#drinks.filter((d) => {
      d.minutes += minutes;
      const remaining = d.initialMg * Math.exp(-((d.ratePerMin * d.minutes) ** d.shape));
      deliveredMg += d.remainingMg - remaining;
      d.remainingMg = remaining;
      return remaining > 1;
    });

    this.#meals = this.#meals.filter((m) => {
      const stomachMg = m.solidMg + m.liquidMg;
      const a = 5 / (2 * m.doseMg * (1 - dm.b));
      const c = 5 / (2 * m.doseMg * dm.d);
      const kempt = dm.kmin + ((dm.kmax - dm.kmin) / 2)
        * (Math.tanh(a * (stomachMg - dm.b * m.doseMg)) - Math.tanh(c * (stomachMg - dm.d * m.doseMg)) + 2);
      const ground = dm.kmax * m.solidMg * minutes;
      const emptied = kempt * m.liquidMg * minutes;
      m.solidMg -= ground;
      m.liquidMg += ground - emptied;
      deliveredMg += emptied;
      return m.solidMg + m.liquidMg > 1;
    });

    this.#intestineMg += deliveredMg - absorbedMg;
    return { glucoseMg: absorbedMg };
  }

  snapshot() {
    const stomachMg = this.#drinks.reduce((a, d) => a + d.remainingMg, 0)
      + this.#meals.reduce((a, m) => a + m.solidMg + m.liquidMg, 0);
    return { stomachG: stomachMg / 1000, intestineG: this.#intestineMg / 1000 };
  }
}
