/** The words, and the minute each step jumps to. */
import type { Card } from '../../explorer/explorer';
import type { MealId } from './sim';

export interface Step extends Card { minute: number }

export const GUIDES: Record<MealId, readonly Step[]> = {
  whole: [
    { minute: 0, title: 'A bowl of chickpeas, cells intact', text: 'Much of the food is packed inside tough plant cell walls. Watch where it gets to.' },
    { minute: 30, title: 'The stomach lets it out slowly', text: 'It passes on a little at a time, over hours. Only what is already loose can be taken up near the top.', note: 'A purple glow is L cells waking up. The pink sparks are the GLP-1 they release. Yellow is food going into the blood.' },
    { minute: 180, title: 'It reaches the lower gut', text: 'Cells that are still closed carry food far down, where most L cells are. As it comes out there, the gut glows.', note: 'This takes hours, not minutes.' },
    { minute: 240, title: 'Hours later, still answering', text: 'GLP-1 is still up. It slows the stomach and helps you feel full. Compare the solid and dashed lines.' },
    { minute: 420, title: 'What is left feeds the microbes', text: 'Fibre arrives in the large intestine. Microbes ferment it, which prompts more L cells for hours.' },
  ],
  milled: [
    { minute: 0, title: 'The same chickpeas, milled to flour', text: 'Milling breaks the cell walls open. The food is the same, but almost all of it is now loose.' },
    { minute: 30, title: 'Taken up fast, high up', text: 'Food goes into the blood quickly, near the top. GLP-1 rises early too, from the fewer L cells up there.', note: 'So milled food does not switch GLP-1 off.' },
    { minute: 180, title: 'Little is left to travel', text: 'Most of it was taken up on the way. The lower L cells hear only a little.' },
    { minute: 240, title: 'Hungry again sooner', text: 'The stomach is nearly empty, and GLP-1 and fullness have fallen. Compare the solid and dashed lines.' },
    { minute: 420, title: 'The fibre still arrives', text: 'Some fibre reaches the large intestine, but without the food that was locked inside the cells.' },
  ],
};
