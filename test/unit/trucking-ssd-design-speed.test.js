// Stopping-sight-distance design speed: value-pin (calc-trucking.js).
//
// computeSsdDesignSpeed: the inverse of the AASHTO SSD relation SSD = 1.47 t v + 1.075 v^2 / (32.2 (f+g))
//   (Green Book, a = 11.2 ft/s^2 at f = 0.348): the design speed is the positive root of a v^2 + b v - SSD = 0
//   with a = 1.075/(32.2(f+g)), b = 1.47 t. Only the generic sweeps drove it. The inverse is authored here
//   from the Green Book form, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSsdDesignSpeed as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Positive root of the SSD quadratic, authored from the Green Book form.
function speedFromSsd(D, t, f, g) {
  const a = 1.075 / (32.2 * (f + g));
  const b = 1.47 * t;
  return (-b + Math.sqrt(b * b + 4 * a * D)) / (2 * a);
}

test("400 ft sight distance, 2.5 s, f = 0.348, level -> ~48.2 mph (round-trips the SSD relation)", () => {
  const f = 11.2 / 32.2; // AASHTO design friction, a = 11.2 ft/s^2
  const r = compute({ sight_distance_ft: 400, reaction_time_s: 2.5, friction: f, grade: 0 });
  assert.ok(near(r.design_speed_mph, speedFromSsd(400, 2.5, f, 0)), "positive root of a v^2 + b v - SSD");
  assert.ok(near(r.design_speed_mph, 48.19, 0.01), "~48.2 mph");
  // Round-trip: that speed reproduces the 400 ft sight distance.
  const v = r.design_speed_mph;
  const ssd_back = 1.47 * 2.5 * v + 1.075 * v * v / (32.2 * (f + 0));
  assert.ok(near(ssd_back, 400, 1e-6), "the speed reproduces 400 ft");
});

test("A downhill grade lengthens the stop and lowers the safe speed", () => {
  const f = 11.2 / 32.2;
  const level = compute({ sight_distance_ft: 400, reaction_time_s: 2.5, friction: f, grade: 0 }).design_speed_mph;
  const down = compute({ sight_distance_ft: 400, reaction_time_s: 2.5, friction: f, grade: -0.06 }).design_speed_mph;
  assert.ok(down < level, "6% downgrade -> lower design speed");
});

test("Guards: grade entered as a percent, non-positive sight distance, f + g not positive", () => {
  assert.ok(compute({ sight_distance_ft: 400, grade: 3 }).error, "grade 3 (percent typo) refused");
  assert.ok(compute({ sight_distance_ft: 0 }).error, "zero sight distance refused");
  assert.ok(compute({ sight_distance_ft: 400, friction: -0.2, grade: 0.1 }).error, "f+g<=0 refused");
});
