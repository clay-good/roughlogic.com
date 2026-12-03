// Compressed-gas cylinder storage separation (OSHA 1926.350): value-pin (calc-shop.js).
//
// computeCylinderStorageSeparation screens the OSHA 29 CFR 1926.350 rule, which is an OR:
//   separated by >= 20 ft, OR by a noncombustible barrier >= 5 ft high with a
//   fire-resistance rating >= 1/2 hour (all THREE barrier conditions must hold).
//   passes = (distance OR barrier) AND cylinders upright AND valve caps secured.
// Only the generic sweeps drove it. The 20 ft / 5 ft / 0.5 hr thresholds and the OR/AND
// logic are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCylinderStorageSeparation } from "../../calc-shop.js";

test("Example: 8 ft and a 4 ft barrier -> fails (barrier under 5 ft, distance short)", () => {
  const r = computeCylinderStorageSeparation({ separation_ft: 8, barrier_present: "yes", barrier_height_ft: 4, barrier_noncombustible: "yes", barrier_rating_hr: 1, cylinders_upright: "yes", valve_caps_secured: "yes" });
  assert.equal(r.required_separation_ft, 20);
  assert.equal(r.required_barrier_height_ft, 5);
  assert.equal(r.required_rating_hr, 0.5);
  assert.equal(r.distance_ok, false, "8 ft < 20 ft");
  assert.equal(r.separation_shortfall_ft, 12, "20 - 8");
  assert.equal(r.barrier_ok, false, "4 ft barrier fails the 5 ft minimum");
  assert.deepEqual(r.barrier_failures, ["under 5 ft"]);
  assert.equal(r.separation_satisfied, false);
  assert.equal(r.passes, false);
});

test("The 20 ft distance alone satisfies separation, no barrier needed", () => {
  const r = computeCylinderStorageSeparation({ separation_ft: 20, barrier_present: "no", cylinders_upright: "yes", valve_caps_secured: "yes" });
  assert.equal(r.distance_ok, true, "exactly 20 ft meets the rule");
  assert.equal(r.separation_satisfied, true);
  assert.equal(r.route, "the 20 ft distance");
  assert.equal(r.passes, true);
  // Just short fails the distance route.
  assert.equal(computeCylinderStorageSeparation({ separation_ft: 19.9, barrier_present: "no", cylinders_upright: "yes", valve_caps_secured: "yes" }).distance_ok, false, "19.9 ft < 20");
});

test("A compliant barrier (5 ft, noncombustible, 1/2 hr) carries it at short distance", () => {
  const r = computeCylinderStorageSeparation({ separation_ft: 5, barrier_present: "yes", barrier_height_ft: 5, barrier_noncombustible: "yes", barrier_rating_hr: 0.5, cylinders_upright: "yes", valve_caps_secured: "yes" });
  assert.equal(r.barrier_ok, true, "all three barrier conditions met at the minimums");
  assert.equal(r.separation_satisfied, true);
  assert.equal(r.route, "a compliant barrier");
  assert.equal(r.passes, true);
});

test("The plywood trap: a 5 ft combustible unrated barrier fails on two silent conditions", () => {
  const r = computeCylinderStorageSeparation({ separation_ft: 5, barrier_present: "yes", barrier_height_ft: 5, barrier_noncombustible: "no", barrier_rating_hr: 0, cylinders_upright: "yes", valve_caps_secured: "yes" });
  assert.equal(r.barrier_height_ok, true, "right height");
  assert.equal(r.barrier_ok, false, "but not noncombustible and no rating");
  assert.deepEqual(r.barrier_failures, ["not stated noncombustible", "under a half-hour rating"]);
  assert.equal(r.passes, false);
});

test("Handling conditions gate the pass even when separation is satisfied", () => {
  const notUpright = computeCylinderStorageSeparation({ separation_ft: 25, barrier_present: "no", cylinders_upright: "no", valve_caps_secured: "yes" });
  assert.equal(notUpright.separation_satisfied, true, "25 ft clears separation");
  assert.equal(notUpright.passes, false, "but cylinders not upright fails the screen");
  const noCaps = computeCylinderStorageSeparation({ separation_ft: 25, barrier_present: "no", cylinders_upright: "yes", valve_caps_secured: "no" });
  assert.equal(noCaps.passes, false, "missing valve caps fails too");
});

test("Guards: negative separation and an absurd rating are refused", () => {
  assert.ok(computeCylinderStorageSeparation({ separation_ft: -1 }).error, "negative separation refused");
  assert.ok(computeCylinderStorageSeparation({ separation_ft: 8, barrier_rating_hr: 5 }).error, "a rating over 4 hr refused");
});
