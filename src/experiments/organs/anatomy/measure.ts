import { distanceTo, partOf, type PartId } from './parts';
import { VERTEBRAE, body } from './torso';

/** Name of the vertebra nearest to a height. */
export function levelAt(y: number) {
  const [, lowest, , half] = VERTEBRAE[VERTEBRAE.length - 1];
  if (y < lowest - half - 6) return 'pelvis';
  if (y > VERTEBRAE[0][1] + 14) return 'neck';
  return VERTEBRAE.reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a))[0];
}

export interface Span { from: number; to: number }
/** Stretch of a straight line from back to front that lies inside, in mm. */
function throughAt(inside: (z: number) => boolean, min: number, max: number): Span | undefined {
  let from: number | undefined, to = 0;
  for (let z = min; z <= max; z += 0.5) if (inside(z)) { from ??= z; to = z; }
  return from === undefined ? undefined : { from, to };
}

export interface Depth {
  x: number; y: number;
  /** Where the skin and the part start and end on a straight line from back to front. */
  skin: Span; part: Span;
  /** From the skin of the back to the part, and from the part to the skin of the front, in mm. */
  behind: number; inFront: number;
}
/** How deep a part is at one spot. */
export function depthAt(id: PartId, x: number, y: number): Depth | undefined {
  const { box } = partOf(id).shape;
  const part = throughAt((z) => distanceTo(id, x, y, z) < 0, box.min[2] - 1, box.max[2] + 1);
  const skin = part && throughAt((z) => body.at(x, y, z) < 0, -130, 145);
  return part && skin && { x, y, part, skin, behind: part.from - skin.from, inFront: skin.to - part.to };
}

const middles = new Map<string, { x: number; y: number } | undefined>();
/** The middle of a part, or of its slice at one height, looking from the front. */
export function middleOf(id: PartId, atY?: number) {
  const key = `${id} ${atY === undefined ? '' : Math.round(atY)}`;
  if (middles.has(key)) return middles.get(key);
  const { min, max } = partOf(id).shape.box;
  const step = Math.max(2, (max[0] - min[0]) / 40);
  let sx = 0, sy = 0, n = 0;
  const levels: number[] = [];
  if (atY !== undefined) levels.push(atY);
  else for (let y = min[1]; y <= max[1]; y += (max[1] - min[1]) / 16) levels.push(y);
  for (const y of levels)
    for (let x = min[0]; x <= max[0]; x += step)
      for (let z = min[2]; z <= max[2]; z += 5) if (distanceTo(id, x, y, z) < 0) { sx += x; sy += y; n++; }
  const middle = n ? { x: sx / n, y: sy / n } : undefined;
  middles.set(key, middle);
  return middle;
}

/** Highest and lowest point, on a 2 mm grid. */
export function heightsOf(id: PartId): Span {
  const { min, max } = partOf(id).shape.box;
  const has = (y: number) => {
    for (let x = min[0]; x <= max[0]; x += 2.5) for (let z = min[2]; z <= max[2]; z += 2.5) if (distanceTo(id, x, y, z) < 0) return true;
    return false;
  };
  let from = min[1], to = max[1];
  while (from < to && !has(from)) from += 1;
  while (to > from && !has(to)) to -= 1;
  return { from, to };
}
