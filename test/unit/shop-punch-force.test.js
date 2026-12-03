// Punching force (sheared area x shear strength): value-pin (calc-shop.js).
//
// computePunchForce is first-principles shear:
//   F = cut perimeter x thickness x shear strength ; tons = F / 2000
//   round perimeter = pi D ; rectangular perimeter = 2(a + b)
//   stripping force advisory = 3.5% of F
// Only the generic sweeps drove it. The formula, the pi D / 2(a+b) perimeters, and the
// /2000 and 0.035 constants are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePunchForce } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Round 0.5 in hole, 0.25 in, 50,000 psi -> pi D T tau", () => {
  const r = computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 50000 });
  assert.ok(near(r.perimeter_in, Math.PI * 0.5), "round perimeter = pi D");
  assert.ok(near(r.force_lb, Math.PI * 0.5 * 0.25 * 50000), "F = perimeter x T x tau");
  assert.ok(near(r.force_lb, 19634.954084936206), "~19,635 lb");
  assert.ok(near(r.force_tons, r.force_lb / 2000), "tons = F / 2000");
  assert.ok(near(r.force_tons, 9.817477042468102));
  assert.ok(near(r.stripping_lb, 0.035 * r.force_lb), "stripping = 3.5% of F");
});

test("Rectangular hole uses perimeter = 2(a + b)", () => {
  const r = computePunchForce({ shape: "rectangular", side_a_in: 2, side_b_in: 3, thickness_in: 0.25, shear_strength_psi: 50000 });
  assert.ok(near(r.perimeter_in, 2 * (2 + 3)), "2(a + b) = 10 in");
  assert.ok(near(r.force_lb, 10 * 0.25 * 50000), "F = 125,000 lb");
  assert.ok(near(r.force_tons, 62.5));
});

test("A directly entered perimeter is used as-is", () => {
  const r = computePunchForce({ shape: "perimeter", perimeter_in: 10, thickness_in: 0.25, shear_strength_psi: 50000 });
  assert.ok(near(r.force_lb, 10 * 0.25 * 50000), "same 125,000 lb as the 2x3 rectangle");
});

test("Force is linear in thickness and in shear strength", () => {
  const base = computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 50000 });
  const thick = computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.5, shear_strength_psi: 50000 });
  const strong = computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 100000 });
  assert.ok(near(thick.force_lb, 2 * base.force_lb), "2x thickness -> 2x force");
  assert.ok(near(strong.force_lb, 2 * base.force_lb), "2x shear -> 2x force");
});

test("Guards: bad shape, non-positive thickness/shear, and missing dimensions are refused", () => {
  assert.ok(computePunchForce({ shape: "oval", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 50000 }).error, "bad shape refused");
  assert.ok(computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0, shear_strength_psi: 50000 }).error, "zero thickness refused");
  assert.ok(computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 0 }).error, "zero shear refused");
  assert.ok(computePunchForce({ shape: "rectangular", side_a_in: 2, side_b_in: 0, thickness_in: 0.25, shear_strength_psi: 50000 }).error, "missing side refused");
});
