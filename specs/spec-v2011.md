# roughlogic.com Specification v2011 -- Distance to the Horizon (`calc-marineaviation.js`, Group K, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group K, beside the marine field-reference calculators; no new dependency.
>
> **The gap.** The website ranker answered "how far can i see to the horizon" with `horizontal-sightline-offset`, a highway curve-sight-distance calculator. Nothing in the catalog gave the distance to the horizon or the range at which a light or mast first shows.

## 1. The tile: `horizon-distance`

| | |
|---|---|
| Inputs | `eye_height_ft` (default 6), `target_height_ft` (default 0, the horizon only) |
| Horizon | `horizon_nmi = 1.17 sqrt(eye_height_ft)`, with standard terrestrial refraction (Bowditch, NGA Pub. 9, Table 12); also in mi and km |
| Geometric | `geometric_mi = sqrt(2 R h + h^2) / 5280`, R = 6,371 km mean radius (no refraction) |
| Range | `range_nmi = 1.17 (sqrt(eye) + sqrt(target))`, the geographic range at which the target's top clears the horizon |
| Guards | eye height > 0; target >= 0; both <= 60,000 ft (beyond that the standard-refraction coefficient does not hold) |

## 2. Worked example

Eye 6 ft, light 100 ft: horizon 2.866 nmi (3.30 mi), geometric 3.00 mi, light's horizon 11.7 nmi, range 14.57 nmi.

## 3. Tests

- `test/unit/marineaviation-horizon-distance.test.js`: Bowditch values (100 ft -> 11.7 nmi, 25 ft -> 5.85), the 3.0 mi geometric figure from 6 ft, the summed range, guards.
- Bounds pin in `test/unit/bounds-fuzzer.test.js`; worked-example row in `test/fixtures/worked-examples.json`.
- Seven search aliases ("how far can i see to the horizon", "geographic range of a light", ...).
