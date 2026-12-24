# Torso

A 3D body with its organs, for any page to use. `/organs/` is the first one.

```ts
import '../../torso/labels.css';
import { SHOTS, StomachContents, mountTorso } from '../../torso';

const viewer = await mountTorso({ canvas, labels, layers: [new StomachContents()] });
viewer.show({ view: 'whole', cut: 0, skin: 0.35, names: true, hidden: new Set(), selected: ['stomach'],
  clear: ['stomach'], layers: ['stomach contents'] }, { shot: SHOTS.whole });
```

The page needs a `<canvas>` with a size, and an empty `<div class="torso-labels">` over it.
Each `show` describes the whole picture. With `animate: true`, the viewer finds its own way there: a cut slides
shut and turns to glass, the body turns, and the new cut slides open.

The interface around it comes from `src/explorer/`. Give `mountTorso` its `insets`, so the body is centered in the
room that the controls leave free. `src/experiments/organs/app.ts` shows how the two fit together.

## What moves

Everything is off until you ask for it, eases in and out, and stands still for people who prefer reduced motion.

| In `motions` | What it does |
| --- | --- |
| `breathing` | The diaphragm drops 2 cm and pushes the organs down; belly and ribs move out. Also on the face of a cut. |
| `heartbeat` | The heart squeezes, and a push runs down the aorta. |
| `digestion` | Rings squeeze their way along the food pipe, stomach and intestines. |

These layers show what flows through it. They only show in whole views, so make what is around them see-through with `clear`.

| Layer | Its name in `layers` | Goes with |
| --- | --- | --- |
| `mealLayer()` | `meal` | `digestion` |
| `juiceLayer()` | `juices` | `digestion` |
| `foodLayer()` | `food` | `digestion` |
| `airLayer()` | `air` | `breathing` |
| `bloodLayer()` | `blood` | `heartbeat` |
| `urineLayer()` | `urine` | |

`paused: true` holds everything. The shapes in `anatomy/` do not know about any of this, so `partAt`, names and
distances are those of a body between two breaths. Distances are not drawn while it breathes.

### Your own meal

`mealLayer` is one soft body from the throat to the end: mouthfuls, soup in the stomach, and poop that takes shape in the
large intestine. By default there is always a next meal coming. `mealLayer({ stomach, fill })` takes how full the stomach is, and how
wide the food is anywhere else, from a simulation. For separate dots, use `foodLayer`:

`foodLayer(meal)` draws any list of `FoodBit`s. `meal` is called for every frame, so it can read the result of a simulation:

```ts
const layers = [foodLayer(() => bitsAt(clock.minutes))];
viewer.show({ ...state, motions: ['digestion'], layers: ['food'], clear: ['stomach'], gutSpeed: { stomach: 0.3 } });
```

- `along` is in mm from the throat, along the gut as drawn. `GUT_START[i]` is where section `i` of `GUT` begins.
- `aside` is the place across the tube: `[0, 0, 0]` is the middle, length 1 the wall, more is outside.
- `gutSpeed` slows a section's squeezes, or stops them with 0. The bits only go where `meal` puts them.
- The layer draws only while something moves. If your own clock runs while `paused` is set, call `show` for each frame.
- `steadyMeal` is the default: every stage at once, without beginning or end, and not in real time.

## Three levels

1. **The body**: what is where. `anatomy/`, no drawing.
2. **The view**: which cut, which parts are solid, see-through or hidden, and how the camera gets there. `scene/`.
3. **The experience**: words, buttons and guides. In `src/experiments/`, and only that part differs per page.

## What is in it

| Folder | What it does |
| --- | --- |
| `anatomy/` | Shapes, sizes and positions in mm. No drawing. `gut.ts` is the way food goes, as one path. `motion.ts` is how the body moves. |
| `scene/` | Draws it: cuts, glass, camera moves, names. |
| `layers/` | Things added to the body. `layer.ts` says what one is; `dots.ts` draws many small balls; `food.ts` and `flows.ts` use it. |
| `test/` | Checks the anatomy against the numbers in `ideas/organs-3d.md`. |

+x is the person's left, +y is up, +z is the front, and 0 is the middle of the second lumbar vertebra.

## Adding to it

Import only from `index.ts`, and keep what belongs to one experience in its own folder.

- **Something that moves in the body** is a `Layer`: a three.js object, and an `update` that places it.
  Set `moving` if it changes by itself. `GUT[i].at(t)` gives a point in the gut and its radius.
- **A tour, buttons or text** belong to the experience. See `src/experiments/organs/`.
- **A new or changed organ** belongs here. It changes every page that shows the body.

## When several people or agents work at once

- One at a time changes `src/torso/`, in a small commit of its own. Others only add to their own experience.
- Add rather than rename. What `index.ts` exports is a promise to the other pages.
- After a change here, run `bun test src/torso` and look at every page that uses it.
- Need something that is missing? Make it in your experience first, and move it here once it works.

## Limits

One average adult lying on their back. The small intestine is drawn about ten times too short, so movement in
it needs its own scale of time and distance. The organs bend, but do not fill or empty. The heart has no separate rooms, and there is no vein from the gut to the liver.
