import { describe, test } from 'bun:test';
import { expectWithin } from './check';
import { Body, total } from './scenario';

describe('large and repeated glucose intake', () => {
  // The stomach releases glucose at a roughly constant energy rate whatever the concentration:
  // 2.1 kcal/min (Brener 1983, Gastroenterology 85:76) to 3.3 kcal/min (Vist & Maughan 1995).
  // 3.3 kcal/min / 3.75 kcal/g = 0.88 g/min. A 300 g drink therefore takes over 5 h to empty.
  test('300 g drink empties no faster than ~3.3 kcal/min (Brener 1983, Vist & Maughan 1995)', () => {
    const body = new Body();
    body.drinkGlucose(300);
    let fastest = 0;
    for (let m = 0; m < 600; m += 10) {
      const d = body.run(10);
      fastest = Math.max(fastest, total(d, (x) => x.absorbedMg) / 10 / 1000);
    }
    const atFiveHours = new Body();
    atFiveHours.drinkGlucose(300);
    atFiveHours.run(300);
    const leftAt5h = atFiveHours.gut.snapshot().stomachG;
    expectWithin([
      ['fastest absorption g/min', fastest, 0.3, 0.9],
      ['still in stomach after 5 h g', leftAt5h, 10, 150],
    ]);
  });

  // Physiology bounds, not one study: a healthy person who drinks a lot of glucose at once
  // does not become hypoglycemic afterwards (reactive lows in healthy people rarely go below
  // ~60 mg/dL), stays well below diabetic-crisis levels, and does not burn more energy than
  // resting expenditure plus the ~10% cost of processing food (thermic effect).
  test('400 g at once: no crash afterwards, no runaway burning', () => {
    const body = new Body();
    body.drinkGlucose(400);
    let low = Infinity, high = 0, hottest = 0;
    for (let m = 0; m < 12 * 60; m += 30) {
      const d = body.run(30);
      const burned = total(d, (x) => x.energy.glucoseKcal + x.energy.fatKcal + x.energy.ketoneKcal + x.energy.proteinKcal);
      hottest = Math.max(hottest, burned / 30 / body.restingKcalPerMin());
      const g = body.snapshot().glucoseMgPerDl;
      low = Math.min(low, g);
      high = Math.max(high, g);
    }
    expectWithin([
      ['lowest glucose mg/dL', low, 60, 100],
      ['highest glucose mg/dL', high, 140, 250],
      ['peak energy burned / resting', hottest, 0.9, 1.1],
    ]);
  });

  // Acheson et al. 1988 (https://pubmed.ncbi.nlm.nih.gov/3165600/): with carbohydrate
  // overfeeding, fat made from glucose stays small until glycogen stores fill, then becomes
  // substantial (up to ~150 g fat/day at very high intakes).
  test('carbs all day: glycogen fills first, then glucose becomes fat (Acheson 1988)', () => {
    const body = new Body();
    const dayOne = [];
    for (let h = 0; h < 16; h += 2) { body.drinkGlucose(100); dayOne.push(...body.run(120)); }
    dayOne.push(...body.run(8 * 60));
    const fatAfterDayOne = body.fat.storedG;
    const dayTwo = [];
    for (let h = 0; h < 16; h += 2) { body.drinkGlucose(100); dayTwo.push(...body.run(120)); }
    dayTwo.push(...body.run(8 * 60));
    const firstHours = dayOne.slice(0, 4 * 60 * 4); // first 4 h
    expectWithin([
      ['fat made in the first 4 h g', total(firstHours, (x) => x.liver.fatMadeG), 0, 2],
      ['fat made on day two g', total(dayTwo, (x) => x.liver.fatMadeG), 20, 200],
      ['fat store change on day two g', body.fat.storedG - fatAfterDayOne, 0, 200],
      ['liver glycogen at the end g', body.liver.glycogenG, 100, 130],
    ]);
  });
});
