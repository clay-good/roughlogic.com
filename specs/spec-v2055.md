# roughlogic.com Specification v2055 -- Coffee Brew Ratio (calc-kitchen.js, Kitchen, 1 New Tile)

> **Status: CUT 2026-12-10 (proposed 2026-12-09, landed 2026-12-09, removed 2026-12-10). Single-tile spec.**
>
> **Why it was cut.** Out of scope: this catalog is for trades, and home coffee
> brewing is not one. The arithmetic and the 5 fl oz cup finding were both
> sound -- the tile should not have been built, not because it was wrong but
> because nobody bills for it. It also caused a defect: with the tile in the
> catalog, "how much water for 2 cups of rice" (and pasta, and oatmeal)
> answered with a coffee ratio, because a filled `cups` value satisfied the
> door's corroboration guard on its own. Removing the tile returns those
> questions to NO_MATCH.

> **The gap.** "How much coffee per cup of water" is one of the most-asked kitchen questions there is, and the catalog answers it with `emergency-water-bleach-dose` -- a drinking-water disinfection tile, reached because the question says "water" and "per". Every brewing tile here is beer: `sparge-water-volume`, `brewhouse-efficiency`, `mash-tun-grain-bed`, `abv-from-gravity`. `bakers-percentage` is the closest shape, flour at 100% with everything else a percent of it, but it is dough: its inputs are flour weight, hydration, salt and yeast. `recipe-scale` multiplies rows by a yield. Nothing in the catalog turns a pot of water into a weight of coffee.

## 1. Inheritance and conventions

Kitchen group, `calc-kitchen.js`, beside `bakers-percentage` and `recipe-scale`, using the module's declarative `_simpleRenderer` verbatim. Contract: a non-positive cup count, cup size, or ratio returns `{ error }`; no numeric output is ever `Infinity`. Citation discipline (v19/v22): the brew ratio is arithmetic, and the Specialty Coffee Association's golden-cup strength of 55 g of coffee per litre of water is named as the reference point a reader can check a ratio against, `GOVERNANCE.general`.

## 2. The tile

### 2.1 `coffee-brew-ratio` -- Coffee Brew Ratio

```
water_ml         = cups x cup_floz x 29.5735295625
water_g          = water_ml x 1.0                      (water at room temperature)
coffee_g         = water_g / ratio
strength_g_per_l = 1000 / ratio
```

A 12-cup pot at the 1:16 most home brewers use takes 111 g of coffee, because a 12-cup pot holds 1,774 mL -- not 2,840 mL. **A "cup" on a drip coffee maker is 5 fl oz, not 8**, which is why a scoop-per-cup habit built on an 8 oz cup comes out weak. That single fact is the reason this tile exists as well as the ratio.

**Inputs:** cups the pot is being filled to, water per cup (fl oz, 5 on most drip makers and 6 on some), and the ratio of water to coffee by weight (16 is the common home figure; 18.2 is the SCA golden cup).

The ratio is an input and not a constant, because it is a preference and a real range: home brewers run 1:15 to 1:18, and espresso and cold brew are nowhere near either. Nothing here bakes a strength in.

**Outputs:** the water in grams, the coffee in grams, and the strength as grams of coffee per litre of water, which is the unit the SCA states its golden cup in -- so a reader who has only ever thought in ratios can see where theirs lands against 55 g/L. The note gives the level-tablespoon rule of thumb, about 5.3 g, and says it moves with the grind and the bean.

**Not in scope.** Brewed volume out of the pot. The grounds keep roughly twice their own weight in water, so a 12-cup brew yields about 10 cups -- a useful fact, but the retention figure varies with grind, basket and bloom, and a second variable input to answer a question nobody typed would make the tile a worse answer to the one they did. Extraction yield and TDS are likewise out: those need a refractometer, not a scale.

**Why grams.** The ratio is by weight, so the answer is a weight. Volume scoops are the reason the question gets asked wrong.

## 3. Verification

Worked example: 12 cups at 5 fl oz, 1:16 = 110.9 g of coffee from 1,774.4 g of water, 62.5 g/L. Independent check -- 12 x 5 x 29.5735 = 1,774.4 mL, and 1,774.4 / 16 = 110.9, each computed from the figures rather than through the tile. The reference block in `test/unit/calc-kitchen.test.js` pins a second, sharper identity: at a ratio of 1000/55 = 18.18 the strength comes back 55 g/L exactly, the SCA golden cup, for any pot size at all, since strength x ratio = 1000 for water at 1 g/mL. It also pins that an 8 oz cup assumption yields 1.6 times the coffee of a 5 oz one, which is the error the tile exists to stop.
