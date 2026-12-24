import { Explorer } from '../../explorer/explorer';
import { PART_IDS, foodLayer, mountTorso, partOf, type PartId, type Shot, type ViewState } from '../../torso';
import { palette } from './colors';
import { laterWords } from './later';
import { momentAt } from './flow';
import { AFTER, SECONDS, about, minuteAt, secondAt } from './pace';
import { foodBits } from './bits';
import { cameraNote, drawFlat, flatness } from './flat';
import { glowLayer } from './glow';
import { MINUTES, simulate, type MealId, type Moment } from './sim';
import { GUIDES } from './story';

type View = 'whole' | 'behind';
const GUT_PARTS: readonly PartId[] = ['stomach', 'smallIntestine', 'colon'];
/** Kept faintly, to show where in the body this is. */
const AROUND: readonly PartId[] = ['spine', 'pelvis'];
/** Closer than the usual whole body: the story is all below the ribs. */
const FRAMES: Record<View, Shot> = {
  whole: { from: [0.18, 0.08, 1], target: [0, -25, 15], radius: 215 },
  behind: { from: [0.2, 0.12, -1], target: [0, -25, 0], radius: 215 },
};
/** Straight on, for turning into the flat drawing. */
const FLAT: Shot = { from: [0, 0, 1], target: [0, -30, 20], radius: 215 };
const LOOKS: Record<View, string> = { whole: 'The real small intestine is 10× longer.', behind: 'Seen from the back.' };

const runs: Record<MealId, readonly Moment[]> = { whole: simulate('whole'), milled: simulate('milled') };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export async function start() {
  let meal: MealId = 'whole';
  let view: View = 'whole';
  let names = false;
  let picked: PartId | undefined;
  let minute = 0, playing = false;
  /** How far into the day or two after the followed hours, from 0 to 1. */
  let after = 0;
  let shownSpeed = 1;
  const colors = palette();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hidden = new Set(PART_IDS.filter((id) => !GUT_PARTS.includes(id) && !AROUND.includes(id)));
  const moment = () => momentAt(runs[meal], minute);
  const momentOf = (id: MealId) => momentAt(runs[id], minute);
  const peak = Math.max(...Object.values(runs).flatMap((run) => run.map((m) => m.glp1)));
  /** Whether the flat drawing is wanted, and how far the change to it has come. */
  let flat = false, change = 0;
  const note = cameraNote();
  const drift = () => (calm.matches ? 0 : performance.now() / 1000);

  const state = (): ViewState => ({
    view: flat ? 'whole' : view, cut: 0, skin: 0.3, names, hidden,
    selected: picked ? [picked] : GUT_PARTS, clear: [...GUT_PARTS, ...AROUND],
    motions: ['digestion'], layers: ['note', 'glow', 'food'],
    // Behind the drawing the body would be drawn for nothing.
    paused: change === 1,
    // The body keeps moving while the clock stands still.
    gutSpeed: { stomach: shownSpeed },
  });
  const draw = (turn = false) => viewer.show(state(), turn ? { animate: true, shot: flat ? FLAT : FRAMES[view] } : {});

  /** Brings the clock, the numbers and the charts to the current minute. */
  function readout() {
    const now = moment();
    const when = after > 0.03 ? laterWords(after) : about(minute);
    $('when').textContent = when;
    $<HTMLInputElement>('time').value = String(secondAt(minute) + after * AFTER);
    $<HTMLInputElement>('time').setAttribute('aria-valuetext', when);
    $('play').textContent = playing ? 'Pause' : 'Play';
    shownSpeed = Math.round(now.stomachSpeed * 10) / 10;
  }

  /** A jump in progress, so that the meal glides there instead of cutting. */
  let glide: { from: number; to: number; done: number } | undefined;
  function seek(to: number, then = 0) {
    glide = undefined;
    after = then;
    minute = Math.min(MINUTES, Math.max(0, to));
    readout();
    draw();
  }
  function glideTo(to: number) {
    if (calm.matches) return seek(to);
    after = 0;
    glide = { from: minute, to, done: 0 };
  }

  let last = performance.now();
  function tick(now: number) {
    // A hidden tab stops the frames. Do not jump ahead on the way back.
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const was = change;
    change = calm.matches ? Number(flat) : Math.min(1, Math.max(0, change + (flat ? seconds : -seconds) / 4));
    if (glide) {
      glide.done = Math.min(1, glide.done + seconds / 1.5);
      const eased = glide.done * glide.done * (3 - 2 * glide.done);
      minute = glide.from + (glide.to - glide.from) * eased;
      if (glide.done === 1) glide = undefined;
      readout();
      draw();
    } else if (playing) {
      const before = shownSpeed;
      // One steady flow on screen. The pace of the meal under it changes.
      if (minute < MINUTES) minute = minuteAt(secondAt(minute) + seconds);
      // Only the drawing shows what comes after.
      else after = Math.min(1, after + seconds / AFTER);
      if (minute === MINUTES && (!flat || after === 1)) playing = false;
      readout();
      // The layers follow the clock by themselves. The rest only needs a new picture when it changes.
      if (calm.matches || before !== shownSpeed || !playing) draw();
    }
    if ((was === 1) !== (change === 1)) draw();
    paintFlat();
    requestAnimationFrame(tick);
  }

  /** The flat drawing lies over the body, and takes over from it. */
  function paintFlat() {
    const canvas = $<HTMLCanvasElement>('flat');
    const project = note.project(canvas.clientWidth, canvas.clientHeight);
    if (!project) return;
    const room = explorer.insets();
    drawFlat(canvas, { at: change, project, top: room.top + 8, bottom: canvas.clientHeight - room.bottom - 6, momentOf, after: () => after, peak, colors, drift: drift() });
    explorer.canvas.style.opacity = String(1 - flatness(change));
    explorer.labels.style.opacity = explorer.canvas.style.opacity;
  }

  const explorer = new Explorer<View, PartId, MealId>({
    guides: GUIDES,
    looks: LOOKS,
    parts: GUT_PARTS.map((id) => ({ id, name: partOf(id).name, color: partOf(id).color, text: partOf(id).text })),
    showing: () => ({
      view, isMoved: false, hidden, selected: picked ? [picked] : [], canHide: false, toggles: { names },
      slider: { min: 0, max: MINUTES, step: 1, value: minute, low: 'eaten', high: `${MINUTES / 60} h`, label: 'Time since the meal' },
    }),
    onStep(guide, index) {
      const changed = guide !== meal;
      meal = guide;
      picked = undefined;
      // The play button and the time in words may need bringing up to date.
      if (changed) readout();
      glideTo(GUIDES[guide][index].minute);
    },
    onView(next) { view = next; draw(true); },
    onPick(part) { picked = part; draw(); },
    onSlide: () => {},
    onToggle() { names = !names; draw(); },
    onHide() {},
  });
  explorer.labels.classList.add('torso-labels');
  // The time ribbon stands with the step card, so the body is centered above both.
  const card = document.getElementById('card')!;
  card.parentElement!.insertBefore($('ribbon'), card);

  const viewer = await mountTorso({
    canvas: explorer.canvas, labels: explorer.labels,
    layers: [
      foodLayer(() => foodBits(meal, moment(), drift()), 1200),
      glowLayer(moment, drift),
      note.layer,
    ],
    insets: () => explorer.insets(),
    onPick: (part) => explorer.pick(part && GUT_PARTS.includes(part) ? part : undefined),
    onTurn(_, byVisitor) { if (byVisitor) explorer.turned(); },
  }).catch((error) => {
    explorer.fail(error instanceof Error ? error.message : 'The model could not be shown.');
    throw error;
  });

  $('play').addEventListener('click', () => {
    if (!playing && minute >= MINUTES && (!flat || after === 1)) minute = after = 0;
    playing = !playing;
    readout();
    draw();
  });
  // The drawing lies right on the body's canvas.
  explorer.canvas.after($('flat'));
  $('simplify').addEventListener('click', () => {
    flat = !flat;
    $('simplify').textContent = flat ? 'Back to the body' : 'Simplify';
    $('ribbon').classList.toggle('flat', flat);
    draw(true);
  });
  const time = $<HTMLInputElement>('time');
  time.max = String(SECONDS + AFTER);
  time.addEventListener('input', () => {
    const second = Number(time.value);
    seek(minuteAt(Math.min(second, SECONDS)), Math.max(0, second - SECONDS) / AFTER);
  });
  // Hour marks sit where the pace puts them, so the changes of pace are there to see.
  for (let hour = 1; hour <= MINUTES / 60; hour++) {
    const mark = document.createElement('span');
    mark.textContent = hour === 1 ? '1 h' : String(hour);
    mark.style.left = `${(100 * secondAt(hour * 60)) / (SECONDS + AFTER)}%`;
    $('hours').append(mark);
  }
  const days = document.createElement('span');
  days.textContent = '2 days';
  days.style.left = '97%';
  $('hours').append(days);

  addEventListener('resize', readout);
  explorer.start();
  // Start by itself, unless the visitor asked for less motion.
  playing = !calm.matches;
  readout();
  viewer.show(state(), { shot: FRAMES.whole });
  requestAnimationFrame(tick);
}
