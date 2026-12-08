# roughlogic.com Specification v2046 -- Lease or Buy a Vehicle (`calc-trucking.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group G vehicle cost, rendered in `calc-trucking.js` beside `tow-payload-check`, no new dependency.
>
> **The gap.** The website ranker answered "should i lease or buy a car" with `incoterm-decoder`. `loan-payment`
> prices a loan but nothing set a lease against a loan over the same months.

## 1. The tile: `lease-vs-buy`

```
payment = P r / (1 - (1 + r)^-n), P = price - down, r = APR / 1,200   (P / n at 0%)
k = min(lease months, n);   balance = P (1 + r)^k - payment ((1 + r)^k - 1) / r   (0 once paid off)
buy = down + payment x k + balance - price x resale %;   lease = signing + monthly x months + end fees
```

Refused: price not in (0, 10,000,000]; down not in [0, price); APR not in [0, 50]%; loan or lease months not a
whole number 1 to 120; negative lease amounts; resale not in [0, 150]%.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | $35,000, $4,000 down, 6.5%, 60 mo; $450 x 36, $3,000, $400; 55% | $606.55/mo, owe $13,616; buy $20,202, lease $19,600 |
| 0% loan | $24,000, 0 down, 24 mo; $300 x 36; 50% | buy $12,000, lease $10,800 |

Reference suite: `test/unit/calc-trucking-lease-vs-buy.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
