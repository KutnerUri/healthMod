import { clamp, type Box, type Field } from '../anatomy/shape';

export interface Surface { positions: Float32Array; normals: Float32Array; indices: Uint32Array;
  /** For the gut: the middle of the tube nearest to each vertex, and how far along it is. */
  ways?: Float32Array }

const BLOCK = 4;

/** Turns a field into triangles: one vertex in every grid cell the surface passes through ("surface nets"). */
export function surfaceNets(field: Field, box: Box, cell: number): Surface {
  const nx = Math.ceil((box.max[0] - box.min[0]) / cell) + 1;
  const ny = Math.ceil((box.max[1] - box.min[1]) / cell) + 1;
  const nz = Math.ceil((box.max[2] - box.min[2]) / cell) + 1;
  const [ox, oy, oz] = box.min;
  const step = [1, nx, nx * ny] as const;

  // Sample in blocks: where the middle of a block is far from the surface, one sample fills it all.
  const values = new Float32Array(nx * ny * nz);
  const far = BLOCK * cell * 0.9;
  for (let bk = 0; bk < nz; bk += BLOCK)
    for (let bj = 0; bj < ny; bj += BLOCK)
      for (let bl = 0; bl < nx; bl += BLOCK) {
        const half = (BLOCK - 1) / 2;
        const middle = field(ox + (bl + half) * cell, oy + (bj + half) * cell, oz + (bk + half) * cell);
        const skip = Math.abs(middle) > far;
        for (let k = bk; k < Math.min(bk + BLOCK, nz); k++)
          for (let j = bj; j < Math.min(bj + BLOCK, ny); j++)
            for (let l = bl; l < Math.min(bl + BLOCK, nx); l++)
              values[l + j * step[1] + k * step[2]] = skip ? middle : field(ox + l * cell, oy + j * cell, oz + k * cell);
      }

  const vertexOf = new Int32Array(values.length).fill(-1);
  const positions: number[] = [];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let l = 0; l < nx - 1; l++) {
        const base = l + j * step[1] + k * step[2];
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = values[base + (c & 1) + ((c >> 1) & 1) * step[1] + ((c >> 2) & 1) * step[2]];
          if (corner[c] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        // Average of the points where the surface crosses the cell's edges.
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let a = 0; a < 8; a++)
          for (let bit = 1; bit < 8; bit <<= 1) {
            if (a & bit) continue;
            const b = a | bit;
            if (corner[a] < 0 === corner[b] < 0) continue;
            const t = corner[a] / (corner[a] - corner[b]);
            sx += (a & 1) + (bit === 1 ? t : 0);
            sy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            sz += ((a >> 2) & 1) + (bit === 4 ? t : 0);
            n++;
          }
        vertexOf[base] = positions.length / 3;
        positions.push(ox + (l + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
      }

  const indices: number[] = [];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let l = 1; l < nx - 1; l++) {
        const base = l + j * step[1] + k * step[2];
        const here = values[base] < 0;
        for (let axis = 0; axis < 3; axis++) {
          if (here === values[base + step[axis]] < 0) continue;
          // Four cells share this grid edge; join their vertices, facing out of the solid.
          const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
          const a = vertexOf[base], b = vertexOf[base - u], c = vertexOf[base - u - v], d = vertexOf[base - v];
          if (here) indices.push(a, b, c, a, c, d);
          else indices.push(a, c, b, a, d, c);
        }
      }

  const e = cell * 0.5;
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    // Slope from four corners of a tetrahedron, two samples cheaper than a pair per axis.
    const a = field(x + e, y - e, z - e), b = field(x - e, y - e, z + e);
    const c = field(x - e, y + e, z - e), d = field(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
    const length = Math.hypot(gx, gy, gz) || 1;
    normals[i] = gx / length; normals[i + 1] = gy / length; normals[i + 2] = gz / length;
    // The average of a cell's crossings is a little off the surface. Move it on, or thin edges look frayed.
    const steepness = Math.max(length / (4 * e), 0.5);
    const off = clamp((a + b + c + d) / 4 / steepness, -e, e);
    for (let n = 0; n < 3; n++) positions[i + n] -= normals[i + n] * off;
  }
  return { positions: new Float32Array(positions), normals, indices: new Uint32Array(indices) };
}
