import { describe, expect, test } from 'bun:test';
import { glowAt, wallBroken } from './bits';
import { momentAt } from './flow';
import { MINUTES, simulate, type Moment } from './sim';

const run = simulate('whole');
const energy = (minute: number) => momentAt(run, minute).portions.reduce((all, p) => all + p.free + p.locked, 0);

describe('between the minutes', () => {
  test('whole minutes are the simulation itself', () => expect(momentAt(run, 90)).toBe(run[90]));
  test('nothing jumps, even as a portion leaves the stomach', () => {
    // A portion is about 10 kcal, so a jump would show as a step of that size.
    for (let t = 0; t < MINUTES; t += 0.1) expect(Math.abs(energy(t + 0.1) - energy(t))).toBeLessThan(2);
  });
});

describe('the glow of the wall', () => {
  test('is faint at the top and bright low down, where most L cells are', () => {
    // With the same food around them.
    const at = (x: number): Moment => ({ ...run[0], portions: [{ id: 0, x, free: 20, locked: 0, fibre: 1, share: 1 }] });
    expect(glowAt(at(0.5), 0.5)).toBeLessThan(0.45);
    expect(glowAt(at(5), 5)).toBeGreaterThan(0.9);
  });
});

describe('a cell wall', () => {
  test('stays closed in the small intestine and comes apart in the large one', () => {
    const portion = (minute: number) => run[minute].portions.find((p) => p.id === 10)!;
    expect(portion(240).x).toBeLessThan(6);
    expect(wallBroken(portion(240))).toBe(0);
    expect(wallBroken(portion(480))).toBeGreaterThan(0.6);
  });
});
