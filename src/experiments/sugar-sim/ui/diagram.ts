/**
 * Body flow diagram. Organs exchange with the blood (centre); only the portal vein
 * (gut → liver, pancreas → liver) bypasses it. Moving molecules show what flows:
 * hexagons = glucose, droplets = fat, diamonds = ketones, small dots = insulin.
 * Urine leaves through the bottom of the kidneys.
 * Pure view: reads a Sim, never changes it.
 */
import type { Flows, Sim } from '../sim/store';
import { basal, KCAL_PER_G_FAT, KCAL_PER_G_GLUCOSE, KCAL_PER_MMOL_KETONE, reference, stores } from '../body/params';

const NS = 'http://www.w3.org/2000/svg';
/** below this rate (g/min equivalent) a flow is not drawn */
const VISIBLE = 0.01;

type Kind = 'glucose' | 'fat' | 'ketone' | 'insulin';

interface NodeDef {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tank?: boolean;
}

const NODES: NodeDef[] = [
  { id: 'gut', label: 'Gut', x: 62, y: 56, w: 96, h: 52 },
  { id: 'pancreas', label: 'Pancreas', x: 170, y: 56, w: 88, h: 52 },
  { id: 'brain', label: 'Brain', x: 298, y: 56, w: 96, h: 52 },
  { id: 'liver', label: 'Liver', x: 62, y: 206, w: 96, h: 84, tank: true },
  { id: 'muscle', label: 'Muscle', x: 298, y: 206, w: 96, h: 84, tank: true },
  { id: 'fat', label: 'Fat', x: 62, y: 352, w: 96, h: 56 },
  { id: 'other', label: 'Other organs', x: 180, y: 352, w: 104, h: 56 },
  { id: 'kidney', label: 'Kidneys', x: 298, y: 352, w: 96, h: 56 },
];

const BLOOD = { x: 180, y: 206, r: 42 };

/** One drawn connection; flows on it run forward (from → to) or backward. */
interface Route { id: string; d: string }
const ROUTES: Route[] = [
  { id: 'portal', d: 'M62 82 L62 164' },
  { id: 'pancreas', d: 'M150 82 Q118 120 96 164' },
  { id: 'liver', d: 'M110 206 L138 206' },
  { id: 'brain', d: 'M200 169 Q228 118 262 82' },
  { id: 'muscle', d: 'M222 206 L250 206' },
  { id: 'fat', d: 'M150 236 Q110 280 82 324' },
  { id: 'other', d: 'M180 248 L180 324' },
  { id: 'kidney', d: 'M210 236 Q250 280 278 324' },
  { id: 'urine', d: 'M298 380 L298 414' },
];

interface Flow {
  route: string;
  kind: Kind;
  forward: boolean; // true: along the route's drawing direction
  lane: number; // sideways offset, px
  rate: (f: Flows) => number; // visual amount per minute, see `energy`
}

/**
 * Molecules are drawn by energy, not by weight: one glucose hexagon stands for the same
 * energy as one fat droplet or one ketone diamond. A gram of fat carries 2.5x the energy of a
 * gram of glucose, so drawing grams would make fat look less important than it is.
 * Units: kcal/min divided by 3.75, so glucose rates stay in g/min.
 */
const energy = {
  glucose: (g: number) => g,
  fat: (g: number) => (g * KCAL_PER_G_FAT) / KCAL_PER_G_GLUCOSE,
  ketone: (mmol: number) => (mmol * KCAL_PER_MMOL_KETONE) / KCAL_PER_G_GLUCOSE,
};

/** Insulin is a signal, not a fuel: drawn relative to overnight secretion, invisible below it. */
const insulinSignal = (f: Flows) => 0.02 * Math.max(0, f.pancreasToLiver / BASAL_SECRETION_PMOL_PER_MIN - 0.8) ** 2;
const BASAL_SECRETION_PMOL_PER_MIN = basal.Sb * reference.weightKg;

/** Fat tissue releases and re-stores at the same time; only the net movement is drawn. */
const fatNet = (f: Flows) => f.fatReleased - f.fatStored;

const FLOWS: Flow[] = [
  { route: 'portal', kind: 'glucose', forward: true, lane: 0, rate: (f) => energy.glucose(f.gutToLiver) },
  { route: 'pancreas', kind: 'insulin', forward: true, lane: 0, rate: insulinSignal },
  { route: 'liver', kind: 'glucose', forward: true, lane: -5, rate: (f) => energy.glucose(f.liverToBlood) },
  { route: 'liver', kind: 'ketone', forward: true, lane: 0, rate: (f) => energy.ketone(f.ketonesMade) },
  { route: 'liver', kind: 'fat', forward: false, lane: 5, rate: (f) => energy.fat(f.fatToLiver) },
  { route: 'brain', kind: 'glucose', forward: true, lane: -4, rate: (f) => energy.glucose(f.bloodToBrain) },
  { route: 'brain', kind: 'ketone', forward: true, lane: 4, rate: (f) => energy.ketone(f.ketonesToBrain) },
  { route: 'muscle', kind: 'glucose', forward: true, lane: -5, rate: (f) => energy.glucose(f.bloodToMuscle) },
  { route: 'muscle', kind: 'fat', forward: true, lane: 0, rate: (f) => energy.fat(f.fatToMuscle) },
  { route: 'muscle', kind: 'ketone', forward: true, lane: 5, rate: (f) => energy.ketone(f.ketonesToMuscle) },
  { route: 'fat', kind: 'fat', forward: false, lane: -3, rate: (f) => energy.fat(fatNet(f)) },
  { route: 'fat', kind: 'fat', forward: true, lane: -3, rate: (f) => energy.fat(-fatNet(f)) },
  { route: 'fat', kind: 'glucose', forward: true, lane: 5, rate: (f) => energy.glucose(f.bloodToFat) },
  { route: 'other', kind: 'glucose', forward: true, lane: -5, rate: (f) => energy.glucose(f.bloodToOther) },
  { route: 'other', kind: 'fat', forward: true, lane: 0, rate: (f) => energy.fat(f.fatToOther) },
  { route: 'other', kind: 'ketone', forward: true, lane: 5, rate: (f) => energy.ketone(f.ketonesToOther) },
  { route: 'kidney', kind: 'glucose', forward: true, lane: 0, rate: (f) => energy.glucose(f.bloodToUrine) },
  // urine leaves the body below the kidneys; glucose shows up there only above ~180 mg/dL
  { route: 'urine', kind: 'glucose', forward: true, lane: 0, rate: (f) => energy.glucose(f.bloodToUrine) },
];

interface Particle {
  el: SVGUseElement;
  flow: Flow;
  path: SVGPathElement;
  len: number;
  p: number;
  speed: number;
}

export function mountDiagram(host: HTMLElement, sim: Sim) {
  const svg = el('svg', { viewBox: '0 0 360 420', class: 'diagram', role: 'img', 'aria-label': 'How glucose, fat and ketones move between organs' });
  svg.innerHTML = `
    <defs>
      <symbol id="mol-glucose" viewBox="-5 -5 10 10" overflow="visible">
        <polygon points="0,-4.4 3.8,-2.2 3.8,2.2 0,4.4 -3.8,2.2 -3.8,-2.2" class="mol-glucose" />
      </symbol>
      <symbol id="mol-fat" viewBox="-5 -5 10 10" overflow="visible">
        <path d="M0,-4.6 C2.6,-1.4 3.6,0.6 3.6,1.6 A3.6,3.6 0 0 1 -3.6,1.6 C-3.6,0.6 -2.6,-1.4 0,-4.6 Z" class="mol-fat" />
      </symbol>
      <symbol id="mol-ketone" viewBox="-5 -5 10 10" overflow="visible">
        <polygon points="0,-3.8 3.2,0 0,3.8 -3.2,0" class="mol-ketone" />
      </symbol>
      <symbol id="mol-insulin" viewBox="-5 -5 10 10" overflow="visible">
        <circle r="2.2" class="mol-insulin" />
      </symbol>
      <pattern id="glycogen" width="9" height="8" patternUnits="userSpaceOnUse">
        <polygon points="4.5,0.6 8,2.4 8,5.6 4.5,7.4 1,5.6 1,2.4" class="glycogen-hex" />
      </pattern>
    </defs>`;
  host.append(svg);

  const routeLayer = el('g', {});
  const nodeLayer = el('g', {});
  const particleLayer = el('g', {});
  svg.append(routeLayer, nodeLayer, particleLayer);

  // lane paths: each flow gets its own path, offset sideways from the route's centre line
  const lanePaths = new Map<Flow, SVGPathElement>();
  const routeEls = new Map<string, SVGPathElement>();
  for (const r of ROUTES) {
    const base = el('path', { d: r.d, class: 'route' }) as SVGPathElement;
    routeLayer.append(base);
    routeEls.set(r.id, base);
  }
  for (const f of FLOWS) {
    const base = routeEls.get(f.route)!;
    const lane = el('path', { d: offsetPath(base, f.lane), fill: 'none', stroke: 'none' }) as SVGPathElement;
    routeLayer.append(lane);
    lanePaths.set(f, lane);
  }

  // --- nodes ---
  const fills = new Map<string, SVGRectElement>();
  const values = new Map<string, SVGTextElement>();
  const boxes = new Map<string, SVGRectElement>();
  const gates = new Map<string, SVGRectElement>();
  for (const n of NODES) {
    const g = el('g', { transform: `translate(${n.x - n.w / 2} ${n.y - n.h / 2})`, class: `node node-${n.id}` });
    const gate = el('rect', { x: -3, y: -3, width: n.w + 6, height: n.h + 6, rx: 15, class: 'gate' }) as SVGRectElement;
    const box = el('rect', { width: n.w, height: n.h, rx: 12, class: 'box' }) as SVGRectElement;
    g.append(gate, box);
    if (n.tank) {
      const tankH = n.h - 30;
      g.append(el('rect', { x: 10, y: 24, width: n.w - 20, height: tankH, rx: 5, class: 'tank' }));
      const fill = el('rect', { x: 10, y: 24 + tankH, width: n.w - 20, height: 0, rx: 5, class: 'tank-fill', fill: 'url(#glycogen)' }) as SVGRectElement;
      fill.dataset.top = '24';
      fill.dataset.h = String(tankH);
      g.append(fill);
      fills.set(n.id, fill);
    }
    const label = el('text', { x: 10, y: 17, class: 'node-label' });
    label.textContent = n.label;
    const value = el('text', n.tank
      ? { x: n.w - 10, y: 17, class: 'node-value', 'text-anchor': 'end' }
      : { x: 10, y: n.h - 13, class: 'node-value' }) as SVGTextElement;
    g.append(label, value);
    nodeLayer.append(g);
    values.set(n.id, value);
    boxes.set(n.id, box);
    gates.set(n.id, gate);
  }

  // --- blood ---
  const blood = el('g', { transform: `translate(${BLOOD.x} ${BLOOD.y})`, class: 'blood' });
  const bloodCircle = el('circle', { r: BLOOD.r, class: 'blood-circle' }) as SVGCircleElement;
  const bloodLabel = el('text', { y: -8, class: 'node-label', 'text-anchor': 'middle' });
  bloodLabel.textContent = 'Blood';
  const bloodValue = el('text', { y: 14, class: 'blood-value', 'text-anchor': 'middle' }) as SVGTextElement;
  const insulinRing = el('g', {});
  const keys: SVGCircleElement[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const k = el('circle', { cx: Math.cos(a) * (BLOOD.r + 7), cy: Math.sin(a) * (BLOOD.r + 7), r: 2.4, class: 'insulin-dot' }) as SVGCircleElement;
    insulinRing.append(k);
    keys.push(k);
  }
  blood.append(bloodCircle, insulinRing, bloodLabel, bloodValue);
  nodeLayer.append(blood);

  // --- particles ---
  const particles: Particle[] = [];
  const spawnAcc = new Map<Flow, number>();
  let last = performance.now();
  let spin = 0;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const moving = sim.playing || sim.skipUntil !== null;
    const f = sim.flows;

    if (moving) {
      for (const flow of FLOWS) {
        const rate = Math.max(0, flow.rate(f));
        // sqrt keeps small flows visible and large ones from flooding
        const perSec = rate < VISIBLE ? 0 : Math.min(26, 8 * Math.sqrt(rate * 10));
        const acc = (spawnAcc.get(flow) ?? Math.random()) + perSec * dt;
        const n = Math.floor(acc);
        spawnAcc.set(flow, acc - n);
        for (let i = 0; i < n; i++) spawn(flow);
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
      const at = pt.path.getPointAtLength((pt.flow.forward ? pt.p : 1 - pt.p) * pt.len);
      pt.el.setAttribute('x', (at.x - 5).toFixed(1));
      pt.el.setAttribute('y', (at.y - 5).toFixed(1));
      pt.el.setAttribute('opacity', String(Math.min(1, pt.p * 6, (1 - pt.p) * 6)));
    }

    for (const r of ROUTES) {
      const active = FLOWS.some((fl) => fl.route === r.id && fl.rate(f) >= VISIBLE);
      routeEls.get(r.id)!.classList.toggle('active', active);
    }

    // insulin: dots around the blood; a glow on the organs it acts on
    const s = sim.body.snapshot();
    const insulinUU = s.insulinPmolPerL / 6;
    const nKeys = Math.round(Math.min(24, insulinUU / 3));
    if (moving) spin += dt * 0.4;
    insulinRing.setAttribute('transform', `rotate(${(spin * 57.3) % 360})`);
    keys.forEach((k, i) => k.classList.toggle('on', Math.floor(((i + 1) * nKeys) / 24) !== Math.floor((i * nKeys) / 24)));
    const action = Math.min(1, Math.max(0, sim.body.blood.read().insulinActionPmolPerL / 150));
    for (const id of ['muscle', 'fat', 'other', 'liver']) gates.get(id)!.style.opacity = String(action);
    boxes.get('kidney')!.classList.toggle('alarm', f.bloodToUrine > 0.003);

    setTank('liver', s.liverGlycogenG / stores.liverGlycogenMaxG);
    setTank('muscle', s.muscleGlycogenG / stores.muscleGlycogenMaxG);
    values.get('liver')!.textContent = `${Math.round(s.liverGlycogenG)} g`;
    values.get('muscle')!.textContent = `${Math.round(s.muscleGlycogenG)} g`;
    const inGut = s.gut.stomachG + s.gut.intestineG;
    values.get('gut')!.textContent = inGut > 0.5 ? `${Math.round(inGut)} g glucose` : 'empty';
    values.get('pancreas')!.textContent = `insulin ${insulinUU.toFixed(0)} µU/mL`;
    const fatDelta = s.fatG - stores.fatStartG;
    values.get('fat')!.textContent = `${fatDelta >= 0 ? '+' : '-'}${Math.abs(fatDelta).toFixed(0)} g`;
    const ketoneShare = f.ketonesToBrain * 0.46 / Math.max(0.01, f.ketonesToBrain * 0.46 + f.bloodToBrain * 3.75);
    values.get('brain')!.textContent = ketoneShare > 0.03 ? `${Math.round(ketoneShare * 100)}% on ketones` : 'on glucose';
    values.get('other')!.textContent = otherFuel(f);
    values.get('kidney')!.textContent = f.bloodToUrine > 0.003 ? 'losing glucose' : 'holding';

    const bg = s.glucoseMgPerDl;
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

  function spawn(flow: Flow) {
    const path = lanePaths.get(flow)!;
    const u = el('use', { href: `#mol-${flow.kind}`, width: 10, height: 10 }) as SVGUseElement;
    particleLayer.append(u);
    const len = path.getTotalLength();
    particles.push({ el: u, flow, path, len, p: 0, speed: (55 + Math.random() * 20) / len });
  }

  requestAnimationFrame(frame);
}

/** What the other organs mostly run on, by energy taken in. */
function otherFuel(f: Flows): string {
  const parts = { glucose: energy.glucose(f.bloodToOther), fat: energy.fat(f.fatToOther), ketones: energy.ketone(f.ketonesToOther) };
  const all = parts.glucose + parts.fat + parts.ketones;
  if (all <= 0) return '';
  const [name, v] = Object.entries(parts).sort((a, b) => b[1] - a[1])[0];
  return `${Math.round((100 * v) / all)}% ${name}`;
}

/** A copy of the path shifted sideways by `offset` px (sampled polyline). */
function offsetPath(path: SVGPathElement, offset: number): string {
  const len = path.getTotalLength();
  if (offset === 0) return path.getAttribute('d')!;
  const pts: string[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const a = path.getPointAtLength((i / n) * len);
    const b = path.getPointAtLength(Math.min(len, (i / n) * len + 0.5));
    const c = path.getPointAtLength(Math.max(0, (i / n) * len - 0.5));
    const dx = b.x - c.x, dy = b.y - c.y;
    const m = Math.hypot(dx, dy) || 1;
    pts.push(`${(a.x - (dy / m) * offset).toFixed(1)} ${(a.y + (dx / m) * offset).toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}

function el(tag: string, attrs: Record<string, string | number>) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e as SVGElement & { dataset: DOMStringMap };
}
