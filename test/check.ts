import { expect } from 'bun:test';

/** [label, actual, min, max] - a measured outcome and the accepted range. */
export type Check = readonly [string, number, number, number];

/** Fail with every miss listed, so one run shows the whole picture. */
export function expectWithin(checks: readonly Check[]) {
  const misses = checks
    .filter(([, v, lo, hi]) => !(v >= lo && v <= hi))
    .map(([label, v, lo, hi]) => `${label}: ${v.toFixed(3)} not in ${lo}-${hi}`);
  expect(misses).toEqual([]);
}

/** mean ± 2 SE (or SD where stated) */
export const band = (mean: number, spread: number) => [mean - 2 * spread, mean + 2 * spread] as const;
