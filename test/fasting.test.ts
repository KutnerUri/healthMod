import { describe, test } from 'bun:test';
import { band, expectWithin } from './check';
import { Body, total } from './scenario';

// The model starts ~12 h after the last meal (overnight fasted).
const START_FAST_H = 12;

/** Run a fast and sample production and its sources around given fasting hours. */
function runFast(hours: number[]) {
  const body = new Body();
  const kg = body.weightKg;
  const out: Record<number, { productionMgKgMin: number; gngShare: number; s: ReturnType<Body['snapshot']> }> = {};
  for (const h of hours) {
    body.run((h - START_FAST_H) * 60 - body.minute - 30);
    const window = body.run(60); // hour centred on h
    const produced = total(window, (d) => d.liver.producedMg);
    out[h] = {
      productionMgKgMin: produced / kg / 60,
      gngShare: total(window, (d) => d.liver.gluconeogenesisMg) / produced,
      s: body.snapshot(),
    };
  }
  return out;
}

describe('fasting', () => {
  const r = runFast([14, 22, 24, 42, 60]);

  // Landau et al. 1996, healthy subjects, 2H2O method: gluconeogenesis contributed
  // 47% (14 h), 67% (22 h) and 93 ± 2% (42 h) of glucose production.
  // The 14 h and 22 h spreads are wide in the abstract; bands are ±12 points.
  // https://www.jci.org/articles/view/118803
  test('gluconeogenesis takes over glucose production (Landau 1996)', () => {
    expectWithin([
      ['GNG share @14 h', r[14].gngShare, 0.35, 0.59],
      ['GNG share @22 h', r[22].gngShare, 0.55, 0.79],
      ['GNG share @42 h', r[42].gngShare, 0.85, 0.99],
    ]);
  });

  // Hellerstein et al. 1997, stable isotopes. Overnight: production 2.19 ± 0.09 mg/kg/min.
  // 60 h: production 1.43 ± 0.06. Measured fractional GNG was 78%, but the remaining glycogen
  // input was itself recently made by gluconeogenesis: "total gluconeogenic pathway flux
  // accounted for 99 ± 2% of GP". The model has no glycogen cycling, so it is checked against 99 ± 2%.
  // Dalla Man's basal production (1.92, a different cohort) is accepted by the overnight band
  // [1.8, 2.4], which also spans Hellerstein.
  // https://www.jci.org/articles/view/119644
  test('glucose production falls in a 60 h fast (Hellerstein 1997)', () => {
    expectWithin([
      ['production @14 h mg/kg/min', r[14].productionMgKgMin, 1.8, 2.4],
      ['production @60 h mg/kg/min', r[60].productionMgKgMin, ...band(1.43, 0.06)],
      ['GNG share @60 h', r[60].gngShare, ...band(0.99, 0.02)],
    ]);
  });

  // Björkman & Eriksson 1985: a 2-3 day fast depletes liver glycogen with only a limited
  // reduction of muscle glycogen. https://www.jci.org/articles/view/111982
  test('a 60 h fast empties the liver but not the muscles (Björkman 1985)', () => {
    expectWithin([
      ['liver glycogen @60 h g', r[60].s.liverGlycogenG, 0, 10],
      ['muscle glycogen @60 h, share of start', r[60].s.muscleGlycogenG / 350, 0.85, 1.05],
    ]);
  });

  // Textbook ranges (Cahill 1970 and later fasting physiology), not a single study:
  // glucose settles around 3.5-4.4 mmol/L by day 2-3; fatty acids roughly double to ~1 mmol/L;
  // ketones are ~0.1-0.5 mmol/L at 24 h and ~1-2.5 mmol/L at 60 h.
  // Healthy people do not become hypoglycemic in a 3-day fast; glucose drifts down smoothly.
  test('glucose never dips below 60 mg/dL in a 72 h fast', () => {
    const body = new Body();
    let low = Infinity;
    for (let m = 0; m < 60 * 60; m += 10) {
      body.run(10);
      low = Math.min(low, body.snapshot().glucoseMgPerDl);
    }
    expectWithin([['lowest glucose mg/dL', low, 60, 100]]);
  });

  test('blood fuels shift from sugar to fat and ketones (textbook ranges)', () => {
    expectWithin([
      ['glucose @24 h mg/dL', r[24].s.glucoseMgPerDl, 70, 95],
      ['glucose @60 h mg/dL', r[60].s.glucoseMgPerDl, 55, 80],
      ['fatty acids @14 h mmol/L', r[14].s.fattyAcidsMmolPerL, 0.3, 0.7],
      ['fatty acids @60 h mmol/L', r[60].s.fattyAcidsMmolPerL, 0.8, 1.8],
      ['ketones @24 h mmol/L', r[24].s.ketonesMmolPerL, 0.1, 0.6],
      ['ketones @60 h mmol/L', r[60].s.ketonesMmolPerL, 1, 2.5],
    ]);
  });

  // Carlson, Snead & Campbell 1994, 6 men, 60 h fast, isotopes + indirect calorimetry:
  // fat oxidation supplied ~75% of resting energy after 60 h; glucose oxidation fell ~85%.
  // https://pubmed.ncbi.nlm.nih.gov/8017334/  (no spread in the abstract; bands are judgement)
  // Calorimetry counts glucose made from amino acids as protein and from glycerol as fat,
  // so the model's energyOrigin is compared, not the fuel the cells burned.
  test('fuel by origin: fat ~75% after 60 h, carbohydrate mostly gone (Carlson 1994)', () => {
    const body = new Body();
    const hourAt = (h: number) => {
      body.run((h - START_FAST_H) * 60 - body.minute - 60);
      const d = body.run(60);
      const all = total(d, (x) => x.energyOrigin.carbohydrateKcal + x.energyOrigin.fatKcal + x.energyOrigin.proteinKcal);
      return { carb: total(d, (x) => x.energyOrigin.carbohydrateKcal) / all, fat: total(d, (x) => x.energyOrigin.fatKcal) / all };
    };
    const overnight = hourAt(13);
    const late = hourAt(60);
    expectWithin([
      ['fat share of energy @60 h', late.fat, 0.65, 0.85],
      ['drop in carbohydrate burned 12 to 60 h', 1 - late.carb / overnight.carb, 0.7, 1.05],
    ]);
  });
});
