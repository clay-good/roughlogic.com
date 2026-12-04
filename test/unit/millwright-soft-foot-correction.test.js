// Soft-foot measurement and correction: value-pin (calc-millwright.js).
//
// computeSoftFootCorrection: the rise at a loosened foot is the shim it needs; the diagonal sums
//   (LF+RR vs RF+LR) separate a single bad foot from a twisted base. Only the generic sweeps drove it.
//   Values authored from the soft-foot sweep, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoftFootCorrection as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("feet 1, 7, 2, 1 mils: one bad foot, diagonals 2 and 9 disagree by 7", () => {
  const r = compute({ foot_lf_in: 0.001, foot_rf_in: 0.007, foot_lr_in: 0.002, foot_rr_in: 0.001, threshold_in: 0.002 });
  assert.ok(near(r.diagonal_lf_rr_in, 0.001 + 0.001), "LF+RR = 0.002");
  assert.ok(near(r.diagonal_rf_lr_in, 0.007 + 0.002), "RF+LR = 0.009");
  assert.ok(near(r.diagonal_difference_in, Math.abs(0.002 - 0.009)), "diagonals disagree by 0.007");
  assert.ok(near(r.worst_foot_rise_in, 0.007), "worst foot is RF");
  assert.equal(r.worst_foot_name, "RF");
  assert.equal(r.failing_feet, 1, "only RF exceeds 0.002 (LR at 0.002 is not over)");
  assert.ok(near(r.total_rise_in, 0.011));
});

test("All feet inside the threshold pass with nothing to shim", () => {
  const r = compute({ foot_lf_in: 0.001, foot_rf_in: 0.001, foot_lr_in: 0.001, foot_rr_in: 0.001, threshold_in: 0.002 });
  assert.equal(r.failing_feet, 0);
  assert.equal(r.passes, true);
});

test("Guards: negative rise, non-positive threshold", () => {
  assert.ok(compute({ foot_lf_in: -0.001, threshold_in: 0.002 }).error, "negative rise");
  assert.ok(compute({ foot_lf_in: 0.001, threshold_in: 0 }).error, "zero threshold");
});
