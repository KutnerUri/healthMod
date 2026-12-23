import type { Field, Vec3 } from './sdf';
import { AIR_PARTS, PARTS, type PartId } from './parts';

export interface Path { from?: PartId; points: readonly Vec3[] }

/** Every space that holds air (or tears), joined. */
export const allAir: Field = (x, y, z) => {
  let d = Infinity;
  for (const id of AIR_PARTS) d = Math.min(d, PARTS[id].field(x, y, z));
  return d;
};

/** Air breathed in, on the left side; the scene mirrors it. Most of it takes the lower and middle routes. */
export const BREATH: readonly Path[] = [
  { points: [[7.2, -16, 21], [7, 0, 19], [6, 6, 14], [4.6, 5, 7], [4.4, 2.6, -2], [4.6, 2.2, -25], [5, 3.5, -50], [4, 1, -62], [3, -14, -71], [3, -78, -71]] },
  { points: [[7.6, -16, 20], [6.6, 1, 18.5], [5, 11, 11], [3, 15, 2], [2.7, 17, -12], [2.7, 17, -35], [4, 14, -52], [5, 6, -65], [4, -14, -72], [4, -78, -71]] },
  { points: [[6.8, -16, 22], [6.6, 2, 19], [4.6, 15, 12], [3, 24, 2], [2.2, 28, -12], [2.2, 28, -34], [3.5, 19, -52], [6, 7, -67], [5, -14, -72], [5, -78, -71]] },
];
/** The small part of a sniff that reaches the smell area at the roof. */
export const SNIFF: Path = { points: [[7, -16, 21], [6.4, 4, 18], [4, 19, 10], [2.6, 33, 0], [2.3, 41, -12], [2.3, 43, -26], [2.4, 37, -42], [2.7, 30, -46.5], [3.5, 20, -54]] };

/** Where each space empties, on the left side. The last point is in the passage that receives it. */
export const DRAINS: readonly Path[] = [
  { from: 'frontal', points: [[13, 65, 1], [7.6, 55, 2], [9.5, 44, -1], [8, 28.5, -6], [7.9, 26.5, -10]] },
  { from: 'maxillary', points: [[27, 6, -16], [23, 16, -16], [19, 23.5, -16], [8.5, 25.5, -14], [8, 24.8, -20]] },
  { from: 'ethmoidAnterior', points: [[10.6, 45, -24.5], [11.4, 34.2, -23], [7.8, 27.5, -23], [7.9, 24.6, -30]] },
  { from: 'ethmoidPosterior', points: [[10.7, 45, -33], [11, 35.5, -31.5], [5.7, 35, -31.5], [5.4, 34.7, -40]] },
  { from: 'sphenoid', points: [[6.5, 36, -64], [3.9, 41.5, -56], [2.6, 41.5, -45]] },
  { from: 'tearDuct', points: [[17.5, 39, 1], [15.8, 30, 0], [14.6, 20, -4], [12.3, 7, -8], [10.5, 2, -14]] },
];
