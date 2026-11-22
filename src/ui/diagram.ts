/**
 * Body flow diagram: organs as nodes, flows as particle streams whose density follows the
 * model's fluxes. Pure view: reads a Sim, never changes it.
 */
import type { Sim } from '../sim/store';
import type { Flux } from '../sim/model';
import { liverMax, muscleMax } from '../sim/model';

const NS = 'http://www.w3.org/2000/svg';

type Kind = 'sugar' | 'fat' | 'ketone';

interface Edge {
  id: string;
  d: string;
  kind: Kind;
  rate: (f: Flux) => number; // g/min
}

interface Node {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tank?: boolean;
}

const NODES: Node[] = [
  { id: 'gut', label: 'Gut', x: 70, y: 62, w: 96, h: 56 },
  { id: 'brain', label: 'Brain', x: 290, y: 62, w: 96, h: 56 },
  { id: 'liver', label: 'Liver', x: 70, y: 212, w: 96, h: 84, tank: true },
  { id: 'muscle', label: 'Muscle', x: 290, y: 212, w: 96, h: 84, tank: true },
  { id: 'fat', label: 'Fat', x: 110, y: 352, w: 96, h: 56 },
  { id: 'kidney', label: 'Kidney', x: 290, y: 352, w: 96, h: 56 },
];

const BLOOD = { x: 180, y: 212, r: 44 };

const EDGES: Edge[] = [
  { id: 'portal', kind: 'sugar', d: 'M70 92 L70 168', rate: (f) => f.absorbGlucose + f.absorbFructose },
  { id: 'liverOut', kind: 'sugar', d: 'M120 204 L136 204', rate: (f) => f.liverOut },
  { id: 'brain', kind: 'sugar', d: 'M200 172 Q230 110 250 92', rate: (f) => f.toBrain },
  { id: 'muscle', kind: 'sugar', d: 'M224 204 L240 204', rate: (f) => f.toMuscleInsulin + f.toMuscleExercise },
  { id: 'fatIn', kind: 'sugar', d: 'M162 252 Q148 290 128 322', rate: (f) => f.toFatCells },
  { id: 'kidney', kind: 'sugar', d: 'M208 246 Q250 290 266 322', rate: (f) => f.kidneyLoss },
  { id: 'dietFat', kind: 'fat', d: 'M28 92 Q10 220 64 330', rate: (f) => f.dietFatToStore },
  { id: 'dnl', kind: 'fat', d: 'M84 256 L96 322', rate: (f) => f.denovoLipogenesis },
  { id: 'fatBurn', kind: 'fat', d: 'M160 352 Q250 380 300 256', rate: (f) => f.fatBurn },
  { id: 'ketone', kind: 'ketone', d: 'M100 170 Q170 40 240 62', rate: (f) => f.ketoneMaking * 6 },
];

const COLOR: Record<Kind, string> = { sugar: 'var(--sugar)', fat: 'var(--fat)', ketone: 'var(--ketone)' };

interface Particle {
  el: SVGCircleElement;
  path: SVGPathElement;
  len: number;
  p: number;
  speed: number;
}

export function mountDiagram(host: HTMLElement, sim: Sim) {
  const svg = el('svg', { viewBox: '0 0 360 400', class: 'diagram', role: 'img', 'aria-label': 'Body flow diagram' });
  host.append(svg);

  const edgeLayer = el('g', {});
  const nodeLayer = el('g', {});
  const particleLayer = el('g', {});
  svg.append(edgeLayer, nodeLayer, particleLayer);

  const paths = new Map<string, SVGPathElement>();
  for (const e of EDGES) {
    const path = el('path', { d: e.d, class: `edge edge-${e.kind}` }) as SVGPathElement;
    edgeLayer.append(path);
    paths.set(e.id, path);
  }

  // --- nodes ---
  const fills = new Map<string, SVGRectElement>();
  const values = new Map<string, SVGTextElement>();
  const gates = new Map<string, SVGRectElement>();
  const boxes = new Map<string, SVGRectElement>();
  for (const n of NODES) {
    const g = el('g', { transform: `translate(${n.x - n.w / 2} ${n.y - n.h / 2})`, class: `node node-${n.id}` });
    const gate = el('rect', { x: -3, y: -3, width: n.w + 6, height: n.h + 6, rx: 15, class: 'gate' }) as SVGRectElement;
    const box = el('rect', { width: n.w, height: n.h, rx: 12, class: 'box' }) as SVGRectElement;
    g.append(gate, box);
    if (n.tank) {
      const tankH = n.h - 30;
      g.append(el('rect', { x: 10, y: 24, width: n.w - 20, height: tankH, rx: 5, class: 'tank' }));
      const fill = el('rect', { x: 10, y: 24 + tankH, width: n.w - 20, height: 0, rx: 5, class: 'tank-fill' }) as SVGRectElement;
      fill.dataset.top = String(24);
      fill.dataset.h = String(tankH);
      g.append(fill);
      fills.set(n.id, fill);
    }
    const label = el('text', { x: 10, y: 17, class: 'node-label' });
    label.textContent = n.label;
    const value = el('text', { x: n.w - 10, y: 17, class: 'node-value', 'text-anchor': 'end' }) as SVGTextElement;
    if (!n.tank) value.setAttribute('y', String(n.h - 14)), value.setAttribute('x', '10'), value.setAttribute('text-anchor', 'start');
    g.append(label, value);
    nodeLayer.append(g);
    values.set(n.id, value);
    gates.set(n.id, gate);
    boxes.set(n.id, box);
  }

  // --- blood ---
  const blood = el('g', { transform: `translate(${BLOOD.x} ${BLOOD.y})`, class: 'blood' });
  const bloodCircle = el('circle', { r: BLOOD.r, class: 'blood-circle' }) as SVGCircleElement;
  const bloodLabel = el('text', { y: -8, class: 'node-label', 'text-anchor': 'middle' });
  bloodLabel.textContent = 'Blood';
  const bloodValue = el('text', { y: 14, class: 'blood-value', 'text-anchor': 'middle' }) as SVGTextElement;
  const insulinRing = el('g', { class: 'insulin-ring' });
  const keys: SVGCircleElement[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const k = el('circle', { cx: Math.cos(a) * (BLOOD.r + 7), cy: Math.sin(a) * (BLOOD.r + 7), r: 2.6, class: 'insulin-dot' }) as SVGCircleElement;
    insulinRing.append(k);
    keys.push(k);
  }
  blood.append(bloodCircle, insulinRing, bloodLabel, bloodValue);
  nodeLayer.append(blood);

  // --- particles ---
  const particles: Particle[] = [];
  const spawnAcc = new Map<string, number>();
  let last = performance.now();
  let spin = 0;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const moving = sim.playing || sim.skipUntil !== null;
    const f = sim.flux;

    if (moving) {
      for (const e of EDGES) {
        const rate = e.rate(f);
        // visual density: sqrt keeps small flows visible and big flows from flooding
        const perSec = rate <= 0.002 ? 0 : Math.min(30, 9 * Math.sqrt(rate * 10));
        const acc = (spawnAcc.get(e.id) ?? Math.random()) + perSec * dt;
        const n = Math.floor(acc);
        spawnAcc.set(e.id, acc - n);
        for (let i = 0; i < n; i++) spawn(e);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      if (moving) pt.p += dt * pt.speed;
      if (pt.p >= 1) {
        pt.el.remove();
        particles.splice(i, 1);
        continue;
      }
      const at = pt.path.getPointAtLength(pt.p * pt.len);
      pt.el.setAttribute('cx', at.x.toFixed(1));
      pt.el.setAttribute('cy', at.y.toFixed(1));
      pt.el.setAttribute('opacity', String(Math.min(1, pt.p * 6, (1 - pt.p) * 6)));
    }

    // edges light up with their flow
    for (const e of EDGES) {
      const on = e.rate(f) > 0.002;
      paths.get(e.id)!.classList.toggle('active', on);
    }

    // insulin: dots around the blood + glowing "doors" on cells that respond to it
    const s = sim.state;
    const nKeys = Math.round(Math.min(24, s.insulin / 3.5));
    if (moving) spin += dt * 0.4;
    insulinRing.setAttribute('transform', `rotate(${(spin * 57.3) % 360})`);
    // spread the lit dots evenly around the ring
    keys.forEach((k, i) => k.classList.toggle('on', Math.floor(((i + 1) * nKeys) / 24) !== Math.floor((i * nKeys) / 24)));
    const gateOpacity = Math.min(1, s.insulinAction / 35);
    for (const id of ['muscle', 'fat', 'liver']) gates.get(id)!.style.opacity = String(gateOpacity);
    const exercising = s.activity !== 'rest';
    boxes.get('muscle')!.classList.toggle('working', exercising);
    gates.get('kidney')!.style.opacity = '0';
    boxes.get('kidney')!.classList.toggle('alarm', f.kidneyLoss > 0.003);

    // tanks & values
    setTank('liver', s.liverGlycogen / liverMax());
    setTank('muscle', s.muscleGlycogen / muscleMax(sim.params));
    values.get('liver')!.textContent = `${Math.round(s.liverGlycogen)} g`;
    values.get('muscle')!.textContent = `${Math.round(s.muscleGlycogen)} g`;
    const inGut = s.meals.reduce((a, m) => a + m.stomachCarb + m.gutCarb, 0);
    values.get('gut')!.textContent = inGut > 0.5 ? `${Math.round(inGut)} g carbs` : s.gutFat > 0.5 ? `${Math.round(s.gutFat)} g fat` : 'empty';
    const fatDelta = s.fatG - 15000;
    values.get('fat')!.textContent = `${fatDelta >= 0 ? '+' : '−'}${Math.abs(fatDelta).toFixed(0)} g`;
    values.get('brain')!.textContent = s.ketones > 0.5 ? `${Math.round(Math.min(65, 65 * s.ketones ** 1.5 / (s.ketones ** 1.5 + 2 ** 1.5)))}% ketones` : 'on sugar';
    values.get('kidney')!.textContent = f.kidneyLoss > 0.003 ? 'leaking sugar' : 'holding';

    const bg = sim.bg;
    bloodValue.textContent = `${Math.round(bg)}`;
    bloodCircle.style.setProperty('--sat', String(Math.min(1, Math.max(0, (bg - 60) / 200))));
    bloodCircle.classList.toggle('high', bg > 180);
    bloodCircle.classList.toggle('low', bg < 65);

    requestAnimationFrame(frame);
  }

  function setTank(id: string, frac: number) {
    const r = fills.get(id)!;
    const top = Number(r.dataset.top), h = Number(r.dataset.h);
    const fh = Math.max(0, Math.min(1, frac)) * h;
    r.setAttribute('y', String(top + h - fh));
    r.setAttribute('height', String(fh));
  }

  function spawn(e: Edge) {
    const path = paths.get(e.id)!;
    const c = el('circle', { r: e.kind === 'sugar' ? 3 : 3.4, fill: COLOR[e.kind] }) as SVGCircleElement;
    particleLayer.append(c);
    const len = path.getTotalLength();
    particles.push({ el: c, path, len, p: 0, speed: (70 + Math.random() * 25) / len }); // px per second
  }

  requestAnimationFrame(frame);
}

function el(tag: string, attrs: Record<string, string | number>) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e as SVGElement & { dataset: DOMStringMap };
}
