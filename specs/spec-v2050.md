# roughlogic.com Specification v2050 -- Percent of a Number (`calc-restoration.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter as a cross-trade utility (tips, sales tax, discounts, markups and waste allowances all reduce to it),
> rendered beside room-volume and cylinder-volume in `calc-restoration.js`; no new dependency.
>
> **The gap.** "What is 15 percent of 240" found no calculator at the agent door or on the website. The percentage
> tiles in the catalog are domain ratios (food cost, dressing yield, deadhead miles); none took a percent of a plain number.

## 1. The tile: `percent-of`

```
part = number x percent / 100
increased = number + part;  decreased = number - part
```

Refused: a blank percent or number (nothing is defaulted), a percent beyond +/-1,000,000, a number beyond +/-1e15.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 15% of 240 | 36; 276 raised; 204 lowered |
| Round trip | 240 up 15%, then down 15% | 234.6, not 240 |

Reference suite: `test/unit/calc-restoration-percent-of.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
