# roughlogic.com Specification v2036 -- Minimum Room Size and Ceiling Height (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `egress-window-check` and `landing-check`, no new dependency.
>
> **The gap.** The website ranker answered "how big should a bedroom be" with `septic-drainfield-capacity`. Nothing
> checked a room against the IRC's minimum area, minimum dimension and ceiling height.

## 1. The tile: `room-size-check`

```
countable area = L x W - floor under a ceiling below 5 ft
habitable room (not a kitchen):  countable >= 70 sq ft  and  min(L, W) >= 7 ft          (IRC R304)
ceiling >= 7 ft (habitable, hallway, kitchen) or 6 ft 8 in (bathroom, toilet room, laundry)   (IRC R305)
sloped ceiling: floor with 7 ft or more >= half the required area (35 of 70 sq ft)
```

IRC 2024 keeps the 2021 numbers R304 and R305 (checked 2026-12-07 against published 2024 IRC summaries; codes.iccsafe.org
refuses automated reads). The minimums are editable for local amendments (Washington keeps a 120 sq ft room).

Refused: unknown room type; length or width not in (0, 200] ft; ceiling not in (0, 50] ft; floor under 5 ft not in
[0, floor area); full-height floor not in [0, floor area with 5 ft]; minimum area not in (0, 1,000]; minimum dimension
not in (0, 50].

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 10 x 9 bedroom, 8 ft | passes: 20 sq ft, 2 ft, 1 ft to spare |
| Narrow | 10 x 6.5 | fails area (65) and dimension (6.5) |
| Bathroom | 6 ft 9 in ceiling | passes 6 ft 8 in |
| Sloped attic room | 12 x 12, 30 sq ft under 5 ft, 30 sq ft at 7 ft | fails (needs 35) |

Reference suite: `test/unit/calc-construction-room-size-check.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
