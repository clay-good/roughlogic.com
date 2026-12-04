// Crusher reduction ratio: value-pin (calc-mining.js).
//
// computeCrusherReductionRatio: ratios MULTIPLY through a circuit. Total = feed / product;
//   per-stage ratio = total^(1/stages); stages required = ceil(ln total / ln machine_ratio_high);
//   the ratio a downstream machine is actually asked = intermediate / product. Only the generic
//   sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCrusherReductionRatio as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in feed to 0.75 in product over 2 stages, machine range 3-6", () => {
  const r = compute({ feed_size_in: 24, product_size_in: 0.75, stages: 2, machine_ratio_low: 3, machine_ratio_high: 6, actual_intermediate_in: 6 });
  assert.ok(near(r.total_ratio, 24 / 0.75), "total 32:1");
  assert.ok(near(r.per_stage_ratio, Math.sqrt(32)), "5.66 per stage");
  assert.equal(r.stages_required, Math.ceil(Math.log(32) / Math.log(6)), "2 stages at ratio 6");
  assert.equal(r.in_range, true, "5.66 within 3-6");
  assert.ok(near(r.first_intermediate_in, 24 / Math.sqrt(32)), "4.24 in after stage 1");
  assert.ok(near(r.second_intermediate_in, 24 / 32), "0.75 in product");
});

test("A downstream machine asked for a ratio outside its range is flagged", () => {
  const r = compute({ feed_size_in: 24, product_size_in: 0.75, stages: 2, machine_ratio_low: 3, machine_ratio_high: 6, actual_intermediate_in: 6 });
  assert.ok(near(r.actual_downstream_ratio, 6 / 0.75), "8:1 asked of the downstream machine");
  assert.equal(r.downstream_in_range, false, "8 exceeds the 6 ceiling");
});

test("Guards: non-positive sizes", () => {
  assert.ok(compute({ feed_size_in: 0, product_size_in: 0.75 }).error, "feed positive");
  assert.ok(compute({ feed_size_in: 24, product_size_in: 0 }).error, "product positive");
});
