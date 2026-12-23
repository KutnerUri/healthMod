import { expect, test } from 'bun:test';
import type { WebGLRenderer } from 'three';
import { Pace } from '../scene/pace';

const run = (gaps: number[]) => {
  let ratio = 2, redraws = 0, now = 5000;
  const pace = new Pace({ getPixelRatio: () => 2, setPixelRatio: (r: number) => { ratio = r; } } as WebGLRenderer, () => { redraws++; });
  const ratios = gaps.map((gap) => { pace.before((now += gap)); return ratio; });
  return { ratios, redraws: () => redraws, next: (gap: number) => { pace.before((now += gap)); return ratio; } };
};

test('stays sharp when frames are on time', () => {
  expect(run([500, ...Array(100).fill(16.7)]).ratios.every((r) => r === 2)).toBe(true);
});

test('draws fewer pixels while late, never below half, and sharp again at rest', async () => {
  const { ratios, redraws, next } = run([500, ...Array(100).fill(34)]);
  expect(ratios[0]).toBe(2);
  expect(ratios.at(-1)).toBe(1);
  await new Promise((r) => setTimeout(r, 200));
  expect(redraws()).toBe(1);
  expect(next(300)).toBe(2);
});

test('a pause is not a late frame', () => {
  expect(run(Array(30).fill(1000)).ratios.every((r) => r === 2)).toBe(true);
});
