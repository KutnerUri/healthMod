import { describe, expect, test } from 'bun:test';
import { later, laterWords } from './later';
import { LENGTH, MINUTES, simulate } from './sim';

const end = simulate('whole')[MINUTES];

describe('the day after', () => {
  test('starts where the simulation stops', () => expect(later(end, 0)).toBe(end));
  test('everything reaches the large intestine and keeps fermenting', () => {
    const half = later(end, 0.5), done = later(end, 1);
    for (const p of done.portions) expect(p.x).toBeGreaterThan(LENGTH);
    for (const [i, p] of done.portions.entries()) expect(p.fibre).toBeLessThan(half.portions[i].fibre);
  });
  test('the words', () => {
    expect(laterWords(0.1)).toBe('About 12 hours later');
    expect(laterWords(0.9)).toBe('1–2 days later');
  });
});
