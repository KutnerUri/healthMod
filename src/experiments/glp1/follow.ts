/** One cell of each meal, followed on its way down and shown large. */
import { scatter } from '../../torso';
import { wander } from './bits';
import type { Palette } from './colors';
import { LENGTH, type MealId, type Moment } from './sim';

/** The portion whose cell is followed. It leaves the stomach about half an hour after the meal. */
export const FOLLOWED = 10;

export type Place = 'stomach' | 'small intestine' | 'large intestine';
export interface Cell {
  place: Place;
  /** How much of its starch is still with it, and how far microbes have taken its wall apart. Both 0 to 1. */
  starch: number;
  broken: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function followed(meal: MealId, moment: Moment): Cell {
  const p = moment.portions.find((q) => q.id === FOLLOWED);
  if (!p || !p.share) return { place: 'stomach', starch: 1, broken: 0 };
  const full = p.share * 9.6;
  return {
    place: p.x > LENGTH ? 'large intestine' : 'small intestine',
    // In a whole cell it is what the wall still holds. From a broken one, whatever has not been taken up.
    starch: clamp(meal === 'whole' ? p.locked / (0.8 * full) : (p.free + p.locked) / full),
    broken: clamp((1 - p.fibre) / 0.55),
  };
}

/** A point of the wall, `u` of the way around a rounded square. */
function around(u: number, r: number): [number, number] {
  const a = 2 * Math.PI * u, c = Math.cos(a), s = Math.sin(a);
  return [r * Math.sign(c) * Math.abs(c) ** 0.55, r * 0.9 * Math.sign(s) * Math.abs(s) ** 0.55];
}

const GRAINS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((n) => {
  // Spread evenly, from the middle out.
  const far = 0.7 * Math.sqrt((n + 0.5) / 18), turn = 2.4 * n;
  return [far * Math.cos(turn), far * Math.sin(turn)] as const;
});

/** The cell large, `r` from its middle to its wall. */
export function drawCell(pen: CanvasRenderingContext2D, x: number, y: number, r: number, meal: MealId, cell: Cell, colors: Palette, drift: number) {
  const whole = meal === 'whole';
  const { starch, broken } = cell;
  pen.save();
  pen.translate(x, y);
  const alpha = pen.globalAlpha;

  if (whole && !broken) {
    pen.beginPath();
    for (let i = 0; i <= 60; i++) pen.lineTo(...around(i / 60, r));
    pen.fillStyle = colors.cell;
    pen.globalAlpha = alpha * 0.6;
    pen.fill();
    pen.globalAlpha = alpha;
  }

  // The wall, in six stretches. A mill leaves them torn apart, and microbes pull them further apart still.
  pen.strokeStyle = colors.husk;
  pen.lineCap = 'round';
  pen.lineWidth = r * 0.13;
  for (let k = 0; k < 6; k++) {
    if (!whole && k === 1) continue;
    const apart = (whole ? 0 : 0.04 + 0.16 * scatter(17, k)) + 0.2 * broken;
    const [mx, my] = around((k + 0.5) / 6, r);
    // Closed stretches meet end to end. Broken ones fall short of each other.
    const short = whole ? 0.12 * clamp(broken * 4) + 0.3 * broken : 0.08 + 0.3 * scatter(18, k);
    pen.save();
    pen.globalAlpha = alpha * (1 - 0.6 * broken);
    pen.translate(mx * apart, my * apart);
    pen.translate(mx, my);
    pen.rotate((scatter(14, k) - 0.5) * ((whole ? 0 : 2) + 1.2 * broken) * Math.min(1, apart * 3));
    pen.translate(-mx, -my);
    pen.beginPath();
    for (let i = 0; i <= 12; i++) pen.lineTo(...around((k + short / 2 + (i / 12) * (1 - short)) / 6, r));
    pen.stroke();
    pen.restore();
  }

  // Its grains go one by one.
  pen.fillStyle = whole ? colors.starch : colors.milled;
  const left = starch * GRAINS.length;
  GRAINS.forEach(([gx, gy], n) => {
    const here = clamp(left - n);
    if (!here) return;
    // Out of a broken cell they spill.
    const spread = whole ? 1 : 1.75;
    pen.beginPath();
    pen.arc((gx * spread + 0.035 * wander(15, n, 0.7 * drift)) * r, (gy * spread + 0.035 * wander(16, n, 0.7 * drift)) * r, r * 0.11 * Math.sqrt(here), 0, 2 * Math.PI);
    pen.fill();
  });
  pen.restore();
}
