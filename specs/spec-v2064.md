# roughlogic.com Specification v2064 -- Deck Beam and Post: How Far Apart the Posts Go (`calc-construction.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** One input becomes optional on `deck-beam-post`.
> With a post spacing entered, the tile answers exactly as before.

## 1. The gap

"How far apart should deck posts be" matched nothing, and the tile itself could not answer it: the post
spacing (beam span) was a required input, so it only checked a spacing the reader already had.

## 2. The change

Leaving **Beam span / post spacing** blank lists, for the deck depth (joist span), load and species
entered, the largest post spacing each built-up beam carries: (2) and (3) plies of 2x8, 2x10 and 2x12.
Each is the same member's allowable span the sizing path already computes:

```
w = (live + dead) x joist_span / 2                       (plf on the beam)
max spacing = min(bending span, L/limit deflection span)  for each beam
```

The answer is `post_spacing_options` (beam label, max spacing) with a note to enter a spacing to size the
beam, posts and footings, and that the IRC R507.5 table is the prescriptive check. A typed 0 is still
refused; only a blank asks for the list.

## 3. Verification (12 ft joist span, 40 + 10 psf, SYP No. 2, L/360)

| Beam | Largest post spacing |
| --- | --- |
| (2) 2x8 | 7.35 ft |
| (2) 2x10 | 8.72 ft (the sizing path's allowable span at the 8 ft example) |
| (2) 2x12 | 10.27 ft |
| (3) 2x12 | 12.58 ft |

Pinned in `test/unit/calc-construction-deck-post-spacing.test.js` and `door-everyday-batch-90`.
