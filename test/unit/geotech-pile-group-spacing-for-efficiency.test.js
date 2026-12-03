// Pile-group spacing for a target efficiency (Converse-Labarre inverse): value-pin (calc-geotech.js).
//
// computePileGroupSpacingForEfficiency: from Eg = 1 - theta K/(90 m n) with K = (n-1)m + (m-1)n, invert to
//   theta = (1 - Eg) 90 m n / K, then s = d / tan(theta). Only the generic sweeps drove it. The inverse is
//   authored here and checked for round-trip against the forward efficiency, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePileGroupSpacingForEfficiency as compute, computePileGroupEfficiency as forward } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3x3, 12 in piles, target Eg 0.75 -> theta 16.875 deg, spacing 39.56 in (3.30 x d)", () => {
  const r = compute({ rows_n: 3, cols_m: 3, diameter_in: 12, target_eg: 0.75 });
  const K = (3 - 1) * 3 + (3 - 1) * 3;
  assert.ok(near(r.theta_deg, (1 - 0.75) * 90 * 3 * 3 / K), "(1-Eg) 90 m n / K");
  assert.ok(near(r.theta_deg, 16.875), "16.875 deg");
  assert.ok(near(r.spacing_in, 12 / Math.tan(16.875 * Math.PI / 180)), "d / tan(theta)");
  assert.ok(near(r.spacing_in, 39.5587, 1e-3), "~39.56 in");
  assert.ok(near(r.spacing_diameters, r.spacing_in / 12), "in diameters");
});

test("The spacing round-trips: the forward efficiency at that spacing is the target", () => {
  const r = compute({ rows_n: 3, cols_m: 3, diameter_in: 12, target_eg: 0.75 });
  const back = forward({ rows_n: 3, cols_m: 3, diameter_in: 12, spacing_in: r.spacing_in, single_allow_kip: 100 });
  assert.ok(near(back.eg, 0.75, 1e-9), "forward Eg = 0.75");
});

test("Guards: single pile (no group effect), efficiency out of (0,1), target too low to reach", () => {
  assert.ok(compute({ rows_n: 1, cols_m: 1, diameter_in: 12, target_eg: 0.75 }).error, "single pile refused (K=0)");
  assert.ok(compute({ rows_n: 3, cols_m: 3, diameter_in: 12, target_eg: 1 }).error, "Eg 1 refused");
  assert.ok(compute({ rows_n: 3, cols_m: 3, diameter_in: 12, target_eg: 0.1 }).error, "target below touching-spacing floor refused");
});
