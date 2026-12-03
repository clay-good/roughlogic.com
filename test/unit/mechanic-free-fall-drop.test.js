// Still-air free fall (dropped object): value-pin (calc-mechanic.js).
//
// computeFreeFallDrop is standard free-fall kinematics:
//   impact speed v = sqrt(2 g h)
//   fall time    t = sqrt(2 h / g)
//   impact energy  = W x h   (= m g h), when a weight is given
//   mph           = ft/s x 0.681818182
// with g = 32.174 ft/s^2. Speed grows with the SQUARE ROOT of height; energy grows
// linearly. Only the generic sweeps drove it. The formulas, g, and the mph factor
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFreeFallDrop } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.174;

test("Impact speed = sqrt(2 g h); mph = ft/s x 0.681818182", () => {
  const r = computeFreeFallDrop({ drop_height_ft: 50, object_weight_lb: 5 });
  assert.ok(near(r.impact_speed_fps, Math.sqrt(2 * G * 50)), "sqrt(2 x 32.174 x 50) = 56.7 ft/s");
  assert.ok(near(r.impact_speed_mph, Math.sqrt(2 * G * 50) * 0.681818182), "x 0.681818 = ~38.7 mph");
});

test("Fall time = sqrt(2 h / g)", () => {
  const r = computeFreeFallDrop({ drop_height_ft: 50, object_weight_lb: 5 });
  assert.ok(near(r.fall_time_s, Math.sqrt(2 * 50 / G)), "sqrt(100 / 32.174) = 1.76 s");
});

test("Impact energy = W x h (direct proportion to height)", () => {
  const r = computeFreeFallDrop({ drop_height_ft: 50, object_weight_lb: 5 });
  assert.ok(near(r.impact_energy_ftlb, 5 * 50), "5 lb x 50 ft = 250 ft-lbf");
  assert.ok(near(r.impact_energy_ftlb, 250));
  const twice = computeFreeFallDrop({ drop_height_ft: 100, object_weight_lb: 5 });
  assert.ok(near(twice.impact_energy_ftlb, 2 * r.impact_energy_ftlb), "2x height -> 2x energy");
});

test("Speed grows with the SQUARE ROOT of height: 4x height -> 2x speed", () => {
  const base = computeFreeFallDrop({ drop_height_ft: 25, object_weight_lb: 5 });
  const quad = computeFreeFallDrop({ drop_height_ft: 100, object_weight_lb: 5 });
  assert.ok(near(quad.impact_speed_fps, 2 * base.impact_speed_fps), "4x height -> 2x impact speed");
});

test("Energy is omitted when no weight is given", () => {
  const r = computeFreeFallDrop({ drop_height_ft: 50 });
  assert.equal(r.impact_energy_ftlb, null, "no weight -> no energy");
  assert.ok(r.impact_speed_fps > 0, "speed still computed without a weight");
});

test("Non-positive height and negative weight are refused", () => {
  assert.ok(computeFreeFallDrop({ drop_height_ft: 0 }).error, "zero height refused");
  assert.ok(computeFreeFallDrop({ drop_height_ft: 50, object_weight_lb: -1 }).error, "negative weight refused");
});
