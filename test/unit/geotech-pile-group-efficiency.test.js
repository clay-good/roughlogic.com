// Converse-Labarre pile-group efficiency: value-pin (calc-geotech.js).
//
// computePileGroupEfficiency: theta = atan(d/s); Eg = 1 - theta ((n-1)m + (m-1)n)/(90 m n); the group
//   allowable = Eg (m n) Q_single, always below the naive sum because the stress bulbs overlap. Only the
//   generic sweeps drove it. The Converse-Labarre formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePileGroupEfficiency as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3x3, 12 in piles at 36 in, 100 kip each -> theta 18.43, Eg 0.727, group 654 kip (naive 900)", () => {
  const r = compute({ rows_n: 3, cols_m: 3, diameter_in: 12, spacing_in: 36, single_allow_kip: 100 });
  const theta = Math.atan(12 / 36) * 180 / Math.PI;
  const K = (3 - 1) * 3 + (3 - 1) * 3;
  assert.ok(near(r.theta_deg, theta), "atan(d/s) = 18.43 deg");
  assert.ok(near(r.eg, 1 - theta * K / (90 * 3 * 3)), "Converse-Labarre Eg");
  assert.ok(near(r.eg, 0.726889, 1e-5), "Eg ~0.727");
  assert.ok(near(r.n_piles, 9), "m x n");
  assert.ok(near(r.group_kip, r.eg * 9 * 100), "Eg x n x Q");
  assert.ok(near(r.naive_kip, 900), "the sum it corrects");
  assert.ok(r.group_kip < r.naive_kip, "group loses to overlap");
});

test("Tighter spacing lowers the efficiency", () => {
  const wide = compute({ rows_n: 3, cols_m: 3, diameter_in: 12, spacing_in: 48, single_allow_kip: 100 });
  const tight = compute({ rows_n: 3, cols_m: 3, diameter_in: 12, spacing_in: 24, single_allow_kip: 100 });
  assert.ok(tight.eg < wide.eg, "closer piles, lower Eg");
});

test("Guards: fractional rows/cols, spacing below one diameter, non-positive diameter", () => {
  assert.ok(compute({ rows_n: 3.5, cols_m: 3, diameter_in: 12, spacing_in: 36, single_allow_kip: 100 }).error, "fractional rows refused");
  assert.ok(compute({ rows_n: 3, cols_m: 3, diameter_in: 12, spacing_in: 6, single_allow_kip: 100 }).error, "spacing < diameter refused");
  assert.ok(compute({ rows_n: 3, cols_m: 3, diameter_in: 0, spacing_in: 36, single_allow_kip: 100 }).error, "zero diameter refused");
});
