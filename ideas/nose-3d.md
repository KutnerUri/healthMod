# Interactive 3D nose

A brief built twice, independently, by two models (`/nose-claude/` and `/nose-gpt/`), to see which
gives the better result. Neither is linked from the home page until one is picked.

## The question it answers

"I never quite understand what's going on inside the nose. How is the space behind the nose
configured? Where are all the spaces? Where are the sinuses?"

The visitor is curious, not a medical student. After two minutes they should be able to say: the nose
goes straight **back**, not up; it is a tall narrow slot on each side of the septum, with three shelves
on its outer wall; both slots open into one shared space behind, which leads down to the throat; and the
sinuses are air pockets in the surrounding bone, each connected to the slot by a small opening.

## What must be in it

Head frame, in mm, for scale: nostrils at the front, cavity about 70-75 long from nostril to choana,
45-50 floor to roof at its tallest, each side a few mm wide at the roof and about 15 at the floor.

- **Outer nose and face**, enough to orient yourself, able to fade away.
- **Septum**, 2-4 mm thick, on the midline.
- **Nasal cavity**, left and right: vestibule, floor (the hard palate), narrow roof (cribriform plate).
- **Turbinates**, three per side, hanging from the outer wall and curling down and inward: inferior (the
  largest, 50-60 long), middle, superior (small, far back). The passage under each is its meatus.
- **Choanae**, the two back openings (about 25 high, 13 wide), into the single **nasopharynx**, which
  turns down behind the soft palate to the throat. **Eustachian tube** openings on its side walls, level
  with the back end of the inferior turbinates.
- **Sinuses**, all paired, and not symmetrical in real people:
  - Maxillary: in the cheekbones, largest, about 35-40 per side, a pyramid pointing outward.
  - Frontal: in the forehead just above the brows.
  - Ethmoid: a honeycomb of small cells between the eyes; anterior and posterior groups.
  - Sphenoid: deep, behind the ethmoids at the center of the head, above the nasopharynx.
- **Drainage**, which is the part people get wrong:
  - Frontal, maxillary, anterior ethmoid -> middle meatus.
  - Posterior ethmoid -> superior meatus.
  - Sphenoid -> sphenoethmoidal recess, above and behind the superior turbinate.
  - Tear duct (nasolacrimal) -> inferior meatus.
  - The maxillary opening is **high** on its inner wall, so it drains badly when upright.
- Useful landmarks: eyes, mouth or palate, throat.

## What you can do with it

- Orbit and zoom, by mouse and touch.
- Show, hide or fade the parts; see the air spaces as solid shapes ("a cast of the air").
- Cut it: at least a slice from the side and one from the front.
- Tap a part to get its name and one or two plain sentences on what it is and does.
- Watch where air goes when breathing in, and where each sinus drains.
- A short guided path for someone who does not know what to click.

## Rules

- Geometry is generated in code. No downloaded models, textures, fonts or CDN scripts.
- Page `src/pages/<slug>.astro` in the `Base` layout; code in `src/experiments/<slug>/`. `three` is
  installed; add no other dependency. Do not edit shared files.
- Works at 375 px wide and on desktop, in light and dark. Usable by keyboard. Respects reduced motion.
- Loads to a visible model in about 2 seconds on a laptop, and orbits smoothly.
- TypeScript, readable: small modules, anatomy kept as data apart from rendering, no dead code.
- `bun run check` and `bun run build` pass.
- Says it is a simplified model, not medical advice.

## How they are compared

Correct anatomy first (positions, proportions, connections), then how fast it answers the question above,
then looks, then feel on a phone, then code quality.
