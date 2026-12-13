# roughlogic.com Specification v2070 -- Fuel Burn Rate from a BTU Rating (`calc-gas.js`, new tile)

> **Status: LANDED 2026-12-13.** New tile `fuel-burn-rate`, group B (2,336th).

## 1. The gap

"Propane gallons per hour for 100000 btu" answered OK from Water Heater Recovery, in gallons of
WATER: the alias "gallons per hour" claimed it. "How long will a 20 lb propane tank last on a 40000
btu burner" reached Propane Run Time, which needs a duty cycle and a delivery trigger. Nothing turned
a nameplate rating into fuel per hour.

## 2. The tile

| Input | Meaning |
| --- | --- |
| `input_btuh` | Nameplate input (BTU/h); optional when a tank is given (then the tank's contents only) |
| `fuel` | propane (default), heating_oil, kerosene, natural_gas |
| `tank_gal`, `gauge_pct` (100) | A tank's size and gauge reading (percent of water capacity) |
| `cylinder_lb` | Or a propane cylinder by its pounds (4.23 lb/gal) |
| `price_per_unit`, `btu_per_unit` | Optional price; an entered heat content replaces the standard one |

Fuel per hour = input / HHV: propane 91,500 BTU/gal (the module's existing constant), No. 2 oil 138,500,
kerosene 135,000 (DOE/EIA), natural gas 1,036 BTU/ft3 (EIA average). Outputs `fuel_per_hr`, `unit`,
`therms_per_hr`, `lb_per_hr` (propane), `fuel_in_tank` and `hours_on_tank` (with a tank), `cost_per_hr`
(with a price). The hours are firing hours; the note sends a cycling furnace's days to Propane Run Time.

## 3. Verification

100,000 BTU/h propane = 1.093 gal/h; 500 gal at 60% = 300 gal = 274.5 firing hours (worked example).
40,000 BTU/h on a 20-lb cylinder: 4.73 gal x 91,500 / 40,000 = 10.8 hours. `test/unit/calc-gas-fuel-burn-rate.test.js`,
bounds pin, door tests in batch-90.
