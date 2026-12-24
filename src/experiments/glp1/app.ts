import { Explorer } from '../../explorer/explorer';
import { Dots, PART_IDS, foodLayer, mountTorso, partOf, type PartId, type Shot, type ViewState } from '../../torso';
import { momentAt } from './flow';
import { SECONDS, about, minuteAt, secondAt } from './pace';
import { foodBits, nutrientDots, signalDots } from './bits';
import { SPOTS, glowLayer } from './glow';
import { MEALS, MINUTES, simulate, type MealId, type Moment } from './sim';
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
const LOOKS: Record<View, string> = { whole: 'The real small intestine is 10× longer.', behind: 'Seen from the back.' };

const runs: Record<MealId, readonly Moment[]> = { whole: simulate('whole'), milled: simulate('milled') };
const CHARTS = [
  { id: 'glp1', of: (m: Moment) => m.glp1 },
  { id: 'uptake', of: (m: Moment) => m.uptake },
  { id: 'fullness', of: (m: Moment) => m.fullness },
] as const;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export async function start() {
  let meal: MealId = 'whole';
  let view: View = 'whole';
  let names = false;
  let picked: PartId | undefined;
  let minute = 0, playing = false;
  let shownSpeed = 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hidden = new Set(PART_IDS.filter((id) => !GUT_PARTS.includes(id) && !AROUND.includes(id)));
  const moment = () => momentAt(runs[meal], minute);
  const drift = () => (calm.matches ? 0 : performance.now() / 1000);

  const state = (): ViewState => ({
    view, cut: 0, skin: 0.3, names, hidden,
    selected: picked ? [picked] : GUT_PARTS, clear: [...GUT_PARTS, ...AROUND],
    motions: ['digestion'], layers: ['glow', 'food', 'uptake', 'signal'],
    // The body keeps moving while the clock stands still.
    gutSpeed: { stomach: shownSpeed },
  });
  const draw = (turn = false) => viewer.show(state(), turn ? { animate: true, shot: FRAMES[view] } : {});

  /** Brings the clock, the numbers and the charts to the current minute. */
  function readout() {
    const now = moment();
    $('when').textContent = about(minute);
    $<HTMLInputElement>('time').value = String(secondAt(minute));
    $<HTMLInputElement>('time').setAttribute('aria-valuetext', about(minute));
    $('lower').textContent = `${Math.round((100 * now.reachedLower) / (now.absorbed + now.stomach + now.portions.reduce((all, p) => all + p.free + p.locked, 0)))}%`;
    $('play').textContent = playing ? 'Pause' : 'Play';
    for (const { id } of CHARTS) $(`cursor-${id}`).setAttribute('x1', String(minute)), $(`cursor-${id}`).setAttribute('x2', String(minute));
    shownSpeed = Math.round(now.stomachSpeed * 10) / 10;
  }

  function lines() {
    const other: MealId = meal === 'whole' ? 'milled' : 'whole';
    for (const { id, of } of CHARTS) {
      const top = Math.max(...runs.whole.map(of), ...runs.milled.map(of));
      // Food leaves the stomach in portions, so average over a few of them.
      const points = (run: readonly Moment[]) => run.map((_, t) => {
        const near = run.slice(Math.max(0, t - 4), t + 5);
        return `${t},${(30 - (28 * near.reduce((all, m) => all + of(m), 0)) / near.length / top).toFixed(1)}`;
      }).join(' ');
      $(`now-${id}`).setAttribute('points', points(runs[meal]));
      $(`other-${id}`).setAttribute('points', points(runs[other]));
    }
    $('meal-name').textContent = MEALS[meal].name;
    $('other-name').textContent = MEALS[other].name.toLowerCase();
  }

  /** A jump in progress, so that the meal glides there instead of cutting. */
  let glide: { from: number; to: number; done: number } | undefined;
  function seek(to: number) {
    glide = undefined;
    minute = Math.min(MINUTES, Math.max(0, to));
    readout();
    draw();
  }
  function glideTo(to: number) {
    if (calm.matches) return seek(to);
    glide = { from: minute, to, done: 0 };
  }

  let last = performance.now();
  function tick(now: number) {
    // A hidden tab stops the frames. Do not jump ahead on the way back.
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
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
      minute = minuteAt(secondAt(minute) + seconds);
      if (minute === MINUTES) playing = false;
      readout();
      // The layers follow the clock by themselves. The rest only needs a new picture when it changes.
      if (calm.matches || before !== shownSpeed || !playing) draw();
    }
    requestAnimationFrame(tick);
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
      if (changed) lines();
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
      new Dots('uptake', () => nutrientDots(moment(), drift()), 600),
      new Dots('signal', () => signalDots(moment(), SPOTS, drift()), 160),
      glowLayer(moment, drift),
    ],
    insets() {
      const room = explorer.insets();
      const hud = $('hud').getBoundingClientRect();
      // On a wide screen the numbers stand at the side, on a narrow one above the body.
      return matchMedia('(max-width: 760px)').matches ? { ...room, top: hud.bottom } : { ...room, left: Math.max(room.left, hud.right) };
    },
    onPick: (part) => explorer.pick(part && GUT_PARTS.includes(part) ? part : undefined),
    onTurn(_, byVisitor) { if (byVisitor) explorer.turned(); },
  }).catch((error) => {
    explorer.fail(error instanceof Error ? error.message : 'The model could not be shown.');
    throw error;
  });

  $('play').addEventListener('click', () => {
    if (!playing && minute >= MINUTES) minute = 0;
    playing = !playing;
    readout();
    draw();
  });
  const time = $<HTMLInputElement>('time');
  time.max = String(SECONDS);
  time.addEventListener('input', () => seek(minuteAt(Number(time.value))));
  // Hour marks sit where the pace puts them, so the changes of pace are there to see.
  for (let hour = 1; hour <= MINUTES / 60; hour++) {
    const mark = document.createElement('span');
    mark.textContent = hour === 1 ? '1 h' : String(hour);
    mark.style.left = `${(100 * secondAt(hour * 60)) / SECONDS}%`;
    $('hours').append(mark);
  }

  lines();
  $('hud').hidden = false;
  explorer.start();
  // Start by itself, unless the visitor asked for less motion.
  playing = !calm.matches;
  readout();
  viewer.show(state(), { shot: FRAMES.whole });
  requestAnimationFrame(tick);
}
