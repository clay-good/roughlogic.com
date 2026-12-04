// Termination temperature ampacity limit (NEC 110.14(C)): value-pin (calc-electricalanalysis.js).
//
// computeTerminationTempAmpacity: usable ampacity capped at the lowest-rated termination (60 or 75 C);
//   the 90 C column is used only for derating; governing = min(termination column, 90 C * derate). Only
//   the generic sweeps drove it. Values authored from NEC 110.14(C), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTerminationTempAmpacity as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("260/230/195 A columns, 75 C termination, over 100 A, 0.8 derate", () => {
  const r = compute({ amp_90c: 260, amp_75c: 230, amp_60c: 195, termination_rating: 75, over_100a: true, derate_factor: 0.8 });
  assert.equal(r.termination_ampacity_a, 230, "75 C column governs the termination");
  assert.ok(near(r.derated_90c_a, 260 * 0.8), "208 A derated from the 90 C column");
  assert.ok(near(r.governing_a, Math.min(230, 260 * 0.8)), "derating governs at 208 A");
  assert.equal(r.governed_by, "derating");
  assert.equal(r.nec_default_column_c, 75, "default column is 75 C above 100 A");
});

test("A 60 C termination governs even above 100 A", () => {
  const r = compute({ amp_90c: 260, amp_75c: 230, amp_60c: 195, termination_rating: 60, over_100a: true, derate_factor: 1.0 });
  assert.equal(r.termination_ampacity_a, 195, "60 C column honored");
  assert.equal(r.below_nec_default, true, "60 < 75 default");
});

test("Guards: non-positive ampacity, bad termination rating", () => {
  assert.ok(compute({ amp_90c: 0, amp_75c: 230, amp_60c: 195 }).error, "zero 90 C");
  assert.ok(compute({ amp_90c: 260, amp_75c: 230, amp_60c: 195, termination_rating: 90 }).error, "rating must be 60 or 75");
});
