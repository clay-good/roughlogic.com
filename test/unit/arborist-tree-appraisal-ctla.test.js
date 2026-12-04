// CTLA trunk-formula tree appraisal: value-pin (calc-arborist.js).
//
// computeTreeAppraisalCtla: trunk area = pi/4 x DBH^2; basic value = unit cost x trunk area; the species,
//   condition and location ratings are multiplicative (combined factor = product of the three fractions);
//   appraised value = basic x combined; depreciation = (1 - combined) x 100. Only the generic sweeps drove it.
//   The CTLA trunk formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeAppraisalCtla as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 in trunk, $50/sqin, 80/70/60% ratings -> 314.16 sqin, $15708 basic, 0.336 combined, $5277.88 appraised", () => {
  const r = compute({ dbh_in: 20, unit_cost_per_sq_in: 50, species_pct: 80, condition_pct: 70, location_pct: 60 });
  assert.ok(near(r.trunk_area_sq_in, Math.PI / 4 * 20 * 20), "pi/4 DBH^2 = 314.16 sq in");
  assert.ok(near(r.basic_value, 50 * r.trunk_area_sq_in), "unit cost x area = $15708");
  assert.ok(near(r.combined_factor, 0.8 * 0.7 * 0.6), "ratings multiply to 0.336");
  assert.ok(near(r.appraised_value, r.basic_value * 0.336), "basic x combined = $5277.88");
  assert.ok(near(r.depreciation_pct, (1 - 0.336) * 100), "66.4% depreciation");
  assert.equal(r.large_trunk, true, "20 in > 12 in measures at DBH");
});

test("The three ratings compound multiplicatively, not additively", () => {
  const r = compute({ dbh_in: 20, unit_cost_per_sq_in: 50, species_pct: 50, condition_pct: 50, location_pct: 50 });
  assert.ok(near(r.combined_factor, 0.125), "50% x 50% x 50% = 12.5%, not 50%");
});

test("Guards: non-positive DBH or unit cost, rating out of 0-100", () => {
  assert.ok(compute({ dbh_in: 0, unit_cost_per_sq_in: 50, species_pct: 80, condition_pct: 70, location_pct: 60 }).error, "zero DBH refused");
  assert.ok(compute({ dbh_in: 20, unit_cost_per_sq_in: 0, species_pct: 80, condition_pct: 70, location_pct: 60 }).error, "zero unit cost refused");
  assert.ok(compute({ dbh_in: 20, unit_cost_per_sq_in: 50, species_pct: 120, condition_pct: 70, location_pct: 60 }).error, "rating over 100 refused");
});
