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
  const inStomach = Math.round(110 * Math.min(1, moment.stomach / 500));
  for (let n = 0; n < inStomach; n++) {
    const u = 0.2 + 0.68 * scatter(5, n) + 0.09 * Math.sin(2.2 * drift + 6.3 * scatter(8, n));
    bits.push({ along: STOMACH + (DUO - STOMACH) * u, aside: reach(n + 20, 0.7), size: whole ? 4.2 : 2.4, color: whole && !(n % 3) ? color.husk : gold });
  }
  for (const p of moment.portions) {
    const energy = p.free + p.locked;
    const full = p.share * 9.6;
    // Intact cells show as husks that keep their size. What is taken up simply shrinks away.
    const inside = Math.min(1, p.locked / full), loose = Math.min(1, p.free / full);
    const count = Math.ceil(5 * Math.min(1, p.share));
    for (let i = 0; i < count; i++) {
      const n = p.id * 7 + i;
      // Each squeeze pushes it on a little, and it slides back.
      const along = alongOf(p.x) + 16 * (scatter(4, n) - 0.5) + 9 * Math.sin(4 * drift - alongOf(p.x) / 22 + scatter(8, n));
      if (energy > 0.02 * full && i < 3) bits.push({ along, aside: reach(n + 200, 0.55), size: 0.9 + 3 * Math.sqrt(i ? inside : loose), color: i ? color.husk : gold });
      else bits.push({ along, aside: reach(n + 500, 0.6), size: 1 + 1.1 * p.fibre, color: color.husk });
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
    if (p.x > LENGTH || p.free < 0.15) continue;
    const many = Math.min(4, Math.ceil(p.free));
    for (let i = 0; i < many; i++) {
      const n = p.id * 11 + i;
      const u = (drift / 3 + scatter(6, n)) % 1;
      dots.push({ at: beside(alongOf(p.x), n, 0.6 + 1.4 * u), size: 2.7 * Math.sin(Math.PI * u), color: u < 0.55 ? palette().whole : palette().blood });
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

/** The stomach as GLP-1 reaches it. */
const BRAKE = STOMACH + 0.75 * (DUO - STOMACH);

/**
 * GLP-1 as sparks that leave the lit cells and travel to the stomach. The straight way is for the eye:
 * really it goes by the blood and signals nerves.
 */
export function signalDots(moment: Moment, places: readonly number[], drift: number): Dot[] {
  const weights = places.map((x) => awake(moment, x) * lCells(x));
  const total = weights.reduce((all, w) => all + w, 0);
  if (total < 0.05) return [];
  const count = Math.min(70, Math.round(65 * moment.glp1));
  const [tx, ty, tz] = gutAt(BRAKE);
  return Array.from({ length: count }, (_, n) => {
    // Each spark starts where a lot is lit.
    let left = scatter(13, n) * total, from = 0;
    while (from < places.length - 1 && (left -= weights[from]) > 0) from++;
    const [x, y, z] = gutAt(alongOf(places[from]));
    const u = (drift / 3.5 + scatter(14, n)) % 1;
    const bend = Math.sin(Math.PI * u);
    const [a, b] = scatterBall(n + 50);
    return {
      at: [x + (tx - x) * u + 45 * a * bend, y + (ty - y) * u + 20 * b * bend, z + (tz - z) * u + 40 * bend],
      size: 3 * Math.min(1, 5 * bend), color: palette().spark,
    } satisfies Dot;
  });
}
