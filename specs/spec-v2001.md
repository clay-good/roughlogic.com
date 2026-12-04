# roughlogic.com Specification v2001 -- Concrete Weight by Volume (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `concrete` (volume), `metal-weight`, `liquid-weight`, and `gypsum-board-weight`, no new
> dependency.
>
> **The gap.** A free-text sweep asked "how much does a yard of concrete weigh" and came back `NO_MATCH`. The
> catalog has dozens of concrete calculators -- `concrete` gives the cubic yards, and the structural family covers
> anchors, deflection, cracking, and mix design -- but none gives the concrete's own weight: the number for the
> ready-mix truck's legal road payload, the slab or beam dead load, a crane pick of a precast element, and the
> demolition haul. `metal-weight`, `liquid-weight`, and `gypsum-board-weight` are the pattern; this is the concrete
> member of that family.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `concrete-weight`

```
cubic feet       = cubic yards x 27
weight (lb)      = cubic feet x unit weight (lb/ft^3)
weight (tons)    = weight (lb) / 2000
weight per yard  = 27 x unit weight
```

Unit weight is an **input**, not a bundled constant, because it depends on the aggregate, air content, and
reinforcement -- the same way `metal-weight` takes alloy density. The field states the typical values so a reader
has a figure without a batch ticket in hand.

Refused: volume not positive; unit weight not positive or above 350 lb/ft^3 (heavier than any concrete --
heavyweight tops out around 300).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| A cubic yard of normal-weight | 1 yd^3, 150 lb/ft^3 | 27 x 150 = 4,050 lb |
| A 10-yard pour | 10 yd^3, 150 lb/ft^3 | 40,500 lb = 20.25 tons (over one truckload) |
| Structural lightweight | 1 yd^3, 110 lb/ft^3 | 2,970 lb |

The 4,050 lb cubic yard is the widely published figure for normal-weight concrete, and 150 lb/ft^3 is the ACI 318
unit weight for normal-weight reinforced concrete dead load (plain is about 145; ACI 213 lightweight is 90 to
120). The worked example is ten cubic yards at 150 lb/ft^3: **40,500 lb**, 20.25 tons -- past the roughly
40,000 lb a standard ready-mix truck carries on the road, which the note flags.

## 3. Scope

The weight is of the **concrete alone**: reinforcing steel, forms, and embedments are weighed separately, and
fresh concrete is slightly heavier than cured because of its mix water. Volume comes from the `concrete` tile,
which reports cubic yards. Unit weight is the mix's own figure; the mix design or batch ticket governs.
