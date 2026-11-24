import { dallaMan as dm } from './params';

/**
 * Stomach and small intestine. Everything absorbed leaves through the portal vein to the liver.
 *
 * Two kinds of intake:
 * - glucose drinks share one stomach pool. It empties in proportion to its content
 *   (Schirra 1996, https://www.jci.org/articles/view/118411: k ~ 0.010/min for 75 g in ~300 mL),
 *   but never faster than the duodenum allows. Glucose leaves the stomach at a roughly constant
 *   2-3.3 kcal/min whatever the concentration (Brener 1983; Vist & Maughan 1995), so a large
 *   or repeated drink is spread over hours instead of arriving all at once.
 * - a mixed meal uses Dalla Man's two-compartment stomach with nonlinear emptying (2006/2007),
 *   kept so the model can be compared with the published reference trajectory.
 */
export class Gut {
  /** glucose drink still in the stomach, mg */
  #drinkMg = 0;
  #meals: Meal[] = [];
  /** glucose in the small intestine, mg (Dalla Man Qgut) */
  #intestineMg = 0;

  drinkGlucose(grams: number) {
    if (grams > 0) this.#drinkMg += grams * 1000;
  }

  eatMixedMeal(carbGrams: number) {
    if (carbGrams > 0) this.#meals.push({ doseMg: carbGrams * 1000, solidMg: carbGrams * 1000, liquidMg: 0 });
  }

  /** Move contents along and return what was absorbed into the portal vein this tick. */
  absorb(minutes: number): { glucoseMg: number } {
    const absorbedMg = dm.kabs * this.#intestineMg * minutes;

    const drinkEmptiedMg = Math.min(this.#drinkMg, Math.min(DRINK_EMPTYING_PER_MIN * this.#drinkMg, MAX_EMPTYING_MG_PER_MIN) * minutes);
    this.#drinkMg -= drinkEmptiedMg;
    let deliveredMg = drinkEmptiedMg;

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
    const stomachMg = this.#drinkMg + this.#meals.reduce((a, m) => a + m.solidMg + m.liquidMg, 0);
    return { stomachG: stomachMg / 1000, intestineG: this.#intestineMg / 1000 };
  }
}

type Meal = { doseMg: number; solidMg: number; liquidMg: number };

/** Share of the stomach's glucose emptied per minute, 1/min (Schirra 1996, 75 g). */
const DRINK_EMPTYING_PER_MIN = 0.01;
/** Fastest glucose emptying, mg/min: 3.3 kcal/min (Vist & Maughan 1995) / 3.75 kcal/g. */
const MAX_EMPTYING_MG_PER_MIN = 880;
