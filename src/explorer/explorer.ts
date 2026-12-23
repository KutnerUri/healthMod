/** Runs the interface in Explorer.astro: guide, view buttons, slider and menu. See README.md for how to use it. */

/** One step of a guide. Each sentence has its own job and its own place on the page. */
export interface Card {
  title: string;
  /** What you are looking at, if the usual line for the view does not say enough. */
  look?: string;
  /** What is there, or what happens. */
  text: string;
  /** Something extra that is good to know. */
  note?: string;
}

export interface PartInfo<Part extends string> {
  id: Part;
  name: string;
  /** The first sentence says what it is. The others are shown as extra. */
  text: string;
  color: string;
  /** Heading in the menu. Parts with the same heading are listed together. */
  group?: string;
  /** False for a part that can never be hidden on its own. */
  canHide?: boolean;
}

/** What the model shows now. */
export interface Showing<View extends string, Part extends string> {
  view: View;
  /** Differs from what the step asked for, apart from the camera. */
  isMoved: boolean;
  /** `low` and `high` say what the two ends mean, `label` what the slider does. */
  slider: { min: number; max: number; step: number; value: number; low: string; high: string; label: string };
  /** On or off, by the ids given to Explorer.astro. */
  toggles: Readonly<Record<string, boolean>>;
  /** The value of each setting given to Explorer.astro. */
  settings?: Readonly<Record<string, string | undefined>>;
  /** What you are looking at now, if neither the step nor the view says it right. */
  look?: string;
  selected: readonly Part[];
  hidden: ReadonlySet<Part>;
  /** Whether hiding parts makes sense in this view. */
  canHide: boolean;
}

export interface ExplorerOptions<View extends string, Part extends string, Guide extends string> {
  /** By the ids given to Explorer.astro, in the order they follow each other. */
  guides: Readonly<Record<Guide, readonly Card[]>>;
  /** The card to choose a guide from. Needs `start` in Explorer.astro too. */
  start?: Card;
  /** What each view shows, in one line. */
  looks: Readonly<Record<View, string>>;
  parts: readonly PartInfo<Part>[];
  showing: () => Showing<View, Part>;
  /** Show this step. `atOnce` is true for the first one. */
  onStep: (guide: Guide, index: number, atOnce: boolean) => void;
  /** Show the picture for the start card. */
  onStart?: (atOnce: boolean) => void;
  /** The guide that a tap on this part opens while the start card shows. */
  guideFor?: (part: Part) => Guide | undefined;
  onView: (view: View) => void;
  /** Select this part, or go back to what the step had selected. */
  onPick: (part: Part | undefined) => void;
  onSlide: (value: number) => void;
  onToggle: (id: string) => void;
  onSet?: (id: string, value: string) => void;
  onHide: (part: Part, hide: boolean) => void;
  /** Chosen from the list: change to a view that shows it, if this one does not. */
  reveal?: (part: Part) => void;
}

/** Room taken by the controls that lie over the model, in pixels. */
export interface Insets { top: number; bottom: number; left: number }

/** Keep these in step with the media queries in Explorer.astro. */
const SHORT = '(max-height: 640px) and (min-width: 600px)';
const NARROW = '(max-width: 760px)';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const all = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(`.explorer [data-${name}]`)];
const press = (button: HTMLElement, isOn: boolean) => button.setAttribute('aria-pressed', String(isOn));

const partCard = ({ name, text }: PartInfo<string>): Card => {
  const end = text.indexOf('. ') + 1;
  return end ? { title: name, text: text.slice(0, end), note: text.slice(end + 1) } : { title: name, text };
};

export class Explorer<View extends string, Part extends string, Guide extends string> {
  readonly canvas = $<HTMLCanvasElement>('scene');
  /** Lies over the canvas, for name tags. Style them with the classes `tag`, `landmark` and `on`. */
  readonly labels = $('labels');

  private readonly slider = $<HTMLInputElement>('slider');
  private readonly names: Guide[];
  private guide: Guide;
  private step = 0;
  /** The start card shows, not a step. */
  private isAtStart = false;
  /** The part the visitor tapped. Its card covers the guide until it is closed. */
  private picked?: Part;
  /** The visitor turned the model or chose another view. */
  private isTurned = false;
  private readonly rows: (() => void)[];

  constructor(private readonly options: ExplorerOptions<View, Part, Guide>) {
    this.names = Object.keys(options.guides) as Guide[];
    this.guide = this.names[0];
    this.rows = options.parts.map((part) => this.addRow(part));

    for (const button of all('guide')) button.addEventListener('click', () => this.open(button.dataset.guide as Guide));
    for (const button of all('view')) button.addEventListener('click', () => {
      this.isTurned = true;
      options.onView(button.dataset.view as View);
      this.render();
    });
    for (const button of all('toggle')) button.addEventListener('click', () => { options.onToggle(button.dataset.toggle!); this.render(); });
    for (const button of all('setting')) button.addEventListener('click', () => {
      options.onSet?.(button.dataset.setting!, button.dataset.value!);
      this.render();
      // On a phone the menu covers the model.
      if (matchMedia(NARROW).matches) this.openMenu(false);
    });
    this.slider.addEventListener('input', () => { options.onSlide(Number(this.slider.value)); this.render(); });
    $('menu-button').addEventListener('click', () => this.openMenu(!!$('menu').hidden));
    $('menu-close').addEventListener('click', () => this.openMenu(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.openMenu(false); });
    $('back').addEventListener('click', () => (this.step ? this.goTo(this.step - 1) : this.goToStart()));
    document.getElementById('to-start')?.addEventListener('click', () => this.goToStart());
    $('return').addEventListener('click', () => (this.isAtStart ? this.goToStart() : this.goTo(this.step)));
    $('next').addEventListener('click', () => this.next());
  }

  /** Shows the start card or the first step, and takes the loading message away. Call it once the model is ready. */
  start() {
    if (this.options.start) this.goToStart(true);
    else this.goTo(0, true);
    $('loading').hidden = true;
  }

  /** Says why there is no model. */
  fail(message: string) {
    $('loading').textContent = message;
  }

  /** Call when the visitor turns or zooms the model. */
  turned() {
    if (this.isTurned) return;
    this.isTurned = true;
    this.render();
  }

  /** Call when `showing` has something new to say by itself. */
  refresh() {
    this.render();
  }

  /** Call when the visitor taps a part, or nothing. Tapping the same part again closes its card. */
  pick(part: Part | undefined) {
    if (!part && !this.picked) return;
    const guide = part && this.isAtStart && !this.picked && this.options.guideFor?.(part);
    if (guide) return this.open(guide);
    this.picked = part === this.picked ? undefined : part;
    this.options.onPick(this.picked);
    this.render();
  }

  /** Center the model in what is left. */
  insets(): Insets {
    const stage = this.canvas.getBoundingClientRect();
    const top = $('top').getBoundingClientRect().bottom - stage.top;
    const guide = $('bottom').getBoundingClientRect();
    // On a short screen the guide stands beside the model instead of under it.
    return matchMedia(SHORT).matches ? { top, bottom: 0, left: guide.right - stage.left } : { top, bottom: stage.bottom - guide.top, left: 0 };
  }

  private goTo(index: number, atOnce = false) {
    this.step = index;
    this.change(false, () => this.options.onStep(this.guide, index, atOnce));
  }

  private goToStart(atOnce = false) {
    this.change(true, () => this.options.onStart?.(atOnce));
  }

  private change(isAtStart: boolean, show: () => void) {
    const { activeElement } = document;
    this.isAtStart = isAtStart;
    this.picked = undefined;
    this.isTurned = false;
    show();
    this.render();
    // The button that was pressed may be gone now, so keep the keyboard on the card.
    if (activeElement instanceof HTMLElement && $('card').contains(activeElement) && !activeElement.checkVisibility()) {
      (isAtStart ? $('choices').querySelector('button')! : $('next')).focus();
    }
  }

  private open(guide: Guide) {
    this.guide = guide;
    this.goTo(0);
  }

  private next() {
    if (this.picked) this.pick(undefined);
    else if (this.step < this.options.guides[this.guide].length - 1) this.goTo(this.step + 1);
    else if (this.options.start) this.goToStart();
    else this.open(this.following ?? this.names[0]);
  }

  /** The guide after this one. */
  private get following(): Guide | undefined {
    return this.names[this.names.indexOf(this.guide) + 1];
  }

  private render() {
    const { options, step, guide, picked, isAtStart } = this;
    const steps = options.guides[guide];
    const current: Card = isAtStart ? options.start! : steps[step];
    const { view, isMoved, slider, toggles, settings, look, canHide } = options.showing();

    for (const button of all('view')) press(button, button.dataset.view === view);
    for (const button of all('guide')) if (!options.start) press(button, button.dataset.guide === guide);
    for (const button of all('toggle')) press(button, toggles[button.dataset.toggle!]);
    for (const button of all('setting')) press(button, settings?.[button.dataset.setting!] === button.dataset.value);
    $('look').textContent = look ?? ((!isMoved && current.look) || options.looks[view]);

    const { low, high, label, ...range } = slider;
    Object.assign(this.slider, { min: range.min, max: range.max, step: range.step, value: range.value });
    this.slider.setAttribute('aria-label', label);
    $('slider-low').textContent = low;
    $('slider-high').textContent = high;

    const card = picked ? partCard(options.parts.find(({ id }) => id === picked)!) : current;
    $('card').classList.toggle('start', isAtStart);
    $('card').classList.toggle('part', !!picked);
    $('card-title').textContent = card.title;
    $('card-text').textContent = card.text;
    $('card-note').textContent = card.note ?? '';
    $('step').textContent = `${options.start ? `${this.nameOf(guide)}, ` : ''}${step + 1} of ${steps.length}`;
    $('progress').style.setProperty('--done', String((step + 1) / steps.length));
    $('back').hidden = !!picked;
    $('back').toggleAttribute('disabled', step === 0 && !options.start);
    $('next').textContent = picked ? (isAtStart ? 'Back to the start' : 'Back to the guide') : step < steps.length - 1 ? 'Next' : options.start ? 'Choose another' : this.following ? `On to ${this.nameOf(this.following).replace(/^./, (first) => first.toLowerCase())}` : 'Start over';
    $('return').textContent = isAtStart ? 'Back to the start' : 'Back to this step’s view';
    $('return').hidden = !!picked || !(isMoved || this.isTurned);

    $('parts').classList.toggle('can-hide', canHide);
    for (const row of this.rows) row();
  }

  private nameOf(guide: Guide) {
    const button = all('guide').find(({ dataset }) => dataset.guide === guide);
    return (button?.querySelector('strong') ?? button)?.textContent ?? guide;
  }

  /** Adds a part to the menu, and returns what brings its row up to date. */
  private addRow({ id, name, color, group = 'Parts', canHide = true }: PartInfo<Part>) {
    const button = (className: string, text: string, onClick: () => void) => {
      const made = document.createElement('button');
      made.type = 'button';
      made.className = className;
      made.textContent = text;
      made.addEventListener('click', onClick);
      return made;
    };
    const { options } = this;
    const row = document.createElement('li');
    const main = button('name', name, () => {
      options.reveal?.(id);
      this.pick(id);
      // On a phone the menu covers the model.
      if (matchMedia(NARROW).matches) this.openMenu(false);
    });
    main.style.setProperty('--dot', color);
    const eye = button('eye', '', () => { options.onHide(id, !options.showing().hidden.has(id)); this.render(); });
    row.append(main);
    if (canHide) row.append(eye);
    this.listFor(group).append(row);

    return () => {
      const { selected, hidden, canHide: canHideNow } = options.showing();
      const isHidden = hidden.has(id);
      press(main, selected.includes(id));
      eye.textContent = isHidden ? 'Show' : 'Hide';
      eye.setAttribute('aria-label', `${isHidden ? 'Show' : 'Hide'} ${name}`);
      row.classList.toggle('off', isHidden && canHideNow);
    };
  }

  private listFor(group: string) {
    const lists = [...$('parts').querySelectorAll('ul')];
    const found = lists.find((list) => list.dataset.group === group);
    if (found) return found;
    const heading = document.createElement('h2');
    heading.textContent = group;
    const list = document.createElement('ul');
    list.dataset.group = group;
    $('parts').append(heading, list);
    return list;
  }

  private openMenu(open: boolean) {
    if (!open && $('menu').contains(document.activeElement)) $('menu-button').focus();
    $('menu').hidden = !open;
    $('menu-button').setAttribute('aria-expanded', String(open));
    if (open) $('menu-close').focus();
  }
}
