import { describe, expect, test } from 'bun:test';
import { CUT, TOTAL_M, downTo } from './schematic';

describe('the straightened gut', () => {
  test('before the cut it has its real length', () => expect(downTo(TOTAL_M, 0)).toBe(TOTAL_M));
  test('the cut shortens it, and the order stays', () => {
    expect(downTo(TOTAL_M, 1)).toBeLessThan(TOTAL_M - 1.5);
    for (let m = 0.05; m <= TOTAL_M; m += 0.05) expect(downTo(m, 1)).toBeGreaterThan(downTo(m - 0.05, 1));
    expect(downTo(CUT[0], 1)).toBe(CUT[0]);
  });
});
