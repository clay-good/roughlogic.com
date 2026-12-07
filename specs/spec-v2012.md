# roughlogic.com Specification v2012 -- Compound Interest (`calc-accounting.js`, Group R, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group R, beside `effective-annual-rate` and `future-value-of-annuity`; no new dependency.
>
> **The gap.** The website ranker answered "compound interest" with `compound-curve`, a highway curve, and "how much will i save" with an economizer calculator. `future-value-of-annuity` takes a level payment and a per-period rate, and `effective-annual-rate` converts rates, but nothing grew a starting balance over years.

## 1. The tile: `compound-interest`

| | |
|---|---|
| Inputs | `principal` ($, default 10,000), `rate_pct` (annual, default 5), `compounding` (annual / semiannual / quarterly / monthly / daily), `years` (default 10), `monthly_contribution` ($, default 0) |
| Principal | `P (1 + r/m)^(m t)` |
| Additions | end-of-month, at the monthly-equivalent rate `i = (1 + r/m)^(m/12) - 1`: `C ((1 + i)^n - 1) / i`, n = 12 t months (`C n` at 0%) |
| Also | total put in, interest earned, APY `(1 + r/m)^m - 1` (Reg DD, 12 CFR 1030 App. A), doubling years `ln 2 / ln(1 + APY)` |
| Guards | amounts >= 0 and not both 0; rate 0-100%; years 0-100 (exclusive of 0) |

## 2. Worked example

$10,000 at 5% compounded monthly for 10 years: $16,470.09. With $100 a month added: $15,528.23 more, $31,998.32 in all; APY 5.116%.

## 3. Tests

`test/unit/accounting-compound-interest.test.js` (hand-worked values, mixed compounding and deposit schedules, zero rate, guards); a bounds pin; a worked-example row; eight search aliases.
