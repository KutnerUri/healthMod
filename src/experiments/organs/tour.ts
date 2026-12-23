import type { Card } from '../../explorer/explorer';
import type { Mark, PartId, Shot, View } from '../../torso';

/** One picture with a few short sentences. */
export interface Step extends Card {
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
    look: 'The lungs are left out. Their left is on your right.',
    text: 'The heart sits behind the breastbone. Its tip points left and forward.',
    note: 'That is why people say it is on the left.',
    view: 'whole', selected: ['heart'], without: ['lungs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'Between the lungs',
    look: 'The ribs are left out.',
    text: 'The lungs wrap around it from both sides.',
    note: 'The left one has a notch that leaves part of the heart uncovered.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'Close to the front',
    look: 'Cut across the chest, seen from above.',
    text: 'Only the breastbone, the ribs and some muscle lie in front of the heart.',
    note: 'Behind it are the food pipe, the aorta and the spine.',
    view: 'top', cut: 178, selected: ['heart'],
    shot: { from: [0.22, 1, 0.72], target: [0, 165, 10], radius: 200 },
  },
  {
    title: 'Resting on the diaphragm',
    text: 'The heart sits on the dome of muscle that you breathe with.',
    note: 'So it moves down a little with every breath in.',
    view: 'front', cut: 45, selected: ['heart', 'diaphragm'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 150, 0], radius: 190 },
  },
  {
    title: 'The two big pipes',
    text: 'The aorta, red, carries blood away from the heart. The vena cava, blue, brings it back.',
    note: 'Both run down the front of the spine, side by side.',
    view: 'whole', selected: ['aorta', 'cava', 'heart'], without: ['ribs', 'lungs'],
    shot: { from: [0.25, 0.08, 1], target: [0, 70, 10], radius: 260 },
  },
];

const LUNGS: readonly Step[] = [
  {
    title: 'From the collarbones down',
    text: 'The lungs fill most of the chest. Their tops reach just above the collarbones.',
    view: 'whole', selected: ['lungs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The left one makes room',
    look: 'The ribs are left out.',
    text: 'The left lung is smaller and has a notch, because the heart takes up space there.',
    note: 'The right one has three parts, called lobes. The left has two.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'],
    shot: { from: [0.45, 0.1, 1], target: [10, 190, 10], radius: 185 },
  },
  {
    title: 'Lower at the back',
    text: 'At the back the lungs reach much further down, close to the tops of the kidneys.',
    note: 'That is about T12, the last vertebra that carries ribs.',
    view: 'behind', selected: ['lungs', ...KIDNEYS], clear: ['ribs'],
    shot: { from: [0.2, 0.12, -1], target: [0, 140, 0], radius: 240 },
  },
  {
    title: 'One pipe in, two branches',
    look: 'Closer, with the lungs see-through and the heart left out.',
    text: 'The windpipe comes down the middle. Behind the heart it splits, one branch for each lung.',
    note: 'The food pipe runs right behind it.',
    view: 'whole', selected: ['windpipe', 'lungs'], clear: ['lungs'], without: ['ribs', 'heart', 'aorta', 'cava'],
    shot: { from: [0.3, 0.1, 1], target: [0, 215, 10], radius: 190 },
  },
  {
    title: 'What pulls the air in',
    text: 'The diaphragm, the dome under the lungs, does most of the work. When it tightens it flattens, and that pulls air in.',
    note: 'Lungs have no muscle to breathe with.',
    view: 'front', cut: 30, selected: ['diaphragm', 'lungs'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 170, 0], radius: 210 },
  },
];

const GUT_TOUR: readonly Step[] = [
  {
    title: 'One long tube',
    look: 'Everything in front of the gut is left out.',
    text: 'Food goes from the food pipe to the stomach, through the small intestine, and around the large one.',
    note: 'It is one tube, from end to end.',
    view: 'whole', selected: ['stomach', 'smallIntestine', 'colon'], without: [...UNDER_THE_DOME, 'liver', 'gallbladder', 'heart'],
    shot: { from: [0.2, 0.08, 1], target: [0, 20, 20], radius: 260 },
  },
  {
    title: 'The helpers, and a neighbor',
    look: 'The stomach is see-through.',
    text: 'The liver, gallbladder and pancreas are not on the way. They add juices that break food down.',
    note: 'The spleen, purple, only lives next door. It cleans blood and helps fight infection.',
    view: 'whole', selected: ['liver', 'gallbladder', 'pancreas', 'spleen'], clear: ['stomach'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [0.2, 0.1, 1], target: [0, 60, 10], radius: 185 },
  },
  {
    title: 'Stomach left, liver right',
    look: 'Their left is on your right.',
    text: 'The stomach is bent like a croissant, or a hand making the phone sign. Its narrow end points right, at the liver.',
    note: 'The gallbladder hangs below the liver, and the spleen is far back on the left.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 80, 10], radius: 185 },
  },
  {
    title: 'Lying on your left side',
    look: 'The body lies on its left side.',
    text: 'What you ate settles in the wide end, below the way in from the food pipe.',
    note: 'In a study of people checked for reflux, acid that came up also cleared fastest on this side.',
    view: 'whole', selected: ['stomach'], without: AROUND_THE_STOMACH, fed: true,
    shot: { from: [0.05, 0.05, 1], target: [10, 95, 20], radius: 135, roll: 90 },
  },
  {
    title: 'Lying on your right side',
    look: 'The body lies on its right side.',
    text: 'Now the way in is at the bottom, and the contents press against it.',
    note: 'A ring of muscle normally holds it shut. If it lets some through, you may feel heartburn.',
    view: 'whole', selected: ['stomach'], without: AROUND_THE_STOMACH, fed: true,
    shot: { from: [0.05, 0.05, 1], target: [10, 95, 20], radius: 135, roll: -90 },
  },
  {
    title: 'The pancreas hides behind the stomach',
    text: 'The pancreas lies across the two big vessels and the spine, with the stomach in front of it.',
    note: 'Only the kidneys and the spine are further back.',
    view: 'top', cut: 30, selected: ['pancreas'],
  },
  {
    title: 'The intestines fill the rest',
    text: 'The large intestine makes a frame, and the small one is folded up inside it.',
    note: 'The bends of the frame lie in front of the kidneys.',
    view: 'whole', selected: ['colon', 'smallIntestine'],
    shot: { from: [0.2, 0.05, 1], target: [0, -50, 20], radius: 215 },
  },
];

const LIVER: readonly Step[] = [
  {
    title: 'Upper right, behind the ribs',
    look: 'Their right is on your left.',
    text: 'The liver is the largest organ inside you, about 1.5 kg.',
    note: 'Almost all of it is behind the lower ribs, so you normally cannot feel it.',
    view: 'whole', selected: ['liver'], clear: ['ribs'], without: ['lungs'],
    shot: { from: [-0.25, 0.1, 1], target: [0, 90, 10], radius: 200 },
  },
  {
    title: 'The floor of the chest is a dome',
    text: 'The diaphragm bulges up into the ribs, with the liver right under it.',
    note: 'So the liver, stomach and spleen, all belly organs, are behind your lower ribs.',
    view: 'front', cut: 30, selected: ['diaphragm', 'liver'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 110, 0], radius: 190 },
  },
  {
    title: 'Stomach left, liver right',
    look: 'Their left is on your right.',
    text: 'The stomach is bent like a croissant, or a hand making the phone sign. Its narrow end points right, at the liver.',
    note: 'The gallbladder hangs below the liver, and the spleen is far back on the left.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 80, 10], radius: 185 },
  },
  {
    title: 'The gallbladder hangs below',
    look: 'A little from below.',
    text: 'The liver makes bile, which helps you digest fat. The gallbladder is a small bag that stores it.',
    note: 'It squeezes the bile out when you eat something fatty.',
    view: 'whole', selected: ['liver', 'gallbladder'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [-0.1, -0.35, 1], target: [-45, 25, 60], radius: 125 },
  },
  {
    title: 'The big vein behind the liver',
    look: 'From the back, with the spine left out.',
    text: 'The vena cava brings blood from the legs and belly up to the heart. It lies in a deep groove in the liver.',
    note: 'Vena cava is Latin for hollow vein. In some people the liver wraps all the way around it.',
    view: 'behind', selected: ['cava', 'liver'], without: ['spine', 'ribs', 'lungs', 'diaphragm'],
    shot: { from: [0.25, 0.15, -1], target: [-25, 75, 10], radius: 165 },
  },
];

const KIDNEYS_TOUR: readonly Step[] = [
  {
    title: 'At the back, under the last ribs',
    text: 'The kidneys sit on either side of the spine, half tucked under the last ribs.',
    note: 'That is above the waist, higher than most people think.',
    view: 'behind', selected: KIDNEYS,
  },
  {
    title: 'A third of the way in',
    text: 'The back of each kidney is about 4.5 cm under the skin, and its middle about 7 cm.',
    note: 'From the front there are 11 cm of other things to get through first.',
    view: 'top', cut: 6, selected: KIDNEYS,
  },
  {
    title: 'Beside the spine, not in front of it',
    text: 'The kidneys are level with the solid part of the spine, with a muscle on each side in between.',
    note: 'Their tops lean in toward it.',
    view: 'front', cut: -4, selected: KIDNEYS,
    shot: { from: [0.3, 0.14, 1], target: [0, 10, 0], radius: 175 },
  },
  {
    title: 'From T12 down to L3',
    look: 'Closer, from the back.',
    text: 'They start level with the last vertebra that carries ribs, and end about three below it.',
    note: 'The right one usually sits a little lower, under the liver.',
    view: 'behind', selected: KIDNEYS,
    shot: { from: [0.12, 0.08, -1], target: [0, 20, 0], radius: 150 },
  },
  {
    title: 'What is in the way',
    look: 'Cut through the left kidney. The front is on your right.',
    text: 'Behind the kidney there is only muscle, fat and the last ribs.',
    note: 'In front of it are the stomach, the pancreas and the intestines.',
    view: 'side', cut: 64, selected: ['leftKidney'],
    shot: { from: [-1, 0.14, 0.42], target: [64, 30, 25], radius: 190 },
  },
  {
    title: 'Down to the bladder',
    text: 'A thin tube runs from each kidney down the back of the belly and into the bladder.',
    note: 'It is about 26 cm long.',
    view: 'whole', selected: [...KIDNEYS, 'ureters', 'bladder'],
    shot: { from: [0.35, 0.1, 1], target: [0, -60, 10], radius: 200 },
  },
];

const LEVELS: readonly Step[] = [
  {
    title: 'The chest: heart and lungs',
    text: 'The lungs fill both sides, and the heart sits between them, leaning left.',
    note: 'All of it is inside the ribs.',
    view: 'whole', selected: ['lungs', 'heart'], clear: ['ribs'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The floor: the diaphragm',
    look: 'The lungs are left out.',
    text: 'A dome of muscle separates the chest from the belly.',
    note: 'Its middle is high, so the ribs cover the top of the belly too.',
    view: 'whole', selected: ['diaphragm'], clear: ['ribs'], without: ['lungs'],
    shot: { from: [0.25, 0.22, 1], target: [0, 110, 10], radius: 200 },
  },
  {
    title: 'Just below: the upper belly',
    look: 'Their left is on your right.',
    text: 'The liver and gallbladder are on the right, the stomach and spleen on the left.',
    note: 'The pancreas lies across, behind the stomach.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen', 'pancreas'], without: UNDER_THE_DOME,
    shot: { from: [0.2, 0.1, 1], target: [0, 70, 10], radius: 185 },
  },
  {
    title: 'At the back: the kidneys',
    text: 'Same height, but all the way at the back, beside the spine.',
    note: 'The last ribs cover their tops.',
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
    look: 'The intestines are left out.',
    text: 'The bladder is low in the pelvis, right behind the pubic bone.',
    note: 'The ureters bring urine down to it from the kidneys.',
    view: 'whole', selected: ['bladder', 'ureters', ...KIDNEYS], without: ['smallIntestine', 'colon'],
    shot: { from: [0.35, 0.12, 1], target: [0, -110, 20], radius: 190 },
  },
];

export const GUIDES = { heart: HEART, lungs: LUNGS, gut: GUT_TOUR, liver: LIVER, kidneys: KIDNEYS_TOUR, levels: LEVELS };
export type GuideId = keyof typeof GUIDES;

/** Parts that open a guide when they are tapped on the start picture. */
export const GUIDE_FOR: Partial<Record<PartId, GuideId>> = {
  heart: 'heart', lungs: 'lungs', stomach: 'gut', liver: 'liver', leftKidney: 'kidneys', rightKidney: 'kidneys',
};

/** The first picture: a body everyone recognizes, from the front, with the organs you can choose. */
export const START: Step = {
  title: 'What do you want to find?',
  text: 'Pick one here, or tap an organ on the body.',
  view: 'whole', selected: ['heart', 'lungs', 'stomach', 'liver', ...KIDNEYS], clear: ['lungs', 'ribs'], without: ['smallIntestine', 'colon'],
};

/** What each view shows, in one line. */
export const LOOKS: Record<View, string> = {
  whole: 'From the front. Their left is on your right.',
  behind: 'From the back. Their left is on your left.',
  side: 'Cut from front to back. The front is on your right.',
  front: 'Front half cut away. Their left is on your right.',
  top: 'Cut across, seen from above. The front is toward you.',
};
