/** Turns a moment of the simulation into dots along the drawn gut. */
import { GUT_START, gutAt, scatter, scatterBall, type Dot, type FoodBit, type Vec3 } from '../../torso';
import { palette } from './colors';
import { DUODENUM, LENGTH, LOWER, lCells, type MealId, type Moment } from './sim';

const [, STOMACH, DUO, SMALL, COLON, END] = GUT_START;

/** The small intestine is drawn about ten times too short, so real meters are squeezed to fit. */
export function alongOf(x: number) {
  if (x <= DUODENUM) return DUO + (SMALL - DUO) * (x / DUODENUM);
  if (x <= LENGTH) return SMALL + (COLON - SMALL) * ((x - DUODENUM) / (LENGTH - DUODENUM));
  // What is in the colon creeps on, and in these hours does not get far.
  return COLON + Math.min(0.5 * (END - COLON), (x - LENGTH) * 90);
}

const reach = (n: number, much: number): Vec3 => { const [x, y, z] = scatterBall(n); return [x * much, y * much, z * much]; };

/** `drift` is in seconds, for the little movements. */
export function foodBits(meal: MealId, moment: Moment, drift: number): FoodBit[] {
  const bits: FoodBit[] = [];
  const whole = meal === 'whole';
  const color = palette();
  const gold = whole ? color.whole : color.milled;
  const inStomach = 110 * Math.min(1, moment.stomach / 500);
  for (let n = 0; n < Math.ceil(inStomach); n++) {
    const u = 0.2 + 0.68 * scatter(5, n) + 0.09 * Math.sin(2.2 * drift + 6.3 * scatter(8, n));
    bits.push({ along: STOMACH + (DUO - STOMACH) * u, aside: reach(n + 20, 0.7), size: (whole ? 4.2 : 2.4) * Math.min(1, inStomach - n), color: whole && !(n % 3) ? color.husk : gold });
  }
  for (const p of moment.portions) {
    const energy = p.free + p.locked;
    const full = p.share * 9.6;
    // Intact cells show as husks that keep their size. What is taken up simply shrinks away.
    const inside = Math.min(1, p.locked / full), loose = Math.min(1, p.free / full);
    const count = 5 * Math.min(1, p.share);
    // What is left of it turns from food into fibre bit by bit.
    const food = Math.min(1, energy / (0.06 * full || 1));
    for (let i = 0; i < Math.ceil(count); i++) {
      const fade = Math.min(1, count - i);
      const n = p.id * 7 + i;
      // Each squeeze pushes it on a little, and it slides back.
      const along = alongOf(p.x) + 16 * (scatter(4, n) - 0.5) + 9 * Math.sin(4 * drift - alongOf(p.x) / 22 + scatter(8, n));
      const fibre = 1 + 1.1 * p.fibre;
      if (i < 3) bits.push({ along, aside: reach(n + 200, 0.55), size: fade * (food * (0.9 + 3 * Math.sqrt(i ? inside : loose)) + (1 - food) * fibre), color: i || food < 0.5 ? color.husk : gold });
      else bits.push({ along, aside: reach(n + 500, 0.6), size: fade * fibre, color: color.husk });
    }
  }
  return bits;
}

/** A point just outside the wall of the gut. */
function beside(along: number, n: number, out: number): Vec3 {
  const [x, y, z, r] = gutAt(along);
  const [a, b, c] = scatterBall(n);
  const to = (r * out) / Math.max(0.2, Math.hypot(a, b, c));
  return [x + a * to, y + b * to, z + c * to];
}

/** What leaves the gut for the blood: yellow dots drifting out of the wall where portions are being taken up. */
export function nutrientDots(moment: Moment, drift: number): Dot[] {
  const dots: Dot[] = [];
  for (const p of moment.portions) {
    if (p.x > LENGTH) continue;
    for (let i = 0; i < 4; i++) {
      const much = Math.min(1, Math.max(0, p.free - i));
      if (!much) continue;
      const n = p.id * 11 + i;
      const u = (drift / 3 + scatter(6, n)) % 1;
      dots.push({ at: beside(alongOf(p.x), n, 0.6 + 1.4 * u), size: 2.7 * much * Math.sin(Math.PI * u), color: u < 0.55 ? palette().whole : palette().blood });
    }
  }
  return dots;
}

/** How awake the L cells are at `x` meters, from 0 to 1: how much food is around them. */
export function awake(moment: Moment, x: number) {
  let near = 0;
  for (const p of moment.portions) {
    const away = (p.x - x) / 0.35;
    near += (p.free + 0.15 * p.locked) * Math.exp(-away * away);
  }
  return Math.min(1, near / (x < LOWER ? 6 : 3));
}

/** Which place each spark starts from: more of them where there are more L cells. */
const SOURCES = Array.from({ length: 160 }, (_, n) => Math.floor(109 * scatter(13, n) ** 0.6));

/** The stomach as GLP-1 reaches it. */
const BRAKE = STOMACH + 0.75 * (DUO - STOMACH);

/**
 * GLP-1 as sparks that leave the lit cells and travel to the stomach. The straight way is for the eye:
 * really it goes by the blood and signals nerves.
 */
export function signalDots(moment: Moment, places: readonly number[], drift: number): Dot[] {
  const [tx, ty, tz] = gutAt(BRAKE);
  const lit = places.map((x) => awake(moment, x));
  const dots: Dot[] = [];
  SOURCES.forEach((from, n) => {
    // Every spark keeps its own starting place, so none switches paths on the way.
    const much = Math.min(1, 1.6 * lit[from] * moment.glp1 * 2);
    if (much < 0.05) return;
    const [x, y, z] = gutAt(alongOf(places[from]));
    const u = (drift / 3.5 + scatter(14, n)) % 1;
    const bend = Math.sin(Math.PI * u);
    const [a, b] = scatterBall(n + 50);
    dots.push({
      at: [x + (tx - x) * u + 45 * a * bend, y + (ty - y) * u + 20 * b * bend, z + (tz - z) * u + 40 * bend],
      size: 3 * much * Math.min(1, 5 * bend), color: palette().spark,
    });
  });
  return dots;
}
