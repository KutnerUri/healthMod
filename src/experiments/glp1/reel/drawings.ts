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

/** A molecule as a chain of beads, winding downward. `grown` is how much of it has appeared. */
function molecule(pen: Pen, drug: boolean, grown: number, changed: number, t: number) {
  const at = (i: number) => {
    const u = i / (LENGTH - 1);
    return [52 * Math.sin(u * 4.2 * Math.PI) + 3 * wander(47, i, 0.8 * t), 390 * u + 3 * wander(48, i, 0.8 * t)] as const;
  };
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  const shown = Math.ceil(grown * LENGTH);
  pen.strokeStyle = '#ffffff44';
  pen.lineWidth = 7;
  pen.beginPath();
  for (let i = 0; i < shown; i++) pen.lineTo(...at(i));
  pen.stroke();
  if (drug && changed > 0 && shown > CHAIN - FIRST) {
    const [x, y] = at(CHAIN - FIRST), side = x > 0 ? 1 : -1;
    pen.strokeStyle = '#ffb14a';
    pen.lineWidth = 8;
    pen.beginPath();
    pen.moveTo(x, y);
    for (let k = 1; k <= Math.round(9 * changed); k++) pen.lineTo(x + side * 11 * k, y + (k % 2 ? 11 : -3) + 3 * wander(49, k, t));
    pen.stroke();
  }
  for (let i = 0; i < shown; i++) {
    const [x, y] = at(i);
    const swapped = drug && SWAPPED.includes(i + FIRST);
    pen.beginPath();
    pen.arc(x, y, swapped ? 13 + 3 * changed : 13, 0, 2 * Math.PI);
    pen.fillStyle = swapped && changed > 0.5 ? '#ffb14a' : '#7fc7d9';
    pen.fill();
  }
}

/** Two columns: the drug under its pen, and the body's own under a leaf. */
export function molecules(pen: Pen, t: number, progress: number) {
  const left = ease(progress / 0.12), right = ease((progress - 0.12) / 0.12);
  pen.strokeStyle = '#ffffff30';
  pen.lineWidth = 2;
  pen.beginPath();
  pen.moveTo(270, 130);
  pen.lineTo(270, 130 + 640 * ease(progress / 0.2));
  pen.stroke();
  for (const [x, shown, drug] of [[140, left, true], [400, right, false]] as const) {
    pen.save();
    pen.globalAlpha = shown;
    pen.translate(x, 190 + 20 * (1 - shown));
    pen.save();
    if (drug) { pen.rotate(0.3); pen.scale(0.36, 0.36); injectionPen(pen, t); }
    else { pen.scale(0.8, 0.8); leaf(pen, 0.05 * Math.sin(1.3 * t)); }
    pen.restore();
    pen.fillStyle = '#f4f1ea';
    pen.textAlign = 'center';
    pen.font = '700 34px system-ui, sans-serif';
    pen.fillText(drug ? 'Ozempic' : 'GLP-1', 0, 128);
    pen.translate(0, 170);
    molecule(pen, drug, clamp((progress - (drug ? 0.1 : 0.22)) / 0.3), ease((progress - 0.6) / 0.2), t);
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
