# roughlogic.com Specification v2007 -- Range Hood CFM, Residential Kitchen (`calc-hvacservice.js`, Group C, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group C, beside `bath-exhaust-fan-sizing`, no new dependency.
>
> **The gap.** The website ranker answered "what size range hood cfm" with `furnace-temp-rise`, `fume-hood-face-velocity`,
> and `hood-exhaust` (commercial IMC 507 hoods). `bath-exhaust-fan-sizing` gives the kitchen code floor but tells the
> reader to "size a residential range hood by the range". Nothing sized a home range hood.

## 1. The tile: `range-hood-cfm`

```
width rule (cfm)   = cooktop width (ft) x 100 against a wall, x 150 in an island   (HVI recommended)
HVI minimum (cfm)  = cooktop width (ft) x 40 wall, x 50 island
gas rule (cfm)     = total burner input (Btu/h) / 100                                 (industry rule of thumb)
recommended (cfm)  = max(width rule, gas rule, 100) rounded up to the next 10
makeup air flagged when recommended > 400 cfm                                         (IRC 2024 M1503.6)
```

The HVI figures were read from HVI's published range-hood guidance (recommended 100/150 cfm per linear foot, minimum
40/50). The 1 cfm per 100 Btu/h gas rule is widely repeated by manufacturers and retailers but is not an HVI or code
figure, and the tile says so. IRC 2024 Table M1505.5 (kitchen 100 cfm intermittent) and M1503.6 are the readings the
catalog already carries for `bath-exhaust-fan-sizing`.

Refused: mounting other than wall/island; width not positive or above 120 in; burner input negative or above
300,000 Btu/h (a commercial line, sized by IMC 507).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 30 in electric, wall | 2.5 ft x 100 | 250 cfm (HVI minimum 100) |
| 36 in island | 3 ft x 150 | 450 cfm, makeup air flagged |
| 60,000 Btu/h gas range | 60,000 / 100 | 600 cfm (gas rule governs) |
| Exactly 400 cfm | 40,000 Btu/h | not flagged ("over 400") |
| 12 in cooktop | 100 cfm floor | 100 cfm |

## 3. Scope

Delivered airflow falls below the hood's rating with duct size, length, and elbows; the hood and range
manufacturers' instructions, the adopted code, and the AHJ govern. Makeup air sizing is `kitchen-makeup-air-deficit`
and `mua-tempering-load`.
