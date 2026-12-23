# Explorer

A page with a 3D model that fills the screen, and a small interface on top. `/nose/` and `/organs/` use it.
You bring the model and the text. The explorer brings everything else:

- a guide card with short steps, Back and Next, and one or more guides
- view buttons, with one line that says what you are looking at
- if you like, a start card to choose a guide from
- a slider, on the side or above the card on a phone
- a menu with switches, settings, the list of parts and the sources
- "Back to this step's view" once the visitor has looked around
- layouts for computers and phones, light and dark, and the keyboard

| File | What it is |
| --- | --- |
| `Explorer.astro` | The markup and styles. A later design system would replace this file. |
| `explorer.ts` | Runs the controls. Knows nothing about 3D. |
| `pace.ts` | Keeps a three.js model smooth: fewer pixels while frames run late, sharp at rest. Optional. |

## Using it

Page (`src/pages/<name>.astro`), inside `Base`:

```astro
<Explorer
  title="Inside the nose"
  label="3D model of the nose. Arrow keys turn it, plus and minus zoom."
  views={[['side', 'Side'], ['front', 'Front']]}
  guides={[['nose', 'The nose']]}
  toggles={[['labels', 'Labels']]}
/>
```

Code. The ids match the ones above, and TypeScript checks them against your own types:

```ts
const explorer = new Explorer<View, PartId, 'nose'>({
  guides: { nose: STEPS },          // each step: title, text, and optionally note and look
  looks: { side: 'Cut down the middle.', front: 'You are face to face.' },
  parts: [{ id: 'septum', name: 'Septum', text: 'The wall in the middle. …', color: '#f0e6c0' }],
  showing: () => ({ … }),           // what the model shows now; the controls follow it
  onStep(guide, index, atOnce) { … }, // the rest: change your own state and model
  onView(view) { … },
  onPick(part) { … },
  onSlide(value) { … },
  onToggle(id) { … },
  onHide(part, hide) { … },
});
const viewer = new Viewer(explorer.canvas, explorer.labels, …);
explorer.start();
```

Your model tells the explorer two things: `explorer.pick(part)` when a part is tapped, and
`explorer.turned()` when the visitor turns or zooms. `explorer.insets()` says how much room the
controls cover, so you can center the model in what is left. Ask for it again when the size changes.

`experiments/nose/app.ts` is a complete example.

## Optional

- **A start card**, for more than two or three guides. Give `Explorer.astro` a `start` (the name of the button that
  leads back), and each guide a few words and a color. Give `Explorer` a `start` card, `onStart`, and `guideFor` if a
  tap on a part should open its guide. `experiments/organs/app.ts` does this.
- **A setting with a few values**, such as solid, see-through or off: `settings` in both, and `onSet`.
- **Your own line** about what you are looking at: `look` in `showing()`. Call `explorer.refresh()` when it changes.

## Writing the text

One sentence, one job: `look` says what you are looking at, `text` what is there or what happens,
and `note` something extra that is good to know. One or two short sentences each.
