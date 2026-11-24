import { Body, type BodyDiff } from '../src/body/body';
const total = (ds: BodyDiff[], f: (d: BodyDiff) => number) => ds.reduce((a, d) => a + f(d), 0);
function run(label: string, doses: [number, number][], until: number) {
  const b = new Body(); const startFat = b.fat.storedG;
  console.log(`\n== ${label}`);
  let i = 0;
  for (let t = 0; t <= until; t += 30) {
    while (i < doses.length && doses[i][0] <= t) b.drinkGlucose(doses[i++][1]);
    const ds = b.run(30);
    const s = b.snapshot();
    const e = { g: total(ds, d => d.energy.glucoseKcal + d.energy.lactateKcal), f: total(ds, d => d.energy.fatKcal), k: total(ds, d => d.energy.ketoneKcal), p: total(ds, d => d.energy.proteinKcal) };
    const all = e.g + e.f + e.k + e.p;
    console.log(`${String(t + 30).padStart(4)}m BG ${s.glucoseMgPerDl.toFixed(0).padStart(3)} ins ${(s.insulinPmolPerL / 6).toFixed(0).padStart(4)} ` +
      `absorbed ${(total(ds, d => d.absorbedMg) / 30000).toFixed(2)} g/min  other ${(total(ds, d => d.otherTissues.glucoseInMg) / 500).toFixed(0).padStart(4)} g/h muscle ${(total(ds, d => d.muscle.glucoseInMg) / 500).toFixed(0).padStart(4)} g/h ` +
      `brain ${(total(ds, d => d.brain.glucoseMg) / 500).toFixed(1)} g/h  liver ${s.liverGlycogenG.toFixed(0)} musc ${s.muscleGlycogenG.toFixed(0)} fatΔ ${(s.fatG - startFat).toFixed(0)}  ` +
      `kcal/min ${(all / 30).toFixed(2)} (glc ${(100 * e.g / all).toFixed(0)}% fat ${(100 * e.f / all).toFixed(0)}% ket ${(100 * e.k / all).toFixed(0)}%) shortfall ${total(ds, d => d.muscle.shortfallKcal).toFixed(1)} stomach ${s.gut.stomachG.toFixed(0)}`);
  }
}
const arg = process.argv[2] ?? 'many';
if (arg === 'many') run('4 x 100 g at once', [[0, 100], [0, 100], [0, 100], [0, 100]], 600);
if (arg === 'spaced') run('100 g every 30 min x 6', [0, 30, 60, 90, 120, 150].map(t => [t, 100] as [number, number]), 720);
if (arg === 'fast') { run('36 h fast', [], 36 * 60); }
