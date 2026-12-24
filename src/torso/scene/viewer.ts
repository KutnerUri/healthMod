import { AmbientLight, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Insets } from '../../explorer/explorer';
import { Pace } from '../../explorer/pace';
import { MOTIONS, Moves, type GutSpeed, type Motion } from '../anatomy/motion';
import { PART_IDS, partAt, type PartId } from '../anatomy/parts';
import { clamp, lerp, type Vec3 } from '../anatomy/shape';
import { AXES, axisOf, type View } from './cut';
import type { Layer } from '../layers/layer';
import { Labels, type Mark } from './labels';
import { Model, styleOf, type Style } from './model';
import { Overlay } from './overlay';
import { Slice } from './slice';
import type { Surfaces } from './surfaces';
import { GLASS_SKIN, STILL_MS, between, ease, moveTime, passesWhole, type Look } from './transition';

export interface ViewState {
  view: View;
  /** Position of the cut in mm, for the cut views. */
  cut: number;
  /** For the whole views: 1 is solid skin, 0 is no skin. */
  skin: number;
  names: boolean;
  hidden: ReadonlySet<PartId>;
  selected: readonly PartId[];
  /** Parts to see into. They stay easy to see, but show what is inside them. */
  clear?: readonly PartId[];
  /** Parts that stay solid while something else is selected. */
  solid?: readonly PartId[];
  /** Names to show instead of the vertebrae and sides. */
  marks?: readonly Mark[];
  /** What moves by itself. With reduced motion set, nothing does. */
  motions?: readonly Motion[];
  /** How fast each section of the gut squeezes, compared with normal. */
  gutSpeed?: GutSpeed;
  /** Holds everything that moves by itself. */
  paused?: boolean;
  /** Ids of the added layers that are on. */
  layers?: readonly string[];
}
/** Where the camera sits: a direction from the target, and how many mm around the target to fit. */
export interface Shot {
  from: Vec3; target: Vec3; radius: number;
  /** Lays the body down, in degrees: 90 is on its left side, -90 on its right. */
  roll?: number;
}
interface Place { offset: Vector3; target: Vector3; roll: number; insets: Insets }

export const SHOTS: Record<View, Shot> = {
  whole: { from: [0.18, 0.08, 1], target: [0, 62, 10], radius: 345 },
  behind: { from: [0.2, 0.12, -1], target: [0, 62, 0], radius: 345 },
  side: { from: [-1, 0.12, 0.42], target: [0, 50, 15], radius: 270 },
  front: { from: [0.3, 0.14, 1], target: [0, 50, 0], radius: 280 },
  top: { from: [0.22, 1, 0.72], target: [0, -14, 10], radius: 195 },
};
const FOV = 26;
const NO_INSETS: Insets = { top: 0, bottom: 0, left: 0 };
const NEAREST = 250, FARTHEST = 4800;

/** How a state looks at rest. */
const lookOf = ({ view, cut, skin }: ViewState): Look => (axisOf(view) ? { view, cut, skin: GLASS_SKIN, glass: 0 } : { view, cut: 0, skin, glass: 1 });

/** Says in words where you are looking from. */
const describe = ({ x, y, z }: Vector3, roll: number) => {
  const up = Math.atan2(y, Math.hypot(x, z)), around = Math.abs(Math.atan2(x, z));
  const where = up > 0.8 ? 'from above' : up < -0.8 ? 'from below' : around < 0.8 ? 'from the front' : around > 2.35 ? 'from the back' : `from their ${x > 0 ? 'left' : 'right'} side`;
  const lying = Math.abs(roll) > 0.8 ? `, lying on their ${roll > 0 ? 'left' : 'right'} side` : '';
  return `Seen ${where}${lying}`;
};

/** Direction from the target as an angle around, an angle up and a distance. */
const toAngles = (v: Vector3) => ({ around: Math.atan2(v.x, v.z), up: Math.atan2(v.y, Math.hypot(v.x, v.z)), reach: v.length() });
const fromAngles = (around: number, up: number, reach: number) =>
  new Vector3(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up)).multiplyScalar(reach);

export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 40, 8000);
  private readonly controls: OrbitControls;
  private readonly moves = new Moves();
  private readonly slice = new Slice(this.moves);
  private readonly model: Model;
  private readonly labels: Labels;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly size = new Vector2();
  private state?: ViewState;
  /** What is on screen now, which differs from `state` during a change. */
  private look?: Look;
  private styles: ReadonlyMap<PartId, Style> = new Map();
  /** How clearly each added layer shows. */
  private shown: ReadonlyMap<string, number> = new Map();
  /** How strongly each motion shows. */
  private moving: Readonly<Record<Motion, number>> = { breathing: 0, heartbeat: 0, digestion: 0 };
  private last = 0;
  /** How far the body lies over, in radians. */
  private roll = 0;
  private change?: { from: Look; before: ViewState; styles: ReadonlyMap<PartId, Style>; shown: ReadonlyMap<string, number>; moving: Readonly<Record<Motion, number>>; start: number; duration: number };
  private readonly overlay: Overlay;
  private readonly pace: Pace;
  private insets: Insets = NO_INSETS;
  private glide?: { from: Vector3; fromTarget: Vector3; fromRoll: number; fromInsets: Insets; to: Place; turn: number; start: number; duration: number };
  private shot: Shot = SHOTS.whole;
  private touched = false;
  /** The visitor moved the camera since the last shot. */
  private isTurned = false;
  private queued = false;

  constructor(private readonly canvas: HTMLCanvasElement, labelLayer: HTMLElement, surfaces: Surfaces, onPick: (id: PartId | undefined) => void, private readonly onTurn: (seen: string, byVisitor: boolean) => void, private readonly layers: readonly Layer[] = [], private readonly covered: () => Insets = () => NO_INSETS) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.model = new Model([this.slice.plane], surfaces, this.moves);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    this.overlay = new Overlay(this.renderer);
    this.pace = new Pace(this.renderer, () => this.draw());
    this.labels = new Labels(labelLayer, onPick);

    const key = new DirectionalLight('#fff4e6', 2.1);
    key.position.set(-0.5, 0.8, 0.6);
    const fill = new DirectionalLight('#cfe0ff', 0.7);
    fill.position.set(0.9, -0.3, 0.5);
    this.camera.add(key, fill);
    this.scene.add(this.camera, new AmbientLight('#ffffff', 0.5), new HemisphereLight('#ffffff', '#b59a90', 0.9));
    this.scene.add(this.model.group, this.slice.mesh, ...layers.map((layer) => layer.object));

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.calm.matches;
    this.controls.minDistance = NEAREST;
    this.controls.maxDistance = FARTHEST;
    this.controls.addEventListener('change', () => { this.isTurned ||= this.touched; this.draw(); });
    this.controls.addEventListener('start', () => { this.glide = undefined; this.touched = true; });

    // Smooth edges need something solid to mix with, so the page's background is drawn too.
    const paintBackground = () => {
      this.renderer.setClearColor(new Color(getComputedStyle(document.body).backgroundColor), 1);
      this.draw();
    };
    paintBackground();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintBackground);

    this.listenForTaps(onPick);
    this.listenForKeys();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  /**
   * Shows a state. `animate` gets there gradually. With a `shot`, the camera moves along in the same time,
   * so that the turn, the glass and the cut are one movement.
   */
  show(next: ViewState, { animate = false, shot }: { animate?: boolean; shot?: Shot } = {}) {
    const now = performance.now();
    const moves = animate && !this.calm.matches;
    const place = shot && this.place(shot);
    const before = this.state;
    const turnsToGlass = !!this.look && passesWhole(this.look.view, next.view);
    let duration = STILL_MS;
    if (place) {
      const from = this.camera.position.clone().sub(this.controls.target);
      const turn = Math.max(from.angleTo(place.offset), Math.abs(place.roll - this.roll));
      duration = moveTime(turn, turnsToGlass);
      this.shot = shot;
      this.touched = this.isTurned = false;
      this.glide = moves ? { from, fromTarget: this.controls.target.clone(), fromRoll: this.roll, fromInsets: this.insets, to: place, turn, start: now, duration } : undefined;
      if (!moves) this.settle(place);
    }
    this.change = moves && this.look && before ? { from: this.look, before, styles: this.styles, shown: this.shown, moving: this.moving, start: now, duration } : undefined;
    this.state = next;
    if (!this.change) this.look = lookOf(next);
    this.draw();
  }

  /**
   * Draws every kind of picture once, unseen, while the page still says it is loading. The graphics card
   * stops to prepare each one the first time, which would swallow part of a move.
   */
  warmUp() {
    this.controls.update();
    const half = new Map(PART_IDS.map((id) => [id, { solid: 0.5, seen: 1, glow: 0 }]));
    this.model.poseWhole(0.5, half);
    this.poseLayers('whole', 0, 0.5);
    this.renderer.render(this.scene, this.camera);
    this.overlay.keep();
    for (const axis of ['side', 'front', 'top'] as const) {
      const at = AXES[axis].start;
      this.slice.set(axis, at, PART_IDS);
      this.model.poseCut(axis, at, new Set(), PART_IDS);
      this.renderer.render(this.scene, this.camera);
    }
    this.overlay.draw(0.5);
    this.slice.clear();
    this.model.poseWhole(0.5, new Map(PART_IDS.map((id) => [id, { solid: 1, seen: 1, glow: 0 }])));
    this.poseLayers('whole', 0, 0);
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws the look of this moment: the wanted one, or one on the way to it. */
  private paint(now: number) {
    const state = this.state!;
    const change = this.change;
    const t = change ? clamp((now - change.start) / change.duration, 0, 1) : 1;
    if (t >= 1) this.change = undefined;
    const look = this.look = change && t < 1 ? between(change.from, lookOf(state), t) : lookOf(state);
    const eased = ease(t);
    this.styles = new Map(PART_IDS.map((id) => {
      const from = change?.styles.get(id), to = styleOf(id, state);
      return [id, from ? { solid: lerp(from.solid, to.solid, eased), seen: lerp(from.seen, to.seen, eased), glow: lerp(from.glow, to.glow, eased) } : to];
    }));
    this.shown = new Map(this.layers.map(({ id }) => {
      const to = Number(state.layers?.includes(id) ?? false);
      return [id, lerp(change?.shown.get(id) ?? to, to, eased)];
    }));

    this.moving = Object.fromEntries(MOTIONS.map((id) => {
      const to = Number(!this.calm.matches && (state.motions?.includes(id) ?? false));
      return [id, lerp(change?.moving[id] ?? to, to, eased)];
    })) as Record<Motion, number>;
    this.moves.set(this.moving);

    if (look.glass > 0) {
      this.slice.clear();
      this.model.poseWhole(look.skin, this.styles);
      this.poseLayers('whole', now);
      this.renderer.render(this.scene, this.camera);
    }
    const axis = axisOf(look.view);
    if (!axis || look.glass >= 1) return;
    if (look.glass > 0) this.overlay.keep();
    // Until halfway through a turn, it is still the old cut that shows.
    const { selected, hidden } = change && t < 0.5 && passesWhole(change.from.view, state.view) ? change.before : state;
    this.slice.set(axis, look.cut, selected);
    this.model.poseCut(axis, look.cut, hidden, selected);
    this.poseLayers('cut', now);
    this.renderer.render(this.scene, this.camera);
    if (look.glass > 0) this.overlay.draw(look.glass);
  }

  private poseLayers(pass: 'whole' | 'cut', now: number, all?: number) {
    for (const layer of this.layers) {
      const shown = all ?? this.shown.get(layer.id) ?? 0;
      layer.object.visible = shown > 0.01;
      if (layer.object.visible) layer.update({ now, time: this.moves.time, breath: this.moves.uniforms.breath.value, gut: this.moves.gut, hidden: this.state?.hidden ?? new Set(), shown, pass, look: this.look ?? { view: 'whole', cut: 0, skin: GLASS_SKIN, glass: 1 }, roll: this.roll });
    }
  }

  /** Where the camera goes for a shot on this screen. */
  private place({ from, target, radius, roll = 0 }: Shot): Place {
    const half = (FOV * Math.PI) / 360;
    // Fit into the part of the canvas that no control covers.
    const insets = this.covered();
    const free = Math.min(this.size.x - insets.left, Math.max(120, this.size.y - insets.top - insets.bottom));
    const distance = (radius / Math.tan(half)) * (this.size.y / free);
    return { offset: new Vector3(...from).normalize().multiplyScalar(distance), target: new Vector3(...target), roll: (roll * Math.PI) / 180, insets };
  }

  /** Moves the middle of the picture to the middle of what the controls leave free. */
  private center(insets: Insets) {
    const { x: width, y: height } = this.size;
    this.insets = insets;
    this.camera.setViewOffset(width, height, -insets.left / 2, (insets.bottom - insets.top) / 2, width, height);
  }

  private settle({ offset, target, roll, insets }: Place) {
    this.center(insets);
    this.camera.position.copy(offset).add(target);
    this.controls.target.copy(target);
    this.roll = roll;
    this.controls.update();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.size.set(width, height);
    this.center(this.covered());
    if (!this.touched) {
      this.glide = undefined;
      this.settle(this.place(this.shot));
    }
    this.draw();
  }

  /** Asks for one frame. Nothing is drawn while nothing moves. */
  private draw() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame((now) => { this.queued = false; this.render(now); });
  }

  private render(now: number) {
    const state = this.state;
    if (!state) return;
    if (this.glide) this.moveCamera(now);
    this.controls.update();
    // The controls always hold the camera upright, so it leans over after them.
    this.camera.rotateZ(this.roll);
    const isAlive = !state.paused && !this.calm.matches && (MOTIONS.some((id) => this.moving[id] || state.motions?.includes(id)) || this.layers.some(({ id, moving }) => moving && (this.shown.get(id) || state.layers?.includes(id))));
    if (isAlive) this.moves.advance((now - this.last) / 1000, state.gutSpeed);
    this.last = now;
    this.pace.before(now);
    this.paint(now);
    this.labels.update({
      camera: this.camera, width: this.size.x, height: this.size.y, insets: this.insets, view: state.view, cut: state.cut, hidden: state.hidden, selected: state.selected,
      names: state.names, still: !this.moving.breathing, marks: state.marks, visible: !this.change && (state.skin < 1 || !!axisOf(state.view)),
    });
    this.onTurn(describe(this.camera.position.clone().sub(this.controls.target), this.roll), this.isTurned);
    if (this.glide || this.change || isAlive) this.draw();
  }

  /** Swings around the target, the short way, instead of cutting through the body. Long turns pull back a little on the way, to show where they go. */
  private moveCamera(now: number) {
    const { from, fromTarget, fromRoll, fromInsets, to, turn: angle, start, duration } = this.glide!;
    const t = clamp((now - start) / duration, 0, 1);
    const eased = ease(t);
    const a = toAngles(from), b = toAngles(to.offset);
    const turn = Math.atan2(Math.sin(b.around - a.around), Math.cos(b.around - a.around));
    const back = 1 + 0.2 * Math.min(1, angle / 1.5) * Math.sin(Math.PI * eased);
    this.controls.target.lerpVectors(fromTarget, to.target, eased);
    this.camera.position.copy(fromAngles(a.around + turn * eased, lerp(a.up, b.up, eased), lerp(a.reach, b.reach, eased) * back)).add(this.controls.target);
    this.roll = lerp(fromRoll, to.roll, eased);
    this.center({ top: lerp(fromInsets.top, to.insets.top, eased), bottom: lerp(fromInsets.bottom, to.insets.bottom, eased), left: lerp(fromInsets.left, to.insets.left, eased) });
    if (t === 1) this.glide = undefined;
  }

  private listenForTaps(onPick: (id: PartId | undefined) => void) {
    let down: { x: number; y: number } | undefined;
    this.canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY } : undefined; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      down = undefined;
      onPick(this.pick(e.offsetX, e.offsetY));
    });
  }

  private pick(x: number, y: number): PartId | undefined {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / this.size.x) * 2 - 1, 1 - (y / this.size.y) * 2), this.camera);
    const isCut = !!(this.state && axisOf(this.state.view));
    const hits = this.model.targets().flatMap(({ id, mesh, solid }) => {
      const hit = ray.intersectObject(mesh, false)[0];
      return hit ? [{ id, solid, distance: hit.distance }] : [];
    }).sort((a, b) => Number(b.solid) - Number(a.solid) || a.distance - b.distance);
    if (!isCut) return hits[0]?.id;
    const face = ray.intersectObject(this.slice.mesh, false)[0];
    const inFront = hits.find((hit) => hit.solid && (!face || hit.distance < face.distance));
    return inFront?.id ?? (face && partAt(face.point.x, face.point.y, face.point.z));
  }

  private listenForKeys() {
    const turns: Record<string, readonly [around: number, up: number, reach: number]> = {
      ArrowLeft: [-0.12, 0, 1], ArrowRight: [0.12, 0, 1], ArrowUp: [0, 0.1, 1], ArrowDown: [0, -0.1, 1], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14],
    };
    this.canvas.addEventListener('keydown', (e) => {
      const turn = turns[e.key];
      if (!turn || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      this.glide = undefined;
      this.touched = this.isTurned = true;
      const { around, up, reach } = toAngles(this.camera.position.clone().sub(this.controls.target));
      this.camera.position.copy(fromAngles(around + turn[0], clamp(up + turn[1], -1.5, 1.5), clamp(reach * turn[2], NEAREST, FARTHEST))).add(this.controls.target);
      this.draw();
    });
  }
}
