/**
 * The running simulation: owns model state, advances it in sim-time, keeps history,
 * and notifies the view. The view never touches model internals except through here.
 */
import {
  bgOf, defaultParams, eat, initialState, injectInsulin, setActivity, step,
  type ActivityId, type Flux, type Food, type Params, type Profile, type State,
} from './model';

export interface Sample {
  t: number;
  bg: number;
  insulin: number;
  ketones: number;
  liver: number;
  muscle: number;
}

export interface SimEvent {
  t: number;
  emoji: string;
  label: string;
}

type Listener = () => void;

const SAMPLE_EVERY = 5; // sim minutes
const KEEP_MINUTES = 7 * 24 * 60;

export class Sim {
  params: Params = defaultParams();
  state: State = initialState(this.params);
  flux: Flux = step(this.state, this.params).flux;
  history: Sample[] = [];
  events: SimEvent[] = [];
  /** simulated minutes per real second while playing */
  speed = 30;
  playing = true;
  /** when set, fast-forward until this sim minute */
  skipUntil: number | null = null;

  private listeners = new Set<Listener>();
  private carry = 0;

  constructor() {
    this.reset();
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  reset(profile: Profile = this.params.profile) {
    this.params = { ...this.params, profile };
    this.state = initialState(this.params);
    // let the feedback loops settle so we start from a steady body
    for (let i = 0; i < 60; i++) this.state = { ...step(this.state, this.params).state, t: this.state.t };
    this.history = [];
    this.events = [];
    this.skipUntil = null;
    this.record();
    this.emit();
  }

  /** advance by real seconds elapsed */
  tick(realSeconds: number) {
    const fastForward = this.skipUntil !== null;
    if (!this.playing && !fastForward) return;
    const rate = fastForward ? 300 : this.speed;
    this.carry += Math.min(realSeconds, 0.1) * rate;
    let n = Math.floor(this.carry);
    if (fastForward) n = Math.min(n, this.skipUntil! - this.state.t);
    if (n <= 0) return;
    this.carry -= n;
    const acc = zeroFlux();
    for (let i = 0; i < n; i++) {
      const r = step(this.state, this.params);
      this.state = r.state;
      addFlux(acc, r.flux, 1 / n);
      if (this.state.t % SAMPLE_EVERY === 0) this.record();
    }
    this.flux = acc;
    if (fastForward && this.state.t >= this.skipUntil!) this.skipUntil = null;
    this.emit();
  }

  private record() {
    const s = this.state;
    this.history.push({
      t: s.t, bg: bgOf(s, this.params), insulin: s.insulin, ketones: s.ketones,
      liver: s.liverGlycogen, muscle: s.muscleGlycogen,
    });
    const cutoff = s.t - KEEP_MINUTES;
    while (this.history.length && this.history[0].t < cutoff) this.history.shift();
  }

  // --- actions ---------------------------------------------------------------------------------
  eat(food: Food) {
    this.state = eat(this.state, food);
    this.events.push({ t: this.state.t, emoji: food.emoji, label: food.name });
    this.emit();
  }

  move(activity: ActivityId, emoji: string) {
    if (activity === this.state.activity) return;
    this.state = setActivity(this.state, activity);
    if (activity !== 'rest') this.events.push({ t: this.state.t, emoji, label: activity });
    this.emit();
  }

  inject(units: number) {
    this.state = injectInsulin(this.state, units);
    this.events.push({ t: this.state.t, emoji: '💉', label: `${units} U insulin` });
    this.emit();
  }

  skip(minutes: number) {
    this.skipUntil = (this.skipUntil ?? this.state.t) + minutes;
    this.emit();
  }

  setProfile(profile: Profile) {
    this.reset(profile);
  }

  setMuscle(kg: number) {
    const before = this.state.muscleGlycogen / (14 * this.params.muscleKg);
    this.params = { ...this.params, muscleKg: kg };
    this.state = { ...this.state, muscleGlycogen: before * 14 * kg };
    this.emit();
  }

  get bg() {
    return bgOf(this.state, this.params);
  }
}

function zeroFlux(): Flux {
  return Object.fromEntries(Object.keys(step(initialState(defaultParams()), defaultParams()).flux)
    .map((k) => [k, 0])) as unknown as Flux;
}

function addFlux(acc: Flux, f: Flux, w: number) {
  for (const k in f) (acc as any)[k] += (f as any)[k] * w;
}
