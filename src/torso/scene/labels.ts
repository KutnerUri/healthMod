import { Vector3, type Camera } from 'three';
import { depthAt, middleOf } from '../anatomy/measure';
import { PART_IDS, distanceTo, partOf, type PartId } from '../anatomy/parts';
import type { Vec3 } from '../anatomy/shape';
import { VERTEBRAE } from '../anatomy/torso';
import type { Insets } from '../../explorer/explorer';
import { AXES, axisOf, type Axis, type View } from './cut';

interface Label { key: string; text: string; at: Vec3; part?: PartId }
interface Ruler { from: Vec3; to: Vec3; text: string }

const SHORT: Partial<Record<PartId, string>> = { stomach: 'Stomach', ribs: 'Ribs' };
const label = (id: PartId, at: Vec3): Label => ({ key: id, text: SHORT[id] ?? partOf(id).name, at, part: id });
/** A name at a point in the body, in mm. */
export interface Mark { text: string; at: Vec3 }
const mark = (text: string, at: Vec3): Label => ({ key: `- ${text}`, text, at });

/** Where names sit on whole organs. Parts covered by others are only named while selected. */
const ON_ORGANS: Record<PartId, Vec3> = {
  spine: [0, -95, 15], ribs: [118, 120, 60], pelvis: [104, -115, 30], leftKidney: [72, 14, 0], rightKidney: [-72, 0, 0], ureters: [37, -100, 30],
  aorta: [10, 262, 20], cava: [-30, 240, 30], heart: [34, 180, 88], gallbladder: [-54, -4, 98], pancreas: [20, 34, 62], stomach: [62, 50, 92], windpipe: [0, 330, 20],
  diaphragm: [-60, 145, 40], spleen: [112, 86, -30], colon: [-56, -34, 98], smallIntestine: [0, -100, 100], bladder: [0, -192, 80], liver: [-60, 95, 100], lungs: [-62, 235, 70], muscles: [33, 40, -78],
};
const BURIED = {
  whole: ['spine', 'pelvis', 'leftKidney', 'rightKidney', 'ureters', 'aorta', 'cava', 'pancreas', 'diaphragm', 'spleen', 'windpipe'],
  behind: ['spine', 'pelvis', 'aorta', 'cava', 'heart', 'gallbladder', 'pancreas', 'stomach', 'windpipe', 'diaphragm', 'smallIntestine', 'bladder', 'colon'],
} satisfies Record<string, PartId[]>;
const BEHIND: Partial<Record<PartId, Vec3>> = { cava: [-24, 22, 14], leftKidney: [70, 0, -34], rightKidney: [-70, -14, -34], spleen: [98, 90, -56], liver: [-95, 72, -45], lungs: [70, 200, -74], ribs: [-100, 120, -50] };

const vertebraNames = (names: readonly string[], z: (middle: number) => number, x = 0) =>
  VERTEBRAE.filter(([name]) => names.includes(name)).map(([name, y, middle]) => mark(name, [x, y, z(middle)]));
const ALL_LEVELS: readonly string[] = VERTEBRAE.map(([name]) => name);
const SIDES = [mark('Their left', [168, -175, 0]), mark('Their right', [-168, -175, 0])];

const landmarks = (view: View, cut: number): Label[] => {
  if (view === 'behind') return [...vertebraNames(['T1', 'T6', 'T12', 'L1', 'L2', 'L3', 'L5'], (z) => z - 62), ...SIDES];
  if (view === 'whole') return SIDES;
  if (view === 'side') return [
    ...(Math.abs(cut) < 14 ? vertebraNames(ALL_LEVELS, (z) => z) : []), mark('Back', [cut, -150, -118]), mark('Front', [cut, -150, 145]),
  ];
  if (view === 'front') return [...(cut > -20 && cut < 14 ? vertebraNames(ALL_LEVELS, () => cut, 28) : []), ...SIDES.map((side) => ({ ...side, at: [side.at[0], side.at[1], cut] as const }))];
  return [mark('Front', [0, cut, 150]), mark('Back', [0, cut, -122]), mark('Their left', [140, cut, 128]), mark('Their right', [-140, cut, 128])];
};

const cm = (mm: number) => `${Math.round(mm / 5) / 2} cm`;

/** A spot well inside each part that the cut passes through, on a coarse grid. */
function namesInCut(axis: Axis, cut: number): Label[] {
  const { normal, u, v } = AXES[axis];
  const found: (Label & { room: number })[] = [];
  for (const id of PART_IDS) {
    const { min, max } = partOf(id).shape.box;
    if (cut <= min[normal] || cut >= max[normal]) continue;
    let best = -3.5, at: Vec3 | undefined;
    const n = 13;
    for (let i = 1; i < n; i++)
      for (let j = 1; j < n; j++) {
        const p: [number, number, number] = [cut, cut, cut];
        p[u] = min[u] + ((max[u] - min[u]) * i) / n;
        p[v] = min[v] + ((max[v] - min[v]) * j) / n;
        const d = distanceTo(id, ...p);
        if (d < best) { best = d; at = p; }
      }
    if (at) found.push({ ...label(id, at), room: -best });
  }
  // Bones and vessels are easy to recognize, so organs get the space first.
  return found.sort((a, b) => Number(!!partOf(a.part!).landmark) - Number(!!partOf(b.part!).landmark) || b.room - a.room);
}

/** How far the selected parts are from the skin, measured along the cut. */
function rulersFor(axis: Axis, cut: number, selected: readonly PartId[]): Ruler[] {
  if (axis === 'front') return [];
  return selected.filter((id) => !partOf(id).spread).flatMap((id) => {
    const middle = axis === 'top' ? middleOf(id, cut) : middleOf(id);
    const depth = middle && depthAt(id, axis === 'top' ? middle.x : cut, axis === 'top' ? cut : middle.y);
    if (!depth) return [];
    const { x, y, skin, part } = depth;
    return [
      { from: [x, y, skin.from], to: [x, y, part.from], text: cm(depth.behind) },
      { from: [x, y, part.to], to: [x, y, skin.to], text: cm(depth.inFront) },
    ] satisfies Ruler[];
  });
}

export interface LabelOptions {
  camera: Camera; width: number; height: number; insets: Insets; view: View; cut: number;
  hidden: ReadonlySet<PartId>; selected: readonly PartId[]; names: boolean; /** Distances are only true for a body that holds still. */ still: boolean; marks?: readonly Mark[]; visible: boolean;
}

/** Name tags and rulers pinned to the model. */
export class Labels {
  private readonly tags = new Map<string, HTMLButtonElement>();
  private readonly lines: SVGLineElement[] = [];
  private readonly svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private readonly v = new Vector3();
  private cache?: { key: string; labels: Label[]; rulers: Ruler[] };

  constructor(private readonly layer: HTMLElement, private readonly onPick: (id: PartId) => void) {
    layer.append(this.svg);
  }

  update(options: LabelOptions) {
    const { camera, width, height, insets, visible, names, selected } = options;
    const { labels, rulers: all } = visible ? this.contents(options) : { labels: [], rulers: [] };
    const rulers = options.still ? all : [];
    const toScreen = (at: Vec3) => {
      this.v.set(...at).project(camera);
      return { x: ((this.v.x + 1) / 2) * width, y: ((1 - this.v.y) / 2) * height, behind: this.v.z > 1 };
    };

    const placed: { x: number; y: number; w: number }[] = [];
    const shown = new Set<string>();
    const place = (item: Label, className: string, must = false) => {
      const { x, y, behind } = toScreen(item.at);
      const w = item.text.length * 6.6 + (item.part ? 26 : 14);
      if (behind || x < insets.left + w / 2 || x > width - w / 2 || y < insets.top + 14 || y > height - insets.bottom - 14) return;
      if (!must && placed.some((p) => Math.abs(p.y - y) < 24 && Math.abs(p.x - x) < (p.w + w) / 2 + 3)) return;
      placed.push({ x, y, w });
      shown.add(item.key);
      const tag = this.tagFor(item);
      tag.className = `tag ${className}`;
      tag.textContent = item.text;
      tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };

    rulers.forEach(({ from, to, text }, i) => {
      const a = toScreen(from), b = toScreen(to);
      const line = (this.lines[i] ??= this.svg.appendChild(document.createElementNS(this.svg.namespaceURI!, 'line') as SVGLineElement));
      for (const [name, value] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) line.setAttribute(name, value.toFixed(1));
      place({ key: `ruler ${i}`, text, at: [0, 1, 2].map((n) => (from[n] + to[n]) / 2) as unknown as Vec3 }, 'ruler', true);
    });
    this.lines.forEach((line, i) => (line.style.display = i < rulers.length ? '' : 'none'));
    if (names) for (const item of labels) place(item, !item.part ? 'landmark' : selected.includes(item.part) ? 'on' : '');
    for (const [key, tag] of this.tags) tag.hidden = !shown.has(key);
  }

  private contents({ view, cut, selected, hidden, marks: own, camera }: LabelOptions) {
    const axis = axisOf(view);
    const at = Math.round(cut / 2) * 2;
    // Turning a whole body around swaps which side is covered.
    const side = !axis && camera.position.z < 0 ? 'behind' : 'whole';
    const key = [view, axis ? at : side, selected, own?.map(({ text }) => text), [...hidden]].join();
    if (this.cache?.key !== key) {
      const chosen = (id: PartId | undefined) => id !== undefined && selected.includes(id);
      let labels: Label[];
      if (axis) labels = namesInCut(axis, at);
      else {
        const buried: readonly PartId[] = BURIED[side];
        labels = PART_IDS.filter((id) => !hidden.has(id) && (selected.length ? chosen(id) : !buried.includes(id)))
          .map((id) => label(id, (side === 'behind' && BEHIND[id]) || ON_ORGANS[id]));
      }
      labels.sort((a, b) => Number(chosen(b.part)) - Number(chosen(a.part)));
      const marks = own ? own.map(({ text, at }) => mark(text, at)) : landmarks(axis ? view : side, at).filter(({ text }) => axis || !hidden.has('spine') || !ALL_LEVELS.includes(text));
      // Vertebra names are what tells the height, so on whole organs they go first.
      labels = axis ? [...labels.slice(0, selected.length), ...marks, ...labels.slice(selected.length)] : [...marks, ...labels];
      this.cache = { key, labels, rulers: axis ? rulersFor(axis, at, selected) : [] };
    }
    return this.cache;
  }

  private tagFor({ key, part }: Label) {
    let tag = this.tags.get(key);
    if (!tag) {
      tag = document.createElement('button');
      tag.type = 'button';
      tag.tabIndex = -1; // the parts list offers the same choices to the keyboard
      if (part) {
        tag.style.setProperty('--dot', partOf(part).color);
        tag.addEventListener('click', () => this.onPick(part));
      }
      this.layer.append(tag);
      this.tags.set(key, tag);
    }
    return tag;
  }
}
