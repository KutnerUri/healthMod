import { describe, expect, test } from 'bun:test';
import { momentAt } from './flow';
import { MINUTES, simulate } from './sim';

const run = simulate('whole');
const energy = (minute: number) => momentAt(run, minute).portions.reduce((all, p) => all + p.free + p.locked, 0);

describe('between the minutes', () => {
  test('whole minutes are the simulation itself', () => expect(momentAt(run, 90)).toBe(run[90]));
  test('nothing jumps, even as a portion leaves the stomach', () => {
    // A portion is about 10 kcal, so a jump would show as a step of that size.
    for (let t = 0; t < MINUTES; t += 0.1) expect(Math.abs(energy(t + 0.1) - energy(t))).toBeLessThan(2);
  });
});
