import { describe, test } from 'bun:test';
import type { BodyDiff } from '../body/body';
import { KCAL_PER_G_FAT } from '../body/params';
import { expectWithin } from './check';
import { Body, total } from './scenario';

// Acheson et al. 1988, 3 men, metabolic balance and calorimetry. Glycogen was first emptied
// (low-carbohydrate diet and exercise), then 7 days of carbohydrate overfeeding at 3600-4900
// kcal/day, 86% carbohydrate (~780-1060 g/day):
// - glycogen capacity ~15 g/kg; ~500 g of glycogen is stored before net fat making begins
// - once glycogen is full, the excess is burned as carbohydrate (respiratory quotient above 1)
//   and made into fat: ~150 g fat/day from ~475 g carbohydrate/day
// - no high glucose before meals
// https://pubmed.ncbi.nlm.nih.gov/3165600/
// The model has no meals with protein or fat and no thermic effect of food, so it is fed
// 100 g glucose every 2 h for 16 h a day (800 g/day, ~1.7x resting energy). Bands are judgement.

type Day = { diffs: BodyDiff[]; glycogenGainG: number; preDrinkGlucose: number; fedDiffs: BodyDiff[] };

function overfeed(days: number): Day[] {
  const body = new Body();
  body.run(36 * 60); // ~2 days since the last meal: liver glycogen is gone
  const out: Day[] = [];
  for (let d = 0; d < days; d++) {
    const glycogen0 = body.liver.glycogenG + body.muscle.glycogenG;
    const preDrinkGlucose = body.snapshot().glucoseMgPerDl;
    const diffs: BodyDiff[] = [], fedDiffs: BodyDiff[] = [];
    for (let h = 0; h < 24; h++) {
      if (h <= 14 && h % 2 === 0) body.drinkGlucose(100);
      const hour = body.run(60);
      diffs.push(...hour);
      if (h >= 2 && h < 16) fedDiffs.push(...hour);
    }
    out.push({ diffs, fedDiffs, preDrinkGlucose, glycogenGainG: body.liver.glycogenG + body.muscle.glycogenG - glycogen0 });
  }
  return out;
}

const fatMadeG = (ds: BodyDiff[]) => total(ds, (d) => d.liver.fatMadeG);
const fatBurnedG = (ds: BodyDiff[]) => total(ds, (d) => d.energy.fatKcal + d.energy.ketoneKcal) / KCAL_PER_G_FAT;
const share = (ds: BodyDiff[], f: (d: BodyDiff) => number) =>
  total(ds, f) / total(ds, (d) => d.energy.glucoseKcal + d.energy.lactateKcal + d.energy.fatKcal + d.energy.ketoneKcal + d.energy.proteinKcal);

describe('carbohydrate overfeeding (Acheson 1988)', () => {
  const days = overfeed(5);
  const first = days[0], last = days[days.length - 1];

  test('glycogen fills before net fat making starts', () => {
    expectWithin([
      ['glycogen stored on day 1 g', first.glycogenGainG, 250, 600],
      ['net fat made on day 1 g', fatMadeG(first.diffs) - fatBurnedG(first.diffs), -40, 15],
      ['glycogen stored over 5 days g', days.reduce((a, d) => a + d.glycogenGainG, 0), 500, 1100],
    ]);
  });

  test('once glycogen is full, extra glucose is burned and made into fat', () => {
    expectWithin([
      ['fat made per day once full g', fatMadeG(last.diffs), 60, 200],
      ['fat made / fat burned once full (RQ > 1)', fatMadeG(last.diffs) / fatBurnedG(last.diffs), 1.5, 10],
      ['fat share of energy while drinking', share(last.fedDiffs, (d) => d.energy.fatKcal + d.energy.ketoneKcal), 0, 0.1],
      ['carbohydrate share of energy while drinking', share(last.fedDiffs, (d) => d.energy.glucoseKcal + d.energy.lactateKcal), 0.7, 0.9],
    ]);
  });

  test('no high glucose before the first drink of the day', () => {
    expectWithin(days.map((d, i) => [`glucose before day ${i + 1} mg/dL`, d.preDrinkGlucose, 65, 110] as const));
  });
});
