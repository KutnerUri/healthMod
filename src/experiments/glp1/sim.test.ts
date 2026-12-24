import { describe, expect, test } from 'bun:test';
import { ENERGY, MINUTES, simulate, type Moment } from './sim';

const whole = simulate('whole'), milled = simulate('milled');
const sum = (run: Moment[], of: (m: Moment) => number) => run.reduce((all, m) => all + of(m), 0);
const peakAt = (run: Moment[]) => run.reduce((best, m, t) => (m.uptake > run[best].uptake ? t : best), 0);

describe('two meals of the same chickpeas', () => {
  test('energy is not made or lost', () => {
    for (const run of [whole, milled]) {
      for (const m of run) {
        expect(m.stomach).toBeGreaterThanOrEqual(0);
        const inGut = m.portions.reduce((all, p) => all + p.free + p.locked, 0);
        // Microbes use up some in the colon, so there can be less, never more.
        expect(m.stomach + inGut + m.absorbed).toBeLessThanOrEqual(ENERGY + 1e-6);
      }
    }
  });
  test('milled is taken up mostly above the lower gut', () => expect(milled[MINUTES].reachedLower).toBeLessThan(0.08 * ENERGY));
  test('whole cells carry much more down', () => expect(whole[MINUTES].reachedLower).toBeGreaterThan(3 * milled[MINUTES].reachedLower));
  test('food does not get to the lower gut within an hour', () => expect(whole[60].reachedLower).toBe(0));
  test('GLP-1 still rises early, from the upper cells', () => expect(milled[20].glp1).toBeGreaterThan(0.1));
  test('whole gives more GLP-1 and fullness hours later', () => {
    expect(whole[240].glp1).toBeGreaterThan(1.5 * milled[240].glp1);
    expect(whole[240].fullness).toBeGreaterThan(milled[240].fullness + 0.1);
    expect(sum(whole.slice(120), (m) => m.glp1)).toBeGreaterThan(sum(milled.slice(120), (m) => m.glp1));
  });
  test('contents wait at the end of the small intestine before passing on', () => {
    const minutes = (from: number, to: number) => whole.filter((m) => m.portions.some((p) => p.id === 0 && p.x > from && p.x <= to)).length;
    expect(minutes(5.5, 6)).toBeGreaterThan(2 * minutes(4.5, 5));
  });
  test('nothing passes the valve until it opens, and then a batch does', () => {
    const through = (t: number) => whole[t].portions.filter((p) => p.x > 6).length;
    expect(through(299)).toBe(0);
    expect(through(325)).toBeGreaterThan(10);
  });
  test('whole leaves the stomach more slowly', () => {
    const half = (run: typeof whole) => run.findIndex((m) => m.stomach < 250);
    expect(half(whole)).toBeGreaterThan(half(milled) + 15);
  });
  test('milled floods the blood faster', () => {
    expect(Math.max(...milled.map((m) => m.uptake))).toBeGreaterThan(Math.max(...whole.map((m) => m.uptake)));
    expect(milled[30].uptake).toBeGreaterThan(1.5 * whole[30].uptake);
  });
  test('the stomach empties in hours', () => {
    for (const run of [whole, milled]) {
      expect(run[60].stomach).toBeGreaterThan(0.3 * ENERGY);
      expect(run[360].stomach).toBeLessThan(0.1 * ENERGY);
    }
    expect(peakAt(milled)).toBeLessThan(180);
  });
});
