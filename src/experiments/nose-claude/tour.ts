import type { PartId } from './anatomy/parts';
import type { View } from './scene/cut';
import type { Shot } from './scene/viewer';

export interface Step {
  title: string;
  text: string;
  view: View;
  cut?: number;
  face?: number;
  breath?: boolean;
  drains?: boolean;
  selected?: PartId;
  shot?: Shot;
}

/** Each step answers one question. */
const NOSE: readonly Step[] = [
  {
    title: 'The nose goes back, not up',
    text: 'This head is cut just beside the midline. Air enters at the nostril and runs straight back, about 7 cm, above the roof of the mouth. Then it turns down to the throat.',
    view: 'side', breath: true,
  },
  {
    title: 'Two tall, narrow slots',
    text: 'Now cut across and look from the front. A thin wall, the septum, splits the nose in two. Each side is wide at the floor and only a slit at the top.',
    view: 'front', cut: -15, selected: 'septum',
    shot: { from: [0.1, 0.06, 1], target: [0, 24, -15], radius: 42 },
  },
  {
    title: 'Three shelves on the outer wall',
    text: 'Turbinates: large at the bottom, small at the top. They warm, wet and clean the air. The gap under each one is called a meatus, and that is where things drain.',
    view: 'side',
    shot: { from: [-1, 0.02, 0.18], target: [0, 21, -26], radius: 42 },
  },
  {
    title: 'One shared room behind',
    text: 'Seen from above, both slots end in the same space, the nasopharynx. From there the only way on is down to the throat, or out to the sides.',
    view: 'top', cut: 9, selected: 'nasopharynx',
  },
  {
    title: 'A tube to each ear',
    text: 'The Eustachian tubes start on the side walls of that room, level with your nose, and climb outward to the space behind each eardrum. That is why a cold can block your ears.',
    view: 'top', cut: 9, selected: 'eustachian',
    shot: { from: [0.25, 0.55, 1], target: [0, 12, -62], radius: 74 },
  },
  {
    title: 'The sinuses are pockets around it',
    text: 'Here only the air is shown, as solid shapes. The colored pockets around the nose are the sinuses. They have a guide of their own.',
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
    text: 'A sinus is a pocket of air inside bone, with a thin, wet lining like the nose. Orange: cheeks. Yellow: forehead. Green: between the eyes. Purple: the sphenoid, deep in the middle.',
    view: 'air', face: 0.35,
  },
  {
    title: 'Each one has a small way out',
    text: 'The forehead, cheek and front ethmoid sinuses all empty into the same gap, under the middle shelf. Swelling there can block several at once. The other two open further back.',
    view: 'side', drains: true, shot: DRAINS_SHOT,
  },
  {
    title: 'How they stay clean',
    text: 'The lining makes mucus, which traps dust and germs. Tiny moving hairs sweep it to the opening and out into the nose. From there it goes to your throat, and you swallow it.',
    view: 'side', drains: true, shot: DRAINS_SHOT,
  },
  {
    title: 'Cheeks: draining uphill',
    text: 'The way out of the cheek sinus is near its top. While you are upright, the hairs have to sweep mucus up against gravity to reach it.',
    view: 'front', cut: -15, drains: true, selected: 'maxillary', shot: CHEEK_SHOT,
  },
  {
    title: 'What a blockage does',
    text: 'A cold swells the lining, and the narrow way out can close. Mucus collects behind it, and you may feel pressure. It is usually a virus, and usually clears without treatment.',
    view: 'front', cut: -15, drains: true, selected: 'maxillary', shot: CHEEK_SHOT,
  },
  {
    title: 'Forehead: some people have none',
    text: 'It drains down a long, narrow channel. You are born without it, and it starts to form around age 2. In scans, up to about 1 in 10 adults lack it on one or both sides.',
    view: 'air', face: 0.35, selected: 'frontal',
    shot: { from: [0.55, 0.12, 1], target: [2, 48, -10], radius: 50 },
  },
  {
    title: 'Between the eyes: a honeycomb',
    text: 'The ethmoid is many small cells instead of one room. This cut from above runs through both eyes. Only paper-thin bone lies between them and the cells.',
    view: 'top', cut: 42, selected: 'ethmoidAnterior',
    shot: { from: [0, 1, 0.12], target: [0, 42, -30], radius: 52 },
  },
  {
    title: 'Sphenoid: the middle of the head',
    text: 'It lies behind the nose and above the nasopharynx. The pituitary, a gland that controls many hormones, rests on its roof. Surgeons often reach that gland through the nose and this sinus.',
    view: 'side', selected: 'sphenoid', shot: SPHENOID_SHOT,
  },
  {
    title: 'Why have a sphenoid sinus?',
    text: 'No one has found a job that only it does. As a child grows, air pockets spread back from the nose into solid bone, until about age 12. How far they get varies a lot. It may just be a result of how the skull grows.',
    view: 'side', selected: 'sphenoid', shot: SPHENOID_SHOT,
  },
  {
    title: 'Why have sinuses at all?',
    text: 'Scientists still disagree. Warming the air and making the skull lighter are old ideas, but none has been proven. They may be left over from how the face grows, or from our distant ancestors.',
    view: 'air', face: 0.35,
  },
  {
    title: 'What they do for you now',
    text: 'Their lining makes a lot of nitric oxide, a gas that can stop germs from growing. It probably helps protect the sinuses and nose. So they can be useful, even if that is not why we have them.',
    view: 'air', face: 0.35,
  },
];

export const GUIDES = { nose: NOSE, sinuses: SINUSES } as const;
export type GuideId = keyof typeof GUIDES;
