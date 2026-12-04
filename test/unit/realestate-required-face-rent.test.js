// Required face rent (inverse of net effective rent): value-pin (calc-realestate.js).
//
// computeRequiredFaceRent: face = (target_NER x term + credit)/(term - free); discount = (1-NER/face)
//   x100. Only the generic sweeps drove it. Values authored from the inverse NER relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRequiredFaceRent as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$30 target NER, 120-month term, 20 free, no credit", () => {
  const r = compute({ target_ner: 30, term_periods: 120, free_periods: 20, one_time_credit: 0 });
  assert.ok(near(r.face_rent, (30 * 120 + 0) / (120 - 20)), "$36 face holds $30 NER");
  assert.ok(near(r.paid, 36 * 100), "$3600 paid over term");
  assert.ok(near(r.discount_pct, (1 - 30 / 36) * 100), "16.7% below face");
});

test("Guards: non-positive target, free >= term", () => {
  assert.ok(compute({ target_ner: 0, term_periods: 120, free_periods: 20 }).error, "target positive");
  assert.ok(compute({ target_ner: 30, term_periods: 120, free_periods: 120 }).error, "free below term");
});
