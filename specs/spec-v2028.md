# roughlogic.com Specification v2028 -- Household Water Use (`calc-plumbing.js`, Group B, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group B, beside `water-meter-sizing` and `water-heater-recovery`, no new dependency.
>
> **The gap.** The website ranker answered "how much water does a shower use" with `tankless-gpm` and
> "how many gallons per flush toilet water use" with `main-disinfection-chlorine`. Nothing summed a household's
> fixture use.

## 1. The tile: `household-water-use`

```
gal/day = people x (showers x minutes x shower gpm + flushes x gpf + faucet minutes x faucet gpm)
          + laundry loads a week x gallons a load / 7
gal/month = gal/day x 365 / 12;   cost = gal/month / 1,000 x rate ($ per 1,000 gal, optional)
```

Fixture ratings default to the federal maximums (10 CFR 430.32: 2.5 gpm shower, 1.6 gpf, 2.2 gpm faucet); WaterSense
(2.0, 1.28, 1.5) is entered the same way. EPA's 2016 indoor figure (58.6 gal per person a day) is cited for context.

Refused: people not a whole number 1 to 100; a rating or use outside its stated range (shower 0-10 gpm, 0-120 min,
0-10 a day; 0-7 gpf, 0-50 flushes; faucet 0-10 gpm, 0-240 min; 0-100 loads a week, 0-60 gal a load); a rate outside
$0 to $100 per 1,000 gal (blank skips cost).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 3 people, federal maximums, 8-min showers, 5 flushes, 5 faucet min, 6 loads x 20 gal | 134.14 gal/day, 4,080 gal/month |
| WaterSense | same, 2.0 gpm / 1.28 gpf | showers 48, toilets 19.2 gal/day |
| Cost | $10 per 1,000 gal | $40.80 a month |

Reference suite: `test/unit/calc-plumbing-household-water-use.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
