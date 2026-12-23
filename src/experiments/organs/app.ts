import {
  AXES, PART_IDS, SHOTS, StomachContents, axisOf, depthAt, heightsOf, levelAt, middleOf, mountTorso, partOf, styleOf,
  type PartId, type Shot, type View, type ViewState,
} from '../../torso';
import { GUIDES, OPENINGS, START, type Guide, type Step } from './tour';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CUT_WORDS = { side: ['their right', 'their left'], front: ['back', 'front'], top: ['hips', 'neck'] } as const;
/** The back muscles start hidden, because they cover the kidneys from behind. */
const HIDDEN_AT_FIRST: readonly PartId[] = ['muscles'];
const SKIN_AT_FIRST = 0.35;

/** An ordinary view, without the stomach's contents. */
const EMPTY: Partial<ViewState> = { clear: [], marks: undefined, layers: undefined };
/** Ribs can cover what is behind them, so they have a control of their own. */
type Ribs = 'solid' | 'glass' | 'off';
/** How long the opening picture stays before the camera moves. */
const OPENING_MS = 900;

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

export async function start() {
  const slider = $<HTMLInputElement>('slider');
  const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const ribButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-ribs]')];
  /** What the card is about: the start menu, a step of a guide, or whatever the visitor looks at. */
  let place: { guide: Guide; step: number } | 'menu' | undefined = 'menu';
  /** What the visitor chose for the ribs. Until they do, each picture decides. */
  let ribs: Ribs | undefined;
  let state: ViewState = { view: 'whole', cut: 0, skin: SKIN_AT_FIRST, names: true, hidden: new Set(HIDDEN_AT_FIRST), selected: [] };

  const contents = new StomachContents();
  const viewer = await mountTorso({
    canvas: $<HTMLCanvasElement>('scene'), labels: $('labels'), layers: [contents], onPick: pick,
    onTurn: (seen) => { if ($('seen').textContent !== seen) $('seen').textContent = seen; },
  }).catch((error) => {
    $('loading').textContent = error instanceof Error ? error.message : 'The model could not be shown.';
    throw error;
  });

  const guideButtons = GUIDES.map((guide) => {
    const button = document.createElement('button');
    button.type = 'button';
    const [part] = guide.parts;
    if (part) button.style.setProperty('--dot', partOf(part).color);
    const name = document.createElement('strong'), about = document.createElement('span');
    name.textContent = guide.name;
    about.textContent = guide.about;
    button.append(name, about);
    button.addEventListener('click', () => goTo({ guide, step: 0 }));
    return button;
  });
  $('guides').append(...guideButtons);

  const rows = PART_IDS.map(partRow);
  for (const [i, row] of rows.entries()) $(partOf(PART_IDS[i]).landmark ? 'landmarks' : 'organs').append(row.element);

  function update(change: Partial<ViewState>, { animate = true, shot }: { animate?: boolean; shot?: Shot } = {}) {
    state = { ...state, ...change };
    viewer.show(withRibs(state), { animate, shot });
    render();
  }

  function withRibs(wanted: ViewState): ViewState {
    // From the front they cover the most, so there they start out see-through.
    const mode = ribs ?? (wanted.view === 'whole' && !wanted.hidden.has('ribs') && !wanted.selected.includes('ribs') ? 'glass' : undefined);
    if (!mode) return wanted;
    const hidden = new Set(wanted.hidden);
    if (mode === 'off') hidden.add('ribs');
    else hidden.delete('ribs');
    const others = (wanted.clear ?? []).filter((id) => id !== 'ribs');
    return { ...wanted, hidden, clear: mode === 'glass' ? [...others, 'ribs'] : others, solid: mode === 'solid' ? ['ribs'] : [] };
  }

  function setRibs(mode: Ribs) {
    ribs = mode;
    update({ selected: state.selected.filter((id) => id !== 'ribs') });
  }

  function pick(id: PartId | undefined) {
    const guide = place === 'menu' && id && GUIDES.find(({ parts }) => parts.includes(id));
    if (guide) return goTo({ guide, step: 0 });
    if (!id && !state.selected.length) return;
    const again = state.selected.length === 1 && state.selected[0] === id;
    place = undefined;
    const hidden = new Set(state.hidden);
    if (id && !again) hidden.delete(id);
    if (id === 'ribs') ribs = undefined;
    update({ selected: id && !again ? [id] : [], hidden, ...EMPTY });
  }

  function openView(view: View) {
    const axis = axisOf(view);
    // Undo what the tour hid, but keep what the visitor hid.
    const hidden = place === undefined ? state.hidden : new Set(HIDDEN_AT_FIRST);
    if (place === 'menu') state = { ...state, selected: [] };
    place = undefined;
    update({ view, cut: axis ? AXES[axis].start : 0, skin: SKIN_AT_FIRST, hidden, ...EMPTY }, { shot: SHOTS[view] });
  }

  const stepOf = (at: { guide: Guide; step: number } | 'menu'): Step => (at === 'menu' ? START : at.guide.steps[at.step]);

  function goTo(next: { guide: Guide; step: number } | 'menu') {
    const focused = document.activeElement;
    place = next;
    const { view, cut, skin = SKIN_AT_FIRST, selected = [], without = [], clear = [], fed, shot = SHOTS[view] } = stepOf(next);
    const axis = axisOf(view);
    update({ view, cut: cut ?? (axis ? AXES[axis].start : 0), skin, selected, ...(fed ? { clear: ['stomach'], marks: OPENINGS, layers: [contents.id] } : { ...EMPTY, clear }), hidden: new Set([...HIDDEN_AT_FIRST, ...without]) }, { shot });
    // The button that was pressed may be gone now, so keep the keyboard near it.
    if (focused instanceof HTMLElement && focused !== document.body && !focused.checkVisibility()) (next === 'menu' ? guideButtons[0] : $('next')).focus({ preventScroll: true });
  }

  function render() {
    const { view, cut, skin, selected, names } = state;
    const axis = axisOf(view);
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    $('names').setAttribute('aria-pressed', String(names));

    const [min, max, value] = axis ? [AXES[axis].min, AXES[axis].max, cut] : [0, 1, skin];
    Object.assign(slider, { min, max, step: axis ? 0.5 : 0.01, value });
    const [low, high] = axis ? CUT_WORDS[axis] : ['none', 'solid'];
    $('slider-name').textContent = axis === 'top' ? `Move the cut (level with ${levelAt(cut)})` : axis ? 'Move the cut' : 'Skin';
    $('slider-low').textContent = low;
    $('slider-high').textContent = high;

    const only = selected.length === 1 ? selected[0] : undefined;
    const card = place ? stepOf(place) : only ? { title: partOf(only).name, text: partOf(only).text } : { title: 'Look around', text: 'Drag to turn, pinch or scroll to zoom, and tap any part to see what it is and how deep it lies.' };
    $('card-title').textContent = card.title;
    $('card-text').textContent = card.text;
    $('card-facts').textContent = !place && only ? facts(only) : '';
    const tour = place === 'menu' ? undefined : place;
    $('step').textContent = tour ? `${tour.guide.name}, ${tour.step + 1} of ${tour.guide.steps.length}` : place ? 'Start here' : only ? 'Selected part' : 'Explore';
    $('guides').hidden = place !== 'menu';
    $('steps').hidden = place === 'menu';
    $('back').hidden = !tour;
    $('next').textContent = tour && tour.step < tour.guide.steps.length - 1 ? 'Next' : 'Choose an organ';

    // A cut goes through the ribs like through everything else.
    $('ribs').hidden = !!axis;
    const drawn = withRibs(state);
    const mode: Ribs = drawn.hidden.has('ribs') ? 'off' : styleOf('ribs', drawn).solid === 1 ? 'solid' : 'glass';
    for (const button of ribButtons) button.setAttribute('aria-pressed', String(button.dataset.ribs === mode));

    // Cuts show everything they pass through, so hiding parts only makes sense for whole organs.
    $('parts').classList.toggle('can-hide', !axis);
    for (const row of rows) row.render();
  }

  function partRow(id: PartId) {
    const element = document.createElement('li');
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'name';
    name.style.setProperty('--dot', partOf(id).color);
    name.textContent = partOf(id).name;
    name.addEventListener('click', () => {
      // Nothing inside can be seen through solid skin.
      if (!axisOf(state.view) && state.skin > 0.8) state = { ...state, skin: SKIN_AT_FIRST };
      pick(id);
    });
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'eye';
    eye.addEventListener('click', () => {
      if (id === 'ribs') return setRibs(withRibs(state).hidden.has('ribs') ? 'solid' : 'off');
      const hidden = new Set(state.hidden);
      if (!hidden.delete(id)) hidden.add(id);
      update({ hidden, selected: state.selected.filter((other) => !hidden.has(other)) });
    });
    element.append(name, eye);
    return {
      element,
      render() {
        const isHidden = withRibs(state).hidden.has(id);
        name.setAttribute('aria-pressed', String(state.selected.includes(id)));
        eye.textContent = isHidden ? 'Show' : 'Hide';
        eye.setAttribute('aria-label', `${isHidden ? 'Show' : 'Hide'} ${partOf(id).name}`);
        element.classList.toggle('off', isHidden && !axisOf(state.view));
      },
    };
  }

  for (const button of views) button.addEventListener('click', () => openView(button.dataset.view as View));
  for (const button of ribButtons) button.addEventListener('click', () => setRibs(button.dataset.ribs as Ribs));
  $('names').addEventListener('click', () => update({ names: !state.names }));
  slider.addEventListener('input', () => {
    const value = Number(slider.value);
    update(axisOf(state.view) ? { cut: value } : { skin: value }, { animate: false });
  });
  $('back').addEventListener('click', () => {
    if (!place || place === 'menu') return;
    goTo(place.step ? { ...place, step: place.step - 1 } : 'menu');
  });
  $('next').addEventListener('click', () => {
    if (place && place !== 'menu' && place.step < place.guide.steps.length - 1) goTo({ ...place, step: place.step + 1 });
    else goTo('menu');
  });

  // Everyone recognizes a body from the front. So start there, and then look inside.
  update({ skin: 1, hidden: new Set([...HIDDEN_AT_FIRST, ...(START.without ?? [])]) }, { animate: false, shot: SHOTS.whole });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) goTo('menu');
  else setTimeout(() => { if (place === 'menu') goTo('menu'); }, OPENING_MS);
  $('loading').hidden = true;
}
