// Stormwater max drainage area (Rational method, inverted): value-pin (calc-plumbing.js).
//
// computeStormwaterMaxDrainageArea: from Q = C i A, the largest area a given release can serve is
//   A = Q / (C i) acres (C the surface runoff coefficient), x 43,560 for ft^2. Only the generic sweeps
//   drove it. The inverted Rational relation and the ft^2-per-acre are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStormwaterMaxDrainageArea } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 cfs allowable, asphalt (C 0.95), 4 in/hr -> 1.32 ac", () => {
  const r = computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 5, surface: "asphalt", rainfall_in_per_hr: 4 });
  assert.equal(r.runoff_coefficient, 0.95, "asphalt C");
  assert.ok(near(r.max_area_acres, 5 / (0.95 * 4)), "A = Q / (C i)");
  assert.ok(near(r.max_area_ft2, (5 / (0.95 * 4)) * 43560), "acres -> ft^2");
  assert.ok(r.max_area_acres > 1.31 && r.max_area_acres < 1.32, "~1.32 ac");
});

test("A more permeable surface serves a larger area for the same release", () => {
  const asphalt = computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 5, surface: "asphalt", rainfall_in_per_hr: 4 });
  const lawn = computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 5, surface: "lawn", rainfall_in_per_hr: 4 });
  assert.ok(lawn.max_area_acres > asphalt.max_area_acres, "lower C, bigger area");
});

test("Guards: non-positive flow/intensity, unknown surface", () => {
  assert.ok(computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 0, surface: "asphalt", rainfall_in_per_hr: 4 }).error, "zero flow refused");
  assert.ok(computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 5, surface: "asphalt", rainfall_in_per_hr: 0 }).error, "zero intensity refused");
  assert.ok(computeStormwaterMaxDrainageArea({ allowable_flow_cfs: 5, surface: "marble", rainfall_in_per_hr: 4 }).error, "unknown surface refused");
});
