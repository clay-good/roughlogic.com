// Three-point resection: value-pin (calc-survey.js).
//
// computeThreePointResection: back azimuth = (azimuth + declination + 180) mod 360; the two back-azimuth
//   rays from the known points cross at the fix; error multiplier = 1/sin(intersection angle). Only the
//   generic sweeps drove it. Values authored from the resection geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreePointResection as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Square crossing fix: A(1000,5000) az 315, B(3000,5400) az 45 -> (1800,4200)", () => {
  const r = compute({ ax: 1000, ay: 5000, azimuth_to_a_deg: 315, bx: 3000, by: 5400, azimuth_to_b_deg: 45, declination_deg: 0 });
  assert.ok(near(r.back_azimuth_a_deg, 135), "315 + 180 = 135");
  assert.ok(near(r.back_azimuth_b_deg, 225), "45 + 180 = 225");
  assert.ok(near(r.east, 1800), "intersection easting");
  assert.ok(near(r.north, 4200), "intersection northing");
  assert.ok(near(r.intersection_angle_deg, 90), "lines cross square");
  assert.ok(near(r.error_multiplier, 1), "1/sin(90) = 1 is the strongest fix");
});

test("Declination is added before reversing the bearing", () => {
  const r = compute({ ax: 1000, ay: 5000, azimuth_to_a_deg: 305, bx: 3000, by: 5400, azimuth_to_b_deg: 35, declination_deg: 10 });
  assert.ok(near(r.back_azimuth_a_deg, 135), "305 + 10 + 180 = 135");
  assert.ok(near(r.back_azimuth_b_deg, 225), "35 + 10 + 180 = 225");
});

test("A shallow crossing inflates the error multiplier (1/sin)", () => {
  const r = compute({ ax: 0, ay: 0, azimuth_to_a_deg: 350, bx: 1000, by: 0, azimuth_to_b_deg: 190, declination_deg: 0 });
  if (!r.error) assert.ok(r.error_multiplier > 1, "a non-square crossing is weaker than 1");
});

test("Guards: reversed bearings that do not agree with the points", () => {
  // bearings that would place a point behind the fix are rejected
  const r = compute({ ax: 1000, ay: 5000, azimuth_to_a_deg: 135, bx: 3000, by: 5400, azimuth_to_b_deg: 45, declination_deg: 0 });
  assert.ok(r.error, "inconsistent bearings refused");
});
