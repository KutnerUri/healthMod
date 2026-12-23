import * as shape from './shape';
import type { Box, Field } from './sdf';

/** What each part is called, what it does, and its color, which is the same in every view. */
export interface Part {
  name: string;
  color: string;
  text: string;
  field: Field;
  /** Contains the whole part. */
  box: Box;
  /** The two sides are alike, and the box holds only the left one. */
  mirror?: boolean;
}

/** Far from a part, the distance to its box is close enough and much cheaper. */
const bounded = <T extends Record<string, Part>>(parts: T): T => {
  for (const part of Object.values<Part>(parts)) {
    const { field, box: { min, max }, mirror } = part;
    part.field = (x, y, z) => {
      const px = mirror ? Math.abs(x) : x;
      const gap = Math.max(min[0] - px, px - max[0], min[1] - y, y - max[1], min[2] - z, z - max[2]);
      return gap > 3.5 ? gap : field(x, y, z);
    };
  }
  return parts;
};

export const PARTS = bounded({
  cavity: {
    name: 'Nasal cavity', color: '#e09a92', field: shape.cavity,
    box: { min: [0, -16, -58], max: [16, 51, 29] }, mirror: true,
    text: 'The main passage: a tall, narrow slot on each side, about 7 cm from nostril to back. It runs straight back above the roof of your mouth, not up along the bridge.',
  },
  septum: {
    name: 'Septum', color: '#e9d9b4', field: shape.septum,
    box: { min: [-4, -4, -54], max: [4, 52, 29] },
    text: 'The thin wall between the two sides, cartilage in front and bone behind. Few are perfectly straight.',
  },
  inferior: {
    name: 'Inferior turbinate', color: '#e07a6c', field: shape.inferiorTurbinate,
    box: { min: [1, -2, -60], max: [16, 22, 6] }, mirror: true,
    text: 'The largest shelf, nearly as long as the passage. It is full of blood vessels that warm the air, and when it swells your nose feels blocked.',
  },
  middle: {
    name: 'Middle turbinate', color: '#cf5f7c', field: shape.middleTurbinate,
    box: { min: [1, 14, -56], max: [12, 38, -4] }, mirror: true,
    text: 'The middle shelf. It hangs like an awning over the gap where most of the sinuses empty.',
  },
  superior: {
    name: 'Superior turbinate', color: '#a9568f', field: shape.superiorTurbinate,
    box: { min: [1, 33, -50], max: [10, 47, -23] }, mirror: true,
    text: 'A small shelf, high and far back. The lining around it and on the roof carries your sense of smell.',
  },
  nasopharynx: {
    name: 'Nasopharynx and throat', color: '#a3545c', field: shape.nasopharynx,
    box: { min: [-18, -87, -80], max: [18, 27, -48] },
    text: 'The single room behind the nose. Both sides open into it, then it turns down behind the soft palate to the throat.',
  },
  maxillary: {
    name: 'Maxillary sinus', color: '#f08a3c', field: shape.maxillary,
    box: { min: [6, -10, -42], max: [47, 31, 6] }, mirror: true,
    text: 'The largest sinus, one in each cheekbone, right below the eye. Its opening is near the top, so it drains badly while you are upright.',
  },
  frontal: {
    name: 'Frontal sinus', color: '#e8b93a', field: shape.frontal,
    box: { min: [-24, 25, -10], max: [33, 81, 11] },
    text: 'In the forehead, just above the brows. It drains down a long, thin channel, and the two sides are rarely the same size.',
  },
  ethmoidAnterior: {
    name: 'Front ethmoid cells', color: '#5fb56b', field: shape.ethmoidAnterior,
    box: { min: [4, 24, -32], max: [17, 52, -3] }, mirror: true,
    text: 'Small air cells between the eyes, like a honeycomb, separated from the eye by paper-thin bone. The front group empties under the middle turbinate.',
  },
  ethmoidPosterior: {
    name: 'Back ethmoid cells', color: '#2f9c8c', field: shape.ethmoidPosterior,
    box: { min: [3, 28, -48], max: [17, 52, -23] }, mirror: true,
    text: 'The rest of the honeycomb, further back. These empty one level higher, under the superior turbinate.',
  },
  sphenoid: {
    name: 'Sphenoid sinus', color: '#8f6fd6', field: shape.sphenoid,
    box: { min: [-19, 26, -78], max: [14, 51, -42] },
    text: 'The deepest sinus, near the center of the head and above the nasopharynx. It empties forward, into the top back corner of the nose. No one has found a job that only it does.',
  },
  eustachian: {
    name: 'Eustachian tube', color: '#4fb3a5', field: shape.eustachian,
    box: { min: [7, 3, -96], max: [51, 42, -54] }, mirror: true,
    text: 'Runs from the side of the nasopharynx up and outward to the middle ear, just behind the eardrum. It is usually shut. Swallowing opens it, which is why your ears pop.',
  },
  earCanal: {
    name: 'Ear canal', color: '#c9a27e', field: shape.earCanal,
    box: { min: [48, 28, -92], max: [79, 38, -82] }, mirror: true,
    text: 'The part of the ear open to the outside. It stops at the eardrum, a thin sheet, so air reaches the far side only through the Eustachian tube.',
  },
  tearDuct: {
    name: 'Tear duct', color: '#69c3e6', field: shape.tearDuct,
    box: { min: [9, 2, -12], max: [21, 43, 6] }, mirror: true,
    text: 'Carries tears from the corner of the eye to the passage under the lowest shelf. That is why your nose runs when you cry.',
  },
  mouth: {
    name: 'Mouth', color: '#b98a86', field: shape.mouth,
    box: { min: [-26, -56, -73], max: [26, -5, 5] },
    text: 'Directly below the nose. The hard palate is both the roof of the mouth and the floor of the nose.',
  },
  softPalate: {
    name: 'Soft palate', color: '#d98e84', field: shape.softPalate,
    box: { min: [-19, -32, -69], max: [19, 1, -44] },
    text: 'The soft, movable end of the palate. It lifts when you swallow and shuts the nose off from the throat.',
  },
  pituitary: {
    name: 'Pituitary gland', color: '#4b5a78', field: shape.pituitary,
    box: { min: [-7, 50, -73], max: [7, 60, -61] },
    text: 'A pea-sized gland that controls many of your hormones. It hangs from the brain and rests on the roof of the sphenoid sinus.',
  },
} satisfies Record<string, Part>);

export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];

/** Hollow parts, in the order they win where two overlap. */
export const AIR_PARTS = [
  'cavity', 'nasopharynx', 'mouth', 'maxillary', 'frontal', 'ethmoidAnterior', 'ethmoidPosterior', 'sphenoid', 'eustachian', 'tearDuct', 'earCanal',
] as const satisfies readonly PartId[];
/** Drawn only on the face of a cut, with no shape of their own in the air view. */
export const CUT_ONLY_PARTS: readonly PartId[] = ['softPalate', 'pituitary'];
export const SOLID_PARTS = ['septum', 'inferior', 'middle', 'superior'] as const satisfies readonly PartId[];
