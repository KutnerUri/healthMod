import { BackSide, CustomBlending, MeshStandardMaterial, OneFactor, ZeroFactor, type MeshStandardMaterialParameters, type Plane } from 'three';
import { AIR_PARTS, PARTS, PART_IDS, SOLID_PARTS, type PartId } from '../anatomy/parts';
import type { Field } from '../anatomy/sdf';
import { head, nostril } from '../anatomy/shape';
import { SELECTED_LIFT } from '../anatomy/tissue';
import { anatomy, partColorTable } from './cut-shader';

type AirPart = (typeof AIR_PARTS)[number];

/** Neighbors that open into each other: the shared part of each wall is left out, leaving a real hole. */
export const JOINS: Record<AirPart, readonly AirPart[]> = {
  cavity: ['nasopharynx', 'maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'],
  nasopharynx: ['cavity', 'mouth', 'eustachian'],
  mouth: ['nasopharynx'],
  maxillary: ['cavity'], frontal: ['cavity', 'ethmoidAnterior'], ethmoidAnterior: ['cavity', 'frontal'],
  ethmoidPosterior: ['cavity'], sphenoid: ['cavity'], eustachian: ['nasopharynx'], earCanal: [], tearDuct: ['cavity'],
};

/** Where the wall of a space is missing: negative inside a hole. The shader below has the same formula. */
export const hole = (id: AirPart): Field => (x, y, z) => {
  // The skin mesh has its own lining just inside the nostril.
  let d = Math.min(-0.6 - head(x, y, z), id === 'cavity' ? Math.max(nostril(x, y, z) - 1.2, y - 3, -1.6 - head(x, y, z)) : Infinity);
  for (const other of JOINS[id]) d = Math.min(d, PARTS[other].field(x, y, z) + 0.15);
  return d;
};

const index = (id: PartId) => PART_IDS.indexOf(id);
const joinMask = (id: AirPart) => JOINS[id].reduce((mask, other) => mask | (1 << index(other)), 0);

const shared = /* glsl */ `
varying vec3 vPoint;
uniform int mine, selected, joins;
${anatomy}
${partColorTable}

float hole(vec3 p) {
  float skinDepth = head(p);
  float d = -0.6 - skinDepth;
  if (mine == ${index('cavity')}) d = min(d, max(nostril(p) - 1.2, max(p.y - 3.0, -1.6 - skinDepth)));
  ${AIR_PARTS.map((id) => `if ((joins & ${1 << index(id)}) != 0) d = min(d, near_${id}(p) + 0.15);`).join('\n  ')}
  return d;
}
/** The shelf or space a point on the wall belongs to, as nearestPart in tissue.ts has it. */
int owner(vec3 p) {
  if (mine != ${index('cavity')}) return mine;
  ${SOLID_PARTS.map((id) => `if (near_${id}(p) < 0.45) return ${index(id)};`).join('\n  ')}
  float best = 3.0, d;
  int id = mine;
  ${AIR_PARTS.map((id) => `d = near_${id}(p); if (d < best) { best = d; id = ${index(id)}; }`).join('\n  ')}
  return id;
}
vec3 ownerColor(vec3 p) {
  int id = owner(p);
  return mix(sRGBTransferEOTF(vec4(partColors[id], 1.0)).rgb, vec3(1.0), id == selected ? ${SELECTED_LIFT} : 0.0);
}`;

const surface = /* glsl */ `
{
  float d = hole(vPoint);
  diffuseColor.a *= clamp(d / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a <= 0.0) discard;
  vec3 right = dFdx(vPoint) * 0.25, up = dFdy(vPoint) * 0.25;
  diffuseColor.rgb = mine == ${index('cavity')}
    ? (ownerColor(vPoint - right - up * 0.5) + ownerColor(vPoint + right + up * 0.5) + ownerColor(vPoint + right * 0.5 - up) + ownerColor(vPoint - right * 0.5 + up)) / 4.0
    : ownerColor(vPoint);
}`;

/** Color and alpha as they are, where part of a pixel is covered by samples instead of by blending. */
export const COVERAGE = { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

const addPoint = (vertexShader: string) => vertexShader
  .replace('#include <common>', '#include <common>\nvarying vec3 vPoint;')
  .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPoint = position;');

/** Leaves a closed shape out where another part comes through it. Two surfaces crossing at a slant would look torn. */
export function giveWay(material: MeshStandardMaterial, others: readonly PartId[]) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = addPoint(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPoint;\n${anatomy}`)
      .replace('#include <color_fragment>', `
{
  float d = FAR;
  ${others.map((id) => `d = min(d, near_${id}(vPoint));`).join('\n  ')}
  d -= 0.15;
  diffuseColor.a *= clamp(d / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a <= 0.0) discard;
}`);
  };
  material.customProgramCacheKey = () => `nose-cast-${others.join('-')}`;
  return material;
}

/** Holes and color borders are worked out at every pixel, so the size of the triangles never shows. */
export function wallMaterial(id: AirPart, clippingPlanes: Plane[], options: MeshStandardMaterialParameters = {}) {
  const uniforms = { mine: { value: index(id) }, joins: { value: joinMask(id) }, selected: { value: -1 } };
  const material = new MeshStandardMaterial({ roughness: 0.6, side: BackSide, clippingPlanes, ...(options.transparent ? {} : COVERAGE), ...options });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = addPoint(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${shared}`)
      .replace('#include <color_fragment>', surface);
  };
  material.customProgramCacheKey = () => 'nose-wall';
  return { material, select: (part?: PartId) => { uniforms.selected.value = part ? index(part) : -1; } };
}
