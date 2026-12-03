// Load share between two pick points from the CG (lever rule): value-pin (calc-rigging.js).
//
// computeCgLoadShare: for a total weight W with its CG a distance d1 from pick point P1 over a span,
//   the moment balance gives load at P1 = W x (span - d1)/span and at P2 = W x d1/span (the nearer point
//   carries more). Only the generic sweeps drove it. The lever rule is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCgLoadShare } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 100 in span, CG 30 in from P1 -> P1 7000, P2 3000", () => {
  const r = computeCgLoadShare({ total_weight_lb: 10000, span_in: 100, cg_from_p1_in: 30 });
  assert.ok(near(r.load_p1, 10000 * (100 - 30) / 100), "P1 = W (span - d1)/span");
  assert.equal(r.load_p1, 7000);
  assert.ok(near(r.load_p2, 10000 * 30 / 100), "P2 = W d1/span");
  assert.equal(r.load_p2, 3000);
  assert.ok(near(r.load_p1 + r.load_p2, 10000), "the two shares sum to the total weight");
  assert.ok(near(r.imbalance_pct, (7000 - 3000) / 10000 * 100), "imbalance = |P1 - P2|/W");
  assert.equal(r.imbalance_pct, 40);
  assert.equal(r.cg_outside, false);
});

test("A CG at midspan shares evenly; the nearer point always carries more", () => {
  const mid = computeCgLoadShare({ total_weight_lb: 10000, span_in: 100, cg_from_p1_in: 50 });
  assert.equal(mid.load_p1, 5000);
  assert.equal(mid.load_p2, 5000);
  assert.equal(mid.imbalance_pct, 0);
  const near1 = computeCgLoadShare({ total_weight_lb: 10000, span_in: 100, cg_from_p1_in: 20 });
  assert.ok(near1.load_p1 > near1.load_p2, "CG nearer P1 loads P1 more");
});

test("A CG outside the pick points is flagged (load tips)", () => {
  const r = computeCgLoadShare({ total_weight_lb: 10000, span_in: 100, cg_from_p1_in: 120 });
  assert.equal(r.cg_outside, true, "d1 beyond the span");
  assert.match(r.verdict, /re-rig/);
});

test("Guards: non-positive weight or span, non-finite CG", () => {
  assert.ok(computeCgLoadShare({ total_weight_lb: 0, span_in: 100, cg_from_p1_in: 30 }).error, "zero weight refused");
  assert.ok(computeCgLoadShare({ total_weight_lb: 10000, span_in: 0, cg_from_p1_in: 30 }).error, "zero span refused");
  assert.ok(computeCgLoadShare({ total_weight_lb: 10000, span_in: 100, cg_from_p1_in: NaN }).error, "NaN CG refused");
});
