/**
 * A small language for solid shapes. Each shape knows how far any point is from its surface (negative
 * inside, in mm), and can write the same formula for the graphics card. So the anatomy is defined
 * once, and the 3D surfaces, the cut face, taps and tests all agree.
 */
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];
export interface Box { min: Vec3; max: Vec3 }
export type Field = (x: number, y: number, z: number) => number;

export interface Shape {
  at: Field;
  /** Contains the whole shape. */
  box: Box;
  /** A GLSL expression for the distance at `p`, itself a GLSL expression. */
  glsl(shader: ShaderCode, p: string): string;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Collects what shapes need besides an expression: numbers too long to write out, and functions. */
export class ShaderCode {
  readonly rows: Vec4[] = [];
  readonly functions: string[] = [];
  private readonly starts = new Map<readonly Vec4[], number>();

  /** Index of the first row in the shared table. */
  store(rows: readonly Vec4[]) {
    let start = this.starts.get(rows);
    if (start === undefined) {
      start = this.rows.length;
      this.starts.set(rows, start);
      this.rows.push(...rows);
    }
    return start;
  }
  define(body: string) {
    const name = `shape${this.functions.length}`;
    this.functions.push(`float ${name}(vec3 p) {\n${body}\n}`);
    return name;
  }
}

export const num = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(Number(n.toFixed(5))));
export const vec = (v: readonly number[]) => `vec${v.length}(${v.map(num).join(', ')})`;

/** How far a point is outside a box; never more than the distance to what the box holds. */
export const gapTo = ({ min, max }: Box, x: number, y: number, z: number) =>
  Math.max(min[0] - x, x - max[0], min[1] - y, y - max[1], min[2] - z, z - max[2]);

const map3 = (f: (i: 0 | 1 | 2) => number): Vec3 => [f(0), f(1), f(2)];
const around = (boxes: readonly Box[], margin = 0): Box => ({
  min: map3((i) => Math.min(...boxes.map((b) => b.min[i])) - margin),
  max: map3((i) => Math.max(...boxes.map((b) => b.max[i])) + margin),
});
const EVERYWHERE: Box = { min: [-1e4, -1e4, -1e4], max: [1e4, 1e4, 1e4] };

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return map3((i) => v[i] / l); };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** An egg. `up` and `side` turn it: the directions its second and first radius point in. */
export function ellipsoid(c: Vec3, r: Vec3, up: Vec3 = [0, 1, 0], side: Vec3 = [1, 0, 0]): Shape {
  const v = unit(up);
  const along = dot(side, v);
  const u = unit(map3((i) => side[i] - along * v[i]));
  const w = cross(u, v);
  const reach = map3((i) => Math.hypot(u[i] * r[0], v[i] * r[1], w[i] * r[2]));
  return {
    box: { min: map3((i) => c[i] - reach[i]), max: map3((i) => c[i] + reach[i]) },
    at(x, y, z) {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const a = (dx * u[0] + dy * u[1] + dz * u[2]) / r[0];
      const b = (dx * v[0] + dy * v[1] + dz * v[2]) / r[1];
      const d = (dx * w[0] + dy * w[1] + dz * w[2]) / r[2];
      const k0 = Math.sqrt(a * a + b * b + d * d);
      const k1 = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2);
      return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    },
    glsl: (_, p) => `ellipsoid((${p} - ${vec(c)}) * mat3(${[...u, ...v, ...w].map(num).join(', ')}), ${vec(r)})`,
  };
}

/** A round tube through `[x, y, z, radius]` points, joined by straight pieces. */
export function polyline(points: readonly Vec4[]): Shape {
  const flat = new Float64Array(points.flat());
  return {
    box: around(points.map(([x, y, z, r]) => ({ min: [x - r, y - r, z - r], max: [x + r, y + r, z + r] }))),
    at(x, y, z) {
      let best = Infinity;
      for (let i = 4; i < flat.length; i += 4) {
        const ax = flat[i - 4], ay = flat[i - 3], az = flat[i - 2];
        const ex = flat[i] - ax, ey = flat[i + 1] - ay, ez = flat[i + 2] - az;
        const wx = x - ax, wy = y - ay, wz = z - az;
        const t = clamp((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
        const dx = wx - ex * t, dy = wy - ey * t, dz = wz - ez * t;
        best = Math.min(best, Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(flat[i - 1], flat[i + 3], t));
      }
      return best;
    },
    glsl(shader, p) {
      const start = shader.store(points);
      return `polyline(${p}, ${start}, ${start + points.length})`;
    },
  };
}

/** Smooth curve through the points (Catmull-Rom), `steps` pieces between each pair. */
export function curve(points: readonly Vec4[], steps = 4): Vec4[] {
  const out: Vec4[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const at = (n: 0 | 1 | 2 | 3) =>
        0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([at(0), at(1), at(2), at(3)]);
    }
  }
  return [...out, points[points.length - 1]];
}
export const tube = (points: readonly Vec4[], steps = 4) => polyline(curve(points, steps));

const LOFT_STEP = 5;
/** How round the outline of a loft is: 2 is an ellipse, more is boxier. */
const SQUARENESS = 2.4;

/** Body-like solid: an outline at each height, given as `[y, half width, half depth, middle z]` from low to high. */
export function loft(rows: readonly Vec4[]) {
  // Resampled at even heights, so finding the right row is one division.
  const bottom = rows[0][0], top = rows[rows.length - 1][0];
  const smooth = curve(rows, 12);
  const even: Vec4[] = [];
  const outline = (y: number): Vec3 => {
    const i = Math.max(1, smooth.findIndex((row) => row[0] >= y));
    const a = smooth[i - 1], b = smooth[i];
    const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
    return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
  };
  const count = Math.round((top - bottom) / LOFT_STEP);
  for (let i = 0; i <= count; i++) {
    const y = bottom + i * LOFT_STEP;
    const a = outline(Math.max(bottom, y - LOFT_STEP)), b = outline(Math.min(top, y + LOFT_STEP));
    // Where the sides slope, the level distance overstates the true one.
    const slope = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2])) / (2 * LOFT_STEP);
    even.push([...outline(y), 1 / Math.hypot(1, slope)]);
  }
  const row = (y: number): Vec4 => {
    const at = clamp((y - bottom) / LOFT_STEP, 0, count - 0.001);
    const i = Math.floor(at), t = at - i, a = even[i], b = even[i + 1];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
  };
  const n = SQUARENESS;
  const shape: Shape = {
    box: around(even.map(([a, b, c], i) => ({ min: [-a, bottom + i * LOFT_STEP, c - b], max: [a, bottom + i * LOFT_STEP, c + b] }))),
    at(x, y, z) {
      const [a, b, c, flat] = row(y);
      const u = Math.abs(x) / a + 1e-4, v = Math.abs(z - c) / b + 1e-4;
      const k = (u ** n + v ** n) ** (1 / n);
      const steep = Math.hypot((u / k) ** (n - 1) / a, (v / k) ** (n - 1) / b);
      return Math.max(((k - 1) / steep) * flat, bottom - y, y - top);
    },
    glsl: (shader, p) => `loft(${p}, ${shader.store(even)}, ${num(bottom)}, ${num(count - 0.001)})`,
  };
  /** The point on the surface at height `y`, `angle` degrees round from straight back, `out` mm outside it. */
  const surface = (y: number, angle: number, out = 0): Vec3 => {
    const [a, b, c] = row(y);
    const s = Math.sin((angle * Math.PI) / 180), k = -Math.cos((angle * Math.PI) / 180);
    const reach = ((Math.abs(s) / a) ** n + (Math.abs(k) / b) ** n) ** (-1 / n) + out;
    return [s * reach, y, c + k * reach];
  };
  return { ...shape, surface };
}

/** Upright oval drum with rounded rims, such as the body of a vertebra. */
export const drum = (c: Vec3, r: Vec3, rim: number): Shape => ({
  box: { min: map3((i) => c[i] - r[i]), max: map3((i) => c[i] + r[i]) },
  at(x, y, z) {
    const a = (x - c[0]) / r[0], b = (z - c[2]) / r[2];
    const k0 = Math.hypot(a, b), k1 = Math.hypot(a / r[0], b / r[2]);
    return smax(k1 < 1e-6 ? -Math.min(r[0], r[2]) : (k0 * (k0 - 1)) / k1, Math.abs(y - c[1]) - r[1], rim);
  },
  glsl: (_, p) => `drum(${p} - ${vec(c)}, ${vec(r)}, ${num(rim)})`,
});

/** Everything on the far side of a flat plane: where `normal · p < reach`. */
export const below = (normal: Vec3, reach: number): Shape => {
  const n = unit(normal), offset = reach / Math.hypot(...normal);
  return {
    box: EVERYWHERE,
    at: (x, y, z) => n[0] * x + n[1] * y + n[2] * z - offset,
    glsl: (_, p) => `(dot(${p}, ${vec(n)}) - ${num(offset)})`,
  };
};

/** All of the shapes. Ones whose box is further away than the nearest found so far are skipped. */
export const union = (...shapes: readonly Shape[]): Shape => ({
  box: around(shapes.map((s) => s.box)),
  at(x, y, z) {
    let d = Infinity;
    for (const shape of shapes) if (gapTo(shape.box, x, y, z) < d) d = Math.min(d, shape.at(x, y, z));
    return d;
  },
  glsl: (shader, p) =>
    `${shader.define(`  float d = FAR;\n${shapes.map((s) => `  if (gapTo(p, ${vec(s.box.min)}, ${vec(s.box.max)}) < d) d = min(d, ${s.glsl(shader, 'p')});`).join('\n')}\n  return d;`)}(${p})`,
});

/** All of the shapes, melted together over about `k` mm. */
export const blend = (k: number, ...shapes: readonly Shape[]): Shape => ({
  box: around(shapes.map((s) => s.box), k / 2),
  at: (x, y, z) => shapes.reduce((d, s, i) => (i ? smin(d, s.at(x, y, z), k) : s.at(x, y, z)), 0),
  glsl: (shader, p) => shapes.map((s) => s.glsl(shader, p)).reduce((a, b) => `smin(${a}, ${b}, ${num(k)})`),
});

/** Only where both shapes are, with an edge rounded over about `k` mm. */
export const overlap = (k: number, a: Shape, b: Shape): Shape => ({
  box: { min: map3((i) => Math.max(a.box.min[i], b.box.min[i])), max: map3((i) => Math.min(a.box.max[i], b.box.max[i])) },
  at: (x, y, z) => smax(a.at(x, y, z), b.at(x, y, z), k),
  glsl: (shader, p) => `smax(${a.glsl(shader, p)}, ${b.glsl(shader, p)}, ${num(k)})`,
});

/** The first shape without the second. */
export const without = (k: number, a: Shape, b: Shape): Shape => ({
  box: a.box,
  at: (x, y, z) => smax(a.at(x, y, z), -b.at(x, y, z), k),
  glsl: (shader, p) => `smax(${a.glsl(shader, p)}, -${b.glsl(shader, p)}, ${num(k)})`,
});

/** Thicker by `by` mm all around, or thinner when negative. */
export const grow = (shape: Shape, by: number): Shape => ({
  box: around([shape.box], by),
  at: (x, y, z) => shape.at(x, y, z) - by,
  glsl: (shader, p) => `(${shape.glsl(shader, p)} - ${num(by)})`,
});

/** Just the skin of a shape, `thickness` mm thick. */
export const shell = (shape: Shape, thickness: number): Shape => ({
  box: around([shape.box], thickness),
  at: (x, y, z) => Math.abs(shape.at(x, y, z)) - thickness / 2,
  glsl: (shader, p) => `(abs(${shape.glsl(shader, p)}) - ${num(thickness / 2)})`,
});

/** The shape, drawn on the left, and its mirror image on the right. */
export const bothSides = (shape: Shape): Shape => ({
  box: { min: [-shape.box.max[0], shape.box.min[1], shape.box.min[2]], max: shape.box.max },
  at: (x, y, z) => shape.at(Math.abs(x), y, z),
  glsl(shader, p) {
    return `${shader.define(`  p.x = abs(p.x);\n  return ${shape.glsl(shader, 'p')};`)}(${p})`;
  },
});

/** The GLSL behind the shapes above. */
export const SHAPE_GLSL = /* glsl */ `
#define FAR 1e6
uniform highp sampler2D table;
vec4 rowAt(int i) { return texelFetch(table, ivec2(i & 255, i >> 8), 0); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k / 4.0; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float gapTo(vec3 p, vec3 low, vec3 high) { vec3 g = max(low - p, p - high); return max(g.x, max(g.y, g.z)); }
float ellipsoid(vec3 p, vec3 r) {
  vec3 q = p / r;
  float k0 = length(q), k1 = length(q / r);
  return k1 < 1e-6 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1;
}
float drum(vec3 p, vec3 r, float rim) {
  vec2 q = p.xz / r.xz;
  float k0 = length(q), k1 = length(q / r.xz);
  return smax(k1 < 1e-6 ? -min(r.x, r.z) : k0 * (k0 - 1.0) / k1, abs(p.y) - r.y, rim);
}
float polyline(vec3 p, int start, int end) {
  float best = FAR;
  vec4 a = rowAt(start);
  for (int i = start + 1; i < end; i++) {
    vec4 b = rowAt(i);
    vec3 e = b.xyz - a.xyz, w = p - a.xyz;
    float t = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    best = min(best, length(w - e * t) - mix(a.w, b.w, t));
    a = b;
  }
  return best;
}
float loft(vec3 p, int start, float bottom, float last) {
  float at = clamp((p.y - bottom) / ${num(LOFT_STEP)}, 0.0, last);
  int i = start + int(at);
  vec4 r = mix(rowAt(i), rowAt(i + 1), fract(at));
  vec2 q = abs(vec2(p.x, p.z - r.z)) / r.xy + 1e-4;
  float k = pow(pow(q.x, ${num(SQUARENESS)}) + pow(q.y, ${num(SQUARENESS)}), ${num(1 / SQUARENESS)});
  float steep = length(pow(q / k, vec2(${num(SQUARENESS - 1)})) / r.xy);
  float top = bottom + (last + 0.001) * ${num(LOFT_STEP)};
  return max((k - 1.0) / steep * r.w, max(bottom - p.y, p.y - top));
}`;
