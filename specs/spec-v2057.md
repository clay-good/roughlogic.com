# roughlogic.com Specification v2057 -- HVAC Equipment Circuit: Disconnect Rating (NEC 440.12) (`calc-hvacservice.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Adds one output to `hvac-equipment-circuit`. No new
> tile, no new module, no change to the existing MCA, MOCP or breaker-check outputs.

## 1. The gap

"What size AC disconnect for a 40 amp unit" matched no calculator. `hvac-equipment-circuit` already
sizes the condenser's conductor (MCA, NEC 440.33) and breaker (MOCP, 440.22), but not the disconnect.
That is the third box an electrician fills from the same nameplate.

## 2. The rule

NEC 2023 440.12(A)(1): the disconnect's ampere rating is at least 115% of the nameplate rated-load
current. 440.12(B)(2): where it serves more than one load, the rating is at least 115% of the sum of the
currents at rated load.

```
disconnect minimum (A) = 1.15 x (compressor RLA + fan FLA + other loads)
switch size (A)        = next common rating at or above it: 30, 60, 100, 200, 400, 600, 800, 1,200
```

The note also says that the switch's horsepower rating must cover the locked-rotor current
(440.12(A)(2)). That rule needs the LRA, which this calculator doesn't take, so it is stated, not computed.

## 3. Verification

| Input | Disconnect minimum | Switch |
| --- | --- | --- |
| 20 A RLA + 1.5 A fan (the worked example) | 24.7 A | 30 A |
| 40 A RLA | 46.0 A | 60 A |
| 40 A RLA + 4 A fan | 50.6 A | 60 A |
| 52.17 A RLA (exactly 60 A at 115%) | 60.0 A | 60 A |
| 1,200 A RLA | 1,380 A | none listed |

Pinned in `test/unit/calc-hvacservice-disconnect.test.js`, worked by hand from the rule.

## 4. Search

Four phrasings now reach the calculator: "ac disconnect size", "what size ac disconnect",
"disconnect size for a condenser" and "disconnect rating for a heat pump". The query reader also keeps
RLA, FLA and LRA as label words. Before, they fell under its four-letter floor, so in "a condenser with 20
amp rla" the word "condenser" named the fan box. A single number written before a word that names
exactly one box now goes to that box.
