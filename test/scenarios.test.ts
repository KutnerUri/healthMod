import { describe, test } from 'bun:test';
import { expectWithin } from './check';
import type { BodyDiff } from '../src/body/body';
import { Body, total } from './scenario';
import { stores } from '../src/body/params';

// Bookkeeping over everyday scenarios, not physiology: whatever happens, nothing appears or
// disappears, energy burned matches energy spent, and stores stay within their limits.
// Blood.apply throws if any organ overdraws the blood, so finishing a scenario also checks that.

type Plan = { label: string; hours: number; drinks: [hour: number, grams: number][]; glucoseRange: [number, number] };

const H = 60;
const day = (d: number, h: number) => d * 24 + h;

const plans: Plan[] = [
  { label: 'overnight fast into a 3-day fast', hours: 60, drinks: [], glucoseRange: [60, 100] },
  {
    label: 'three glucose drinks a day for two days',
    hours: 48,
    drinks: [0, 1].flatMap((d) => [[day(d, 1), 75], [day(d, 6), 75], [day(d, 12), 75]] as [number, number][]),
    glucoseRange: [60, 200],
  },
  {
    label: 'small drinks back to back',
    hours: 8,
    drinks: [0, 1, 2, 3, 4, 5].map((i) => [i / 3, 25] as [number, number]),
    glucoseRange: [60, 200],
  },
  { label: 'a drink after two days of fasting', hours: 54, drinks: [[48, 75]], glucoseRange: [60, 220] },
  { label: 'one huge drink', hours: 14, drinks: [[0, 400]], glucoseRange: [60, 250] },
  {
    label: 'carbs all day for two days',
    hours: 48,
    drinks: [0, 1].flatMap((d) => [0, 2, 4, 6, 8, 10, 12, 14].map((h) => [day(d, h), 100] as [number, number])),
    glucoseRange: [60, 250],
  },
];

/** Glucose-equivalent carbohydrate in the circulation: plasma, tissue fluid and lactate, mg. */
const circulatingMg = (b: Body) => {
  const r = b.blood.read();
  return r.glucoseMg + r.tissueGlucoseMg + r.lactateMmol * 90;
};
const glycogenMg = (b: Body) => (b.liver.glycogenG + b.muscle.glycogenG) * 1000;

/**
 * Carbohydrate in: absorbed glucose, glycerol from fat, glucose made from amino acids.
 * Carbohydrate out: burned (glucose and lactate), turned into fat, kept by fat tissue, urine.
 * The difference must equal the change in glycogen and in the circulation.
 */
const carbIn = (d: BodyDiff) => d.absorbedMg + d.fat.glycerolMmol * 90 + d.liver.newGlucoseFromAminoAcidsMg;
const carbOut = (d: BodyDiff) =>
  d.brain.glucoseMg + d.muscle.glucoseBurnedMg + d.otherTissues.glucoseBurnedMg + d.muscle.lactateBurnedMmol * 90
  + d.liver.toFatMg + d.fat.glucoseKeptMg + d.kidneys.urineGlucoseMg;
const burnedKcal = (d: BodyDiff) => d.energy.glucoseKcal + d.energy.lactateKcal + d.energy.fatKcal + d.energy.ketoneKcal + d.energy.proteinKcal;

describe('everyday scenarios keep the books', () => {
  for (const plan of plans) {
    test(plan.label, () => {
      const body = new Body();
      const startCirculating = circulatingMg(body), startGlycogen = glycogenMg(body);
      const diffs: BodyDiff[] = [];
      let low = Infinity, high = 0, liverMin = Infinity, liverMax = 0, muscleMax = 0;
      const pending = [...plan.drinks].sort((a, b) => a[0] - b[0]);
      for (let m = 0; m < plan.hours * H; m += 5) {
        while (pending.length && pending[0][0] * H <= m) body.drinkGlucose(pending.shift()![1]);
        diffs.push(...body.run(5));
        const s = body.snapshot();
        low = Math.min(low, s.glucoseMgPerDl);
        high = Math.max(high, s.glucoseMgPerDl);
        liverMin = Math.min(liverMin, s.liverGlycogenG);
        liverMax = Math.max(liverMax, s.liverGlycogenG);
        muscleMax = Math.max(muscleMax, s.muscleGlycogenG);
      }
      const gutMg = (body.gut.snapshot().stomachG + body.gut.snapshot().intestineG) * 1000;
      const ingested = plan.drinks.reduce((a, [, g]) => a + g * 1000, 0);
      const carbGap = total(diffs, carbIn) - total(diffs, carbOut)
        - (glycogenMg(body) - startGlycogen) - (circulatingMg(body) - startCirculating);
      const expectedKcal = body.restingKcalPerMin() * plan.hours * H;
      expectWithin([
        ['carbohydrate imbalance g', carbGap / 1000, -0.1, 0.1],
        ['absorbed + still in gut = drunk, g', (total(diffs, (d) => d.absorbedMg) + gutMg - ingested) / 1000, -0.5, 0.5],
        ['energy burned / spent', total(diffs, burnedKcal) / expectedKcal, 0.97, 1.03],
        ['lowest glucose mg/dL', low, plan.glucoseRange[0], plan.glucoseRange[1]],
        ['highest glucose mg/dL', high, plan.glucoseRange[0], plan.glucoseRange[1]],
        ['lowest liver glycogen g', liverMin, 0, stores.liverGlycogenMaxG],
        ['highest liver glycogen g', liverMax, 0, stores.liverGlycogenMaxG + 1e-6],
        ['highest muscle glycogen g', muscleMax, 0, stores.muscleGlycogenMaxG + 1e-6],
      ]);
    });
  }
});
