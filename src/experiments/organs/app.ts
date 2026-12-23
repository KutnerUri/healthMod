import { depthAt, heightsOf, levelAt, middleOf } from './anatomy/measure';
import { PART_IDS, partOf, type PartId } from './anatomy/parts';
import { AXES, axisOf, type View } from './scene/cut';
import { buildSurfaces } from './scene/surfaces';
import { SHOTS, Viewer, type Shot, type ViewState } from './scene/viewer';
import { TOUR } from './tour';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CUT_WORDS = { side: ['their right', 'their left'], front: ['back', 'front'], top: ['hips', 'neck'] } as const;
/** The back muscles start hidden, because they cover the kidneys from behind. */
const HIDDEN_AT_FIRST: readonly PartId[] = ['muscles'];
const SKIN_AT_FIRST = 0.35;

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
  let step: number | undefined = 0;
  let state: ViewState = { view: 'behind', cut: 0, skin: SKIN_AT_FIRST, names: true, hidden: new Set(HIDDEN_AT_FIRST), selected: [], contents: false };

  const surfaces = await buildSurfaces().catch((error) => {
    $('loading').textContent = 'The model could not be built. Try to reload the page.';
    throw error;
  });
  let viewer: Viewer;
  try {
    viewer = new Viewer($<HTMLCanvasElement>('scene'), $('labels'), surfaces, pick, (seen) => { if ($('seen').textContent !== seen) $('seen').textContent = seen; });
  } catch (error) {
    $('loading').textContent = 'This page needs WebGL, which your browser could not start.';
    throw error;
  }

  const rows = PART_IDS.map(partRow);
  for (const [i, row] of rows.entries()) $(partOf(PART_IDS[i]).landmark ? 'landmarks' : 'organs').append(row.element);

  function update(change: Partial<ViewState>, { animate = true, shot }: { animate?: boolean; shot?: Shot } = {}) {
    state = { ...state, ...change };
    viewer.show(state, { animate, shot });
    render();
  }

  function pick(id: PartId | undefined) {
    if (!id && !state.selected.length) return;
    const again = state.selected.length === 1 && state.selected[0] === id;
    step = undefined;
    const hidden = new Set(state.hidden);
    if (id && !again) hidden.delete(id);
    update({ selected: id && !again ? [id] : [], hidden, contents: false });
  }

  function openView(view: View) {
    const axis = axisOf(view);
    // Undo what the tour hid, but keep what the visitor hid.
    const hidden = step === undefined ? state.hidden : new Set(HIDDEN_AT_FIRST);
    step = undefined;
    update({ view, cut: axis ? AXES[axis].start : 0, skin: SKIN_AT_FIRST, hidden, contents: false }, { shot: SHOTS[view] });
  }

  function goTo(index: number) {
    step = index;
    const { view, cut, skin = SKIN_AT_FIRST, selected = [], without = [], contents = false, shot = SHOTS[view] } = TOUR[index];
    const axis = axisOf(view);
    update({ view, cut: cut ?? (axis ? AXES[axis].start : 0), skin, selected, contents, hidden: new Set([...HIDDEN_AT_FIRST, ...without]) }, { shot });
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

    const touring = step !== undefined;
    const only = selected.length === 1 ? selected[0] : undefined;
    const card = touring ? TOUR[step!] : only ? { title: partOf(only).name, text: partOf(only).text } : { title: 'Look around', text: 'Drag to turn, pinch or scroll to zoom, and tap any part to see what it is and how deep it lies.' };
    $('card-title').textContent = card.title;
    $('card-text').textContent = card.text;
    $('card-facts').textContent = !touring && only ? facts(only) : '';
    $('step').textContent = touring ? `${step! + 1} of ${TOUR.length}` : only ? 'Selected part' : 'Explore';
    $('back').hidden = !touring || step === 0;
    $('next').textContent = !touring ? 'Restart the tour' : step === TOUR.length - 1 ? 'Explore freely' : 'Next';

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
      const hidden = new Set(state.hidden);
      if (!hidden.delete(id)) hidden.add(id);
      update({ hidden, selected: state.selected.filter((other) => !hidden.has(other)) });
    });
    element.append(name, eye);
    return {
      element,
      render() {
        const isHidden = state.hidden.has(id);
        name.setAttribute('aria-pressed', String(state.selected.includes(id)));
        eye.textContent = isHidden ? 'Show' : 'Hide';
        eye.setAttribute('aria-label', `${isHidden ? 'Show' : 'Hide'} ${partOf(id).name}`);
        element.classList.toggle('off', isHidden && !axisOf(state.view));
      },
    };
  }

  for (const button of views) button.addEventListener('click', () => openView(button.dataset.view as View));
  $('names').addEventListener('click', () => update({ names: !state.names }));
  slider.addEventListener('input', () => {
    const value = Number(slider.value);
    update(axisOf(state.view) ? { cut: value } : { skin: value }, { animate: false });
  });
  $('back').addEventListener('click', () => goTo(step! - 1));
  $('next').addEventListener('click', () => {
    if (step === undefined) goTo(0);
    else if (step < TOUR.length - 1) goTo(step + 1);
    else {
      step = undefined;
      update({ selected: [] });
    }
  });

  viewer.warmUp();
  // Everyone recognizes a body from the front. So start there, and walk around it to the kidneys.
  update({ view: 'whole', skin: 1 }, { animate: false, shot: SHOTS.whole });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) goTo(0);
  else setTimeout(() => { if (step === 0) goTo(0); }, OPENING_MS);
  $('loading').hidden = true;
}
