import type { PartId } from './anatomy/parts';
import type { View } from './scene/cut';
import type { Shot } from './scene/viewer';

export interface Step {
  title: string;
  text: string;
  view: View;
  cut?: number;
  skin?: number;
  selected?: readonly PartId[];
  /** Parts left out of a whole view, besides the back muscles. */
  without?: readonly PartId[];
  shot?: Shot;
}

const KIDNEYS = ['leftKidney', 'rightKidney'] as const satisfies readonly PartId[];

/** The guided path. Each step answers one question. */
export const TOUR: readonly Step[] = [
  {
    title: 'Where are the kidneys? At the back',
    text: 'This is the back of the body. The kidneys sit on either side of the spine, half tucked under the last ribs. That is higher than most people think: above the waist, not down by the hips.',
    view: 'behind', selected: KIDNEYS,
  },
  {
    title: 'How deep? A third of the way in',
    text: 'Cut across at the kidneys and seen from above, with the front at the bottom. The back of each kidney is about 4.5 cm under the skin and its middle about 7 cm. From the front there are 11 cm of other things to get through first.',
    view: 'top', cut: 6, selected: KIDNEYS,
  },
  {
    title: 'Beside the spine, not in front of it',
    text: 'Cut from the front, right through both kidneys. They are level with the solid part of the spine, with a muscle on each side in between. Their tops lean in toward it.',
    view: 'front', cut: -4, selected: KIDNEYS,
    shot: { from: [0.06, 0.05, 1], target: [0, 10, 0], radius: 175 },
  },
  {
    title: 'How high? From T12 to L3',
    text: 'They start level with the last vertebra that carries ribs and end about three below it. The right one usually sits a little lower, under the liver. Both slide down a little when you breathe in or stand up.',
    view: 'behind', selected: KIDNEYS,
    shot: { from: [0.12, 0.08, -1], target: [0, 20, 0], radius: 150 },
  },
  {
    title: 'What is in the way',
    text: 'A cut from front to back, through the left kidney. Behind it: only muscle, fat and the last ribs. In front of it: the stomach, the pancreas and the intestines.',
    view: 'side', cut: 64, selected: ['leftKidney'],
    shot: { from: [-1, 0.04, 0.08], target: [64, 30, 25], radius: 190 },
  },
  {
    title: 'Down to the bladder',
    text: 'A thin tube from each kidney runs down the back wall of the belly, over the edge of the pelvis and into the bladder. It is about 26 cm long.',
    view: 'whole', selected: [...KIDNEYS, 'ureters', 'bladder'],
    shot: { from: [0.35, 0.1, 1], target: [0, -60, 10], radius: 200 },
  },
  {
    title: 'The chest: lungs and heart',
    text: 'The lungs reach from above the collarbones to low in the back. The heart sits between them, just behind the breastbone, with its tip to the left.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The floor of the chest is a dome',
    text: 'The diaphragm bulges up into the ribs. So the liver, stomach and spleen, all belly organs, are behind your lower ribs.',
    view: 'front', cut: 30, selected: ['diaphragm'],
    shot: { from: [0.06, 0.05, 1], target: [0, 110, 0], radius: 190 },
  },
  {
    title: 'Right under the dome',
    text: 'The liver fills the upper right, with the gallbladder below it. The stomach and, further back, the spleen share the upper left.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen'], without: ['ribs', 'lungs', 'diaphragm'],
    shot: { from: [0.2, 0.1, 1], target: [0, 80, 10], radius: 185 },
  },
  {
    title: 'The pancreas hides behind the stomach',
    text: 'A cut a little higher up. The pancreas lies across the two big vessels and the spine, with the stomach in front of it. Only the kidneys and the spine are further back.',
    view: 'top', cut: 30, selected: ['pancreas'],
  },
  {
    title: 'The intestines fill the rest',
    text: 'The large intestine makes a frame, and the small one is folded up inside it. The bends of the frame lie in front of the kidneys.',
    view: 'whole', selected: ['colon', 'smallIntestine'],
    shot: { from: [0.2, 0.05, 1], target: [0, -50, 20], radius: 215 },
  },
  {
    title: 'The two big vessels',
    text: 'The aorta and the vena cava run down the front of the spine, side by side. Each sends a branch to both kidneys, which clean the blood.',
    view: 'whole', selected: ['aorta', 'cava', ...KIDNEYS], without: ['ribs'],
    shot: { from: [0.25, 0.08, 1], target: [0, 70, 10], radius: 260 },
  },
];
