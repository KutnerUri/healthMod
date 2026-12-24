/** Turns a moment of the simulation into pieces of food along the drawn gut, and says where L cells are awake. */
import { GUT_START, scatter, scatterBall, type FoodBit, type Vec3 } from '../../torso';
import { palette } from './colors';
import { DUODENUM, LENGTH, LOWER, lCells, type MealId, type Moment } from './sim';

const [, STOMACH, DUO, SMALL, COLON, END] = GUT_START;

/** Drawn mm for each meter gone past the small intestine, so that nothing seems to brake where the two meet. */
export const COLON_PACE = 250;

/** The small intestine is drawn about ten times too short, so real meters are squeezed to fit. */
export function alongOf(x: number) {
  if (x <= DUODENUM) return DUO + (SMALL - DUO) * (x / DUODENUM);
  if (x <= LENGTH) return SMALL + (COLON - SMALL) * ((x - DUODENUM) / (LENGTH - DUODENUM));
  // What is in the colon creeps on, and in these hours does not get far.
  return COLON + Math.min(0.6 * (END - COLON), (x - LENGTH) * COLON_PACE);
}

const reach = (n: number, much: number): Vec3 => { const [x, y, z] = scatterBall(n); return [x * much, y * much, z * much]; };

/**
 * A slow random walk, from -1 to 1, its own for each `axis` and piece `n`. It has no beat and never jumps, a calm
 * likeness of Brownian motion. `t` counts about one change of course per unit.
 */
export function wander(axis: number, n: number, t: number) {
  const at = t + 97 * scatter(axis, n), i = Math.floor(at), u = at - i;
  const from = scatter(axis, n * 4096 + i), to = scatter(axis, n * 4096 + i + 1);
  return 2 * (from + (to - from) * u * u * (3 - 2 * u)) - 1;
}

/** `drift` is in seconds, for the little movements. */
export function foodBits(meal: MealId, moment: Moment, drift: number): FoodBit[] {
  const bits: FoodBit[] = [];
  const whole = meal === 'whole';
  const color = palette();
  const soft = whole ? color.starch : color.milled;
  const inStomach = 110 * Math.min(1, moment.stomach / 500);
  for (let n = 0; n < Math.ceil(inStomach); n++) {
    const u = 0.2 + 0.68 * scatter(5, n) + 0.04 * wander(8, n, 0.6 * drift);
    bits.push({ along: STOMACH + (DUO - STOMACH) * u, aside: reach(n + 20, 0.7), size: (whole ? 4.2 : 2.4) * Math.min(1, inStomach - n), color: whole && !(n % 3) ? color.husk : soft });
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
      const along = alongOf(p.x) + 16 * (scatter(4, n) - 0.5) + 5 * wander(8, n, 0.6 * drift);
      const fibre = 1 + 1.1 * p.fibre;
      if (i < 3) bits.push({ along, aside: reach(n + 200, 0.55), size: fade * (food * (0.9 + 3 * Math.sqrt(i ? inside : loose)) + (1 - food) * fibre), color: i || food < 0.5 ? color.husk : soft });
      else bits.push({ along, aside: reach(n + 500, 0.6), size: fade * fibre, color: color.husk });
    }
  }
  return bits;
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

/**
 * How brightly the wall shows its L cells at `x` meters, from 0 to 1: how awake they are, times how many there
 * are. So the few at the top glow faintly, and the many low down brightly.
 */
export const glowAt = (moment: Moment, x: number) => Math.min(1, 1.5 * awake(moment, x) * lCells(Math.min(x, LENGTH)) ** 0.9);

/** How far microbes have taken a piece's cell wall apart, from 0 to 1. Only those in the colon do. */
export const wallBroken = (p: { fibre: number }) => Math.min(1, Math.max(0, (1 - p.fibre) / 0.55));
