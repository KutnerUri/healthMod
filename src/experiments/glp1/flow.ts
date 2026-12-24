/** Reads the simulation between its whole minutes, so that nothing moves in steps. */
import { MINUTES, type Moment, type Portion } from './sim';

const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function momentAt(run: readonly Moment[], minute: number): Moment {
  const t = Math.min(MINUTES, Math.max(0, minute));
  const a = run[Math.floor(t)], b = run[Math.min(MINUTES, Math.floor(t) + 1)], u = t % 1;
  if (!u || a === b) return a;
  const before = new Map(a.portions.map((p) => [p.id, p]));
  const portions = b.portions.map((q): Portion => {
    const p = before.get(q.id);
    // A new portion eases in at the start of the gut.
    if (!p) return { ...q, x: q.x * u, free: q.free * u, locked: q.locked * u, share: q.share * u };
    return { ...q, x: mix(p.x, q.x, u), free: mix(p.free, q.free, u), locked: mix(p.locked, q.locked, u), fibre: mix(p.fibre, q.fibre, u) };
  });
  const number = (key: Exclude<keyof Moment, 'portions'>) => mix(a[key], b[key], u);
  return {
    portions,
    stomach: number('stomach'), uptake: number('uptake'), glp1: number('glp1'), upper: number('upper'), lower: number('lower'),
    fullness: number('fullness'), stomachSpeed: number('stomachSpeed'), absorbed: number('absorbed'), reachedLower: number('reachedLower'),
  };
}
