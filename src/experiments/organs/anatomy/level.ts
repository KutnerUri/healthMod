import type { Shape, Vec3 } from './shape';

/** How full the stomach is shown: enough to reach an opening that is low, but not one that is high. */
export const FILL = 0.45;

/** Finds how high a liquid stands in a room, measured along `up`, when it fills a fixed part of it. */
export function roomLevel({ at, box: { min, max } }: Shape, fill = FILL, step = 4) {
  const inside: Vec3[] = [];
  for (let x = min[0]; x <= max[0]; x += step)
    for (let y = min[1]; y <= max[1]; y += step)
      for (let z = min[2]; z <= max[2]; z += step) if (at(x, y, z) < 0) inside.push([x, y, z]);
  const heights = new Float32Array(inside.length);
  return (up: Vec3) => {
    inside.forEach((p, i) => { heights[i] = p[0] * up[0] + p[1] * up[1] + p[2] * up[2]; });
    return heights.sort()[Math.floor(inside.length * fill)];
  };
}
