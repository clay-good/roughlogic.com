// Thin-set mortar coverage and bag count: value-pin (calc-finish.js).
//
// computeThinsetCoverage: order area = area x (1 + waste); bags = ceil(order area / coverage per bag). The
//   trowel size sets the default coverage per 50-lb bag (1/4 x 3/8 in square-notch ~ 63 sq ft). Only the
//   generic sweeps drove it. The coverage arithmetic is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThinsetCoverage as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 sq ft, 1/4 x 3/8 trowel (63 sq ft/bag), 10% waste -> 220 order area, 4 bags", () => {
  const r = compute({ area_sqft: 200, trowel: "quarter_three_eighths", coverage_per_bag: 0, bag_weight_lb: 50, waste_pct: 10 });
  assert.ok(near(r.order_area, 200 * 1.1), "area x (1 + waste) = 220 sq ft");
  assert.ok(near(r.cov_per_bag, 63), "1/4 x 3/8 square-notch ~ 63 sq ft per 50-lb bag");
  assert.equal(r.bags, Math.ceil(220 / 63 - 1e-9), "ceil(order area / coverage) = 4 bags");
});

test("A bigger trowel spreads thicker, covering less per bag (more bags)", () => {
  const fine = compute({ area_sqft: 200, trowel: "quarter" }).bags;     // 95 sq ft/bag
  const coarse = compute({ area_sqft: 200, trowel: "half" }).bags;       // 45 sq ft/bag
  assert.ok(coarse > fine, "half-inch trowel needs more bags than quarter-inch");
});

test("An explicit coverage_per_bag overrides the trowel default", () => {
  const r = compute({ area_sqft: 200, coverage_per_bag: 100, waste_pct: 10 });
  assert.ok(near(r.cov_per_bag, 100), "entered coverage wins");
  assert.equal(r.bags, Math.ceil(220 / 100 - 1e-9), "3 bags at 100 sq ft/bag");
});

test("Guards: non-positive area, no trowel and no coverage, negative waste", () => {
  assert.ok(compute({ area_sqft: 0, trowel: "quarter" }).error, "zero area refused");
  assert.ok(compute({ area_sqft: 200, trowel: "bogus", coverage_per_bag: 0 }).error, "no coverage source refused");
  assert.ok(compute({ area_sqft: 200, trowel: "quarter", waste_pct: -1 }).error, "negative waste refused");
});
