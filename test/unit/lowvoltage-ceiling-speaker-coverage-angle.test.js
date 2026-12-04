// Ceiling speaker coverage angle (inverse): value-pin (calc-lowvoltage.js).
//
// computeCeilingSpeakerCoverageAngle: inverse of diameter = 2 x (ceiling - ear) x tan(angle/2),
//   so coverage angle = 2 x atan( target diameter / (2 x (ceiling - ear)) ); drop = ceiling - ear.
//   Only the generic sweeps drove it. Values authored from the inverse geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCeilingSpeakerCoverageAngle as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft ceiling, 4 ft ear, 8 ft target diameter", () => {
  const r = compute({ ceiling_ft: 10, ear_ft: 4, target_diameter_ft: 8 });
  assert.ok(near(r.drop_ft, 10 - 4), "6 ft drop to the ear plane");
  assert.ok(near(r.coverage_deg, 2 * Math.atan(8 / (2 * 6)) * 180 / Math.PI), "67.4 deg");
});

test("Round-trip: the angle reproduces the target diameter through the forward relation", () => {
  const r = compute({ ceiling_ft: 12, ear_ft: 3.5, target_diameter_ft: 10 });
  const dia = 2 * (12 - 3.5) * Math.tan((r.coverage_deg / 2) * Math.PI / 180);
  assert.ok(near(dia, 10), "forward of the computed angle gives 10 ft");
});

test("Guards: ear above ceiling, non-positive diameter", () => {
  assert.ok(compute({ ceiling_ft: 4, ear_ft: 10, target_diameter_ft: 8 }).error, "ceiling above ear");
  assert.ok(compute({ ceiling_ft: 10, ear_ft: 4, target_diameter_ft: 0 }).error, "diameter positive");
});
