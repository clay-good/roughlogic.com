# roughlogic.com Specification v2030 -- Weed Barrier Fabric, Staples and Edging (`calc-farmproduction.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group L, beside `lawn-seed-rate` and `mulch-topsoil-volume`, no new dependency.
>
> **The gap.** The website ranker answered "how much weed barrier fabric do i need" with `cylinder-storage-separation`
> and "how much edging for a flower bed" with `anode-bed-resistance`. Nothing laid out a bed's fabric and edging.

## 1. The tile: `weed-fabric-edging`

```
strips   = 1 if W <= roll width, else ceil((W - overlap) / (roll width - overlap))
fabric   = strips x L;  rolls = ceil(strips / floor(roll length / L))   (or fabric / roll length if L > roll)
staples  = ceil(2(L + W) / spacing) + (strips - 1) x (ceil(L / spacing) + 1)
edging   = 2(L + W);  pieces = ceil(edging / piece length)
```

Overlap and staple spacing are entered from the fabric maker's instructions (6 to 12 in and 1 to 3 ft typical).

Refused: length or width not in (0, 1,000] ft; roll width not in (0, 50] ft; roll length not in (0, 5,000] ft; overlap
negative or not less than the roll width; staple spacing not in (0, 20] ft; edging piece not in (0, 1,000] ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 20 x 6 ft bed, 3 x 50 ft fabric, 6 in overlap, 2 ft staples, 20 ft edging | 3 strips, 60 ft, 2 rolls, 48 staples, 52 ft edging (3 pieces) |
| Narrow bed | 3 ft wide | 1 strip |
| Long bed | 80 ft long | 240 ft of strip, 5 rolls (spliced) |

Reference suite: `test/unit/calc-farmproduction-weed-fabric-edging.test.js`. Bounds pin: `bounds-fuzzer.test.js`.
