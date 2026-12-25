/** Wires controls and readouts to the Sim. */
import { PMOL_PER_UU_INSULIN } from '../body/params';
import { Sim } from '../sim/store';
import { mountChart } from './chart';
import { mountDiagram } from './diagram';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

const DRINKS = [25, 50, 75, 100];

export function start() {
  const sim = new Sim();
  (window as any).sim = sim; // handy for poking at the model from devtools

  mountDiagram($('#diagram'), sim);
  mountChart($('#chart'), sim);

  for (const g of DRINKS) {
    const b = button(`<span class="emoji">🥤</span><span>${g} g</span>`, () => {
      sim.drink(g);
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    });
    b.title = `${g} g glucose dissolved in water`;
    $('#drinks').append(b);
  }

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
  for (const [label, min] of [['+1 h', 60], ['+8 h', 480], ['+24 h', 1440]] as const) {
    $('#skips').append(button(label, () => sim.skip(min)));
  }
  $('#reset').addEventListener('click', () => sim.reset());

  const clock = $('#clock'), fasting = $('#fasting'), bgEl = $('#bg'), bgTag = $('#bg-tag'), insEl = $('#ins'),
    ffaEl = $('#ffa'), ketEl = $('#ket'), caption = $('#caption');
  const fuelBar = energyBar('fuel', { glucose: 'glucose', fat: 'fat', ketone: 'ketones', protein: 'protein' });
  const originBar = energyBar('origin', { carbs: 'carbs', fat: 'fat', protein: 'protein' });

  function sync() {
    const t = sim.clockMinute;
    const day = Math.floor(t / 1440) + 1;
    const hh = Math.floor((t % 1440) / 60), mm = Math.floor(t % 60);
    clock.textContent = `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    fasting.textContent = `fasting ${Math.floor(sim.fastingHours)} h`;

    const s = sim.body.snapshot();
    const bg = s.glucoseMgPerDl;
    bgEl.textContent = String(Math.round(bg));
    const [tag, cls] = bg < 65 ? ['low', 'low'] : bg <= 140 ? ['normal', 'ok'] : bg <= 180 ? ['high', 'high'] : ['very high', 'danger'];
    bgTag.textContent = tag;
    bgTag.className = `tag ${cls}`;
    insEl.textContent = (s.insulinPmolPerL / PMOL_PER_UU_INSULIN).toFixed(0);
    ffaEl.textContent = s.fattyAcidsMmolPerL.toFixed(2);
    ketEl.textContent = s.ketonesMmolPerL.toFixed(1);
    caption.textContent = explain(sim);

    fuelBar(sim.flows.fuel);
    originBar(sim.flows.origin);

    for (const b of speedButtons) {
      const v = Number(b.dataset.speed);
      b.classList.toggle('on', v === 0 ? !sim.playing : sim.playing && sim.speed === v);
    }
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

/** One short line on what is happening right now. */
/**
 * A stacked bar of energy shares with a text line under it. Negative parts (carbohydrate
 * origin can dip just below zero in a long fast) are shown as 0.
 */
function energyBar<K extends string>(id: string, labels: Record<K, string>) {
  const keys = Object.keys(labels) as K[];
  const parts = keys.map((k) => [k, $(`#${id}-${k}`)] as const);
  const text = $(`#${id}-text`);
  return (kcal: Record<K, number>) => {
    const all = keys.reduce((a, k) => a + Math.max(0, kcal[k]), 0);
    if (all <= 0) return;
    const share = (k: K) => Math.max(0, kcal[k]) / all;
    for (const [k, el] of parts) el.style.width = `${100 * share(k)}%`;
    text.textContent = [...keys].sort((a, b) => share(b) - share(a)).map((k) => `${labels[k]} ${Math.round(100 * share(k))}%`).join(' · ');
  };
}

function explain(sim: Sim): string {
  const s = sim.body.snapshot();
  const f = sim.flows;
  const bg = s.glucoseMgPerDl;
  const insulinUU = s.insulinPmolPerL / PMOL_PER_UU_INSULIN;
  if (sim.skipUntil !== null) return 'Fast-forwarding…';
  if (f.fatFromGlucose > 0.005) return 'Glycogen stores are full, so the liver turns the extra glucose into fat.';
  if (f.bloodToUrine > 0.01) return 'Above ~180 mg/dL the kidneys stop holding glucose back: it spills into urine.';
  if (f.gutToLiver > 0.15 && insulinUU > 15) return 'Insulin opens muscle and other cells to glucose and tells fat cells to stop releasing fat.';
  if (f.gutToLiver > 0.05) return 'Glucose from the gut goes to the liver first, which keeps some, then into the blood.';
  if (insulinUU > 12) return 'Insulin is still up: fat release stays low while the last of the glucose is cleared.';
  if (s.ketonesMmolPerL > 0.8) return 'Running on fat: the liver turns fatty acids into ketones, and the brain starts using them.';
  if (s.liverGlycogenG < 15) return 'Liver glycogen is nearly gone: almost all glucose is now made new, from protein and glycerol.';
  if (bg < 85 && s.fattyAcidsMmolPerL > 0.65) return 'Insulin is falling, so fat cells release more fatty acids for fuel.';
  return 'Between meals: the liver releases stored and newly made glucose to keep the blood steady.';
}

function button(html: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = html;
  b.addEventListener('click', onClick);
  return b;
}
