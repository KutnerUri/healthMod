import { PART_IDS, partOf, distanceTo, type PartId } from '../anatomy/parts';
import { grow } from '../anatomy/shape';
import { body, stomachRoom } from '../anatomy/torso';
import { surfaceNets, type Surface } from './surface-nets';

export type SurfaceId = PartId | 'skin' | 'contents';
export type Surfaces = ReadonlyMap<SurfaceId, Surface>;

const MOST_WORKERS = 6;

export function buildSurface(id: SurfaceId): Surface {
  if (id === 'skin') return surfaceNets(body.at, grow(body, 10).box, 4.5);
  if (id === 'contents') return surfaceNets(stomachRoom.at, grow(stomachRoom, 5).box, 2.2);
  const { shape, cell = 2.4 } = partOf(id);
  return surfaceNets((x, y, z) => distanceTo(id, x, y, z), grow(shape, 2 * cell).box, cell);
}

/** Builds every surface, several at a time in the background, so the page stays responsive. */
export async function buildSurfaces(): Promise<Surfaces> {
  // Later parts make room for more others and take longest, so they go first.
  const waiting: SurfaceId[] = ['skin', 'contents', ...PART_IDS].reverse() as SurfaceId[];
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
