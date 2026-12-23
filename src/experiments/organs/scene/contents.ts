import { DoubleSide, Mesh, MeshStandardMaterial, Plane, Vector3, type BufferGeometry } from 'three';
import { stomachRoom } from '../anatomy/torso';
import { roomLevel } from '../anatomy/level';

/** What is in the stomach. Its top stays level however the body turns, and its amount stays the same. */
export class Contents {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly plane = new Plane();
  private readonly level = roomLevel(stomachRoom);

  constructor(geometry: BufferGeometry) {
    this.mesh = new Mesh(geometry, new MeshStandardMaterial({ color: '#d9a21b', roughness: 0.4, side: DoubleSide, transparent: true, clippingPlanes: [this.plane] }));
    this.mesh.renderOrder = -1;
  }

  show(amount: number) {
    this.mesh.visible = amount > 0.01;
    this.mesh.material.opacity = amount;
  }

  /** `roll` is how far the body lies over: a quarter turn is on the left side, minus a quarter on the right. */
  settle(roll: number) {
    const up = new Vector3(-Math.sin(roll), Math.cos(roll), 0);
    this.plane.set(up.clone().negate(), this.level([up.x, up.y, up.z]));
  }
}
