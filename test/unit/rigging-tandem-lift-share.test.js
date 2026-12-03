// Tandem (two-crane) lift load share with a derate (lever rule): value-pin (calc-rigging.js).
//
// computeTandemLiftShare: crane 1 carries W(span - cg)/span, crane 2 carries W cg/span (the nearer crane more);
//   each allowable is chart x derate/100; each must pass. Only the generic sweeps drove it. The lever rule
//   and the derate are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTandemLiftShare } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100,000 lb, 200 in span, CG 80 in from C1, 75% derate, 90,000 lb cranes", () => {
  const r = computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 80, derate_pct: 75, c1_chart_lb: 90000, c2_chart_lb: 90000 });
  assert.ok(near(r.share_c1, 100000 * (200 - 80) / 200), "C1 = W(span - cg)/span");
  assert.equal(r.share_c1, 60000);
  assert.ok(near(r.share_c2, 100000 * 80 / 200), "C2 = W cg/span");
  assert.equal(r.share_c2, 40000);
  assert.ok(near(r.share_c1 + r.share_c2, 100000), "shares sum to the total");
  assert.ok(near(r.allow_c1, 90000 * 75 / 100), "allowable = chart x derate");
  assert.equal(r.allow_c1, 67500);
  assert.equal(r.pass, true, "both shares under their 67,500 allowable");
});

test("The CG nearer a crane loads it more; moving it can overload one crane", () => {
  const even = computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 100, derate_pct: 75, c1_chart_lb: 90000, c2_chart_lb: 90000 });
  assert.equal(even.share_c1, 50000, "CG at midspan shares evenly");
  const skewed = computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 20, derate_pct: 75, c1_chart_lb: 90000, c2_chart_lb: 90000 });
  assert.ok(near(skewed.share_c1, 90000), "CG near C1 loads C1 to 90,000");
  assert.equal(skewed.pass_c1, false, "which exceeds its 67,500 allowable");
  assert.equal(skewed.pass, false);
});

test("Guards: CG outside the picks, non-positive weight/span/capacity, derate outside (0,100]", () => {
  assert.ok(computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 220, c1_chart_lb: 90000, c2_chart_lb: 90000 }).error, "CG beyond the span refused");
  assert.ok(computeTandemLiftShare({ total_weight_lb: 0, span_in: 200, cg_from_c1_in: 80, c1_chart_lb: 90000, c2_chart_lb: 90000 }).error, "zero weight refused");
  assert.ok(computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 80, derate_pct: 120, c1_chart_lb: 90000, c2_chart_lb: 90000 }).error, "derate over 100 refused");
  assert.ok(computeTandemLiftShare({ total_weight_lb: 100000, span_in: 200, cg_from_c1_in: 80, c1_chart_lb: 0, c2_chart_lb: 90000 }).error, "zero crane capacity refused");
});
