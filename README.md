# healthMod

Small interactive experiments about how the body works, each on its own page. Static Astro + Bun
site for GitHub Pages, based on the `astro+bun` template.

```sh
bun install
bun run dev       # local dev server with hot reload
bun test          # every experiment's tests
bun run check     # type-check (the deploy runs it too, before building)
bun run build     # static build into dist/
```

## Experiments

| Page | What it is |
| --- | --- |
| `/sugar-sim/` | [What the body does with glucose](src/experiments/sugar-sim/README.md) |
| `/nose/` | A 3D nose and sinuses to turn and cut |
| `/organs/` | A 3D torso that breathes and digests |
| `/glp1/` | How far whole and milled food gets, and what GLP-1 does |

`/glp1-reel/` is the film for a video. It exists only on the dev server.

Ideas not built yet are in `ideas/`.

## Adding one

1. Create `src/pages/<name>.astro`, wrapped in the `Base` layout. Its URL is `/<name>/`.
2. Put its code and tests in `src/experiments/<name>/`.
3. Add it to `src/experiments/index.ts` so the home page links to it.

Experiments are independent: each can bring its own styles, or a UI framework through an Astro
integration. Only `Base`, `src/styles/global.css` and analytics are shared.

## Deploy

1. Edit `.env` (committed, public): `SITE_URL`, `SITE_NAME`, `GOATCOUNTER_CODE`. Local overrides go in `.env.local`.
2. On GitHub: Settings → Pages → Source: GitHub Actions, and set the custom domain if there is one.

Pushing to `main` then publishes. `SITE_URL` includes the folder when there is one (`/healthMod/` on github.io), on the dev
server too. Start links to other pages with `import.meta.env.BASE_URL`. `Base` asks search engines to stay away for now.
