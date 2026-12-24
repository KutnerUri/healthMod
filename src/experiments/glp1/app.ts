import { Explorer } from '../../explorer/explorer';
import { Dots, PART_IDS, foodLayer, mountTorso, partOf, type PartId, type Shot, type ViewState } from '../../torso';
import { palette } from './colors';
import { momentAt } from './flow';
import { SECONDS, about, minuteAt, secondAt } from './pace';
import { foodBits, nutrientDots, signalDots } from './bits';
import { SPOTS, glowLayer } from './glow';
import { MINUTES, simulate, type MealId, type Moment } from './sim';
import { GUIDES } from './story';
import { drawStrips } from './strips';
import { unfoldCells, unfoldLayer, type Unfold } from './unfold';

type View = 'whole' | 'behind';
const EVERYTHING: ReadonlySet<PartId> = new Set(PART_IDS);
const GUT_PARTS: readonly PartId[] = ['stomach', 'smallIntestine', 'colon'];
/** Kept faintly, to show where in the body this is. */
const AROUND: readonly PartId[] = ['spine', 'pelvis'];
/** Closer than the usual whole body: the story is all below the ribs. */
const FRAMES: Record<View, Shot> = {
  whole: { from: [0.18, 0.08, 1], target: [0, -25, 15], radius: 215 },
  behind: { from: [0.2, 0.12, -1], target: [0, -25, 0], radius: 215 },
};
/** Straight on, for the straightened gut. */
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
  let shownSpeed = 1;
  const colors = palette();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hidden = new Set(PART_IDS.filter((id) => !GUT_PARTS.includes(id) && !AROUND.includes(id)));
  const moment = () => momentAt(runs[meal], minute);
  const momentOf = (id: MealId) => momentAt(runs[id], minute);
  const unfold: Unfold = { at: 0 };
  /** Whether the gut is on its way out of the body, or out of it. */
  let straight = false;
  const drift = () => (calm.matches ? 0 : performance.now() / 1000);

  const state = (): ViewState => (straight || unfold.at > 0 ? {
    // The organs make way, and the gut is drawn by the layers that pull it straight.
    view: 'whole', cut: 0, skin: 0, names: false, hidden: EVERYTHING, selected: [], layers: ['unfold', 'unfoldCells'],
  } : {
    view, cut: 0, skin: 0.3, names, hidden,
    selected: picked ? [picked] : GUT_PARTS, clear: [...GUT_PARTS, ...AROUND],
    motions: ['digestion'], layers: ['glow', 'food', 'uptake', 'signal'],
    // The body keeps moving while the clock stands still.
    gutSpeed: { stomach: shownSpeed },
  });
  const draw = (turn = false) => viewer.show(state(), turn ? { animate: true, shot: straight ? FLAT : FRAMES[view] } : {});

  /** Brings the clock, the numbers and the charts to the current minute. */
  function readout() {
    const now = moment();
    $('when').textContent = about(minute);
    $<HTMLInputElement>('time').value = String(secondAt(minute));
    $<HTMLInputElement>('time').setAttribute('aria-valuetext', about(minute));
    $('play').textContent = playing ? 'Pause' : 'Play';
    drawStrips($('strips'), runs, minute, meal, colors);
    shownSpeed = Math.round(now.stomachSpeed * 10) / 10;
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
    if (unfold.at !== Number(straight)) {
      unfold.at = calm.matches ? Number(straight) : Math.min(1, Math.max(0, unfold.at + (straight ? seconds / 7 : -seconds / 4)));
      // Back in the body, the organs return.
      if (!straight && unfold.at === 0) draw(true);
      else if (calm.matches) draw();
    }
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
      // The strips mark which meal the body shows.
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
      new Dots('uptake', () => nutrientDots(moment(), drift()), 600),
      new Dots('signal', () => signalDots(moment(), SPOTS, drift()), 160),
      glowLayer(moment, drift),
      unfoldLayer(unfold, momentOf, colors),
      new Dots('unfoldCells', () => unfoldCells(unfold, momentOf, colors, drift()), 340),
    ],
    insets: () => explorer.insets(),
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
  $('straighten').addEventListener('click', () => {
    straight = !straight;
    $('straighten').textContent = straight ? 'Back to the body' : 'Straighten the gut';
    // The two straight lines take the place of the two strips.
    $('ribbon').classList.toggle('straight', straight);
    draw(true);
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

  // A tap on a strip shows that meal in the body.
  $('strips').addEventListener('click', (event) => {
    const id: MealId = event.offsetY < 58 ? 'whole' : 'milled';
    document.querySelector<HTMLButtonElement>(`.explorer [data-guide="${id}"]`)!.click();
  });
  addEventListener('resize', readout);
  explorer.start();
  // Start by itself, unless the visitor asked for less motion.
  playing = !calm.matches;
  readout();
  viewer.show(state(), { shot: FRAMES.whole });
  requestAnimationFrame(tick);
}
