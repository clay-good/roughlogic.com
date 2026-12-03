// Ice machine sizing: value-pin (calc-kitchen.js).
//
// computeIceMachineSizing: daily demand = covers x lb per cover; required nameplate = daily demand /
//   (derate x utilization) (nameplate is rated at ideal conditions, so it must be larger); bin =
//   daily demand x peak fraction. Only the generic sweeps drove it. The demand, the derate/utilization
//   divisor, and the peak-fraction bin are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIceMachineSizing } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 covers x 1.5 lb, derate 0.8, utilization 0.9, peak 0.4", () => {
  const r = computeIceMachineSizing({ covers_per_day: 200, lb_per_cover: 1.5, derate_factor: 0.8, utilization: 0.9, peak_fraction: 0.4 });
  assert.equal(r.daily_demand_lb, 300, "covers x lb/cover");
  assert.ok(near(r.required_nameplate_lb, 300 / (0.8 * 0.9)), "demand / (derate x utilization)");
  assert.ok(r.required_nameplate_lb > r.daily_demand_lb, "nameplate exceeds demand");
  assert.equal(r.bin_capacity_lb, 120, "demand x peak fraction");
});

test("A harder derate raises the required nameplate", () => {
  const a = computeIceMachineSizing({ covers_per_day: 200, lb_per_cover: 1.5, derate_factor: 0.8, utilization: 0.9 });
  const b = computeIceMachineSizing({ covers_per_day: 200, lb_per_cover: 1.5, derate_factor: 0.6, utilization: 0.9 });
  assert.ok(b.required_nameplate_lb > a.required_nameplate_lb, "lower derate, bigger machine");
});

test("Guards: non-positive covers/ice, factors outside (0,1]", () => {
  assert.ok(computeIceMachineSizing({ covers_per_day: 0, lb_per_cover: 1.5 }).error, "zero covers refused");
  assert.ok(computeIceMachineSizing({ covers_per_day: 200, lb_per_cover: 0 }).error, "zero ice refused");
  assert.ok(computeIceMachineSizing({ covers_per_day: 200, lb_per_cover: 1.5, derate_factor: 1.5 }).error, "derate over 1 refused");
});
