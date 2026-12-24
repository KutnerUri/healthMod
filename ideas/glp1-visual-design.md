# GLP-1 reel: visual design proposal

Written 2026-12-24, after looking at `/glp1/` at 375×812, in both themes, with both meals. Nothing here is built.
The story and its limits come from [glp1-satiety-reel.md](glp1-satiety-reel.md).

## The idea in one line

**A warm gold river of food, and a teal answer from the body.** The body shows *where*. Two straightened guts
under it show *how far*, whole against milled, side by side. Time runs as one unbroken flow.

## What the page shows today, on a phone

| What I saw | Why it matters |
| --- | --- |
| The top controls and the number panel end at y 314 of 812. The slider starts at 511. The free band is about 200 px, and the gut is about 130 px tall. | The subject gets about a sixth of the screen. |
| The coils of the small intestine overlap, and the pelvis and spine are as bright as the gut. | "Far down the gut" cannot be read from the picture. Low on screen is not the same as late in the tube. |
| Only one meal's body is visible. The other exists as a dashed line in a 24 px chart. | The comparison, which is the story, is the hardest thing to see. |
| The glow is large round sprites drawn over everything. Around 7:00 it is one big purple blot on the right colon. | It looks like a stain or swelling, not like cells. |
| Food is balls of two or three colors. Whole and milled differ by ball size (4.2 against 2.4 mm), a few pixels on a phone. | The difference is invisible. |
| Pink GLP-1 sparks, purple glow, purple chart lines. | The color reads as poison, as you said. |
| On light, the body is very pale and the glow turns into a lilac smear. | The current effect only works on dark. |

## 1. Visual language

### Two colors that mean something

- **Gold is food.** It keeps one hue everywhere: in the stomach, in the gut, and leaving for the blood.
- **Teal is your body answering.** L cells, GLP-1, the brake on the stomach, and GLP-1's share of fullness.

Everything else is a quiet body: walls, bones, skin. A viewer learns two colors in three seconds, so the
on-screen legend can be two words.

| Role | Dark theme | Light theme | Note |
| --- | --- | --- | --- |
| Page background | `#17130F` warm near-black | `#FBF7F1` (as now) | Today's dark `#121113` leans violet. |
| Food, whole (chickpea gold) | `#F0B440` | `#AD7300` | |
| Food, milled (pale flour) | `#F6DC9C` | `#D3A94F` | Always smooth, never grained. |
| Empty husk and fibre | `#A88A5C` | `#7A6244` | Deeper `#8A5A35` in the colon. |
| Food crossing into blood | `#F0B440` fading to `#F0654A` | `#AD7300` fading to `#B83A26` | |
| L cell at rest | `#4F7F77` | `#7FAAA2` | Small and dim. |
| L cell awake, GLP-1 | `#3FD6C0`, centre `#D9FFF6` | `#00796B`, centre `#3FB8A6` | |
| Brake ring on the stomach | `#3FD6C0` | `#00796B` | |

No purple anywhere. That includes the chart lines, the legend dots and the words in `story.ts` ("A purple glow…",
"pink sparks").

**Color-blind check.** I ran a standard simulation of the three kinds of color blindness over these values.
Gold against teal stays clearly apart in all three on dark (color difference 15 to 25, where about 8 is easy to
confuse) and on light (11 to 22). A leaf green instead of teal fails: for red-blind eyes it is almost the same as
the gold (difference 4). Gold fading to red is weaker for red-green blindness (about 7 on light), so it must never
be the only cue: blood is always *short motes leaving the wall*. On light, whole gold has 3.8 contrast on the
background; milled gold has only 2.1, so give its strip a thin dark edge.

### Food: a river, not balls

One soft, continuous body from throat to colon, which `mealLayer` already draws. Its **width is how much food is
there**, taken from the simulation. This carries the whole argument, because in the model both meals move down at
the same speed. What differs is how much survives: the whole meal's river is still full far down, and the milled
one runs thin and dry in the upper coils.

Whole against milled, without balls:

| | Whole | Milled |
| --- | --- | --- |
| Surface | Grain: a fine mosaic of rounded cells with paler walls, like a thick lentil stew | Smooth and creamy, like batter |
| Color | Deep chickpea gold | Pale flour gold |
| Over time | The grain stays while the gold drains from inside it, leaving straw-brown husks | Thins and fades evenly |
| In the stomach | A pool with soft lumps | A flat, even pool |

The grain is a pattern on the surface that scrolls along the tube, so it also shows which way food is moving.
Each cell of the mosaic is a few millimetres: it reads as texture, not as objects.

### L cells

Fixed points **set in the wall**, a few hundred of them, sparse at the top and crowded toward the end
(`lCells(x)` already gives the density). They ride the squeezes with the wall.

- **At rest:** tiny, dim teal flecks. Visible from the first second, so the viewer can see *the cells are waiting
  down there* before anything arrives. This is the setup for the payoff.
- **Awake:** each swells about 2.5 times, brightens to teal with a pale centre, and gives one slow puff as it
  releases. Neighbours wake at slightly different moments, so a lit stretch twinkles like dew.
- No large overlapping sprites. A faint halo per cell is enough.

### GLP-1 and where it goes

Today sparks fly straight across the belly to the stomach, which looks like something leaking. Instead:

- Three fixed, faint, curved **threads** from the upper, middle and lower gut to the outlet of the stomach.
- **Short pulses of light** travel up them. Pulses, not balls: it is a message.
- Pulses come more often and brighter as GLP-1 rises. A thread lights only when its cells are awake, so the lower
  thread lighting up late is a clear event.
- The sources step says it once: "Really it travels by the blood and by nerves."

*Alternative:* puffs that rise from the cells and dissolve just outside the wall, with the effect appearing at the
stomach. More truthful about the route, but the cause and effect are much weaker on a phone.

### Into the blood

Short, fine motes that leave the wall sideways, shrink, and turn from gold to warm red. No travel further than
about one gut width. Their number follows uptake. Milled: a dense fringe high up, early. Whole: a thinner fringe
that goes on much further down.

### The braked stomach

The model already slows the stomach's squeezes, but nobody can see that. Add, at the outlet:

- a **teal ring** that tightens and brightens with `1 - stomachSpeed`, where the threads arrive;
- the river just past it becomes visibly **thinner**;
- the slower squeezes, as now.

The brake is never a red stop sign. The outlet narrows gently; it does not close. The model's brake only goes down
to 0.67 of free speed, and the fact check says the real effect on intake can be small.

### Fullness

One horizontal bar per meal, filled in **two parts**: gold for "stomach still holds food", teal for "GLP-1". This
is how the model computes it (`stomach/500 + 0.7·glp1`), and it explains itself: early fullness is mostly gold for
both meals; hours later only the whole meal still has teal in its bar. Label it "Feeling full (a rough estimate)".
No face, no emoji, no number.

## 2. Time

### Is the motion continuous today? No.

The body's squeezing and the particle drift are smooth. Everything driven by the meal is not:

| Cause | Where | What you see |
| --- | --- | --- |
| The state is read at whole minutes: `runs[meal][Math.floor(minute)]` | `app.ts:39` | At 5 min/s the meal updates 5 times a second; at 1 min/s, once. The main stutter. |
| A new portion leaves the stomach every 3 minutes, fully formed | `sim.ts:19, 72` | A lump pops into the duodenum every 0.6 s. |
| Sparks pick their starting cell from the *current* weights | `bits.ts:93` | A spark in mid-flight jumps to another path. This is the worst flicker. |
| Dot counts are rounded (`round`, `ceil`, a cut at `free < 0.15`) | `bits.ts:22, 32, 56–57, 88` | Dots blink in and out. |
| A food dot turns into a fibre dot at a threshold | `bits.ts:37` | Sudden change of color and size. |
| The colon glow squeezes many spots into a short stretch with a wide tube | `bits.ts:12`, `glow.ts:8` | A blot that swells. |
| Next, Back and the meal buttons call `seek` | `app.ts:108–113` | A cut of up to hours. |

Fixes, in the experiment only:

1. **Read between minutes.** `momentAt(t)` blends the two nearest minutes: numbers linearly, portions matched by
   `id`, a newborn portion fading up over its first 3 minutes.
2. **Draw from a smooth profile, not from portions.** Each frame, spread every portion over about 0.3 m and add
   them into one curve: food per meter. The river, the strips, the L cells and the motes all read that curve.
   Portions then cannot be seen at all.
3. **Never count with whole numbers.** Keep a fixed set of dots and fade each by size.
4. **Stable sources** for the pulses (the three threads), with their phase added up frame by frame.
5. **Glide on jumps:** ease the clock to the target over about 1.5 s, forwards or back.

### One flow, changing pace

Two clocks, kept apart:

- **The body** (squeezes, grain scroll, pulses, motes) always runs at the same calm screen speed. It is what makes
  the picture feel alive and continuous.
- **The meal** (where the food is, how awake the cells are) runs faster through quiet hours and slower when
  something happens.

Because the body never speeds up, a change in meal pace is very hard to notice. Proposed curve, with smooth
blending between the points (meal minutes per screen second):

| Meal minute | 0 | 30 | 90 | 140 | 260 | 320 | 400 | 480 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pace | 4 | 10 | 18 | 11 | 11 | 20 | 34 | 40 |
| Why | swallow | food leaves the stomach | quiet travel | food reaches the lower gut (124), whole overtakes milled (about 150) | lower gut at work | fading | long tail | |

The whole 8 hours takes **33.5 s**. No step changes the pace faster than a viewer can follow, and it never stops
or jumps. Set the points by hand, not from a formula of "how much changes": the story beats are what need room.

*Alternative:* one constant pace of 14 min/s (34 s). Simpler and beyond any doubt, but the milled meal's early
rise is over in 3 s.

### Saying honestly that hours pass

Replace the digital clock and "5 min/s" with an **hour ribbon** across the bottom of the picture:

- A line with a dot that moves **at constant screen speed**. This is what the eye reads as continuous.
- Hour marks on it, placed where the pace curve puts them: 1 h at 7.7 s, 2 h at 11.5, 3 h at 16.8, 4 h at 22.3,
  5 h at 27.2, 6 h at 30.0, 7 h at 31.9, 8 h at 33.5.
- The marks are visibly closer together where time is compressed. Nothing is hidden: the unequal spacing *is* the
  statement that the pace changes.
- One soft line of words above it: "about 3 hours later". It changes on the half hour. No minutes.
- "Time-lapse" in small type at the start of the ribbon.

This changes the earlier note in the story file ("show the clock and the speed"). The purpose, never being mistaken
for real time, is kept by the marks and the word "time-lapse". The first hour is the riskiest, because 8 s for one
hour could feel like "it happens fast": the captions there must say "minutes", then "hours".

### Controls

- **Speed buttons:** remove all four. There is one pace.
- **Play and pause:** tap the picture, plus one small button by the ribbon.
- **Slider:** becomes the hour ribbon itself. Its position is in screen seconds, so the thumb moves evenly and
  keyboard users keep a range input. Replace the shared slider on this page rather than changing the explorer.
- **Five steps:** no longer five stops per meal that you click through. They become **five captions that fade in
  during one continuous play**, each about both meals. Tapping Next glides to the next one.

| From | Caption (draft) |
| --- | --- |
| 0 | Same chickpeas. One with its cells whole, one milled to flour. |
| 30 min | Milled is taken up fast, high up. GLP-1 rises early. |
| 2½ h | Whole cells carry food further down, where most GLP-1 cells are. |
| 4 h | More GLP-1: the stomach slows, and fullness lasts longer. |
| 7 h | How your food is built changes how far down your gut it gets. |

"Most L cells are low" is the usual view but not settled, and nothing here says processed food switches GLP-1 off.
Keep the existing disclaimer, and add "made-up model, shaped on small studies" on the end frame of the reel.

## 3. Layout for the reel

### One body, two straight guts

```
┌──────────────────────────┐
│  caption, two lines      │   about 70 px
│                          │
│       3D belly           │   about 400 px: stomach to colon fills it
│  (one meal, chosen)      │
│                          │
│ Whole   ▮▮▮▮▮▮▮▬▬▬▬──○○○ │   the two strips, about 56 px each
│ full    ███████▓▓▓       │
│ Milled  ▮▮▮▬─────────○○○ │
│ full    ████             │
│ ·──1h──2h───3h────4h──▷  │   hour ribbon, 40 px
└──────────────────────────┘
```

**Body:** at least 45% of the height, against about 16% for the gut today. Frame only stomach to colon. Hide the
pelvis and spine; the faint skin outline is enough to say "this is your belly".

**The strips** are the new centre of the design. Each is the gut pulled straight, left to right: stomach,
duodenum, 6 m of small intestine, large intestine. The same river, the same teal cells, the same colors as in 3D.

- At its true proportions, which the 3D body cannot show (its small intestine is ten times too short).
- A faint mark at 3.5 m, labelled "lower gut".
- The teal flecks are visibly crowded on the right, in both strips alike. Then gold reaches them in one strip and
  hardly in the other. **That single picture is the reel.**
- A small stomach shape at the left end shows its level and the teal brake ring.
- Under each strip, its two-part fullness bar.

While the video plays, thin lines can briefly tie a stretch of a strip to the same stretch in the body, once, at
the start, so the viewer learns that the strip is the gut.

**What goes:** the three line charts, the legend box, the "past the upper gut" percentage, the speed buttons, the
Front/Back switch and title bar in recording mode. Charts and the percentage can stay in the menu for people who
want them; the percentage is a made-up model's output and should not be a headline number.

**Which meal is in 3D:** whole, by default. Tapping a strip switches the body to that meal at the same moment.
Both strips always run.

*Alternative:* no strips; play the milled day in the body, then the whole day. It is calmer and each scene is
bigger, but it takes twice as long and asks the viewer to remember the first run.

**Recording mode:** `?reel=1` hides all chrome, plays once, and ends on a still with both strips and the headline.
Instagram lays its own text and buttons over roughly the bottom fifth, the top tenth and the lower right edge (from
memory: check with a test upload). Keep strips and captions inside a middle band of about 9:16.

**Theme:** record on warm dark. Glowing cells and translucent organs read far better there. *Alternative:* cream,
which feels more like food and less like a medical scan, but needs opaque organs' edges and dots with dark rims.

## 4. What to build first

In order. S is under 100 lines, M is 100 to 250, L is more. All in this experiment unless marked **torso**.

| # | What | Files | Size |
| --- | --- | --- | --- |
| 1 | New colors, no purple: glow, sparks, legend, charts, words. Answers your main complaint first. | `glow.ts`, `bits.ts`, `pages/glp1.astro`, `story.ts` | S |
| 2 | Smooth motion: `momentAt(t)`, the food-per-meter profile, fades instead of counts | new `flow.ts`, `app.ts`, `bits.ts`, a test | S–M |
| 3 | Pace curve and hour ribbon; drop speed buttons; glide on jumps | new `pace.ts`, `app.ts`, `pages/glp1.astro`, a test | M |
| 4 | The two straight guts with fullness bars, on a 2D canvas | new `strips.ts`, `app.ts`, `pages/glp1.astro` | M |
| 5 | Phone layout: big belly, captions instead of cards, `?reel=1` | `app.ts`, `pages/glp1.astro`, `story.ts` | M |
| 6 | L cells in the wall, three signal threads, brake ring; delete the sprite glow | new `cells.ts`, `app.ts`; delete `glow.ts` | M |
| 7 | River in 3D with `mealLayer({ fill, stomach })`, fed from the profile; remove the food balls | `app.ts`, `bits.ts` | S–M |
| 8 | **torso:** what `mealLayer` needs for our two meals (below) | `src/torso/layers/meal.ts` | S–M, by the other session |

Do 1 to 4 and look at it before the rest. The strips may turn out to carry the story so well that the 3D work can
be lighter.

### To ask the session that owns `src/torso`

`mealLayer` already accepts `fill` and `stomach`, so item 7 can start today. It still has its own colors (orange,
olive with bile, brown), its own soft lumps and its own yellow dots, which would fight this design. Ask for
additions that leave today's behaviour as the default:

1. `color?(along, frame, into)` for the tube and the stomach pool.
2. A way to turn off, or replace, the built-in stomach lumps and uptake dots (`bits: false`).
3. `grain?(along, frame)` from 0 to 1: the cell mosaic on the surface, scrolling with the flow.

If that has to wait, copy the tube part of the layer into the experiment (about 80 lines), as the torso README
suggests, and move it back later.

Not needed from torso: L cells, threads, ring and strips. They use only `Layer`, `gutAt` and `squeezeAt`'s values,
which are already public.

## Choices for you

1. **Teal** for the body's answer (recommended), or a leaf green, which some color-blind viewers cannot tell from
   the gold.
2. **One body and two strips** (recommended), or two full runs one after the other.
3. **Changing pace with an honest hour ribbon** (recommended), or one constant pace.
4. **Warm dark** for the recording (recommended), or cream.

## Not checked

- I judged motion from still frames and the code, not from a recording.
- The colors are computed, not yet seen on the model. Lighting and glass will shift them.
- The pace numbers are a first guess: tune them by watching.

## Feedback and the flat try (2026-12-25)

The straight 3D lines were too schematic: organs should keep their shapes. Balls
did not read as L cells or GLP-1. `/glp1-2d/` tries a flat drawing instead: the
digestive system in its own shape, plant cells as food, and a close look at the
wall where L cells are cells that light up and send out waves.

## Current direction (2026-12-25)

The 3D body turns into a flat drawing of the same layout, then into two: whole
and milled. The gut wall is stroked gold where L cells are awake, and food is
green plant cells. This replaces the teal and gold scheme above. No balls for L
cells or GLP-1, no straight pipes, no cell diagram.
