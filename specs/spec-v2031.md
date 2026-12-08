# roughlogic.com Specification v2031 -- Shelf and Board Load Capacity (`calc-finish.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `closet-shelf-takeoff` and `beam-loading`, no new dependency.
>
> **The gap.** The website ranker answered "how much weight can a shelf hold" and "how much weight can a 2x6 hold"
> with `roof-snow-ice-weight`. `beam-loading` gives the sag for a load you already know; nothing gave the load.

## 1. The tile: `shelf-load-capacity`

```
I = b t^3 / 12;  S = b t^2 / 6;  allowed sag = limit x L / 12
sag load     W = allowed sag x 384 E I / (5 L^3 Kcr)     (long-term sag of a uniform load)
bending load W = 8 Fb S / L                              (mid-span moment W L / 8 against Fb S)
capacity     = the smaller; the tile names which governs
```

Kcr is the AWC NDS 2018 section 3.5.2 long-term creep factor (1.5 seasoned lumber, 2.0 wood structural panels or
unseasoned lumber). The sag limit defaults to 0.02 in per ft (L/600), a common woodworking shelf threshold. E and Fb
are entered (SPF No. 2: 1,400,000 and 875 psi).

Refused: span not in (0, 600] in; width not in (0, 48] in; thickness not in (0, 24] in; E not in (0, 50,000,000] psi;
Fb not in (0, 100,000] psi; creep factor not in [1, 5]; sag limit not in (0, 1] in per ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 36 in 1x12 (11.25 x 0.75), SPF No. 2, Kcr 1.5, 0.02 in/ft | 36.46 lb (sag governs); bending 205.08 lb |
| 2x6 on edge | 120 in span | 172.54 lb |
| Short stiff board | 12 in 2x6 on edge, 0.1 in/ft | 4,411.46 lb (bending governs) |

Reference suite: `test/unit/calc-finish-shelf-load-capacity.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
