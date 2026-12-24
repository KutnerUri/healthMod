/**
 * Vertical clips for the reel, without any controls. Each frame depends only on the seconds since its start, so
 * that `scripts/render-reel.ts` can take them one at a time, at any length. In a browser a clip plays in a loop.
 */
import { PART_IDS, foodLayer, mountTorso, type PartId, type Shot, type ViewState } from '../../../torso';
import { foodBits } from '../bits';
import { palette } from '../colors';
import { cameraNote, drawFlat, flatness } from '../flat';
import { momentAt } from '../flow';
import { minuteAt, secondAt } from '../pace';
import { simulate } from '../sim';
import { backdrop, clamp, ease, halfLives, injectionPen, molecules } from './drawings';
import { lCellLayer } from './lcells';

/** Rough lengths from the word count. Give `?seconds=` to fit the voice. */
export const SCENES = { pen: 8, molecules: 17, lcells: 45, digestion: 60, bread: 20 } as const;
type Scene = keyof typeof SCENES;

const GUT_PARTS: readonly PartId[] = ['stomach', 'smallIntestine', 'colon'];
const AROUND: readonly PartId[] = ['spine', 'pelvis'];
const FLAT: Shot = { from: [0, 0, 1], target: [0, -30, 20], radius: 215 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export async function start() {
  const query = new URLSearchParams(location.search);
  const scene = (query.get('scene') ?? 'pen') as Scene;
  if (!(scene in SCENES)) throw new Error(`Unknown scene ${scene}. There are: ${Object.keys(SCENES).join(', ')}`);
  const length = Number(query.get('seconds')) || SCENES[scene];
  const top = document.getElementById('top') as HTMLCanvasElement;
  const body = document.getElementById('body') as HTMLCanvasElement;
  const pen = top.getContext('2d')!;
  const colors = palette(true);
  let now = 0;

  const flatScene = scene === 'pen' || scene === 'molecules';
  const runs = { whole: simulate('whole'), milled: simulate('milled') };
  const peak = Math.max(...Object.values(runs).flatMap((run) => run.map((m) => m.glp1)));
  const meal = scene === 'bread' ? 'milled' : 'whole';

  /** The minute of the meal at this point of the clip. */
  function minute() {
    const u = now / length;
    // Starting once food has got some way down, so that the cells are at work from the first seconds.
    if (scene === 'lcells') return mix(100, 260, u);
    // The body turns flat first, then the hours run.
    if (scene === 'digestion') return minuteAt(secondAt(480) * clamp((u - 0.12) / 0.52));
    return minuteAt(secondAt(480) * clamp((u - 0.03) / 0.8));
  }
  const moment = () => momentAt(runs[meal], minute());

  let squeeze = 0, last = 0;
  const note = cameraNote();
  let show: (() => void) | undefined;

  if (!flatScene) {
    const state: ViewState = {
      view: 'whole', cut: 0, skin: 0.3, names: false, hidden: new Set(PART_IDS.filter((id) => !GUT_PARTS.includes(id) && !AROUND.includes(id) || (scene === 'lcells' && id === 'pelvis'))),
      // The shot of the L cells is about the small intestine, and the rest steps back.
      selected: scene === 'lcells' ? ['smallIntestine'] : GUT_PARTS, clear: [...GUT_PARTS, ...AROUND], motions: ['digestion'],
      // No food in the shot of the L cells: its dots would be taken for them.
      layers: scene === 'lcells' ? ['lcells'] : ['note', 'food'],
    };
    const viewer = await mountTorso({
      canvas: body, labels: document.getElementById('labels')!,
      layers: [foodLayer(() => foodBits(meal, moment(), now), 1200), lCellLayer(moment, () => now), note.layer],
      // Room for what Instagram lays over the picture.
      insets: () => ({ top: 70, bottom: 170, left: 0 }),
    });
    show = () => {
      // For the L cells: a slow push in, swinging gently and never round to the back.
      const u = now / length, near = ease(u);
      const swing = 0.32 * Math.sin(2 * Math.PI * 1.25 * u);
      const shot: Shot = scene === 'lcells'
        ? { from: [Math.sin(swing), 0.08, Math.cos(swing)], target: [0, mix(-25, -62, near), mix(15, 30, near)], radius: mix(225, 135, near) }
        : FLAT;
      viewer.show(state, { shot });
    };
  }

  function frame(seconds: number) {
    now = seconds;
    const u = now / length, step = Math.max(0, Math.min(0.1, now - last));
    last = now;
    pen.setTransform(2, 0, 0, 2, 0, 0);
    pen.clearRect(0, 0, 540, 960);
    if (scene === 'pen') {
      backdrop(pen, now);
      pen.save();
      pen.translate(270, 430 + 10 * Math.sin(1.4 * now) - 500 * (1 - ease(now / 1.2)));
      pen.rotate(0.5 + 0.03 * Math.sin(0.9 * now));
      pen.scale(1.25, 1.25);
      injectionPen(pen, now);
      pen.restore();
      return;
    }
    if (scene === 'molecules') {
      backdrop(pen, now);
      molecules(pen, now, u);
      return;
    }
    show!();
    if (scene === 'lcells') {
      // Toward the end, while the half-lives are spoken of.
      halfLives(pen, (u - 0.55) / 0.3);
      return;
    }
    const project = note.project(540, 960);
    if (!project) return;
    const at = scene === 'bread' ? 1 : clamp((u - 0.02) / 0.11);
    const current = moment();
    // A braked stomach squeezes more slowly.
    squeeze += step * 5 * current.stomachSpeed;
    if (scene === 'digestion') {
      // After the eight hours, the day of fermenting gets a good stretch of its own.
      const after = clamp((u - 0.65) / 0.34);
      drawFlat(top, { at, project, top: 70, bottom: 790, momentOf: () => current, after: () => after, peak, colors, drift: now, only: meal, squeeze });
    } else {
      // The chickpeas carry on in the background, fermenting, while the bread makes its way down.
      drawFlat(top, {
        at, project, top: 70, bottom: 790, peak, colors, drift: now, bread: true, squeeze, dim: 'whole',
        titles: { whole: 'חומוס', milled: 'לחם לבן' },
        momentOf: (id) => (id === 'whole' ? momentAt(runs.whole, 480) : current),
        after: (id) => (id === 'whole' ? 0.6 * u : 0.45 * clamp((u - 0.8) / 0.18)),
      });
    }
    body.style.opacity = String(1 - flatness(at));
  }

  // The renderer takes it frame by frame. Otherwise it plays.
  const rendered = query.has('render');
  Object.assign(window, { reel: { frame, seconds: length } });
  if (rendered) return;
  const began = performance.now();
  const tick = () => {
    const t = ((performance.now() - began) / 1000) % length;
    if (t < last) squeeze = 0;
    frame(t);
    requestAnimationFrame(tick);
  };
  tick();
}
