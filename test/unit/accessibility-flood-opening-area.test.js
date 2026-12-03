// Flood opening area: value-pin (calc-accessibility.js).
//
// computeFloodOpeningArea: 44 CFR 60.3(c)(5), the NFIP minimum criteria, requires non-engineered
//   flood vents with a total net area of at least one square inch per square foot of enclosed area,
//   a minimum of two openings, and the bottom of every opening no higher than one foot above grade.
//   Engineered openings are rated by the square feet of enclosure each is certified to serve, and the
//   square-inch rule does not apply to them. Only the generic sweeps drove it. The 1 sqin/sqft rule,
//   the two-opening floor, and the 12 in bottom limit are authored here from the regulation, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloodOpeningArea } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1,200 sq ft needs 1,200 sq in; 51 sq in vents -> 24 openings; bottom at 16 in fails", () => {
  const r = computeFloodOpeningArea({ enclosed_area_sf: 1200, opening_type: "non-engineered", net_free_area_per_opening_sqin: 51, openings_provided: 8, bottom_height_in: 16 });
  assert.ok(near(r.required_net_area_sqin, 1200), "one sq in per sq ft");
  assert.equal(r.openings_for_area, 24, "ceil(1200/51)");
  assert.equal(r.openings_required, 24, "area governs over the two-opening floor here");
  assert.ok(!r.count_ok && r.openings_short === 16, "8 provided, 24 required");
  assert.ok(!r.height_ok && near(r.height_excess_in, 4), "16 - 12");
});

test("The two-opening minimum governs a tiny enclosure", () => {
  const r = computeFloodOpeningArea({ enclosed_area_sf: 40, opening_type: "non-engineered", net_free_area_per_opening_sqin: 51, openings_provided: 2, bottom_height_in: 10 });
  assert.equal(r.openings_for_area, 1, "ceil(40/51) = 1");
  assert.equal(r.openings_required, 2, "minimum of two");
  assert.ok(r.count_governed_by_minimum, "the floor, not the area");
  assert.ok(r.passes, "2 openings, within 12 in");
});

test("Engineered openings are rated by certified coverage, not square inches", () => {
  const r = computeFloodOpeningArea({ enclosed_area_sf: 1200, opening_type: "engineered", coverage_sf_per_opening: 200, openings_provided: 6, bottom_height_in: 10 });
  assert.equal(r.required_net_area_sqin, null, "square-inch rule does not apply");
  assert.equal(r.openings_for_area, 6, "ceil(1200/200)");
  assert.ok(near(r.coverage_provided_sf, 1200), "6 x 200");
  assert.ok(r.passes);
});

test("Guards: non-positive area, non-integer openings, non-engineered needs net area", () => {
  assert.ok(computeFloodOpeningArea({ enclosed_area_sf: 0 }).error, "zero area refused");
  assert.ok(computeFloodOpeningArea({ enclosed_area_sf: 100, openings_provided: 2.5 }).error, "fractional openings refused");
  assert.ok(computeFloodOpeningArea({ enclosed_area_sf: 100, opening_type: "non-engineered", net_free_area_per_opening_sqin: 0, openings_provided: 2 }).error, "net area required");
});
