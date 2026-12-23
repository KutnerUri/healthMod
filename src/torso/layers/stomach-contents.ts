import { DoubleSide, Mesh, MeshStandardMaterial, Plane, Vector3 } from 'three';
import { roomLevel } from '../anatomy/level';
import { grow } from '../anatomy/shape';
import { stomachRoom } from '../anatomy/torso';
import { toGeometry } from '../scene/geometry';
import { surfaceNets } from '../scene/surface-nets';
import type { Layer, LayerFrame } from './layer';

/** What is in the stomach. Its top stays level however the body turns, and its amount stays the same. */
export class StomachContents implements Layer {
  readonly id = 'stomach contents';
  readonly object: Mesh;
  private readonly plane = new Plane();
  private readonly material = new MeshStandardMaterial({ color: '#d9a21b', roughness: 0.4, side: DoubleSide, transparent: true, clippingPlanes: [this.plane] });
  private readonly level = roomLevel(stomachRoom);

  constructor() {
    this.object = new Mesh(toGeometry(surfaceNets(stomachRoom.at, grow(stomachRoom, 5).box, 2.2)), this.material);
    this.object.renderOrder = -1;
  }

  update({ shown, pass, look, roll }: LayerFrame) {
    this.object.visible = pass === 'whole' && look.skin < 1;
    this.material.opacity = shown;
    const up = new Vector3(-Math.sin(roll), Math.cos(roll), 0);
    this.plane.set(up.clone().negate(), this.level([up.x, up.y, up.z]));
  }
}
