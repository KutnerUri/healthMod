import { expect, test } from 'bun:test';
import { roomLevel } from '../anatomy/level';
import { stomachRoom } from '../anatomy/torso';
import { between, type Look } from '../scene/transition';

/** Where the food pipe opens into the stomach, from the points it is drawn through. */
const OPENING = [23, 115, 24] as const;
const along = (up: readonly [number, number, number]) => OPENING[0] * up[0] + OPENING[1] * up[1] + OPENING[2] * up[2];

test('lying on the left keeps the way into the stomach clear, and lying on the right covers it', () => {
  const level = roomLevel(stomachRoom);
  const [upright, onLeft, onRight] = [[0, 1, 0], [-1, 0, 0], [1, 0, 0]] as const;
  expect(along(upright)).toBeGreaterThan(level(upright) + 10);
  expect(along(onLeft)).toBeGreaterThan(level(onLeft) + 10);
  expect(along(onRight)).toBeLessThan(level(onRight) - 10);
});

const LOOKS: Record<string, Look> = {
  whole: { view: 'whole', cut: 0, skin: 0.35, glass: 1 }, solid: { view: 'whole', cut: 0, skin: 1, glass: 1 }, behind: { view: 'behind', cut: 0, skin: 0.35, glass: 1 },
  top: { view: 'top', cut: 6, skin: 0.35, glass: 0 }, higher: { view: 'top', cut: 30, skin: 0.35, glass: 0 }, side: { view: 'side', cut: 64, skin: 0.35, glass: 0 }, front: { view: 'front', cut: -4, skin: 0.35, glass: 0 },
};
test('every change of view starts and ends where it should, with no jump on the way', () => {
  for (const from of Object.values(LOOKS)) for (const to of Object.values(LOOKS)) {
    const first = between(from, to, 0), last = between(from, to, 1);
    expect(first.glass).toBeCloseTo(from.glass);
    if (from.glass < 1) expect(first.cut).toBeCloseTo(from.cut);
    expect(last).toEqual(to);
    let before = first;
    for (let t = 0.01; t <= 1; t += 0.01) {
      const look = between(from, to, t);
      expect(Math.abs(look.glass - before.glass)).toBeLessThan(0.08);
      expect(Math.abs(look.skin - before.skin)).toBeLessThan(0.08);
      // A cut may only be swapped for another while the whole body hides it.
      if (look.view !== before.view) expect(Math.min(look.glass, before.glass)).toBeGreaterThan(0.95);
      else if (look.glass < 1 && before.glass < 1) expect(Math.abs(look.cut - before.cut)).toBeLessThan(3);
      before = look;
    }
  }
});
