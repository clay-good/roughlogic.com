# roughlogic.com Specification v2003 -- Recessed Light Layout (`calc-electrical.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group A, beside `lighting-density` and `lux-to-footcandle`, no new dependency.
>
> **The gap.** A free-text sweep asked "how many recessed lights for a room" and "how far apart to space recessed
> lights" and both came back `NO_MATCH`. The catalog has the energy-code lighting-power allowance
> (`lighting-density`) and the lumen-method room average (`lux-to-footcandle`), but nothing laid the fixtures out:
> how many downlights a room needs for even coverage and how far apart to space them.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `recessed-light-layout`

```
mounting height  = ceiling height - work-plane height
max spacing       = spacing criterion (SC) x mounting height
rows (length)     = ceil(room length / max spacing)
rows (width)      = ceil(room width  / max spacing)
fixtures          = rows(length) x rows(width)
actual spacing    = room dimension / rows   (edge rows half a spacing from the walls)
```

SC is an **input**, not a bundled constant, because it is a published photometric property of the specific
luminaire -- its spacing-to-mounting-height ratio, about 1.0 to 1.5 for recessed downlights, read from the IES
photometric report. A narrower-beam fixture has a lower SC and needs more units for even coverage, the same way
`lighting-density` reads a table value for the building type.

Refused: any room dimension not positive or above 500 ft; ceiling height not positive or above 60 ft; work-plane
height negative or not below the ceiling; spacing criterion not positive or above 3 (higher than any real
luminaire).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Living room, SC 1.0 | 16 x 12 ft, 8 ft ceiling, 2.5 ft work plane | MH 5.5 ft, max 5.5 ft -> 3 x 3 = 9 fixtures, ~5.3 x 4.0 ft apart |
| Larger room, SC 1.0 | 20 x 15 ft, 9 ft ceiling, 2.5 ft work plane | MH 6.5 ft, max 6.5 ft -> 4 x 3 = 12 fixtures |
| Tight beam, floor plane | 10 x 10 ft, 8 ft ceiling, 0 ft work plane, SC 1.2 | MH 8 ft, max 9.6 ft -> 2 x 2 = 4 fixtures |

The 3 x 3 grid for a 12 x 16 ft room is the familiar general-lighting layout (about 21 ft^2 per fixture). A lower
SC (tighter beam) raises the count; a higher ceiling raises the mounting height and lowers it.

## 3. Scope

This is the **even-coverage layout** by the IES spacing criterion, not a light level. The maintained illuminance in
footcandles is the separate lumen-method question (`lux-to-footcandle`), and task areas, wall washing, and accent
lighting are laid out on their own. The luminaire's SC and the final design govern.
