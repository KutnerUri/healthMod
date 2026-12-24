# Idea: why processed food may not trigger your own "Ozempic" (Instagram reel)

Recorded 2026-12-07. Status: idea only, nothing built.

## The question

Ozempic mimics GLP-1, a hormone we already make. Why would anyone need the drug?
Eating more should make the GLP-1 cells (L cells) secrete more.

## The story

- L cells are mostly at the far end of the gut: the end of the small intestine
  and the large intestine.
- Highly processed food breaks down fast and is absorbed in the upper small
  intestine, so little of it reaches them.
- When nutrients do reach them, they signal "the intestine is full, slow down",
  before undigested food gets pushed on into the large intestine.
- Food was said to take about 20 minutes to get from the stomach to those cells
  (see the checks below).

## Tie-in with the sugar sim

The upper intestine keeps its sugar output steady by limiting how fast the
stomach empties into it. With dense, highly processed food:

1. A small amount in the intestine is enough to reach maximum sugar absorption.
2. The intestine tells the stomach to hold back.
3. Input stays slow, so the intestine never fills up, yet sugar still enters
   the blood at the maximum rate.
4. Nothing reaches the lower L cells: well nourished, weak satiety.

Contrast: a meal such as good French or Indian cooking can carry less nutrition
and still satisfy more, because more of it travels further down.

## Model sketch

- Stomach, then the intestine as a row of segments from top to bottom.
- Stomach emptying is throttled by how much the upper segments are absorbing.
- Each food has an absorption speed (fast: refined; slow: intact, fibrous).
- L-cell density rises toward the bottom; GLP-1 follows what arrives there.
- GLP-1 slows the stomach and raises satiety.
- Reel visual: two meals side by side, same time axis, showing how far down the
  food gets, the blood sugar rate, and a satiety meter.

## Fact check (2026-12-07)

Based on web search summaries of papers and reviews. Full texts were not read
(the two primary papers tried were blocked), so open the source before quoting
a number.

| Claim | Verdict |
| --- | --- |
| L cells are mostly low in the gut | Broadly the usual view, but not settled. Upper-gut L cells also matter, and human data are limited. |
| Food reaches them in about 20 minutes | Not supported as a general figure. A barium drink study found about 33 min to the end of the small intestine; meals usually take hours to reach the colon. |
| So the early GLP-1 rise comes from low L cells | Unlikely to be direct. Upper-gut L cells or a nerve/hormone relay are the explanations. |
| Lower-gut nutrients slow the stomach and curb eating (ileal brake) | Supported, most clearly for fat. The overall effect on intake can be small. |
| Food structure decides how far nutrients travel | Supported by small studies: intact-cell chickpea meals delivered more to the ileum and raised GLP-1, PYY and fullness. |
| Processed diets make people eat more | Supported: about 500 kcal/day more in a 20-person inpatient trial. |
| ...because they trigger less GLP-1 | Not shown. That trial pointed more to PYY, ghrelin and eating speed, and a later 32-person trial found no GLP-1 difference. |
| GLP-1 release depends on how fast sugar leaves the stomach | Supported: one study needed more than about 1.4 kcal/min into the duodenum to keep GLP-1 up. |
| Obesity means broken GLP-1 | Overstated. One review puts the response about 20% lower; findings are mixed. |
| The drug differs from the natural hormone | Supported: half-life about 2 min against about a week. |

### What this means for the reel and model

- Safe headline: "How your food is built changes how far down your gut it
  gets, and your fullness hormones notice."
- Avoid: "processed food switches off your natural Ozempic", and "20 minutes".
- Tension with the sugar tie-in: a *faster* sugar delivery from the stomach
  raises GLP-1, even from the upper gut. The model needs both an upper and a
  lower source, or it will overstate the effect.
- Best contrast for the two meals: intact legumes against the same ingredient
  milled, rather than one cuisine against another.

### Sources

- Intact-cell chickpea meals: https://www.nature.com/articles/s42255-025-01309-7
  and https://www.nature.com/articles/s41467-026-77714-7
- Ultra-processed inpatient trial: https://pmc.ncbi.nlm.nih.gov/articles/PMC7946062
- Early GLP-1 rise: https://pmc.ncbi.nlm.nih.gov/articles/PMC4740941
- L-cell distribution: https://www.frontiersin.org/articles/10.3389/fendo.2021.694284
- Ileal brake: https://pmc.ncbi.nlm.nih.gov/articles/PMC4808847
- Transit times: https://pmc.ncbi.nlm.nih.gov/articles/PMC3270312
- Duodenal delivery threshold and feedback: https://pmc.ncbi.nlm.nih.gov/articles/PMC507066
- GLP-1 in obesity and diabetes: https://pmc.ncbi.nlm.nih.gov/articles/PMC10972717
- Semaglutide levels: https://onlinelibrary.wiley.com/doi/full/10.1002/dmrr.3699

## The animation (2026-12-24)

A separate page, `/glp1/`, code in `src/experiments/glp1/`. It may be combined
with `/organs/` later. The 3D part waits until the organ model is working.

- **Simulate first, then play.** Compute the whole meal once, then the page only
  plays it back. That gives pause, scrub, a speed control and jumps to the key
  moments, all from the same run.
- **Time.** Show the clock and the speed on screen, so fast-forward is never
  mistaken for real time.
- **Food path.** The organ model draws the stomach, small intestine and colon as
  tubes along point lists (`anatomy/torso.ts`), so food can move along them.
- **Likely tweak.** The drawn small intestine is much shorter than the real one.
  Map distance along the drawn tube to distance along a real gut.
- **Keep apart.** The simulation knows nothing about 3D, so it can be built and
  tested before the organs are ready.

## Built (2026-12-24)

`/glp1/` shows whole against milled chickpeas over 8 hours, with play, speed,
scrubbing and five steps per meal. Code and tests in `src/experiments/glp1/`.
The model's rates are chosen to behave like the studies above; they are not
measured. Fullness in particular is a rough mix of stomach content and GLP-1.
Linked from the home page.

## Stage times in the animation (checked 2026-12-24)

- Typical adult ranges (swallowed capsule): stomach 2–5 h, small intestine 2–6 h, large intestine 10–59 h.
  https://pmc.ncbi.nlm.nih.gov/articles/PMC4015195
- Stomach: a lentil meal slowed the emptying of a later meal more than bread did (10 people, Gastroenterology
  1992). https://www.gastrojournal.org/article/0016-5085(92)90159-V/fulltext
- Whole way through: about 37 h at 18 g fibre a day against 44 h with none added; effects in healthy people are
  small. https://www.ncbi.nlm.nih.gov/books/NBK619144/
- Small intestine: nothing found that shows a difference, so both travel at the same speed.
- No study found that times whole chickpeas against white bread stage by stage. The sizes used are guesses in the
  directions above.
