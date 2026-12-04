// Dry-well / infiltration trench sizing: value-pin (calc-drainage.js).
//
// computeDrywellInfiltration: excavation = runoff / void ratio, footprint = excavation / depth, draindown
//   = 12 * depth * void / infiltration rate (hr). Only the generic sweeps drove it. Values authored from
//   the void-storage and draindown geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrywellInfiltration as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 ft^3 in 0.35-void stone, 4 ft deep, 0.5 in/hr: 571 ft^3 pit, 143 sf, 33.6 hr", () => {
  const r = compute({ runoff_volume_ft3: 200, void_ratio: 0.35, trench_depth_ft: 4, infiltration_rate_in_hr: 0.5 });
  assert.ok(near(r.excavation_volume_ft3, 200 / 0.35), "excavation = runoff / void");
  assert.ok(near(r.footprint_sf, (200 / 0.35) / 4), "footprint = excavation / depth");
  assert.ok(near(r.draindown_time_hr, 12 * 4 * 0.35 / 0.5), "draindown = 12 depth void / rate");
});

test("Draindown scales inversely with the soil infiltration rate", () => {
  const a = compute({ runoff_volume_ft3: 200, void_ratio: 0.35, trench_depth_ft: 4, infiltration_rate_in_hr: 0.5 });
  const b = compute({ runoff_volume_ft3: 200, void_ratio: 0.35, trench_depth_ft: 4, infiltration_rate_in_hr: 1.0 });
  assert.ok(near(b.draindown_time_hr, a.draindown_time_hr / 2), "double the rate halves the draindown");
});

test("Guards: non-positive volume, void ratio out of (0,1], non-positive rate", () => {
  assert.ok(compute({ runoff_volume_ft3: 0 }).error, "zero volume");
  assert.ok(compute({ runoff_volume_ft3: 200, void_ratio: 1.5 }).error, "void > 1");
  assert.ok(compute({ runoff_volume_ft3: 200, void_ratio: 0.35, trench_depth_ft: 4, infiltration_rate_in_hr: 0 }).error, "zero rate");
});
