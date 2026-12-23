import {
  BufferAttribute, BufferGeometry, Color, FrontSide, Group, Mesh, MeshStandardMaterial, ShaderMaterial, type Plane,
} from 'three';
import { PART_IDS, distanceTo, partOf, type PartId } from '../anatomy/parts';
import { COLORS } from '../anatomy/tissue';
import { grow } from '../anatomy/shape';
import { body } from '../anatomy/torso';
import type { View } from './cut';
import { surfaceNets, type Surface } from './surface-nets';

const toGeometry = ({ positions, normals, indices }: Surface) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
};

/** How see-through something is: `glass` shows only its outline, for `solid` 0 up to 1. */
const GLASS_ALPHA = /* glsl */ `
float glassAlpha(vec3 n, vec3 v, float solid) {
  float rim = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2);
  return mix(0.05 + 0.5 * rim, 1.0, solid);
}`;

const partMaterial = (color: string, solid: { value: number }) => {
  const material = new MeshStandardMaterial({ color, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.solid = solid;
    shader.fragmentShader = `uniform float solid;\n${GLASS_ALPHA}\n${shader.fragmentShader.replace(
      '#include <opaque_fragment>', 'diffuseColor.a = glassAlpha(normal, vViewPosition, solid);\n#include <opaque_fragment>')}`;
  };
  return material;
};

/** Skin that turns to glass: see-through where it faces you, visible at the outline. */
const skinMaterial = () =>
  new ShaderMaterial({
    transparent: true, clipping: true,
    uniforms: { fade: { value: 1 }, color: { value: new Color(COLORS.SKIN) } },
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mvPosition.xyz;
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float fade; uniform vec3 color;
      varying vec3 vN; varying vec3 vV;
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vN); vec3 v = normalize(vV);
        float key = max(dot(n, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
        float fill = max(dot(n, normalize(vec3(0.8, 0.1, 0.4))), 0.0);
        float rim = pow(1.0 - abs(dot(n, v)), 2.2);
        vec3 lit = color * (0.42 + 0.62 * key + 0.2 * fill) + vec3(0.10, 0.03, 0.01) * rim;
        float glass = min(fade / 0.6, 1.0) * (0.04 + 0.6 * rim);
        gl_FragColor = vec4(lit, mix(glass, 1.0, smoothstep(0.5, 1.0, fade)));
        #include <colorspace_fragment>
      }`,
  });

/** Shown whole in front of a front cut, because they run at a slant and no flat cut can follow them. */
const LONG: readonly PartId[] = ['ureters', 'aorta', 'cava'];
const BONES: readonly PartId[] = ['spine', 'ribs', 'pelvis'];
const FADE_MS = 160;

interface PartMesh { mesh: Mesh<BufferGeometry, MeshStandardMaterial>; solid: { value: number }; wanted: number }

/** All surfaces of the body, and how they look in each kind of view. */
export class Model {
  readonly group = new Group();
  private readonly parts = new Map<PartId, PartMesh>();
  private readonly skin: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly skinDepth: Mesh;

  constructor(private readonly clip: Plane[]) {
    for (const id of PART_IDS) {
      const { shape, color, cell = 2.4 } = partOf(id);
      const solid = { value: 1 };
      const field = (x: number, y: number, z: number) => distanceTo(id, x, y, z);
      const mesh = new Mesh(toGeometry(surfaceNets(field, grow(shape, 2 * cell).box, cell)), partMaterial(color, solid));
      this.parts.set(id, { mesh, solid, wanted: 1 });
      this.group.add(mesh);
    }
    const geometry = toGeometry(surfaceNets(body.at, grow(body, 10).box, 4.5));
    this.skin = new Mesh(geometry, skinMaterial());
    this.skin.material.clippingPlanes = clip;
    this.skin.renderOrder = 11;
    // Drawn just before the skin and invisibly, so only the nearest layer of glass shows.
    this.skinDepth = new Mesh(geometry, new MeshStandardMaterial({ colorWrite: false, transparent: true, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
    this.skinDepth.renderOrder = 10;
    this.group.add(this.skin, this.skinDepth);
  }

  show({ view, skin, hidden, selected }: { view: View; skin: number; hidden: ReadonlySet<PartId>; selected: readonly PartId[] }) {
    const cut = view !== 'whole' && view !== 'behind';
    for (const [id, part] of this.parts) {
      const { mesh } = part;
      const chosen = selected.includes(id);
      const long = view === 'front' && LONG.includes(id) && !hidden.has(id);
      // In a cut, the rest of a selected part shows through as an outline.
      const ghost = cut && !long && chosen;
      mesh.visible = cut ? long || ghost : skin < 1 && !hidden.has(id);
      const keepsBody = !selected.length || chosen || (BONES.includes(id) && !(view === 'whole' && id === 'ribs'));
      part.wanted = ghost ? 0 : keepsBody || long ? 1 : 0;
      mesh.material.clippingPlanes = ghost ? this.clip : null;
      mesh.material.depthTest = !ghost;
      mesh.renderOrder = ghost ? 20 : 0;
      mesh.material.emissive.set(chosen ? partOf(id).color : '#000000');
      mesh.material.emissiveIntensity = 0.22;
      if (cut) part.solid.value = part.wanted;
      this.applySolid(part);
    }
    const fade = cut ? 1 : skin;
    this.skin.visible = this.skinDepth.visible = fade > 0.01;
    this.skin.material.uniforms.fade.value = fade;
  }

  /** Moves see-through parts a little toward how they should be. Returns whether any are still changing. */
  fade(ms: number) {
    let moving = false;
    for (const part of this.parts.values()) {
      const gap = part.wanted - part.solid.value;
      if (gap === 0) continue;
      part.solid.value = Math.abs(gap) < 0.01 ? part.wanted : part.solid.value + gap * (1 - Math.exp(-ms / FADE_MS));
      this.applySolid(part);
      moving ||= part.solid.value !== part.wanted;
    }
    return moving;
  }

  private applySolid({ mesh, solid }: PartMesh) {
    const clear = solid.value < 1;
    const { material } = mesh;
    if (material.transparent !== clear) material.needsUpdate = true;
    material.transparent = clear;
    material.depthWrite = !clear;
    material.side = FrontSide;
  }

  /** Meshes a tap can land on, and whether each is solid. */
  targets() {
    return [...this.parts].filter(([, { mesh }]) => mesh.visible).map(([id, { mesh, wanted }]) => ({ id, mesh, solid: wanted === 1 }));
  }
}
