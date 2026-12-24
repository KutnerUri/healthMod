/** L cells as points of light in the gut wall, more of them low down, with a fine spray of hormone off the busy ones. */
import { AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Points, PointsMaterial } from 'three';
import { GUT_START, gutAt, scatter, scatterBall, type Layer } from '../../../torso';
import { alongOf, glowAt } from '../bits';
import { LENGTH, lCells, type Moment } from '../sim';

const SPRAY = 7;

function dot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.35, '#ffffffcc');
  glow.addColorStop(1, '#ffffff00');
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** Each point has its own color and clearness. Light is added for the spray and painted over for the cells. */
function points(count: number, size: number, texture: CanvasTexture, adds: boolean) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(3 * count), 3));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(4 * count), 4));
  const cloud = new Points(geometry, new PointsMaterial({ size, map: texture, vertexColors: true, transparent: true, depthWrite: false, depthTest: false, ...(adds && { blending: AdditiveBlending }) }));
  cloud.frustumCulled = false;
  cloud.renderOrder = 10;
  return cloud;
}

export function lCellLayer(moment: () => Moment, seconds: () => number, fade: () => number): Layer {
  // Places along the gut, kept or not by how many L cells live there.
  const cells = Array.from({ length: 850 }, (_, n) => ({ x: LENGTH * scatter(31, n), n }))
    .filter(({ x, n }) => scatter(32, n) < lCells(x))
    .map(({ x, n }) => {
      const [cx, cy, cz, r] = gutAt(Math.min(alongOf(x), GUT_START[4] - 1));
      const [a, b, c] = scatterBall(n + 900);
      const long = Math.hypot(a, b, c) || 1;
      const out = [a / long, b / long, c / long];
      return { x, n, out, at: [cx + out[0] * r, cy + out[1] * r, cz + out[2] * r] };
    });
  const texture = dot();
  // Where they are, waiting, and over that the ones at work.
  const resting = points(cells.length, 7, texture, false);
  const lit = points(cells.length, 17, texture, false);
  const spray = points(cells.length * SPRAY, 4.5, texture, true);
  const object = new Group().add(resting, lit, spray);
  return {
    id: 'lcells',
    object,
    moving: true,
    update(frame) {
      const shown = frame.shown * fade();
      object.visible = shown > 0.01;
      const now = moment(), t = seconds();
      const set = (cloud: Points, i: number, at: number[], [r, g, b]: number[], clear: number) => {
        cloud.geometry.attributes.position.setXYZ(i, at[0], at[1], at[2]);
        cloud.geometry.attributes.color.setXYZW(i, r, g, b, clear);
      };
      cells.forEach(({ x, n, out, at }, i) => {
        const busy = glowAt(now, x);
        set(resting, i, at, [0.62, 0.3, 0.01], shown * 0.85);
        set(lit, i, at, [1, 0.62, 0.02], shown * busy * (0.85 + 0.15 * Math.sin(3 * t + n)));
        for (let k = 0; k < SPRAY; k++) {
          const u = (0.55 * t + scatter(33, n * SPRAY + k)) % 1;
          const [a, b, c] = scatterBall(n * SPRAY + k);
          const far = 18 * u;
          set(spray, i * SPRAY + k, [at[0] + (out[0] + 0.7 * a) * far, at[1] + (out[1] + 0.7 * b) * far, at[2] + (out[2] + 0.7 * c) * far], [1, 0.9, 0.55], shown * busy ** 1.5 * (1 - u));
        }
      });
      for (const cloud of [resting, lit, spray]) {
        cloud.geometry.attributes.position.needsUpdate = true;
        cloud.geometry.attributes.color.needsUpdate = true;
      }
    },
  };
}
