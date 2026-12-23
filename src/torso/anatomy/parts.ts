import { gapTo, grow, smax, type Shape } from './shape';
import * as t from './torso';

export interface Part {
  name: string;
  /** One color in every view. */
  color: string;
  /** One or two plain sentences: where it is and what it does. */
  text: string;
  shape: Shape;
  /** Something of another color inside, seen in cuts. */
  inside?: { shape: Shape; color: string };
  /** Bones, vessels and muscles help you find the organs. */
  landmark?: boolean;
  /** Spread out so widely that a single depth would mislead. */
  spread?: boolean;
  /** Size of the triangles of its surface, in mm. */
  cell?: number;
}

/** The order matters: where two shapes would meet, the later one makes room, so nothing overlaps. */
export const PARTS = {
  spine: {
    name: 'Spine', color: '#e6d7b8', shape: t.spine, inside: { shape: t.discs, color: '#a9bccb' }, landmark: true, cell: 2.4,
    text: 'The chest part has twelve vertebrae, T1 to T12, each with a pair of ribs. The five below, L1 to L5, carry no ribs. The bumps you can feel are only its back edge: the solid part is 5 to 6 cm deeper.',
  },
  ribs: {
    name: 'Ribs and breastbone', color: '#efe3c9', shape: t.ribs, landmark: true, cell: 2.6,
    text: 'They cover much more than the lungs. The liver, the spleen and the tops of the kidneys are behind them too.',
  },
  pelvis: {
    name: 'Pelvis', color: '#e2d0ab', shape: t.pelvis, landmark: true, cell: 2.8,
    text: 'The bony ring under the belly. Put your hands on your hips: its top edge is level with L4, a little below the kidneys.',
  },
  leftKidney: {
    name: 'Left kidney', color: '#c2413b', shape: t.leftKidney.shape, inside: { shape: t.leftKidney.core, color: '#f0cf8f' }, cell: 1.8,
    text: 'Beside the spine, on the muscles of the back. It usually sits a little higher than the right one. The stomach, spleen, pancreas and colon are in front of it.',
  },
  rightKidney: {
    name: 'Right kidney', color: '#d9634c', shape: t.rightKidney.shape, inside: { shape: t.rightKidney.core, color: '#f0cf8f' }, cell: 1.8,
    text: 'The mirror of the left one, usually a little lower because the liver sits above and in front of it.',
  },
  ureters: {
    name: 'Ureters', color: '#f2b632', shape: t.ureters, spread: true, cell: 1.3,
    text: 'Two thin tubes, about 26 cm long, that squeeze urine from the kidneys down to the bladder. Drawn a little thicker than they are.',
  },
  aorta: {
    name: 'Aorta', color: '#e0322f', shape: t.aorta, landmark: true, cell: 1.8,
    text: 'The main artery. It leaves the heart, arches back and runs down the front of the spine, then splits in two at L4.',
  },
  cava: {
    name: 'Vena cava', color: '#4c78c9', shape: t.cava, landmark: true, cell: 1.8,
    text: 'The main vein, bringing blood back to the heart. In the belly it runs beside the aorta, on the right.',
  },
  heart: {
    name: 'Heart', color: '#b5304a', shape: t.heart, inside: { shape: grow(t.heart, -13), color: '#7f1f33' }, cell: 2.4,
    text: 'Behind the breastbone and resting on the diaphragm. About two thirds of it is left of the middle, with its tip pointing left and forward.',
  },
  gallbladder: {
    name: 'Gallbladder', color: '#5e9c4a', shape: t.gallbladder, inside: { shape: grow(t.gallbladder, -2.5), color: '#a9c265' }, cell: 1.6,
    text: 'A small bag under the liver, near the front. It stores bile and squeezes it out when you eat fat.',
  },
  pancreas: {
    name: 'Pancreas', color: '#e3a45c', shape: t.pancreas, cell: 1.8,
    text: 'Deep, behind the stomach and across the front of the spine. It makes digestive juice and insulin.',
  },
  stomach: {
    name: 'Stomach and food pipe', color: '#e58f8a', shape: t.stomach, inside: { shape: grow(t.stomach, -4), color: '#a85a5c' }, cell: 2.4,
    text: 'High on the left, mostly behind the lower ribs, so higher than where most people point. Its shape changes with every meal.',
  },
  windpipe: {
    name: 'Windpipe', color: '#8fb8c9', shape: t.windpipe, inside: { shape: grow(t.windpipe, -2), color: '#2d3f49' }, landmark: true, cell: 1.8,
    text: 'Carries air down the middle of the chest. It splits in two behind the heart, one branch for each lung.',
  },
  diaphragm: {
    name: 'Diaphragm', color: '#a8465a', shape: t.diaphragm, spread: true, cell: 2.2,
    text: 'The dome of muscle that you breathe with. It separates chest from belly, and reaches much higher in the middle than at its edges.',
  },
  spleen: {
    name: 'Spleen', color: '#7d3f7e', shape: t.spleen, cell: 2,
    text: 'Far back on the left, under the ribs and beside the left kidney. It filters blood and helps fight infection.',
  },
  colon: {
    name: 'Large intestine', color: '#c98a5e', shape: t.colon, inside: { shape: grow(t.colon, -3), color: '#7d4f35' }, spread: true, cell: 2.4,
    text: 'Frames the belly: up on the right, across, down on the left. Its two upper bends are close in front of the kidneys.',
  },
  smallIntestine: {
    name: 'Small intestine', color: '#efb29b', shape: t.smallIntestine, inside: { shape: grow(t.smallIntestine, -2.5), color: '#c57f6c' }, spread: true, cell: 2.2,
    text: 'Fills the middle and front of the belly. The real one is several meters long and far more tangled than drawn here.',
  },
  bladder: {
    name: 'Bladder', color: '#e9cf5b', shape: t.bladder, inside: { shape: grow(t.bladder, -4), color: '#f7eba6' }, cell: 2,
    text: 'Low, right behind the pubic bone, about half full here. It rises toward the belly button as it fills.',
  },
  liver: {
    name: 'Liver', color: '#8f3f2e', shape: t.liver, cell: 2.2,
    text: 'The largest organ inside you, about 1.5 kg. It fills the upper right, almost all of it behind the ribs.',
  },
  lungs: {
    name: 'Lungs', color: '#e8a7a5', shape: t.lungs, spread: true, cell: 2.4,
    text: 'They reach from just above the collarbones down to T12 at the back, close to the tops of the kidneys.',
  },
  muscles: {
    name: 'Back muscles', color: '#b0665b', shape: t.muscles, landmark: true, cell: 2.6,
    text: 'The kidneys lie on these. One runs from the spine to the thigh, one fills the gap between ribs and hip, and thick cords run beside the bumps of the spine.',
  },
} satisfies Record<string, Part>;

export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const partOf = (id: PartId): Part => PARTS[id];

/** Space left between neighbors, in mm, and how much their edges are rounded. */
export const GAP = 0.8;
export const EDGE = 2;
/** Beyond this distance from a part's box, the distance to the box will do. */
export const NEAR = 14;

const shapes = PART_IDS.map((id) => partOf(id).shape);
const near = (shape: Shape, x: number, y: number, z: number) => {
  const gap = gapTo(shape.box, x, y, z);
  return gap > NEAR ? gap : shape.at(x, y, z);
};

/** Distance to a part's final surface, after making room for the ones before it. */
export function distanceTo(id: PartId, x: number, y: number, z: number) {
  const index = PART_IDS.indexOf(id);
  const own = near(shapes[index], x, y, z);
  if (own > NEAR) return own;
  // Parts further off than this leave the result as it is, so they need no work.
  let others = GAP + EDGE - own;
  for (let i = 0; i < index; i++) if (gapTo(shapes[i].box, x, y, z) < others) others = Math.min(others, near(shapes[i], x, y, z));
  return smax(own, GAP - others, EDGE);
}

/** The part at a point, if any. */
export function partAt(x: number, y: number, z: number): PartId | undefined {
  let others = Infinity;
  for (let i = 0; i < shapes.length; i++) {
    const own = near(shapes[i], x, y, z);
    if (smax(own, GAP - others, EDGE) < 0) return PART_IDS[i];
    others = Math.min(others, own);
  }
  return undefined;
}
