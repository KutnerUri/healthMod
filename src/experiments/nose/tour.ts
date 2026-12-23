import type { PartId } from './anatomy/parts';
import type { View } from './scene/cut';
import type { Shot } from './scene/viewer';

/** One picture with a few short sentences. Each sentence has its own job and its own place on the page. */
export interface Step {
  title: string;
  /** What you are looking at, if the usual line for the view (see LOOK) does not say enough. */
  look?: string;
  /** What is there, or what happens. */
  text: string;
  /** Something extra that is good to know. */
  note: string;
  view: View;
  cut?: number;
  face?: number;
  breath?: boolean;
  drains?: boolean;
  selected?: PartId;
  shot?: Shot;
}

/** What each view shows, in one line. */
export const LOOK: Record<View, string> = {
  side: 'Right half cut away. The nose points right.',
  front: 'Front of the face cut away. You are face to face.',
  top: 'Looking down into the head. The nose points down.',
  air: 'A glass head. Only the air spaces are filled in.',
  face: 'The whole head, from outside.',
};

const NOSE: readonly Step[] = [
  {
    title: 'The nose goes back, not up',
    text: 'Air runs straight back, above the roof of your mouth. Then it turns down to your throat.',
    note: 'From nostril to back, the passage is about 7 cm long.',
    view: 'side', breath: true,
  },
  {
    title: 'Two tall, narrow slots',
    text: 'A thin wall, the septum, splits the nose in two.',
    note: 'Each side is wide at the floor and only a slit at the top.',
    view: 'front', cut: -15, selected: 'septum',
    shot: { from: [0.1, 0.06, 1], target: [0, 24, -15], radius: 42 },
  },
  {
    title: 'Three shelves on the outer wall',
    look: 'Closer: the outer wall of the left passage.',
    text: 'The shelves are called turbinates. They warm, wet and clean the air.',
    note: 'Tears and mucus drain into the gaps under them.',
    view: 'side',
    shot: { from: [-1, 0.02, 0.18], target: [0, 21, -26], radius: 42 },
  },
  {
    title: 'One shared room behind',
    text: 'Both slots open into the same room, the nasopharynx.',
    note: 'From there, air goes down to the throat.',
    view: 'top', cut: 9, selected: 'nasopharynx',
  },
  {
    title: 'A tube to each ear',
    look: 'The same cut, tilted. The nose points toward you.',
    text: 'A Eustachian tube climbs from each side of that room to the space behind your eardrum.',
    note: 'That is why a cold can block your ears.',
    view: 'top', cut: 9, selected: 'eustachian',
    shot: { from: [0.25, 0.55, 1], target: [0, 12, -62], radius: 74 },
  },
  {
    title: 'Pockets all around it',
    text: 'The hollows around the nose are the sinuses. They hold only air.',
    note: 'Why do we have them? That is the next guide.',
    view: 'air', face: 0.35,
  },
];

const DRAINS_SHOT: Shot = { from: [-1, 0.05, 0.2], target: [0, 32, -24], radius: 46 };
const CHEEK_SHOT: Shot = { from: [0.05, 0.03, 1], target: [0, 20, -15], radius: 48 };
const SPHENOID_SHOT: Shot = { from: [-1, 0.03, 0.12], target: [0, 38, -48], radius: 44 };

/** Neighboring steps share a picture where they can, so there is less to take in. */
const SINUSES: readonly Step[] = [
  {
    title: 'Four kinds of sinus',
    text: 'A sinus is a pocket of air inside bone, with a thin, wet lining like the nose.',
    note: 'They sit in the cheeks, in the forehead, between the eyes, and deep in the middle.',
    view: 'air', face: 0.35,
  },
  {
    title: 'Each one has a small way out',
    look: 'From the side. Dots show the ways out.',
    text: 'Every sinus empties into the nose through a narrow opening.',
    note: 'The forehead, cheek and front ethmoid sinuses share one gap. Swelling there can block several at once.',
    view: 'side', drains: true, shot: DRAINS_SHOT,
  },
  {
    title: 'How they stay clean',
    look: 'From the side. Dots show the ways out.',
    text: 'Mucus traps dust and germs. Tiny moving hairs sweep it out into the nose.',
    note: 'From there it goes to your throat, and you swallow it.',
    view: 'side', drains: true, shot: DRAINS_SHOT,
  },
  {
    title: 'Cheeks: draining uphill',
    text: 'The way out of a cheek sinus is near its top. While you are upright, mucus has to be swept uphill.',
    note: 'This may be why cheek sinuses get infected so easily.',
    view: 'front', cut: -15, drains: true, selected: 'maxillary', shot: CHEEK_SHOT,
  },
  {
    title: 'What a blockage does',
    text: 'A cold swells the lining and can close the way out. Mucus collects, and you may feel pressure.',
    note: 'It is usually a virus, and usually clears without treatment.',
    view: 'front', cut: -15, drains: true, selected: 'maxillary', shot: CHEEK_SHOT,
  },
  {
    title: 'Forehead: some people have none',
    text: 'The forehead sinus drains down a long, narrow channel.',
    note: 'You are born without it. Up to about 1 in 10 adults lack it on one or both sides.',
    view: 'air', face: 0.35, selected: 'frontal',
    shot: { from: [0.55, 0.12, 1], target: [2, 48, -10], radius: 50 },
  },
  {
    title: 'Between the eyes: a honeycomb',
    look: 'Cut at eye level, from above. The nose points down.',
    text: 'The ethmoid sinus is many small cells instead of one room.',
    note: 'Only paper-thin bone separates them from your eyes.',
    view: 'top', cut: 42, selected: 'ethmoidAnterior',
    shot: { from: [0, 1, 0.12], target: [0, 42, -30], radius: 52 },
  },
  {
    title: 'Sphenoid: the middle of the head',
    text: 'It lies behind the nose. The pituitary, a gland that controls many hormones, sits on its roof.',
    note: 'Surgeons often reach that gland through the nose and this sinus.',
    view: 'side', selected: 'sphenoid', shot: SPHENOID_SHOT,
  },
  {
    title: 'Why have a sphenoid sinus?',
    text: 'No one has found a job that only it does. It may just be a result of how the skull grows.',
    note: 'Air pockets spread from the nose into solid bone until about age 12.',
    view: 'side', selected: 'sphenoid', shot: SPHENOID_SHOT,
  },
  {
    title: 'Why have sinuses at all?',
    text: 'Scientists still disagree. They may be left over from how the face grows, or from distant ancestors.',
    note: 'Warming the air and making the skull lighter are old ideas. Neither has been proven.',
    view: 'air', face: 0.35,
  },
  {
    title: 'What they do for you now',
    text: 'Their lining makes nitric oxide, a gas that can stop germs from growing.',
    note: 'It probably helps protect you, even if that is not why we have sinuses.',
    view: 'air', face: 0.35,
  },
];

export const GUIDES = { nose: NOSE, sinuses: SINUSES } as const;
export type GuideId = keyof typeof GUIDES;
