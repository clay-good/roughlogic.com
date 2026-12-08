# roughlogic.com Specification v2032 -- Pickup Payload and Towing Check (`calc-trucking.js`, Group J, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group J, beside `trailer-tongue-weight` and `gcwr-check`, no new dependency.
>
> **The gap.** The website ranker answered "how much weight can my truck carry" with `tire-load-check` and "how much
> towing capacity do i need" with the tractor-trailer `gcwr-check`. Nothing did a light truck's payload and towing
> bookkeeping, where the trailer's tongue weight comes out of the payload.

## 1. The tile: `tow-payload-check`

```
tongue   = trailer x tongue%
payload  = GVWR - curb;   used = occupants + cargo + tongue;   left = payload - used
combined = curb + occupants + cargo + trailer, against GCWR
heaviest trailer = min(GCWR - (curb + occupants + cargo), (payload - occupants - cargo) / tongue%)
```

GVWR is on the 49 CFR 567.4 certification label; the 49 CFR 571.110 placard states the occupant-and-cargo limit.
GCWR and the tow rating are the manufacturer's (owner's manual). Both CFR sections read on eCFR 2026-12-07.

Refused: GVWR not in (0, 30,000] lb; curb not in (0, GVWR); GCWR not in [GVWR, 80,000] lb; occupants not in
[0, 10,000]; cargo not in [0, 30,000]; trailer not in [0, 80,000] lb; tongue not in [0, 30]%.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | GVWR 7,000, curb 5,000, GCWR 13,000, 400 + 300 lb, 6,000 lb trailer at 12% | 580 lb payload left, 1,300 lb GCWR left, 7,300 lb max trailer (GCWR) |
| Heavy cargo | 1,000 lb cargo | 120 lb over GVWR; max trailer 5,000 lb (tongue weight) |
| No trailer | 0 lb | 1,300 lb payload left |

Reference suite: `test/unit/calc-trucking-tow-payload-check.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
