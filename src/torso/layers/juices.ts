import { CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { pathThrough } from '../anatomy/gut';
import { curve, lerp, smoothstep, type Vec4 } from '../anatomy/shape';
import { BILE_DUCTS, PANCREAS_DUCT } from '../anatomy/torso';
import { Dots, scatter, scatterBall, type Dot } from './dots';
import type { Layer, LayerFrame } from './layer';

const BILE = '#8fbf2f', JUICE = '#cfeaff';
/** Once inside, the drops are carried down and mixed in. */
const IN_THE_GUT: readonly Vec4[] = [[-53, -10, 38, 5], [-53, -22, 40, 8]];
const IN_THE_GALLBLADDER: readonly Vec4[] = [[-53, -2, 85, 9], [-48, 8, 76, 10], [-40, 24, 62, 6]];
const [fromGallbladder, fromLiver] = BILE_DUCTS;
const DUCTS = [
  { points: [...IN_THE_GALLBLADDER, ...fromGallbladder, ...IN_THE_GUT], color: BILE },
  { points: [...fromLiver, ...fromGallbladder.slice(2), ...IN_THE_GUT], color: BILE },
  { points: [...PANCREAS_DUCT, ...IN_THE_GUT], color: JUICE },
].map(({ points, color }) => ({ path: pathThrough(curve(points, 8)), color }));
const part = (n: number) => n - Math.floor(n);

/** Bile and pancreas juice on their way into the duodenum, and the thin ducts that carry them. */
class Juices implements Layer {
  readonly id = 'juices';
  readonly moving = true;
  readonly object = new Group();
  private readonly walls = [...BILE_DUCTS.map((points) => ({ points, color: '#5d8f2a' })), { points: PANCREAS_DUCT, color: '#7fa9c9' }].map(({ points, color }) => {
    const line = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
    return new Mesh(new TubeGeometry(line, 60, 2.1, 10), new MeshStandardMaterial({ color, transparent: true, roughness: 0.5, depthWrite: false }));
  });
  private readonly drops = new Dots('drops', ({ time }) => DUCTS.flatMap(({ path, color }, i) => {
    const count = Math.ceil(path.length / 6);
    return Array.from({ length: count }, (_, n): Dot => {
      const t = part((time * 17) / path.length + (n + 0.3 * scatter(i, n)) / count);
      const [x, y, z, r] = path.at(t), [a, b, c] = scatterBall(n + 50 * i);
      return { at: [x + a * r * 0.8, y + b * r * 0.8, z + c * r * 0.8], size: lerp(2.1, 2.6, t) * smoothstep(0, 0.06, t) * (1 - smoothstep(0.92, 1, t)), color };
    });
  }));

  constructor() { this.object.add(...this.walls, this.drops.object); }

  update(frame: LayerFrame) {
    this.object.visible = frame.pass === 'whole' && frame.look.skin < 1;
    if (!this.object.visible) return;
    for (const { material } of this.walls) material.opacity = 0.45 * frame.shown;
    this.drops.update(frame);
  }
}

/** Turn it on together with `mealLayer`, and see into the pancreas and small intestine with `clear`. */
export const juiceLayer = (): Layer => new Juices();
