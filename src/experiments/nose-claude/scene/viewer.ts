import { AmbientLight, DirectionalLight, HemisphereLight, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PartId } from '../anatomy/parts';
import { BREATH, DRAINS, SNIFF } from '../anatomy/paths';
import { smoothstep, type Vec3 } from '../anatomy/sdf';
import { nearestPart, tissueAt } from '../anatomy/tissue';
import { Flow } from './flow';
import { Dissolve } from './dissolve';
import { Labels } from './labels';
import { Model } from './model';
import { axisOf, type View } from './cut';
import { Slice } from './slice';
import { SLIDE_MS, between, dissolves, type Look } from './transition';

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

export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 10, 2500);
  private readonly controls: OrbitControls;
  private readonly slice = new Slice();
  private readonly model = new Model([this.slice.plane]);
  private readonly breath = new Flow([...BREATH, SNIFF], { color: '#7fe3ff', speed: 42, spacing: 9, size: 0.85 });
  private readonly drains = new Flow(DRAINS, { color: '#ffffff', speed: 9, spacing: 5, size: 0.8 });
  private readonly labels: Labels;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly size = new Vector2();
  private state?: ViewState;
  /** What is on screen now, which differs from `state` while the cut or face slides. */
  private look?: Look;
  private slide?: { from: Look; start: number };
  private readonly dissolve: Dissolve;
  /** The last change dissolved, so the camera should already be in place under the fading picture. */
  private jumped = false;
  private glide?: { fromPosition: Vector3; fromTarget: Vector3; toPosition: Vector3; toTarget: Vector3; start: number; duration: number };
  private shot: Shot = SHOTS.side;
  private touched = false;
  private queued = false;

  constructor(private readonly canvas: HTMLCanvasElement, labelLayer: HTMLElement, onPick: (id: PartId | undefined) => void) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    this.dissolve = new Dissolve(this.renderer);
    this.labels = new Labels(labelLayer, onPick);

    const key = new DirectionalLight('#fff4e6', 2.1);
    key.position.set(-0.5, 0.8, 0.6);
    this.camera.add(key);
    const fill = new DirectionalLight('#cfe0ff', 0.7);
    fill.position.set(0.9, -0.3, 0.5);
    this.camera.add(fill);
    this.scene.add(this.camera, new AmbientLight('#ffffff', 0.5), new HemisphereLight('#ffffff', '#b59a90', 0.9));
    this.scene.add(this.model.group, this.slice.mesh, this.breath.group, this.drains.group);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.calm.matches;
    this.controls.minDistance = 60;
    this.controls.maxDistance = 1100;
    this.controls.addEventListener('change', () => this.draw());
    this.controls.addEventListener('start', () => { this.glide = undefined; this.touched = true; });

    this.listenForTaps(onPick);
    this.listenForKeys();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.model.paintWalls();
  }

  /** `animate` makes the change gradual: small ones slide, and big ones dissolve. */
  show(next: ViewState, animate = false) {
    const before = this.state;
    const now = performance.now();
    const from = animate && !this.calm.matches ? this.look : undefined;
    this.jumped = from !== undefined && dissolves(from, next);
    if (this.jumped) {
      this.paint(now);
      this.dissolve.begin(now);
    }
    this.slide = from && !this.jumped && (from.cut !== next.cut || from.face !== next.face) ? { from, start: now } : undefined;
    this.state = next;
    if (before?.selected !== next.selected) this.model.paintWalls(next.selected);
    this.applyLook(now);
    this.draw();
  }

  /** Puts the current look on screen: the wanted one, or one on the way to it. */
  private applyLook(now: number) {
    const state = this.state!;
    const t = this.slide ? Math.max(0, (now - this.slide.start) / SLIDE_MS) : 1;
    const look: Look = this.slide && t < 1 ? between(this.slide.from, state, t) : { view: state.view, cut: state.cut, face: state.face };
    if (t >= 1) this.slide = undefined;
    this.look = look;

    const axis = axisOf(look.view);
    if (axis) this.slice.set(axis, look.cut, state.selected);
    else this.slice.clear();
    // The dots draw on top of everything, so they have to fade with a face that turns solid.
    const dots = axis ? 1 : 1 - smoothstep(0.6, 1, look.face);
    this.model.show({
      axis, face: look.face, hidden: state.hidden, glass: state.breath || state.drains, ghostSinuses: state.drains, selected: state.selected,
    });
    this.breath.setOpacity(state.breath ? dots : 0);
    this.drains.setOpacity(state.drains ? dots : 0);
  }

  /** Moves the camera. `atOnce` skips the glide, as do a dissolve and a reduced-motion setting. */
  frame(shot: Shot, atOnce = false) {
    this.shot = shot;
    this.touched = false;
    const { position, target } = this.place(shot);
    if (atOnce || this.jumped || this.calm.matches) {
      this.glide = undefined;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
    } else {
      this.glide = { fromPosition: this.camera.position.clone(), fromTarget: this.controls.target.clone(), toPosition: position, toTarget: target, start: performance.now(), duration: SLIDE_MS };
    }
    this.draw();
  }

  private place({ from, target, radius }: Shot) {
    const half = (FOV * Math.PI) / 360;
    const distance = radius / Math.tan(half) / Math.min(1, this.camera.aspect);
    const center = new Vector3(...target);
    return { target: center, position: new Vector3(...from).normalize().multiplyScalar(distance).add(center) };
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.size.set(width, height);
    if (!this.touched) this.frame(this.shot, true);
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
    if (this.slide) this.applyLook(now);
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
    this.paint(now);
    this.labels.update({
      camera: this.camera, width: this.size.x, height: this.size.y, axis: axisOf(state.view), at: state.cut,
      hidden: state.hidden, selected: state.selected, visible: state.labels && !this.slide && !this.dissolve.active && (state.face < 1 || !!axisOf(state.view)),
    });
    if (flowing || this.glide || this.slide || this.dissolve.active) this.draw();
  }

  private paint(now: number) {
    this.renderer.render(this.scene, this.camera);
    this.dissolve.draw(now);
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
    if (!axis) {
      const hit = ray.intersectObjects(this.model.targets(), false)[0];
      return hit && this.model.partOf(hit.object as never);
    }
    const face = ray.intersectObject(this.slice.mesh, false)[0];
    if (face) {
      const tissue = tissueAt(face.point.x, face.point.y, face.point.z);
      if (tissue.solid > 0) return tissue.part;
    }
    const { plane } = this.slice;
    const wall = ray.intersectObjects(this.model.targets(), false).find((hit) => plane.distanceToPoint(hit.point) > 0);
    return wall && nearestPart(wall.point.x, wall.point.y, wall.point.z);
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
