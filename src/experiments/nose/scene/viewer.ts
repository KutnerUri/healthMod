import { AmbientLight, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PartId } from '../anatomy/parts';
import { BREATH, DRAINS, SNIFF } from '../anatomy/paths';
import { clamp, lerp, smoothstep, type Vec3 } from '../anatomy/sdf';
import { nearestPart, tissueAt } from '../anatomy/tissue';
import { Flow } from './flow';
import { Labels } from './labels';
import { Model } from './model';
import { Overlay } from './overlay';
import type { Insets } from '../../../explorer/explorer';
import { Pace } from '../../../explorer/pace';
import { axisOf, type View } from './cut';
import { Slice } from './slice';
import { GLASS_FACE, SLIDE_MS, VIEW_CHANGE_MS, between, presence, turns, type Look } from './transition';

export interface ViewState {
  view: View;
  /** Position of the cut in mm, for the cut views. */
  cut: number;
  /** 1 is solid skin, 0 is no skin. */
  face: number;
  breath: boolean;
  drains: boolean;
  labels: boolean;
  hidden: ReadonlySet<PartId>;
  selected?: PartId;
}
/** Where the camera sits: a direction from the target, and how many mm around the target to fit. */
export interface Shot { from: Vec3; target: Vec3; radius: number }

export const SHOTS: Record<View, Shot> = {
  face: { from: [0.55, 0.12, 1], target: [0, 30, -50], radius: 118 },
  air: { from: [0.75, 0.22, 1], target: [0, 26, -34], radius: 74 },
  side: { from: [-1, 0.03, 0.12], target: [0, 20, -28], radius: 66 },
  front: { from: [0.12, 0.08, 1], target: [0, 24, -15], radius: 62 },
  top: { from: [0, 1, 0.12], target: [0, 10, -34], radius: 66 },
};
const FOV = 28;

/** How a state looks at rest. */
const lookOf = ({ view, cut, face }: ViewState): Look => (axisOf(view) ? { view, cut, face: GLASS_FACE, glass: 0 } : { view, cut: 0, face, glass: 1 });
/** Shapes in the glass head step back for a selected one, and turn see-through when dots move inside them. Between two cuts they are plain. */
const castOpacity = ({ view, hidden, selected, breath, drains }: ViewState, id: PartId) => {
  if (hidden.has(id)) return 0;
  if (axisOf(view)) return 1;
  const isDimmed = selected !== undefined && selected !== id;
  return breath || drains ? (isDimmed ? 0.25 : 0.5) : isDimmed ? 0.35 : 1;
};
const castGlow = ({ view, selected }: ViewState, id: PartId) => Number(!axisOf(view) && selected === id);

/** What the viewer needs from the page around it. */
interface Page {
  /** Room at the edges of the canvas that is covered by controls, in pixels. */
  insets: () => Insets;
  onPick: (id: PartId | undefined) => void;
  /** The visitor turned, moved or zoomed the model. */
  onTurn: () => void;
}

export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  /** The moving dots, drawn over the head. */
  private readonly dots = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 10, 2500);
  private readonly controls: OrbitControls;
  private readonly slice = new Slice();
  private readonly model = new Model([this.slice.plane]);
  private readonly breath = new Flow([...BREATH, SNIFF], { color: '#7fe3ff', speed: 42, spacing: 9, size: 0.85 });
  private readonly drains = new Flow(DRAINS, { color: '#ffffff', speed: 9, spacing: 5, size: 0.8 });
  private readonly labels: Labels;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly size = new Vector2();
  private insets: Insets = { top: 0, bottom: 0, left: 0 };
  private state?: ViewState;
  /** What is on screen now, which differs from `state` during a change. */
  private look?: Look;
  private change?: { from: Look; before: ViewState; start: number; duration: number };
  private readonly overlay: Overlay;
  /** A copy of the head as it is on screen, without the dots. While only they move, nothing else has to be drawn again. */
  private readonly still: Overlay;
  private isStill = false;
  private readonly pace: Pace;
  private glide?: { fromPosition: Vector3; fromTarget: Vector3; toPosition: Vector3; toTarget: Vector3; start: number; duration: number };
  private shot: Shot = SHOTS.side;
  private touched = false;
  private queued = false;

  constructor(private readonly canvas: HTMLCanvasElement, labelLayer: HTMLElement, private readonly page: Page) {
    const { onPick, onTurn } = page;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    this.overlay = new Overlay(this.renderer);
    this.still = new Overlay(this.renderer);
    this.pace = new Pace(this.renderer, () => this.draw());
    this.labels = new Labels(labelLayer, onPick);

    const key = new DirectionalLight('#fff4e6', 2.1);
    key.position.set(-0.5, 0.8, 0.6);
    this.camera.add(key);
    const fill = new DirectionalLight('#cfe0ff', 0.7);
    fill.position.set(0.9, -0.3, 0.5);
    this.camera.add(fill);
    this.scene.add(this.camera, new AmbientLight('#ffffff', 0.5), new HemisphereLight('#ffffff', '#b59a90', 0.9));
    this.scene.add(this.model.group, this.slice.mesh);
    this.dots.add(this.breath.group, this.drains.group);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.calm.matches;
    this.controls.minDistance = 60;
    this.controls.maxDistance = 1100;
    this.controls.addEventListener('change', () => {
      if (this.touched) onTurn();
      this.draw();
    });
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
    setTimeout(() => this.warmUp(), 300);
  }

  /** Draws the glass head once, unseen, so the graphics card does not stop to prepare it during the first turn. */
  private warmUp() {
    if (!this.state || this.change || this.look!.glass > 0) return;
    this.model.poseGlass({ face: GLASS_FACE, eyes: true, opacity: () => 0.5, glow: () => 0 });
    this.renderer.render(this.scene, this.camera);
    this.overlay.keep();
    this.overlay.draw(0);
    this.render(performance.now());
  }

  /** `animate` makes the change gradual. */
  show(next: ViewState, animate = false) {
    const now = performance.now();
    const before = this.state;
    const changes = before && (before.view !== next.view || before.cut !== next.cut || before.face !== next.face
      || before.breath !== next.breath || before.drains !== next.drains || before.selected !== next.selected);
    this.change = animate && changes && !this.calm.matches
      ? { from: this.look!, before, start: now, duration: turns(this.look!.view, next.view) ? VIEW_CHANGE_MS : SLIDE_MS }
      : undefined;
    this.state = next;
    this.look = this.change?.from ?? lookOf(next);
    this.draw();
  }

  /** Draws the look of this moment: the wanted one, or one on the way to it. */
  private paint(now: number) {
    const state = this.state!;
    const t = this.change ? clamp((now - this.change.start) / this.change.duration, 0, 1) : 1;
    if (t >= 1) this.change = undefined;
    const { from, before } = this.change ?? { from: undefined, before: state };
    const look = this.look = from ? between(from, lookOf(state), t) : lookOf(state);
    const turning = from !== undefined && turns(from.view, state.view);

    // The dots draw on top of everything, so they have to fade with a face that turns solid.
    const seen = look.glass > 0.5 ? 1 - smoothstep(0.6, 1, look.face) : 1;
    this.breath.setOpacity(seen * presence(before.breath, state.breath, turning, t));
    this.drains.setOpacity(seen * presence(before.drains, state.drains, turning, t));

    if (look.glass > 0) {
      const eased = smoothstep(0, 1, t);
      this.slice.clear();
      this.model.poseGlass({
        face: look.face,
        // Eyeballs popping up between two cuts would only distract.
        eyes: !axisOf(state.view) || !axisOf(before.view),
        opacity: (id) => lerp(castOpacity(before, id), castOpacity(state, id), eased),
        glow: (id) => lerp(castGlow(before, id), castGlow(state, id), eased),
      });
      this.renderer.render(this.scene, this.camera);
    }
    const axis = axisOf(look.view);
    if (!axis || look.glass >= 1) return;
    if (look.glass > 0) this.overlay.keep();
    // Until halfway through a turn, it is still the old cut that shows.
    const { selected } = turning && t < 0.5 ? before : state;
    this.slice.set(axis, look.cut, selected);
    this.model.poseCut(axis, presence(before.drains, state.drains, turning, t), selected);
    this.renderer.render(this.scene, this.camera);
    if (look.glass > 0) this.overlay.draw(look.glass);
  }

  /** Moves the camera. `atOnce` skips the glide, as does a reduced-motion setting. */
  frame(shot: Shot, atOnce = false) {
    this.shot = shot;
    this.touched = false;
    const { position, target } = this.place(shot);
    if (atOnce || this.calm.matches) {
      this.glide = undefined;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
    } else {
      this.glide = { fromPosition: this.camera.position.clone(), fromTarget: this.controls.target.clone(), toPosition: position, toTarget: target, start: performance.now(), duration: this.change?.duration ?? SLIDE_MS };
    }
    this.draw();
  }

  private place({ from, target, radius }: Shot) {
    const half = (FOV * Math.PI) / 360;
    // Fit into the part of the canvas that no control covers.
    const free = Math.min(this.size.x - this.insets.left, Math.max(120, this.size.y - this.insets.top - this.insets.bottom));
    const distance = (radius / Math.tan(half)) * (this.size.y / free);
    const center = new Vector3(...target);
    return { target: center, position: new Vector3(...from).normalize().multiplyScalar(distance).add(center) };
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.size.set(width, height);
    this.insets = this.page.insets();
    // Moves the middle of the picture to the middle of the free part.
    this.camera.setViewOffset(width, height, -this.insets.left / 2, (this.insets.bottom - this.insets.top) / 2, width, height);
    if (!this.touched) this.frame(this.shot, true);
    this.draw();
  }

  /** Asks for a new picture. Nothing is drawn while nothing moves. */
  private draw() {
    this.isStill = false;
    this.nextFrame();
  }

  private nextFrame() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame((now) => { this.queued = false; this.render(now); });
  }

  private render(now: number) {
    const state = this.state;
    if (!state) return;
    if (this.glide) {
      const { fromPosition, fromTarget, toPosition, toTarget, start, duration } = this.glide;
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = smoothstep(0, 1, t);
      const target = fromTarget.clone().lerp(toTarget, eased);
      // Swing around the target instead of cutting through the head.
      const a = fromPosition.clone().sub(fromTarget), b = toPosition.clone().sub(toTarget);
      const reach = a.length() + (b.length() - a.length()) * eased;
      const direction = a.normalize().lerp(b.normalize(), eased);
      if (direction.length() < 0.2) direction.add(new Vector3(0, 0, 0.3));
      this.camera.position.copy(direction.normalize().multiplyScalar(reach).add(target));
      this.controls.target.copy(target);
      if (t === 1) this.glide = undefined;
    }
    this.controls.update();
    const flowing = (state.breath || state.drains) && !this.calm.matches;
    if (flowing) {
      if (state.breath) this.breath.update(now / 1000);
      if (state.drains) this.drains.update(now / 1000);
    }
    if (this.isStill) this.still.draw(1);
    else {
      this.pace.before(now);
      this.paint(now);
      this.placeLabels(state);
      this.isStill = flowing && !this.change && !this.glide;
      if (this.isStill) this.still.keep();
    }
    this.renderer.autoClear = false;
    this.renderer.render(this.dots, this.camera);
    this.renderer.autoClear = true;
    if (flowing || this.glide || this.change) this.nextFrame();
  }

  private placeLabels(state: ViewState) {
    this.labels.update({
      camera: this.camera, width: this.size.x, height: this.size.y, insets: this.insets, axis: axisOf(state.view), at: state.cut,
      hidden: state.hidden, selected: state.selected, visible: state.labels && !this.change && (state.face < 1 || !!axisOf(state.view)),
    });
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
    const axis = this.state && axisOf(this.state.view);
    if (!axis) return this.model.castAt(ray);
    const face = ray.intersectObject(this.slice.mesh, false)[0];
    if (face) {
      const tissue = tissueAt(face.point.x, face.point.y, face.point.z);
      if (tissue.solid > 0) return tissue.part;
    }
    const { plane } = this.slice;
    const wall = this.model.wallAt(ray, (point) => plane.distanceToPoint(point) > 0);
    return wall && nearestPart(wall.x, wall.y, wall.z);
  }

  private listenForKeys() {
    const turns: Record<string, readonly [number, number, number]> = {
      ArrowLeft: [-0.12, 0, 1], ArrowRight: [0.12, 0, 1], ArrowUp: [0, -0.1, 1], ArrowDown: [0, 0.1, 1], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14],
    };
    this.canvas.addEventListener('keydown', (e) => {
      const turn = turns[e.key];
      if (!turn || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      this.glide = undefined;
      this.touched = true;
      this.page.onTurn();
      const offset = this.camera.position.clone().sub(this.controls.target);
      const flat = Math.hypot(offset.x, offset.z);
      const around = Math.atan2(offset.x, offset.z) + turn[0];
      const up = Math.min(1.5, Math.max(-1.5, Math.atan2(offset.y, flat) - turn[1]));
      const reach = Math.min(1100, Math.max(60, offset.length() * turn[2]));
      this.camera.position.set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up)).multiplyScalar(reach).add(this.controls.target);
      this.draw();
    });
  }
}
