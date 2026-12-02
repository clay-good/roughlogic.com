// IRC Section 121 home-sale exclusion caps: value-pin + exclusion mechanics
// (calc-realestate.js).
//
// SECTION_121_CAP is the statutory capital-gain exclusion on the sale of a
// primary residence: $250,000 for single, head-of-household and married-filing-
// separately, and $500,000 for married-filing-jointly. The mutation screen
// (docs/table-mutation-screen.md) found most of these held by no test. A wrong
// cap mis-states the taxable gain on a home sale, so the caps are value-pinned to
// the statute (fixed since 1997, not inflation-adjusted).
//
// computeSection121 returns exclusion_cap and applies it: an eligible gain up to
// the cap is excluded and the remainder is taxable; failing the two-of-five-year
// ownership-and-use test removes the exclusion entirely.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSection121 } from "../../calc-realestate.js";

// IRC 121(b): maximum excludable gain by filing status.
const CAP = { single: 250000, hoh: 250000, mfs: 250000, mfj: 500000 };

// A helper that realizes exactly `gain` of profit on an eligible sale.
const sale = (filing_status, gain, eligible = true) =>
  computeSection121({
    filing_status, sale_price: 1000000 + gain, selling_costs: 0,
    purchase_price: 1000000, improvements: 0, meets_two_of_five: eligible,
  });

test("IRC 121: the exclusion cap is $250,000 (single/HoH/MFS) and $500,000 (MFJ)", () => {
  for (const [fs, cap] of Object.entries(CAP)) {
    assert.equal(sale(fs, 100000).exclusion_cap, cap, `${fs} cap`);
  }
});

test("IRC 121: the married-filing-jointly cap is exactly twice the single cap", () => {
  assert.equal(CAP.mfj, 2 * CAP.single);
  assert.equal(sale("mfj", 1).exclusion_cap, 2 * sale("single", 1).exclusion_cap);
});

test("IRC 121: an eligible gain within the cap is fully excluded and nothing is taxable", () => {
  const r = sale("mfj", 430000); // under the $500k MFJ cap
  assert.equal(r.realized_gain, 430000);
  assert.equal(r.exclusion_applied, 430000);
  assert.equal(r.taxable_gain, 0);
});

test("IRC 121: an eligible gain above the cap excludes exactly the cap and taxes the rest", () => {
  const r = sale("single", 400000); // over the $250k single cap
  assert.equal(r.exclusion_applied, 250000, "excludes the cap");
  assert.equal(r.taxable_gain, 150000, "400k gain - 250k cap");
});

test("IRC 121: failing the two-of-five-year test removes the exclusion entirely", () => {
  const r = sale("mfj", 300000, false);
  assert.equal(r.exclusion_applied, 0, "no exclusion when ineligible");
  assert.equal(r.taxable_gain, 300000, "the whole gain is taxable");
  assert.ok(r.flags.some((f) => /two-of-five/i.test(f)), "the ineligibility is flagged");
});

test("IRC 121: an unknown filing status is refused", () => {
  assert.ok(computeSection121({ filing_status: "trust", sale_price: 500000, purchase_price: 100000, meets_two_of_five: true }).error);
});
