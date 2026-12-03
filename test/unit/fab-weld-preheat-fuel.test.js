// Weld preheat fuel sizing: value-pin (calc-fab.js).
//
// computeWeldPreheatFuel: sensible heat = mass x specific heat x (preheat - start); fuel Btu = heat /
//   efficiency; propane lb = fuel Btu / 21600 Btu/lb; propane gal = fuel Btu / 91500 Btu/gal. Only the
//   generic sweeps drove it. The heat balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldPreheatFuel as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 lb steel, 70 -> 300 F, 25% eff, c 0.11 -> 12650 Btu heat, 50600 fuel, 2.34 lb propane", () => {
  const r = compute({ steel_lb: 500, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 25, c_steel: 0.11, propane_btu_lb: 21600 });
  assert.ok(near(r.heat_needed_btu, 500 * 0.11 * (300 - 70)), "m c dT = 12650 Btu");
  assert.ok(near(r.fuel_btu, 12650 / (25 / 100)), "heat / efficiency = 50600 Btu");
  assert.ok(near(r.propane_lb, 50600 / 21600), "fuel / 21600 = 2.343 lb");
  assert.ok(near(r.propane_gal, 50600 / 91500), "fuel / 91500 = 0.553 gal");
});

test("Lower torch efficiency burns proportionally more fuel for the same heat", () => {
  const lo = compute({ steel_lb: 500, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 15 });
  const hi = compute({ steel_lb: 500, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 30 });
  assert.ok(near(lo.heat_needed_btu, hi.heat_needed_btu), "same sensible heat");
  assert.ok(near(lo.fuel_btu, 2 * hi.fuel_btu), "half the efficiency, twice the fuel");
});

test("Guards: a fraction in the percent field, preheat not above start, non-positive mass/efficiency", () => {
  assert.ok(compute({ steel_lb: 500, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 0.25 }).error, "0.25 fraction refused");
  assert.ok(compute({ steel_lb: 500, start_temp_F: 300, preheat_temp_F: 300, efficiency_pct: 25 }).error, "preheat = start refused");
  assert.ok(compute({ steel_lb: 0, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 25 }).error, "zero mass refused");
  assert.ok(compute({ steel_lb: 500, start_temp_F: 70, preheat_temp_F: 300, efficiency_pct: 150 }).error, "eff > 100 refused");
});
