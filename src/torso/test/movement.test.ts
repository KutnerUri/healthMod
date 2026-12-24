import { expect, test } from 'bun:test';
import { GUT, GUT_START, gutAt, wayAt } from '../anatomy/gut';
import { DOME_DROP, GutWaves, beatAt, breathAt, breathShift } from '../anatomy/motion';
import { body } from '../anatomy/torso';
import { steadyMeal } from '../layers/food';
import { fillAt, stomachAt } from '../layers/meal';
import type { LayerFrame } from '../layers/layer';

const each = (visit: (x: number, y: number, z: number) => void, step = 12) => {
  const { min, max } = body.box;
  for (let x = min[0]; x <= max[0]; x += step) for (let y = min[1]; y <= max[1]; y += step) for (let z = min[2]; z <= max[2]; z += step) visit(x, y, z);
};

test('a breath is one smooth move from empty to full and back', () => {
  let before = breathAt(0), most = 0;
  for (let t = 0.02; t < 12; t += 0.02) {
    const now = breathAt(t);
    expect(Math.abs(now - before)).toBeLessThan(0.025);
    most = Math.max(most, before = now);
  }
  expect(most).toBeCloseTo(1);
});
test('the dome comes down, the belly moves out, and the spine stays put', () => {
  expect(breathShift(0, 130, 25, true)[1]).toBeCloseTo(-DOME_DROP, 0);
  expect(breathShift(0, 20, 130, false)[2]).toBeGreaterThan(12);
  expect(Math.hypot(...breathShift(0, 0, -40, false))).toBeLessThan(0.5);
});
test('breathing never folds the body over itself', () => {
  const e = 1;
  each((x, y, z) => {
    for (const inner of [true, false]) {
      const o = breathShift(x, y, z, inner);
      expect(breathShift(x, y + e, z, inner)[1] - o[1]).toBeGreaterThan(-0.5);
      expect(breathShift(x, y, z + e, inner)[2] - o[2]).toBeGreaterThan(-0.5);
    }
  });
});
test('the cut face finds the point that moved there', () => {
  each((x, y, z) => {
    const p = [x, y, z] as const;
    const once = breathShift(...p, true);
    const guess = breathShift(x - once[0], y - once[1], z - once[2], true);
    const rest = p.map((v, i) => v - guess[i]) as [number, number, number];
    const back = breathShift(...rest, true);
    expect(Math.hypot(...rest.map((v, i) => v + back[i] - p[i]))).toBeLessThan(1.5);
  });
});
test('squeezes never close the gut, and move on without a jump when the speed changes', () => {
  const gut = new GutWaves();
  gut.strength = 1;
  let before = -1;
  for (let i = 0; i < 400; i++) {
    gut.advance(1 / 60, { stomach: i < 200 ? 1 : 0.2 });
    for (let along = 0; along < GUT_START[GUT.length]; along += 9) expect(gut.squeezeAt(along)).toBeLessThan(0.6);
    const now = gut.squeezeAt(GUT_START[1] + 180);
    if (before >= 0) expect(Math.abs(now - before)).toBeLessThan(0.03);
    before = now;
  }
});
test('every point along the gut leads back to itself', () => {
  for (const { part, at } of GUT) for (let t = 0.1; t < 1; t += 0.2) {
    const [x, y, z] = at(t), way = wayAt(part, [x, y, z]);
    const [a, b, c] = gutAt(way[3]);
    expect(Math.hypot(a - way[0], b - way[1], c - way[2])).toBeLessThan(0.5);
  }
});
test('a meal is always on the way through the gut, and moves without jumps', () => {
  const gut = new GutWaves();
  const at = (time: number) => steadyMeal({ time, gut } as LayerFrame);
  for (const { along, size } of at(80)) { expect(along).toBeGreaterThan(0); expect(along).toBeLessThan(GUT_START[GUT.length]); expect(size).toBeGreaterThanOrEqual(0); }
  const a = at(80), b = at(80.016);
  const far = a.filter((bit, i) => Math.abs(bit.along - b[i].along) > 4 && bit.size > 2.6 && b[i].size > 2.6);
  expect(far.length).toBeLessThan(2);
  expect(beatAt(1)).toBeLessThan(1);
});
test('food fills the gut without bursting it, and is in separate pieces at the end', () => {
  const gut = new GutWaves();
  gut.strength = 1;
  const colon = GUT_START[4], end = GUT_START[GUT.length];
  let least = 1, most = 0;
  for (let i = 0; i < 1500; i++) {
    gut.advance(1 / 20);
    const { full, fresh } = stomachAt(gut);
    expect(full).toBeGreaterThan(0.05); expect(full).toBeLessThanOrEqual(1); expect(fresh).toBeLessThanOrEqual(1);
    least = Math.min(least, full); most = Math.max(most, full);
    if (i % 50) continue;
    for (let along = 0; along <= end; along += 5) { const fill = fillAt(along, gut); expect(fill).toBeGreaterThanOrEqual(0); expect(fill).toBeLessThan(1.1); }
    let gaps = 0;
    for (let along = colon + 480; along < end - 20; along += 3) gaps += Number(fillAt(along, gut) === 0);
    expect(gaps).toBeGreaterThan(3);
  }
  expect(most - least).toBeGreaterThan(0.3);
});
