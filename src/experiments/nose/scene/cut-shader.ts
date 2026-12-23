/**
 * The anatomy in the graphics card's language (GLSL), for drawing the face of a cut. The formulas
 * mirror anatomy/sdf.ts, shape.ts and tissue.ts line by line; points, sizes and colors come from there.
 */
import { AIR_PARTS, PARTS, PART_IDS, SOLID_PARTS, type Part, type PartId } from '../anatomy/parts';
import type { Vec2, Vec3 } from '../anatomy/sdf';
import * as s from '../anatomy/shape';
import { COLORS, SELECTED_LIFT } from '../anatomy/tissue';

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
const vec = (v: readonly number[]) => `vec${v.length}(${v.map(f).join(', ')})`;
const rgb = (hex: string) => vec([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
const list = (points: readonly (readonly number[])[]) => `vec${points[0].length}[](${points.map(vec).join(', ')})`;

const table = (name: string, rows: readonly Vec2[]) => `
float ${name}(float v) {
  if (v <= ${f(rows[0][0])}) return ${f(rows[0][1])};
  ${rows.slice(1).map(([at, value], i) => `if (v <= ${f(at)}) return mix(${f(rows[i][1])}, ${f(value)}, (v - ${f(rows[i][0])}) / ${f(at - rows[i][0])});`).join('\n  ')}
  return ${f(rows[rows.length - 1][1])};
}`;

/** Union of capsules between consecutive points. */
const tube = (p: string, points: readonly Vec3[], radius: number) =>
  points.slice(1).map((b, i) => `capsule(${p}, ${vec(points[i])}, ${vec(b)}, ${f(radius)}, ${f(radius)})`).reduce((a, b) => `min(${a}, ${b})`);

const turbinate = (name: PartId, { scroll, thickness, front, back, drop }: s.Turbinate) => `
float ${name}(vec3 p) {
  const vec2 scroll[${scroll.length}] = ${list(scroll)};
  float half_ = ${f((front - back) / 2)};
  float off = p.z - ${f((front + back) / 2)};
  float along = off / half_;
  float beyond = max(abs(off) - half_, 0.0);
  float reach = sqrt(clamp(1.0 - pow(abs(along), 5.0), 0.02, 1.0));
  vec2 q = vec2(abs(p.x), p.y + ${f(drop)} * (1.0 - along) * 0.5);
  float d = FAR;
  vec2 a = scroll[0];
  for (int i = 1; i < ${scroll.length}; i++) {
    vec2 b = mix(scroll[0], scroll[i], reach);
    d = min(d, segment(q, a, b));
    a = b;
  }
  return length(vec2(d, beyond)) - ${f(thickness)} * mix(0.5, 1.0, reach);
}`;

const ethmoid = (name: PartId, mine: string, openings: readonly (readonly [Vec3, Vec3])[]) => `
float ${name}(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float block = roundBox(q, vec3(11.2, 40.0, -25.5), vec3(3.7, 9.6, 19.5), 2.0);
  if (block > 6.0) return block;
  int nearest; float toWall;
  cell(q, nearest, toWall);
  float d = ${mine} ? smax(block, ${f(s.CELL_WALL)} - toWall, 1.6) : max(block, toWall + ${f(s.CELL_WALL)});
  ${openings.map(([a, b]) => `d = min(d, capsule(q, ${vec(a)}, ${vec(b)}, 0.95, 0.95));`).join('\n  ')}
  return d;
}`;

const lobes = (points: readonly (readonly [number, number, number])[]) =>
  points.map(([x, y, r]) => `d = smin(d, ellipsoid(p, ${vec([x, y, 3 - x * x * 0.009])}, ${vec([r, r, 4.2])}), 3.0);`).join(' ');

const SHELVES: Partial<Record<PartId, string>> = { inferior: 'shelves(p).x', middle: 'shelves(p).y', superior: 'shelves(p).z' };

/** The same shortcut as in parts.ts: far away, the distance to the box will do. */
const bounded = (id: PartId) => {
  const { box, mirror }: Part = PARTS[id];
  return `
float near_${id}(vec3 p) {
  vec3 q = ${mirror ? 'vec3(abs(p.x), p.yz)' : 'p'};
  vec3 out_ = max(${vec(box.min)} - q, q - ${vec(box.max)});
  float gap = max(out_.x, max(out_.y, out_.z));
  return gap > 3.5 ? gap : ${SHELVES[id] ?? `${id}(p)`};
}`;
};

const index = (id: PartId) => PART_IDS.indexOf(id);
const partColor = (id: PartId) => rgb(PARTS[id].color);
/** Spaces lined with soft tissue; the others are hollows in bone. */
const SOFT: readonly PartId[] = ['cavity', 'nasopharynx', 'mouth', 'eustachian', 'earCanal'];

export const anatomy = /* glsl */ `
#define FAR 1e6
${Object.entries(COLORS).map(([name, hex]) => `const vec3 ${name} = ${rgb(hex)};`).join('\n')}

// smoothstep, but also defined when a > b
float ramp(float a, float b, float v) { float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k / 4.0; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ellipsoid(vec3 p, vec3 c, vec3 r) {
  vec3 q = (p - c) / r;
  float k0 = length(q), k1 = length(q / r);
  return k1 == 0.0 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1;
}
float roundBox(vec3 p, vec3 c, vec3 h, float r) {
  vec3 q = abs(p - c) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float capsule(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 e = b - a, w = p - a;
  float t = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
  return length(w - e * t) - mix(ra, rb, t);
}
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 e = b - a, w = p - a;
  return length(w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0));
}

// Nasal cavity
float outline(vec2 p) {
  const vec2 points[${s.CAVITY_OUTLINE.length}] = ${list(s.CAVITY_OUTLINE)};
  float d = FAR;
  bool inside = false;
  vec2 b = points[${s.CAVITY_OUTLINE.length - 1}];
  for (int i = 0; i < ${s.CAVITY_OUTLINE.length}; i++) {
    vec2 a = points[i];
    d = min(d, segment(p, a, b));
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    b = a;
  }
  return inside ? -d : d;
}
${table('wallByHeight', s.WALL_BY_HEIGHT)}
${table('wallCapByDepth', s.WALL_CAP_BY_DEPTH)}
float nostril(vec3 p) {
  return capsule(vec3(abs(p.x), p.y, (p.z - 20.0) * 0.8 + 20.0), ${vec(s.NOSTRIL.from)}, ${vec(s.NOSTRIL.to)}, ${f(s.NOSTRIL.radius)}, ${f(s.NOSTRIL.radius)});
}
${turbinate('inferior', s.TURBINATES.inferior)}
${turbinate('middle', s.TURBINATES.middle)}
${turbinate('superior', s.TURBINATES.superior)}
// The shelves shape the cavity and are parts of their own, so they are worked out once per point for both.
vec3 shelvesAt = vec3(FAR), shelvesThere;
vec3 shelves(vec3 p) {
  p.x = abs(p.x);
  if (shelvesAt != p) { shelvesAt = p; shelvesThere = vec3(inferior(p), middle(p), superior(p)); }
  return shelvesThere;
}
float cavity(vec3 p) {
  float ax = abs(p.x);
  float bridge = mix(20.0, 4.5, ramp(5.0, 13.0, p.z) * ramp(12.0, 20.0, p.y));
  float wall = min(min(wallByHeight(p.y), wallCapByDepth(p.z)), bridge);
  float passage = smax(outline(p.zy), ax - wall, 3.0);
  float hull = smax(smin(passage, nostril(p), 3.0), ${f(s.SEPTUM_HALF)} - ax, 0.8);
  if (hull > 4.0) return hull;
  vec3 d = shelves(p);
  return smax(hull, -min(d.x, min(d.y, d.z)), 0.6);
}
float septum(vec3 p) { return smax(outline(p.zy) - 1.0, max(abs(p.x) - ${f(s.SEPTUM_HALF)}, -50.0 - p.z), 0.8); }

// Behind the nose
float softPalate(vec3 p) {
  vec3 q = vec3(0.0, p.yz);
  return smax(${tube('q', s.SOFT_PALATE, 3.2)}, abs(p.x) - mix(17.0, 4.0, ramp(-15.0, -25.0, p.y)), 2.0);
}
float nasopharynx(vec3 p) {
  float room = roundBox(p, vec3(0.0, 9.0, -64.0), vec3(15.0, 15.0, 13.0), 6.0);
  float throat = roundBox(p, vec3(0.0, -48.0, -71.0), vec3(13.0, 56.0, 6.5), 6.0);
  return smax(smin(room, throat, 6.0), -softPalate(p), 1.0);
}
float tongue(vec3 p) { return ellipsoid(p, vec3(0.0, -35.0, -34.0), vec3(22.0, 22.0, 33.5)); }
float mouth(vec3 p) {
  float space = ellipsoid(p, vec3(0.0, -31.0, -34.0), vec3(23.5, 22.0, 36.0));
  return smax(smax(smax(space, -tongue(p), 1.0), -softPalate(p), 1.0), -30.0 - p.y, 1.0);
}
float eustachian(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float trumpet = capsule(q, ${vec(s.EUSTACHIAN[0])}, ${vec(s.EUSTACHIAN[1])}, 3.4, 1.4);
  float canal = capsule(q, ${vec(s.EUSTACHIAN[1])}, ${vec(s.EUSTACHIAN[2])}, 1.4, 1.4);
  return min(smin(trumpet, canal, 1.0), ellipsoid(q, ${vec(s.MIDDLE_EAR.center)}, ${vec(s.MIDDLE_EAR.radii)}));
}
float earCanal(vec3 p) { return capsule(vec3(abs(p.x), p.yz), ${vec(s.EAR_CANAL.from)}, ${vec(s.EAR_CANAL.to)}, ${f(s.EAR_CANAL.radius)}, ${f(s.EAR_CANAL.radius)}); }

// Sinuses
float maxillary(vec3 p) {
  float o = abs(p.x) - 17.0;
  float d = smax(-o, o - 27.0, 4.0);
  d = smax(d, p.y - 27.0, 5.0);
  d = smax(d, (-5.0 + o * 0.62 - p.y) * 0.85, 6.0);
  d = smax(d, (p.z - 2.0 + o * 0.42) * 0.92, 6.0);
  d = smax(d, (-38.0 + o * 0.5 - p.z) * 0.89, 6.0);
  return smin(d, capsule(vec3(abs(p.x), p.yz), vec3(19.0, 23.5, -16.0), vec3(8.5, 25.5, -14.0), 1.5, 1.5), 1.5);
}
float frontal(vec3 p) {
  float d = FAR;
  if (p.x >= 0.0) { ${lobes(s.FRONTAL_LOBES.left)} }
  else { ${lobes(s.FRONTAL_LOBES.right)} }
  vec3 q = vec3(abs(p.x), p.yz);
  d = smax(d, 0.8 - q.x, 1.0);
  return smin(d, ${tube('q', s.FRONTAL_DUCT, 1.3)}, 2.0);
}
void cell(vec3 p, out int nearest, out float toWall) {
  const vec3 cells[${s.CELLS.length}] = ${list(s.CELLS)};
  nearest = 0;
  float best = FAR;
  for (int i = 0; i < ${s.CELLS.length}; i++) {
    vec3 w = p - cells[i];
    float d = dot(w, w);
    if (d < best) { best = d; nearest = i; }
  }
  vec3 n = cells[nearest];
  toWall = FAR;
  for (int i = 0; i < ${s.CELLS.length}; i++) {
    if (i == nearest) continue;
    vec3 w = p - cells[i];
    toWall = min(toWall, (dot(w, w) - best) / (2.0 * distance(cells[i], n)));
  }
}
${ethmoid('ethmoidAnterior', `nearest < ${s.ANTERIOR_CELLS.length}`, s.ANTERIOR_OPENINGS)}
${ethmoid('ethmoidPosterior', `nearest >= ${s.ANTERIOR_CELLS.length}`, s.POSTERIOR_OPENINGS)}
float sphenoid(vec3 p) {
  float left = roundBox(p, vec3(6.3, 39.5, -62.0), vec3(5.5, 8.5, 9.0), 4.0);
  float right = roundBox(p, vec3(-8.6, 39.0, -64.0), vec3(8.0, 9.5, 11.0), 5.0);
  return smin(min(left, right), capsule(vec3(abs(p.x), p.yz), vec3(3.9, 41.5, -56.0), vec3(2.6, 41.5, -44.0), 1.1, 1.1), 1.0);
}
float tearDuct(vec3 p) { vec3 q = vec3(abs(p.x), p.yz); return ${tube('q', s.TEAR_DUCT, 1.3)}; }

// Landmarks
float eye(vec3 p) { return distance(vec3(abs(p.x), p.yz), ${vec(s.EYE.center)}) - ${f(s.EYE.radius)}; }
float pituitary(vec3 p) { return ellipsoid(p, ${vec(s.PITUITARY.center)}, ${vec(s.PITUITARY.radii)}); }
float skull(vec3 p) { return ellipsoid(p, vec3(0.0, 68.0, -80.0), vec3(74.0, 90.0, 94.0)); }
float head(vec3 p) {
  float d = skull(p);
  if (d < -25.0) return d;
  vec3 q = vec3(abs(p.x), p.yz);
  d = smin(d, ellipsoid(q, vec3(0.0, 2.0, -46.0), vec3(61.0, 74.0, 57.0)), 18.0);
  d = smin(d, ellipsoid(q, vec3(0.0, -49.0, -21.0), vec3(33.0, 22.0, 31.0)), 16.0);
  d = smin(d, ellipsoid(q, vec3(36.0, 12.0, -13.0), vec3(19.0, 19.0, 20.0)), 14.0);
  // Pieces too far away to shape the skin here are skipped, which only changes distances deep inside or far outside.
  if (p.z > -25.0) {
  d = smax(d, -ellipsoid(q, vec3(31.0, 42.0, 18.0), vec3(17.0, 11.0, 14.0)), 10.0);
  d = smin(d, eye(p) - 1.4, 4.0);
  d = smin(d, capsule(q, vec3(9.0, 56.0, 7.0), vec3(37.0, 57.0, -2.0), 6.0, 6.0), 9.0);
  float nose = capsule(q, vec3(0.0, 48.0, 2.5), vec3(0.0, 28.0, 14.0), 6.0, 6.4);
  nose = smin(nose, capsule(q, vec3(0.0, 28.0, 14.0), vec3(0.0, 9.0, 24.5), 6.4, 9.0), 4.0);
  nose = smin(nose, capsule(q, vec3(7.0, 30.0, 6.0), vec3(10.0, 7.0, 13.0), 6.0, 8.0), 7.0);
  nose = smin(nose, ellipsoid(q, vec3(12.0, 4.5, 17.5), vec3(6.3, 7.5, 9.5)), 4.0);
  d = smin(d, nose, 5.0);
  d = smin(d, capsule(q, vec3(0.0, -9.0, 9.0), vec3(0.0, 1.0, 15.0), 7.5, 6.0), 5.0);
  d = smin(d, capsule(q, vec3(0.0, -17.5, 12.5), vec3(20.0, -21.5, 3.5), 5.0, 2.5), 4.0);
  d = smin(d, capsule(q, vec3(0.0, -28.5, 11.5), vec3(18.0, -24.5, 3.5), 5.2, 2.5), 2.0);
  }
  if (q.x > 45.0) {
  float ear = smax(ellipsoid(q, vec3(70.0, 32.0, -88.0), vec3(7.0, 29.0, 17.0)), -ellipsoid(q, vec3(78.0, 35.0, -85.0), vec3(7.0, 20.0, 10.0)), 4.0);
  d = smin(d, ear, 4.0);
  }
  if (q.y < 26.0) {
  float neck = length(vec2(q.x, (q.z + 90.0) * 1.02)) - 48.0;
  d = smin(d, max(neck, q.y - 10.0), 14.0);
  }
  return smax(d, ${f(s.NECK_CUT)} - q.y, 8.0);
}

${PART_IDS.map(bounded).join('')}

// Tissue
struct Tissue { vec3 color; float solid; int part; };

float brainFloor(vec3 p) {
  float side = ramp(12.0, 30.0, abs(p.x));
  float front = 51.5 + 6.0 * side, middle_ = 52.0 - 26.0 * side;
  float back = 52.0 - 48.0 * ramp(-78.0, -125.0, p.z);
  float base = p.z > -60.0 ? mix(front, middle_, ramp(-42.0, -58.0, p.z)) : min(middle_, back);
  return abs(p.x) < 10.0 && p.z < -88.0 ? base - 60.0 * ramp(-88.0, -96.0, p.z) * ramp(-116.0, -106.0, p.z) : base;
}
Tissue tissueAt(vec3 p) {
  float depth = -head(p);
  if (depth < -3.0) return Tissue(SKIN, depth, -1);
  if (abs(p.x) < 72.0 && p.y < 84.0 && p.z > -96.0) {
    float air = FAR, d;
    int space = -1;
    vec3 lining = LINING;
    ${AIR_PARTS.map((id) => `d = near_${id}(p); if (d < air) { air = d; space = ${index(id)}; lining = ${partColor(id)}; }`).join('\n    ')}
    float solid = min(depth, air);
    if (depth < 1.8) return Tissue(SKIN, solid, -1);
    ${[...SOLID_PARTS, 'softPalate' as const].map((id) => `if (near_${id}(p) < 0.0) return Tissue(${partColor(id)}, solid, ${index(id)});`).join('\n    ')}
    if (tongue(p) < 0.0) return Tissue(TONGUE, solid, -1);
    if (air < 1.0) return Tissue(lining, solid, space);
    if (eye(p) < 0.0) {
      bool iris = p.z > ${f(s.EYE.center[2] + 9.6)} && distance(vec2(abs(p.x), p.y), ${vec(s.EYE.center.slice(0, 2))}) < 6.0;
      return Tissue(iris ? IRIS : EYE_WHITE, solid, -1);
    }
    float gland = near_pituitary(p);
    if (gland < 0.0) return Tissue(${partColor('pituitary')}, solid, ${index('pituitary')});
    if (gland < 1.8 && p.y < 56.0) return Tissue(BONE, solid, -1);
    bool hardPalate = abs(p.x) < 24.0 && p.y < 0.0 && p.y > -7.0 && p.z < 3.0 && p.z > -48.0;
    bool sinus = ${SOFT.map((id) => `space != ${index(id)}`).join(' && ')};
    if (hardPalate || air < (sinus ? 2.8 : 2.2) && p.y > 0.0 && p.z < 4.0 + clamp(p.y - 48.0, 0.0, 6.0)) return Tissue(BONE, solid, -1);
    float arch = abs(ellipsoid(vec3(p.x, 0.0, p.z), vec3(0.0, 0.0, -39.0), vec3(24.0, 1000.0, 41.5))) + max(-39.0 - p.z, 0.0);
    if (arch < 3.1 && p.y < -10.0 && p.y > -34.0) return Tissue(abs(p.y + 22.5) < 0.5 ? LINING : TOOTH, solid, -1);
    if (arch < 5.5 && (p.y <= -34.0 && p.y > -56.0 || p.y >= -10.0 && p.y < -4.0)) return Tissue(BONE, solid, -1);
  }
  if (depth < 3.5) return Tissue(SKIN, depth, -1);
  float shell = -skull(p);
  float brain = min(shell - 11.0, p.y - brainFloor(p));
  if (brain > 0.0) return Tissue(BRAIN, depth, -1);
  if (brain > -4.5 && shell > 5.0) return Tissue(BONE, depth, -1);
  if (p.y < 6.0 && p.y > ${f(s.NECK_CUT)} && roundBox(vec3(p.x, 8.5 - mod(6.0 - p.y, 17.0), p.z), vec3(0.0, 0.0, -91.0), vec3(9.0, 7.2, 8.0), 2.0) < 0.0) return Tissue(BONE, depth, -1);
  return Tissue(FLESH, depth, -1);
}`;

/** Colors by position in PART_IDS. */
export const partColorTable = `const vec3 partColors[${PART_IDS.length}] = vec3[](${PART_IDS.map(partColor).join(', ')});`;

export const cutVertex = /* glsl */ `
varying vec3 vPoint;
void main() {
  vPoint = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Averages up to 4 points within each pixel, for smooth edges. Most pixels lie well inside one tissue:
 * when two points on opposite sides of the pixel agree, the other two are skipped.
 */
export const cutFragment = /* glsl */ `
varying vec3 vPoint;
uniform int selected;
${anatomy}
${partColorTable}

void main() {
  const vec2 offsets[4] = vec2[](vec2(-0.125, -0.375), vec2(0.125, 0.375), vec2(0.375, -0.125), vec2(-0.375, 0.125));
  vec3 right = dFdx(vPoint), up = dFdy(vPoint);
  vec4 sum = vec4(0.0), first, second;
  float count = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i == 2 && first == second) break;
    Tissue t = tissueAt(vPoint + right * offsets[i].x + up * offsets[i].y);
    // The face reaches a little into the air, to hide hairline gaps.
    vec4 seen = t.solid < -0.2 ? vec4(0.0) : vec4(t.part >= 0 && t.part == selected ? mix(partColors[t.part], vec3(1.0), ${f(SELECTED_LIFT)}) : t.color, 1.0);
    if (i == 0) first = seen; else if (i == 1) second = seen;
    sum += seen;
    count += 1.0;
  }
  if (sum.a == 0.0) discard;
  gl_FragColor = vec4(sum.rgb / sum.a, sum.a / count); // the edge covers part of the pixel
}`;
