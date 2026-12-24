import {
  BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, ShaderMaterial, type Plane,
} from 'three';
import { bendGlsl, bendOf, type Bend, type Moves } from '../anatomy/motion';
import { PART_IDS, partOf, type PartId } from '../anatomy/parts';
import { COLORS } from '../anatomy/tissue';
import { AXES, axisOf, type Axis, type View } from './cut';
import { toGeometry } from './geometry';
import type { Surfaces } from './surfaces';

/** How see-through something is: `glass` shows only its outline, for `solid` 0 up to 1. */
const GLASS_ALPHA = /* glsl */ `
float glassAlpha(vec3 n, vec3 v, float solid) {
  float rim = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2);
  return mix(0.05 + 0.5 * rim, 1.0, solid);
}`;

const partMaterial = (bend: Bend, moves: Moves, color: string, solid: { value: number }, seen: { value: number }) => {
  const material = new MeshStandardMaterial({ color, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { solid, seen }, moves.uniforms);
    shader.vertexShader = `${bendGlsl(bend)}\n${shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bent(position, normal);')}`;
    // A squeezed ring is darker, and easier to see in glass.
    shader.fragmentShader = `uniform float solid, seen;\nvarying float vSqueeze;\n${GLASS_ALPHA}\n${shader.fragmentShader.replace(
      '#include <opaque_fragment>', 'outgoingLight *= 1.0 - 0.45 * vSqueeze;\ndiffuseColor.a = min(1.0, glassAlpha(normal, vViewPosition, solid) + 0.5 * vSqueeze) * seen;\n#include <opaque_fragment>')}`;
  };
  // Materials that bend differently are different programs.
  material.customProgramCacheKey = () => bend;
  return material;
};

/** Skin that turns to glass: see-through where it faces you, visible at the outline. */
const skinMaterial = (moves: Moves) =>
  new ShaderMaterial({
    transparent: true, clipping: true,
    uniforms: { ...moves.uniforms, fade: { value: 1 }, color: { value: new Color(COLORS.SKIN) } },
    vertexShader: /* glsl */ `
      ${bendGlsl('outer')}
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(bent(position, normal), 1.0);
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

/** How a part looks in the whole body, each from 0 to 1. */
export interface Style {
  /** 0 is glass. */
  solid: number;
  /** 0 is gone. */
  seen: number;
  /** Lit up because it is selected. */
  glow: number;
}
interface PartMesh { mesh: Mesh<BufferGeometry, MeshStandardMaterial>; solid: { value: number }; seen: { value: number } }

/** All surfaces of the body, and how they look whole and cut. */
export class Model {
  readonly group = new Group();
  private readonly parts = new Map<PartId, PartMesh>();
  private readonly skin: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly skinDepth: Mesh;

  constructor(private readonly clip: Plane[], surfaces: Surfaces, moves: Moves) {
    for (const id of PART_IDS) {
      const solid = { value: 1 }, seen = { value: 1 };
      const mesh = new Mesh(toGeometry(surfaces.get(id)!), partMaterial(bendOf(id), moves, partOf(id).color, solid, seen));
      mesh.material.emissive.set(partOf(id).color);
      this.parts.set(id, { mesh, solid, seen });
      this.group.add(mesh);
    }
    const geometry = toGeometry(surfaces.get('skin')!);
    this.skin = new Mesh(geometry, skinMaterial(moves));
    this.skin.material.clippingPlanes = clip;
    this.skin.renderOrder = 11;
    // Drawn just before the skin and invisibly, so only the nearest layer of glass shows.
    const depth = new MeshStandardMaterial({ colorWrite: false, transparent: true, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, moves.uniforms);
      shader.vertexShader = `${bendGlsl('outer')}\n${shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bent(position, normal);')}`;
    };
    depth.customProgramCacheKey = () => 'skin depth';
    this.skinDepth = new Mesh(geometry, depth);
    this.skinDepth.renderOrder = 10;
    this.group.add(this.skin, this.skinDepth);
  }

  /** The whole body. */
  poseWhole(skin: number, styles: ReadonlyMap<PartId, Style>) {
    for (const [id, part] of this.parts) {
      const style = styles.get(id)!;
      part.mesh.visible = skin < 1 && style.seen > 0.01;
      this.applyStyle(part, style);
    }
    this.setSkin(skin);
  }

  /** What is left of the body behind a cut. The cut face itself is drawn by the slice. */
  poseCut(axis: Axis, at: number, hidden: ReadonlySet<PartId>, selected: readonly PartId[]) {
    for (const [id, part] of this.parts) {
      const chosen = selected.includes(id);
      const long = axis === 'front' && LONG.includes(id) && !hidden.has(id);
      // Where a cut passes through a selected part, the rest of it shows as an outline.
      const { min, max } = partOf(id).shape.box;
      const ghost = !long && chosen && min[AXES[axis].normal] < at && at < max[AXES[axis].normal];
      part.mesh.visible = long || ghost;
      this.applyStyle(part, { solid: ghost ? 0 : 1, seen: 1, glow: Number(chosen) }, ghost);
    }
    this.setSkin(1);
  }

  private setSkin(fade: number) {
    this.skin.visible = this.skinDepth.visible = fade > 0.01;
    this.skin.material.uniforms.fade.value = fade;
  }

  private applyStyle({ mesh, solid, seen }: PartMesh, style: Style, ghost = false) {
    const { material } = mesh;
    const clear = style.solid < 1 || style.seen < 1;
    if (material.transparent !== clear) material.needsUpdate = true;
    material.transparent = clear;
    material.depthWrite = !clear || (style.solid > 0.6 && style.seen > 0.6);
    material.depthTest = !ghost;
    material.clippingPlanes = ghost ? this.clip : null;
    material.emissiveIntensity = 0.22 * style.glow;
    mesh.renderOrder = ghost ? 20 : 0;
    solid.value = style.solid;
    seen.value = style.seen;
  }

  /** Meshes a tap can land on, and whether each is solid. */
  targets() {
    return [...this.parts].filter(([, { mesh }]) => mesh.visible).map(([id, { mesh, solid }]) => ({ id, mesh, solid: solid.value > 0.5 }));
  }
}

/** How a part should look in the whole body, given what is selected. */
export function styleOf(id: PartId, { hidden, selected, view, clear = [], solid = [] }: { hidden: ReadonlySet<PartId>; selected: readonly PartId[]; view: View; clear?: readonly PartId[]; solid?: readonly PartId[] }): Style {
  const chosen = selected.includes(id);
  const keepsBody = !selected.length || chosen || (BONES.includes(id) && !(view !== 'behind' && id === 'ribs'));
  // On the way to a cut and back, ribs would hide the organs that the cut goes through.
  const covers = id === 'ribs' && !!axisOf(view) && !chosen;
  return { solid: covers || clear.includes(id) ? 0.22 : Number(keepsBody || solid.includes(id)), seen: Number(!hidden.has(id)), glow: Number(chosen) };
}
