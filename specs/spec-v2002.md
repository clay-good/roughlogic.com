# roughlogic.com Specification v2002 -- Wood Panel Weight (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `metal-weight`, `lumber-weight`, `liquid-weight`, `gypsum-board-weight`, and
> `concrete-weight`, no new dependency.
>
> **The gap.** A free-text sweep asked "how much does a sheet of plywood weigh" and "how much does a sheet of OSB
> weigh" and both came back `NO_MATCH`. The catalog counts sheathing sheets (`sheathing-takeoff`) and rates panel
> span (`plywood-span`), but none gives a wood structural panel's own weight: the number for lifting a sheet by
> hand, the dead load of a sheathed floor or roof deck, and the demolition haul. This is the wood-panel member of
> the weight family.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `wood-panel-weight`

```
surface weight (lb/ft^2) = (thickness_in / 12) x panel density (lb/ft^3)
weight per sheet (lb)    = sheet width x sheet length x surface weight
weight total (lb)        = weight per sheet x sheets
```

Panel density is an **input**, not a bundled constant, because it varies by product and species -- softwood
plywood about 34 to 37 lb/ft^3, OSB 40 to 45, particleboard about 45, MDF about 48 -- the same way `metal-weight`
takes alloy density. A nominal 3/4 in panel is 23/32 in (0.71875 in) actual, and published sheet weights use the
actual thickness. The field states typical densities so a reader has a figure without a product data sheet in hand.

Refused: thickness not positive or above 3 in (thicker than any stock panel); density not positive or above
80 lb/ft^3 (denser than any wood panel -- MDF, the heaviest, is about 48); sheets not a whole number of 1 or more;
width not positive or above 8 ft; length not positive or above 20 ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 3/4 in softwood plywood, one 4x8 sheet | 0.71875 in, 36 lb/ft^3 | 32 x (0.71875/12) x 36 = 69.0 lb (~APA 2.2 psf = 70 lb) |
| 3/4 in OSB, one 4x8 sheet | 0.71875 in, 42 lb/ft^3 | 80.5 lb (two-person lift) |
| 1/2 in plywood, one 4x8 sheet | 0.5 in, 36 lb/ft^3 | 48.0 lb (within the one-person guideline) |

The 3/4 in plywood sheet at about 70 lb is the widely published figure (APA's 2.2 lb/ft^2 dead load x 32 ft^2),
reproduced here at 36 lb/ft^3 (69.0 lb). A 23/32 in OSB sheet runs about 78 lb at APA's 2.42 lb/ft^2 dead load and
about 80 lb at the Wood Handbook density -- both over the roughly 50 lb one-person lifting guideline, which the
note flags.

## 3. Scope

The weight is of the **panel alone**: fasteners, adhesive, and the framing that carries it are weighed separately.
Density varies by species, resin, and moisture content, so a manufacturer's listed sheet weight governs for
ordering and lifting. For a deck dead load, the weight is spread over the sheet area as the surface weight shown.
