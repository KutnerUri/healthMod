import { describe, expect, test } from 'bun:test';
import { CatmullRomCurve3, Vector3 } from 'three';
import { AIR_PARTS, PARTS, SOLID_PARTS } from '../anatomy/parts';
import { BREATH, DRAINS, SNIFF, allAir } from '../anatomy/paths';
import type { Field, Vec3 } from '../anatomy/sdf';
import * as s from '../anatomy/shape';
import { between, dissolves } from '../scene/transition';

const CELL = 0.8;
const MIN = [-0.3, -40, -92], SIZE = [52, 125, 118]; // mm; the left side, down to the mid throat
const [NX, NY, NZ] = SIZE.map((v) => Math.ceil(v / CELL));
const at = (i: number) => [MIN[0] + (i % NX) * CELL, MIN[1] + (Math.floor(i / NX) % NY) * CELL, MIN[2] + Math.floor(i / NX / NY) * CELL] as const;
const indexOf = (x: number, y: number, z: number) =>
  Math.round((x - MIN[0]) / CELL) + NX * (Math.round((y - MIN[1]) / CELL) + NY * Math.round((z - MIN[2]) / CELL));

/** Coarser points, for checks that measure bulk rather than follow narrow channels. */
const COARSE = 1.5;
const samples: (readonly [number, number, number])[] = [];
for (let x = 0.4; x < 50; x += COARSE) for (let y = -40; y < 85; y += COARSE) for (let z = -92; z < 26; z += COARSE) samples.push([x, y, z]);

/** Everything reachable from `start` without leaving `field`. */
function flood(field: Field, start: readonly [number, number, number]) {
  const seen = new Uint8Array(NX * NY * NZ);
  const queue = [indexOf(...start)];
  seen[queue[0]] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % NX, y = Math.floor(i / NX) % NY, z = Math.floor(i / NX / NY);
    for (const [ok, j] of [[x > 0, i - 1], [x < NX - 1, i + 1], [y > 0, i - NX], [y < NY - 1, i + NX], [z > 0, i - NX * NY], [z < NZ - 1, i + NX * NY]] as const) {
      if (ok && !seen[j] && field(...at(j)) < 0) { seen[j] = 1; queue.push(j); }
    }
  }
  return seen;
}
const volume = (field: Field, sign = 1) =>
  (samples.filter(([x, y, z]) => field(x * sign, y, z) < 0).length * COARSE ** 3) / 1000;

const INSIDE = {
  maxillary: [27, 8, -16], frontal: [14, 64, 1], ethmoidAnterior: [11.4, 34.2, -23], ethmoidPosterior: [11, 35.5, -31.5],
  sphenoid: [6.5, 38, -63], eustachian: [44, 33, -86], tearDuct: [15.8, 30, 0], nasopharynx: [5, 8, -64], mouth: [2, -12, -40],
} satisfies Record<string, Vec3>;

describe('spaces', () => {
  const reached = flood(allAir, [7, 4, 18]);
  for (const [id, point] of Object.entries(INSIDE)) {
    test(`${id} connects to the nostril`, () => expect(reached[indexOf(...point)]).toBe(1));
  }
  test('every ethmoid cell connects', () => {
    let stray = 0, total = 0;
    for (let i = 0; i < reached.length; i++) {
      const [x, y, z] = at(i);
      if (Math.min(s.ethmoidAnterior(x, y, z), s.ethmoidPosterior(x, y, z)) >= -0.3) continue;
      total++;
      if (!reached[i]) stray++;
    }
    expect(stray / total).toBeLessThan(0.02);
  });
  test('sinuses only touch each other through the nose', () => {
    const ids = ['maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'] as const;
    for (const [n, a] of ids.entries()) for (const b of ids.slice(n + 1)) {
      let shared = 0;
      for (const p of samples) {
        if (PARTS[a].field(...p) < 0 && PARTS[b].field(...p) < 0 && s.cavity(...p) > 0) shared++;
      }
      expect(`${a}/${b}: ${shared}`).toBe(`${a}/${b}: 0`);
    }
  });
  test('sizes are lifelike', () => {
    const maxillary = volume(s.maxillary);
    // From the nostril rim to the choana.
    const cavity = volume((x, y, z) => Math.max(s.cavity(x, y, z), s.head(x, y, z), -50 - z));
    expect(maxillary).toBeGreaterThan(9);
    expect(maxillary).toBeLessThan(20);
    // Roomier than most real noses, so the passages are readable.
    expect(cavity).toBeGreaterThan(8);
    expect(cavity).toBeLessThan(19);
  });
  test('the skin covers every space except at the nostrils and ears', () => {
    const leaks: string[] = [];
    for (const p of samples) {
      if (s.head(...p) < -1 || s.nostril(...p) < 2) continue;
      for (const id of AIR_PARTS) if (id !== 'earCanal' && PARTS[id].field(...p) < 0) leaks.push(`${id} ${p.map((v) => v.toFixed(0))}`);
    }
    expect([...new Set(leaks)].slice(0, 12)).toEqual([]);
  });
});

describe('paths stay in the air', () => {
  const named = [...BREATH.map((p, i) => [`breath ${i}`, p] as const), ['sniff', SNIFF] as const, ...DRAINS.map((p) => [p.from!, p] as const)];
  for (const [name, path] of named) {
    test(name, () => {
      const curve = new CatmullRomCurve3(path.points.map((p) => new Vector3(...p)), false, 'centripetal');
      const bad = curve.getSpacedPoints(120)
        .filter((p) => s.head(p.x, p.y, p.z) < 0 && allAir(p.x, p.y, p.z) > 0.3)
        .map((p) => `${p.toArray().map((v) => v.toFixed(1))} off by ${allAir(p.x, p.y, p.z).toFixed(1)}`);
      expect(bad).toEqual([]);
    });
  }
});

test('shelves keep an air gap from the septum', () => {
  for (const id of SOLID_PARTS.slice(1)) for (let z = -48; z < 0; z += 2) for (let y = 0; y < 46; y++)
    expect(PARTS[id].field(1.6, y, z)).toBeGreaterThan(0);
});

test('the eardrum keeps the ear canal apart from the middle ear', () => {
  for (const p of samples) expect(Math.max(s.earCanal(...p), s.eustachian(...p))).toBeGreaterThan(0);
});

test('far-apart looks dissolve and near ones slide', () => {
  const side = { view: 'side', cut: 2.7, face: 1 } as const, front = { view: 'front', cut: -15, face: 1 } as const;
  expect(dissolves(side, front)).toBe(true);
  expect(dissolves(front, { ...front, cut: -60 })).toBe(true);
  expect(dissolves(side, { ...side, cut: 8 })).toBe(false);
  expect(dissolves({ view: 'air', cut: 0, face: 0.35 }, { view: 'face', cut: 0, face: 1 })).toBe(false);
  expect(between(side, { ...side, cut: 8 }, 0)).toEqual(side);
  expect(between(side, { ...side, cut: 8 }, 1).cut).toBe(8);
});

test('the pituitary rests on the roof of the sphenoid sinus, with thin bone between', () => {
  for (const p of samples) if (s.pituitary(...p) < 0) expect(s.sphenoid(...p)).toBeGreaterThan(1);
  const [x, y, z] = s.PITUITARY.center;
  expect(s.sphenoid(x + 5, y - s.PITUITARY.radii[1], z)).toBeLessThan(5);
});
