import { Explorer } from '../../explorer/explorer';
import {
  AXES, PART_IDS, SHOTS, StomachContents, airLayer, axisOf, bloodLayer, depthAt, juiceLayer, mealLayer, heightsOf, levelAt, middleOf, mountTorso, partOf, styleOf, urineLayer,
  type PartId, type Shot, type View, type ViewState,
} from '../../torso';
import { GUIDES, GUIDE_FOR, LOOKS, START, type GuideId, type Step } from './tour';

/** What the ends of the slider mean: [bottom, top]. */
const CUT_WORDS = { side: ['right', 'left'], front: ['back', 'front'], top: ['hips', 'neck'] } as const;
/** The back muscles start hidden, because they cover the kidneys from behind. */
const HIDDEN_AT_FIRST: readonly PartId[] = ['muscles'];
const GLASS = 0.35;
/** How long the opening picture stays before the skin turns to glass. */
const OPENING_MS = 900;
/** Ribs can cover what is behind them, so they have a setting of their own. */
type Ribs = 'solid' | 'glass' | 'off';

const cm = (mm: number) => `${Math.round(mm / 5) / 2} cm`;
/** Where a part is, measured on the model. */
const facts = (id: PartId) => {
  const { from, to } = heightsOf(id);
  const [high, low] = [levelAt(to), levelAt(from)];
  const level = high === low ? (high === 'pelvis' ? 'In the pelvis' : `Level with ${high}`) : `From ${high} down to ${low === 'pelvis' ? 'the pelvis' : low}`;
  const middle = middleOf(id);
  const depth = middle && !partOf(id).landmark && !partOf(id).spread && depthAt(id, middle.x, middle.y);
  return depth ? `${level}. At its middle, ${cm(depth.behind)} from the back and ${cm(depth.inFront)} from the front.` : `${level}.`;
};

const startOf = (view: View) => {
  const axis = axisOf(view);
  return axis ? AXES[axis].start : 0;
};
/** The view, cut and skin that a step asks for. */
const pose = ({ view, cut = startOf(view), skin = GLASS }: Step) => ({ view, cut, skin });

export async function start() {
  let step = START;
  /** What the step or the visitor asked for, before `picked` and `ribs`. */
  let state: ViewState = { ...pose(START), names: true, hidden: new Set(HIDDEN_AT_FIRST), selected: [] };
  let picked: PartId | undefined;
  /** What the visitor chose for the ribs. Until they do, each picture decides. */
  let ribs: Ribs | undefined;
  /** Where the body is seen from, once the visitor turned it. */
  let seen: string | undefined;
  let opening: ReturnType<typeof setTimeout> | undefined;

  /** The state as it is drawn. */
  function drawn(): ViewState {
    const hidden = new Set(state.hidden);
    if (picked) hidden.delete(picked);
    const wanted: ViewState = picked ? { ...state, hidden, selected: [picked], clear: [], marks: undefined, layers: undefined } : { ...state, hidden };
    // From the front they cover the most, so there they start out see-through.
    const mode = ribs ?? (state.view === 'whole' && !hidden.has('ribs') && picked !== 'ribs' ? 'glass' : undefined);
    if (!mode) return wanted;
    if (mode === 'off') hidden.add('ribs');
    else hidden.delete('ribs');
    const others = (wanted.clear ?? []).filter((id) => id !== 'ribs');
    return { ...wanted, clear: mode === 'glass' ? [...others, 'ribs'] : others, solid: mode === 'solid' ? ['ribs'] : [] };
  }

  function update(change: Partial<ViewState> = {}, { animate = true, shot }: { animate?: boolean; shot?: Shot } = {}) {
    clearTimeout(opening);
    state = { ...state, ...change };
    if (shot) seen = undefined;
    viewer.show(drawn(), { animate, shot });
  }

  function goTo(next: Step, atOnce: boolean) {
    step = next;
    picked = undefined;
    const { view, selected = [], without = [], clear = [], motions, layers, marks, shot = SHOTS[view] } = next;
    update({
      ...pose(next), selected, clear, motions, layers, marks, hidden: new Set([...HIDDEN_AT_FIRST, ...without]),
    }, { animate: !atOnce, shot });
  }

  function openView(view: View) {
    // Everything the start card can lead to would be too much to point out in a cut.
    const selected = step === START ? [] : step.selected ?? [];
    update({ view, cut: startOf(view), skin: GLASS, selected, hidden: new Set(HIDDEN_AT_FIRST), clear: [], marks: undefined, layers: undefined }, { shot: SHOTS[view] });
  }

  const explorer = new Explorer<View, PartId, GuideId>({
    guides: GUIDES,
    start: START,
    looks: LOOKS,
    parts: [...PART_IDS].sort((a, b) => Number(!!partOf(a).landmark) - Number(!!partOf(b).landmark)).map((id) => {
      const { name, color, text, landmark } = partOf(id);
      return { id, name, color, group: landmark ? 'Landmarks' : 'Organs', get text() { return `${text} ${facts(id)}`; } };
    }),
    showing() {
      const { view, cut, skin, names } = state;
      const axis = axisOf(view);
      const wanted = pose(step);
      const now = drawn();
      const [low, high] = axis ? CUT_WORDS[axis] : ['clear', 'skin'];
      const level = axis === 'top' && cut !== wanted.cut ? `Cut level with ${levelAt(cut)}.` : undefined;
      return {
        view, hidden: now.hidden, selected: now.selected, toggles: { names, moves: !state.paused },
        isMoved: view !== wanted.view || cut !== wanted.cut || skin !== wanted.skin,
        slider: axis
          ? { min: AXES[axis].min, max: AXES[axis].max, step: 0.5, value: cut, low, high, label: 'Move the cut' }
          : { min: 0, max: 1, step: 0.01, value: skin, low, high, label: 'How solid the skin is' },
        settings: { ribs: axis ? undefined : now.hidden.has('ribs') ? 'off' : styleOf('ribs', now).solid === 1 ? 'solid' : 'glass' },
        look: level || seen ? [level, `${seen ?? 'Seen from above'}.`].filter(Boolean).join(' ') : undefined,
        // Cuts show everything they pass through, so hiding parts only makes sense for whole organs.
        canHide: !axis,
      };
    },
    onStart(atOnce) {
      goTo(START, atOnce);
      if (!atOnce || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      // Everyone recognizes a body from outside. So start there, and then look in.
      viewer.show({ ...drawn(), skin: 1 }, { shot: SHOTS.whole });
      opening = setTimeout(() => goTo(START, false), OPENING_MS);
    },
    onStep: (guide, index, atOnce) => goTo(GUIDES[guide][index], atOnce),
    guideFor: (part) => GUIDE_FOR[part],
    onView: openView,
    onPick(part) {
      picked = part;
      if (part === 'ribs') ribs = undefined;
      update();
    },
    onSlide: (value) => update(axisOf(state.view) ? { cut: value } : { skin: value }, { animate: false }),
    onToggle: (id) => update(id === 'moves' ? { paused: !state.paused } : { names: !state.names }),
    onSet(_, value) {
      ribs = value as Ribs;
      // A cut goes through the ribs like through everything else.
      if (axisOf(state.view)) openView('whole');
      else update();
    },
    onHide(part, hide) {
      if (part === 'ribs') ribs = hide ? 'off' : 'solid';
      const hidden = new Set(state.hidden);
      if (hide) hidden.add(part);
      else hidden.delete(part);
      if (hide && picked === part) explorer.pick(undefined);
      update({ hidden });
    },
    reveal() {
      // Nothing inside can be seen through solid skin.
      if (!axisOf(state.view) && state.skin > 0.8) update({ skin: GLASS });
    },
  });
  explorer.labels.classList.add('torso-labels');

  const viewer = await mountTorso({
    canvas: explorer.canvas, labels: explorer.labels, layers: [new StomachContents(), airLayer(), bloodLayer(), mealLayer(), juiceLayer(), urineLayer()],
    insets: () => explorer.insets(),
    onPick: (part) => explorer.pick(part),
    onTurn(from, byVisitor) {
      if (!byVisitor) return;
      explorer.turned();
      if (seen === from) return;
      seen = from;
      explorer.refresh();
    },
  }).catch((error) => {
    explorer.fail(error instanceof Error ? error.message : 'The model could not be shown.');
    throw error;
  });
  explorer.start();
}
