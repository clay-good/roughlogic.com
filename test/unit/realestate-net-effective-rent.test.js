// Net effective rent (straight-line concession spread): value-pin (calc-realestate.js).
//
// computeNetEffectiveRent: paid = face(term - free); NER = (paid - credit)/term; discount = (1-NER/face)
//   x100. Only the generic sweeps drove it. Values authored from the convention, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNetEffectiveRent as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$40 face, 120-month term, 10 free, no credit", () => {
  const r = compute({ face_rent: 40, term_periods: 120, free_periods: 10, one_time_credit: 0 });
  assert.ok(near(r.paid, 40 * (120 - 10)), "4400 paid over term");
  assert.ok(near(r.ner, 4400 / 120), "NER $36.67");
  assert.ok(near(r.total_saving, 40 * 120 - 4400), "$400 concession value");
  assert.ok(near(r.discount_pct, (1 - (4400 / 120) / 40) * 100), "8.3% below face");
});

test("Guards: free >= term, credit over rent paid", () => {
  assert.ok(compute({ face_rent: 40, term_periods: 120, free_periods: 120 }).error, "free below term");
  assert.ok(compute({ face_rent: 40, term_periods: 120, free_periods: 10, one_time_credit: 99999999 }).error, "credit exceeds paid");
});
