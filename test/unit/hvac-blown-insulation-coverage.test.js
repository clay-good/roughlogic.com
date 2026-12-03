// Blown attic insulation coverage (bags and settled depth): value-pin (calc-hvac.js).
//
// computeBlownInsulationCoverage: bags = ceil(area/1000 x bags_per_1000); coverage_per_bag = 1000/bags_per_1000;
//   min_thickness = target_R / R_per_inch. Only the generic sweeps drove it. The bag-count, per-bag coverage,
//   and depth-from-R formulas are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlownInsulationCoverage } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1500 sq ft, 20 bags/1000 at R-49, cellulose R-3.5/in -> 30 bags, 50 sq ft/bag, 14 in", () => {
  const r = computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 20, r_per_inch: 3.5, target_r: 49 });
  assert.equal(r.bags, Math.ceil(1500 / 1000 * 20), "bags = ceil(area/1000 x bags per 1000)");
  assert.equal(r.bags, 30);
  assert.ok(near(r.coverage_per_bag, 1000 / 20), "coverage per bag = 1000 / bags per 1000");
  assert.equal(r.coverage_per_bag, 50);
  assert.ok(near(r.min_thickness_in, 49 / 3.5), "depth = target R / R per inch");
  assert.equal(r.min_thickness_in, 14);
});

test("Bag count rounds UP to a whole bag", () => {
  const r = computeBlownInsulationCoverage({ area_sqft: 1550, bags_per_1000: 20, r_per_inch: 3.5, target_r: 49 });
  assert.equal(r.bags, 31, "1550 sq ft at 20/1000 = 31 bags, rounded up from 31.0");
  const r2 = computeBlownInsulationCoverage({ area_sqft: 1525, bags_per_1000: 20, r_per_inch: 3.5, target_r: 49 });
  assert.equal(r2.bags, 31, "30.5 bags rounds up to 31");
});

test("Denser bag chart (lower R, fiberglass) needs more depth for the same R", () => {
  const cellulose = computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 20, r_per_inch: 3.5, target_r: 49 });
  const fiberglass = computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 20, r_per_inch: 2.5, target_r: 49 });
  assert.ok(fiberglass.min_thickness_in > cellulose.min_thickness_in, "R-2.5/in needs more inches than R-3.5/in");
  assert.ok(near(fiberglass.min_thickness_in, 49 / 2.5));
});

test("Guards: non-positive area, bags per 1000, R per inch, and target R", () => {
  assert.ok(computeBlownInsulationCoverage({ area_sqft: 0, bags_per_1000: 20, r_per_inch: 3.5, target_r: 49 }).error, "zero area refused");
  assert.ok(computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 0, r_per_inch: 3.5, target_r: 49 }).error, "zero bags per 1000 refused");
  assert.ok(computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 20, r_per_inch: 0, target_r: 49 }).error, "zero R per inch refused");
  assert.ok(computeBlownInsulationCoverage({ area_sqft: 1500, bags_per_1000: 20, r_per_inch: 3.5, target_r: 0 }).error, "zero target R refused");
});
