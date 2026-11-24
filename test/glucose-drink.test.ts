import { describe, test } from 'bun:test';
import { band, expectWithin } from './check';
import { Body, basalProductionMgPerKgMin, disposalMg, total } from './scenario';

describe('glucose drink', () => {
  // Kruszynska et al. 1993, healthy controls, 75 g oral glucose, dual isotope, 4 h:
  // ingested glucose reaching the circulation 54 ± 3 g; total glucose disposal 77.2 ± 2.2 g;
  // liver glucose output suppressed 49 ± 8%. Fasting glucose 5.1 ± 0.2 mmol/L.
  // https://www.jci.org/articles/view/116263
  // Studies disagree on how much of the drink reaches the circulation: Kruszynska 72% and
  // Meyer 2002 70 ± 3% (https://pubmed.ncbi.nlm.nih.gov/11788375/) vs Radziuk 1978 90 ± 4%
  // (https://pubmed.ncbi.nlm.nih.gov/651653/), which Dalla Man's f = 0.9 follows.
  // The check accepts the span of both: 48 g (Kruszynska - 2 SE) to 73.5 g (98% of 75 g).
  test('75 g: what reaches the blood, what is used, how much the liver holds back (Kruszynska 1993)', () => {
    const body = new Body();
    const kg = body.weightKg;
    const fasting = body.snapshot().glucoseMgPerDl;
    body.drinkGlucose(75);
    const d = body.run(240);
    const ingestedToBlood = total(d, (x) => x.absorbedMg - x.liver.firstPassMg) / 1000;
    const disposal = total(d, disposalMg) / 1000;
    const suppression = 1 - total(d, (x) => x.liver.producedMg) / (basalProductionMgPerKgMin * kg * 240);
    expectWithin([
      ['fasting glucose mmol/L', fasting / 18.016, ...band(5.1, 0.2)],
      ['ingested glucose reaching blood g', ingestedToBlood, 48, 73.5],
      ['glucose disposal over 4 h g', disposal, ...band(77.2, 2.2)],
      ['liver output suppression', suppression, ...band(0.49, 0.08)],
    ]);
  });

  // WHO criteria: in people with normal glucose tolerance the 2 h value is < 140 mg/dL.
  // Typical healthy peaks are 120-180 mg/dL at 30-60 min. Textbook ranges, not one study.
  test('75 g: a normal glucose tolerance curve (WHO)', () => {
    const body = new Body();
    body.drinkGlucose(75);
    let peak = 0, peakAt = 0;
    for (let m = 1; m <= 180; m++) {
      body.run(1);
      const g = body.snapshot().glucoseMgPerDl;
      if (g > peak) { peak = g; peakAt = m; }
      if (m === 120) var at2h = g;
    }
    expectWithin([
      ['peak mg/dL', peak, 120, 185],
      ['peak time min', peakAt, 25, 75],
      ['2 h glucose mg/dL', at2h!, 70, 140],
    ]);
  });

  // Petersen et al. 2001, 98 g glucose after an overnight fast, 13C-NMR: liver glycogen rose
  // linearly for 180 min then plateaued; net synthesis 16.7 ± 3.8 g, 63% by the direct pathway.
  // https://pubmed.ncbi.nlm.nih.gov/11319724/
  test('98 g: the liver stores ~17 g as glycogen (Petersen 2001)', () => {
    const body = new Body();
    const before = body.liver.glycogenG;
    body.drinkGlucose(98);
    const d = body.run(240);
    const stored = body.liver.glycogenG - before;
    const direct = total(d, (x) => x.liver.directStoredMg) / 1000;
    expectWithin([
      ['net liver glycogen gain g', stored, ...band(16.7, 3.8)],
      ['direct-pathway share', direct / stored, 0.4, 0.85],
    ]);
  });

  // Kelley et al. 1988, 1 g/kg oral glucose, forearm balance + calorimetry, 5 h:
  // muscle took up 17.9 ± 2.9 g of the oral glucose and stored 6.4 ± 2.3 g;
  // muscle fat oxidation fell ~50%.
  // https://pubmed.ncbi.nlm.nih.gov/3049676/
  test('1 g/kg: muscle takes about a quarter, stores little, burns less fat (Kelley 1988)', () => {
    const rest = new Body().run(300);
    const body = new Body();
    body.drinkGlucose(body.weightKg);
    const d = body.run(300);
    const extraUptake = (total(d, (x) => x.muscle.glucoseInMg) - total(rest, (x) => x.muscle.glucoseInMg)) / 1000;
    const extraStored = (total(d, (x) => x.muscle.glycogenStoredMg) - total(rest, (x) => x.muscle.glycogenStoredMg)) / 1000;
    const fatDrop = 1 - total(d, (x) => x.muscle.fattyAcidsBurnedMmol) / total(rest, (x) => x.muscle.fattyAcidsBurnedMmol);
    expectWithin([
      ['extra muscle glucose uptake g', extraUptake, ...band(17.9, 2.9)],
      ['extra muscle glycogen g', extraStored, ...band(6.4, 2.3)],
      ['drop in muscle fat burning', fatDrop, 0.3, 0.7],
    ]);
  });

  // Insulin after glucose suppresses fat release; plasma fatty acids fall to well under half
  // of fasting within 1-2 h and recover by ~4-5 h (e.g. Bülow 1999, figures; textbook range).
  test('75 g: blood fatty acids dip and recover', () => {
    const body = new Body();
    const fasting = body.snapshot().fattyAcidsMmolPerL;
    body.drinkGlucose(75);
    body.run(120);
    const at2h = body.snapshot().fattyAcidsMmolPerL;
    body.run(180);
    const at5h = body.snapshot().fattyAcidsMmolPerL;
    expectWithin([
      ['fatty acids at 2 h / fasting', at2h / fasting, 0.1, 0.5],
      ['fatty acids at 5 h / fasting', at5h / fasting, 0.7, 1.5],
    ]);
  });
});
