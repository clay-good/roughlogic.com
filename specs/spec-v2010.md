# roughlogic.com Specification v2010 -- Circuit Capacity in Watts (`calc-elecdesign.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group A, beside `breaker-sizing` (its inverse), no new dependency.
>
> **The gap.** The website ranker answered "how many watts can a 15 amp circuit handle" with `wire-ampacity` and
> "how many lights on a 15 amp circuit" with `lv-dc-drop`. `breaker-sizing` goes from a load to a breaker; nothing
> went from a breaker to the load it carries.

## 1. The tile: `circuit-capacity-watts`

```
max W               = breaker A x volts
continuous W        = 0.8 x max W        NEC 210.20(A): OCPD >= 125% of the continuous load
fastened-in-place W = 0.5 x max W        NEC 210.23(A)(2), 15/20 A circuits with lights or plug-in loads
devices             = floor(W / watts per device), continuous and at the maximum
```

NEC 210.23(A)(1) (one cord-and-plug appliance at most 80% of a 15 or 20 A circuit) is stated in the note. Refused:
breaker not positive or above 200 A; voltage not positive or above 600 V; device watts negative.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 15 A, 120 V | | 1,800 W max, 1,440 W (12 A) continuous, 900 W fixed |
| 20 A, 120 V | | 2,400 W max, 1,920 W continuous |
| 60 W lights on 15 A | | 24 continuous, 30 at the maximum |
| 30 A, 240 V | | 5,760 W continuous |

## Enhancement 2026-12-07: receptacle count at 180 VA

"How many outlets on a 20 amp circuit" routed to the wire-ampacity calculator. The tile now also returns `receptacles_180va = floor(max W / 180)`: NEC 2023 220.14(I) counts each single or duplex receptacle yoke at 180 VA outside dwellings, which gives 10 on 15 A and 13 on 20 A at 120 V. The note says that in a dwelling, general-purpose receptacles fall under the 3 VA/ft² general lighting load (220.14(J)), so the NEC sets no per-circuit count. Four question aliases route the phrasing here.
