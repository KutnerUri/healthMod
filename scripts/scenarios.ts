// Headless sanity checks: run `bun run scenarios` and compare with textbook ranges.
import {
  ACTIVITIES, FOODS, bgOf, defaultParams, eat, initialState, injectInsulin, setActivity, step,
  type Params, type State, type Profile,
} from '../src/sim/model';

const food = (id: string) => FOODS.find((f) => f.id === id)!;
const fmt = (n: number, d = 0) => n.toFixed(d).padStart(6);

function run(s: State, p: Params, minutes: number, every = 0, label = '') {
  let peak = 0, peakAt = 0, low = 999;
  const start = s.t;
  for (let i = 0; i < minutes; i++) {
    s = step(s, p).state;
    const bg = bgOf(s, p);
    if (bg > peak) { peak = bg; peakAt = s.t - start; }
    low = Math.min(low, bg);
    if (every && (i + 1) % every === 0) row(s, p, `${label} +${((i + 1) / 60).toFixed(1)}h`);
  }
  return { s, peak, peakAt, low };
}

function row(s: State, p: Params, label: string) {
  console.log(
    label.padEnd(22),
    'BG', fmt(bgOf(s, p)), ' ins', fmt(s.insulin, 1), ' liver', fmt(s.liverGlycogen),
    ' muscle', fmt(s.muscleGlycogen), ' fatΔ', fmt(s.fatG - 15000, 1), ' ket', fmt(s.ketones, 2),
  );
}

function settle(profile: Profile = 'healthy') {
  const p = { ...defaultParams(), profile };
  let s = initialState(p);
  // settle insulin/glucose loop for 30 min without letting the clock matter
  for (let i = 0; i < 30; i++) s = step(s, p).state;
  return { p, s };
}

console.log('\n== Baseline steady state (healthy) ==');
{ const { p, s } = settle(); row(s, p, 'settled'); }

for (const id of ['soda', 'bread', 'fruit', 'yam', 'pasta', 'oil']) {
  const { p, s } = settle();
  let x = eat(s, food(id)); let peakI = 0; let at2h = 0;
  for (let i = 0; i < 240; i++) { x = step(x, p).state; peakI = Math.max(peakI, x.insulin); if (i === 119) at2h = bgOf(x, p); }
  const r = run(eat(s, food(id)), p, 240);
  console.log(`eat ${id.padEnd(6)} peak ${fmt(r.peak)} at ${fmt(r.peakAt)} min  2h ${fmt(at2h)}  low ${fmt(r.low)}  insulin peak ${fmt(peakI)}  liver ${fmt(r.s.liverGlycogen)} muscle ${fmt(r.s.muscleGlycogen)}`);
}

console.log('\n== Fasting 72h (healthy) ==');
{ const { p, s } = settle(); run(s, p, 72 * 60, 6 * 60, 'fast').s; }

console.log('\n== Exercise: 45 min run, then soda (healthy) ==');
{
  const { p, s } = settle();
  let r = run(setActivity(s, 'run'), p, 45, 15, 'run');
  r = run(setActivity(r.s, 'rest'), p, 30, 30, 'rest');
  const after = run(eat(r.s, food('soda')), p, 180);
  const { s: s2 } = settle();
  const ctrl = run(eat(s2, food('soda')), p, 180);
  console.log('soda peak after run', fmt(after.peak), ' vs rested', fmt(ctrl.peak));
}

console.log('\n== Walk right after pasta vs sit ==');
{
  const { p, s } = settle();
  let a = eat(s, food('pasta'));
  let r1 = run(a, p, 15); r1 = run(setActivity(r1.s, 'walk'), p, 20); const w = run(setActivity(r1.s, 'rest'), p, 180);
  const sit = run(eat(settle().s, food('pasta')), p, 215);
  console.log('pasta peak sitting', fmt(sit.peak), ' with 20-min walk', fmt(Math.max(r1.peak, w.peak)));
}

for (const prof of ['type2', 'type1'] as Profile[]) {
  console.log(`\n== ${prof}: pasta ==`);
  const { p, s } = settle(prof);
  row(s, p, 'settled');
  run(eat(s, food('pasta')), p, 240, 60, 'pasta');
}
console.log('\n== type1 + 6U insulin with pasta ==');
{
  const { p, s } = settle('type1');
  run(injectInsulin(eat(s, food('pasta')), 6), p, 300, 60, 'pasta+6U');
}
console.log('\n== type1, no insulin, 24h ==');
{ const { p, s } = settle('type1'); run(s, p, 24 * 60, 6 * 60, 'no insulin'); }
void ACTIVITIES;
