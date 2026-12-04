// OSHA fall-arrest anchorage: value-pin (calc-rescue.js).
//
// computeFallArrestAnchorage: prescriptive anchorage = 5,000 lb per worker attached
//   (1926.502(d)(15)); engineered = 2x the design load. System performance (502(d)(16)):
//   arresting force <= 1,800 lb, deceleration <= 3.5 ft, free fall <= 6 ft. Authored from
//   29 CFR 1926 Subpart M, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFallArrestAnchorage as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("prescriptive: two workers need 10,000 lb; the per-worker wording is the trap", () => {
  const r = compute({ design_route: "prescriptive", workers_attached: 2, anchorage_capacity_lb: 12000 });
  assert.ok(near(r.required_anchorage_lb, 5000 * 2), "5,000 lb x 2 = 10,000 lb");
  assert.equal(r.anchorage_ok, true, "12,000 >= 10,000");
});

test("engineered route is twice the design load", () => {
  const r = compute({ design_route: "engineered", design_load_lb: 2000, anchorage_capacity_lb: 5000 });
  assert.ok(near(r.required_anchorage_lb, 2 * 2000), "SF 2 x 2,000 = 4,000 lb");
  assert.ok(near(r.achieved_safety_factor, 5000 / 2000), "5,000/2,000 = 2.5");
});

test("system performance: 2,000 lb arresting force exceeds the 1,800 lb limit", () => {
  const r = compute({ design_route: "prescriptive", workers_attached: 1, arresting_force_lb: 2000, deceleration_distance_ft: 3.5, free_fall_ft: 6 });
  assert.equal(r.force_ok, false, "2,000 > 1,800 lb on the worker");
  assert.equal(r.decel_ok, true, "3.5 ft meets the deceleration limit");
  assert.equal(r.freefall_ok, true, "6 ft meets the free-fall limit");
});
