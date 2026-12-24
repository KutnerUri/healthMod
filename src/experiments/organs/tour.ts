import type { Card } from '../../explorer/explorer';
import type { Mark, Motion, PartId, Shot, View } from '../../torso';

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
  /** What moves by itself. */
  motions?: readonly Motion[];
  /** What moves through the organs: `air`, `blood`, `meal`, `juices`, `urine` or `stomach contents`. */
  layers?: readonly string[];
  marks?: readonly Mark[];
  shot?: Shot;
}

const KIDNEYS = ['leftKidney', 'rightKidney'] as const satisfies readonly PartId[];

/** What covers the organs just below the diaphragm. */
const UNDER_THE_DOME = ['ribs', 'lungs', 'diaphragm'] as const satisfies readonly PartId[];
/** Leaves the stomach in view, with the liver and heart to show which way is which. */
const AROUND_THE_STOMACH = [...UNDER_THE_DOME, 'spine', 'aorta', 'cava', 'windpipe', 'pancreas', 'smallIntestine', 'colon', ...KIDNEYS] as const satisfies readonly PartId[];
const THE_GUT = ['stomach', 'smallIntestine', 'colon'] as const satisfies readonly PartId[];
const BEFORE_THE_GUT = [...UNDER_THE_DOME, 'liver', 'gallbladder', 'heart'] as const satisfies readonly PartId[];

/** Names the ways in and out of the stomach, while it has something in it. */
const OPENINGS: readonly Mark[] = [{ text: 'Food pipe', at: [7, 165, 6] }, { text: 'Way in', at: [23, 115, 24] }, { text: 'Way out', at: [-18, 34, 74] }];
const LYING: Pick<Step, 'view' | 'selected' | 'without' | 'clear' | 'layers' | 'marks'> = {
  view: 'whole', selected: ['stomach'], without: AROUND_THE_STOMACH, clear: ['stomach'], layers: ['stomach contents'], marks: OPENINGS,
};

const HEART: readonly Step[] = [
  {
    title: 'In the middle, leaning left',
    look: 'The lungs are left out. Their left is on your right.',
    text: 'The heart sits behind the breastbone, about as big as a fist. Only its tip points to the left.',
    note: 'That is where you feel it beat, so it seems to be on the left.',
    view: 'whole', selected: ['heart'], without: ['lungs'], motions: ['heartbeat'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'It beats 100,000 times a day',
    look: 'Closer, with the ribs left out.',
    text: 'The upper rooms squeeze first and fill the lower ones. Then the lower ones squeeze and push the blood out.',
    note: 'Between beats it rests for a moment and fills up again.',
    view: 'whole', selected: ['heart'], clear: ['aorta', 'cava'], without: ['lungs', 'ribs', 'windpipe'], motions: ['heartbeat'],
    shot: { from: [0.3, 0.1, 1], target: [10, 195, 30], radius: 105 },
  },
  {
    title: 'Out through red, back through blue',
    look: 'The big vessels are see-through.',
    text: 'The aorta carries fresh blood out to the body. The vena cava brings the used blood back.',
    note: 'All of your blood makes the round trip in about a minute.',
    view: 'whole', selected: ['aorta', 'cava', 'heart'], clear: ['aorta', 'cava'], without: ['ribs', 'lungs'], motions: ['heartbeat'], layers: ['blood'],
    shot: { from: [0.25, 0.08, 1], target: [0, 70, 10], radius: 260 },
  },
  {
    title: 'Two pumps in one',
    look: 'The lungs are see-through. Their left is on your right.',
    text: 'The right half sends used blood to the lungs, to pick up oxygen. The left half sends it on to everything else.',
    note: 'The left half pushes harder, so its wall is thicker.',
    view: 'whole', selected: ['heart', 'lungs'], clear: ['lungs'], without: ['ribs'], motions: ['heartbeat', 'breathing'], layers: ['air'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 185 },
  },
];

const LUNGS: readonly Step[] = [
  {
    title: 'Breathe in',
    look: 'The ribs are see-through.',
    text: 'The lungs have no muscle to breathe with. They fill because the space around them gets bigger.',
    note: 'Try to breathe along with the picture.',
    view: 'whole', selected: ['lungs', 'diaphragm'], clear: ['ribs'], motions: ['breathing'],
    shot: { from: [0.3, 0.05, 1], target: [0, 170, 10], radius: 215 },
  },
  {
    title: 'The diaphragm does most of the work',
    look: 'Front half cut away. Watch the red dome.',
    text: 'It is a dome of muscle under the lungs. When it tightens it moves down, and air flows in.',
    note: 'In a calm breath it moves 1 to 2 cm. In a deep one, 5 cm or more.',
    view: 'front', cut: 30, selected: ['diaphragm', 'lungs'], motions: ['breathing'],
    shot: { from: [-0.3, 0.1, 1], target: [0, 140, 0], radius: 210 },
  },
  {
    title: 'Why your belly moves',
    look: 'From their right side. The front is on your right.',
    text: 'The diaphragm pushes the liver, stomach and intestines down. They have nowhere to go but forward.',
    note: 'So a belly that rises means the diaphragm is working. No air goes into it.',
    view: 'side', cut: -40, selected: ['diaphragm', 'liver'], motions: ['breathing'],
    shot: { from: [-1, 0.06, 0.25], target: [0, 70, 15], radius: 235 },
  },
  {
    title: 'Air in, air out',
    look: 'The lungs are see-through, and the heart is left out.',
    text: 'The windpipe splits in two behind the heart, and then about twenty more times inside the lungs.',
    note: 'At the ends are hundreds of millions of tiny sacs, where oxygen enters the blood.',
    view: 'whole', selected: ['windpipe', 'lungs'], clear: ['lungs', 'windpipe'], without: ['ribs', 'heart', 'aorta', 'cava'], motions: ['breathing'], layers: ['air'],
    shot: { from: [0.3, 0.05, 1], target: [0, 205, 10], radius: 185 },
  },
  {
    title: 'The left one makes room',
    look: 'The ribs are left out.',
    text: 'The left lung is smaller and has a notch, because the heart takes up space there.',
    note: 'The right one has three parts, called lobes. The left has two.',
    view: 'whole', selected: ['lungs', 'heart'], without: ['ribs'], motions: ['breathing', 'heartbeat'],
    shot: { from: [0.45, 0.1, 1], target: [10, 190, 10], radius: 185 },
  },
];

const DIGESTION: readonly Step[] = [
  {
    title: 'One long tube',
    look: 'The gut is see-through, and everything in front of it is left out.',
    text: 'From the throat to the end, food stays inside one tube. Its wall squeezes in waves and pushes the food along.',
    note: 'Sped up a lot. The whole trip usually takes a day or two.',
    view: 'whole', selected: THE_GUT, clear: THE_GUT, without: BEFORE_THE_GUT, motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.2, 0.08, 1], target: [0, 60, 20], radius: 285 },
  },
  {
    title: 'Swallowed, not dropped',
    look: 'Closer: the food pipe, in front of the spine.',
    text: 'A ring of muscle closes behind each mouthful and pushes it down to the stomach.',
    note: 'So you could even swallow while hanging upside down.',
    view: 'whole', selected: ['stomach'], clear: ['stomach'], without: [...BEFORE_THE_GUT, 'aorta', 'cava', 'windpipe'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.45, 0.05, 1], target: [10, 190, 10], radius: 130 },
  },
  {
    title: 'The stomach is a mixer',
    look: 'Closer: a see-through stomach.',
    text: 'It churns food with acid until it is a thick soup. The waves get stronger toward the way out.',
    note: 'About three waves a minute. Each one squirts a little soup out at the bottom.',
    view: 'whole', selected: ['stomach'], clear: ['stomach'], without: [...BEFORE_THE_GUT, 'colon', 'pancreas'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.15, 0.08, 1], target: [30, 62, 40], radius: 92 },
  },
  {
    title: 'Lying on your left side',
    look: 'The body lies on its left side.',
    text: 'What you ate settles in the wide end, below the way in from the food pipe.',
    note: 'In a study of people checked for reflux, acid that came up also cleared fastest on this side.',
    ...LYING, shot: { from: [0.05, 0.05, 1], target: [10, 95, 20], radius: 135, roll: 90 },
  },
  {
    title: 'Lying on your right side',
    look: 'The body lies on its right side.',
    text: 'Now the way in is at the bottom, and the contents press against it.',
    note: 'A ring of muscle normally holds it shut. If it lets some through, you may feel heartburn.',
    ...LYING, shot: { from: [0.05, 0.05, 1], target: [10, 95, 20], radius: 135, roll: -90 },
  },
  {
    title: 'The pancreas hides behind the stomach',
    text: 'It sends a juice to the small intestine that breaks down starch, protein and fat.',
    note: 'It also makes insulin, which lowers the sugar in your blood.',
    view: 'top', cut: 30, selected: ['pancreas'],
  },
  {
    title: 'The helpers, and a neighbor',
    look: 'The stomach is see-through.',
    text: 'The liver, gallbladder and pancreas all send their juices into the same bend of the small intestine.',
    note: 'The spleen, purple, only lives next door. It cleans blood and helps fight infection.',
    view: 'whole', selected: ['liver', 'gallbladder', 'pancreas', 'spleen'], clear: ['stomach'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [0.2, 0.1, 1], target: [0, 60, 10], radius: 185 },
  },
  {
    title: 'The duodenum, where juices join in',
    look: 'Closer, from their right. The stomach and liver are left out.',
    text: 'Green bile comes from the gallbladder and liver. The pancreas adds its own juice, and both enter through one opening.',
    note: 'Bile breaks up fat. Pancreas juice also takes away the stomach acid.',
    view: 'whole', selected: ['smallIntestine', 'gallbladder', 'pancreas'], clear: ['smallIntestine', 'pancreas', 'gallbladder'], without: [...UNDER_THE_DOME, 'stomach', 'liver', 'heart', 'colon', 'spleen', ...KIDNEYS], motions: ['digestion'], layers: ['meal', 'juices'],
    shot: { from: [-0.6, 0.2, 1], target: [-20, 14, 45], radius: 66 },
  },
  {
    title: 'Where food gets into you',
    look: 'The small intestine is see-through. Yellow is what the blood takes up.',
    text: 'The small intestine takes up most of what you eat. Sugar, protein and fat pass through its wall.',
    note: 'The real one is several meters long and folded up much tighter.',
    view: 'whole', selected: ['smallIntestine'], clear: ['smallIntestine'], without: [...BEFORE_THE_GUT, 'colon'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.15, 0.05, 1], target: [0, -58, 50], radius: 125 },
  },
  {
    title: 'How it becomes poop',
    look: 'The large intestine is see-through. It starts on the left of the picture.',
    text: 'It arrives runny. On the way around it loses water, until it holds together in soft, smooth pieces.',
    note: 'Bile makes it brown. Small hard balls mean it stayed too long and got too dry.',
    view: 'whole', selected: ['colon'], clear: ['colon'], without: [...BEFORE_THE_GUT, 'smallIntestine', 'stomach'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.2, 0.05, 1], target: [0, -85, 20], radius: 175 },
  },
];

const LIVER: readonly Step[] = [
  {
    title: 'First stop for everything you eat',
    look: 'Their right is on your left.',
    text: 'Blood from the stomach and intestines goes to the liver before it reaches the rest of the body.',
    note: 'The liver keeps some of it, and breaks down things like alcohol.',
    view: 'whole', selected: ['liver', 'smallIntestine'], clear: ['ribs', 'smallIntestine'], without: ['lungs', 'colon', 'diaphragm'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [-0.15, 0.08, 1], target: [0, 40, 20], radius: 210 },
  },
  {
    title: 'It evens out your sugar',
    look: 'Closer, with the ribs left out.',
    text: 'After a meal the liver stores sugar. Between meals, and while you sleep, it lets it out again.',
    note: 'It is the largest organ inside you, about 1.5 kg.',
    view: 'whole', selected: ['liver', 'pancreas'], without: [...UNDER_THE_DOME, 'stomach', 'colon'],
    shot: { from: [0.1, 0.1, 1], target: [-15, 60, 20], radius: 150 },
  },
  {
    title: 'It makes bile, for fat',
    look: 'A little from below.',
    text: 'Bile breaks fat into tiny drops, a bit like dish soap. The gallbladder is a small bag that stores it.',
    note: 'It squeezes the bile out when you eat something fatty.',
    view: 'whole', selected: ['liver', 'gallbladder'], without: [...UNDER_THE_DOME, 'colon'],
    shot: { from: [-0.1, -0.35, 1], target: [-45, 25, 60], radius: 125 },
  },
  {
    title: 'It rides on your breath',
    look: 'Front half cut away. Watch the liver move.',
    text: 'The liver hangs right under the diaphragm, so it moves down with every breath in.',
    note: 'That is why doctors ask you to breathe in when they feel for it below the ribs.',
    view: 'front', cut: 30, selected: ['diaphragm', 'liver'], motions: ['breathing'],
    shot: { from: [-0.3, 0.14, 1], target: [0, 110, 0], radius: 190 },
  },
  {
    title: 'The big vein behind it',
    look: 'From the back, with the spine left out.',
    text: 'The vena cava brings blood from the legs and belly up to the heart. It lies in a deep groove in the liver.',
    note: 'Vena cava is Latin for hollow vein. In some people the liver wraps all the way around it.',
    view: 'behind', selected: ['cava', 'liver'], clear: ['cava'], without: ['spine', 'ribs', 'lungs', 'diaphragm'], motions: ['heartbeat'], layers: ['blood'],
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
    title: 'What is in the way',
    look: 'Cut through the left kidney. The front is on your right.',
    text: 'Behind the kidney there is only muscle, fat and the last ribs.',
    note: 'In front of it are the stomach, the pancreas and the intestines.',
    view: 'side', cut: 64, selected: ['leftKidney'],
    shot: { from: [-1, 0.14, 0.42], target: [64, 30, 25], radius: 190 },
  },
  {
    title: 'They clean your blood',
    look: 'Closer. The vessels are see-through.',
    text: 'Red blood flows in and blue flows out. On the way, the kidneys filter out waste and extra water.',
    note: 'Each has about a million tiny filters, and they never stop.',
    view: 'whole', selected: [...KIDNEYS, 'aorta', 'cava', 'ureters'], clear: ['aorta', 'cava', 'ureters'], without: ['ribs', 'stomach', 'pancreas', 'colon', 'smallIntestine', 'liver', 'gallbladder', 'spleen'], layers: ['urine'],
    shot: { from: [0.25, 0.1, 1], target: [0, 5, 10], radius: 110 },
  },
  {
    title: 'Down to the bladder',
    look: 'The tubes are see-through.',
    text: 'Almost everything they filter goes back into the blood. Only 1 to 2 liters a day become urine.',
    note: 'Two thin tubes, about 26 cm long, squeeze it down to the bladder.',
    view: 'whole', selected: [...KIDNEYS, 'ureters', 'bladder'], clear: ['ureters'], without: ['smallIntestine', 'colon'], layers: ['urine'],
    shot: { from: [0.35, 0.1, 1], target: [0, -80, 10], radius: 185 },
  },
];

const LEVELS: readonly Step[] = [
  {
    title: 'The chest: air and blood',
    text: 'The lungs bring in oxygen. The heart, between them, sends it around.',
    note: 'The ribs protect both, and move with every breath.',
    view: 'whole', selected: ['lungs', 'heart'], clear: ['ribs'], motions: ['breathing', 'heartbeat'],
    shot: { from: [0.25, 0.1, 1], target: [0, 190, 10], radius: 200 },
  },
  {
    title: 'The floor: the diaphragm',
    look: 'The lungs are left out.',
    text: 'A dome of muscle between the chest and the belly. You breathe with it.',
    note: 'The food pipe and the big vessels pass through it.',
    view: 'whole', selected: ['diaphragm'], clear: ['ribs'], without: ['lungs'], motions: ['breathing'],
    shot: { from: [0.25, 0.22, 1], target: [0, 110, 10], radius: 200 },
  },
  {
    title: 'The upper belly: the kitchen',
    look: 'Their left is on your right.',
    text: 'The stomach breaks food down. The liver, gallbladder and pancreas add their juices.',
    note: 'The spleen, purple, is here too, but it looks after the blood.',
    view: 'whole', selected: ['liver', 'gallbladder', 'stomach', 'spleen', 'pancreas'], without: UNDER_THE_DOME, motions: ['digestion'],
    shot: { from: [0.2, 0.1, 1], target: [0, 70, 10], radius: 185 },
  },
  {
    title: 'At the back: the filters',
    text: 'The kidneys are at the same height, but all the way at the back. They clean the blood.',
    view: 'behind', selected: KIDNEYS,
    shot: { from: [0.2, 0.1, -1], target: [0, 30, 0], radius: 190 },
  },
  {
    title: 'The lower belly: taking it in',
    look: 'The intestines are see-through.',
    text: 'The small intestine takes up the food, and the large one around it takes up water.',
    view: 'whole', selected: ['colon', 'smallIntestine'], clear: ['colon', 'smallIntestine'], motions: ['digestion'], layers: ['meal'],
    shot: { from: [0.2, 0.05, 1], target: [0, -50, 20], radius: 200 },
  },
  {
    title: 'At the bottom: the bladder',
    look: 'The intestines are left out.',
    text: 'It stores what the kidneys filter out, low in the pelvis, right behind the pubic bone.',
    note: 'As it fills, it rises toward the belly button.',
    view: 'whole', selected: ['bladder', 'ureters', ...KIDNEYS], clear: ['ureters'], without: ['smallIntestine', 'colon'], layers: ['urine'],
    shot: { from: [0.35, 0.12, 1], target: [0, -110, 20], radius: 190 },
  },
];

export const GUIDES = { heart: HEART, lungs: LUNGS, gut: DIGESTION, liver: LIVER, kidneys: KIDNEYS_TOUR, levels: LEVELS };
export type GuideId = keyof typeof GUIDES;

/** Parts that open a guide when they are tapped on the start picture. */
export const GUIDE_FOR: Partial<Record<PartId, GuideId>> = {
  heart: 'heart', lungs: 'lungs', stomach: 'gut', liver: 'liver', leftKidney: 'kidneys', rightKidney: 'kidneys',
};

/** The first picture: a body everyone recognizes, from the front, with the organs you can choose. */
export const START: Step = {
  title: 'What do you want to explore?',
  text: 'Pick one here, or tap an organ on the body.',
  view: 'whole', selected: ['heart', 'lungs', 'stomach', 'liver', ...KIDNEYS], clear: ['lungs', 'ribs'], without: ['smallIntestine', 'colon'], motions: ['breathing', 'heartbeat'],
};

/** What each view shows, in one line. */
export const LOOKS: Record<View, string> = {
  whole: 'From the front. Their left is on your right.',
  behind: 'From the back. Their left is on your left.',
  side: 'Cut from front to back. The front is on your right.',
  front: 'Front half cut away. Their left is on your right.',
  top: 'Cut across, seen from above. The front is toward you.',
};
