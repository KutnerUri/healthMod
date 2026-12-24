import { describe, expect, test } from 'bun:test';
import { momentAt } from './flow';
import { followed } from './follow';
import { simulate } from './sim';

const whole = simulate('whole'), milled = simulate('milled');
const at = (minute: number) => [followed('whole', momentAt(whole, minute)), followed('milled', momentAt(milled, minute))];

describe('the followed cell', () => {
  test('starts in the stomach, full', () => {
    for (const cell of at(10)) expect(cell).toEqual({ place: 'stomach', starch: 1, broken: 0 });
  });

  test('keeps much of its starch when whole, and loses it early when broken', () => {
    const [w, m] = at(100);
    expect(w.place).toBe('small intestine');
    expect(w.starch).toBeGreaterThan(0.6);
    expect(m.starch).toBeLessThan(0.15);
  });

  test('has its wall taken apart only in the large intestine', () => {
    for (const cell of at(240)) expect(cell.broken).toBe(0);
    for (const cell of at(480)) {
      expect(cell.place).toBe('large intestine');
      expect(cell.broken).toBeGreaterThan(0.6);
    }
  });
});
