# roughlogic.com Specification v2000 -- Gypsum Board (Drywall) Weight (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `metal-weight` and `liquid-weight`, no new dependency.
>
> **The gap.** A free-text sweep asked "how much does a sheet of drywall weigh" and "weight of a sheet of 5/8
> drywall"; both came back `NO_MATCH`. The catalog has several drywall calculators -- `drywall` (sheet count and
> mud), `drywall-fastener-takeoff`, `flood-cut-quantity` (demolition area and sheet count) and `partition-mass-law-tl`
> (which takes surface mass as an acoustic input) -- but none gives the board's own dead weight: the number for the
> two-person lift, the dead load on a ceiling or floor, and the demolition haul. `metal-weight` and `liquid-weight`
> are the pattern; this is the gypsum-panel member of that family.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `gypsum-board-weight`

```
weight per sheet = sheet width (ft) x sheet length (ft) x surface weight (lb/ft^2)
total weight     = weight per sheet x sheets
total area       = sheet width x sheet length x sheets
```

Surface weight is an **input**, not a bundled table, because published gypsum-board weights vary by product
(lightweight, standard, Type X) and by manufacturer -- exactly the way `metal-weight` takes alloy density as an
input. The field's label states the typical nominals so a reader has a figure without a submittal in hand.

Refused: surface weight not positive or above 10 lb/ft^2 (heavier than any single board); sheets not a whole
number 1 or more; sheet width not positive or above 8 ft; sheet length not positive or above 20 ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 4x8 sheet, 5/8 in Type X (2.2 lb/ft^2) | 1 sheet, 4 x 8 | 32 x 2.2 = 70.4 lb |
| 4x12 sheet, 5/8 in Type X | 1 sheet, 4 x 12 | 48 x 2.2 = 105.6 lb (two-person) |
| 4x8 sheet, 1/2 in regular (1.6 lb/ft^2) | 1 sheet, 4 x 8 | 32 x 1.6 = 51.2 lb |
| A pallet's worth | 10 sheets, 5/8 Type X, 4 x 8 | 704 lb |

The nominal surface weights (about 1.2 for 1/4 in, 1.4 for 3/8 in, 1.6 for 1/2 in regular, 2.2 for 5/8 in Type X)
are from Gypsum Association GA-235 and manufacturer submittals; the 70 lb 4x8 and 106 lb 4x12 figures for 5/8 in
Type X are the industry-published sheet weights the arithmetic has to land on, pinned in a reference suite.

The worked example is ten 4x8 sheets of 5/8 in Type X: **704 lb**, 70.4 lb each.

## 3. Scope

The weight is of the **board alone**: fasteners, joint compound, and the framing that carries it are weighed
separately. Design dead loads (GA-235 lists 2.0 lb/ft^2 for 1/2 in and 2.5 for 5/8 in) are padded above the
board's own weight for structural use and are not what this computes. Lightweight board runs lighter than a
standard sheet of the same thickness, so where the weight matters the manufacturer's own submittal governs.
