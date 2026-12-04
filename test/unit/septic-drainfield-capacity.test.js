// Septic drainfield capacity: value-pin (calc-septic.js).
//
// computeSepticDrainfieldCapacity: absorption area = trench length x width; design flow =
//   area x application rate; bedrooms served = floor(design flow / gpd-per-bedroom).
//   Authored from the soil-absorption-area arithmetic, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticDrainfieldCapacity as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 ft trench, 0.6 gpd/ft2, 3 ft wide, 150 gpd/bedroom", () => {
  const r = compute({ available_trench_ft: 300, application_rate_gpd_per_ft2: 0.6, trench_width_ft: 3, gpd_per_bedroom: 150 });
  assert.ok(near(r.absorption_area_ft2, 300 * 3), "area = L x W = 900 ft2");
  assert.ok(near(r.design_flow_gpd, 900 * 0.6), "flow = area x rate = 540 gpd");
  assert.equal(r.bedrooms, 3, "floor(540/150) = 3 bedrooms");
  assert.ok(near(r.gpd_per_bedroom, 150));
});

test("a typed 0 gpd/bedroom is rejected, not read as the 150 default", () => {
  const r = compute({ available_trench_ft: 300, application_rate_gpd_per_ft2: 0.6, trench_width_ft: 3, gpd_per_bedroom: 0 });
  assert.ok(r.error, "flow per bedroom must be above 0");
});
