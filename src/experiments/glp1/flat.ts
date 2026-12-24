/**
 * The same two meals drawn flat: the digestive system in its own shape on top, and under it a close look at
 * the gut wall, whole beside milled. Food is plant cells, the wall is cells, and some of those are L cells.
 */
import { scatter } from '../../torso/layers/dots';
import { awake } from './bits';
import { palette, type Palette } from './colors';
import { momentAt } from './flow';
import { SECONDS, about, minuteAt, secondAt } from './pace';
import { ENERGY, LENGTH, MEALS, lCells, simulate, type MealId, type Moment } from './sim';
import { densityAt } from './strips';

type Point = readonly [number, number];
/** The drawing is laid out on a sheet of this size, and scaled to the screen. */
const W = 390, H = 640;

type Colors = Palette & { inside: string; cell: string; nucleus: string };

const runs: Record<MealId, readonly Moment[]> = { whole: simulate('whole'), milled: simulate('milled') };

/** A smooth line through points, which can be asked where it is at any share of its length. */
function curve(points: readonly Point[]) {
  const fine: Point[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let s = 0; s < 12; s++) {
      const t = s / 12;
      fine.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)) as unknown as Point);
    }
  }
  fine.push(points[points.length - 1]);
  const reached = fine.reduce<number[]>((all, p, i) => [...all, i ? all[i - 1] + Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]) : 0], []);
  const length = reached[reached.length - 1];
  return {
    points: fine,
    at(u: number): Point {
      const goal = Math.min(1, Math.max(0, u)) * length;
      const i = Math.max(1, reached.findIndex((r) => r >= goal));
      const f = (goal - reached[i - 1]) / (reached[i] - reached[i - 1] || 1);
      return [fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * f, fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * f];
    },
  };
}

// The shapes of the digestive system, seen from the front.
const FOOD_PIPE = curve([[196, 6], [198, 34], [212, 56]]);
const STOMACH = curve([[212, 56], [252, 62], [262, 92], [236, 118], [196, 124], [170, 114]]);
/** The small intestine: the duodenum's bend, then loops that wind downward. */
const SMALL = curve([
  [170, 114], [132, 112], [118, 138], [140, 160], [186, 158], [250, 150], [288, 166], [268, 188], [204, 184], [128, 188],
  [104, 208], [128, 228], [200, 220], [266, 214], [290, 238], [264, 258], [196, 250], [132, 256], [108, 278], [136, 298], [190, 288], [216, 300], [160, 316], [96, 312],
]);
const COLON = curve([[96, 312], [68, 318], [60, 270], [62, 180], [72, 134], [110, 92], [150, 142], [240, 128], [306, 118], [330, 150], [332, 260], [308, 326], [240, 336], [200, 344], [196, 374]]);

/** Where along the gut meter `x` of small intestine is. */
const onGut = (x: number): Point => (x <= LENGTH ? SMALL.at(x / LENGTH) : COLON.at((x - LENGTH) * 0.12));
/** The two places that the close look can be taken. */
const SPOTS = { upper: { x: 0.7, name: 'upper gut' }, lower: { x: 4.4, name: 'lower gut' } } as const;
type Spot = keyof typeof SPOTS;

function line(pen: CanvasRenderingContext2D, points: readonly Point[], width: number, color: string, cap: CanvasLineCap = 'round') {
  pen.beginPath();
  points.forEach(([x, y]) => pen.lineTo(x, y));
  pen.lineWidth = width;
  pen.strokeStyle = color;
  pen.lineCap = cap;
  pen.lineJoin = 'round';
  pen.stroke();
}

function box(pen: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke?: string, weight = 1.5) {
  pen.beginPath();
  pen.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) * 0.34);
  pen.fillStyle = fill;
  pen.fill();
  if (!stroke) return;
  pen.strokeStyle = stroke;
  pen.lineWidth = weight;
  pen.stroke();
}

/**
 * One piece of chickpea. A whole cell has a wall around its starch, which empties as the food gets out.
 * Milled, the wall is in pieces and the inside is loose.
 */
function plantCell(pen: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, inside: number, meal: MealId, colors: Colors) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  if (meal === 'whole') {
    box(pen, 0, 0, size, size * 0.86, colors.cell, colors.husk, size * 0.13);
    pen.fillStyle = colors.whole;
    for (let i = 0; i < 5; i++) {
      const [a, b] = [[-0.22, -0.18], [0.2, -0.16], [0, 0.04], [-0.2, 0.2], [0.22, 0.18]][i];
      pen.beginPath();
      pen.ellipse(a * size, b * size * 0.86, 0.14 * size * Math.sqrt(inside), 0.11 * size * Math.sqrt(inside), i, 0, 2 * Math.PI);
      pen.fill();
    }
  } else {
    // A broken corner of wall, and a few loose grains.
    pen.strokeStyle = colors.husk;
    pen.lineWidth = size * 0.11;
    pen.beginPath();
    pen.moveTo(-0.35 * size, 0.05 * size);
    pen.quadraticCurveTo(-0.34 * size, -0.32 * size, 0.02 * size, -0.3 * size);
    pen.stroke();
    pen.fillStyle = colors.milled;
    for (const [a, b] of [[0.18, -0.02], [-0.02, 0.22], [0.28, 0.24]]) {
      pen.beginPath();
      pen.arc(a * size, b * size, 0.11 * size * Math.sqrt(inside), 0, 2 * Math.PI);
      pen.fill();
    }
  }
  pen.restore();
}

/** The digestive system with the chosen meal in it. */
function map(pen: CanvasRenderingContext2D, meal: MealId, moment: Moment, spot: Spot, colors: Colors, drift: number) {
  line(pen, FOOD_PIPE.points, 14, colors.wall);
  line(pen, COLON.points, 30, colors.wall);
  line(pen, COLON.points, 24, colors.inside);
  line(pen, SMALL.points, 22, colors.wall);
  line(pen, SMALL.points, 17, colors.inside);
  line(pen, STOMACH.points, 54, colors.wall);
  line(pen, STOMACH.points, 47, colors.inside);

  // Where L cells are awake, the wall itself turns teal.
  for (let i = 0; i < 60; i++) {
    const x = (i / 60) * LENGTH, lit = awake(moment, x) * (0.45 + 0.55 * lCells(x));
    if (lit < 0.05) continue;
    pen.globalAlpha = Math.min(1, lit * 1.2) * (0.85 + 0.15 * Math.sin(3 * drift - i * 0.5));
    const stretch = [0, 1, 2, 3, 4].map((k) => onGut(x + (k / 4) * (LENGTH / 60 + 0.01)));
    line(pen, stretch, 23, colors.awake, 'butt');
    line(pen, stretch, 14, colors.inside, 'butt');
    pen.globalAlpha = 1;
  }

  // Food in the stomach, then on its way.
  const inStomach = Math.ceil(26 * Math.min(1, moment.stomach / ENERGY));
  for (let n = 0; n < inStomach; n++) {
    const [x, y] = STOMACH.at(0.18 + 0.7 * scatter(5, n));
    const sway = Math.sin(1.7 * drift + 6 * scatter(8, n));
    plantCell(pen, x + 26 * (scatter(6, n) - 0.5) + 2 * sway, y + 26 * (scatter(7, n) - 0.5) + 2 * sway, 11, 6 * scatter(9, n) + 0.2 * sway, 1, meal, colors);
  }
  for (const p of moment.portions) {
    const energy = p.free + p.locked, full = p.share * 9.6 || 1;
    const [x, y] = onGut(p.x + 0.04 * Math.sin(4 * drift + p.id));
    const inside = meal === 'whole' ? Math.min(1, p.locked / (0.8 * full)) : Math.min(1, energy / full);
    // An emptied husk stays. Milled food that is taken up is gone, apart from a little fibre.
    const size = (meal === 'whole' ? 10 : 6 + 5 * inside) * Math.min(1, p.share);
    plantCell(pen, x + 5 * (scatter(3, p.id) - 0.5), y + 5 * (scatter(4, p.id) - 0.5), size, p.id + drift * 0.6, inside, meal, colors);
  }

  // The place of the close look.
  const [sx, sy] = onGut(SPOTS[spot].x);
  pen.beginPath();
  pen.arc(sx, sy, 19, 0, 2 * Math.PI);
  pen.strokeStyle = colors.ink;
  pen.lineWidth = 2;
  pen.stroke();
}

/** How much of the food near `x` is still locked in cells. */
function lockedAt(moment: Moment, x: number) {
  let locked = 0, all = 0;
  for (const p of moment.portions) {
    const near = Math.exp(-(((p.x - x) / 0.4) ** 2));
    locked += p.locked * near;
    all += (p.free + p.locked) * near;
  }
  return all ? locked / all : 0;
}

/** A close look at the wall: food passing above, a row of cells below, and some of them are L cells. */
function closeUp(pen: CanvasRenderingContext2D, meal: MealId, moment: Moment, spot: Spot, colors: Colors, drift: number, left: number) {
  const width = 189, top = 418, height = 214, { x } = SPOTS[spot];
  pen.save();
  pen.beginPath();
  pen.roundRect(left, top, width, height, 18);
  pen.fillStyle = colors.inside;
  pen.fill();
  pen.clip();

  const amount = Math.min(1, densityAt(moment, x) / 75);
  const lit = awake(moment, x) * (0.5 + 0.5 * lCells(x));
  const inside = meal === 'whole' ? Math.min(1, 1.25 * lockedAt(moment, x)) : 1;
  for (let n = 0; n < 16; n++) {
    const much = Math.min(1, amount * 16 - n);
    if (much <= 0) break;
    const travel = (drift * (14 + 8 * scatter(14, n)) + 400 * scatter(15, n)) % (width + 50);
    const y = top + 42 + 76 * scatter(16, n) + 3 * Math.sin(2 * drift + n);
    plantCell(pen, left - 25 + travel, y, 30 * Math.sqrt(much), scatter(17, n) * 6 + drift * 0.3, inside, meal, colors);
  }

  // The wall: five cells. Low in the gut more of them are L cells.
  const isL = spot === 'lower' ? [false, true, false, true, false] : [false, false, true, false, false];
  isL.forEach((special, i) => {
    const cx = left + 19 + i * 37.75, wake = special ? lit : 0;
    const beat = 0.5 + 0.5 * Math.sin(4 * drift + i * 2);
    const grow = 1 + 0.12 * wake * beat;
    const cy = top + 165;
    // Its signal goes out below, to nerves and blood, as waves of its own shape.
    if (wake > 0.08) for (let k = 0; k < 3; k++) {
      const u = (drift / 1.8 + k / 3 + i * 0.17) % 1;
      pen.globalAlpha = wake * (1 - u);
      pen.beginPath();
      pen.roundRect(cx - 17 - 14 * u, cy - 26 + 8 * u, 34 + 28 * u, 52 + 40 * u, 14 + 8 * u);
      pen.strokeStyle = colors.awake;
      pen.lineWidth = 2.5;
      pen.stroke();
      pen.globalAlpha = 1;
    }
    box(pen, cx, cy, 34 * grow, 52 * grow, colors.wall, colors.inside, 2);
    if (special) {
      box(pen, cx, cy, 34 * grow, 52 * grow, colors.rest, undefined);
      pen.globalAlpha = Math.min(1, wake * 1.4);
      box(pen, cx, cy, 34 * grow, 52 * grow, colors.awake, colors.spark, 2.5);
      pen.globalAlpha = 1;
    }
    // The nucleus.
    box(pen, cx, cy + 8, 13, 15, special ? colors.inside : colors.nucleus);
    // The fringe that faces the food.
    pen.strokeStyle = special && wake > 0.3 ? colors.awake : colors.wall;
    pen.lineWidth = 3;
    for (let f = -2; f <= 2; f++) {
      pen.beginPath();
      pen.moveTo(cx + f * 6, cy - 26 * grow);
      pen.lineTo(cx + f * 6 + 1.5 * Math.sin(3 * drift + f + i), cy - 34 * grow);
      pen.stroke();
    }
  });
  pen.restore();

  pen.fillStyle = colors.ink;
  pen.font = '600 14px system-ui, sans-serif';
  pen.textAlign = 'left';
  pen.fillText(MEALS[meal].name.split(' ')[0], left + 12, top + 22);
  pen.font = '12px system-ui, sans-serif';
  pen.textAlign = 'right';
  pen.fillStyle = lit > 0.15 ? colors.awake : colors.ink;
  pen.fillText(lit > 0.5 ? 'L cells busy' : lit > 0.15 ? 'L cells waking' : 'L cells resting', left + width - 12, top + 22);
  pen.textAlign = 'left';
}

export function start() {
  const canvas = document.getElementById('flat') as HTMLCanvasElement;
  const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
  const time = document.getElementById('time') as HTMLInputElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const theme = palette();
  const colors = { ...theme, inside: matchMedia('(prefers-color-scheme: dark)').matches ? '#2a1f1a' : '#f6e8df', cell: matchMedia('(prefers-color-scheme: dark)').matches ? '#6d5a34' : '#ecd9a4', nucleus: matchMedia('(prefers-color-scheme: dark)').matches ? '#7d4f43' : '#96604f' };
  let meal: MealId = 'whole', spot: Spot = 'lower', minute = 0, playing = !calm.matches, last = performance.now(), drift = 0;
  time.max = String(SECONDS);

  function draw() {
    const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio), canvas.height = Math.round(height * ratio);
    const pen = canvas.getContext('2d')!;
    const scale = Math.min(width / W, height / H);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.translate((width - W * scale) / 2, (height - H * scale) / 2);
    pen.scale(scale, scale);
    map(pen, meal, momentAt(runs[meal], minute), spot, colors, drift);
    pen.fillStyle = colors.ink;
    pen.font = '600 14px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.fillText(`A close look at the wall of the ${SPOTS[spot].name}`, W / 2, 406);
    pen.textAlign = 'left';
    closeUp(pen, 'whole', momentAt(runs.whole, minute), spot, colors, drift, 3);
    closeUp(pen, 'milled', momentAt(runs.milled, minute), spot, colors, drift, 198);
    document.getElementById('when')!.textContent = about(minute);
    time.value = String(secondAt(minute));
    button('play').textContent = playing ? 'Pause' : 'Play';
    for (const [name, chosen] of [['meal', meal], ['spot', spot]]) {
      for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${name}]`)) b.setAttribute('aria-pressed', String(b.dataset[name] === chosen));
    }
  }

  function tick(now: number) {
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!calm.matches) drift += seconds;
    if (playing) {
      minute = minuteAt(secondAt(minute) + seconds);
      if (secondAt(minute) >= SECONDS) playing = false;
    }
    draw();
    requestAnimationFrame(tick);
  }

  button('play').addEventListener('click', () => {
    if (!playing && secondAt(minute) >= SECONDS) minute = 0;
    playing = !playing;
  });
  time.addEventListener('input', () => { minute = minuteAt(Number(time.value)); });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-meal]')) b.addEventListener('click', () => { meal = b.dataset.meal as MealId; });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-spot]')) b.addEventListener('click', () => { spot = b.dataset.spot as Spot; });
  requestAnimationFrame(tick);
}
