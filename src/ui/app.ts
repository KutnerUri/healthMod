/** Wires controls and readouts to the Sim. */
import { ACTIVITIES, FOODS, type ActivityId, type Profile } from '../sim/model';
import { Sim } from '../sim/store';
import { mountDiagram } from './diagram';
import { mountChart } from './chart';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

export function start() {
  const sim = new Sim();
  (window as any).sim = sim; // handy for poking at the model from devtools

  mountDiagram($('#diagram'), sim);
  mountChart($('#chart'), sim);

  // --- food ---
  const foods = $('#foods');
  for (const f of FOODS) {
    const b = button(`<span class="emoji">${f.emoji}</span><span>${f.name}</span>`, () => {
      sim.eat(f);
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    });
    b.title = f.note;
    foods.append(b);
  }

  // --- activity ---
  const moves = $('#moves');
  const moveButtons = new Map<ActivityId, HTMLButtonElement>();
  for (const a of ACTIVITIES) {
    const b = button(`<span class="emoji">${a.emoji}</span><span>${a.name}</span>`, () => sim.move(a.id, a.emoji));
    moveButtons.set(a.id, b);
    moves.append(b);
  }

  // --- time ---
  const speeds: [string, number][] = [['⏸', 0], ['▶', 8], ['▶▶', 30], ['▶▶▶', 120]];
  const speedButtons: HTMLButtonElement[] = [];
  for (const [label, v] of speeds) {
    const b = button(label, () => {
      if (v === 0) sim.playing = false;
      else { sim.playing = true; sim.speed = v; }
      sync();
    });
    b.dataset.speed = String(v);
    speedButtons.push(b);
    $('#speeds').append(b);
  }
  for (const [label, min] of [['+1 h', 60], ['+8 h sleep', 480], ['+24 h', 1440]] as const) {
    $('#skips').append(button(label, () => sim.skip(min)));
  }

  // --- body ---
  const profileButtons = new Map<Profile, HTMLButtonElement>();
  for (const [p, label] of [['healthy', 'Healthy'], ['type2', 'Type 2'], ['type1', 'Type 1']] as const) {
    const b = button(label, () => sim.setProfile(p));
    profileButtons.set(p, b);
    $('#profiles').append(b);
  }
  const inject = $('#inject');
  inject.append(button('💉 Insulin 4 U', () => sim.inject(4)));
  $('#reset').addEventListener('click', () => sim.reset());
  const muscle = $<HTMLInputElement>('#muscle');
  muscle.addEventListener('input', () => sim.setMuscle(Number(muscle.value)));

  // --- readouts ---
  const clock = $('#clock'), bgEl = $('#bg'), bgTag = $('#bg-tag'), insEl = $('#ins'), ketEl = $('#ket'),
    caption = $('#caption'), kcal = $('#kcal'), muscleVal = $('#muscle-val');

  function sync() {
    const s = sim.state;
    const day = Math.floor(s.t / 1440) + 1;
    const hh = Math.floor((s.t % 1440) / 60), mm = s.t % 60;
    clock.textContent = `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    const bg = sim.bg;
    bgEl.textContent = String(Math.round(bg));
    const [tag, cls] = bg < 65 ? ['low', 'low'] : bg <= 140 ? ['normal', 'ok'] : bg <= 180 ? ['high', 'high'] : ['very high', 'danger'];
    bgTag.textContent = tag;
    bgTag.className = `tag ${cls}`;
    insEl.textContent = s.insulin.toFixed(0);
    ketEl.textContent = s.ketones.toFixed(1);
    kcal.textContent = `${Math.round(s.kcalIn)} kcal in · ${Math.round(s.kcalOut)} out`;
    caption.textContent = explain(sim);

    for (const [id, b] of moveButtons) b.classList.toggle('on', id === s.activity);
    for (const [p, b] of profileButtons) b.classList.toggle('on', p === sim.params.profile);
    for (const b of speedButtons) {
      const v = Number(b.dataset.speed);
      b.classList.toggle('on', v === 0 ? !sim.playing : sim.playing && sim.speed === v);
    }
    inject.hidden = sim.params.profile !== 'type1';
    muscleVal.textContent = `${sim.params.muscleKg} kg`;
    document.body.classList.toggle('skipping', sim.skipUntil !== null);
  }

  sim.subscribe(sync);
  sync();

  let last = performance.now();
  const loop = (now: number) => {
    sim.tick((now - last) / 1000);
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** One short line on what is going on right now: the "narrator" for a reel. */
function explain(sim: Sim): string {
  const s = sim.state, f = sim.flux, bg = sim.bg;
  const absorbing = f.absorbGlucose + f.absorbFructose;
  const exercising = s.activity !== 'rest';
  if (sim.skipUntil !== null) return 'Fast-forwarding…';
  if (f.kidneyLoss > 0.01) return 'Above ~180, kidneys stop holding sugar back: it spills into urine.';
  if (sim.params.profile === 'type1' && s.insulinAction < 2 && bg > 160)
    return 'No insulin: cells stay locked, and the liver keeps pouring out more sugar.';
  if (bg < 65) return 'Blood sugar is low: the liver is releasing every bit it can.';
  if (exercising && (s.activity === 'run' || s.activity === 'intense'))
    return 'Hard effort: muscles burn their own glycogen and pull sugar from blood, no insulin needed.';
  if (exercising) return 'Moving muscles pull sugar straight from the blood, no insulin needed.';
  if (f.denovoLipogenesis > 0.02) return 'Stores are full: the extra is being turned into fat.';
  if (absorbing > 0.15 && s.insulin > 20) return 'Insulin unlocks muscle, fat and liver cells to take the sugar in.';
  if (absorbing > 0.1) return 'Digesting: sugar is entering the blood via the liver.';
  if (s.ketones > 1) return 'Running on fat: the liver turns fat into ketones, and the brain uses them.';
  if (s.liverGlycogen < 10) return 'Liver sugar store is empty: it now makes new sugar and burns fat.';
  if (s.gutFat > 3 && absorbing < 0.05) return 'Fat is absorbed slowly and barely moves blood sugar.';
  if (s.insulin > 15) return 'Insulin is still up, mopping up the last of the meal.';
  return 'Between meals: the liver drip-feeds stored sugar to keep blood steady.';
}

function button(html: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = html;
  b.addEventListener('click', onClick);
  return b;
}
