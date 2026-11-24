# Sugar Sim

Interactive simulation of what the body does with glucose: drink it, wait, fast, and watch blood
glucose, insulin, glycogen stores, blood fat and ketones respond. Bun + Astro, static, for GitHub Pages.

```
bun install
bun run dev     # http://localhost:4321
bun test        # model checks against published human studies
bun run build
```

## The model (`src/body/`)

Organs own their state; `Body` routes what moves between them each tick (¼ min). Every organ reads
the same blood snapshot, and `Body` applies the summed exchanges at the end, so organ order does
not matter.

```
gut ──portal vein──► liver ──► blood ◄──► tissue fluid ──► muscle, fat, other organs
pancreas ──insulin──┘            │
                                 ├──► brain, kidneys (urine above ~180 mg/dL)
fat ◄──── fatty acids ────► blood ──► muscle (burned), liver (ketones) ──► brain, muscle
```

- **Glucose-insulin core: Dalla Man et al. 2007**, published parameters for healthy adults, split into
  organs (gut, pancreas, liver, muscle/fat/other tissues, brain, kidneys). `test/dalla-man.test.ts`
  checks the organ version still reproduces the published model.
- **Added on top** (each with its source in the code): liver glycogen and gluconeogenesis, muscle
  glycogen, how tissues share insulin-driven uptake, fatty-acid release suppressed by insulin, the
  Randle effect, ketones, fasting adaptation, counter-regulation, energy balance, a stomach that
  empties glucose no faster than ~3.3 kcal/min, tissues that burn only what the body needs,
  fat made from glucose once glycogen is full, red cells and lactate (Cori cycle), and the raw
  materials of new glucose (lactate, glycerol, amino acids).
- **Organs don't share by rationing.** All organs read one blood snapshot; every uptake rule must
  fall to zero as its pool empties. `Blood.apply` throws if the sum would go negative.
- **Changed from Dalla Man where it was extrapolated beyond its meal data**: beta-cell secretion
  and tissue uptake below fasting glucose/insulin. Both are marked in the code.

## Tests (`test/`)

One test per study, with the study link, protocol and measured values next to it. Ranges are
mean ± 2 SE unless stated. Textbook ranges (not a single study) are labelled as such.

| Scenario | Studies |
| --- | --- |
| Dalla Man reference meal, basal stability | Dalla Man 2007 |
| 75 g, 98 g, 1 g/kg glucose drinks | Kruszynska 1993, Meyer 2002, Radziuk 1978, Petersen 2001, Kelley 1988, WHO |
| 14-72 h fasting | Landau 1996, Hellerstein 1997, Björkman 1985, Carlson 1994, textbook ranges |
| 300-400 g at once, carbs all day | Brener 1983, Vist & Maughan 1995, Acheson 1988, physiology bounds |
| Glucose and energy bookkeeping | - |
| Six everyday scenarios: carbohydrate and energy balance, store limits | - |

`scripts/probe-*.ts` print trajectories for eyeballing.

## Not modelled yet

Exercise, type 1/2 diabetes, mixed food (fat, protein, fibre), fructose, glycogen cycling in the liver,
fasting hormones (the liver's fasting adaptation stands in for them), kidney gluconeogenesis as
its own organ (counted in the liver), lymph (needed once food contains fat).

Known gaps: by 60 h carbohydrate burning falls ~100% (Carlson 1994: ~85%); the liver's direct
pathway share after 98 g is ~0.83 (Petersen 2001: 0.63); protein's energy share is a fixed 15%
of resting energy plus whatever gluconeogenesis needs from amino acids.

## Deploy

Settings live in `.env` (copy of `.env.example`). In CI the same names are read from GitHub
repository **variables**: `SITE_URL`, `BASE_PATH`, `PUBLIC_GOATCOUNTER_CODE`, `CUSTOM_DOMAIN`.
Pages source must be set to "GitHub Actions".
