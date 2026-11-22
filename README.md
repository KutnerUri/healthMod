# Sugar Sim

Interactive simulation of what the body does with carbs: eat, move, fast, and watch blood
sugar, insulin, glycogen stores, fat and ketones respond. Bun + Astro, static, for GitHub Pages.

```
bun install
bun run dev         # http://localhost:4321
bun run scenarios   # headless model checks against textbook ranges
bun run build
```

## Structure

- `src/sim/model.ts`: the physiology. Pure functions: `step(state, params) → { state, flux }`.
  All constants and the reasoning behind them live here.
- `src/sim/store.ts`: `Sim` runs the model in sim-time, keeps history and events, notifies listeners.
- `src/ui/*`: view only (SVG flow diagram, canvas chart, controls). Reads `Sim`, calls its actions.
- `scripts/scenarios.ts`: meals, 72 h fast, exercise, type 1/2. Run it after any model change.

## Deploy

Settings live in `.env` (copy of `.env.example`). In CI the same names are read from GitHub
repository **variables**: `SITE_URL`, `BASE_PATH`, `PUBLIC_GOATCOUNTER_CODE`, `CUSTOM_DOMAIN`.
Pages source must be set to "GitHub Actions".
