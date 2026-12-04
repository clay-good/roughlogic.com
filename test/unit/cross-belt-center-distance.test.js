// Belt center distance (inverse): value-pin (calc-cross.js).
//
// computeBeltCenterDistance: inverse of L = 2C + (pi/2)(D+d) + (D-d)^2/(4C). With A = L -
//   (pi/2)(D+d), C = [A + sqrt(A^2 - 2(D-d)^2)] / 4; wrap on the small sheave = 180 - 2
//   asin((D-d)/2C). Only the generic sweeps drove it. Values authored from the belt geometry, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeltCenterDistance as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 in and 4 in sheaves on a 62.44 in belt", () => {
  const r = compute({ large_pitch_diameter_in: 10, small_pitch_diameter_in: 4, belt_pitch_length_in: 62.44 });
  const A = 62.44 - (Math.PI / 2) * (10 + 4);
  const C = (A + Math.sqrt(A * A - 2 * (10 - 4) ** 2)) / 4;
  assert.ok(near(r.center_distance_in, C), "20.0 in center distance");
  assert.ok(near(r.wrap_small_deg, 180 - 2 * Math.asin((10 - 4) / (2 * C)) * 180 / Math.PI), "162.7 deg wrap");
  assert.ok(near(r.wrap_large_deg, 180 + 2 * Math.asin((10 - 4) / (2 * C)) * 180 / Math.PI), "197.3 deg large wrap");
});

test("Round-trip: the belt-length equation reproduces the belt from the center distance", () => {
  const r = compute({ large_pitch_diameter_in: 10, small_pitch_diameter_in: 4, belt_pitch_length_in: 62.44 });
  const C = r.center_distance_in;
  const L = 2 * C + (Math.PI / 2) * (10 + 4) + (10 - 4) ** 2 / (4 * C);
  assert.ok(near(L, 62.44, 1e-6), "forward gives the 62.44 in belt");
});

test("Guards: non-positive diameters, belt too short", () => {
  assert.ok(compute({ large_pitch_diameter_in: 0, small_pitch_diameter_in: 4, belt_pitch_length_in: 62.44 }).error, "large diameter positive");
  assert.ok(compute({ large_pitch_diameter_in: 10, small_pitch_diameter_in: 4, belt_pitch_length_in: 20 }).error, "belt too short to wrap");
});
