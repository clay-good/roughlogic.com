# roughlogic.com Specification v2067 -- AC Energy Use Gives the Running Amps (`calc-hvacservice.js`, enhancement)

> **Status: LANDED 2026-12-13. Enhancement spec.** One input and one output on `ac-energy-use`.

## 1. The gap

"How many amps does a 3 ton AC draw" matched nothing. `ac-energy-use` already computed the average
running draw in kW from the size and SEER2; it stopped short of amps.

## 2. The change

An optional **Supply voltage (V)**, default 240 (what a residential condenser runs on; 208 in many
apartments), and

```
running_amps = kW x 1000 / volts      with kW = tons x 12,000 / (SEER2 x 1,000)
```

at unity power factor. The note says the nameplate RLA runs higher and the nameplate MCA, not this
estimate, sizes the wire and breaker. A voltage of 0 or more than 600 is refused.

The door reads "N seer2" as the SEER2 box and a plain "N SEER" as N x 0.95 SEER2 (the DOE Appendix M1
external-static delta `seer-eer` applies), and "how many amps / watts does a N ton AC" routes here.

## 3. Verification

| Size | SEER2 | Volts | kW | Amps |
| --- | --- | --- | --- | --- |
| 3 tons | 13.4 (default) | 240 (default) | 2.69 | 11.2 |
| 3 tons | 15.2 (16 SEER) | 208 | 2.37 | 11.4 |
| 5 tons | 13.4 | 240 | 4.48 | 18.7 |

Pinned in `test/unit/calc-hvacservice-ac-running-amps.test.js` and `door-everyday-batch-90`.
