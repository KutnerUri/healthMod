import { wayAt } from '../anatomy/gut';
import { bendOf } from '../anatomy/motion';
import { PART_IDS, partOf, distanceTo, type PartId } from '../anatomy/parts';
import { grow } from '../anatomy/shape';
import { body } from '../anatomy/torso';
import { surfaceNets, type Surface } from './surface-nets';

export type SurfaceId = PartId | 'skin';
export type Surfaces = ReadonlyMap<SurfaceId, Surface>;

const MOST_WORKERS = 6;

export function buildSurface(id: SurfaceId): Surface {
  if (id === 'skin') return surfaceNets(body.at, grow(body, 10).box, 4.5);
  const { shape, cell = 2.4 } = partOf(id);
  const surface = surfaceNets((x, y, z) => distanceTo(id, x, y, z), grow(shape, 2 * cell).box, cell);
  if (bendOf(id) !== 'gut') return surface;
  return withWays(id, surface);
}
/** Adds the way through the gut to a surface in it, so that it can be squeezed. */
export function withWays(id: PartId, surface: Surface): Surface {
  const { positions } = surface;
  const ways = new Float32Array((positions.length / 3) * 4);
  for (let i = 0; i < positions.length / 3; i++) ways.set(wayAt(id, [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]), 4 * i);
  return { ...surface, ways: evened(ways, surface.indices, id === 'stomach' ? Infinity : 40) };
}

/** Builds every surface, several at a time in the background, so the page stays responsive. */
export async function buildSurfaces(): Promise<Surfaces> {
  // Later parts make room for more others and take longest, so they go first.
  const waiting: SurfaceId[] = ['skin', ...PART_IDS].reverse() as SurfaceId[];
  const done = new Map<SurfaceId, Surface>();
  const count = Math.min(MOST_WORKERS, Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
  await Promise.all(Array.from({ length: count }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL('./surface-worker.ts', import.meta.url), { type: 'module' });
    const next = () => {
      const id = waiting.shift();
      if (id) worker.postMessage(id);
      else {
        worker.terminate();
        resolve();
      }
    };
    worker.onmessage = ({ data }: MessageEvent<{ id: SurfaceId; surface: Surface }>) => {
      done.set(data.id, data.surface);
      next();
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'A background worker could not start.'));
    };
    next();
  })));
  return done;
}

/**
 * In a bend, neighbors on the wall can belong to places far apart along the middle, and a squeeze would
 * tear there. So let every vertex move toward its neighbors a few times. Loops of gut that only touch,
 * more than `most` mm apart along the way, keep out of it.
 */
function evened(ways: Float32Array, indices: Uint32Array, most: number) {
  let now = ways;
  for (let round = 0; round < 60; round++) {
    const sum = now.slice(), count = new Float32Array(now.length / 4).fill(1);
    const pull = (a: number, b: number) => {
      if (Math.abs(now[4 * a + 3] - now[4 * b + 3]) > most) return;
      for (let k = 0; k < 4; k++) { sum[4 * a + k] += now[4 * b + k]; sum[4 * b + k] += now[4 * a + k]; }
      count[a]++; count[b]++;
    };
    for (let i = 0; i < indices.length; i += 3) { pull(indices[i], indices[i + 1]); pull(indices[i + 1], indices[i + 2]); pull(indices[i + 2], indices[i]); }
    for (let i = 0; i < sum.length; i++) sum[i] /= count[i >> 2];
    now = sum;
  }
  return now;
}
