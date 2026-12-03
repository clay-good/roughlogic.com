// Pool heater sizing (inverse of run time): value-pin (calc-treatment.js).
//
// computePoolHeaterSize: heat to add Q = gallons x 8.34 x dT (Btu); to hit the target heat-up time at
//   a given efficiency, required heater output = Q / (hours x efficiency). This inverts
//   computePoolHeaterBtu. Only the generic sweeps drove it. The 8.34 pounds-per-gallon and the
//   output = Q / (hours x eff) inverse are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolHeaterSize } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,000 gal, +10 F in 5 h at 0.80 -> 417,000 Btu/h output", () => {
  const r = computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 5, eff: 0.80 });
  assert.ok(near(r.Q_btu, 20000 * 8.34 * 10), "Q = gal x 8.34 x dT");
  assert.ok(near(r.required_output_btu, (20000 * 8.34 * 10) / (5 * 0.80)), "output = Q / (hours x eff)");
  assert.equal(r.required_output_btu, 417000);
});

test("Half the time needs twice the output; lower efficiency needs more", () => {
  const base = computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 5, eff: 0.80 });
  const fast = computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 2.5, eff: 0.80 });
  assert.ok(near(fast.required_output_btu, base.required_output_btu * 2), "half time, double output");
  const low = computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 5, eff: 0.40 });
  assert.ok(near(low.required_output_btu, base.required_output_btu * 2), "half efficiency, double output");
});

test("Guards: non-positive inputs and efficiency over 1.0 refused", () => {
  assert.ok(computePoolHeaterSize({ gallons: 0, dT_F: 10, target_hours: 5, eff: 0.80 }).error, "zero volume refused");
  assert.ok(computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 0, eff: 0.80 }).error, "zero time refused");
  assert.ok(computePoolHeaterSize({ gallons: 20000, dT_F: 10, target_hours: 5, eff: 2.5 }).error, "efficiency over 1 refused");
});
