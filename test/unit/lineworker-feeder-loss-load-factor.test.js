// Feeder loss and load factor: value-pin (calc-lineworker.js).
//
// computeFeederLossLoadFactor: three-phase peak loss = 3 I^2 R / 1000 kW; the loss factor blends
//   the two bounds as k x LF + (1-k) x LF^2 (Buller-Woodrow, k=0.3 common); annual loss = peak loss
//   x loss factor x 8760 h. Only the generic sweeps drove it. Values authored from the loss
//   relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFeederLossLoadFactor as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("180 A peak, 0.29 ohm/mi x 4.2 mi, load factor 0.55, $0.09/kWh, k=0.3", () => {
  const r = compute({ peak_current_a: 180, resistance_ohm_per_mile: 0.29, length_miles: 4.2, load_factor: 0.55, energy_cost_per_kwh: 0.09, peak_demand_kw: 3887, loss_factor_k: 0.3 });
  assert.ok(near(r.total_resistance_ohm, 0.29 * 4.2), "1.218 ohms");
  assert.ok(near(r.peak_loss_kw, 3 * 180 * 180 * 1.218 / 1000), "118.39 kW peak loss");
  assert.ok(near(r.loss_factor, 0.3 * 0.55 + 0.7 * 0.55 * 0.55), "0.37675");
  assert.ok(near(r.annual_loss_kwh, (3 * 180 * 180 * 1.218 / 1000) * (0.3 * 0.55 + 0.7 * 0.55 ** 2) * 8760), "390,725 kWh");
  assert.ok(near(r.annual_cost, r.annual_loss_kwh * 0.09), "$35,165");
});

test("The shortcuts overstate: peak-all-year and load-factor-only both read high", () => {
  const r = compute({ peak_current_a: 180, resistance_ohm_per_mile: 0.29, length_miles: 4.2, load_factor: 0.55, energy_cost_per_kwh: 0.09, peak_demand_kw: 3887, loss_factor_k: 0.3 });
  assert.ok(near(r.peak_all_year_kwh, r.peak_loss_kw * 8760), "peak x 8760");
  assert.ok(near(r.peak_overstatement_x, r.peak_all_year_kwh / r.annual_loss_kwh), "2.65x too high");
  assert.ok(r.loss_factor > r.load_factor * r.load_factor && r.loss_factor < r.load_factor, "between the two bounds");
});

test("Guards: non-positive current, k out of 0..1", () => {
  assert.ok(compute({ peak_current_a: 0, resistance_ohm_per_mile: 0.29, length_miles: 4.2, load_factor: 0.55 }).error, "current positive");
  assert.ok(compute({ peak_current_a: 180, resistance_ohm_per_mile: 0.29, length_miles: 4.2, load_factor: 0.55, loss_factor_k: 1.5 }).error, "k in 0..1");
});
