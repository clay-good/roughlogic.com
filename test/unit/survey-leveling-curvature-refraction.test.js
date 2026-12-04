// Leveling curvature-and-refraction correction: value-pin (calc-survey.js).
//
// computeLevelingCurvatureRefraction: with K = sight distance in thousands of feet, curvature =
//   0.0239 K^2, refraction = 0.0033 K^2, net correction = 0.0206 K^2 ft. Only the generic sweeps drove
//   it. Values authored from the standard coefficients, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLevelingCurvatureRefraction as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 ft sight (K = 5, K^2 = 25): curvature 0.5975, refraction 0.0825, net 0.515 ft", () => {
  const r = compute({ sight_distance_ft: 5000 });
  assert.ok(near(r.curvature_ft, 0.0239 * 25), "0.0239 K^2");
  assert.ok(near(r.refraction_ft, 0.0033 * 25), "0.0033 K^2");
  assert.ok(near(r.correction_ft, 0.0206 * 25), "net 0.0206 K^2");
});

test("The net is curvature minus refraction", () => {
  const r = compute({ sight_distance_ft: 3000 });
  assert.ok(near(r.correction_ft, r.curvature_ft - r.refraction_ft), "0.0206 = 0.0239 - 0.0033");
});

test("The correction grows with the square of distance", () => {
  const a = compute({ sight_distance_ft: 1000 });
  const b = compute({ sight_distance_ft: 2000 });
  assert.ok(near(b.correction_ft, 4 * a.correction_ft), "doubling distance quadruples the correction");
});

test("Guard: non-positive sight distance", () => {
  assert.ok(compute({ sight_distance_ft: 0 }).error);
});
