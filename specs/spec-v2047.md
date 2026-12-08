# roughlogic.com Specification v2047 -- Tiedown Working Load Limit (`calc-truckingfield.js`, Group J, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group J cargo securement, rendered in `calc-truckingfield.js` beside `tiedown-count`, no new dependency.
>
> **The gap.** The website ranker had no answer for "how much weight can a chain hold" or "how much weight can a
> strap hold". `cargo-securement-wll` takes each tiedown's WLL as an input; nothing supplied the number for unmarked
> hardware.

## 1. The tile: `tiedown-wll`

```
WLL = 49 CFR 393.108 table value (material, grade, size)
with a cargo weight W: required = W / 2 (393.106(d));  tiedowns = ceil(W / 2 / WLL)
```

Materials: chain grades 30, 43, 70, 80, 100; synthetic webbing; 6 x 37 fiber-core wire rope; manila,
polypropylene, polyester, nylon and double-braided nylon rope. Refused: a material or size the table does not
list (grade 80 and 100 chain have no 7/16 in row); cargo weight not in [0, 200,000] lb.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | grade 70 chain, 3/8 in, 20,000 lb | 6,600 lb; 10,000 lb needed; 2 tiedowns |
| Exact multiple | 2 in webbing, 8,000 lb | 2,000 lb; 2 tiedowns (8,001 lb takes 3) |

Reference suite: `test/unit/calc-truckingfield-tiedown-wll.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
