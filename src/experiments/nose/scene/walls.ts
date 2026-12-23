import {
  BackSide, BufferAttribute, Color, CustomBlending, MeshStandardMaterial, OneFactor, ZeroFactor,
  type BufferGeometry, type MeshStandardMaterialParameters, type Plane,
} from 'three';
import { AIR_PARTS, PARTS, SOLID_PARTS, type PartId } from '../anatomy/parts';
import type { Field } from '../anatomy/sdf';
import { head, nostril } from '../anatomy/shape';
import { SELECTED_LIFT } from '../anatomy/tissue';

type AirPart = (typeof AIR_PARTS)[number];

/** Neighbors that open into each other: the shared part of each wall is left out, leaving a real hole. */
export const JOINS: Record<AirPart, readonly AirPart[]> = {
  cavity: ['nasopharynx', 'maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'],
  nasopharynx: ['cavity', 'mouth', 'eustachian'],
  mouth: ['nasopharynx'],
  maxillary: ['cavity'], frontal: ['cavity', 'ethmoidAnterior'], ethmoidAnterior: ['cavity', 'frontal'],
  ethmoidPosterior: ['cavity'], sphenoid: ['cavity'], eustachian: ['nasopharynx'], earCanal: [], tearDuct: ['cavity'],
};

/** Where the wall of a space is missing: negative inside a hole. */
export const hole = (id: AirPart): Field => (x, y, z) => {
  // The skin mesh has its own lining just inside the nostril.
  let d = Math.min(-0.6 - head(x, y, z), id === 'cavity' ? Math.max(nostril(x, y, z) - 1.2, y - 3, -1.6 - head(x, y, z)) : Infinity);
  for (const other of JOINS[id]) d = Math.min(d, PARTS[other].field(x, y, z) + 0.15);
  return d;
};

/** How close to a shelf the wall of the cavity takes the shelf's color, as nearestPart in tissue.ts has it. */
const SHELF_REACH = 0.45;

/**
 * Distances that say where a wall is missing and whose color it has, stored in the mesh. They change
 * evenly between corners, so the borders drawn from them are smooth, and cost next to nothing to draw.
 */
export function addDistances(geometry: BufferGeometry, id: PartId, others: readonly PartId[] = []) {
  const points = geometry.getAttribute('position');
  const store = (name: string, fields: readonly Field[]) => {
    const values = new Float32Array(points.count * fields.length);
    for (let i = 0, at = 0; i < points.count; i++) for (const field of fields) values[at++] = field(points.getX(i), points.getY(i), points.getZ(i));
    geometry.setAttribute(name, new BufferAttribute(values, fields.length));
  };
  if ((AIR_PARTS as readonly PartId[]).includes(id)) store('opening', [hole(id as AirPart)]);
  if (id === 'cavity') store('shelves', SOLID_PARTS.map((part) => PARTS[part].field));
  if (others.length) store('apart', [(x, y, z) => Math.min(...others.map((part) => PARTS[part].field(x, y, z))) - 0.15]);
}

/** Leaves out the part of a surface where `d` is negative, with a soft edge one pixel wide. */
const leaveOut = (d: string) => /* glsl */ `
  diffuseColor.a *= clamp(${d} / max(fwidth(${d}), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a <= 0.0) discard;`;

/** Color and alpha as they are, where part of a pixel is covered by samples instead of by blending. */
export const COVERAGE = { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

/** Hands values stored in the mesh on to every pixel. */
const pass = (vertexShader: string, values: Record<string, string>) => {
  const names = Object.entries(values);
  return vertexShader
    .replace('#include <common>', `#include <common>\n${names.map(([name, type]) => `attribute ${type} ${name}; varying ${type} v_${name};`).join('\n')}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${names.map(([name]) => `v_${name} = ${name};`).join(' ')}`);
};

/** Leaves a closed shape out where another part comes through it. Two surfaces crossing at a slant would look torn. */
export function giveWay(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = pass(shader.vertexShader, { apart: 'float' });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float v_apart;')
      .replace('#include <color_fragment>', leaveOut('v_apart'));
  };
  material.customProgramCacheKey = () => 'nose-cast';
  return material;
}

const WHITE = new Color('white');
const SHELF_COUNT = SOLID_PARTS.length;

/** The wall of a space, with holes where it opens into its neighbors. The cavity's wall also shows its shelves. */
export function wallMaterial(id: AirPart, clippingPlanes: Plane[], options: MeshStandardMaterialParameters = {}) {
  const color = (part: PartId, lifted?: PartId) => new Color(PARTS[part].color).lerp(WHITE, part === lifted ? SELECTED_LIFT : 0);
  const shelfColors = { value: SOLID_PARTS.map((part) => color(part)) };
  const hasShelves = id === 'cavity';
  let selected: PartId | undefined;
  const material = new MeshStandardMaterial({ color: color(id), roughness: 0.6, side: BackSide, clippingPlanes, ...(options.transparent ? {} : COVERAGE), ...options });
  material.onBeforeCompile = (shader) => {
    const shelves = `vec${SHELF_COUNT}`;
    shader.uniforms.shelfColors = shelfColors;
    shader.vertexShader = pass(shader.vertexShader, { opening: 'float', ...(hasShelves && { shelves }) });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float v_opening;${hasShelves ? `\nvarying ${shelves} v_shelves; uniform vec3 shelfColors[${SHELF_COUNT}];` : ''}`)
      .replace('#include <color_fragment>', `${leaveOut('v_opening')}${hasShelves ? `
  ${shelves} near = clamp((${SHELF_REACH} - v_shelves) / max(fwidth(v_shelves), 1e-4) + 0.5, 0.0, 1.0);
  for (int i = ${SHELF_COUNT - 1}; i >= 0; i--) diffuseColor.rgb = mix(diffuseColor.rgb, shelfColors[i], near[i]);` : ''}`);
  };
  material.customProgramCacheKey = () => `nose-wall-${hasShelves}`;
  return {
    material,
    select(part?: PartId) {
      if (part === selected) return;
      selected = part;
      material.color.copy(color(id, part));
      shelfColors.value.forEach((value, i) => value.copy(color(SOLID_PARTS[i], part)));
    },
  };
}
