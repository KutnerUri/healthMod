import { Body, type BodyDiff } from '../src/body/body';
const total = (ds: BodyDiff[], f: (d: BodyDiff) => number) => ds.reduce((a, d) => a + f(d), 0);
const b = new Body();
for (const h of [12, 13, 18, 24, 36, 48, 60, 72]) {
  b.run((h - 12) * 60 - b.minute - 60);
  const ds = b.run(60);
  const all = total(ds, d => d.energyOrigin.carbohydrateKcal + d.energyOrigin.fatKcal + d.energyOrigin.proteinKcal);
  const pct = (f: (d: BodyDiff) => number) => (100 * total(ds, f) / all).toFixed(0).padStart(3);
  const s = b.snapshot();
  const gng = total(ds, d => d.liver.newGlucoseFromLactateMg + d.liver.newGlucoseFromGlycerolMg + d.liver.newGlucoseFromAminoAcidsMg);
  const prod = total(ds, d => d.liver.producedMg);
  console.log(`${String(h).padStart(2)} h BG ${s.glucoseMgPerDl.toFixed(0)} lactate ${s.lactateMmolPerL.toFixed(2)} ket ${s.ketonesMmolPerL.toFixed(2)} | origin carb ${pct(d => d.energyOrigin.carbohydrateKcal)}% fat ${pct(d => d.energyOrigin.fatKcal)}% protein ${pct(d => d.energyOrigin.proteinKcal)}% kcal/min ${(all / 60).toFixed(2)} | new glucose: lactate ${(100 * total(ds, d => d.liver.newGlucoseFromLactateMg) / gng).toFixed(0)}% glycerol ${(100 * total(ds, d => d.liver.newGlucoseFromGlycerolMg) / gng).toFixed(0)}% aa ${(100 * total(ds, d => d.liver.newGlucoseFromAminoAcidsMg) / gng).toFixed(0)}% | Cori share of production ${(100 * total(ds, d => d.liver.newGlucoseFromLactateMg) / prod).toFixed(0)}%`);
}
