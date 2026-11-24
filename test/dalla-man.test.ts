// The organ model is Dalla Man 2007 split into organs, plus stores. While stores are not
// limiting it must reproduce the published coupled model.
// Reference: standalone solver of Dalla Man et al. 2007, Table I normal subject, 1 g/kg mixed meal.
// https://doi.org/10.1109/TBME.2007.893506
import { test } from 'bun:test';
import { Body } from '../src/body/body';
import { DallaManMeal } from './reference/dalla-man-meal';
import { expectWithin, type Check } from './check';

test('organ model reproduces the published Dalla Man meal response', () => {
  const ref = new DallaManMeal(78);
  const body = new Body();
  body.eatMixedMeal(78);
  const checks: Check[] = [];
  let t = 0;
  for (const minute of [15, 30, 60, 90, 120, 180, 240, 360, 420]) {
    const r = ref.advance(minute - t);
    body.run(minute - t);
    t = minute;
    const s = body.snapshot();
    checks.push([`glucose mg/dL @${minute}`, s.glucoseMgPerDl - r.glucoseMgDl, -2, 2]);
    checks.push([`insulin pmol/L @${minute}`, s.insulinPmolPerL - r.insulinPmolL, -8, 8]);
  }
  expectWithin(checks);
});

test('overnight-fasted body holds its basal state for 3 hours', () => {
  const body = new Body();
  const start = body.snapshot();
  body.run(180);
  const end = body.snapshot();
  expectWithin([
    ['glucose drift mg/dL', end.glucoseMgPerDl - start.glucoseMgPerDl, -3, 3],
    ['insulin drift pmol/L', end.insulinPmolPerL - start.insulinPmolPerL, -3, 3],
  ]);
});
