/** Both guts pulled straight, whole above milled, so that how far the food gets can be compared at a glance. */
import { scatter } from '../../torso';
import { awake } from './bits';
import type { Palette } from './colors';
import { momentAt } from './flow';
import { ENERGY, LENGTH, LOWER, MEALS, lCells, type MealId, type Moment } from './sim';

/** Food per meter of small intestine around `x`, so that single portions do not show. */
export function densityAt(moment: Moment, x: number) {
  let sum = 0;
  for (const p of moment.portions) {
    if (p.x > LENGTH) continue;
    const away = (p.x - x) / 0.3;
    if (away > -3 && away < 3) sum += (p.free + p.locked) * Math.exp(-away * away);
  }
  return sum / (0.3 * Math.sqrt(Math.PI));
}
/** What a strip shows as full width. */
const FULL = 110;

/** L cells in the wall of a strip: few on the left, crowded on the right. */
const CELLS = Array.from({ length: 130 }, (_, n) => ({ x: LENGTH * scatter(21, n) ** 0.55, top: n % 2 === 0 }));

/** Where the parts of a strip start and end, as shares of the width. */
const STOMACH = [0, 0.13], SMALL = [0.15, 0.85], COLON = [0.87, 1];

function strip(pen: CanvasRenderingContext2D, meal: MealId, moment: Moment, colors: Palette, width: number, top: number, isShown: boolean) {
  const mid = top + 27, half = 8;
  const at = (x: number) => width * (SMALL[0] + (SMALL[1] - SMALL[0]) * (x / LENGTH));
  const food = meal === 'whole' ? colors.whole : colors.milled;

  pen.fillStyle = colors.ink;
  pen.globalAlpha = isShown ? 1 : 0.6;
  pen.font = `${isShown ? 600 : 400} 11px system-ui, sans-serif`;
  pen.fillText(MEALS[meal].name, 0, top + 9);
  pen.globalAlpha = 1;

  // The tubes.
  pen.strokeStyle = colors.wall;
  pen.lineWidth = 1;
  for (const [from, to, tall] of [[STOMACH[0], STOMACH[1], 12], [SMALL[0], SMALL[1], half], [COLON[0], COLON[1], 11]] as const) {
    pen.beginPath();
    pen.roundRect(from * width + 0.5, mid - tall, (to - from) * width - 1, 2 * tall, tall === half ? 4 : 9);
    pen.stroke();
  }

  pen.fillStyle = food;
  // Stomach: a level of food.
  const level = 22 * Math.min(1, moment.stomach / ENERGY);
  pen.save();
  pen.beginPath();
  pen.roundRect(STOMACH[0] * width + 1.5, mid - 11, (STOMACH[1] - STOMACH[0]) * width - 3, 22, 8);
  pen.clip();
  pen.fillRect(0, mid + 11 - level, STOMACH[1] * width, level);
  pen.restore();
  // Small intestine: a river as wide as there is food.
  const wide = (x: number) => (half - 1.5) * Math.sqrt(Math.min(1, densityAt(moment, x) / FULL));
  const steps = Array.from({ length: 81 }, (_, i) => (i / 80) * LENGTH);
  pen.beginPath();
  steps.forEach((x) => pen.lineTo(at(x), mid - wide(x)));
  [...steps].reverse().forEach((x) => pen.lineTo(at(x), mid + wide(x)));
  pen.fill();
  // Whole cells are grainy.
  if (meal === 'whole') {
    pen.fillStyle = colors.husk;
    for (let i = 0; i < 260; i++) {
      const x = scatter(22, i) * LENGTH, w = wide(x);
      if (w > 1) pen.fillRect(at(x), mid + (2 * scatter(23, i) - 1) * (w - 1), 1.5, 1.5);
    }
  }
  // Large intestine: what is left.
  const left = moment.portions.filter((p) => p.x > LENGTH).reduce((all, p) => all + p.share * p.fibre, 0);
  pen.fillStyle = colors.husk;
  pen.beginPath();
  pen.ellipse((COLON[0] + 0.045) * width, mid, 0.04 * width * Math.min(1, left / 20), 8 * Math.min(1, left / 8), 0, 0, 2 * Math.PI);
  pen.fill();

  // L cells.
  for (const cell of CELLS) {
    const lit = awake(moment, cell.x) * (0.45 + 0.55 * lCells(cell.x));
    pen.fillStyle = lit > 0.06 ? colors.awake : colors.rest;
    pen.beginPath();
    pen.arc(at(cell.x), mid + (cell.top ? -half : half), 1.1 + 1.9 * lit, 0, 2 * Math.PI);
    pen.fill();
  }

  // Fullness, in its two parts: what the stomach still holds, and GLP-1.
  const stomach = moment.stomach / ENERGY, glp1 = 0.7 * moment.glp1;
  const long = (width - 70) * moment.fullness / (stomach + glp1 || 1);
  pen.fillStyle = colors.ink;
  pen.globalAlpha = 0.65;
  pen.font = '10px system-ui, sans-serif';
  pen.fillText('feeling full', 0, mid + 25);
  pen.globalAlpha = 0.12;
  pen.fillRect(68, mid + 19, width - 70, 6);
  pen.globalAlpha = 1;
  pen.fillStyle = food;
  pen.fillRect(68, mid + 19, long * stomach, 6);
  pen.fillStyle = colors.awake;
  pen.fillRect(68 + long * stomach, mid + 19, long * glp1, 6);
}

export function drawStrips(canvas: HTMLCanvasElement, runs: Record<MealId, readonly Moment[]>, minute: number, shown: MealId, colors: Palette) {
  const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio), canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  strip(pen, 'whole', momentAt(runs.whole, minute), colors, width, 0, shown === 'whole');
  strip(pen, 'milled', momentAt(runs.milled, minute), colors, width, 58, shown === 'milled');
  // Where the lower gut begins.
  const x = width * (SMALL[0] + (SMALL[1] - SMALL[0]) * (LOWER / LENGTH));
  pen.strokeStyle = colors.ink;
  pen.globalAlpha = 0.4;
  pen.setLineDash([2, 3]);
  pen.beginPath();
  pen.moveTo(x, 12);
  pen.lineTo(x, 98);
  pen.stroke();
  pen.setLineDash([]);
  pen.font = '10px system-ui, sans-serif';
  pen.fillStyle = colors.ink;
  pen.globalAlpha = 0.65;
  pen.fillText('lower gut →', x + 4, 9);
  pen.globalAlpha = 1;
}
