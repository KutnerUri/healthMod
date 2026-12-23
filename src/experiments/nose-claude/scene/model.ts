import {
  BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial,
  ShaderMaterial, SphereGeometry, type Plane,
} from 'three';
import { AIR_PARTS, PARTS, SOLID_PARTS, type Part, type PartId } from '../anatomy/parts';
import { smax, type Field } from '../anatomy/sdf';
import { EYE, NECK_CUT, head, nostril, skin } from '../anatomy/shape';
import { COLORS, nearestPart } from '../anatomy/tissue';
import type { Axis } from './cut';
import { surfaceNets, trim, withMirror, type Surface } from './surface-nets';

type ModelPart = (typeof AIR_PARTS)[number] | (typeof SOLID_PARTS)[number];

/** How finely each part is meshed, in mm. */
const CELLS: Record<ModelPart, number> = {
  cavity: 0.75, nasopharynx: 1.2, mouth: 1.3, maxillary: 1,
  frontal: 0.9, ethmoidAnterior: 0.65, ethmoidPosterior: 0.65, sphenoid: 0.9, eustachian: 0.8, earCanal: 0.8, tearDuct: 0.6,
  septum: 0.9, inferior: 0.75, middle: 0.65, superior: 0.55,
};
/** Neighbors that open into each other: the shared part of each surface is removed, leaving a real hole. */
const JOINS: Partial<Record<ModelPart, readonly ModelPart[]>> = {
  cavity: ['nasopharynx', 'maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'],
  nasopharynx: ['cavity', 'mouth', 'eustachian'],
  mouth: ['nasopharynx'],
  maxillary: ['cavity'], frontal: ['cavity', 'ethmoidAnterior'], ethmoidAnterior: ['cavity', 'frontal'],
  ethmoidPosterior: ['cavity'], sphenoid: ['cavity'], eustachian: ['nasopharynx'], earCanal: [], tearDuct: ['cavity'],
};

/** `cast` is the closed shape of a part. `wall` has holes where it opens into its neighbors. */
const build = (id: ModelPart): { cast: Surface; wall?: Surface } => {
  const { field, box, mirror }: Part = PARTS[id];
  const finish = (surface: Surface) => (mirror ? withMirror(surface) : surface);
  // Air stops at the nostril rim and where the ear opens.
  const inside: Field = id === 'cavity' || id === 'earCanal' ? (x, y, z) => smax(field(x, y, z), head(x, y, z), 0.5) : field;
  const surface = surfaceNets(inside, box, CELLS[id]);
  const joins = JOINS[id];
  if (!joins) return { cast: finish(surface) };
  const open: Field = (x, y, z) => {
    // The skin mesh has its own lining just inside the nostril.
    let d = Math.min(-0.6 - head(x, y, z), id === 'cavity' ? Math.max(nostril(x, y, z) - 1.2, y - 5, -4 - head(x, y, z)) : Infinity);
    for (const other of joins) d = Math.min(d, PARTS[other].field(x, y, z) + 0.15);
    return d;
  };
  return { cast: finish(surface), wall: finish(trim(surface, open)) };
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
const SINUSES: readonly ModelPart[] = ['maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'tearDuct'];

/** All meshes of the head, and how they look in each kind of view. */
export class Model {
  readonly group = new Group();
  private readonly parts = new Map<ModelPart, { cast: Mesh; wall?: Mesh; wallOwners?: (PartId | undefined)[] }>();
  private readonly skin: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly skinDepth: Mesh;
  private readonly tubes: { solid: Mesh<BufferGeometry, MeshStandardMaterial>; ghost: Mesh<BufferGeometry, MeshStandardMaterial> }[] = [];
  private readonly eyes = new Group();

  constructor(private readonly clip: Plane[]) {
    for (const id of [...AIR_PARTS, ...SOLID_PARTS]) this.addPart(id);

    const c = 2.4;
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
    const { cast: closed, wall: open } = build(id);
    const cast = new Mesh(toGeometry(closed), new MeshStandardMaterial({ color: PARTS[id].color, roughness: 0.55, side: DoubleSide }));
    this.group.add(cast);
    if (!open) {
      this.parts.set(id, { cast });
      return;
    }
    // The same surface seen from inside: the walls you look at through a cut.
    const inner = toGeometry(open);
    const p = inner.getAttribute('position');
    const owners: (PartId | undefined)[] = [];
    for (let i = 0; i < p.count; i++) owners.push(id === 'cavity' ? nearestPart(p.getX(i), p.getY(i), p.getZ(i)) : id);
    inner.setAttribute('color', new BufferAttribute(new Float32Array(p.count * 3), 3));
    const wall = new Mesh(inner, new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: BackSide, clippingPlanes: this.clip }));
    this.group.add(wall);
    this.parts.set(id, { cast, wall, wallOwners: owners });

    if (TUBES.includes(id)) {
      const color = PARTS[id].color;
      const solid = new Mesh(inner, new MeshStandardMaterial({ color, roughness: 0.55, side: DoubleSide }));
      // Shows through the tissue where the tube runs behind the cut.
      const ghost = new Mesh(inner, new MeshStandardMaterial({ color, transparent: true, depthTest: false, depthWrite: false }));
      ghost.renderOrder = 20;
      this.group.add(solid, ghost);
      this.tubes.push({ solid, ghost });
    }
  }

  /** Colors the walls, making the selected part stand out. */
  paintWalls(selected?: PartId) {
    const color = new Color();
    const strong = new Color('#ffffff');
    const lined = new Set<PartId | undefined>(['cavity', 'nasopharynx', 'mouth']);
    for (const { wall, wallOwners } of this.parts.values()) {
      if (!wall || !wallOwners) continue;
      const attribute = wall.geometry.getAttribute('color');
      wallOwners.forEach((owner, i) => {
        const isSelected = selected !== undefined && owner === selected;
        color.set(!owner || lined.has(owner) && !isSelected ? COLORS.LINING : PARTS[owner].color);
        if (isSelected) color.lerp(strong, 0.3);
        attribute.setXYZ(i, color.r, color.g, color.b);
      });
      attribute.needsUpdate = true;
    }
  }

  /** `glass` makes the casts see-through so moving dots inside them show. `extras` (0 to 1) fades in what shows through tissue. */
  show(options: { axis?: Axis; face: number; hidden: ReadonlySet<PartId>; glass: boolean; ghostSinuses: boolean; selected?: PartId; extras: number }) {
    const { axis, face, hidden, glass, ghostSinuses, selected, extras } = options;
    const cut = axis !== undefined;
    for (const { solid, ghost } of this.tubes) {
      solid.visible = cut;
      ghost.visible = cut && extras > 0;
      ghost.material.opacity = 0.4 * extras;
      // From the side, the near half of the head is gone, and its tubes go with it.
      solid.material.clippingPlanes = ghost.material.clippingPlanes = axis === 'side' ? this.clip : null;
    }
    for (const [id, { cast, wall }] of this.parts) {
      if (wall) wall.visible = cut;
      cast.visible = cut ? ghostSinuses && extras > 0 && SINUSES.includes(id) : face < 1 && !hidden.has(id);
      const material = cast.material as MeshStandardMaterial;
      const dimmed = selected !== undefined && selected !== id;
      material.opacity = cut ? 0.3 * extras : glass ? (dimmed ? 0.25 : 0.5) : dimmed ? 0.35 : 1;
      const clear = material.opacity < 1;
      if (material.transparent !== clear) material.needsUpdate = true;
      material.transparent = clear;
      material.depthWrite = !clear;
      material.depthTest = !cut; // ghosts in a cut view show through the tissue
      material.side = clear ? FrontSide : DoubleSide;
      material.emissive.set(selected === id ? PARTS[id].color : '#000000');
      material.emissiveIntensity = 0.3;
      cast.renderOrder = cut ? 20 : clear ? 2 : 0;
    }
    this.eyes.visible = !cut && face < 1;
    const fade = cut ? 1 : face;
    this.skin.visible = this.skinDepth.visible = fade > 0.01;
    this.skin.material.uniforms.fade.value = fade;
  }

  /** Meshes a tap can land on right now, nearest surface first when raycast. */
  targets(): Mesh[] {
    const out: Mesh[] = [];
    for (const { cast, wall } of this.parts.values()) {
      if (wall?.visible) out.push(wall);
      else if (cast.visible) out.push(cast);
    }
    return out;
  }

  partOf(mesh: Mesh): PartId | undefined {
    for (const [id, { cast }] of this.parts) if (cast === mesh) return id;
    return undefined;
  }
}
