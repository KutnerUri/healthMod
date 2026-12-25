import { test } from 'bun:test';
import { expectWithin } from './check';
import { Body, disposalMg, total } from './scenario';

// Bookkeeping, not physiology: nothing appears or disappears.

test('glucose is conserved through a 75 g drink', () => {
  const body = new Body();
  const pool = () => body.blood.read().glucoseMg + body.blood.read().tissueGlucoseMg;
  const startPool = pool();
  body.drinkGlucose(75);
  const d = body.run(600);
  const gutLeft = (body.gut.snapshot().stomachG + body.gut.snapshot().intestineG) * 1000;
  const inMg = 75_000 - gutLeft - total(d, (x) => x.liver.firstPassMg) + total(d, (x) => x.liver.producedMg);
  const outMg = total(d, disposalMg);
  expectWithin([['glucose imbalance mg', inMg - outMg - (pool() - startPool), -5, 5]]);
});

test('fuel burned matches energy expenditure over a 24 h fast', () => {
  const body = new Body();
  const d = body.run(24 * 60);
  const burned = total(d, (x) => x.energy.glucoseKcal + x.energy.fatKcal + x.energy.ketoneKcal + x.energy.proteinKcal);
  const expected = body.restingKcalPerMin() * 24 * 60;
  const shortfall = total(d, (x) => x.muscle.shortfallKcal);
  expectWithin([
    ['burned / expenditure', burned / expected, 0.95, 1.05],
    ['uncovered demand share', shortfall / expected, 0, 0.02],
    ['fat lost g/day', 15000 - body.fat.storedG, 80, 170],
  ]);
});
