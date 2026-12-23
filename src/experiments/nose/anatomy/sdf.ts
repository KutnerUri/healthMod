/**
 * Signed distance helpers. A Field gives, for a point in mm, roughly how far it is from a surface:
 * negative inside, positive outside. Shapes are combined with min (union) and max (intersection).
 */
export type Field = (x: number, y: number, z: number) => number;
export type Vec3 = readonly [number, number, number];
export interface Box { min: Vec3; max: Vec3 }

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Union with a rounded seam about `k` mm wide. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
/** Intersection with a rounded edge about `k` mm wide. */
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export const ellipsoid = (x: number, y: number, z: number, c: Vec3, r: Vec3) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
  const k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return k1 === 0 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};

/** Box with half-sizes `h`, its corners rounded by `round`. */
export const roundBox = (x: number, y: number, z: number, c: Vec3, h: Vec3, round: number) => {
  const qx = Math.abs(x - c[0]) - h[0] + round;
  const qy = Math.abs(y - c[1]) - h[1] + round;
  const qz = Math.abs(z - c[2]) - h[2] + round;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
};

/** Line segment from a to b with a radius that can change along it. */
export const capsule = (x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb, t);
};

export const tube = (x: number, y: number, z: number, points: readonly Vec3[], radius: number) => {
  let d = Infinity;
  for (let i = 1; i < points.length; i++) d = Math.min(d, capsule(x, y, z, points[i - 1], points[i], radius));
  return d;
};

export type Vec2 = readonly [number, number];

/** Distance to a closed 2D outline. */
export const polygon = (u: number, v: number, points: readonly Vec2[]) => {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    const ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const dx = wx - ex * t, dy = wy - ey * t;
    best = Math.min(best, dx * dx + dy * dy);
    if (ay > v !== by > v && u < (ex * (v - ay)) / ey + ax) inside = !inside;
  }
  return (inside ? -1 : 1) * Math.sqrt(best);
};

/** Straight-line interpolation through [input, output] pairs sorted by input. */
export const table = (v: number, rows: readonly Vec2[]) => {
  if (v <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) {
    if (v <= rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], (v - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
  }
  return rows[rows.length - 1][1];
};
