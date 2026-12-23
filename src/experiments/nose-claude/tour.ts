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

/** The guided path. Each step answers one question. */
export const TOUR: readonly Step[] = [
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
    text: 'Here only the air is shown, as solid shapes. Orange: cheeks. Yellow: forehead. Green: between the eyes. Purple: deep in the middle of the head.',
    view: 'air', face: 0.35,
  },
  {
    title: 'Each one has a small way out',
    text: 'The forehead, cheek and front ethmoid sinuses all empty into the same gap, under the middle shelf. Swelling there can block several at once.',
    view: 'side', drains: true,
    shot: { from: [-1, 0.05, 0.2], target: [0, 32, -24], radius: 46 },
  },
  {
    title: 'Why cheeks stay blocked',
    text: 'The way out of the cheek sinus is near its top. While you are upright, tiny hairs have to sweep mucus uphill to reach it.',
    view: 'front', cut: -15, drains: true, selected: 'maxillary',
    shot: { from: [0.05, 0.03, 1], target: [0, 20, -15], radius: 48 },
  },
];
