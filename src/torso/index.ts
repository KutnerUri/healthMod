/**
 * A 3D model of the torso and its organs, for any experience to use. Start with `mountTorso`.
 * See README.md for how to add to it.
 */
import type { Insets } from '../explorer/explorer';
import type { PartId } from './anatomy/parts';
import type { Layer } from './layers/layer';
import { buildSurfaces } from './scene/surfaces';
import { Viewer } from './scene/viewer';

export { GUT, GUT_START, gutAt, pathThrough, type GutSection, type Path } from './anatomy/gut';
export type { GutSpeed, GutWaves, Motion } from './anatomy/motion';
export { depthAt, heightsOf, levelAt, middleOf } from './anatomy/measure';
export { PART_IDS, distanceTo, partAt, partOf, type Part, type PartId } from './anatomy/parts';
export type { Vec3, Vec4 } from './anatomy/shape';
export type { Layer, LayerFrame } from './layers/layer';
export { Dots, scatter, scatterBall, type Dot } from './layers/dots';
export { airLayer, bloodLayer, urineLayer } from './layers/flows';
export { juiceLayer } from './layers/juices';
export { mealLayer, type MealOptions } from './layers/meal';
export { NUTRIENT, foodLayer, steadyMeal, type FoodBit } from './layers/food';
export { StomachContents } from './layers/stomach-contents';
export { AXES, axisOf, type Axis, type View } from './scene/cut';
export type { Mark } from './scene/labels';
export { styleOf } from './scene/model';
export { SHOTS, type Shot, type Viewer, type ViewState } from './scene/viewer';

export interface TorsoOptions {
  canvas: HTMLCanvasElement;
  /** An empty element of the class `torso-labels` that covers the canvas. Names and rulers go in it. */
  labels: HTMLElement;
  /** Someone tapped a part, or nothing. */
  onPick?: (id: PartId | undefined) => void;
  /** Says in words where the body is seen from, such as "Seen from the back", and whether the visitor turned it since the last shot. */
  onTurn?: (seen: string, byVisitor: boolean) => void;
  /** Room at the edges of the canvas that is covered by controls, in pixels. The body is centered in the rest. */
  insets?: () => Insets;
  layers?: readonly Layer[];
}

/** Builds the body in the background, which takes a few seconds, and readies it for `viewer.show`. */
export async function mountTorso({ canvas, labels, onPick = () => {}, onTurn = () => {}, insets, layers }: TorsoOptions): Promise<Viewer> {
  const surfaces = await buildSurfaces().catch((cause) => { throw new Error('The model could not be built. Try to reload the page.', { cause }); });
  let viewer: Viewer;
  try {
    viewer = new Viewer(canvas, labels, surfaces, onPick, onTurn, layers, insets);
  } catch (cause) {
    throw new Error('This page needs WebGL, which your browser could not start.', { cause });
  }
  viewer.warmUp();
  return viewer;
}
