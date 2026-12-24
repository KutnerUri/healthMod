import { buildSurface, type SurfaceId } from './surfaces';

// Typed by hand, because the project's types describe pages and not workers.
const post = postMessage as (message: unknown, transfer: Transferable[]) => void;

addEventListener('message', ({ data: id }: MessageEvent<SurfaceId>) => {
  const surface = buildSurface(id);
  post({ id, surface }, [surface.positions.buffer, surface.normals.buffer, surface.indices.buffer, ...(surface.ways ? [surface.ways.buffer] : [])]);
});
