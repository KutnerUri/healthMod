import { Explorer } from '../../explorer/explorer';
import { CUT_ONLY_PARTS, PARTS, PART_IDS, type PartId } from './anatomy/parts';
import { AXES, axisOf, type View } from './scene/cut';
import { SHOTS, Viewer, type ViewState } from './scene/viewer';
import { GUIDES, LOOK, type GuideId, type Step } from './tour';

/** What the ends of the slider mean: [bottom, top]. */
const CUT_WORDS = { side: ['middle', 'outer'], front: ['back', 'front'], top: ['low', 'high'] } as const;
/** The mouth starts hidden among the air shapes, because it covers the nose from below. */
const HIDDEN_AT_FIRST: ReadonlySet<PartId> = new Set(['mouth']);
const GLASS = 0.35;

const startOf = (view: View) => {
  const axis = axisOf(view);
  return axis ? AXES[axis].start : 0;
};
/** The view, cut and skin that a step asks for. */
const pose = ({ view, cut = startOf(view), face = 1 }: Step) => ({ view, cut, face });

export function start() {
  let step: Step = GUIDES.nose[0];
  let state: ViewState = { ...pose(step), breath: false, drains: false, labels: true, hidden: HIDDEN_AT_FIRST };
  let viewer: Viewer;

  function update(change: Partial<ViewState>, animate = false) {
    state = { ...state, ...change };
    viewer.show(state, animate);
  }

  function openView(view: View) {
    update({ view, cut: startOf(view), face: view === 'air' ? GLASS : 1 }, true);
    viewer.frame(SHOTS[view]);
  }

  /** With a solid face, nothing inside is visible. */
  const openHead = () => { if (state.view === 'face' && state.face === 1) openView('air'); };

  const explorer = new Explorer<View, PartId, GuideId>({
    guides: GUIDES,
    looks: LOOK,
    parts: PART_IDS.map((id) => ({ ...PARTS[id], id, canHide: !CUT_ONLY_PARTS.includes(id) })),
    showing() {
      const { view, cut, face, breath, drains, labels, hidden, selected } = state;
      const axis = axisOf(view);
      const wanted = pose(step);
      const [low, high] = axis ? CUT_WORDS[axis] : ['clear', 'skin'];
      return {
        view, hidden, selected: selected ? [selected] : [], toggles: { labels, breath, drains },
        isMoved: view !== wanted.view || cut !== wanted.cut || face !== wanted.face,
        slider: axis
          ? { min: AXES[axis].min, max: AXES[axis].max, step: 0.1, value: cut, low, high, label: 'Move the cut' }
          : { min: 0, max: 1, step: 0.01, value: face, low, high, label: 'How solid the skin is' },
        // Cuts show everything they pass through, so hiding parts only makes sense for whole shapes.
        canHide: !axis,
      };
    },
    onStep(guide, index, atOnce) {
      step = GUIDES[guide][index];
      const { breath = false, drains = false, selected, view, shot = SHOTS[view] } = step;
      update({ ...pose(step), breath, drains, selected, hidden: HIDDEN_AT_FIRST }, !atOnce);
      viewer.frame(shot, atOnce);
    },
    onView: openView,
    onPick: (part) => update({ selected: part ?? step.selected }),
    onSlide: (value) => update(axisOf(state.view) ? { cut: value } : { face: value }),
    onToggle(id) {
      const key = id as 'labels' | 'breath' | 'drains';
      if (key !== 'labels') openHead();
      update({ [key]: !state[key] });
    },
    onHide(part, hide) {
      const hidden = new Set(state.hidden);
      if (hide) hidden.add(part);
      else hidden.delete(part);
      update({ hidden });
    },
    reveal(part) {
      if (CUT_ONLY_PARTS.includes(part) && !axisOf(state.view)) openView('side');
      else openHead();
    },
  });

  try {
    viewer = new Viewer(explorer.canvas, explorer.labels, { insets: () => explorer.insets(), onPick: (part) => explorer.pick(part), onTurn: () => explorer.turned() });
  } catch (error) {
    explorer.fail('This page needs WebGL, which your browser could not start.');
    throw error;
  }
  explorer.start();
}
