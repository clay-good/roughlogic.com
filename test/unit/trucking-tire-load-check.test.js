// Axle tire-capacity check: value-pin (calc-trucking.js).
//
// computeTireLoadCheck: axle capacity = tires on axle x marked max load per tire; utilization% = 100 x axle
//   weight / capacity; over_by = weight - capacity; ok when weight <= capacity. Only the generic sweeps drove
//   it. The arithmetic is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTireLoadCheck as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("17,000 lb on 4 tires rated 4,500 lb -> 18,000 lb capacity, 94.4%, ok", () => {
  const r = compute({ axle_weight_lb: 17000, tires_on_axle: 4, tire_max_load_lb: 4500 });
  assert.ok(near(r.axle_capacity_lb, 4 * 4500), "tires x max load = 18,000 lb");
  assert.ok(near(r.utilization_pct, 100 * 17000 / 18000), "94.4%");
  assert.ok(near(r.over_by, 17000 - 18000), "-1000 lb (under)");
  assert.equal(r.ok, true, "within capacity");
});

test("A tandem over its tire capacity reports OVERLOADED and the overage", () => {
  const r = compute({ axle_weight_lb: 34000, tires_on_axle: 4, tire_max_load_lb: 4500 });
  assert.equal(r.ok, false, "34,000 lb over an 18,000 lb tire capacity");
  assert.ok(near(r.over_by, 34000 - 18000), "16,000 lb over");
  assert.ok(near(r.utilization_pct, 100 * 34000 / 18000), "188.9%");
});

test("Guards: non-positive weight, tire count, or rating", () => {
  assert.ok(compute({ axle_weight_lb: 0, tires_on_axle: 4, tire_max_load_lb: 4500 }).error, "zero weight refused");
  assert.ok(compute({ axle_weight_lb: 17000, tires_on_axle: 0, tire_max_load_lb: 4500 }).error, "zero tires refused");
  assert.ok(compute({ axle_weight_lb: 17000, tires_on_axle: 4, tire_max_load_lb: 0 }).error, "zero rating refused");
});
