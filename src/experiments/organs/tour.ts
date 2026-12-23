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
  /** Parts to see into. */
  clear?: readonly PartId[];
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

const HEART: readonly Step[] = [
  {
    title: 'In the middle, leaning left',
    text: 'The heart sits behind the breastbone. About two thirds of it is left of the middle, and its tip points left and forward. That is why people say it is on the left.',
    view: 'whole', selected: ['heart'], without: ['lungs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'Between the lungs',
    text: 'The lungs wrap around it from both sides. The left one has a notch that leaves part of the heart uncovered.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'Close to the front',
    text: 'Cut across the chest and look down from above, standing in front. Only the breastbone, the ribs and some muscle lie in front of the heart. Behind it are the food pipe, the aorta and the spine.',
    view: 'top', cut: 178, selected: ['heart'],
    shot: { from: [0.22, 1, 0.72], target: [0, 165, 10], radius: 200 },
  },
  {
    title: 'Resting on the diaphragm',
    text: 'The heart sits on the dome of muscle that you breathe with. So it moves down a little with every breath in. The liver and stomach are just below.',
    view: 'front', cut: 45, selected: ['heart', 'diaphragm'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 150, 0], radius: 190 },
  },
  {
    title: 'The two big pipes',
    text: 'The aorta carries blood away from the heart. It arches back and runs down the front of the spine. The vena cava runs beside it and brings blood back.',
    view: 'whole', selected: ['aorta', 'cava', 'heart'], without: ['ribs', 'lungs'],
    shot: { from: [0.25, 0.08, 1], target: [0, 70, 10], radius: 260 },
  },
];

const LUNGS: readonly Step[] = [
  {
    title: 'From the collarbones down',
    text: 'The lungs fill most of the chest. Their tops reach just above the collarbones, higher than most people think.',
    view: 'whole', selected: ['lungs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The left one makes room',
    text: 'The right lung has three parts, called lobes, and the left has two. The left one is smaller and has a notch, because the heart takes up space there.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'],
    shot: { from: [0.45, 0.1, 1], target: [10, 190, 10], radius: 185 },
  },
  {
    title: 'Lower at the back',
    text: 'From the back they reach much further down, to about T12, close to the tops of the kidneys.',
    view: 'behind', selected: ['lungs', ...KIDNEYS], clear: ['ribs'],
    shot: { from: [0.2, 0.12, -1], target: [0, 140, 0], radius: 240 },
  },
  {
    title: 'One pipe in, two branches',
    text: 'The windpipe comes down the middle, in front of the food pipe. It splits in two behind the heart, one branch for each lung.',
    view: 'whole', selected: ['windpipe', 'lungs'], clear: ['lungs'], without: ['ribs', 'heart', 'aorta', 'cava'],
    shot: { from: [0.3, 0.1, 1], target: [0, 215, 10], radius: 190 },
  },
  {
    title: 'What pulls the air in',
    text: 'Lungs have no muscle to breathe with. The diaphragm under them does most of the work. It is a dome, and when it tightens it flattens, which pulls air in.',
    view: 'front', cut: 30, selected: ['diaphragm', 'lungs'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 170, 0], radius: 210 },
  },
];

const GUT_TOUR: readonly Step[] = [
  {
    title: 'One long tube',
    text: 'Food goes down the food pipe to the stomach, through the small intestine, and then around the large one. All of it is one tube, from end to end.',
    view: 'whole', selected: ['stomach', 'smallIntestine', 'colon'], without: [...UNDER_THE_DOME, 'liver', 'gallbladder', 'heart'],
    shot: { from: [0.2, 0.08, 1], target: [0, 20, 20], radius: 260 },
  },
  {
    title: 'The helpers, and a neighbor',
    text: 'The liver, gallbladder and pancreas are not on the way, but they add juices that break food down. The spleen, purple, only lives next door. It cleans blood and helps fight infection.',
    view: 'whole', selected: ['liver', 'gallbladder', 'pancreas', 'spleen'], clear: ['stomach'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [0.2, 0.1, 1], target: [0, 60, 10], radius: 185 },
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
];

const LIVER: readonly Step[] = [
  {
    title: 'Upper right, behind the ribs',
    text: 'The largest organ inside you, about 1.5 kg. Almost all of it is behind the lower ribs on the right, so you normally cannot feel it.',
    view: 'whole', selected: ['liver'], clear: ['ribs'], without: ['lungs'],
    shot: { from: [-0.25, 0.1, 1], target: [0, 90, 10], radius: 200 },
  },
  {
    title: 'The floor of the chest is a dome',
    text: 'The diaphragm bulges up into the ribs. So the liver, stomach and spleen, all belly organs, are behind your lower ribs.',
    view: 'front', cut: 30, selected: ['diaphragm', 'liver'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 110, 0], radius: 190 },
  },
  {
    title: 'Stomach left, liver right',
    text: 'The stomach is bent like a croissant, or a hand making the phone sign. Its wide end is up on the left, and its narrow end points right, at the liver. The gallbladder hangs below the liver, and the spleen is far back on the left.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 80, 10], radius: 185 },
  },
  {
    title: 'The gallbladder hangs below',
    text: 'The liver makes bile, which helps you digest fat. The gallbladder, a small bag on its underside, stores the bile and squeezes it out when you eat something fatty.',
    view: 'whole', selected: ['liver', 'gallbladder'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [-0.1, -0.35, 1], target: [-45, 25, 60], radius: 125 },
  },
  {
    title: 'The big vein behind the liver',
    text: 'Vena cava is Latin for hollow vein, and it is the vein itself. It carries blood from the legs and belly up to the heart. On the way it lies in a deep groove in the back of the liver. In some people the liver wraps all the way around it.',
    view: 'behind', selected: ['cava', 'liver'], without: ['spine', 'ribs', 'lungs', 'diaphragm'],
    shot: { from: [0.25, 0.15, -1], target: [-25, 75, 10], radius: 165 },
  },
];

const KIDNEYS_TOUR: readonly Step[] = [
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
];

const LEVELS: readonly Step[] = [
  {
    title: 'The chest: heart and lungs',
    text: 'The top floor, inside the ribs. The lungs fill both sides, and the heart sits between them, leaning left.',
    view: 'whole', selected: ['lungs', 'heart'], clear: ['ribs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The floor: the diaphragm',
    text: 'A dome of muscle separates the chest from the belly. Its middle is high, so the ribs cover the top of the belly too.',
    view: 'whole', selected: ['diaphragm'], clear: ['ribs'], without: ['lungs'],
    shot: { from: [0.25, 0.22, 1], target: [0, 110, 10], radius: 200 },
  },
  {
    title: 'Just below: the upper belly',
    text: 'The liver is on the right with the gallbladder under it. The stomach and spleen are on the left. The pancreas lies across, behind the stomach.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen', 'pancreas'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 70, 10], radius: 185 },
  },
  {
    title: 'At the back: the kidneys',
    text: 'Same height, but all the way at the back, beside the spine. The last ribs cover their tops.',
    view: 'behind', selected: KIDNEYS,
    shot: { from: [0.2, 0.1, -1], target: [0, 30, 0], radius: 190 },
  },
  {
    title: 'Below that: the intestines',
    text: 'The large intestine makes a frame, and the small one is folded up inside it.',
    view: 'whole', selected: ['colon', 'smallIntestine'],
    shot: { from: [0.2, 0.05, 1], target: [0, -50, 20], radius: 200 },
  },
  {
    title: 'At the bottom: the bladder',
    text: 'Low in the pelvis, right behind the pubic bone. The ureters bring urine down to it from the kidneys.',
    view: 'whole', selected: ['bladder', 'ureters', ...KIDNEYS], without: ['smallIntestine', 'colon'],
    shot: { from: [0.35, 0.12, 1], target: [0, -110, 20], radius: 190 },
  },
];

export interface Guide {
  name: string;
  /** What it covers, in a few words. */
  about: string;
  /** Parts of the model that stand for it. Tapping one on the start picture opens the guide. */
  parts: readonly PartId[];
  steps: readonly Step[];
}
export const GUIDES: readonly Guide[] = [
  { name: 'Heart', about: 'Middle of the chest', parts: ['heart'], steps: HEART },
  { name: 'Lungs', about: 'Around the heart', parts: ['lungs'], steps: LUNGS },
  { name: 'Stomach & gut', about: 'The path of food', parts: ['stomach', 'smallIntestine', 'colon'], steps: GUT_TOUR },
  { name: 'Liver', about: 'Upper right', parts: ['liver'], steps: LIVER },
  { name: 'Kidneys', about: 'At the back', parts: KIDNEYS, steps: KIDNEYS_TOUR },
  { name: 'Top to bottom', about: 'Level by level', parts: [], steps: LEVELS },
];

/** The first picture: a body everyone recognizes, from the front, with the organs you can choose. */
export const START: Step = {
  title: 'What do you want to find?',
  text: 'Pick an organ here or on the body, or go through all of them from top to bottom.',
  view: 'whole', selected: ['heart', 'lungs', 'stomach', 'liver', ...KIDNEYS], clear: ['lungs', 'ribs'], without: ['smallIntestine', 'colon'],
};
