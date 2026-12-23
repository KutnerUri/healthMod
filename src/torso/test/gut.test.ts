import { expect, test } from 'bun:test';
import { GUT } from '../anatomy/gut';
import { distanceTo } from '../anatomy/parts';
import { body } from '../anatomy/torso';

test('the gut is one path: each section starts where the last one ends', () => {
  for (let i = 1; i < GUT.length; i++) {
    const [a, b] = [GUT[i - 1].at(1), GUT[i].at(0)];
    // The small intestine joins the side of the large one, which is 5 cm wide there.
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(GUT[i].id === 'colon' ? 30 : 1);
  }
});

const PARTS = [...new Set(GUT.map(({ part }) => part))];
/** How much room there is around a point, in any part of the gut. */
const roomAt = (x: number, y: number, z: number) => -Math.min(...PARTS.map((part) => distanceTo(part, x, y, z)));

test('the path stays inside the gut, and nothing blocks it', () => {
  const blocked: string[] = [];
  for (const { id, length, at } of GUT)
    for (let mm = 0; mm <= length; mm += 2) {
      const [x, y, z] = at(mm / length);
      // Where two parts meet there is a thin gap between them.
      const isJoint = mm < 14 || mm > length - 14;
      const room = roomAt(x, y, z);
      if (body.at(x, y, z) < -8 && room < (isJoint ? -1.5 : 2)) blocked.push(`${id} at ${mm}: ${room.toFixed(1)}`);
    }
  expect(blocked).toEqual([]);
});
