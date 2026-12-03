// V-belt deflection-force tension check: value-pin (calc-mechanic.js).
//
// computeBeltDeflectionTension works the classic 1/64-in-per-inch-of-span force check:
//   span = sqrt(C^2 - ((D-d)/2)^2) ; deflect span/64 at midspan
//   at that deflection the force is exactly 1/16 of the static strand tension, so
//     static_tension = 16 x measured_force
//   NEW belts target the manufacturer range x the new-belt factor (default 1.3)
//   wrap on the small sheave = pi - 2 asin((D-d)/2 / C) ; shaft side load = 2 T n sin(wrap/2)
// Only the generic sweeps drove it. The span geometry, the x16 static tension, the 1.3 new-belt
// factor, and the 2 T n sin(wrap/2) side load are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeltDeflectionTension } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("C 20, 10/4 in sheaves, 10 lb used belt, 8-12 lb range -> IN RANGE, 160 lb tension", () => {
  const r = computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12, belt_condition: "used", belt_count: 1 });
  const halfDiff = (10 - 4) / 2;
  const span = Math.sqrt(20 * 20 - halfDiff * halfDiff);
  assert.ok(near(r.span_in, span), "span = sqrt(C^2 - halfDiff^2)");
  assert.ok(near(r.deflection_in, span / 64), "deflect span/64 at midspan");
  assert.equal(r.deflection_64ths, 20, "rounded to the nearest 1/64 in");
  assert.ok(near(r.static_tension_lb, 16 * 10), "static tension = 16 x measured force");
  assert.equal(r.static_tension_lb, 160);
  assert.equal(r.target_min_force_lb, 8, "a used belt targets the plain range");
  assert.equal(r.status, "IN RANGE");
  const wrap = Math.PI - 2 * Math.asin(halfDiff / 20);
  assert.ok(near(r.shaft_load_lb, 2 * 160 * 1 * Math.sin(wrap / 2)), "shaft load = 2 T n sin(wrap/2)");
  assert.ok(near(r.shaft_load_lb, 316.379518932563));
});

test("A new belt raises the target range by the 1.3 new-belt factor, flipping 10 lb to UNDER", () => {
  const r = computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12, belt_condition: "new", new_belt_factor: 1.3, belt_count: 1 });
  assert.ok(near(r.target_min_force_lb, 8 * 1.3), "new target min = range min x 1.3");
  assert.ok(near(r.target_max_force_lb, 12 * 1.3));
  assert.equal(r.status, "UNDER-TENSIONED", "10 lb is below the 10.4 lb new-belt minimum");
});

test("Shaft side load scales with the belt count", () => {
  const one = computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12, belt_count: 1 });
  const three = computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12, belt_count: 3 });
  assert.ok(near(three.shaft_load_lb, one.shaft_load_lb * 3), "three belts, three times the side load");
});

test("Guards: non-positive geometry, a swapped sheave pair, and a missing recommended range", () => {
  assert.ok(computeBeltDeflectionTension({ center_distance_in: 0, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12 }).error, "zero center distance refused");
  assert.ok(computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 4, small_sheave_dia_in: 10, measured_force_lb: 10, rec_min_force_lb: 8, rec_max_force_lb: 12 }).error, "small > large refused");
  assert.ok(computeBeltDeflectionTension({ center_distance_in: 20, large_sheave_dia_in: 10, small_sheave_dia_in: 4, measured_force_lb: 10, rec_min_force_lb: 0, rec_max_force_lb: 12 }).error, "missing recommended minimum refused");
});
