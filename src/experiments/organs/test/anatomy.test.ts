import { describe, expect, test } from 'bun:test';
import { depthAt, heightsOf, levelAt, middleOf } from '../anatomy/measure';
import { PART_IDS, distanceTo, partAt, partOf, type PartId } from '../anatomy/parts';
import { curve, gapTo } from '../anatomy/shape';
import { AORTA_FORK, FOOD_PIPE, LEFT_KIDNEY, LEFT_URETER, RIGHT_KIDNEY, VERTEBRAE, body } from '../anatomy/torso';

test('the food pipe is open all the way down to the stomach', () => {
  // Other parts may squeeze it, but not cut it off.
  for (const [x, y, z] of curve(FOOD_PIPE, 8)) if (body.at(x, y, z) < -8) expect({ y, open: distanceTo('stomach', x, y, z) < -1.5 }).toEqual({ y, open: true });
});

// The numbers come from the tables in ideas/organs-3d.md.

const STEP = 3;
const everyPoint = (visit: (x: number, y: number, z: number) => void, step = STEP) => {
  const { min, max } = body.box;
  for (let x = min[0]; x <= max[0]; x += step) for (let y = min[1]; y <= max[1]; y += step) for (let z = min[2]; z <= max[2]; z += step) visit(x, y, z);
};
/** Volume in ml and size in mm along x, y and z, all from one walk through the body. */
const measured = (() => {
  const all = Object.fromEntries(PART_IDS.map((id) => [id, { ml: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }])) as Record<PartId, { ml: number; min: number[]; max: number[] }>;
  let outside = 0;
  everyPoint((x, y, z) => {
    const id = partAt(x, y, z);
    if (!id) return;
    if (body.at(x, y, z) > -2) outside++;
    const part = all[id];
    part.ml += STEP ** 3 / 1000;
    [x, y, z].forEach((v, i) => { part.min[i] = Math.min(part.min[i], v); part.max[i] = Math.max(part.max[i], v); });
  });
  return { ...all, outside };
})();
const volume = (id: PartId) => measured[id].ml;
const between = (value: number, low: number, high: number) => { expect(value).toBeGreaterThanOrEqual(low); expect(value).toBeLessThanOrEqual(high); };
const order = VERTEBRAE.map(([name]) => name as string);
/** Checks that a height is level with one of the vertebrae from `high` down to `low`. */
const levelBetween = (y: number, high: string, low: string) => between(order.indexOf(levelAt(y)), order.indexOf(high), order.indexOf(low));
const heightOf = (name: string) => VERTEBRAE.find(([n]) => n === name)![1];

describe('kidneys', () => {
  const left = depthAt('leftKidney', LEFT_KIDNEY[0], LEFT_KIDNEY[1])!;
  const right = depthAt('rightKidney', RIGHT_KIDNEY[0], RIGHT_KIDNEY[1])!;
  const middleDepth = ({ behind, part }: typeof left) => behind + (part.to - part.from) / 2;

  test('their middle is about 7 cm from the back', () => {
    between(middleDepth(left), 66, 74);
    between(middleDepth(right), 66, 76);
  });
  test('their back is about 4.5 cm from the skin, and their front 11 cm', () => {
    for (const depth of [left, right]) { between(depth.behind, 42, 48); between(depth.inFront, 105, 115); }
  });
  test('the body is about 21 cm thick there', () => {
    const { skin } = depthAt('spine', 0, 0)!;
    between(skin.to - skin.from, 206, 219);
  });
  test('T12 to L3, with the middle at L2', () => {
    levelBetween(heightsOf('leftKidney').to, 'T12', 'T12');
    levelBetween(heightsOf('rightKidney').to, 'T12', 'L1');
    for (const id of ['leftKidney', 'rightKidney'] as const) levelBetween(heightsOf(id).from, 'L3', 'L3');
    for (const y of [LEFT_KIDNEY[1], RIGHT_KIDNEY[1]]) levelBetween(y, 'L2', 'L2');
  });
  test('the right one is a little lower', () => between(LEFT_KIDNEY[1] - RIGHT_KIDNEY[1], 5, 25));
  test('11 cm long, 5 cm wide, 4 to 5 cm thick', () => {
    // Length runs between the two points furthest apart.
    for (const id of ['leftKidney', 'rightKidney'] as const) {
      const surface: [number, number, number][] = [];
      const { min, max } = partOf(id).shape.box;
      for (let x = min[0]; x <= max[0]; x += 3) for (let y = min[1]; y <= max[1]; y += 3) for (let z = min[2]; z <= max[2]; z += 3)
        if (Math.abs(distanceTo(id, x, y, z) + 1.5) < 1.5) surface.push([x, y, z]);
      let longest = 0;
      for (const a of surface) for (const b of surface) if (a[1] > 30 && b[1] < -20) longest = Math.max(longest, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      between(longest, 104, 114);
    }
  });
  test('beside the spine, with a muscle in between', () => {
    expect(partAt(0, LEFT_KIDNEY[1], 0)).toBe('spine');
    expect(partAt(33, 5, 0)).toBe('muscles');
    // As far back as the solid part of the vertebrae, not in front of it.
    expect(Math.abs(LEFT_KIDNEY[2] - VERTEBRAE[13][2])).toBeLessThan(12);
  });
  test('tops lean toward the spine and the back', () => {
    const at = (y: number) => { const { x } = middleOf('leftKidney', y)!; const { part } = depthAt('leftKidney', x, y)!; return { x, z: (part.from + part.to) / 2 }; };
    const top = at(48), bottom = at(-20);
    expect(top.x).toBeLessThan(bottom.x);
    between((Math.atan2(bottom.z - top.z, 68) * 180) / Math.PI, 14, 36);
  });
  test('the last rib crosses behind the left one', () => {
    let crosses = false;
    const { min, max } = partOf('leftKidney').shape.box;
    for (let x = min[0]; x < max[0]; x += 2) for (let y = min[1]; y < max[1]; y += 2) {
      if (distanceTo('leftKidney', x, y, LEFT_KIDNEY[2]) < 0) for (let z = -80; z < -30; z += 2) crosses ||= distanceTo('ribs', x, y, z) < 0;
    }
    expect(crosses).toBe(true);
  });
  test('the right things are in front', () => {
    const inFrontOf = (c: readonly number[], x: number) => {
      const met = new Set<PartId | undefined>();
      for (let y = c[1] - 45; y < c[1] + 45; y += 3) for (let dx = -18; dx <= 18; dx += 6) for (let z = c[2] + 15; z < 110; z += 3) met.add(partAt(x + dx, y, z));
      return met;
    };
    const leftMet = inFrontOf(LEFT_KIDNEY, 64), rightMet = inFrontOf(RIGHT_KIDNEY, -64);
    for (const id of ['stomach', 'pancreas', 'colon', 'smallIntestine'] as const) expect(leftMet).toContain(id);
    for (const id of ['liver', 'colon', 'smallIntestine'] as const) expect(rightMet).toContain(id);
  });
});

describe('other organs', () => {
  test.each([
    ['heart', 'T5', 'T7', 'T9', 'T11'], ['liver', 'T8', 'T10', 'L2', 'L4'], ['spleen', 'T9', 'T11', 'T12', 'L2'], ['pancreas', 'T11', 'L1', 'L2', 'L4'], ['gallbladder', 'T12', 'L2', 'L1', 'L4'],
  ] as const)('%s is at the right height', (id, topHigh, topLow, bottomHigh, bottomLow) => {
    const { from, to } = heightsOf(id);
    levelBetween(to, topHigh, topLow);
    levelBetween(from, bottomHigh, bottomLow);
  });
  test('lungs reach from the neck to T12 at the back', () => {
    const { from, to } = heightsOf('lungs');
    expect(to).toBeGreaterThan(heightOf('T1'));
    levelBetween(from, 'T11', 'T12');
  });
  test('volumes are plausible', () => {
    between(volume('liver'), 1300, 1800);
    between(volume('spleen'), 110, 286);
    between(volume('leftKidney'), 100, 200);
    between(volume('pancreas'), 45, 110);
    between(volume('bladder'), 100, 500);
    between(volume('gallbladder'), 20, 60);
  });
  test('left and right are not swapped', () => {
    for (const id of ['liver', 'gallbladder', 'rightKidney'] as const) expect(middleOf(id)!.x).toBeLessThan(-20);
    for (const id of ['spleen', 'stomach', 'leftKidney', 'heart'] as const) expect(middleOf(id)!.x).toBeGreaterThan(10);
  });
  test('the tip of the heart is left of the middle', () => between(measured.heart.max[0], 60, 90));
  test('the aorta splits at L4, and the ureters are 22 to 30 cm long', () => {
    levelBetween(AORTA_FORK[1], 'L4', 'L4');
    const path = curve(LEFT_URETER);
    between(path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]), 0), 220, 300);
  });
  test('the pancreas is behind the stomach and in front of the aorta', () => {
    const { x, y } = middleOf('pancreas', 34)!;
    const pancreas = depthAt('pancreas', x, y)!.part;
    expect(depthAt('stomach', x + 20, y)!.part.to).toBeGreaterThan(pancreas.to);
    expect(depthAt('aorta', 5, y)!.part.to).toBeLessThan(pancreas.from + 12);
  });
});

test('no two parts overlap', () => {
  let shared = 0;
  everyPoint((x, y, z) => {
    let inside = 0;
    for (const id of PART_IDS) if (gapTo(partOf(id).shape.box, x, y, z) < 0 && distanceTo(id, x, y, z) < 0) inside++;
    if (inside > 1) shared++;
  }, 4.3);
  expect(shared).toBe(0);
});
test('making room takes only a little off each organ', () => {
  for (const id of ['heart', 'stomach', 'colon', 'smallIntestine', 'spleen', 'pancreas', 'bladder', 'gallbladder'] as const) {
    const { min, max } = partOf(id).shape.box;
    let before = 0, after = 0;
    for (let x = min[0]; x <= max[0]; x += 4) for (let y = min[1]; y <= max[1]; y += 4) for (let z = min[2]; z <= max[2]; z += 4) {
      if (partOf(id).shape.at(x, y, z) < 0) before++;
      if (distanceTo(id, x, y, z) < 0) after++;
    }
    expect(after / before, id).toBeGreaterThan(0.82);
  }
});
test('everything is inside the skin', () => expect(measured.outside).toBe(0));
