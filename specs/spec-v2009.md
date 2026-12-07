# roughlogic.com Specification v2009 -- Deck & Floor Joist Count (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `deck-board-takeoff`, `joist-hanger-count`, and `wood-stud-wall-takeoff`, no new dependency.
>
> **The gap.** The website ranker answered "how many joists for a deck" with `joist-cantilever-check`,
> `deck-beam-post`, and `deck-ledger-fasteners`; none counts joists. `wood-stud-wall-takeoff` uses the same
> spaces-plus-one rule but is labeled and scoped for walls.

## 1. The tile: `joist-count`

```
spaces       = ceil(run_ft x 12 / spacing_in)
joists       = spaces + 1 + extra joists
last space   = run_in - (spaces - 1) x spacing_in        (at or under the spacing)
order length = max(8, span rounded up to the next 2 ft)
rim board    = 2 x run_ft
```

Counting only: the allowable span at the chosen spacing comes from IRC Table R507.6 (decks) or R502.3.1 (floors),
and the tile says so. Refused: run not positive or over 200 ft; span not positive or over 40 ft; spacing not
positive or over 48 in; extra joists not a whole number 0 to 100.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 12 x 16 deck, 16 in o.c. | run 16, span 12 | 13 joists at 12 ft, 32 lf rim |
| 24 in o.c. | run 16 | 9 joists |
| Uneven run | 10 ft at 16 in | 9 joists, last space 8 in |
| Stock rounding | span 13 / span 5 | 14 ft / 8 ft |
