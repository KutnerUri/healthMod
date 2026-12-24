/**
 * The reel's pictures as one vertical film without any controls, one scene flowing into the next. Each frame
 * follows from the seconds since the start, so that `scripts/render-reel.ts` can take them one at a time, with
 * each scene at whatever length the voice needs. In a browser it plays in a loop.
 */
import { PART_IDS, foodLayer, mountTorso, type PartId, type Shot, type ViewState } from '../../../torso';
import { foodBits } from '../bits';
import { palette } from '../colors';
import { cameraNote, drawFlat, flatness } from '../flat';
import { momentAt } from '../flow';
import { minuteAt, secondAt } from '../pace';
import { simulate, type MealId } from '../sim';
import { backdrop, clamp, ease, halfLives, ozempic } from './drawings';
import { lCellLayer } from './lcells';

/** Rough lengths from the word count. Give `?lcells=38` and so on to fit the voice. */
export const SCENES = { ozempic: 25, lcells: 45, digestion: 60, bread: 20 } as const;
type Scene = keyof typeof SCENES;
const NAMES = Object.keys(SCENES) as Scene[];

const GUT_PARTS: readonly PartId[] = ['stomach', 'smallIntestine', 'colon'];
const FLAT: Shot = { from: [0, 0, 1], target: [0, -30, 20], radius: 215 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export async function start() {
  const query = new URLSearchParams(location.search);
  const lengths = Object.fromEntries(NAMES.map((name) => [name, Number(query.get(name)) || SCENES[name]])) as Record<Scene, number>;
  const starts = Object.fromEntries(NAMES.map((name, i) => [name, NAMES.slice(0, i).reduce((sum, n) => sum + lengths[n], 0)])) as Record<Scene, number>;
  const total = NAMES.reduce((sum, name) => sum + lengths[name], 0);
  const top = document.getElementById('top') as HTMLCanvasElement;
  const body = document.getElementById('body') as HTMLCanvasElement;
  const pen = top.getContext('2d')!;
  const aside = document.createElement('canvas');
  aside.width = top.width;
  aside.height = top.height;
  const colors = palette(true);
  const runs = { whole: simulate('whole'), milled: simulate('milled') };
  const peak = Math.max(...Object.values(runs).flatMap((run) => run.map((m) => m.glp1)));

  /** The scene on screen, the seconds into it, and how far through it is from 0 to 1. */
  let scene: Scene = 'ozempic', local = 0, u = 0, now = 0;

  /** The minute of the meal the body and the L cells show. */
  function minute() {
    // Starting once food has got some way down, so that the cells are at work from the first seconds.
    if (scene === 'lcells') return mix(100, 260, u);
    if (scene === 'digestion') return minuteAt(secondAt(480) * clamp((u - 0.12) / 0.52));
    return scene === 'bread' ? 480 : 100;
  }
  const moment = () => momentAt(runs.whole, minute());
  /** The lights go out, and the camera comes round to the front, at the end of the shot of the L cells. */
  const leaving = () => (scene === 'lcells' ? ease((u - 0.9) / 0.1) : 0);

  // The body stays the same through both of its scenes, so that nothing jumps between them.
  const state: ViewState = {
    view: 'whole', cut: 0, skin: 0.3, names: false, selected: ['smallIntestine'], clear: [...GUT_PARTS, 'spine'],
    hidden: new Set(PART_IDS.filter((id) => !GUT_PARTS.includes(id) && id !== 'spine')),
    motions: ['digestion'], layers: ['note', 'food', 'lcells'],
  };
  const note = cameraNote();
  const food = () => {
    // No food among the L cells: its dots would be taken for them.
    if (scene !== 'digestion') return [];
    const shown = ease(local / 1.5);
    return foodBits('whole', moment(), now).map((bit) => ({ ...bit, size: bit.size * shown }));
  };
  const viewer = await mountTorso({
    canvas: body, labels: document.getElementById('labels')!,
    layers: [foodLayer(food, 1200), lCellLayer(moment, () => now, () => (scene === 'lcells' ? 1 - leaving() : 0)), note.layer],
    // Room for what Instagram lays over the picture.
    insets: () => ({ top: 70, bottom: 170, left: 0 }),
  });

  /** For the L cells: a slow push in, swinging gently and never round to the back. */
  function shot(): Shot {
    if (scene !== 'lcells') return scene === 'ozempic' ? { ...FLAT, radius: 260 } : FLAT;
    const near = ease(u / 0.9), back = leaving();
    const swing = 0.32 * Math.sin(2 * Math.PI * 1.25 * Math.min(u, 0.9)) * (1 - back);
    const radius = mix(225, 135, near);
    return {
      from: [Math.sin(swing), mix(0.08, 0, back), Math.cos(swing)],
      target: [0, mix(mix(-25, -62, near), FLAT.target[1], back), mix(mix(15, 30, near), FLAT.target[2], back)],
      radius: mix(radius, FLAT.radius, back),
    };
  }

  /** The end of the molecules, dissolving into the body as if diving into the body's own GLP-1. */
  function dive() {
    const gone = ease(local / 1.8);
    if (gone >= 1) return;
    const sheet = aside.getContext('2d')!;
    sheet.setTransform(2, 0, 0, 2, 0, 0);
    backdrop(sheet, now);
    ozempic(sheet, now, 1);
    pen.save();
    pen.globalAlpha = 1 - gone;
    const zoom = 1 + 2.5 * gone * gone;
    pen.translate(400, 500);
    pen.scale(zoom, zoom);
    pen.translate(-400, -500);
    pen.drawImage(aside, 0, 0, 540, 960);
    pen.restore();
  }

  let squeeze = 0, last = 0;
  function frame(seconds: number) {
    now = seconds;
    const step = Math.max(0, Math.min(0.1, now - last));
    last = now;
    scene = NAMES.findLast((name) => now >= starts[name]) ?? 'ozempic';
    local = now - starts[scene];
    u = clamp(local / lengths[scene]);
    // Once the drawing has taken over, the body is not drawn any more.
    const covered = (scene === 'bread' || (scene === 'digestion' && u > 0.2)) && note.project(540, 960);
    if (!covered) viewer.show(state, { shot: shot() });

    pen.setTransform(2, 0, 0, 2, 0, 0);
    pen.clearRect(0, 0, 540, 960);
    body.style.opacity = '1';
    if (scene === 'ozempic') {
      backdrop(pen, now);
      ozempic(pen, now, u);
      return;
    }
    if (scene === 'lcells') {
      dive();
      // Toward the end, while the half-lives are spoken of.
      pen.save();
      pen.globalAlpha = 1 - leaving();
      halfLives(pen, (u - 0.55) / 0.3);
      pen.restore();
      return;
    }
    const project = note.project(540, 960);
    if (!project) return;
    const frameOf = { project, top: 70, bottom: 790, peak, colors, drift: now, squeeze };
    if (scene === 'digestion') {
      const at = clamp((u - 0.02) / 0.11);
      const current = moment();
      // A braked stomach squeezes more slowly.
      squeeze += step * 5 * current.stomachSpeed;
      // After the eight hours, the fermenting gets a good stretch of its own. It is still going at the end.
      const after = 0.65 * clamp((u - 0.65) / 0.33);
      drawFlat(top, { ...frameOf, at, momentOf: () => current, after: () => after, only: 'whole', meter: true });
      body.style.opacity = String(1 - flatness(at));
      return;
    }
    // The chickpeas make room and carry on, faintly, while the bread makes its way down.
    const bread = momentAt(runs.milled, minuteAt(secondAt(480) * clamp((u - 0.08) / 0.74)));
    squeeze += step * 5 * bread.stomachSpeed;
    body.style.opacity = '0';
    const momentOf = (id: MealId) => (id === 'whole' ? momentAt(runs.whole, 480) : bread);
    drawFlat(top, {
      ...frameOf, at: 1, momentOf, bread: true, meter: true, join: ease(local / 2.5), titles: { whole: 'חומוס', milled: 'לחם לבן' },
      after: (id) => (id === 'whole' ? 0.65 + 0.04 * clamp(u / 0.9) : 0.45 * clamp((u - 0.82) / 0.16)),
    });
  }

  // The renderer takes it frame by frame. Otherwise it plays, from `?scene=` if one is named.
  Object.assign(window, { reel: { frame, seconds: total, starts } });
  if (query.has('render')) return;
  const fit = () => { document.getElementById('stage')!.style.transform = `scale(${Math.min(1, innerHeight / 960)})`; };
  addEventListener('resize', fit);
  fit();
  const from = starts[query.get('scene') as Scene] ?? 0;
  const began = performance.now() - 1000 * from;
  const tick = () => {
    const t = ((performance.now() - began) / 1000) % total;
    if (t < last) squeeze = 0;
    frame(t);
    requestAnimationFrame(tick);
  };
  tick();
}
