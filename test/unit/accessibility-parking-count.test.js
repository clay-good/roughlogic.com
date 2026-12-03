// Accessible parking count: value-pin (calc-accessibility.js).
//
// computeAccessibleParkingCount: 2010 ADA Standards Table 208.2 sets the minimum accessible spaces
//   by lot total (1-25->1, ... 401-500->9, 501-1000->2% of the total, 1001+ -> 20 plus 1 per 100 or
//   fraction over 1,000), and 208.2.4 requires one VAN space for every six OR FRACTION OF SIX of
//   those. A van space is one OF the accessible spaces, not an extra. Only the generic sweeps drove
//   it. The table bands and the van share are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAccessibleParkingCount } from "../../calc-accessibility.js";

test("100 spaces -> 4 accessible (table), 1 van (ceil 4/6), 3 car", () => {
  const r = computeAccessibleParkingCount({ total_spaces: 100, facility_count: 1, provided_accessible: 4, provided_van: 0 });
  assert.equal(r.required_accessible, 4, "Table 208.2 row 76-100");
  assert.equal(r.required_van, 1, "one van for six or fraction of six");
  assert.equal(r.required_car, 3, "accessible minus van");
  assert.equal(r.branch, "table lookup");
  assert.ok(!r.van_ok && r.van_only_failure, "4 accessible provided but 0 van: count ok, van short");
});

test("The step at 500: 501 spaces -> 2% = 11 accessible, 2 van", () => {
  const r = computeAccessibleParkingCount({ total_spaces: 501, facility_count: 1, provided_accessible: 11, provided_van: 2 });
  assert.equal(r.required_accessible, 11, "ceil(501 x 0.02) = ceil(10.02)");
  assert.equal(r.required_van, 2, "ceil(11/6)");
  assert.equal(r.branch, "2% of the total");
  assert.ok(r.passes, "11 accessible / 2 van meets both");
});

test("1,200 spaces -> 20 plus 1 per 100 over 1,000 = 22; four accessible still owe one van", () => {
  const big = computeAccessibleParkingCount({ total_spaces: 1200, facility_count: 1, provided_accessible: 22, provided_van: 4 });
  assert.equal(big.required_accessible, 22, "20 + ceil(200/100)");
  assert.equal(big.branch, "20 plus 1 per 100 or fraction over 1,000");
  const four = computeAccessibleParkingCount({ total_spaces: 76, facility_count: 1, provided_accessible: 4, provided_van: 1 });
  assert.equal(four.required_van, 1, "ceil(4/6) = 1, not floor");
  // 201-300 -> 7 accessible; 7 is where "six or fraction of six" bites: ceil(7/6) = 2.
  const seven = computeAccessibleParkingCount({ total_spaces: 250, facility_count: 1, provided_accessible: 7, provided_van: 2 });
  assert.equal(seven.required_accessible, 7, "Table 208.2 row 201-300");
  assert.equal(seven.required_van, 2, "ceil(7/6) = 2 -- fraction of six, not 7/7");
});

test("Guards: non-integer / non-positive total, and van exceeding accessible", () => {
  assert.ok(computeAccessibleParkingCount({ total_spaces: 0 }).error, "zero total refused");
  assert.ok(computeAccessibleParkingCount({ total_spaces: 10.5 }).error, "fractional total refused");
  assert.ok(computeAccessibleParkingCount({ total_spaces: 100, provided_accessible: 2, provided_van: 3 }).error, "van cannot exceed accessible");
});
