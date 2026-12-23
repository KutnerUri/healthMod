import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial, ShaderMaterial, SphereGeometry, Plane, Vector3,
  type Intersection, type MeshStandardMaterialParameters, type Raycaster,
} from 'three';
import { AIR_PARTS, PARTS, SOLID_PARTS, type Part, type PartId } from '../anatomy/parts';
import { smax, type Field } from '../anatomy/sdf';
import { EYE, NECK_CUT, head, skin } from '../anatomy/shape';
import type { Axis } from './cut';
import { surfaceNets, withMirror, type Surface } from './surface-nets';
import { addDistances, giveWay, hole, wallMaterial } from './walls';

type AirPart = (typeof AIR_PARTS)[number];
type ModelPart = AirPart | (typeof SOLID_PARTS)[number];
const isAir = (id: ModelPart): id is AirPart => (AIR_PARTS as readonly PartId[]).includes(id);

/** How finely each part is meshed, in mm. */
const CELLS: Record<ModelPart, number> = {
  cavity: 0.75, nasopharynx: 0.7, mouth: 1.3, maxillary: 1,
  frontal: 0.9, ethmoidAnterior: 0.65, ethmoidPosterior: 0.65, sphenoid: 0.9, eustachian: 0.5, earCanal: 0.6, tearDuct: 0.6,
  septum: 0.6, inferior: 0.75, middle: 0.65, superior: 0.55,
};
/** A plane that removes nothing. With a plane at all times, one shader serves every cut. */
const NO_CUT = [new Plane(new Vector3(1, 0, 0), 1e4)];
/** Fine enough for the nostrils and lips. */
const SKIN_CELL = 1.2;

/** The closed surface of a part. */
const build = (id: ModelPart): Surface => {
  const { field, box, mirror }: Part = PARTS[id];
  let inside: Field = field;
  let around = box;
  // Air stops at the nostril rim and where the ear opens. The rim is rounded, as a thin sliver would come out ragged.
  if (id === 'cavity' || id === 'earCanal') inside = (x, y, z) => smax(field(x, y, z), head(x, y, z), 2);
  // Shelves run on into the bone. End them with a rounded cap just past the wall they grow from.
  if (id === 'inferior' || id === 'middle' || id === 'superior') {
    const end = box.max[0] + 0.5;
    inside = (x, y, z) => smax(field(x, y, z), x - end, 1);
    around = { min: box.min, max: [end + 2, box.max[1], box.max[2]] };
  }
  const surface = surfaceNets(inside, around, CELLS[id]);
  return mirror ? withMirror(surface) : surface;
};

const toGeometry = ({ positions, normals, indices }: Surface) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
};

/** Skin that turns to glass: see-through where it faces you, visible at the outline. */
const skinMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    clipping: true,
    uniforms: { fade: { value: 1 }, color: { value: new Color('#dcb8a0') } },
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying vec3 vPoint;
      void main() {
        vPoint = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mvPosition.xyz;
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float fade; uniform vec3 color;
      varying vec3 vN; varying vec3 vV; varying vec3 vPoint;
      // A drawn line of the given half-width around distance 0.
      float stroke(float d, float width) { float soft = fwidth(d) + 0.15; return smoothstep(width + soft, width - soft, abs(d)) * step(0.0, width); }
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vN); vec3 v = normalize(vV);
        float key = max(dot(n, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
        float fill = max(dot(n, normalize(vec3(0.8, 0.1, 0.4))), 0.0);
        float rim = pow(1.0 - abs(dot(n, v)), 2.2);
        vec3 lit = color * (0.42 + 0.62 * key + 0.2 * fill) + vec3(0.10, 0.03, 0.01) * rim;
        // Closed eyes: the lash line and, fainter, the fold of the upper lid.
        vec2 eye = vec2(abs(vPoint.x) - ${EYE.center[0].toFixed(1)}, vPoint.y - ${EYE.center[1].toFixed(1)});
        float taper = 1.0 - eye.x * eye.x / 169.0;
        float lash = stroke(eye.y + 4.6 - 0.022 * eye.x * eye.x, 0.75 * taper);
        float fold = stroke(eye.y - 6.5 + 0.03 * eye.x * eye.x, 0.4 * taper);
        lit = mix(lit, vec3(0.13, 0.06, 0.04), step(-20.0, vPoint.z) * max(0.8 * lash, 0.3 * fold));
        float glass = fade * (0.12 + 0.88 * rim);
        gl_FragColor = vec4(lit, mix(glass, 1.0, smoothstep(0.6, 1.0, fade)));
        #include <colorspace_fragment>
      }`,
  });

/** Shown whole in every cut, because they run at a slant and no flat cut can follow them. */
const TUBES: readonly ModelPart[] = ['eustachian', 'earCanal'];
/** Parts that show through the surface of another. */
const COMING_THROUGH: Partial<Record<ModelPart, readonly PartId[]>> = { cavity: SOLID_PARTS, inferior: ['tearDuct'] };
const SINUSES: readonly ModelPart[] = ['maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'];

/** How the shapes of the glass head look: each one's opacity, and how much it glows as the selected part. */
export interface GlassPose { face: number; eyes: boolean; opacity: (id: PartId) => number; glow: (id: PartId) => number }

type Wall = ReturnType<typeof wallMaterial>;
interface PartMeshes {
  /** The closed shape, for the glass head. */
  cast: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** The same surface seen from inside, with holes where it opens into its neighbors: what you see through a cut. */
  wall?: Mesh;
  /** The closed shape showing faintly through the tissue of a cut head. */
  ghost?: Mesh<BufferGeometry, MeshStandardMaterial>;
}

/** All meshes of the head. It can pose as a cut head or as a glass head. */
export class Model {
  readonly group = new Group();
  private readonly parts = new Map<ModelPart, PartMeshes>();
  private readonly walls: Wall[] = [];
  private readonly skin: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly skinDepth: Mesh;
  private readonly tubes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  private readonly eyes = new Group();

  constructor(private readonly clip: Plane[]) {
    for (const id of [...AIR_PARTS, ...SOLID_PARTS]) this.addPart(id);

    const c = SKIN_CELL;
    const half = surfaceNets(skin, { min: [-1.5 * c, NECK_CUT - 4, -180], max: [86, 164, 40] }, c);
    // Pull the edge onto the midline, so the two halves meet without overlapping.
    for (let i = 0; i < half.positions.length; i += 3) if (half.positions[i] < c / 2) half.positions[i] = half.normals[i] = 0;
    const geometry = toGeometry(withMirror(half));
    this.skin = new Mesh(geometry, skinMaterial());
    this.skin.material.clippingPlanes = clip;
    this.skin.renderOrder = 11;
    // Drawn just before the skin and invisibly, so only the nearest layer of glass shows. It counts as
    // transparent so that it comes after the see-through casts and does not hide them.
    this.skinDepth = new Mesh(geometry, new MeshStandardMaterial({ colorWrite: false, transparent: true, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
    this.skinDepth.renderOrder = 10;
    this.group.add(this.skin, this.skinDepth);

    const [x, y, z] = EYE.center;
    for (const side of [-1, 1]) {
      const ball = new Mesh(new SphereGeometry(EYE.radius, 32, 24), new MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.35 }));
      ball.position.set(x * side, y, z);
      const iris = new Mesh(new SphereGeometry(EYE.radius + 0.15, 32, 8, 0, Math.PI * 2, 0, 0.5), new MeshStandardMaterial({ color: '#4d6b80', roughness: 0.3 }));
      iris.rotation.x = Math.PI / 2;
      ball.add(iris);
      this.eyes.add(ball);
    }
    this.group.add(this.eyes);
  }

  private addPart(id: ModelPart) {
    const geometry = toGeometry(build(id));
    const inTheWay = COMING_THROUGH[id];
    addDistances(geometry, id, inTheWay);
    const { color } = PARTS[id];
    const add = <M extends MeshStandardMaterial>(material: M, renderOrder = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = renderOrder;
      this.group.add(mesh);
      return mesh;
    };
    // Always counted as transparent, so nothing has to be compiled again when it fades.
    const material = new MeshStandardMaterial({ color, roughness: 0.55, transparent: true, emissive: color });
    const meshes: PartMeshes = { cast: add(inTheWay ? giveWay(material) : material) };
    this.parts.set(id, meshes);
    if (!isAir(id)) return;

    const wall = (options?: MeshStandardMaterialParameters) => {
      const made = wallMaterial(id, this.clip, options);
      this.walls.push(made);
      return made.material;
    };
    meshes.wall = add(wall());
    if (SINUSES.includes(id)) meshes.ghost = add(new MeshStandardMaterial({ color, roughness: 0.55, transparent: true, depthTest: false, depthWrite: false }), 20);
    // The second one shows through the tissue where the tube runs behind the cut.
    if (TUBES.includes(id)) this.tubes.push(
      add(wall({ roughness: 0.55, side: DoubleSide })),
      add(wall({ side: FrontSide, opacity: 0.4, transparent: true, depthTest: false, depthWrite: false }), 20),
    );
  }

  /** `ghosts` (0 to 1) is how clearly the sinuses show through the tissue. */
  poseCut(axis: Axis, ghosts: number, selected?: PartId) {
    for (const wall of this.walls) wall.select(selected);
    for (const tube of this.tubes) {
      tube.visible = true;
      // From the side, the near half of the head is gone, and its tubes go with it.
      tube.material.clippingPlanes = axis === 'side' ? this.clip : NO_CUT;
    }
    for (const { cast, wall, ghost } of this.parts.values()) {
      cast.visible = false;
      if (wall) wall.visible = true;
      if (ghost) {
        ghost.visible = ghosts > 0;
        ghost.material.opacity = 0.3 * ghosts;
      }
    }
    this.eyes.visible = false;
    this.showSkin(1);
  }

  poseGlass({ face, eyes, opacity, glow }: GlassPose) {
    for (const tube of this.tubes) tube.visible = false;
    for (const [id, { cast, wall, ghost }] of this.parts) {
      if (wall) wall.visible = false;
      if (ghost) ghost.visible = false;
      const solid = opacity(id);
      cast.visible = face < 1 && solid > 0.004;
      cast.material.opacity = solid;
      cast.material.depthWrite = solid > 0.99;
      cast.material.emissiveIntensity = 0.3 * glow(id);
      cast.renderOrder = solid > 0.99 ? 0 : 2;
    }
    this.eyes.visible = eyes && face < 1;
    this.showSkin(face);
  }

  private showSkin(fade: number) {
    this.skin.visible = this.skinDepth.visible = fade > 0.01;
    this.skin.material.uniforms.fade.value = fade;
  }

  /** The nearest thing a tap hits in the glass head. */
  castAt(ray: Raycaster): PartId | undefined {
    const visible = [...this.parts].filter(([, { cast }]) => cast.visible);
    const hit = ray.intersectObjects(visible.map(([, { cast }]) => cast), false)[0];
    return visible.find(([, { cast }]) => cast === hit?.object)?.[0];
  }

  /** The nearest wall a tap hits in the cut head, seen through its holes. */
  wallAt(ray: Raycaster, isKept: (point: Vector3) => boolean): Vector3 | undefined {
    let best: Intersection | undefined;
    for (const [id, { wall }] of this.parts) {
      if (!wall || !isAir(id)) continue;
      const isHole = hole(id);
      const hit = ray.intersectObject(wall, false).find(({ point: p }) => isKept(p) && isHole(p.x, p.y, p.z) > 0);
      if (hit && (!best || hit.distance < best.distance)) best = hit;
    }
    return best?.point;
  }
}
