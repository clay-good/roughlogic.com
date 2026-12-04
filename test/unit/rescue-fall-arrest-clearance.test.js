// Fall-arrest clearance below the anchor: value-pin (calc-rescue.js).
//
// computeFallArrestClearance: RFC = anchor-above-D-ring + free fall + deceleration +
//   worker height (D-ring to feet) + safety margin. Measured from the feet, it is free fall +
//   deceleration + margin. Authored from the fall-clearance geometry (ANSI Z359 / OSHA
//   Subpart M), not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFallArrestClearance as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 ft free fall, 3.5 ft decel, 5 ft worker, 2 ft margin, anchor at D-ring", () => {
  const r = compute({ free_fall_distance_ft: 6, deceleration_distance_ft: 3.5, worker_height_ft: 5, safety_margin_ft: 2, anchor_above_dring_ft: 0, available_clearance_ft: 18 });
  assert.ok(near(r.required_clearance_ft, 0 + 6 + 3.5 + 5 + 2), "RFC = 16.5 ft");
  assert.ok(near(r.clearance_below_feet_ft, 6 + 3.5 + 2), "from the feet = 11.5 ft");
  assert.ok(near(r.margin_ft, 18 - 16.5), "18 - 16.5 = 1.5 ft spare");
  assert.equal(r.adequate, true);
});

test("too little clearance: the worker contacts the level before arrest", () => {
  const r = compute({ free_fall_distance_ft: 6, deceleration_distance_ft: 3.5, worker_height_ft: 5, safety_margin_ft: 2, anchor_above_dring_ft: 0, available_clearance_ft: 15 });
  assert.ok(near(r.margin_ft, 15 - 16.5), "short by 1.5 ft");
  assert.equal(r.adequate, false);
});
