# roughlogic.com Specification v2020 -- Epoxy Pour Volume (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group G, beside `hose-fill-time`; no new dependency.
>
> **The gap.** "How much resin for a river table" ranked a baking pan converter first. `anchor-epoxy-volume` covers adhesive anchors and `coating-coverage-dft` thin film coats; nothing gave the volume of a cast or flood pour and its resin and hardener split.

## 1. The tile: `epoxy-pour-volume`

| | |
|---|---|
| Inputs | `length_in` (72), `width_in` (average, 12), `depth_in` (1), `waste_pct` (10), `ratio_resin` / `ratio_hardener` (1 : 1 by volume) |
| Math | in^3 = L x W x D x (1 + waste); gal = in^3 / 231; resin = gal x A / (A + B) |
| Guards | dimensions > 0; waste 0-100%; both ratio parts > 0 |

## 2. Worked example

72 x 12 x 1 in x 1.10 = 950.4 in^3 = 4.11 gal; 2.06 gal resin and 2.06 gal hardener at 1:1.

## 3. Tests

`test/unit/calc-cross-epoxy-pour-volume.test.js` (hand-worked, the exact 231 in^3 gallon, a 2:1 split); a bounds pin; a worked-example row; 4 search aliases, plus 4 for existing tiles from the same probe (hours of service, argon, spray-gun cfm, scuba air).
