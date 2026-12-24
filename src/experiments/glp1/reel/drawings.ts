/** The flat pictures of the reel: the injection pen and the two molecules. Drawn on a sheet 540 wide and 960 high. */
import { scatter } from '../../../torso';
import { wander } from '../bits';

type Pen = CanvasRenderingContext2D;
export const clamp = (u: number) => Math.min(1, Math.max(0, u));
export const ease = (u: number) => clamp(u) * clamp(u) * (3 - 2 * clamp(u));

export function backdrop(pen: Pen, t: number) {
  const sky = pen.createLinearGradient(0, 0, 0, 960);
  sky.addColorStop(0, '#1d2433');
  sky.addColorStop(1, '#141019');
  pen.fillStyle = sky;
  pen.fillRect(0, 0, 540, 960);
  pen.fillStyle = '#ffffff';
  for (let n = 0; n < 40; n++) {
    pen.globalAlpha = 0.05 + 0.08 * scatter(41, n);
    pen.beginPath();
    pen.arc(540 * scatter(42, n) + 8 * wander(43, n, 0.3 * t), 960 * scatter(44, n) + 8 * wander(45, n, 0.3 * t), 1 + 2.5 * scatter(46, n), 0, 2 * Math.PI);
    pen.fill();
  }
  pen.globalAlpha = 1;
}

function box(pen: Pen, x: number, y: number, w: number, h: number, r: number, fill: string) {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fillStyle = fill;
  pen.fill();
}

/** An injection pen standing point down, its middle at 0, 0 and 440 high. */
export function injectionPen(pen: Pen, t: number) {
  // Button, body with its dose window, collar and needle.
  box(pen, -26, -220, 52, 40, 10, '#5b6b86');
  box(pen, -46, -186, 92, 250, 26, '#3f78b8');
  box(pen, -46, -186, 34, 250, 17, '#5b93cf');
  box(pen, -30, -130, 60, 62, 12, '#0f1c2c');
  box(pen, -22, -118, 44, 38, 7, '#eaf4ff');
  pen.fillStyle = '#1b2c44';
  pen.font = '700 26px system-ui, sans-serif';
  pen.textAlign = 'center';
  pen.fillText('1', 0, -90);
  box(pen, -36, 60, 72, 72, 12, '#dfe6ef');
  box(pen, -36, 60, 26, 72, 12, '#f6f9fc');
  for (let i = 0; i < 4; i++) box(pen, -18, 68 + 15 * i, 36, 5, 2, '#9bc7e8');
  box(pen, -18, 130, 36, 24, 5, '#8994a8');
  pen.strokeStyle = '#dfe6ef';
  pen.lineWidth = 4;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(0, 154);
  pen.lineTo(0, 232);
  pen.stroke();
  // A drop gathers at the tip and falls.
  const u = (0.5 * t) % 1;
  pen.fillStyle = '#8fd0ff';
  pen.globalAlpha *= 1 - clamp((u - 0.8) / 0.2);
  pen.beginPath();
  pen.arc(0, 238 + 60 * clamp((u - 0.55) / 0.45) ** 2, 8 * ease(u / 0.55), 0, 2 * Math.PI);
  pen.fill();
}

function leaf(pen: Pen, sway: number) {
  pen.save();
  pen.rotate(0.6 + sway);
  pen.beginPath();
  pen.moveTo(0, -92);
  pen.bezierCurveTo(74, -52, 66, 40, 0, 80);
  pen.bezierCurveTo(-66, 40, -74, -52, 0, -92);
  pen.fillStyle = '#79a94c';
  pen.fill();
  pen.strokeStyle = '#d5ecae';
  pen.lineWidth = 5;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(0, 108);
  pen.lineTo(0, -62);
  for (const y of [-30, 4, 38]) { pen.moveTo(0, y + 14); pen.lineTo(30, y - 12); pen.moveTo(0, y + 14); pen.lineTo(-30, y - 12); }
  pen.stroke();
  pen.restore();
}

/** GLP-1 is 31 amino acids, numbered 7 to 37. Semaglutide changes those at 8 and 34 and hangs a fatty chain at 26. */
const FIRST = 7, LENGTH = 31, SWAPPED = [8, 34], CHAIN = 26;

/** A shade of an `#rrggbb` color, darker toward 0. */
const shade = (hex: string, by: number) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * by)).join(' ')})`;

/**
 * A molecule as a chain of beads wound into a coil, which is the shape it takes where it acts. Each bead is one
 * building block. `grown` is how much of it has appeared, and `changed` how far the drug's changes show.
 */
function molecule(pen: Pen, drug: boolean, grown: number, changed: number, t: number) {
  const beads = Array.from({ length: Math.ceil(grown * LENGTH) }, (_, i) => {
    // 3.6 beads to a turn, and it sways a little around its own axis.
    const turn = (2 * Math.PI * i) / 3.6 + 0.25 * Math.sin(0.7 * t);
    return { i, x: 46 * Math.cos(turn), y: 12.5 * i + 13 * Math.sin(turn), near: Math.sin(turn) };
  });
  pen.lineCap = 'round';
  // From the back of the coil to the front, so that it reads as round.
  const order = beads.slice().sort((a, b) => a.near - b.near);
  for (const bead of order) {
    const light = 0.72 + 0.28 * (bead.near + 1) / 2;
    const next = beads[bead.i + 1];
    if (next) {
      pen.strokeStyle = shade('#5d93a3', light);
      pen.lineWidth = 9;
      pen.beginPath();
      pen.moveTo(bead.x, bead.y);
      pen.lineTo(next.x, next.y);
      pen.stroke();
    }
    const swapped = drug && SWAPPED.includes(bead.i + FIRST) && changed > 0.3;
    pen.beginPath();
    pen.arc(bead.x, bead.y, 10 + 2 * bead.near + (swapped ? 4 * changed : 0), 0, 2 * Math.PI);
    pen.fillStyle = shade(swapped ? '#ffb14a' : '#8ed3e3', light);
    pen.fill();
  }
  const hook = beads[CHAIN - FIRST];
  if (!drug || !changed || !hook) return;
  // The fatty chain that holds it in the blood for days.
  pen.strokeStyle = '#ffb14a';
  pen.lineWidth = 8;
  pen.lineJoin = 'round';
  pen.beginPath();
  pen.moveTo(hook.x, hook.y);
  for (let k = 1; k <= Math.round(10 * changed); k++) pen.lineTo(hook.x - 10 * k, hook.y + (k % 2 ? 12 : -2) + 2 * wander(49, k, t));
  pen.stroke();
}

/**
 * The pen alone, then it moves up to head its column, and the two molecules are set side by side: the drug on
 * the left, and the body's own under a leaf. `progress` runs from 0 to 1.
 */
export function ozempic(pen: Pen, t: number, progress: number) {
  const move = ease((progress - 0.27) / 0.13);
  const columns = (progress - 0.34) / 0.66;
  const mix = (a: number, b: number) => a + (b - a) * move;
  pen.save();
  pen.translate(mix(270, 140), mix(430 + 10 * Math.sin(1.4 * t) - 500 * (1 - ease(t / 1.2)), 185));
  pen.rotate(mix(0.5 + 0.03 * Math.sin(0.9 * t), 0.3));
  pen.scale(mix(1.25, 0.36), mix(1.25, 0.36));
  injectionPen(pen, t);
  pen.restore();
  if (columns <= 0) return;

  pen.strokeStyle = '#ffffff30';
  pen.lineWidth = 2;
  pen.beginPath();
  pen.moveTo(270, 130);
  pen.lineTo(270, 130 + 650 * ease(columns / 0.2));
  pen.stroke();
  for (const [x, shown, drug] of [[140, ease(columns / 0.1), true], [400, ease((columns - 0.14) / 0.12), false]] as const) {
    pen.save();
    pen.globalAlpha = shown;
    pen.translate(x, 190);
    if (!drug) {
      pen.save();
      pen.scale(0.8, 0.8);
      leaf(pen, 0.05 * Math.sin(1.3 * t));
      pen.restore();
    }
    pen.fillStyle = '#f4f1ea';
    pen.textAlign = 'center';
    pen.font = '700 34px system-ui, sans-serif';
    pen.fillText(drug ? 'Ozempic' : 'GLP-1', 0, 128);
    pen.translate(0, 172);
    molecule(pen, drug, clamp((columns - (drug ? 0.08 : 0.22)) / 0.3), ease((columns - 0.62) / 0.2), t);
    pen.restore();
  }
}

/** Half of the body's own is gone in minutes, and half of the drug in a week. */
export function halfLives(pen: Pen, shown: number) {
  if (shown <= 0) return;
  pen.save();
  pen.globalAlpha = ease(shown * 3);
  pen.direction = 'rtl';
  const rows = [['GLP-1', '2 דקות', 0.06], ['Ozempic', 'שבוע', 1]] as const;
  rows.forEach(([name, time, long], i) => {
    const y = 120 + 62 * i;
    box(pen, 60, y - 32, 420, 52, 14, '#000000a0');
    box(pen, 190, y - 14, 180 * Math.max(0.05, long * ease(shown * 1.6)), 16, 8, i ? '#ffb14a' : '#ffc53d');
    pen.fillStyle = '#f4f1ea';
    pen.font = '700 22px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.fillText(name, 125, y + 2);
    pen.fillText(time, 425, y + 2);
  });
  pen.restore();
}
