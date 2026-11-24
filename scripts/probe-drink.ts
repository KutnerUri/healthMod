import { Body } from '../src/body/body';
for (const g of [25, 50, 75, 100]) {
  const b = new Body(); b.drinkGlucose(g); const out: string[] = [];
  for (const t of [0, 30, 60, 90, 120, 180, 240, 300]) { b.run(t - b.minute); const s = b.snapshot();
    out.push(`${t}:${s.glucoseMgPerDl.toFixed(0)}/${(s.insulinPmolPerL / 6).toFixed(0)}/${s.fattyAcidsMmolPerL.toFixed(2)}`); }
  console.log(`${String(g).padStart(3)} g  min:glucose/insulin µU/FFA  ` + out.join('  '), ` liver +${(b.liver.glycogenG - 65).toFixed(1)} g muscle +${(b.muscle.glycogenG - 350).toFixed(1)} g`);
}
