import { CUT_ONLY_PARTS, PARTS, PART_IDS, type PartId } from './anatomy/parts';
import { AXES, axisOf, type View } from './scene/cut';
import { SHOTS, Viewer, type ViewState } from './scene/viewer';
import { GUIDES, type GuideId } from './tour';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CUT_WORDS = { side: ['midline', 'outward'], front: ['back', 'front'], top: ['low', 'high'] } as const;
/** Toggle buttons by element id, and the setting each one flips. */
const TOGGLES = { breath: 'breath', drains: 'drains', names: 'labels' } as const;
/** The mouth starts hidden among the air shapes, because it covers the nose from below. */
const HIDDEN_AT_FIRST: ReadonlySet<PartId> = new Set(['mouth']);

export function start() {
  const slider = $<HTMLInputElement>('slider');
  const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const guides = [...document.querySelectorAll<HTMLButtonElement>('[data-guide]')];
  let guide: GuideId = 'nose';
  let step: number | undefined = 0;
  let state: ViewState = { view: 'side', cut: AXES.side.start, face: 1, breath: false, drains: false, labels: true, hidden: HIDDEN_AT_FIRST };

  let viewer: Viewer;
  try {
    viewer = new Viewer($<HTMLCanvasElement>('scene'), $('labels'), pick);
  } catch (error) {
    $('loading').textContent = 'This page needs WebGL, which your browser could not start.';
    throw error;
  }

  const rows = PART_IDS.map(partRow);
  $('parts').append(...rows.map((row) => row.element));

  function update(change: Partial<ViewState>, animate = false) {
    state = { ...state, ...change };
    viewer.show(state, animate);
    render();
  }

  function pick(id: PartId | undefined) {
    if (!id && !state.selected) return;
    step = undefined;
    update({ selected: id === state.selected ? undefined : id });
  }

  function openView(view: View) {
    const axis = axisOf(view);
    step = undefined;
    update({ view, cut: axis ? AXES[axis].start : 0, face: view === 'air' ? 0.35 : 1, ...(view === 'face' && { breath: false, drains: false, selected: undefined }) }, true);
    viewer.frame(SHOTS[view]);
  }

  function goTo(index: number, atOnce = false) {
    step = index;
    const { view, cut, face = 1, breath = false, drains = false, selected, shot } = GUIDES[guide][index];
    const axis = axisOf(view);
    update({ view, cut: cut ?? (axis ? AXES[axis].start : 0), face, breath, drains, selected, hidden: HIDDEN_AT_FIRST }, !atOnce);
    viewer.frame(shot ?? SHOTS[view], atOnce);
  }

  function openGuide(id: GuideId) {
    guide = id;
    goTo(0);
  }

  function render() {
    const { view, cut, face, selected } = state;
    const axis = axisOf(view);
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    for (const [id, key] of Object.entries(TOGGLES)) $(id).setAttribute('aria-pressed', String(state[key]));

    const [min, max, value] = axis ? [AXES[axis].min, AXES[axis].max, cut] : [0, 1, face];
    Object.assign(slider, { min, max, step: axis ? 0.1 : 0.01, value });
    const [low, high] = axis ? CUT_WORDS[axis] : ['no skin', 'solid'];
    $('slider-name').textContent = axis ? 'Move the cut' : 'Face';
    $('slider-low').textContent = low;
    $('slider-high').textContent = high;

    const touring = step !== undefined;
    const tour = GUIDES[guide];
    for (const button of guides) button.setAttribute('aria-pressed', String(touring && button.dataset.guide === guide));
    const card = touring ? tour[step!] : selected ? { title: PARTS[selected].name, text: PARTS[selected].text } : { title: 'Look around', text: 'Drag to turn, pinch or scroll to zoom, and tap any part to learn what it is.' };
    $('card-title').textContent = card.title;
    $('card-text').textContent = card.text;
    $('step').textContent = touring ? `${step! + 1} of ${tour.length}` : selected ? 'Selected part' : 'Explore';
    $('back').hidden = !touring || step === 0;
    $('next').textContent = !touring ? 'Restart the guide' : step! < tour.length - 1 ? 'Next' : guide === 'nose' ? 'On to the sinuses' : 'Explore freely';

    // Cuts show everything they pass through, so hiding parts only makes sense for whole shapes.
    $('parts').classList.toggle('can-hide', !axis);
    for (const row of rows) row.render();
  }

  function partRow(id: PartId) {
    const element = document.createElement('li');
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'name';
    name.style.setProperty('--dot', PARTS[id].color);
    name.textContent = PARTS[id].name;
    name.addEventListener('click', () => {
      // Go to a view that shows the part. With a solid face, nothing inside is visible.
      if (CUT_ONLY_PARTS.includes(id) && !axisOf(state.view)) openView('side');
      else if (state.view === 'face' && state.face === 1) openView('air');
      pick(id);
    });
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'eye';
    eye.addEventListener('click', () => {
      const hidden = new Set(state.hidden);
      if (!hidden.delete(id)) hidden.add(id);
      update({ hidden });
    });
    element.append(name);
    if (!CUT_ONLY_PARTS.includes(id)) element.append(eye);
    return {
      element,
      render() {
        const isHidden = state.hidden.has(id);
        name.setAttribute('aria-pressed', String(state.selected === id));
        eye.textContent = isHidden ? 'Show' : 'Hide';
        eye.setAttribute('aria-label', `${isHidden ? 'Show' : 'Hide'} ${PARTS[id].name}`);
        element.classList.toggle('off', isHidden && !axisOf(state.view));
      },
    };
  }

  for (const button of guides) button.addEventListener('click', () => openGuide(button.dataset.guide as GuideId));
  for (const button of views) button.addEventListener('click', () => openView(button.dataset.view as View));
  for (const [id, key] of Object.entries(TOGGLES))
    $(id).addEventListener('click', () => {
      // Dots inside a solid head cannot be seen.
      if (key !== 'labels' && state.view === 'face' && state.face === 1) openView('air');
      update({ [key]: !state[key] });
    });
  slider.addEventListener('input', () => {
    const value = Number(slider.value);
    update(axisOf(state.view) ? { cut: value } : { face: value });
  });
  $('back').addEventListener('click', () => goTo(step! - 1));
  $('next').addEventListener('click', () => {
    if (step === undefined) goTo(0);
    else if (step < GUIDES[guide].length - 1) goTo(step + 1);
    else if (guide === 'nose') openGuide('sinuses');
    else {
      step = undefined;
      update({ selected: undefined });
    }
  });

  goTo(0, true);
  $('loading').hidden = true;
}
