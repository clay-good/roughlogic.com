// Anaerobic digester gas and energy: value-pin (calc-treatment.js).
//
// computeDigesterGasProduction: VS destroyed = VS fed x reduction%/100; gas = VS destroyed x yield
//   (ft^3/lb, ~12-18); methane = gas x CH4%/100; energy = methane x 960 BTU/ft^3 (methane heating
//   value only). Only the generic sweeps drove it. The yield chain and the 960 BTU/ft^3 are authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDigesterGasProduction } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb/day VS, 50% reduction, 15 ft^3/lb, 65% CH4 -> 5000 destroyed, 75,000 gas, 48,750 CH4, 46.8 MMBTU", () => {
  const r = computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 50, gas_yield_ft3_lb: 15, methane_pct: 65 });
  assert.equal(r.vs_destroyed_lb_day, 5000, "destroyed = fed x reduction%");
  assert.equal(r.gas_ft3_day, 75000, "gas = destroyed x yield");
  assert.ok(near(r.methane_ft3_day, 75000 * 0.65), "methane = gas x CH4%");
  assert.equal(r.methane_ft3_day, 48750);
  assert.ok(near(r.energy_btu_day, 48750 * 960), "energy = methane x 960 BTU/ft^3");
  assert.ok(near(r.energy_mmbtu_day, 48750 * 960 / 1e6), "MMBTU = BTU / 1e6");
});

test("Gas is linear in reduction and yield; energy counts only the methane", () => {
  const base = computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 50, gas_yield_ft3_lb: 15, methane_pct: 65 });
  const dblRed = computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 100, gas_yield_ft3_lb: 15, methane_pct: 65 });
  assert.ok(near(dblRed.gas_ft3_day, base.gas_ft3_day * 2), "double the reduction, double the gas");
  const leanerCh4 = computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 50, gas_yield_ft3_lb: 15, methane_pct: 55 });
  assert.ok(leanerCh4.energy_btu_day < base.energy_btu_day, "less methane, less energy (CO2 carries none)");
});

test("Guards: non-positive VS fed, reduction outside (0,100], non-positive yield, CH4 outside (0,100]", () => {
  assert.ok(computeDigesterGasProduction({ vs_fed_lb_day: 0, vs_reduction_pct: 50 }).error, "zero VS fed refused");
  assert.ok(computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 0 }).error, "zero reduction refused");
  assert.ok(computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 50, gas_yield_ft3_lb: 0 }).error, "zero yield refused");
  assert.ok(computeDigesterGasProduction({ vs_fed_lb_day: 10000, vs_reduction_pct: 50, methane_pct: 120 }).error, "CH4 over 100 refused");
});
