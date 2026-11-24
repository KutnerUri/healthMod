import { Body } from '../src/body/body';
const b = new Body(); const kg = b.weightKg;
for (const h of [12, 14, 18, 22, 24, 30, 36, 42, 48, 60, 72]) {
  b.run((h - 12) * 60 - b.minute);
  const d = b.run(60); const prod = d.reduce((a, x) => a + x.liver.producedMg, 0); const gng = d.reduce((a, x) => a + x.liver.gluconeogenesisMg, 0);
  const s = b.snapshot();
  console.log(`${String(h).padStart(3)}h BG ${s.glucoseMgPerDl.toFixed(0)} ins ${s.insulinPmolPerL.toFixed(1)} FFA ${s.fattyAcidsMmolPerL.toFixed(2)} ket ${s.ketonesMmolPerL.toFixed(2)} liver ${s.liverGlycogenG.toFixed(1)}g prod ${(prod/kg/60).toFixed(2)} gng ${(gng/prod*100).toFixed(0)}% brainKet ${(d.at(-1)!.brain.ketonesMmol/d.at(-1)!.minutes).toFixed(3)} short ${d.reduce((a,x)=>a+x.muscle.shortfallKcal,0).toFixed(1)}`);
}
