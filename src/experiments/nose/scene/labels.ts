import { Vector3, type Camera } from 'three';
import { PARTS, type PartId } from '../anatomy/parts';
import { nearestPart } from '../anatomy/tissue';
import type { Vec3 } from '../anatomy/sdf';
import { AXES, cutPoint, type Axis } from './cut';
import type { Insets } from '../../../explorer/explorer';

interface Label {
  text: string;
  at: Vec3;
  part?: PartId;
  /** On something shown whole, so the label stays put when the cut moves. */
  whole?: boolean;
}
const part = (id: PartId, at: Vec3, text: string = PARTS[id].name): Label => ({ text, at, part: id });

const WHOLE_TUBE: Label = { ...part('eustachian', [31, 22, -75]), whole: true };
const WHOLE_EAR: Label = { ...part('eustachian', [44, 36, -86], 'Middle ear'), whole: true };
const WHOLE_CANAL: Label = { ...part('earCanal', [66, 33, -87]), whole: true };

/** Most important first: when two would overlap, the later one is left out. */
const LABELS: Record<Axis | 'air', readonly Label[]> = {
  side: [
    part('inferior', [4, 9, -26]), part('middle', [3, 26, -28]), part('nasopharynx', [6, 10, -66], 'Nasopharynx'),
    part('sphenoid', [5, 40, -63]), part('frontal', [6, 62, 3]), part('softPalate', [3, -12, -59]),
    part('superior', [3, 40, -38]), part('pituitary', [3, 64, -67]), { text: 'Nostril', at: [6, -5, 20] }, { text: 'Hard palate', at: [3, -4, -24] },
    WHOLE_TUBE, WHOLE_EAR, { text: 'Tongue', at: [3, -34, -34] }, { text: 'Brain', at: [3, 95, -70] },
    { text: 'Throat', at: [6, -45, -71] },
  ],
  front: [
    part('septum', [0, 22, 0]), part('maxillary', [28, 10, 0]), part('inferior', [-8, 9, 0]), part('middle', [-5, 27, 0]),
    part('ethmoidAnterior', [11, 41, 0], 'Ethmoid cells'), part('ethmoidPosterior', [11, 42, 0], 'Ethmoid cells'),
    part('sphenoid', [-9, 39, 0]), part('frontal', [15, 64, 0]), part('superior', [-4.5, 40, 0]), part('pituitary', [0, 55, 0]),
    part('nasopharynx', [0, 8, 0], 'Nasopharynx'), { text: 'Eye', at: [-32, 42, 0] }, { text: 'Tongue', at: [0, -34, 0] }, { text: 'Brain', at: [0, 95, 0] },
  ],
  top: [
    part('septum', [0, 0, -22]), part('maxillary', [28, 0, -16]), part('inferior', [-8, 0, -26]), part('nasopharynx', [0, 0, -65], 'Nasopharynx'),
    part('ethmoidAnterior', [11, 0, -17]), part('ethmoidPosterior', [-11, 0, -37]), part('sphenoid', [-8, 0, -64]), part('middle', [-5, 0, -30]),
    WHOLE_TUBE, WHOLE_EAR, WHOLE_CANAL, part('frontal', [14, 0, 2]), part('pituitary', [0, 0, -67]), { text: 'Eye', at: [-32, 0, -6] },
  ],
  air: [
    part('maxillary', [30, 8, -12]), part('frontal', [16, 66, 4]), part('sphenoid', [11, 45, -67]), part('ethmoidAnterior', [13, 43, -14]),
    part('ethmoidPosterior', [-13, 43, -38]), part('nasopharynx', [6, -30, -68]), part('cavity', [-6, 8, 4]), WHOLE_TUBE, WHOLE_EAR, WHOLE_CANAL, part('tearDuct', [-16, 32, 1]),
  ],
};
/** Labels without a part are only valid where the cut really passes through the thing. */
const LANDMARK_RANGE: Record<string, Partial<Record<Axis, readonly [number, number]>>> = {
  Eye: { front: [-17, 5], top: [31, 53] }, Tongue: { front: [-60, -10], side: [-2, 18] }, Brain: { front: [-84, -8], side: [-2, 45] },
  Nostril: { side: [-2, 9] }, 'Hard palate': { side: [-2, 20] }, Throat: { side: [-2, 9] },
};

/** Name tags pinned to the model. */
export class Labels {
  private readonly tags = new Map<Label, HTMLButtonElement>();
  private readonly v = new Vector3();

  constructor(private readonly layer: HTMLElement, private readonly onPick: (id: PartId) => void) {}

  update(options: { camera: Camera; width: number; height: number; insets: Insets; axis?: Axis; at: number; hidden: ReadonlySet<PartId>; selected?: PartId; visible: boolean }) {
    const { camera, width, height, insets, axis, at, hidden, selected, visible } = options;
    const list = LABELS[axis ?? 'air'];
    const wanted = !visible ? [] : list.filter((label) => (axis ? this.isInCut(label, axis, at) : !hidden.has(label.part!)));
    if (selected) wanted.sort((a, b) => Number(b.part === selected) - Number(a.part === selected));

    const placed: { x: number; y: number; w: number }[] = [];
    const shown = new Set<Label>();
    for (const label of wanted) {
      const position = axis && axis !== 'side' && !label.whole ? cutPoint(axis, at, label.at) : label.at;
      this.v.set(...position).project(camera);
      const x = ((this.v.x + 1) / 2) * width, y = ((1 - this.v.y) / 2) * height;
      const w = label.text.length * 6.6 + 18;
      if (this.v.z > 1 || x < insets.left + w / 2 || x > width - w / 2 || y < insets.top + 14 || y > height - insets.bottom - 14) continue;
      if (placed.some((p) => Math.abs(p.y - y) < 25 && Math.abs(p.x - x) < (p.w + w) / 2 + 3)) continue;
      placed.push({ x, y, w });
      shown.add(label);
      const tag = this.tagFor(label);
      tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      tag.classList.toggle('on', label.part !== undefined && label.part === selected);
    }
    for (const [label, tag] of this.tags) tag.hidden = !shown.has(label);
  }

  private isInCut(label: Label, axis: Axis, at: number) {
    if (label.whole) return axis === 'side' ? at < label.at[0] : at < label.at[1] + 3;
    if (!label.part) {
      const range = LANDMARK_RANGE[label.text]?.[axis];
      return !!range && at >= range[0] && at <= range[1];
    }
    if (axis === 'side' && label.part === 'pituitary') return at < 6;
    if (axis === 'side') return at < label.at[AXES.side.normal] + (PARTS[label.part].field(at, label.at[1], label.at[2]) < 0 ? 20 : 2);
    const p = cutPoint(axis, at, label.at);
    return PARTS[label.part].field(...p) < 1 && nearestPart(...p) !== undefined || label.part === 'septum' && PARTS.septum.field(...p) < 0;
  }

  private tagFor(label: Label) {
    let tag = this.tags.get(label);
    if (!tag) {
      tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'tag';
      tag.tabIndex = -1; // the parts list offers the same choices to the keyboard
      tag.textContent = label.text;
      const id = label.part;
      if (id) {
        tag.style.setProperty('--dot', PARTS[id].color);
        tag.addEventListener('click', () => this.onPick(id));
      } else tag.classList.add('landmark');
      this.layer.append(tag);
      this.tags.set(label, tag);
    }
    return tag;
  }
}
