import {
  BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { PARTS } from '../anatomy/parts';
import type { Path } from '../anatomy/paths';

const UP = new Vector3(0, 1, 0);

/** Dots moving along paths, on both sides of the nose. Always drawn on top, so walls never hide them. */
export class Flow {
  readonly group = new Group();
  private readonly runs: { curve: CatmullRomCurve3; dots: InstancedMesh; count: number }[] = [];
  private readonly materials: { material: MeshBasicMaterial; opacity: number }[] = [];
  private readonly matrix = new Matrix4();
  private readonly point = new Vector3();

  constructor(paths: readonly Path[], private readonly options: { color: string; speed: number; spacing: number; size: number }) {
    for (const path of paths) for (const side of [1, -1]) this.add(path, side);
    this.setOpacity(0);
    this.update(0);
  }

  private add({ from, points }: Path, side: number) {
    const color = new Color(from ? PARTS[from].color : this.options.color);
    const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x * side, y, z)), false, 'centripetal');
    const length = curve.getLength();
    const over = { depthTest: false, transparent: true } as const;

    const line = new Mesh(new TubeGeometry(curve, 90, this.options.size * 0.28, 6), new MeshBasicMaterial({ color, opacity: 0.55, ...over }));
    const tip = new Mesh(new ConeGeometry(this.options.size * 1.7, this.options.size * 4, 12), new MeshBasicMaterial({ color, ...over }));
    tip.position.copy(curve.getPointAt(1));
    tip.quaternion.copy(new Quaternion().setFromUnitVectors(UP, curve.getTangentAt(1)));
    const count = Math.max(3, Math.round(length / this.options.spacing));
    const dots = new InstancedMesh(new SphereGeometry(this.options.size, 10, 8), new MeshBasicMaterial({ color: color.clone().lerp(new Color('white'), 0.45), ...over }), count);
    dots.frustumCulled = false;
    line.renderOrder = 30; tip.renderOrder = 31; dots.renderOrder = 32;
    this.group.add(line, tip, dots);
    for (const { material } of [line, tip, dots] as Mesh<BufferGeometry, MeshBasicMaterial>[]) this.materials.push({ material, opacity: material.opacity });
    this.runs.push({ curve, dots, count });
  }

  setOpacity(value: number) {
    this.group.visible = value > 0;
    for (const { material, opacity } of this.materials) material.opacity = opacity * value;
  }

  update(seconds: number) {
    for (const { curve, dots, count } of this.runs) {
      const shift = (seconds * this.options.speed) / curve.getLength();
      for (let i = 0; i < count; i++) {
        curve.getPointAt((i / count + shift) % 1, this.point);
        dots.setMatrixAt(i, this.matrix.makeTranslation(this.point));
      }
      dots.instanceMatrix.needsUpdate = true;
    }
  }
}
