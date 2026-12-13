# roughlogic.com Specification v2065 -- Breakeven by Gross Margin (`calc-accounting.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** One optional input on `breakeven`. With a unit
> price entered, the tile answers exactly as before.

## 1. The gap

"What is the break even on 50,000 of overhead at a 30 percent margin" matched nothing, and the tile could
not answer it anyway: it works in units (fixed costs / (price - variable cost)), while a contractor knows
the overhead and the gross margin on the work, not a unit price.

## 2. The change

An optional **Gross margin (%)**, used when no unit price is entered. The margin is the
contribution-margin ratio, so

```
break-even revenue = fixed costs / (margin / 100)
```

The answer is `breakeven_revenue` and `contribution_margin_ratio`; unit outputs are omitted, since there
are no units. A margin of 0, 100 or more is refused. With a unit price entered, the unit method governs
and the margin is not read.

The door reads "N overhead", "fixed costs of N" as the fixed costs and "N percent (gross) margin" as the
margin.

## 3. Verification

| Fixed costs | Margin | Break-even revenue |
| --- | --- | --- |
| $50,000 | 30% | $166,666.67 |
| $120,000 | 25% | $480,000 |
| $50,000, $8 variable, $20 price | (30% ignored) | 4,166.67 units, $83,333.33 (unit method; ratio 60%) |

Pinned in `test/unit/calc-accounting-breakeven-margin.test.js` and `door-everyday-batch-90`.
