# roughlogic.com Specification v2056 -- Cut Eleven Off-Brand Tiles (CUT): Home Kitchen, Aquarium, and the Classroom-Grading Family (catalog 2,344 -> 2,333)

> **Status: LANDED 2026-12-12. Subtractive spec.** Removes eleven tiles that fail the trades-only
> charter (spec-v106): nobody bills for the work they answer. No new tile, no new module, no
> change to any surviving tile's output.

## 1. Why

This catalog is for people who bill for the work. Each tile below answers a household, hobby or
classroom question, and none of them passes the test "does somebody bill for this?" They got in
because they sat next to trade math: commercial kitchen yield and costing, plumbing water
volumes, and the statistics tiles. Being next to trade math does not put a tile in scope. The same
reasoning cut `coffee-brew-ratio` (spec-v2055).

## 2. Removed

| Tile | Module | Introduced by | Why it is out |
|---|---|---|---|
| `turkey-thaw-time` | calc-kitchen.js | spec-v2051 | Home holiday cooking |
| `recipe-scale` | calc-kitchen.js | spec-v4 (Group O #222) | Home recipe scaling; `yield-ep` and `plate-cost` keep the commercial costing chain |
| `aquarium-volume` | calc-plumbing.js | spec-v2043 | Hobby fish tank |
| `readability` | calc-edu.js | spec-v12 Y.1 | Classroom text grading |
| `gpa-calculator` | calc-edu.js | spec-v12 Y.4 | Student grades |
| `lexile-band` | calc-edu.js | spec-v12 Y.3 | Classroom reading level |
| `standards-based-grade` | calc-edu.js | spec-v12 Y.13 | Classroom grading |
| `bell-curve-zscore` | calc-edu.js | spec-v17 | Grading on a curve |
| `curve-grade-scaler` | calc-edu.js | spec-v23 | Grading on a curve |
| `final-grade-needed` | calc-educationassessment.js | spec-v20 | Student grades |
| `category-weighted-grade` | calc-educationassessment.js | spec-v20 | Student grades |

**Kept.** `alternate-readability` (SMOG, Coleman-Liau, Gunning Fog, ARI) is a sibling of
`readability`. It was not on the cut list, so it stays, and its worked example now carries its own
sample passage. The statistics and math tiles in calc-edu.js and calc-educationassessment.js
(t-tests, ANOVA, chi-square, confidence interval, regression) are general quantitative tools and
also stay.

## 3. What went with them

Every registry row for these ids: the catalog, metadata, module map, citations, fixtures, worked
examples, bounds pins, related-tile links, 121 search aliases and the generated shards. Tests
that pinned only the cut tiles were deleted. Tests that pinned them alongside other tiles were
trimmed, or pointed at a surviving tile where the cut tile was only a convenient example.

## 4. One defect found during the cut

The aquarium door test showed "how many gallons in a 48x13x21 aquarium" answered by
`heavy-object-floor-load`. The plan-size reader took 48 by 13 as a footprint in feet, dropped the
21, and returned "within 40 psf". A third side is a plan's depth only on a tile with a depth,
thickness or height box ("30 by 40 by 2 ft" of topsoil still works). Where no box can take the
third side, the plan reader now leaves the size alone. With no aquarium tile, the door answers
NO_MATCH, which beats a confident wrong answer.
