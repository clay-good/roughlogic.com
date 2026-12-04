// Microinverter branch count (NEC 705.60 / 690.8(B)): value-pin (calc-electricalfield.js).
//
// computeMicroinverterBranchCount: continuous limit = 0.80 * OCPD; max units = floor(limit / unit max
//   current); branch load = units * unit current. Only the generic sweeps drove it. Values authored from
//   the 80% continuous-load rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMicroinverterBranchCount as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 A branch, 1.21 A unit -> 13 microinverters", () => {
  const r = compute({ branch_ocpd_a: 20, unit_max_current_a: 1.21 });
  assert.ok(near(r.continuous_limit_a, 20 * 0.80), "80% of OCPD = 16 A");
  assert.equal(r.max_microinverters, Math.floor(16 / 1.21 + 1e-9), "13 units");
  assert.ok(near(r.branch_load_a, 13 * 1.21), "combined load");
});

test("A higher-output unit allows fewer", () => {
  const r = compute({ branch_ocpd_a: 20, unit_max_current_a: 2.0 });
  assert.equal(r.max_microinverters, Math.floor(16 / 2.0 + 1e-9), "8 units");
});

test("Guards: non-positive OCPD or unit current", () => {
  assert.ok(compute({ branch_ocpd_a: 0, unit_max_current_a: 1.21 }).error, "zero OCPD");
  assert.ok(compute({ branch_ocpd_a: 20, unit_max_current_a: 0 }).error, "zero unit current");
});
