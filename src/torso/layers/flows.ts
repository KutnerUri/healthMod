import { pathThrough, type Path } from '../anatomy/gut';
import { curve, lerp, smoothstep, type Vec3, type Vec4 } from '../anatomy/shape';
import { AORTA_PATH, BRANCH_PATHS, CAVA_PATHS, KIDNEY_ARTERIES, KIDNEY_VEINS, LEFT_URETER, RIGHT_URETER, WINDPIPE_PATH } from '../anatomy/torso';
import { beatAt } from '../anatomy/motion';
import { Dots, scatter, scatterBall, type Dot } from './dots';

const smooth = (points: readonly Vec4[]) => pathThrough(curve(points, 8));
const inside = (path: Path, t: number, n: number, much = 0.55): Vec3 => {
  const [x, y, z, r] = path.at(t);
  const [a, b, c] = scatterBall(n);
  return [x + a * r * much, y + b * r * much, z + c * r * much];
};
/** Small at both ends of its way, so nothing pops up or vanishes. */
const fade = (t: number) => smoothstep(0, 0.06, t) * (1 - smoothstep(0.94, 1, t));
const part = (n: number) => n - Math.floor(n);
/** Dots spread evenly along a path, `speed` mm a second. */
const along = (path: Path, time: number, speed: number, apart: number, size: number, color: string, seed: number): Dot[] =>
  Array.from({ length: Math.ceil(path.length / apart) }, (_, n) => {
    const t = part((time * speed) / path.length + (n + 0.3 * scatter(seed, n)) / Math.ceil(path.length / apart));
    return { at: inside(path, t, n + 100 * seed), size: size * fade(t), color };
  });

const RED = '#ff5a4d', BLUE = '#5f9bff', YELLOW = '#ffd84a', AIR = '#7fe3ff';

const breathPaths = BRANCH_PATHS.map((branch) => smooth([...WINDPIPE_PATH.slice(0, 3), ...branch]));
/** How far air spreads into a lung, past the end of the pipe that is drawn. */
const SPREAD = 95;
/** Air that goes in and out with each breath. Turn it on with the motion `breathing`. */
export const airLayer = () => new Dots('air', ({ breath }) => breathPaths.flatMap((path, side) => {
  const far = path.length + SPREAD;
  return Array.from({ length: 110 }, (_, n): Dot => {
    // Each bit keeps its place in the line, and the whole line moves in and out.
    const reached = lerp(-0.72, 1, n / 110) * far + breath * 0.7 * far;
    if (reached < 0 || reached > far) return { at: [0, 0, 0], size: 0, color: AIR };
    const size = 2.2 * smoothstep(0, 20, reached) * (1 - smoothstep(far - 40, far, reached));
    if (reached < path.length) return { at: inside(path, reached / path.length, n, 0.5), size, color: AIR };
    const [x, y, z] = path.at(1), [a, b, c] = scatterBall(n + 300);
    const out = smoothstep(0, SPREAD, reached - path.length);
    return { at: [x + (side ? 1 : -1) * out * (18 + 26 * a), y + out * (75 * b - 20), z + out * 42 * c], size, color: AIR };
  });
}));

const aorta = smooth(AORTA_PATH), veins = CAVA_PATHS.map(smooth);
/** Blood out through the aorta, a push with every beat, and back through the vena cava. */
export const bloodLayer = () => new Dots('blood', ({ time }) => {
  const beats = time - beatAt(time) * 1.05 + 1.05 * smoothstep(0.3, 0.75, beatAt(time));
  return [...along(aorta, beats, 105, 7, 2.9, RED, 1), ...veins.flatMap((path, i) => along(path, time, 70, 8, 2.9, BLUE, 2 + i))];
});

const kidneyWays = [...KIDNEY_ARTERIES, ...KIDNEY_VEINS].map(smooth), ureters = [LEFT_URETER, RIGHT_URETER].map(smooth);
const toKidneys = smooth(AORTA_PATH.filter(([, y]) => y < 235 && y > 25));
/** Blood to the kidneys and back, and urine down to the bladder. */
export const urineLayer = () => new Dots('urine', ({ time }) => [
  ...along(toKidneys, time, 60, 9, 2.7, RED, 1),
  ...kidneyWays.flatMap((path, i) => along(path, time, 30, 5, 1.7, i < 2 ? RED : BLUE, 3 + i)),
  ...along(veins[0], time, 50, 10, 2.7, BLUE, 8),
  ...ureters.flatMap((path, i) => along(path, time, 22, 15, 2.6, YELLOW, 9 + i)),
]);
