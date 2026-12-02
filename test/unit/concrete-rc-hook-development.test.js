// ACI 318-19 standard-hook tension development: value-pin (calc-concrete.js).
//
// computeRcHookDevelopment is ACI 318-19 Eq. 25.4.3.1a:
// ldh = (fy*psi_e*psi_r*psi_o*psi_c / (55*lambda*sqrt(f'c))) * db^1.5, floored at
// max(8*db, 6 in), with psi_c = f'c/15000 + 0.6 below 6000 psi (1.0 at or above).
// The special-moment-frame branch (18.8.5.1) is ldh = fy*db/(65*lambda*sqrt(f'c)).
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ACI 25.4.3 / 18.8.5 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcHookDevelopment } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("General 25.4.3.1a hook: ldh = (fy psi_c / (55 lambda sqrt(f'c))) db^1.5", () => {
  const r = computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000 });
  const psi_c = 4000 / 15000 + 0.6; // 0.866667, all psi factors 1.0
  assert.ok(near(r.psi_c, psi_c), "psi_c = f'c/15000 + 0.6 below 6000 psi");
  const expected = (60000 * 1 * 1 * 1 * psi_c / (55 * 1.0 * Math.sqrt(4000))) * Math.pow(1.0, 1.5);
  assert.ok(near(r.ldh_eq_in, expected), "ldh_eq formula");
  assert.ok(Math.abs(r.ldh_eq_in - 14.949) < 0.01, `ldh ~14.95 in, got ${r.ldh_eq_in}`);
  assert.equal(r.floor_governs, false, "14.95 in > max(8 db, 6) = 8 in");
  assert.ok(near(r.ldh_in, r.ldh_eq_in), "equation governs");
});

test("ldh scales with db^1.5, not linearly", () => {
  const a = computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000 });
  const b = computeRcHookDevelopment({ db_in: 2.0, fy_psi: 60000, fc_psi: 4000 });
  assert.ok(near(b.ldh_eq_in, a.ldh_eq_in * Math.pow(2, 1.5)), "2x db -> 2^1.5 x ldh");
});

test("psi_c saturates to 1.0 at or above 6000 psi", () => {
  const r = computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 8000 });
  assert.ok(near(r.psi_c, 1.0), "psi_c = 1.0 at high strength");
  assert.ok(near(r.ldh_eq_in, (60000 * 1.0 / (55 * Math.sqrt(8000))) * 1.0), "ldh with psi_c 1.0");
});

test("A small bar hits the max(8 db, 6 in) floor", () => {
  const r = computeRcHookDevelopment({ db_in: 0.375, fy_psi: 60000, fc_psi: 4000 });
  assert.ok(r.ldh_eq_in < 6, `equation ~3.4 in is below the 6 in floor, got ${r.ldh_eq_in}`);
  assert.equal(r.floor_governs, true, "floor governs");
  assert.ok(near(r.floor_in, 6), "max(8*0.375, 6) = 6 in");
  assert.ok(near(r.ldh_in, 6), "ldh floored at 6 in");
});

test("Special moment frame joint uses the 18.8.5.1 constant 65", () => {
  const r = computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, joint: "smf" });
  assert.equal(r.psi_c, null, "no psi_c in the SMF branch");
  assert.ok(near(r.ldh_eq_in, 60000 * 1.0 / (65 * 1.0 * Math.sqrt(4000))), "ldh = fy db / (65 lambda sqrt(f'c))");
  assert.ok(near(r.ld_straight_bottom_in, 2.5 * r.ldh_in), "straight bar = 2.5 ldh");
  assert.ok(near(r.ld_straight_top_in, 3.25 * r.ldh_in), "top bar = 3.25 ldh");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcHookDevelopment({ db_in: 0, fy_psi: 60000, fc_psi: 4000 }).error, "db <= 0");
  assert.ok(computeRcHookDevelopment({ db_in: 1.0, fy_psi: 0, fc_psi: 4000 }).error, "fy <= 0");
  assert.ok(computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, lambda: 1.5 }).error, "lambda > 1");
  assert.ok(computeRcHookDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, joint: "foo" }).error, "bad joint");
  assert.ok(computeRcHookDevelopment({ db_in: 2.0, fy_psi: 60000, fc_psi: 4000, joint: "smf" }).error, "SMF db > 1.41 (No. 11 max)");
});
