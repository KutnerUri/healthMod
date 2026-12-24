import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import type { Vec3 } from '../anatomy/shape';
import type { Layer, LayerFrame } from './layer';

export interface Dot { at: Vec3; /** Radius in mm. */ size: number; color: string }

/** Small balls that show how something moves through the body. `place` says where each one is right now. */
export class Dots implements Layer {
  readonly object: InstancedMesh;
  readonly moving = true;
  private readonly matrix = new Matrix4();
  private readonly colors = new Map<string, Color>();

  constructor(readonly id: string, private readonly place: (frame: LayerFrame) => readonly Dot[], private readonly most = 500) {
    this.object = new InstancedMesh(new IcosahedronGeometry(1, 2), new MeshStandardMaterial({ roughness: 0.5 }), most);
    this.object.setColorAt(0, new Color());
    this.object.frustumCulled = false;
  }

  update(frame: LayerFrame) {
    const { object, matrix, colors } = this;
    // They run through whole organs, so they would hang in the air beside a cut.
    object.visible = frame.pass === 'whole' && frame.look.skin < 1;
    if (!object.visible) return;
    const dots = this.place(frame).slice(0, this.most);
    object.count = dots.length;
    dots.forEach(({ at, size, color }, i) => {
      if (!colors.has(color)) colors.set(color, new Color(color));
      object.setMatrixAt(i, matrix.makeScale(size * frame.shown, size * frame.shown, size * frame.shown).setPosition(...at));
      object.setColorAt(i, colors.get(color)!);
    });
    object.instanceMatrix.needsUpdate = true;
    object.instanceColor!.needsUpdate = true;
  }
}

/** A fixed, even mix of numbers from 0 to 1: `seed` picks the row, `n` the number. */
export const scatter = (seed: number, n: number) => {
  const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** A fixed direction in a ball of radius 1. */
export const scatterBall = (n: number): Vec3 => {
  const around = 2 * Math.PI * scatter(1, n), up = 2 * scatter(2, n) - 1, reach = scatter(3, n) ** (1 / 3);
  const flat = Math.sqrt(1 - up * up) * reach;
  return [Math.cos(around) * flat, up * reach, Math.sin(around) * flat];
};
