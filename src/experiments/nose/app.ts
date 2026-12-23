import { CUT_ONLY_PARTS, PARTS, PART_IDS, type PartId } from './anatomy/parts';
import { AXES, axisOf, type View } from './scene/cut';
import { SHOTS, Viewer, type ViewState } from './scene/viewer';
import { GUIDES, LOOK, type GuideId } from './tour';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** What the ends of the slider mean: [bottom, top]. */
const CUT_WORDS = { side: ['middle', 'outer'], front: ['back', 'front'], top: ['low', 'high'] } as const;
/** Toggle buttons by element id, and the setting each one flips. */
const TOGGLES = { breath: 'breath', drains: 'drains', names: 'labels' } as const;
/** The mouth starts hidden among the air shapes, because it covers the nose from below. */
const HIDDEN_AT_FIRST: ReadonlySet<PartId> = new Set(['mouth']);
const GLASS = 0.35;
/** Keep in step with the same media query in pages/nose.astro. */
const SHORT = '(max-height: 640px) and (min-width: 600px)';

/** A part's first sentence says what it is. The others are extra. */
const partCard = (id: PartId) => {
  const { name, text } = PARTS[id];
  const end = text.indexOf('. ') + 1;
  return end ? { title: name, text: text.slice(0, end), note: text.slice(end + 1) } : { title: name, text, note: '' };
};

export function start() {
  const slider = $<HTMLInputElement>('slider');
  const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const guides = [...document.querySelectorAll<HTMLButtonElement>('[data-guide]')];
  let guide: GuideId = 'nose';
  let step = 0;
  /** The part the visitor tapped. Its card covers the guide until it is closed. */
  let picked: PartId | undefined;
  /** The visitor turned or zoomed away from the picture of this step. */
  let turned = false;
  let state: ViewState = { view: 'side', cut: AXES.side.start, face: 1, breath: false, drains: false, labels: true, hidden: HIDDEN_AT_FIRST };

  /** Room taken by the controls that lie over the scene. The model is centered in what is left. */
  const insets = () => {
    const stage = $('scene').getBoundingClientRect();
    const top = $('top').getBoundingClientRect().bottom - stage.top;
    const guide = $('bottom').getBoundingClientRect();
    // On a short screen the guide stands beside the model instead of under it.
    return matchMedia(SHORT).matches ? { top, bottom: 0, left: guide.right - stage.left } : { top, bottom: stage.bottom - guide.top, left: 0 };
  };

  let viewer: Viewer;
  try {
    viewer = new Viewer($<HTMLCanvasElement>('scene'), $('labels'), {
      insets,
      onPick: pick,
      onTurn: () => {
        if (turned) return;
        turned = true;
        render();
      },
    });
  } catch (error) {
    $('loading').textContent = 'This page needs WebGL, which your browser could not start.';
    throw error;
  }

  const rows = PART_IDS.map(partRow);
  $('parts').append(...rows.map((row) => row.element));

  const current = () => GUIDES[guide][step];
  /** The view, cut and skin that a step asks for. */
  function pose() {
    const { view, cut, face = 1 } = current();
    const axis = axisOf(view);
    return { view, cut: cut ?? (axis ? AXES[axis].start : 0), face };
  }

  function update(change: Partial<ViewState>, animate = false) {
    state = { ...state, ...change };
    viewer.show(state, animate);
    render();
  }

  function pick(id: PartId | undefined) {
    if (!id && !picked) return;
    picked = id === picked ? undefined : id;
    update({ selected: picked ?? current().selected });
  }

  function openView(view: View) {
    const axis = axisOf(view);
    turned = true;
    update({ view, cut: axis ? AXES[axis].start : 0, face: view === 'air' ? GLASS : 1 }, true);
    viewer.frame(SHOTS[view]);
  }

  function goTo(index: number, atOnce = false) {
    step = index;
    picked = undefined;
    turned = false;
    const { breath = false, drains = false, selected, view, shot } = current();
    update({ ...pose(), breath, drains, selected, hidden: HIDDEN_AT_FIRST }, !atOnce);
    viewer.frame(shot ?? SHOTS[view], atOnce);
  }

  function openGuide(id: GuideId) {
    guide = id;
    goTo(0);
  }

  function render() {
    const { view, cut, face } = state;
    const axis = axisOf(view);
    const wanted = pose();
    const isMoved = view !== wanted.view || cut !== wanted.cut || face !== wanted.face;
    const tour = GUIDES[guide];

    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    for (const button of guides) button.setAttribute('aria-pressed', String(button.dataset.guide === guide));
    for (const [id, key] of Object.entries(TOGGLES)) $(id).setAttribute('aria-pressed', String(state[key]));
    $('look').textContent = (!isMoved && current().look) || LOOK[view];

    const [min, max, value] = axis ? [AXES[axis].min, AXES[axis].max, cut] : [0, 1, face];
    Object.assign(slider, { min, max, step: axis ? 0.1 : 0.01, value });
    slider.setAttribute('aria-label', axis ? 'Move the cut' : 'How solid the skin is');
    const [low, high] = axis ? CUT_WORDS[axis] : ['clear', 'skin'];
    $('slider-low').textContent = low;
    $('slider-high').textContent = high;

    const card = picked ? partCard(picked) : current();
    $('card').classList.toggle('part', !!picked);
    $('card-title').textContent = card.title;
    $('card-text').textContent = card.text;
    $('card-note').textContent = card.note;
    $('step').textContent = `${step + 1} of ${tour.length}`;
    $('progress').style.setProperty('--done', String((step + 1) / tour.length));
    $('back').toggleAttribute('disabled', !picked && step === 0);
    $('back').hidden = !!picked;
    $('next').textContent = picked ? 'Back to the guide' : step < tour.length - 1 ? 'Next' : guide === 'nose' ? 'On to the sinuses' : 'Start over';
    $('return').hidden = !!picked || !(isMoved || turned);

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
      // On a phone the menu covers the model.
      if (matchMedia('(max-width: 760px)').matches) openMenu(false);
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

  function openMenu(open: boolean) {
    if (!open && $('menu').contains(document.activeElement)) $('menu-button').focus();
    $('menu').hidden = !open;
    $('menu-button').setAttribute('aria-expanded', String(open));
    if (open) $('menu-close').focus();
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
  $('menu-button').addEventListener('click', () => openMenu(!!$('menu').hidden));
  $('menu-close').addEventListener('click', () => openMenu(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openMenu(false); });
  $('back').addEventListener('click', () => goTo(step - 1));
  $('return').addEventListener('click', () => goTo(step));
  $('next').addEventListener('click', () => {
    if (picked) pick(undefined);
    else if (step < GUIDES[guide].length - 1) goTo(step + 1);
    else openGuide(guide === 'nose' ? 'sinuses' : 'nose');
  });

  goTo(0, true);
  $('loading').hidden = true;
}
