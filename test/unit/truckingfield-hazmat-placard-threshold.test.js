// Hazmat placard threshold: value-pin (calc-truckingfield.js).
//
// computeHazmatPlacardThreshold: Table 2 aggregate is summed across ALL hazard classes (gross
//   weight); placard required at >= 1,001 lb, OR any Table 1 material, OR any bulk packaging
//   (the 1,001 lb exception does not cover bulk). Authored from 49 CFR 172.504, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHazmatPlacardThreshold as compute } from "../../calc-truckingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("600 lb flammable + 500 lb corrosive aggregates to 1,100 lb -> placarded", () => {
  const r = compute({ materials: [{ gross_lb: 600, hazard_class: "3" }, { gross_lb: 500, hazard_class: "8" }] });
  assert.ok(near(r.table2_aggregate_lb, 1100), "aggregate across both classes");
  assert.equal(r.threshold_met, true, "1,100 >= 1,001");
  assert.equal(r.placard_required, true);
  assert.equal(r.class_count, 2);
  assert.equal(r.class_list, "3, 8");
});

test("950 lb aggregate is short of the threshold", () => {
  const r = compute({ materials: [{ gross_lb: 400, hazard_class: "3" }, { gross_lb: 550, hazard_class: "3" }] });
  assert.equal(r.threshold_met, false);
  assert.ok(near(r.margin_lb, 1001 - 950), "51 lb short");
});

test("a bulk tote is placarded at any weight; a Table 1 material at any quantity", () => {
  const bulk = compute({ materials: [{ gross_lb: 300, hazard_class: "3", bulk: true }] });
  assert.equal(bulk.placard_required, true, "bulk packaging has no 1,001 lb exception");
  const t1 = compute({ materials: [{ gross_lb: 10, hazard_class: "1.1", table1: true }] });
  assert.equal(t1.any_table1, true);
  assert.equal(t1.placard_required, true);
});
