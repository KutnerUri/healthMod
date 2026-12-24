import { BufferAttribute, BufferGeometry } from 'three';
import type { Surface } from './surface-nets';

export const toGeometry = ({ positions, normals, indices, ways }: Surface) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  if (ways) geometry.setAttribute('way', new BufferAttribute(ways, 4));
  return geometry;
};
