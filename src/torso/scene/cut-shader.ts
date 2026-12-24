import { COLORS, FAT_DEPTH, SKIN_DEPTH } from '../anatomy/tissue';
import { EDGE, GAP, NEAR, PART_IDS, partOf } from '../anatomy/parts';
import { FIXED, UNBREATHE_GLSL } from '../anatomy/motion';
import { SHAPE_GLSL, ShaderCode, num, vec } from '../anatomy/shape';
import { CAVITY, DOME, body } from '../anatomy/torso';

const rgb = (hex: string) => vec([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

export const cutVertex = /* glsl */ `
varying vec3 vPoint;
void main() {
  vPoint = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Colors the face of a cut. The anatomy is written out by the shapes themselves, so there is nothing
 * here to keep in step. `samples` points within each pixel (up to 4) are averaged, for smooth edges.
 */
export function cutFragment(shader: ShaderCode, samples: number) {
  const skin = body.glsl(shader, 'outer'), cavity = CAVITY.glsl(shader, 'outer'), dome = DOME.glsl(shader, 'inner');
  const parts = PART_IDS.map((id, i) => {
    const { shape, inside, color } = partOf(id);
    const own = shape.glsl(shader, 'p');
    return `
  p = ${FIXED.has(id) ? 'outer' : 'inner'};
  gap = gapTo(p, ${vec(shape.box.min)}, ${vec(shape.box.max)});
  own = gap > ${num(NEAR)} ? gap : ${own};
  d = smax(own, ${num(GAP)} - others, ${num(EDGE)});
  if (d < 0.0) {
    vec3 color = ${inside ? `mix(${rgb(inside.color)}, ${rgb(color)}, smoothstep(-0.3, 0.3, ${inside.shape.glsl(shader, 'p')}))` : rgb(color)};
    return paint(color, d, ${i});
  }
  others = min(others, own);`;
  }).join('');
  const code = /* glsl */ `
varying vec3 vPoint;
uniform int selected;
${SHAPE_GLSL}
${shader.functions.join('\n')}
${UNBREATHE_GLSL}

/** Parts get a thin dark edge. When some are selected, the rest step back. */
vec3 paint(vec3 color, float d, int part) {
  color *= mix(0.72, 1.0, smoothstep(0.0, 1.3, -d));
  if (selected == 0) return color;
  return (selected >> part & 1) == 1 ? mix(color, color * 1.12 + 0.05, 0.8) : mix(color, vec3(dot(color, vec3(0.33))), 0.35) * 0.82 + 0.13;
}
vec3 colorAt(vec3 at, out bool outside) {
  // Breathing moves the organs, so look up where this point is when the body rests.
  vec3 outer = atRest(at, false), inner = atRest(at, true), p;
  float depth = -(${skin});
  outside = depth < 0.0;
  if (depth < ${num(SKIN_DEPTH)}) return ${rgb(COLORS.SKIN)};
  float others = FAR, gap, own, d;${parts}
  vec3 rest = depth < ${num(FAT_DEPTH)} ? ${rgb(COLORS.FAT)}
    : ${cavity} > 0.0 ? ${rgb(COLORS.WALL)}
    : ${dome} < 0.0 || inner.y < 60.0 ? ${rgb(COLORS.INNER_FAT)} : ${rgb(COLORS.CHEST)};
  return paint(rest, -9.0, 31);
}

void main() {
  const vec2 offsets[4] = vec2[](vec2(-0.125, -0.375), vec2(0.125, 0.375), vec2(0.375, -0.125), vec2(-0.375, 0.125));
  vec3 right = dFdx(vPoint), up = dFdy(vPoint);
  vec3 sum = vec3(0.0);
  float count = 0.0;
  for (int i = 0; i < ${samples}; i++) {
    bool outside;
    vec3 color = colorAt(vPoint + right * offsets[i].x + up * offsets[i].y, outside);
    if (outside) continue;
    sum += color;
    count += 1.0;
  }
  if (count < ${num(samples / 2)}) discard;
  gl_FragColor = vec4(sum / count, 1.0);
}`;
  return code;
}
