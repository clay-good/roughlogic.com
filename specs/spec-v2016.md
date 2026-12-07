# roughlogic.com Specification v2016 -- Credit Card Payoff Time (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group G, beside `loan-payment` and `hourly-to-salary`; no new dependency.
>
> **The gap.** The website ranker answered "how long to pay off credit card" with `net-effective-rent`. `loan-payment`, `loan-amortization`, and `amortization-schedule` all solve for the payment from a term; nothing solved for the term from a payment.

## 1. The tile: `debt-payoff-time`

| | |
|---|---|
| Inputs | `balance` (default 5,000), `apr_pct` (22), `monthly_payment` (200) |
| Math | r = APR / 12; n = -ln(1 - rB/P) / ln(1 + r), rounded up (B / P at 0%); last payment = balance after n - 1 payments x (1 + r); interest = total paid - balance |
| Basis | the level-payment annuity solved for periods; the payoff-time figure the CARD Act requires on statements (15 U.S.C. 1637(b)(11)), by name |
| Guards | balance > 0; APR 0-100%; payment > 0 and above the first month's interest |

## 2. Worked example

$5,000 at 22% APR, $200 a month: n = 33.75, so 34 months; the last payment is $149.88 and the interest $1,749.88. A $91.67 payment only covers the interest.

## 3. Tests

`test/unit/calc-cross-debt-payoff-time.test.js` (against a month-by-month simulation); a bounds pin; a worked-example row; four search aliases, plus three for neighbors from the same probe (rule of 72 and retirement saving to `compound-interest`, AC sizing to `manual-j-cooling`).
