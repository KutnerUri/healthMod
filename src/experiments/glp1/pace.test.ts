import { describe, expect, test } from 'bun:test';
import { SECONDS, about, minuteAt, secondAt } from './pace';
import { MINUTES } from './sim';

describe('the pace of the meal', () => {
  test('a whole meal plays in about half a minute', () => {
    expect(SECONDS).toBeGreaterThan(28);
    expect(SECONDS).toBeLessThan(40);
  });
  test('time only goes forward, there and back', () => {
    for (let m = 0; m <= MINUTES; m += 7.3) expect(minuteAt(secondAt(m))).toBeCloseTo(m, 6);
    expect(secondAt(60)).toBeLessThan(secondAt(61));
  });
  test('the words', () => {
    expect(about(0)).toBe('Just eaten');
    expect(about(60)).toBe('About 1 hour later');
    expect(about(150)).toBe('About 2½ hours later');
  });
});
