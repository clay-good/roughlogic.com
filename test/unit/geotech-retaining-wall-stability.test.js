// Cantilever retaining-wall global stability: value-pin (calc-geotech.js).
//
// computeRetainingWallStability: overturning FS = Mr/Mo, sliding FS = mu sum(V)/Pa, and toe/heel bearing
//   q = (sum(V)/B)(1 +/- 6e/B) with Rankine active pressure; the surcharge drives but is not credited as
//   weight on the heel. Only the generic sweeps drove it. The global-stability checks are authored here
//   (Das / NAVFAC DM-7.02), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRetainingWallStability as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("H10/B6/base1/stem1/toe1, 110/150 pcf, phi30, mu0.5 -> V 6210, Mr 20565, FS_ot 3.37, FS_sl 1.69", () => {
  const r = compute({ h_ft: 10, b_ft: 6, t_base: 1, t_stem: 1, toe_ft: 1, gamma_s: 110, gamma_c: 150, phi: 30, mu: 0.5, q: 0 });
  // heel = 6-1-1 = 4, h_stem = 9; weights: stem 150*1*9, base 150*6*1, soil 110*4*9
  assert.ok(near(r.ka, 1 / 3), "Rankine Ka");
  assert.ok(near(r.sum_v, 150 * 1 * 9 + 150 * 6 * 1 + 110 * 4 * 9), "sum of vertical = 6210 lb/ft");
  assert.ok(near(r.mr, 1350 * 1.5 + 900 * 3 + 3960 * 4), "resisting moment = 20565");
  assert.ok(near(r.pa_tot, 0.5 * (1 / 3) * 110 * 100), "active thrust 0.5 Ka gamma H^2 = 1833.3");
  assert.ok(near(r.mo, r.pa_tot * (10 / 3)), "overturning moment at H/3");
  assert.ok(near(r.fs_ot, r.mr / r.mo), "Mr / Mo");
  assert.ok(near(r.fs_ot, 3.36545, 1e-4), "~3.37");
  assert.ok(near(r.fs_sl, 0.5 * r.sum_v / r.pa_tot), "mu V / Pa");
  assert.ok(near(r.fs_sl, 1.69364, 1e-4), "~1.69");
});

test("Eccentricity, middle-third, and toe/heel bearing with no surcharge", () => {
  const r = compute({ h_ft: 10, b_ft: 6, t_base: 1, t_stem: 1, toe_ft: 1, gamma_s: 110, gamma_c: 150, phi: 30, mu: 0.5, q: 0 });
  const x_bar = (r.mr - r.mo) / r.sum_v;
  assert.ok(near(r.ecc, 6 / 2 - x_bar), "e = B/2 - x_bar");
  assert.equal(r.middle_third, true, "e <= B/6");
  assert.ok(near(r.q_max, (r.sum_v / 6) * (1 + 6 * r.ecc / 6)), "(V/B)(1 + 6e/B)");
  assert.ok(near(r.q_min, (r.sum_v / 6) * (1 - 6 * r.ecc / 6)), "(V/B)(1 - 6e/B)");
  assert.ok(near(r.bearing_length_ft, 6), "full base bears in the middle third");
});

test("Guards: no heel (toe + stem >= base), phi out of range, non-positive geometry", () => {
  assert.ok(compute({ h_ft: 10, b_ft: 2, t_base: 1, t_stem: 1, toe_ft: 1, phi: 30, mu: 0.5 }).error, "no heel refused");
  assert.ok(compute({ h_ft: 10, b_ft: 6, t_base: 1, t_stem: 1, toe_ft: 1, phi: 50, mu: 0.5 }).error, "phi 50 refused");
  assert.ok(compute({ h_ft: 10, b_ft: 6, t_base: 1, t_stem: 1, toe_ft: 1, phi: 30, mu: 0 }).error, "zero friction refused");
});
