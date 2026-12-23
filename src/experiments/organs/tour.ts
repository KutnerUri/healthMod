import type { Mark, PartId, Shot, View } from '../../torso';

export interface Step {
  title: string;
  text: string;
  view: View;
  cut?: number;
  skin?: number;
  selected?: readonly PartId[];
  /** Parts left out of a whole view, besides the back muscles. */
  without?: readonly PartId[];
  /** Shows the stomach with something in it. */
  fed?: boolean;
  shot?: Shot;
}

const KIDNEYS = ['leftKidney', 'rightKidney'] as const satisfies readonly PartId[];

/** What covers the organs just below the diaphragm. */
const UNDER_THE_DOME = ['ribs', 'lungs', 'diaphragm'] as const satisfies readonly PartId[];
/** Leaves the stomach in view, with the liver and heart to show which way is which. */
const AROUND_THE_STOMACH = [...UNDER_THE_DOME, 'spine', 'aorta', 'cava', 'windpipe', 'pancreas', 'smallIntestine', 'colon', ...KIDNEYS] as const satisfies readonly PartId[];

/** Names the ways in and out of the stomach, while it has something in it. */
export const OPENINGS: readonly Mark[] = [{ text: 'Food pipe', at: [7, 165, 6] }, { text: 'Way in', at: [23, 115, 24] }, { text: 'Way out', at: [-18, 34, 74] }];

/** The guided path. Each step answers one question. */
export const TOUR: readonly Step[] = [
  {
    title: 'Where are the kidneys? At the back',
    text: 'Walk around to the back. The kidneys sit on either side of the spine, half tucked under the last ribs. That is higher than most people think: above the waist, not down by the hips.',
    view: 'behind', selected: KIDNEYS,
  },
  {
    title: 'How deep? A third of the way in',
    text: 'Cut across at the kidneys and look down from above, standing in front. The back of each kidney is about 4.5 cm under the skin and its middle about 7 cm. From the front there are 11 cm of other things to get through first.',
    view: 'top', cut: 6, selected: KIDNEYS,
  },
  {
    title: 'Beside the spine, not in front of it',
    text: 'Cut from the front, right through both kidneys. They are level with the solid part of the spine, with a muscle on each side in between. Their tops lean in toward it.',
    view: 'front', cut: -4, selected: KIDNEYS,
    shot: { from: [0.3, 0.14, 1], target: [0, 10, 0], radius: 175 },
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
    shot: { from: [-1, 0.14, 0.42], target: [64, 30, 25], radius: 190 },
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
    shot: { from: [-0.3, 0.14, 1], target: [0, 110, 0], radius: 190 },
  },
  {
    title: 'Stomach left, liver right',
    text: 'The stomach is bent like a croissant, or a hand making the phone sign. Its wide end is up on the left, and its narrow end points right, at the liver. The gallbladder hangs below the liver, and the spleen is far back on the left.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 80, 10], radius: 185 },
  },
  {
    title: 'Lying on your left side',
    text: 'What you ate settles in the wide end, below the way in from the food pipe. In a sleep study of people checked for reflux, acid that did come up also cleared fastest on this side.',
    view: 'whole', selected: ['stomach'], without: AROUND_THE_STOMACH, fed: true,
    shot: { from: [0.05, 0.05, 1], target: [15, 95, 20], radius: 185, roll: 90 },
  },
  {
    title: 'Lying on your right side',
    text: 'Now the way in is at the bottom, and the contents press against it. A ring of muscle normally holds it shut, but if it lets some through, you may feel heartburn.',
    view: 'whole', selected: ['stomach'], without: AROUND_THE_STOMACH, fed: true,
    shot: { from: [0.05, 0.05, 1], target: [15, 95, 20], radius: 185, roll: -90 },
  },
  {
    title: 'The big vein behind the liver',
    text: 'Vena cava is Latin for hollow vein, and it is the vein itself. It carries blood from the legs and belly up to the heart. On the way it lies in a deep groove in the back of the liver. In some people the liver wraps all the way around it.',
    view: 'behind', selected: ['cava', 'liver'], without: ['spine', 'ribs', 'lungs', 'diaphragm'],
    shot: { from: [0.25, 0.15, -1], target: [-25, 75, 10], radius: 165 },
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
