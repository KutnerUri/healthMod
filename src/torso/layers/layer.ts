import type { Object3D } from 'three';
import type { GutWaves } from '../anatomy/motion';
import type { PartId } from '../anatomy/parts';
import type { Look } from '../scene/transition';

/** What a layer may need to know each time it is drawn. */
export interface LayerFrame {
  /** Time in ms, as from `performance.now()`. */
  now: number;
  /** Seconds that the body has moved for. Stops with it, so use this for anything that moves by itself. */
  time: number;
  /** How full the lungs are, from 0 to 1. */
  breath: number;
  /** Where the gut is squeezed. */
  gut: GutWaves;
  /** How clearly the layer should show, from 0 to 1. It changes bit by bit when a step turns it on or off. */
  shown: number;
  /** Parts that are left out. What moves inside them should not show either. */
  hidden: ReadonlySet<PartId>;
  /** Whether the whole body or a cut one is being drawn. During a change of view both are, one after the other. */
  pass: 'whole' | 'cut';
  look: Look;
  /** How far the body lies over, in radians: a quarter turn is on its left side. Down is where that points. */
  roll: number;
}

/**
 * Something an experience adds to the body, such as a moving meal. Positions are in mm, like the
 * anatomy. It is on while its `id` is in the `layers` of the state on screen.
 */
export interface Layer {
  readonly id: string;
  readonly object: Object3D;
  /** Called right before each drawing. The viewer hides `object` by itself when the layer is off. */
  update(frame: LayerFrame): void;
  /** Whether it moves by itself, so that the viewer has to keep drawing while it is on. */
  readonly moving?: boolean;
}
