import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, Plane, ShaderMaterial } from 'three';
import { PART_IDS, type PartId } from '../anatomy/parts';
import { AXES, BOUNDS, type Axis } from './cut';
import { cutFragment, cutVertex } from './cut-shader';

/**
 * The flat face of a cut. The graphics card works out the tissue at every screen pixel, so it is as
 * sharp as the screen however it moves. Air is left out, so you see through into the depth.
 */
export class Slice {
  /** Shared by every material that the cut removes part of. */
  readonly plane = new Plane();
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      vertexShader: cutVertex,
      // Dense screens hide jagged edges by themselves, and have many more pixels to work out.
      fragmentShader: cutFragment(devicePixelRatio >= 2 ? 2 : 4),
      uniforms: { selected: { value: -1 } },
      side: DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.clear();
  }

  clear() {
    this.mesh.visible = false;
    this.plane.set(this.plane.normal.set(1, 0, 0), 1e4);
  }

  set(axis: Axis, at: number, selected?: PartId) {
    const { normal, u, v, keep } = AXES[axis];
    this.plane.normal.set(0, 0, 0).setComponent(normal, keep);
    this.plane.constant = -keep * at;
    this.mesh.material.uniforms.selected.value = selected ? PART_IDS.indexOf(selected) : -1;

    const corners = this.mesh.geometry.getAttribute('position');
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([right, up], i) => {
      const p = [0, 0, 0];
      p[normal] = at;
      p[u] = right ? BOUNDS.max[u] : BOUNDS.min[u];
      p[v] = up ? BOUNDS.max[v] : BOUNDS.min[v];
      corners.setXYZ(i, p[0], p[1], p[2]);
    });
    corners.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.visible = true;
  }
}
