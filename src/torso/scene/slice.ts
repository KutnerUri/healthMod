import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, Mesh, Plane, RGBAFormat, ShaderMaterial } from 'three';
import type { Moves } from '../anatomy/motion';
import { PART_IDS, type PartId } from '../anatomy/parts';
import { ShaderCode } from '../anatomy/shape';
import { AXES, BOUNDS, type Axis } from './cut';
import { cutFragment, cutVertex } from './cut-shader';

export const maskOf = (ids: readonly PartId[]) => ids.reduce((mask, id) => mask | (1 << PART_IDS.indexOf(id)), 0);

/**
 * The flat face of a cut. The graphics card works out the tissue at every screen pixel, so it is as
 * sharp as the screen however it moves.
 */
export class Slice {
  /** Shared by every material that the cut removes part of. */
  readonly plane = new Plane();
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(moves: Moves) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const shader = new ShaderCode();
    // Dense screens hide jagged edges by themselves, and have many more pixels to work out.
    const fragmentShader = cutFragment(shader, devicePixelRatio >= 2 ? 2 : 4);
    const table = new Float32Array(256 * Math.ceil(shader.rows.length / 256) * 4);
    table.set(shader.rows.flat());
    const texture = new DataTexture(table, 256, table.length / 1024, RGBAFormat, FloatType);
    texture.needsUpdate = true;
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      vertexShader: cutVertex, fragmentShader, side: DoubleSide,
      uniforms: { selected: { value: 0 }, table: { value: texture }, breath: moves.uniforms.breath },
    }));
    this.mesh.frustumCulled = false;
    this.clear();
  }

  clear() {
    this.mesh.visible = false;
    this.plane.set(this.plane.normal.set(1, 0, 0), 1e4);
  }

  set(axis: Axis, at: number, selected: readonly PartId[]) {
    const { normal, u, v, keep } = AXES[axis];
    this.plane.normal.set(0, 0, 0).setComponent(normal, keep);
    this.plane.constant = -keep * at;
    this.mesh.material.uniforms.selected.value = maskOf(selected);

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
