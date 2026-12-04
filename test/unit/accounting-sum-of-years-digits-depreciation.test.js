import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSumOfYearsDigitsDepreciation } from "../../calc-accounting.js";

// Sum-of-the-years'-digits (SYD) accelerated depreciation. Expected values
// authored from the published method, NOT read from the code:
//   SYD denominator = life * (life + 1) / 2
//   depreciable base = cost - salvage   (salvage subtracted first, like SL)
//   year-y charge = base * (life - y + 1) / SYD   (fraction falls 1/SYD each year)
//   book value lands exactly on salvage in the final year
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const INPUT = { cost: 50000, salvage: 5000, life_yr: 5, year: 2 };

test("SYD denominator = life(life+1)/2 and the year-2 charge", () => {
  const r = computeSumOfYearsDigitsDepreciation(INPUT);
  assert.equal(r.syd_denominator, 5 * 6 / 2); // 15
  // base 45,000 x (5-2+1)/15 = 45,000 x 4/15 = 12,000.
  assert.ok(near(r.year_depreciation, 45000 * 4 / 15));
  assert.equal(r.year_depreciation, 12000);
  assert.equal(r.accumulated_depreciation, 15000 + 12000); // yr1 15,000 + yr2 12,000
  assert.equal(r.book_value, 50000 - 27000);
});

test("year 1 charge is n/SYD of the base; schedule ends exactly on salvage", () => {
  const r = computeSumOfYearsDigitsDepreciation({ ...INPUT, year: 1 });
  assert.ok(near(r.year_depreciation, 45000 * 5 / 15)); // 15,000
  const last = r.schedule[4];
  assert.equal(last.year, 5);
  assert.ok(near(last.depreciation, 45000 * 1 / 15)); // 3,000
  assert.ok(near(last.accumulated, 45000)); // full base depreciated
  assert.ok(near(last.book_value, 5000)); // == salvage
});

test("guards: whole year within life, salvage below cost, positive cost/life", () => {
  assert.ok(computeSumOfYearsDigitsDepreciation({ ...INPUT, year: 6 }).error); // past life
  assert.ok(computeSumOfYearsDigitsDepreciation({ ...INPUT, year: 1.5 }).error);
  assert.ok(computeSumOfYearsDigitsDepreciation({ cost: 5000, salvage: 5000, life_yr: 5, year: 1 }).error); // salvage >= cost
  assert.ok(computeSumOfYearsDigitsDepreciation({ cost: 0, salvage: 0, life_yr: 5, year: 1 }).error);
});
